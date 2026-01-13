<script lang="ts">
	import type { Category } from '$lib/types';

	type SortOption = 'overdue' | 'name' | 'category' | 'recent';

	interface Props {
		categories: Category[];
		sortBy: SortOption;
		filterCategory: string;
		onSortChange: (value: SortOption) => void;
		onFilterChange: (value: string) => void;
	}

	let { categories, sortBy, filterCategory, onSortChange, onFilterChange }: Props = $props();

	function handleSortChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		onSortChange(target.value as SortOption);
	}

	function handleFilterChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		onFilterChange(target.value);
	}
</script>

<div class="flex flex-col sm:flex-row gap-3 sm:gap-4">
	<div class="flex-1">
		<label for="sort" class="block text-xs text-gray-500 mb-1">Sort by</label>
		<select
			id="sort"
			value={sortBy}
			onchange={handleSortChange}
			class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-green-500 focus:border-transparent"
		>
			<option value="overdue">Days Overdue</option>
			<option value="name">Name</option>
			<option value="category">Category</option>
			<option value="recent">Last Contact</option>
		</select>
	</div>
	<div class="flex-1">
		<label for="filter" class="block text-xs text-gray-500 mb-1">Filter</label>
		<select
			id="filter"
			value={filterCategory}
			onchange={handleFilterChange}
			class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-green-500 focus:border-transparent"
		>
			<option value="">All Categories</option>
			{#each categories as cat}
				<option value={cat.id}>{cat.name}</option>
			{/each}
		</select>
	</div>
</div>
