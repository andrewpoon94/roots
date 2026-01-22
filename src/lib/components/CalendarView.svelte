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

<div class="bg-white rounded-xl border border-sage-light/50 overflow-hidden shadow-sm">
	<!-- Calendar Header -->
	<div class="flex items-center justify-between p-3 border-b border-sage-light/30">
		<button
			onclick={prevMonth}
			class="p-1.5 hover:bg-sage-light/30 rounded-lg transition-gentle"
			aria-label="Previous month"
		>
			<svg class="w-4 h-4 text-soft-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
			</svg>
		</button>
		<div class="flex items-center gap-2.5">
			<h2 class="text-sm font-semibold text-charcoal">
				{MONTHS[currentMonth]} {currentYear}
			</h2>
			<button
				onclick={goToToday}
				class="text-[10px] text-sage hover:text-sage-dark px-1.5 py-0.5 border border-sage-light rounded hover:bg-sage-light/30 transition-gentle"
			>
				Today
			</button>
		</div>
		<button
			onclick={nextMonth}
			class="p-1.5 hover:bg-sage-light/30 rounded-lg transition-gentle"
			aria-label="Next month"
		>
			<svg class="w-4 h-4 text-soft-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
			</svg>
		</button>
	</div>

	<!-- Day Headers -->
	<div class="grid grid-cols-7 border-b border-sage-light/30">
		{#each DAYS as day}
			<div class="py-1.5 text-center text-[10px] font-medium text-soft-gray uppercase">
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
				class="min-h-[70px] sm:min-h-[85px] border-b border-r border-sage-light/20 p-0.5 {index % 7 === 0 ? 'border-l-0' : ''} {day === null ? 'bg-cream/30' : ''}"
			>
				{#if day !== null}
					<div class="flex flex-col h-full">
						<span
							class="inline-flex items-center justify-center w-5 h-5 text-xs rounded-full {isToday(day)
								? 'bg-sage text-white font-medium'
								: 'text-charcoal'}"
						>
							{day}
						</span>
						<div class="flex-1 mt-0.5 space-y-0.5 overflow-hidden">
							{#each events.slice(0, 2) as event}
								<a
									href="/contacts/{event.contactIds[0] || ''}"
									class="block text-[10px] truncate rounded px-0.5 py-0.5 transition-gentle {event.type === 'birthday'
										? 'bg-blush-light text-blush-dark hover:bg-blush/30'
										: event.subtype === 'past'
											? 'bg-lavender-light text-lavender-dark hover:bg-lavender/30'
											: 'bg-sage-light text-sage-dark hover:bg-sage/30'}"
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
								<span class="text-[10px] text-soft-gray px-0.5">+{events.length - 2} more</span>
							{/if}
						</div>
					</div>
				{/if}
			</div>
		{/each}
	</div>

	<!-- Legend -->
	<div class="p-2.5 border-t border-sage-light/30 flex flex-wrap gap-3 text-[10px] text-soft-gray">
		<span class="flex items-center gap-1">
			<span class="w-2.5 h-2.5 rounded bg-sage-light"></span> Scheduled
		</span>
		<span class="flex items-center gap-1">
			<span class="w-2.5 h-2.5 rounded bg-lavender-light"></span> Past
		</span>
		<span class="flex items-center gap-1">
			<span class="w-2.5 h-2.5 rounded bg-blush-light"></span> Birthdays
		</span>
	</div>
</div>
