<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import type { Category } from '$lib/types';

	let categories = $state<Category[]>([]);
	let loading = $state(true);
	let error = $state('');

	// Form state
	let showForm = $state(false);
	let editingId = $state<string | null>(null);
	let formName = $state('');
	let formCadence = $state(30);
	let saving = $state(false);

	onMount(async () => {
		await loadCategories();
	});

	async function loadCategories() {
		loading = true;
		error = '';
		const { data, error: err } = await supabase
			.from('categories')
			.select('*')
			.order('cadence_days', { ascending: true });

		if (err) {
			error = err.message;
		} else {
			categories = data || [];
		}
		loading = false;
	}

	function openAddForm() {
		editingId = null;
		formName = '';
		formCadence = 30;
		showForm = true;
	}

	function openEditForm(category: Category) {
		editingId = category.id;
		formName = category.name;
		formCadence = category.cadence_days;
		showForm = true;
	}

	function closeForm() {
		showForm = false;
		editingId = null;
		formName = '';
		formCadence = 30;
	}

	async function saveCategory() {
		if (!formName.trim()) {
			error = 'Category name is required';
			return;
		}

		saving = true;
		error = '';

		if (editingId) {
			// Update existing
			const { error: err } = await supabase
				.from('categories')
				.update({ name: formName.trim(), cadence_days: formCadence })
				.eq('id', editingId);

			if (err) {
				error = err.message;
			}
		} else {
			// Insert new
			const { error: err } = await supabase
				.from('categories')
				.insert({ name: formName.trim(), cadence_days: formCadence, user_id: null });

			if (err) {
				error = err.message;
			}
		}

		saving = false;
		if (!error) {
			closeForm();
			await loadCategories();
		}
	}

	async function deleteCategory(id: string) {
		if (!confirm('Delete this category? Contacts in this category will become uncategorized.')) {
			return;
		}

		const { error: err } = await supabase.from('categories').delete().eq('id', id);

		if (err) {
			error = err.message;
		} else {
			await loadCategories();
		}
	}

	async function seedDefaults() {
		const defaults = [
			{ name: 'Close Friends', cadence_days: 7, user_id: null },
			{ name: 'Family', cadence_days: 14, user_id: null },
			{ name: 'Friends', cadence_days: 21, user_id: null },
			{ name: 'Work Friends', cadence_days: 30, user_id: null },
			{ name: 'Acquaintances', cadence_days: 90, user_id: null }
		];

		const { error: err } = await supabase.from('categories').insert(defaults);

		if (err) {
			error = err.message;
		} else {
			await loadCategories();
		}
	}
</script>

<div class="container mx-auto px-4 py-6 sm:py-8 max-w-2xl">
	<div class="flex justify-between items-center mb-6">
		<h1 class="text-2xl sm:text-3xl font-bold text-gray-900">Categories</h1>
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

	{#if loading}
		<div class="text-gray-500 text-center py-8">Loading categories...</div>
	{:else if categories.length === 0}
		<div class="text-center py-12">
			<p class="text-gray-500 mb-4">No categories yet.</p>
			<button
				onclick={seedDefaults}
				class="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
			>
				Add Default Categories
			</button>
		</div>
	{:else}
		<div class="space-y-2 sm:space-y-3">
			{#each categories as category}
				<div
					class="flex items-center justify-between bg-white border border-gray-200 rounded-lg p-3 sm:p-4 shadow-sm"
				>
					<div class="min-w-0 flex-1">
						<h3 class="font-medium text-gray-900 truncate">{category.name}</h3>
						<p class="text-sm text-gray-500">
							Every {category.cadence_days} day{category.cadence_days !== 1 ? 's' : ''}
						</p>
					</div>
					<div class="flex gap-1 sm:gap-2 ml-2">
						<button
							onclick={() => openEditForm(category)}
							class="text-blue-600 hover:text-blue-800 px-2 sm:px-3 py-1 text-sm"
						>
							Edit
						</button>
						<button
							onclick={() => deleteCategory(category.id)}
							class="text-red-600 hover:text-red-800 px-2 sm:px-3 py-1 text-sm"
						>
							Delete
						</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Add/Edit Modal -->
	{#if showForm}
		<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
				<h2 class="text-xl font-bold text-gray-900 mb-4">
					{editingId ? 'Edit Category' : 'New Category'}
				</h2>

				<div class="space-y-4">
					<div>
						<label for="name" class="block text-sm font-medium text-gray-700 mb-1">
							Category Name
						</label>
						<input
							id="name"
							type="text"
							bind:value={formName}
							placeholder="e.g., Close Friends"
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						/>
					</div>

					<div>
						<label for="cadence" class="block text-sm font-medium text-gray-700 mb-1">
							Check-in Every (days)
						</label>
						<input
							id="cadence"
							type="number"
							bind:value={formCadence}
							min="1"
							max="365"
							class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
						/>
						<p class="text-sm text-gray-500 mt-1">
							How often you want to reach out to contacts in this category
						</p>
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
						onclick={saveCategory}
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
