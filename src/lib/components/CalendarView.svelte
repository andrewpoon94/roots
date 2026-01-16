<script lang="ts">
	import type { Contact, Interaction } from '$lib/types';
	import { parseLocalDate } from '$lib/utils/dateUtils';

	interface CalendarEvent {
		id: string;
		type: 'interaction' | 'birthday';
		subtype?: 'scheduled' | 'past'; // For interactions: scheduled (future) vs past (occurred)
		title: string;
		contactIds: string[];
		date: Date;
		time?: string;
		location?: string;
	}

	interface Props {
		scheduledInteractions: (Interaction & { contacts?: Contact[] })[];
		contacts: Contact[];
	}

	let { scheduledInteractions, contacts }: Props = $props();

	function formatContactNames(eventContacts?: Contact[]): string {
		if (!eventContacts || eventContacts.length === 0) return 'Unknown';
		if (eventContacts.length === 1) return eventContacts[0].name;
		if (eventContacts.length === 2) return `${eventContacts[0].name} & ${eventContacts[1].name}`;
		return `${eventContacts[0].name} +${eventContacts.length - 1}`;
	}

	let currentDate = $state(new Date());

	const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const MONTHS = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];

	let currentMonth = $derived(currentDate.getMonth());
	let currentYear = $derived(currentDate.getFullYear());

	// Get calendar days for current month
	let calendarDays = $derived.by(() => {
		const firstDay = new Date(currentYear, currentMonth, 1);
		const lastDay = new Date(currentYear, currentMonth + 1, 0);
		const startPadding = firstDay.getDay();
		const totalDays = lastDay.getDate();

		const days: (number | null)[] = [];

		// Add padding for days before month starts
		for (let i = 0; i < startPadding; i++) {
			days.push(null);
		}

		// Add all days of the month
		for (let i = 1; i <= totalDays; i++) {
			days.push(i);
		}

		return days;
	});

	// Build events map for quick lookup
	let eventsMap = $derived.by(() => {
		const map = new Map<string, CalendarEvent[]>();

		// Add interactions (both scheduled and past)
		scheduledInteractions.forEach((interaction) => {
			// Use scheduled_for if available, otherwise use occurred_at
			const dateStr = interaction.scheduled_for || interaction.occurred_at;
			if (!dateStr) return;

			const date = parseLocalDate(dateStr);
			if (date.getMonth() !== currentMonth || date.getFullYear() !== currentYear) return;

			const isPast = !interaction.scheduled_for && !!interaction.occurred_at;
			const key = date.getDate().toString();
			const existing = map.get(key) || [];
			existing.push({
				id: interaction.id,
				type: 'interaction',
				subtype: isPast ? 'past' : 'scheduled',
				title: formatContactNames(interaction.contacts),
				contactIds: interaction.contacts?.map((c) => c.id) || [],
				date: date,
				time: date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
				location: interaction.location || undefined
			});
			map.set(key, existing);
		});

		// Add birthdays (handles both MM-DD and legacy YYYY-MM-DD formats)
		contacts.forEach((contact) => {
			if (!contact.birthday) return;
			const parts = contact.birthday.split('-');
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
				return;
			}
			if (month !== currentMonth) return;

			const bday = new Date(currentYear, month, day);
			const key = day.toString();
			const existing = map.get(key) || [];
			existing.push({
				id: `bday-${contact.id}`,
				type: 'birthday',
				title: contact.name,
				contactIds: [contact.id],
				date: bday
			});
			map.set(key, existing);
		});

		return map;
	});

	function prevMonth() {
		currentDate = new Date(currentYear, currentMonth - 1, 1);
	}

	function nextMonth() {
		currentDate = new Date(currentYear, currentMonth + 1, 1);
	}

	function goToToday() {
		currentDate = new Date();
	}

	function isToday(day: number): boolean {
		const today = new Date();
		return (
			day === today.getDate() &&
			currentMonth === today.getMonth() &&
			currentYear === today.getFullYear()
		);
	}
</script>

<div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
	<!-- Calendar Header -->
	<div class="flex items-center justify-between p-4 border-b border-gray-200">
		<button
			onclick={prevMonth}
			class="p-2 hover:bg-gray-100 rounded-lg transition-colors"
			aria-label="Previous month"
		>
			<svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
			</svg>
		</button>
		<div class="flex items-center gap-3">
			<h2 class="text-lg font-semibold text-gray-900">
				{MONTHS[currentMonth]} {currentYear}
			</h2>
			<button
				onclick={goToToday}
				class="text-xs text-green-600 hover:text-green-700 px-2 py-1 border border-green-200 rounded hover:bg-green-50 transition-colors"
			>
				Today
			</button>
		</div>
		<button
			onclick={nextMonth}
			class="p-2 hover:bg-gray-100 rounded-lg transition-colors"
			aria-label="Next month"
		>
			<svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
			</svg>
		</button>
	</div>

	<!-- Day Headers -->
	<div class="grid grid-cols-7 border-b border-gray-200">
		{#each DAYS as day}
			<div class="py-2 text-center text-xs font-medium text-gray-500 uppercase">
				{day}
			</div>
		{/each}
	</div>

	<!-- Calendar Grid -->
	<div class="grid grid-cols-7">
		{#each calendarDays as day, index}
			{@const events = day ? eventsMap.get(day.toString()) || [] : []}
			{@const hasEvents = events.length > 0}
			<div
				class="min-h-[80px] sm:min-h-[100px] border-b border-r border-gray-100 p-1 {index % 7 === 0 ? 'border-l-0' : ''}"
				class:bg-gray-50={day === null}
			>
				{#if day !== null}
					<div class="flex flex-col h-full">
						<span
							class="inline-flex items-center justify-center w-6 h-6 text-sm rounded-full {isToday(day)
								? 'bg-green-600 text-white font-medium'
								: 'text-gray-700'}"
						>
							{day}
						</span>
						<div class="flex-1 mt-1 space-y-1 overflow-hidden">
							{#each events.slice(0, 2) as event}
								<a
									href="/contacts/{event.contactIds[0] || ''}"
									class="block text-xs truncate rounded px-1 py-0.5 transition-colors {event.type === 'birthday'
										? 'bg-pink-100 text-pink-700 hover:bg-pink-200'
										: event.subtype === 'past'
											? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
											: 'bg-green-100 text-green-700 hover:bg-green-200'}"
								>
									{#if event.type === 'birthday'}
										🎂
									{:else if event.subtype === 'past'}
										✓
									{:else}
										☕
									{/if}
									<span class="hidden sm:inline">{event.title}</span>
									<span class="sm:hidden">{event.title.slice(0, 3)}</span>
								</a>
							{/each}
							{#if events.length > 2}
								<span class="text-xs text-gray-500 px-1">+{events.length - 2} more</span>
							{/if}
						</div>
					</div>
				{/if}
			</div>
		{/each}
	</div>

	<!-- Legend -->
	<div class="p-3 border-t border-gray-200 flex flex-wrap gap-4 text-xs text-gray-600">
		<span class="flex items-center gap-1">
			<span class="w-3 h-3 rounded bg-green-100"></span> Scheduled
		</span>
		<span class="flex items-center gap-1">
			<span class="w-3 h-3 rounded bg-blue-100"></span> Past
		</span>
		<span class="flex items-center gap-1">
			<span class="w-3 h-3 rounded bg-pink-100"></span> Birthdays
		</span>
	</div>
</div>
