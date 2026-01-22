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

<div class="container mx-auto px-4 py-4 max-w-2xl">
	<div class="flex justify-between items-center mb-5">
		<h1 class="text-xl font-bold text-charcoal">Categories</h1>
		<button
			onclick={openAddForm}
			class="bg-sage text-white px-3 py-1.5 rounded-lg hover:bg-sage-dark transition-gentle text-sm"
		>
			+ Add New
		</button>
	</div>

	{#if error}
		<div class="bg-blush-light border border-blush/30 text-blush-dark px-3 py-2.5 rounded-lg mb-4 text-sm">
			{error}
		</div>
	{/if}

	{#if loading}
		<div class="text-soft-gray text-center py-8 text-sm">Loading categories...</div>
	{:else if categories.length === 0}
		<div class="text-center py-10">
			<p class="text-soft-gray mb-4 text-sm">No categories yet.</p>
			<button
				onclick={seedDefaults}
				class="bg-lavender text-white px-5 py-2 rounded-lg hover:bg-lavender-dark transition-gentle text-sm"
			>
				Add Default Categories
			</button>
		</div>
	{:else}
		<div class="space-y-2">
			{#each categories as category}
				<div
					class="flex items-center justify-between bg-white border border-sage-light/50 rounded-xl p-3 shadow-sm"
				>
					<div class="min-w-0 flex-1">
						<h3 class="font-medium text-sm text-charcoal truncate">{category.name}</h3>
						<p class="text-xs text-soft-gray">
							Every {category.cadence_days} day{category.cadence_days !== 1 ? 's' : ''}
						</p>
					</div>
					<div class="flex gap-1 ml-2">
						<button
							onclick={() => openEditForm(category)}
							class="text-lavender hover:text-lavender-dark px-2 py-1 text-xs transition-gentle"
						>
							Edit
						</button>
						<button
							onclick={() => deleteCategory(category.id)}
							class="text-blush hover:text-blush-dark px-2 py-1 text-xs transition-gentle"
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
		<div class="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
			<div class="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto">
				<h2 class="text-lg font-bold text-charcoal mb-4">
					{editingId ? 'Edit Category' : 'New Category'}
				</h2>

				<div class="space-y-3">
					<div>
						<label for="name" class="block text-xs font-medium text-soft-gray mb-1">
							Category Name
						</label>
						<input
							id="name"
							type="text"
							bind:value={formName}
							placeholder="e.g., Close Friends"
							class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						/>
					</div>

					<div>
						<label for="cadence" class="block text-xs font-medium text-soft-gray mb-1">
							Check-in Every (days)
						</label>
						<input
							id="cadence"
							type="number"
							bind:value={formCadence}
							min="1"
							max="365"
							class="w-full border border-sage-light rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
						/>
						<p class="text-[10px] text-soft-gray mt-1">
							How often you want to reach out to contacts in this category
						</p>
					</div>
				</div>

				<div class="flex gap-2.5 mt-5">
					<button
						onclick={closeForm}
						class="flex-1 border border-sage-light text-soft-gray px-3 py-2 rounded-lg hover:bg-sage-light/30 transition-gentle text-sm"
					>
						Cancel
					</button>
					<button
						onclick={saveCategory}
						disabled={saving}
						class="flex-1 bg-sage text-white px-3 py-2 rounded-lg hover:bg-sage-dark transition-gentle disabled:opacity-50 text-sm"
					>
						{saving ? 'Saving...' : 'Save'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
