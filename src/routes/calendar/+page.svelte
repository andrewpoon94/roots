<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import type { Contact, Interaction } from '$lib/types';
	import CalendarView from '$lib/components/CalendarView.svelte';
	import UpcomingList from '$lib/components/UpcomingList.svelte';

	let contacts = $state<Contact[]>([]);
	let meetups = $state<(Interaction & { contacts?: Contact[] })[]>([]);
	let upcomingMeetups = $state<(Interaction & { contacts?: Contact[] })[]>([]);
	let isLoading = $state(true);

	// Derived stats for "This Month" section
	let thisMonth = $derived(new Date().getMonth());
	let thisYear = $derived(new Date().getFullYear());
	let monthMeetups = $derived(
		meetups.filter((m) => {
			const d = new Date(m.scheduled_for!);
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
		await Promise.all([loadContacts(), loadMeetups()]);
		isLoading = false;
	}

	async function loadContacts() {
		const { data } = await supabase.from('contacts').select('*');
		if (data) contacts = data;
	}

	async function loadMeetups() {
		// Get all scheduled meetups (past and future) with contacts via junction table
		const { data } = await supabase
			.from('interactions')
			.select('*, interaction_contacts(contact:contacts(*))')
			.not('scheduled_for', 'is', null)
			.order('scheduled_for', { ascending: true });

		if (data) {
			// Transform junction table data to contacts array
			meetups = data.map((interaction) => ({
				...interaction,
				contacts: (interaction.interaction_contacts as { contact: Contact }[])?.map(
					(ic) => ic.contact
				)
			})) as (Interaction & { contacts?: Contact[] })[];

			// Filter for upcoming only
			const now = new Date();
			upcomingMeetups = meetups.filter((m) => new Date(m.scheduled_for!) >= now).slice(0, 5);
		}
	}
</script>

<div class="container mx-auto px-4 py-6 sm:py-8 max-w-4xl">
	<h1 class="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">Calendar</h1>

	{#if isLoading}
		<div class="text-center py-8 text-gray-500">Loading...</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
			<!-- Calendar View -->
			<div class="lg:col-span-2">
				<CalendarView {meetups} {contacts} />
			</div>

			<!-- Sidebar -->
			<div class="space-y-6">
				<!-- Upcoming Meetups -->
				<UpcomingList meetups={upcomingMeetups} showViewAll={false} />

				<!-- Quick Stats -->
				<div class="bg-white rounded-xl border border-gray-200 p-4">
					<h3 class="font-semibold text-gray-900 mb-3">This Month</h3>
					<div class="space-y-2 text-sm">
						<div class="flex justify-between">
							<span class="text-gray-600">Scheduled meetups</span>
							<span class="font-medium text-gray-900">{monthMeetups.length}</span>
						</div>
						<div class="flex justify-between">
							<span class="text-gray-600">Birthdays</span>
							<span class="font-medium text-gray-900">{monthBirthdays.length}</span>
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}
</div>
