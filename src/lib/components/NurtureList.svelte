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
	<h2 class="text-base font-semibold text-charcoal mb-2.5 flex items-center gap-2">
		<span>🌱</span> Nurture Soon
	</h2>
	{#if needsNurturing.length === 0}
		<div class="bg-sage-light rounded-xl p-3 text-center text-sage-dark text-sm">
			All caught up! Your relationships are thriving.
		</div>
	{:else}
		<div class="bg-white rounded-xl border border-sage-light/50 divide-y divide-sage-light/30 shadow-sm">
			{#each needsNurturing as contact}
				<a
					href="/contacts/{contact.id}"
					class="group flex items-center gap-2.5 p-2.5 hover:bg-sage-light/30 transition-gentle"
				>
					<PlantIcon
						health={calculatePlantHealth(
							daysSince(contact.lastInteraction?.occurred_at || null),
							contact.category?.cadence_days || 30
						)}
					/>
					<div class="flex-1 min-w-0">
						<p class="font-medium text-sm text-charcoal truncate group-hover:text-sage-dark transition-gentle">{contact.name}</p>
						<p class="text-xs text-soft-gray">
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
						<span class="text-[10px] text-soft-gray/70">{contact.category.name}</span>
					{/if}
				</a>
			{/each}
		</div>
		{#if showViewAll && contacts.filter((c) => c.daysOverdue > -7).length > maxItems}
			<a
				href="/contacts"
				class="block text-center text-xs text-sage hover:text-sage-dark mt-2 transition-gentle"
			>
				View all contacts →
			</a>
		{/if}
	{/if}
</section>
