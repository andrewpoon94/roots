<script lang="ts">
	import type { Contact, Interaction } from '$lib/types';
	import { interactionIcons } from '$lib/types';
	import { parseLocalDate } from '$lib/utils/dateUtils';

	interface InteractionWithContacts extends Interaction {
		contacts?: Contact[];
	}

	interface Props {
		interactions: InteractionWithContacts[];
		showViewAll?: boolean;
	}

	let { interactions, showViewAll = true }: Props = $props();

	$effect(() => {
		console.log('UpcomingList received interactions:', interactions.map(m => ({ id: m.id, scheduled_for: m.scheduled_for })));
	});

	function formatDate(dateStr: string): string {
		console.log('formatDate called with:', dateStr);
		const date = parseLocalDate(dateStr);
		console.log('Parsed date:', date.toISOString(), 'Local:', date.toLocaleString());
		const now = new Date();
		const isToday = date.toDateString() === now.toDateString();
		const isTomorrow =
			date.toDateString() === new Date(now.getTime() + 86400000).toDateString();

		if (isToday) {
			return `Today at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
		} else if (isTomorrow) {
			return `Tomorrow at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
		}
		return date.toLocaleDateString([], {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
	}

	function getTypeIcon(type: string): string {
		return interactionIcons[type as keyof typeof interactionIcons] || '📝';
	}

	function formatContactNames(contacts?: Contact[]): string {
		if (!contacts || contacts.length === 0) return 'Unknown';
		if (contacts.length === 1) return contacts[0].name;
		if (contacts.length === 2) return `${contacts[0].name} & ${contacts[1].name}`;
		return `${contacts[0].name} +${contacts.length - 1} others`;
	}
</script>

<section class="bg-gradient-to-br from-lavender-light to-lavender/20 border border-lavender/30 rounded-xl p-3 sm:p-4 shadow-sm">
	<div class="flex justify-between items-center mb-3">
		<h2 class="text-base font-semibold text-lavender-dark flex items-center gap-2">
			<span class="text-lg">📅</span> Coming Up
		</h2>
		{#if showViewAll}
			<a
				href="/calendar"
				class="text-xs text-lavender-dark hover:text-lavender transition-gentle"
			>
				View all →
			</a>
		{/if}
	</div>
	{#if interactions.length === 0}
		<div class="bg-white/60 backdrop-blur-sm rounded-lg p-3 text-center text-soft-gray text-sm">
			No upcoming interactions scheduled.
		</div>
	{:else}
		<div class="space-y-2">
			{#each interactions as interaction}
				<a
					href="/contacts/{interaction.contacts?.[0]?.id || ''}"
					class="flex items-start gap-2.5 p-2.5 bg-white/60 backdrop-blur-sm rounded-lg border border-lavender/20 hover:bg-white/80 transition-gentle block"
				>
					<span class="text-base">{getTypeIcon(interaction.type)}</span>
					<div class="flex-1 min-w-0">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="font-medium text-sm text-charcoal truncate">{formatContactNames(interaction.contacts)}</span>
							<span class="bg-lavender/30 text-lavender-dark text-[10px] font-medium px-1.5 py-0.5 rounded-full">
								{interaction.scheduled_for ? formatDate(interaction.scheduled_for) : 'No time set'}
							</span>
						</div>
						{#if interaction.location}
							<p class="text-soft-gray text-xs">📍 {interaction.location}</p>
						{/if}
					</div>
				</a>
			{/each}
		</div>
	{/if}
</section>
