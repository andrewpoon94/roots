<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import type { Contact, Category, Interaction, Operation, ConversationMessage, AgenticResponse } from '$lib/types';
	import MagicInput from '$lib/components/MagicInput.svelte';
	import ConversationCard from '$lib/components/ConversationCard.svelte';
	import NurtureList from '$lib/components/NurtureList.svelte';
	import UpcomingList from '$lib/components/UpcomingList.svelte';
	import { toLocalISOString } from '$lib/utils/dateUtils';

	interface ContactWithHealth extends Contact {
		lastInteraction: Interaction | null;
		daysOverdue: number;
		category: Category | null;
	}

	let contacts = $state<ContactWithHealth[]>([]);
	let categories = $state<Category[]>([]);
	let upcomingInteractions = $state<(Interaction & { contacts?: Contact[] })[]>([]);
	let isLoading = $state(true);
	let successMessage = $state<string | null>(null);

	// Conversation state for agentic flow
	let conversationMessages = $state<ConversationMessage[]>([]);
	let pendingOperations = $state<Operation[]>([]);
	let currentSummary = $state<string>('');
	let needsClarification = $state(false);
	let isProcessing = $state(false);
	let showConversation = $state(false);

	onMount(() => {
		loadData();
	});

	async function loadData() {
		isLoading = true;
		// First, convert any past scheduled events to completed interactions
		await convertPastScheduledEvents();
		await Promise.all([loadContacts(), loadCategories(), loadUpcomingInteractions()]);
		isLoading = false;
	}

	/**
	 * Automatically convert scheduled events that have passed to completed interactions.
	 * This ensures they count towards "days since last interaction" calculations.
	 */
	async function convertPastScheduledEvents() {
		const today = toLocalISOString(new Date());

		// Find all scheduled events that are in the past
		const { data: pastScheduledEvents, error } = await supabase
			.from('interactions')
			.select('id, scheduled_for')
			.not('scheduled_for', 'is', null)
			.lt('scheduled_for', today);

		if (error) {
			console.error('Error finding past scheduled events:', error);
			return;
		}

		if (!pastScheduledEvents || pastScheduledEvents.length === 0) {
			return;
		}

		console.log(`Converting ${pastScheduledEvents.length} past scheduled event(s) to completed interactions`);

		// Convert each past scheduled event to a completed interaction
		for (const event of pastScheduledEvents) {
			const { error: updateError } = await supabase
				.from('interactions')
				.update({
					occurred_at: event.scheduled_for,  // Mark as occurred at the scheduled time
					scheduled_for: null                 // Clear the scheduled date
				})
				.eq('id', event.id);

			if (updateError) {
				console.error(`Error converting event ${event.id}:`, updateError);
			}
		}
	}

	async function loadContacts() {
		const { data: contactsData } = await supabase
			.from('contacts')
			.select('*, category:categories(*)')
			.order('name');

		if (contactsData) {
			const contactsWithHealth: ContactWithHealth[] = await Promise.all(
				contactsData.map(async (contact) => {
					const { data: junctionData } = await supabase
						.from('interaction_contacts')
						.select('interaction:interactions(*)')
						.eq('contact_id', contact.id);

					const pastInteractions = junctionData
						?.map((j) => j.interaction as Interaction)
						.filter((i) => i?.occurred_at)
						.sort((a, b) => new Date(b.occurred_at!).getTime() - new Date(a.occurred_at!).getTime());

					const lastInteraction = pastInteractions?.[0] || null;
					const cadenceDays = contact.category?.cadence_days || 30;

					let daysSinceContact = 999;
					if (lastInteraction?.occurred_at) {
						const lastDate = new Date(lastInteraction.occurred_at);
						const now = new Date();
						daysSinceContact = Math.floor(
							(now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
						);
					}

					return {
						...contact,
						lastInteraction,
						daysOverdue: daysSinceContact - cadenceDays
					};
				})
			);

			contacts = contactsWithHealth.sort((a, b) => b.daysOverdue - a.daysOverdue);
		}
	}

	async function loadCategories() {
		const { data } = await supabase.from('categories').select('*').order('name');
		if (data) categories = data;
	}

	async function loadUpcomingInteractions() {
		console.log('Loading upcoming interactions...');
		const { data, error } = await supabase
			.from('interactions')
			.select('*, interaction_contacts(contact:contacts(*))')
			.not('scheduled_for', 'is', null)
			.gte('scheduled_for', toLocalISOString(new Date()))
			.order('scheduled_for', { ascending: true })
			.limit(5);

		console.log('Upcoming interactions from DB:', data);
		if (error) console.error('Error loading interactions:', error);

		if (data) {
			upcomingInteractions = data.map((interaction) => ({
				...interaction,
				contacts: (interaction.interaction_contacts as { contact: Contact }[])?.map(
					(ic) => ic.contact
				)
			})) as (Interaction & { contacts?: Contact[] })[];
		}
	}

	async function handleParsed(response: AgenticResponse, originalInput: string) {
		// Store the original user message in conversation history
		conversationMessages = [{ role: 'user', content: originalInput }];

		// Store the response in conversation state
		pendingOperations = response.operations;
		currentSummary = response.summary;
		needsClarification = response.needs_clarification || false;
		showConversation = true;
	}

	async function handleFollowUp(message: string) {
		isProcessing = true;

		// Build conversation history (previous messages only, not the current one)
		// The current user message is sent as 'input', not in the conversation array
		const conversationHistory: ConversationMessage[] = [
			...conversationMessages,
			{ role: 'assistant', content: currentSummary, operations: pendingOperations }
		];

		try {
			const response = await fetch('/api/parse', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					input: message,
					conversation: conversationHistory,
					timezoneOffset: new Date().getTimezoneOffset()
				})
			});

			if (!response.ok) {
				throw new Error('Failed to process follow-up');
			}

			const data: AgenticResponse = await response.json();

			// Update conversation history with the user message and previous assistant response
			conversationMessages = [
				...conversationHistory,
				{ role: 'user', content: message }
			];

			pendingOperations = data.operations;
			currentSummary = data.summary;
			needsClarification = data.needs_clarification || false;
		} catch (err) {
			console.error('Error processing follow-up:', err);
			currentSummary = 'Sorry, something went wrong. Please try again.';
		} finally {
			isProcessing = false;
		}
	}

	async function handleConfirm() {
		if (pendingOperations.length === 0) return;

		isProcessing = true;
		console.log('=== CONFIRMING OPERATIONS ===');
		console.log('Pending operations:', JSON.stringify(pendingOperations, null, 2));

		try {
			const response = await fetch('/api/parse', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					mode: 'execute',
					operations: pendingOperations
				})
			});
			console.log('Response status:', response.status);

			if (!response.ok) {
				throw new Error('Failed to execute operations');
			}

			const result = await response.json();
			console.log('Execute result:', JSON.stringify(result, null, 2));

			if (result.success) {
				successMessage = currentSummary;
				resetConversation();
				console.log('Reloading data...');
				await loadData();
				console.log('Data reloaded. Upcoming interactions:', upcomingInteractions);

				setTimeout(() => {
					successMessage = null;
				}, 3000);
			} else {
				const failedOps = result.operations.filter((op: { status: string }) => op.status === 'failed');
				currentSummary = `Some operations failed: ${failedOps.map((op: { error: string }) => op.error).join(', ')}`;
			}
		} catch (err) {
			console.error('Error executing operations:', err);
			currentSummary = 'Sorry, something went wrong while saving. Please try again.';
		} finally {
			isProcessing = false;
		}
	}

	function handleCancel() {
		resetConversation();
	}

	function resetConversation() {
		conversationMessages = [];
		pendingOperations = [];
		currentSummary = '';
		needsClarification = false;
		showConversation = false;
	}

	$effect(() => {
		if (successMessage) {
			const timer = setTimeout(() => {
				successMessage = null;
			}, 3000);
			return () => clearTimeout(timer);
		}
	});
</script>

<div class="container mx-auto px-4 py-4 max-w-2xl">
	<!-- Magic Input -->
	<div class="mb-5">
		<MagicInput onParsed={handleParsed} disabled={showConversation} />
	</div>

	<!-- Success Message -->
	{#if successMessage}
		<div class="mb-4 p-2.5 bg-sage-light border border-sage/30 rounded-xl text-sage-dark text-sm">
			{successMessage}
		</div>
	{/if}

	<!-- Conversation Card -->
	{#if showConversation}
		<div class="mb-5">
			<ConversationCard
				messages={conversationMessages}
				{pendingOperations}
				summary={currentSummary}
				{needsClarification}
				isLoading={isProcessing}
				onConfirm={handleConfirm}
				onCancel={handleCancel}
				onFollowUp={handleFollowUp}
			/>
		</div>
	{/if}

	{#if isLoading}
		<div class="text-center py-8 text-soft-gray">Loading...</div>
	{:else}
		<!-- Nurture Soon -->
		<div class="mb-5">
			<NurtureList {contacts} maxItems={5} showViewAll={true} />
		</div>

		<!-- Coming Up -->
		<UpcomingList interactions={upcomingInteractions} showViewAll={true} />
	{/if}
</div>
