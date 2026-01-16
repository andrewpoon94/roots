<script lang="ts">
	import type { Contact, Category, Interaction } from '$lib/types';
	import { calculatePlantHealth, daysSince } from '$lib/utils/plantHealth';
	import PlantIcon from './PlantIcon.svelte';

	interface ContactWithHealth extends Contact {
		lastInteraction: Interaction | null;
		daysOverdue: number;
		category: Category | null;
	}

	interface Props {
		contacts: ContactWithHealth[];
		maxItems?: number;
		showViewAll?: boolean;
	}

	let { contacts, maxItems = 5, showViewAll = true }: Props = $props();

	// Filter contacts due soon (within 7 days of cadence or overdue)
	let needsNurturing = $derived(
		contacts.filter((c) => c.daysOverdue > -7).slice(0, maxItems)
	);
</script>

<section>
	<h2 class="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
		<span>🌱</span> Nurture Soon
	</h2>
	{#if needsNurturing.length === 0}
		<div class="bg-green-50 rounded-xl p-4 text-center text-green-700">
			All caught up! Your relationships are thriving.
		</div>
	{:else}
		<div class="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
			{#each needsNurturing as contact}
				<a
					href="/contacts/{contact.id}"
					class="group flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors"
				>
					<PlantIcon
						health={calculatePlantHealth(
							daysSince(contact.lastInteraction?.occurred_at || null),
							contact.category?.cadence_days || 30
						)}
					/>
					<div class="flex-1 min-w-0">
						<p class="font-medium text-gray-900 truncate group-hover:text-green-600 group-hover:underline transition-colors">{contact.name}</p>
						<p class="text-sm text-gray-500">
							{#if contact.daysOverdue > 0}
								{contact.daysOverdue} days overdue
							{:else if contact.daysOverdue === 0}
								Due today
							{:else}
								Due in {Math.abs(contact.daysOverdue)} days
							{/if}
						</p>
					</div>
					{#if contact.category}
						<span class="text-xs text-gray-400">{contact.category.name}</span>
					{/if}
				</a>
			{/each}
		</div>
		{#if showViewAll && contacts.filter((c) => c.daysOverdue > -7).length > maxItems}
			<a
				href="/contacts"
				class="block text-center text-sm text-green-600 hover:text-green-700 mt-2"
			>
				View all contacts →
			</a>
		{/if}
	{/if}
</section>
