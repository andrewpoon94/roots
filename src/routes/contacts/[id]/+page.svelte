<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { supabase } from '$lib/supabase';
	import type { Category, Contact, Interaction, InteractionType } from '$lib/types';
	import { interactionIcons } from '$lib/types';
	import PlantIcon from '$lib/components/PlantIcon.svelte';
	import { calculatePlantHealth, daysSince } from '$lib/utils/plantHealth';
	import { parseLocalDate, getDateString, getTodayString } from '$lib/utils/dateUtils';

	let contact = $state<(Contact & { category: Category | null }) | null>(null);
	let interactions = $state<Interaction[]>([]);
	let categories = $state<Category[]>([]);
	let loading = $state(true);
	let error = $state('');

	// Edit mode
	let editing = $state(false);
	let formName = $state('');
	let formBirthdayMonth = $state('');
	let formBirthdayDay = $state('');
	let formNotes = $state('');
	let formCategoryId = $state('');
	let saving = $state(false);

	// Add interaction form
	let showInteractionForm = $state(false);
	let interactionType = $state<InteractionType>('text');
	let interactionDate = $state(new Date().toISOString().split('T')[0]);
	let interactionTime = $state('');
	let interactionNotes = $state('');
	let interactionLocation = $state('');
	let savingInteraction = $state(false);
	let isScheduled = $state(false); // false = past (occurred_at), true = future (scheduled_for)
	let editingInteractionId = $state<string | null>(null); // null = creating new, string = editing existing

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
		// Query interactions via junction table, including all contacts for each interaction
		const { data: junctionData, error: err } = await supabase
			.from('interaction_contacts')
			.select(`
				interaction:interactions(
					*,
					interaction_contacts(
						contact:contacts(*)
					)
				)
			`)
			.eq('contact_id', contactId);

		if (err) {
			error = err.message;
		} else {
			// Extract and sort interactions, mapping nested contacts
			const interactionList = junctionData
				?.map((j) => {
					const interaction = j.interaction as Interaction & { interaction_contacts?: { contact: Contact }[] };
					if (!interaction) return null;
					// Extract contacts from nested junction table data
					interaction.contacts = interaction.interaction_contacts
						?.map((ic) => ic.contact)
						.filter((c) => c !== null) || [];
					delete interaction.interaction_contacts;
					return interaction;
				})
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
		// Parse birthday (MM-DD format) into month and day
		if (contact.birthday) {
			const parts = contact.birthday.split('-');
			if (parts.length === 2) {
				// New MM-DD format
				formBirthdayMonth = parts[0];
				formBirthdayDay = parts[1];
			} else if (parts.length === 3) {
				// Old YYYY-MM-DD format - extract month and day
				formBirthdayMonth = parts[1];
				formBirthdayDay = parts[2];
			}
		} else {
			formBirthdayMonth = '';
			formBirthdayDay = '';
		}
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

		// Combine month and day into MM-DD format
		const birthday = (formBirthdayMonth && formBirthdayDay)
			? `${formBirthdayMonth}-${formBirthdayDay}`
			: null;

		const { error: err } = await supabase
			.from('contacts')
			.update({
				name: formName.trim(),
				birthday: birthday,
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

	function openInteractionForm(scheduled = false) {
		editingInteractionId = null;
		interactionType = 'text';
		interactionDate = getTodayString();
		interactionTime = '';
		interactionNotes = '';
		interactionLocation = '';
		isScheduled = scheduled;
		showInteractionForm = true;
	}

	function editInteraction(interaction: Interaction) {
		editingInteractionId = interaction.id;
		interactionType = interaction.type;
		interactionNotes = interaction.notes || '';
		interactionLocation = interaction.location || '';

		// Determine if this is scheduled or past
		isScheduled = !!interaction.scheduled_for && !interaction.occurred_at;

		// Parse date and time from the interaction using local time
		const dateStr = interaction.scheduled_for || interaction.occurred_at;
		if (dateStr) {
			const date = parseLocalDate(dateStr);
			interactionDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
			// Extract time if it's not the default noon
			const hours = date.getHours();
			const minutes = date.getMinutes();
			if (hours !== 12 || minutes !== 0) {
				interactionTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
			} else {
				interactionTime = '';
			}
		} else {
			interactionDate = getTodayString();
			interactionTime = '';
		}

		showInteractionForm = true;
	}

	async function saveInteraction() {
		savingInteraction = true;
		error = '';

		// Build the datetime string - use local time to avoid timezone shifts
		// If time is provided, use it; otherwise use noon to avoid date boundary issues
		const timeStr = interactionTime || '12:00';
		const dateTimeStr = `${interactionDate}T${timeStr}:00`;

		// Build interaction data
		const interactionData: {
			type: InteractionType;
			occurred_at?: string | null;
			scheduled_for?: string | null;
			notes: string | null;
			location: string | null;
		} = {
			type: interactionType,
			notes: interactionNotes.trim() || null,
			location: interactionLocation.trim() || null
		};

		// Save to the appropriate field based on whether this is scheduled or past
		// Clear the other field to handle switching between past/scheduled
		if (isScheduled) {
			interactionData.scheduled_for = dateTimeStr;
			interactionData.occurred_at = null;
		} else {
			interactionData.occurred_at = dateTimeStr;
			interactionData.scheduled_for = null;
		}

		if (editingInteractionId) {
			// Update existing interaction
			const { error: err } = await supabase
				.from('interactions')
				.update(interactionData)
				.eq('id', editingInteractionId);

			if (err) {
				error = err.message;
			} else {
				showInteractionForm = false;
				editingInteractionId = null;
				await loadInteractions();
			}
		} else {
			// Insert new interaction
			const { data: interaction, error: err } = await supabase
				.from('interactions')
				.insert(interactionData)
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
		const date = parseLocalDate(dateStr);
		return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}

	function formatBirthday(dateStr: string | null): string {
		if (!dateStr) return '';
		const parts = dateStr.split('-');
		let month: number, day: number;
		if (parts.length === 2) {
			// New MM-DD format
			month = parseInt(parts[0]) - 1;
			day = parseInt(parts[1]);
		} else if (parts.length === 3) {
			// Old YYYY-MM-DD format
			month = parseInt(parts[1]) - 1;
			day = parseInt(parts[2]);
		} else {
			return '';
		}
		const date = new Date(2000, month, day); // Use arbitrary year for formatting
		return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	}


	function getOtherContacts(interaction: Interaction): Contact[] {
		return interaction.contacts?.filter((c) => c.id !== contactId) || [];
	}

	// Split interactions into upcoming and history (using imported getDateString and getTodayString)
	let upcomingInteractions = $derived(
		interactions
			.filter((i) => {
				// Upcoming = has scheduled_for date that is today or in the future
				if (!i.scheduled_for) return false;
				const scheduledDate = getDateString(i.scheduled_for);
				const todayStr = getTodayString();
				return scheduledDate >= todayStr;
			})
			.sort((a, b) => {
				// Sort upcoming by date ascending (soonest first)
				return new Date(a.scheduled_for!).getTime() - new Date(b.scheduled_for!).getTime();
			})
	);

	let pastInteractions = $derived(
		interactions
			.filter((i) => {
				// History = has occurred_at (already happened) OR scheduled_for in the past
				if (i.occurred_at) return true;
				if (i.scheduled_for) {
					const scheduledDate = getDateString(i.scheduled_for);
					const todayStr = getTodayString();
					return scheduledDate < todayStr;
				}
				return true; // No dates = treat as past
			})
			.sort((a, b) => {
				// Sort history by date descending (most recent first)
				const dateA = a.occurred_at || a.scheduled_for;
				const dateB = b.occurred_at || b.scheduled_for;
				if (!dateA && !dateB) return 0;
				if (!dateA) return 1;
				if (!dateB) return -1;
				return new Date(dateB).getTime() - new Date(dateA).getTime();
			})
	);

	let lastInteraction = $derived(pastInteractions.find((i) => i.occurred_at));
	let daysSinceLastInteraction = $derived(lastInteraction ? daysSince(lastInteraction.occurred_at) : null);
	let cadence = $derived(contact?.category?.cadence_days || 30);
	let health = $derived(calculatePlantHealth(daysSinceLastInteraction, cadence));

	function formatUpcomingDate(dateStr: string | null): string {
		if (!dateStr) return '';
		const date = parseLocalDate(dateStr);

		// Compare dates at midnight local time
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const compareDate = new Date(date);
		compareDate.setHours(0, 0, 0, 0);

		const diffTime = compareDate.getTime() - today.getTime();
		const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

		if (diffDays === 0) return 'Today';
		if (diffDays === 1) return 'Tomorrow';
		if (diffDays < 7 && diffDays > 0) return date.toLocaleDateString('en-US', { weekday: 'long' });
		return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	}
</script>

<div class="container mx-auto px-4 py-6 max-w-2xl">
	<!-- Back button -->
	<a href="/contacts" class="text-sage hover:text-sage-dark mb-5 inline-flex items-center gap-1 text-xs transition-gentle">
		<span>←</span> Back to Contacts
	</a>

	{#if error}
		<div class="bg-blush-light border border-blush/30 text-blush-dark px-3 py-2.5 rounded-lg mb-4 text-sm">
			{error}
		</div>
	{/if}

	{#if loading}
		<div class="text-soft-gray text-center py-8 text-sm">Loading...</div>
	{:else if !contact}
		<div class="text-soft-gray text-center py-8 text-sm">Contact not found</div>
	{:else if editing}
		<!-- Edit Form -->
		<div class="bg-white border border-sage-light/50 rounded-xl p-4 shadow-sm mb-5 overflow-hidden">
			<h2 class="text-lg font-bold text-charcoal mb-4">Edit Contact</h2>

			<div class="space-y-3">
				<div>
					<label for="name" class="block text-xs font-medium text-soft-gray mb-1">Name *</label>
					<input
						id="name"
						type="text"
						bind:value={formName}
						class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
					/>
				</div>

				<div>
					<label for="category" class="block text-xs font-medium text-soft-gray mb-1">Category</label>
					<select
						id="category"
						bind:value={formCategoryId}
						class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
					>
						<option value="">No category</option>
						{#each categories as cat}
							<option value={cat.id}>{cat.name}</option>
						{/each}
					</select>
				</div>

				<div>
					<label for="birthday" class="block text-xs font-medium text-soft-gray mb-1">Birthday</label>
					<div class="flex gap-2">
						<select
							id="birthday-month"
							bind:value={formBirthdayMonth}
							class="flex-1 min-w-0 border border-sage-light rounded-lg px-2.5 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						>
							<option value="">Month</option>
							<option value="01">January</option>
							<option value="02">February</option>
							<option value="03">March</option>
							<option value="04">April</option>
							<option value="05">May</option>
							<option value="06">June</option>
							<option value="07">July</option>
							<option value="08">August</option>
							<option value="09">September</option>
							<option value="10">October</option>
							<option value="11">November</option>
							<option value="12">December</option>
						</select>
						<select
							id="birthday-day"
							bind:value={formBirthdayDay}
							class="w-20 border border-sage-light rounded-lg px-2.5 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						>
							<option value="">Day</option>
							{#each Array.from({length: 31}, (_, i) => String(i + 1).padStart(2, '0')) as day}
								<option value={day}>{parseInt(day)}</option>
							{/each}
						</select>
					</div>
				</div>

				<div>
					<label for="notes" class="block text-xs font-medium text-soft-gray mb-1">Notes</label>
					<textarea
						id="notes"
						bind:value={formNotes}
						rows="3"
						class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
					></textarea>
				</div>
			</div>

			<div class="flex gap-2.5 mt-5">
				<button
					onclick={cancelEditing}
					class="flex-1 border border-sage-light text-soft-gray px-3 py-2 rounded-lg hover:bg-sage-light/30 transition-gentle text-sm"
				>
					Cancel
				</button>
				<button
					onclick={saveContact}
					disabled={saving}
					class="flex-1 bg-sage text-white px-3 py-2 rounded-lg hover:bg-sage-dark transition-gentle disabled:opacity-50 text-sm"
				>
					{saving ? 'Saving...' : 'Save'}
				</button>
			</div>

			<button
				onclick={deleteContact}
				class="w-full mt-3 text-blush-dark hover:text-blush text-xs py-2 transition-gentle"
			>
				Delete Contact
			</button>
		</div>
	{:else}
		<!-- View Mode -->
		<div class="bg-white border border-sage-light/50 rounded-xl p-4 shadow-sm mb-5">
			<div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-3">
				<div class="flex items-center gap-3">
					<PlantIcon {health} size="lg" />
					<div>
						<h1 class="text-lg font-bold text-charcoal">{contact.name}</h1>
						<div class="flex flex-wrap items-center gap-1.5 text-soft-gray text-xs">
							{#if contact.category}
								<span class="bg-sage-light/50 text-sage-dark px-1.5 py-0.5 rounded">{contact.category.name}</span>
							{/if}
							{#if contact.birthday}
								<span>🎂 {formatBirthday(contact.birthday)}</span>
							{/if}
						</div>
					</div>
				</div>
				<button onclick={startEditing} class="text-sage hover:text-sage-dark px-2.5 py-1 text-xs self-start transition-gentle">
					Edit
				</button>
			</div>

			{#if contact.notes}
				<div class="border-t border-sage-light/30 pt-3 mt-3">
					<h3 class="text-[10px] font-medium text-soft-gray mb-1.5 uppercase tracking-wide">Notes</h3>
					<p class="text-charcoal whitespace-pre-wrap text-sm">{contact.notes}</p>
				</div>
			{/if}
		</div>

		<!-- Upcoming Interactions -->
		{#if upcomingInteractions.length > 0}
			<div class="bg-gradient-to-br from-lavender-light to-lavender/20 border border-lavender/30 rounded-xl p-4 shadow-sm mb-5">
				<div class="flex justify-between items-center mb-3">
					<h2 class="text-base font-semibold text-lavender-dark flex items-center gap-2">
						<span class="text-lg">📅</span> Upcoming
					</h2>
					<button
						onclick={() => openInteractionForm(true)}
						class="bg-lavender text-white px-2.5 py-1 rounded-lg text-xs hover:bg-lavender-dark transition-gentle"
					>
						+ Schedule
					</button>
				</div>

				<div class="space-y-2">
					{#each upcomingInteractions as interaction}
						<div class="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-lg border border-lavender/20">
							<span class="text-base">{interactionIcons[interaction.type] || '📝'}</span>
							<div class="flex-1 min-w-0">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="font-medium text-sm text-charcoal capitalize">{interaction.type}</span>
									{#if getOtherContacts(interaction).length > 0}
										<span class="text-soft-gray text-xs">
											with {getOtherContacts(interaction).map(c => c.name).join(', ')}
										</span>
									{/if}
									<span class="bg-lavender/30 text-lavender-dark text-[10px] font-medium px-1.5 py-0.5 rounded-full">
										{formatUpcomingDate(interaction.scheduled_for)}
									</span>
								</div>
								{#if interaction.location}
									<p class="text-soft-gray text-xs">📍 {interaction.location}</p>
								{/if}
								{#if interaction.notes}
									<p class="text-soft-gray text-xs mt-0.5">{interaction.notes}</p>
								{/if}
							</div>
							<button
								onclick={() => editInteraction(interaction)}
								class="text-soft-gray hover:text-lavender-dark text-xs p-1 transition-gentle"
								title="Edit"
							>
								✎
							</button>
							<button
								onclick={() => deleteInteraction(interaction.id)}
								class="text-soft-gray hover:text-blush-dark text-xs p-1 transition-gentle"
								title="Delete"
							>
								✕
							</button>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Interactions History -->
		<div class="bg-white border border-sage-light/50 rounded-xl p-4 shadow-sm">
			<div class="flex justify-between items-center mb-3">
				<h2 class="text-base font-semibold text-charcoal flex items-center gap-2">
					<span class="text-lg">📜</span> History
				</h2>
				<button
					onclick={() => openInteractionForm(false)}
					class="bg-sage text-white px-2.5 py-1 rounded-lg text-xs hover:bg-sage-dark transition-gentle"
				>
					+ Log
				</button>
			</div>

			{#if pastInteractions.length === 0}
				<p class="text-soft-gray text-center py-6 text-sm">No past interactions yet</p>
			{:else}
				<div class="space-y-2">
					{#each pastInteractions as interaction}
						<div class="flex items-start gap-3 p-3 bg-cream/50 rounded-lg">
							<span class="text-base opacity-70">{interactionIcons[interaction.type] || '📝'}</span>
							<div class="flex-1 min-w-0">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="font-medium text-sm text-soft-gray capitalize">{interaction.type}</span>
									{#if getOtherContacts(interaction).length > 0}
										<span class="text-soft-gray/70 text-xs">
											with {getOtherContacts(interaction).map(c => c.name).join(', ')}
										</span>
									{/if}
									{#if interaction.occurred_at || interaction.scheduled_for}
										<span class="text-soft-gray/60 text-xs">
											{formatDate(interaction.occurred_at || interaction.scheduled_for)}
										</span>
									{/if}
								</div>
								{#if interaction.location}
									<p class="text-soft-gray/70 text-xs">📍 {interaction.location}</p>
								{/if}
								{#if interaction.notes}
									<p class="text-soft-gray/70 text-xs mt-0.5">{interaction.notes}</p>
								{/if}
							</div>
							<button
								onclick={() => editInteraction(interaction)}
								class="text-soft-gray hover:text-sage text-xs p-1 transition-gentle"
								title="Edit"
							>
								✎
							</button>
							<button
								onclick={() => deleteInteraction(interaction.id)}
								class="text-soft-gray hover:text-blush-dark text-xs p-1 transition-gentle"
								title="Delete"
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
		<div class="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 max-h-[90vh] flex flex-col">
				<h2 class="text-lg font-bold text-charcoal mb-4">
					{editingInteractionId ? 'Edit Interaction' : isScheduled ? 'Schedule Interaction' : 'Log Interaction'}
				</h2>

				<!-- Non-scrolling section with date/time pickers -->
				<div class="space-y-3">
					<!-- Past/Scheduled Toggle -->
					<div class="flex rounded-lg overflow-hidden border border-sage-light">
						<button
							type="button"
							onclick={() => (isScheduled = false)}
							class="flex-1 py-2 text-xs font-medium transition-gentle {!isScheduled
								? 'bg-sage text-white'
								: 'bg-cream/50 text-soft-gray hover:bg-sage-light/30'}"
						>
							Past
						</button>
						<button
							type="button"
							onclick={() => (isScheduled = true)}
							class="flex-1 py-2 text-xs font-medium transition-gentle {isScheduled
								? 'bg-lavender text-white'
								: 'bg-cream/50 text-soft-gray hover:bg-lavender-light/30'}"
						>
							Scheduled
						</button>
					</div>

					<div>
						<label for="type" class="block text-xs font-medium text-soft-gray mb-1">Type</label>
						<select
							id="type"
							bind:value={interactionType}
							class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						>
							<option value="text">💬 Text</option>
							<option value="call">📞 Call</option>
							<option value="meal">🍜 Meal</option>
							<option value="drinks">🍺 Drinks</option>
							<option value="activity">🏃 Activity</option>
						</select>
					</div>

					<div class="flex flex-col sm:flex-row gap-2.5">
						<div class="flex-1">
							<label for="date" class="block text-xs font-medium text-soft-gray mb-1">Date</label>
							<input
								id="date"
								type="date"
								bind:value={interactionDate}
								class="w-full min-w-0 max-w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
							/>
						</div>
						<div class="w-full sm:w-28">
							<label for="time" class="block text-xs font-medium text-soft-gray mb-1">Time</label>
							<input
								id="time"
								type="time"
								bind:value={interactionTime}
								placeholder="Optional"
								class="w-full min-w-0 max-w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
							/>
						</div>
					</div>
				</div>

				<!-- Scrollable section for remaining fields -->
				<div class="space-y-3 mt-3 overflow-y-auto flex-1 min-h-0">
					<div>
						<label for="location" class="block text-xs font-medium text-soft-gray mb-1">
							Location (optional)
						</label>
						<input
							id="location"
							type="text"
							bind:value={interactionLocation}
							placeholder="e.g., Coffee at Blue Bottle"
							class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						/>
					</div>

					<div>
						<label for="interaction-notes" class="block text-xs font-medium text-soft-gray mb-1">
							Notes (optional)
						</label>
						<textarea
							id="interaction-notes"
							bind:value={interactionNotes}
							rows="3"
							placeholder="What did you talk about?"
							class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						></textarea>
					</div>
				</div>

				<div class="flex gap-2.5 mt-5">
					<button
						onclick={() => { showInteractionForm = false; editingInteractionId = null; }}
						class="flex-1 border border-sage-light text-soft-gray px-3 py-2 rounded-lg hover:bg-sage-light/30 transition-gentle text-sm"
					>
						Cancel
					</button>
					<button
						onclick={saveInteraction}
						disabled={savingInteraction}
						class="flex-1 text-white px-3 py-2 rounded-lg transition-gentle disabled:opacity-50 text-sm {isScheduled
							? 'bg-lavender hover:bg-lavender-dark'
							: 'bg-sage hover:bg-sage-dark'}"
					>
						{savingInteraction ? 'Saving...' : editingInteractionId ? 'Update' : 'Save'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
