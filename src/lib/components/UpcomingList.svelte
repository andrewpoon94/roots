<script lang="ts">
	import type { Contact, Interaction } from '$lib/types';

	interface MeetupWithContacts extends Interaction {
		contacts?: Contact[];
	}

	interface Props {
		meetups: MeetupWithContacts[];
		showViewAll?: boolean;
	}

	let { meetups, showViewAll = true }: Props = $props();

	$effect(() => {
		console.log('UpcomingList received meetups:', meetups.map(m => ({ id: m.id, scheduled_for: m.scheduled_for })));
	});

	function formatDate(dateStr: string): string {
		console.log('formatDate called with:', dateStr);
		const date = new Date(dateStr);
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
		switch (type) {
			case 'text':
				return '💬';
			case 'call':
				return '📞';
			case 'hangout':
				return '🤝';
			case 'meetup':
				return '☕';
			default:
				return '📝';
		}
	}

	function formatContactNames(contacts?: Contact[]): string {
		if (!contacts || contacts.length === 0) return 'Unknown';
		if (contacts.length === 1) return contacts[0].name;
		if (contacts.length === 2) return `${contacts[0].name} & ${contacts[1].name}`;
		return `${contacts[0].name} +${contacts.length - 1} others`;
	}
</script>

<section>
	<h2 class="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
		<span>📅</span> Coming Up
	</h2>
	{#if meetups.length === 0}
		<div class="bg-gray-50 rounded-xl p-4 text-center text-gray-500">
			No upcoming meetups scheduled.
		</div>
	{:else}
		<div class="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
			{#each meetups as meetup}
				<a
					href="/contacts/{meetup.contacts?.[0]?.id || ''}"
					class="flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors"
				>
					<span class="text-xl">{getTypeIcon(meetup.type)}</span>
					<div class="flex-1 min-w-0">
						<p class="font-medium text-gray-900 truncate">{formatContactNames(meetup.contacts)}</p>
						<p class="text-sm text-gray-500">
							{meetup.scheduled_for ? formatDate(meetup.scheduled_for) : 'No time set'}
						</p>
					</div>
					{#if meetup.location}
						<span class="text-xs text-gray-400 capitalize">{meetup.location}</span>
					{/if}
				</a>
			{/each}
		</div>
		{#if showViewAll}
			<a
				href="/calendar"
				class="block text-center text-sm text-green-600 hover:text-green-700 mt-2"
			>
				View calendar →
			</a>
		{/if}
	{/if}
</section>
