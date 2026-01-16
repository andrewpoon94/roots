<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import type { Category, Contact } from '$lib/types';
	import PlantIcon from '$lib/components/PlantIcon.svelte';
	import SortFilterBar from '$lib/components/SortFilterBar.svelte';
	import {
		calculatePlantHealth,
		getStatusText,
		daysSince,
		calculateDaysOverdue
	} from '$lib/utils/plantHealth';

	interface ContactWithDetails extends Contact {
		category: Category | null;
		last_interaction_at: string | null;
	}

	let contacts = $state<ContactWithDetails[]>([]);
	let categories = $state<Category[]>([]);
	let loading = $state(true);
	let error = $state('');

	// Form state for adding contacts
	let showForm = $state(false);
	let formName = $state('');
	let formBirthday = $state('');
	let formNotes = $state('');
	let formCategoryId = $state('');
	let saving = $state(false);

	// Sort and filter state
	let sortBy = $state<'overdue' | 'name' | 'category' | 'recent'>('overdue');
	let filterCategory = $state('');

	onMount(async () => {
		await Promise.all([loadContacts(), loadCategories()]);
	});

	async function loadCategories() {
		const { data } = await supabase.from('categories').select('*').order('name');
		categories = data || [];
	}

	async function loadContacts() {
		loading = true;
		error = '';

		// Get contacts with their category
		const { data: contactsData, error: contactsErr } = await supabase
			.from('contacts')
			.select('*, category:categories(*)');

		if (contactsErr) {
			error = contactsErr.message;
			loading = false;
			return;
		}

		// Get most recent interaction for each contact via junction table
		const contactsWithInteractions: ContactWithDetails[] = await Promise.all(
			(contactsData || []).map(async (contact) => {
				const { data: junctionData } = await supabase
					.from('interaction_contacts')
					.select('interaction:interactions(occurred_at)')
					.eq('contact_id', contact.id);

				// Filter to past interactions and get the most recent
				const lastInteraction = junctionData
					?.map((j) => (j.interaction as { occurred_at: string | null })?.occurred_at)
					.filter((d) => d !== null)
					.sort((a, b) => new Date(b!).getTime() - new Date(a!).getTime())[0];

				return {
					...contact,
					last_interaction_at: lastInteraction || null
				};
			})
		);

		contacts = contactsWithInteractions;
		loading = false;
	}

	function openAddForm() {
		formName = '';
		formBirthday = '';
		formNotes = '';
		formCategoryId = categories[0]?.id || '';
		showForm = true;
	}

	function closeForm() {
		showForm = false;
	}

	async function saveContact() {
		if (!formName.trim()) {
			error = 'Contact name is required';
			return;
		}

		saving = true;
		error = '';

		const { error: err } = await supabase.from('contacts').insert({
			name: formName.trim(),
			birthday: formBirthday || null,
			notes: formNotes.trim() || null,
			category_id: formCategoryId || null,
			user_id: null
		});

		if (err) {
			error = err.message;
		} else {
			closeForm();
			await loadContacts();
		}
		saving = false;
	}

	async function deleteContact(e: Event, contactId: string, contactName: string) {
		e.preventDefault();
		e.stopPropagation();

		if (!confirm(`Delete "${contactName}" and all their interactions? This cannot be undone.`)) {
			return;
		}

		const { error: err } = await supabase.from('contacts').delete().eq('id', contactId);

		if (err) {
			error = err.message;
		} else {
			await loadContacts();
		}
	}

	function handleSortChange(value: 'overdue' | 'name' | 'category' | 'recent') {
		sortBy = value;
	}

	function handleFilterChange(value: string) {
		filterCategory = value;
	}

	// Computed: filtered and sorted contacts
	let filteredContacts = $derived(
		contacts
			.filter((c) => !filterCategory || c.category_id === filterCategory)
			.map((c) => ({
				...c,
				daysSinceVal: daysSince(c.last_interaction_at),
				cadence: c.category?.cadence_days || 30
			}))
			.sort((a, b) => {
				switch (sortBy) {
					case 'name':
						return a.name.localeCompare(b.name);
					case 'category':
						return (a.category?.name || 'zzz').localeCompare(b.category?.name || 'zzz');
					case 'recent':
						// Most recent first (nulls last)
						if (a.daysSinceVal === null) return 1;
						if (b.daysSinceVal === null) return -1;
						return a.daysSinceVal - b.daysSinceVal;
					case 'overdue':
					default:
						// Most overdue first
						const aOverdue = calculateDaysOverdue(a.daysSinceVal, a.cadence);
						const bOverdue = calculateDaysOverdue(b.daysSinceVal, b.cadence);
						return bOverdue - aOverdue;
				}
			})
	);
</script>

<div class="container mx-auto px-4 py-6 sm:py-8 max-w-2xl">
	<div class="flex justify-between items-center mb-6">
		<h1 class="text-2xl sm:text-3xl font-bold text-gray-900">Contacts</h1>
		<button
			onclick={openAddForm}
			class="bg-green-600 text-white px-3 sm:px-4 py-2 rounded-lg hover:bg-green-700 transition-colors text-sm sm:text-base"
		>
			+ Add New
		</button>
	</div>

	{#if error}
		<div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
			{error}
		</div>
	{/if}

	<!-- Sort & Filter Bar -->
	<div class="mb-4">
		<SortFilterBar
			{categories}
			{sortBy}
			{filterCategory}
			onSortChange={handleSortChange}
			onFilterChange={handleFilterChange}
		/>
	</div>

	{#if loading}
		<div class="text-gray-500 text-center py-8">Loading contacts...</div>
	{:else if filteredContacts.length === 0}
		<div class="text-center py-12">
			<p class="text-gray-500 mb-4">
				{contacts.length === 0 ? 'No contacts yet.' : 'No contacts match your filter.'}
			</p>
			{#if contacts.length === 0}
				<button
					onclick={openAddForm}
					class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 transition-colors"
				>
					Add Your First Contact
				</button>
			{/if}
		</div>
	{:else}
		<div class="space-y-2">
			{#each filteredContacts as contact}
				{@const health = calculatePlantHealth(contact.daysSinceVal, contact.cadence)}
				{@const status = getStatusText(contact.daysSinceVal, contact.cadence)}
				<a
					href="/contacts/{contact.id}"
					class="group flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-3 sm:p-4 shadow-sm hover:shadow-md transition-shadow"
				>
					<PlantIcon {health} size="md" />
					<div class="flex-1 min-w-0">
						<h3 class="font-medium text-gray-900 truncate group-hover:text-green-600 group-hover:underline transition-colors">{contact.name}</h3>
						<div class="flex flex-wrap items-center gap-2 text-sm">
							{#if contact.category}
								<span class="bg-gray-100 text-gray-600 px-2 py-0.5 rounded text-xs">
									{contact.category.name}
								</span>
							{/if}
							<span class="text-gray-500">{status}</span>
						</div>
					</div>
					<button
					onclick={(e) => deleteContact(e, contact.id, contact.name)}
					class="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-600 p-1 rounded transition-all"
					title="Delete contact"
				>
					<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
						<path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
					</svg>
				</button>
				<span class="text-gray-400">→</span>
				</a>
			{/each}
		</div>
	{/if}

	<!-- Add Contact Modal -->
	{#if showForm}
		<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
				<h2 class="text-xl font-bold text-gray-900 mb-4">New Contact</h2>

				<div class="space-y-4">
					<div>
						<label for="name" class="block text-sm font-medium text-gray-700 mb-1">Name *</label>
						<input
							id="name"
							type="text"
							bind:value={formName}
							placeholder="e.g., Sarah Chen"
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						/>
					</div>

					<div>
						<label for="category" class="block text-sm font-medium text-gray-700 mb-1">
							Category
						</label>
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
						<label for="birthday" class="block text-sm font-medium text-gray-700 mb-1">
							Birthday
						</label>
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
							rows="3"
							placeholder="Any notes about this person..."
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						></textarea>
					</div>
				</div>

				<div class="flex gap-3 mt-6">
					<button
						onclick={closeForm}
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
			</div>
		</div>
	{/if}
</div>
