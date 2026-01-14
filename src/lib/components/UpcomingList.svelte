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

<section class="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 sm:p-6 shadow-sm">
	<div class="flex justify-between items-center mb-4">
		<h2 class="text-lg font-bold text-blue-900 flex items-center gap-2">
			<span class="text-xl">📅</span> Coming Up
		</h2>
		{#if showViewAll}
			<a
				href="/calendar"
				class="text-sm text-blue-600 hover:text-blue-700"
			>
				View all →
			</a>
		{/if}
	</div>
	{#if interactions.length === 0}
		<div class="bg-white/70 backdrop-blur-sm rounded-lg p-4 text-center text-gray-500">
			No upcoming interactions scheduled.
		</div>
	{:else}
		<div class="space-y-2 sm:space-y-3">
			{#each interactions as interaction}
				<a
					href="/contacts/{interaction.contacts?.[0]?.id || ''}"
					class="flex items-start gap-3 p-3 bg-white/70 backdrop-blur-sm rounded-lg border border-blue-100 hover:bg-white/90 transition-colors block"
				>
					<span class="text-lg sm:text-xl">{getTypeIcon(interaction.type)}</span>
					<div class="flex-1 min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<span class="font-medium text-gray-900 truncate">{formatContactNames(interaction.contacts)}</span>
							<span class="bg-blue-100 text-blue-700 text-xs font-medium px-2 py-0.5 rounded-full">
								{interaction.scheduled_for ? formatDate(interaction.scheduled_for) : 'No time set'}
							</span>
						</div>
						{#if interaction.location}
							<p class="text-gray-600 text-xs sm:text-sm">📍 {interaction.location}</p>
						{/if}
					</div>
				</a>
			{/each}
		</div>
	{/if}
</section>
