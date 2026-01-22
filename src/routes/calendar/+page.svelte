<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import type { Contact, Interaction } from '$lib/types';
	import CalendarView from '$lib/components/CalendarView.svelte';
	import UpcomingList from '$lib/components/UpcomingList.svelte';
	import { parseLocalDate } from '$lib/utils/dateUtils';

	let contacts = $state<Contact[]>([]);
	let scheduledInteractions = $state<(Interaction & { contacts?: Contact[] })[]>([]);
	let upcomingInteractions = $state<(Interaction & { contacts?: Contact[] })[]>([]);
	let isLoading = $state(true);

	// Derived stats for "This Month" section
	let thisMonth = $derived(new Date().getMonth());
	let thisYear = $derived(new Date().getFullYear());
	let monthInteractions = $derived(
		scheduledInteractions.filter((m) => {
			if (!m.scheduled_for) return false;
			const d = parseLocalDate(m.scheduled_for);
			return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
		})
	);
	let monthBirthdays = $derived(
		contacts.filter((c) => {
			if (!c.birthday) return false;
			const d = new Date(c.birthday + 'T00:00:00');
			return d.getMonth() === thisMonth;
		})
	);

	onMount(() => {
		loadData();
	});

	async function loadData() {
		isLoading = true;
		await Promise.all([loadContacts(), loadScheduledInteractions()]);
		isLoading = false;
	}

	async function loadContacts() {
		const { data } = await supabase.from('contacts').select('*');
		if (data) contacts = data;
	}

	async function loadScheduledInteractions() {
		// Get all interactions with either scheduled_for or occurred_at
		const { data } = await supabase
			.from('interactions')
			.select('*, interaction_contacts(contact:contacts(*))')
			.or('scheduled_for.not.is.null,occurred_at.not.is.null')
			.order('scheduled_for', { ascending: true, nullsFirst: false });

		if (data) {
			// Transform junction table data to contacts array
			scheduledInteractions = data.map((interaction) => ({
				...interaction,
				contacts: (interaction.interaction_contacts as { contact: Contact }[])?.map(
					(ic) => ic.contact
				)
			})) as (Interaction & { contacts?: Contact[] })[];

			// Filter for upcoming only (scheduled future interactions)
			const now = new Date();
			upcomingInteractions = scheduledInteractions
				.filter((m) => m.scheduled_for && parseLocalDate(m.scheduled_for) >= now)
				.slice(0, 5);
		}
	}
</script>

<div class="container mx-auto px-4 py-4 max-w-4xl">
	<h1 class="text-xl font-bold text-charcoal mb-5">Calendar</h1>

	{#if isLoading}
		<div class="text-center py-8 text-soft-gray text-sm">Loading...</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
			<!-- Calendar View -->
			<div class="lg:col-span-2">
				<CalendarView {scheduledInteractions} {contacts} />
			</div>

			<!-- Sidebar -->
			<div class="space-y-5">
				<!-- Upcoming Interactions -->
				<UpcomingList interactions={upcomingInteractions} showViewAll={false} />

				<!-- Quick Stats -->
				<div class="bg-white rounded-xl border border-sage-light/50 p-3 shadow-sm">
					<h3 class="font-semibold text-sm text-charcoal mb-2.5">This Month</h3>
					<div class="space-y-1.5 text-xs">
						<div class="flex justify-between">
							<span class="text-soft-gray">Scheduled interactions</span>
							<span class="font-medium text-charcoal">{monthInteractions.length}</span>
						</div>
						<div class="flex justify-between">
							<span class="text-soft-gray">Birthdays</span>
							<span class="font-medium text-charcoal">{monthBirthdays.length}</span>
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}
</div>
