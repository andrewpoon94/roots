<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { supabase } from '$lib/supabase';
	import type { Category, Contact, Interaction } from '$lib/types';
	import PlantIcon from '$lib/components/PlantIcon.svelte';
	import { calculatePlantHealth, daysSince } from '$lib/utils/plantHealth';

	let contact = $state<(Contact & { category: Category | null }) | null>(null);
	let interactions = $state<Interaction[]>([]);
	let categories = $state<Category[]>([]);
	let loading = $state(true);
	let error = $state('');

	// Edit mode
	let editing = $state(false);
	let formName = $state('');
	let formBirthday = $state('');
	let formNotes = $state('');
	let formCategoryId = $state('');
	let saving = $state(false);

	// Add interaction form
	let showInteractionForm = $state(false);
	let interactionType = $state<'text' | 'call' | 'hangout' | 'meetup'>('text');
	let interactionDate = $state(new Date().toISOString().split('T')[0]);
	let interactionNotes = $state('');
	let interactionLocation = $state('');
	let savingInteraction = $state(false);

	let contactId = $derived($page.params.id);

	onMount(async () => {
		await Promise.all([loadContact(), loadInteractions(), loadCategories()]);
	});

	async function loadCategories() {
		const { data } = await supabase.from('categories').select('*').order('name');
		categories = data || [];
	}

	async function loadContact() {
		loading = true;
		const { data, error: err } = await supabase
			.from('contacts')
			.select('*, category:categories(*)')
			.eq('id', contactId)
			.single();

		if (err) {
			error = err.message;
		} else {
			contact = data;
		}
		loading = false;
	}

	async function loadInteractions() {
		// Query interactions via junction table
		const { data: junctionData, error: err } = await supabase
			.from('interaction_contacts')
			.select('interaction:interactions(*)')
			.eq('contact_id', contactId);

		if (err) {
			error = err.message;
		} else {
			// Extract and sort interactions
			const interactionList = junctionData
				?.map((j) => j.interaction as Interaction)
				.filter((i) => i !== null)
				.sort((a, b) => {
					// Sort by occurred_at descending, nulls last
					if (!a.occurred_at && !b.occurred_at) return 0;
					if (!a.occurred_at) return 1;
					if (!b.occurred_at) return -1;
					return new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime();
				});
			interactions = interactionList || [];
		}
	}

	function startEditing() {
		if (!contact) return;
		formName = contact.name;
		formBirthday = contact.birthday || '';
		formNotes = contact.notes || '';
		formCategoryId = contact.category_id || '';
		editing = true;
	}

	function cancelEditing() {
		editing = false;
	}

	async function saveContact() {
		if (!formName.trim()) {
			error = 'Name is required';
			return;
		}

		saving = true;
		error = '';

		const { error: err } = await supabase
			.from('contacts')
			.update({
				name: formName.trim(),
				birthday: formBirthday || null,
				notes: formNotes.trim() || null,
				category_id: formCategoryId || null
			})
			.eq('id', contactId);

		if (err) {
			error = err.message;
		} else {
			editing = false;
			await loadContact();
		}
		saving = false;
	}

	async function deleteContact() {
		if (!confirm('Delete this contact and all their interactions? This cannot be undone.')) {
			return;
		}

		const { error: err } = await supabase.from('contacts').delete().eq('id', contactId);

		if (err) {
			error = err.message;
		} else {
			goto('/contacts');
		}
	}

	function openInteractionForm() {
		interactionType = 'text';
		interactionDate = new Date().toISOString().split('T')[0];
		interactionNotes = '';
		interactionLocation = '';
		showInteractionForm = true;
	}

	async function saveInteraction() {
		savingInteraction = true;
		error = '';

		// Insert interaction first (without contact_id - using junction table)
		const { data: interaction, error: err } = await supabase
			.from('interactions')
			.insert({
				type: interactionType,
				occurred_at: new Date(interactionDate).toISOString(),
				notes: interactionNotes.trim() || null,
				location: interactionLocation.trim() || null
			})
			.select()
			.single();

		if (err) {
			error = err.message;
		} else if (interaction) {
			// Insert junction table record
			const { error: junctionErr } = await supabase.from('interaction_contacts').insert({
				interaction_id: interaction.id,
				contact_id: contactId
			});

			if (junctionErr) {
				error = junctionErr.message;
			} else {
				showInteractionForm = false;
				await loadInteractions();
			}
		}
		savingInteraction = false;
	}

	async function deleteInteraction(id: string) {
		if (!confirm('Delete this interaction?')) return;

		const { error: err } = await supabase.from('interactions').delete().eq('id', id);

		if (err) {
			error = err.message;
		} else {
			await loadInteractions();
		}
	}

	function formatDate(dateStr: string | null): string {
		if (!dateStr) return '';
		const date = new Date(dateStr);
		return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	function formatBirthday(dateStr: string | null): string {
		if (!dateStr) return '';
		const date = new Date(dateStr + 'T00:00:00');
		return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	}

	const typeIcons: Record<string, string> = {
		text: '📱',
		call: '📞',
		hangout: '☕',
		meetup: '📅'
	};

	let lastInteraction = $derived(interactions.find((i) => i.occurred_at));
	let daysSinceLastInteraction = $derived(lastInteraction ? daysSince(lastInteraction.occurred_at) : null);
	let cadence = $derived(contact?.category?.cadence_days || 30);
	let health = $derived(calculatePlantHealth(daysSinceLastInteraction, cadence));
</script>

<div class="container mx-auto px-4 py-6 sm:py-8 max-w-2xl">
	<!-- Back button -->
	<a href="/contacts" class="text-green-600 hover:text-green-800 mb-4 inline-flex items-center gap-1 text-sm">
		<span>←</span> Back to Contacts
	</a>

	{#if error}
		<div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
			{error}
		</div>
	{/if}

	{#if loading}
		<div class="text-gray-500 text-center py-8">Loading...</div>
	{:else if !contact}
		<div class="text-gray-500 text-center py-8">Contact not found</div>
	{:else if editing}
		<!-- Edit Form -->
		<div class="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 shadow-sm mb-6">
			<h2 class="text-xl font-bold text-gray-900 mb-4">Edit Contact</h2>

			<div class="space-y-4">
				<div>
					<label for="name" class="block text-sm font-medium text-gray-700 mb-1">Name *</label>
					<input
						id="name"
						type="text"
						bind:value={formName}
						class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
					/>
				</div>

				<div>
					<label for="category" class="block text-sm font-medium text-gray-700 mb-1">Category</label>
					<select
						id="category"
						bind:value={formCategoryId}
						class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
					>
						<option value="">No category</option>
						{#each categories as cat}
							<option value={cat.id}>{cat.name}</option>
						{/each}
					</select>
				</div>

				<div>
					<label for="birthday" class="block text-sm font-medium text-gray-700 mb-1">Birthday</label>
					<input
						id="birthday"
						type="date"
						bind:value={formBirthday}
						class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
					/>
				</div>

				<div>
					<label for="notes" class="block text-sm font-medium text-gray-700 mb-1">Notes</label>
					<textarea
						id="notes"
						bind:value={formNotes}
						rows="4"
						class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
					></textarea>
				</div>
			</div>

			<div class="flex gap-3 mt-6">
				<button
					onclick={cancelEditing}
					class="flex-1 border border-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors"
				>
					Cancel
				</button>
				<button
					onclick={saveContact}
					disabled={saving}
					class="flex-1 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
				>
					{saving ? 'Saving...' : 'Save'}
				</button>
			</div>

			<button
				onclick={deleteContact}
				class="w-full mt-4 text-red-600 hover:text-red-800 text-sm py-2"
			>
				Delete Contact
			</button>
		</div>
	{:else}
		<!-- View Mode -->
		<div class="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 shadow-sm mb-6">
			<div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-4">
				<div class="flex items-center gap-3 sm:gap-4">
					<PlantIcon {health} size="lg" />
					<div>
						<h1 class="text-xl sm:text-2xl font-bold text-gray-900">{contact.name}</h1>
						<div class="flex flex-wrap items-center gap-2 text-gray-600 text-sm">
							{#if contact.category}
								<span class="bg-gray-100 px-2 py-0.5 rounded">{contact.category.name}</span>
							{/if}
							{#if contact.birthday}
								<span>🎂 {formatBirthday(contact.birthday)}</span>
							{/if}
						</div>
					</div>
				</div>
				<button onclick={startEditing} class="text-green-600 hover:text-green-800 px-3 py-1 text-sm self-start">
					Edit
				</button>
			</div>

			{#if contact.notes}
				<div class="border-t border-gray-200 pt-4 mt-4">
					<h3 class="text-sm font-medium text-gray-500 mb-2">Notes</h3>
					<p class="text-gray-700 whitespace-pre-wrap text-sm sm:text-base">{contact.notes}</p>
				</div>
			{/if}
		</div>

		<!-- Interactions History -->
		<div class="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 shadow-sm">
			<div class="flex justify-between items-center mb-4">
				<h2 class="text-lg font-bold text-gray-900">History</h2>
				<button
					onclick={openInteractionForm}
					class="bg-green-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-green-700 transition-colors"
				>
					+ Log
				</button>
			</div>

			{#if interactions.length === 0}
				<p class="text-gray-500 text-center py-8">No interactions yet</p>
			{:else}
				<div class="space-y-2 sm:space-y-3">
					{#each interactions as interaction}
						<div class="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
							<span class="text-lg sm:text-xl">{typeIcons[interaction.type] || '📝'}</span>
							<div class="flex-1 min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium text-gray-900 capitalize">{interaction.type}</span>
									{#if interaction.occurred_at}
										<span class="text-gray-500 text-xs sm:text-sm">
											{formatDate(interaction.occurred_at)}
										</span>
									{/if}
								</div>
								{#if interaction.location}
									<p class="text-gray-600 text-xs sm:text-sm">📍 {interaction.location}</p>
								{/if}
								{#if interaction.notes}
									<p class="text-gray-600 text-xs sm:text-sm mt-1">{interaction.notes}</p>
								{/if}
							</div>
							<button
								onclick={() => deleteInteraction(interaction.id)}
								class="text-gray-400 hover:text-red-600 text-sm p-1"
							>
								✕
							</button>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Add Interaction Modal -->
	{#if showInteractionForm}
		<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
				<h2 class="text-xl font-bold text-gray-900 mb-4">Log Interaction</h2>

				<div class="space-y-4">
					<div>
						<label for="type" class="block text-sm font-medium text-gray-700 mb-1">Type</label>
						<select
							id="type"
							bind:value={interactionType}
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						>
							<option value="text">📱 Text</option>
							<option value="call">📞 Call</option>
							<option value="hangout">☕ Hangout</option>
							<option value="meetup">📅 Meetup</option>
						</select>
					</div>

					<div>
						<label for="date" class="block text-sm font-medium text-gray-700 mb-1">Date</label>
						<input
							id="date"
							type="date"
							bind:value={interactionDate}
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						/>
					</div>

					<div>
						<label for="location" class="block text-sm font-medium text-gray-700 mb-1">
							Location (optional)
						</label>
						<input
							id="location"
							type="text"
							bind:value={interactionLocation}
							placeholder="e.g., Coffee at Blue Bottle"
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						/>
					</div>

					<div>
						<label for="interaction-notes" class="block text-sm font-medium text-gray-700 mb-1">
							Notes (optional)
						</label>
						<textarea
							id="interaction-notes"
							bind:value={interactionNotes}
							rows="3"
							placeholder="What did you talk about?"
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						></textarea>
					</div>
				</div>

				<div class="flex gap-3 mt-6">
					<button
						onclick={() => (showInteractionForm = false)}
						class="flex-1 border border-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors"
					>
						Cancel
					</button>
					<button
						onclick={saveInteraction}
						disabled={savingInteraction}
						class="flex-1 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
					>
						{savingInteraction ? 'Saving...' : 'Save'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
