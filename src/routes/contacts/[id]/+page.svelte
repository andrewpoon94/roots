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

<div class="container mx-auto px-5 py-8 sm:py-10 max-w-2xl">
	<!-- Back button -->
	<a href="/contacts" class="text-green-600 hover:text-green-800 mb-6 inline-flex items-center gap-1 text-sm">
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
					<div class="flex gap-2">
						<select
							id="birthday-month"
							bind:value={formBirthdayMonth}
							class="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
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
							class="w-20 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						>
							<option value="">Day</option>
							{#each Array.from({length: 31}, (_, i) => String(i + 1).padStart(2, '0')) as day}
								<option value={day}>{parseInt(day)}</option>
							{/each}
						</select>
					</div>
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

		<!-- Upcoming Interactions -->
		{#if upcomingInteractions.length > 0}
			<div class="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 sm:p-6 shadow-sm mb-6">
				<div class="flex justify-between items-center mb-4">
					<h2 class="text-lg font-bold text-blue-900 flex items-center gap-2">
						<span class="text-xl">📅</span> Upcoming
					</h2>
					<button
						onclick={() => openInteractionForm(true)}
						class="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-blue-700 transition-colors"
					>
						+ Schedule
					</button>
				</div>

				<div class="space-y-3">
					{#each upcomingInteractions as interaction}
						<div class="flex items-start gap-4 p-4 bg-white/70 backdrop-blur-sm rounded-lg border border-blue-100">
							<span class="text-lg sm:text-xl">{interactionIcons[interaction.type] || '📝'}</span>
							<div class="flex-1 min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium text-gray-900 capitalize">{interaction.type}</span>
									{#if getOtherContacts(interaction).length > 0}
										<span class="text-gray-500 text-xs sm:text-sm">
											with {getOtherContacts(interaction).map(c => c.name).join(', ')}
										</span>
									{/if}
									<span class="bg-blue-100 text-blue-700 text-xs font-medium px-2 py-0.5 rounded-full">
										{formatUpcomingDate(interaction.scheduled_for)}
									</span>
								</div>
								{#if interaction.location}
									<p class="text-gray-600 text-xs sm:text-sm">📍 {interaction.location}</p>
								{/if}
								{#if interaction.notes}
									<p class="text-gray-600 text-xs sm:text-sm mt-1">{interaction.notes}</p>
								{/if}
							</div>
							<button
								onclick={() => editInteraction(interaction)}
								class="text-gray-400 hover:text-blue-600 text-sm p-1"
								title="Edit"
							>
								✎
							</button>
							<button
								onclick={() => deleteInteraction(interaction.id)}
								class="text-gray-400 hover:text-red-600 text-sm p-1"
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
		<div class="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 shadow-sm">
			<div class="flex justify-between items-center mb-4">
				<h2 class="text-lg font-bold text-gray-900 flex items-center gap-2">
					<span class="text-xl">📜</span> History
				</h2>
				<button
					onclick={() => openInteractionForm(false)}
					class="bg-green-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-green-700 transition-colors"
				>
					+ Log
				</button>
			</div>

			{#if pastInteractions.length === 0}
				<p class="text-gray-500 text-center py-8">No past interactions yet</p>
			{:else}
				<div class="space-y-3">
					{#each pastInteractions as interaction}
						<div class="flex items-start gap-4 p-4 bg-gray-50 rounded-lg">
							<span class="text-lg sm:text-xl opacity-70">{interactionIcons[interaction.type] || '📝'}</span>
							<div class="flex-1 min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium text-gray-700 capitalize">{interaction.type}</span>
									{#if getOtherContacts(interaction).length > 0}
										<span class="text-gray-500 text-xs sm:text-sm">
											with {getOtherContacts(interaction).map(c => c.name).join(', ')}
										</span>
									{/if}
									{#if interaction.occurred_at || interaction.scheduled_for}
										<span class="text-gray-400 text-xs sm:text-sm">
											{formatDate(interaction.occurred_at || interaction.scheduled_for)}
										</span>
									{/if}
								</div>
								{#if interaction.location}
									<p class="text-gray-500 text-xs sm:text-sm">📍 {interaction.location}</p>
								{/if}
								{#if interaction.notes}
									<p class="text-gray-500 text-xs sm:text-sm mt-1">{interaction.notes}</p>
								{/if}
							</div>
							<button
								onclick={() => editInteraction(interaction)}
								class="text-gray-400 hover:text-green-600 text-sm p-1"
								title="Edit"
							>
								✎
							</button>
							<button
								onclick={() => deleteInteraction(interaction.id)}
								class="text-gray-400 hover:text-red-600 text-sm p-1"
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
		<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
				<h2 class="text-xl font-bold text-gray-900 mb-4">
					{editingInteractionId ? 'Edit Interaction' : isScheduled ? 'Schedule Interaction' : 'Log Interaction'}
				</h2>

				<div class="space-y-4">
					<!-- Past/Scheduled Toggle -->
					<div class="flex rounded-lg overflow-hidden border border-gray-300">
						<button
							type="button"
							onclick={() => (isScheduled = false)}
							class="flex-1 py-2 text-sm font-medium transition-colors {!isScheduled
								? 'bg-green-600 text-white'
								: 'bg-gray-50 text-gray-700 hover:bg-gray-100'}"
						>
							Past
						</button>
						<button
							type="button"
							onclick={() => (isScheduled = true)}
							class="flex-1 py-2 text-sm font-medium transition-colors {isScheduled
								? 'bg-blue-600 text-white'
								: 'bg-gray-50 text-gray-700 hover:bg-gray-100'}"
						>
							Scheduled
						</button>
					</div>

					<div>
						<label for="type" class="block text-sm font-medium text-gray-700 mb-1">Type</label>
						<select
							id="type"
							bind:value={interactionType}
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						>
							<option value="text">💬 Text</option>
							<option value="call">📞 Call</option>
							<option value="meal">🍜 Meal</option>
							<option value="drinks">🍺 Drinks</option>
							<option value="activity">🏃 Activity</option>
						</select>
					</div>

					<div class="flex flex-col sm:flex-row gap-3">
						<div class="flex-1">
							<label for="date" class="block text-sm font-medium text-gray-700 mb-1">Date</label>
							<input
								id="date"
								type="date"
								bind:value={interactionDate}
								class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
							/>
						</div>
						<div class="w-full sm:w-32">
							<label for="time" class="block text-sm font-medium text-gray-700 mb-1">Time</label>
							<input
								id="time"
								type="time"
								bind:value={interactionTime}
								placeholder="Optional"
								class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
							/>
						</div>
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
						onclick={() => { showInteractionForm = false; editingInteractionId = null; }}
						class="flex-1 border border-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors"
					>
						Cancel
					</button>
					<button
						onclick={saveInteraction}
						disabled={savingInteraction}
						class="flex-1 text-white px-4 py-2 rounded-lg transition-colors disabled:opacity-50 {isScheduled
							? 'bg-blue-600 hover:bg-blue-700'
							: 'bg-green-600 hover:bg-green-700'}"
					>
						{savingInteraction ? 'Saving...' : editingInteractionId ? 'Update' : 'Save'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
