<script lang="ts">
	import type { ParsedInteraction } from '../../routes/api/parse/+server';
	import type { Category } from '$lib/types';
	import { interactionIcons } from '$lib/types';
	import { parseLocalDate } from '$lib/utils/dateUtils';

	interface Props {
		parsed: ParsedInteraction;
		categories: Category[];
		onConfirm: (parsed: ParsedInteraction) => void;
		onCancel: () => void;
		onSelectContact?: (contactId: string, forName?: string) => void;
		onAddNewContact?: (name: string, categoryId: string) => void;
	}

	let { parsed, categories, onConfirm, onCancel, onSelectContact, onAddNewContact }: Props = $props();

	let selectedCategoryId = $state('');
	let newContactName = $state('');

	// Format contact names for display
	function formatContactNames(): string {
		const names = parsed.contact_names || (parsed.contact_name ? [parsed.contact_name] : []);
		if (names.length === 0) return 'Unknown';
		if (names.length === 1) return names[0];
		if (names.length === 2) return `${names[0]} & ${names[1]}`;
		return `${names[0]}, ${names[1]} +${names.length - 2} more`;
	}

	$effect(() => {
		if (categories.length > 0 && !selectedCategoryId) {
			selectedCategoryId = categories[0].id;
		}
		if (parsed.is_new_contact && parsed.contact_name) {
			newContactName = parsed.contact_name;
		}
	});

	function getActionLabel(action: string): string {
		switch (action) {
			case 'log_interaction':
				return 'Log Interaction';
			case 'schedule_meetup':
				return 'Schedule Meetup';
			case 'schedule_recurring':
				return 'Schedule Recurring';
			case 'update_contact':
				return 'Update Contact';
			case 'add_contact':
				return 'Add New Contact';
			default:
				return 'Action';
		}
	}

	function getTypeIcon(type: string | undefined): string {
		if (!type) return '📝';
		return interactionIcons[type as keyof typeof interactionIcons] || '📝';
	}

	function formatTiming(timing: string | undefined, isScheduled: boolean | undefined): string {
		if (!timing) return isScheduled ? 'No time set' : 'Just now';

		try {
			const date = parseLocalDate(timing);
			const now = new Date();
			const isToday = date.toDateString() === now.toDateString();
			const isTomorrow = date.toDateString() === new Date(now.getTime() + 86400000).toDateString();

			if (isToday) {
				return `Today at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
			} else if (isTomorrow) {
				return `Tomorrow at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
			} else {
				return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
			}
		} catch {
			return timing;
		}
	}

	function formatRecurringDate(timing: string): string {
		try {
			const date = parseLocalDate(timing);
			return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
		} catch {
			return timing;
		}
	}

	function handleConfirm() {
		onConfirm(parsed);
	}

	function handleSelectContact(contactId: string, forName?: string) {
		if (onSelectContact) {
			onSelectContact(contactId, forName);
		}
	}

	function handleAddNew() {
		if (onAddNewContact && newContactName.trim()) {
			onAddNewContact(newContactName.trim(), selectedCategoryId);
		}
	}
</script>

<div class="bg-white border-2 border-green-200 rounded-xl p-4 shadow-sm">
	<div class="flex items-center justify-between mb-3">
		<span class="text-sm font-medium text-green-700 bg-green-50 px-2 py-1 rounded">
			{getActionLabel(parsed.action)}
		</span>
		<button onclick={onCancel} class="text-gray-400 hover:text-gray-600" aria-label="Close">
			<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
			</svg>
		</button>
	</div>

	{#if parsed.ambiguous_contact_names && parsed.ambiguous_contact_names.length > 0}
		<!-- Multi-contact ambiguous selection -->
		<div class="mb-4 space-y-4">
			{#each parsed.ambiguous_contact_names as ambiguous}
				<div>
					<p class="text-sm text-gray-600 mb-2">Which "{ambiguous.name}"?</p>
					<div class="space-y-2">
						{#each ambiguous.matches as contact}
							<button
								onclick={() => handleSelectContact(contact.id, ambiguous.name)}
								class="w-full text-left px-3 py-2 border border-gray-200 rounded-lg hover:border-green-500 hover:bg-green-50"
							>
								{contact.name}
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{:else if parsed.ambiguous_contacts && parsed.ambiguous_contacts.length > 0}
		<!-- Single ambiguous contact selection (legacy) -->
		<div class="mb-4">
			<p class="text-sm text-gray-600 mb-2">Which {parsed.contact_name}?</p>
			<div class="space-y-2">
				{#each parsed.ambiguous_contacts as contact}
					<button
						onclick={() => handleSelectContact(contact.id)}
						class="w-full text-left px-3 py-2 border border-gray-200 rounded-lg hover:border-green-500 hover:bg-green-50"
					>
						{contact.name}
					</button>
				{/each}
			</div>
		</div>
	{:else if parsed.is_new_contact}
		<!-- New contact prompt -->
		<div class="space-y-3">
			<p class="text-sm text-gray-600">
				I don't know this person yet. Add them as a new contact?
			</p>
			{#if categories.length === 0}
				<div class="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-700">
					You need to create a category first. <a href="/categories" class="underline font-medium">Go to Categories</a>
				</div>
				<button
					onclick={onCancel}
					class="w-full px-4 py-2 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50"
				>
					Cancel
				</button>
			{:else}
				<div>
					<label for="new-contact-name" class="block text-xs font-medium text-soft-gray mb-1">Name</label>
					<input
						id="new-contact-name"
						type="text"
						bind:value={newContactName}
						placeholder="Contact name"
						class="w-full px-3 py-2 border border-sage-light rounded-lg text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
					/>
				</div>
				<div>
					<label for="new-contact-category" class="block text-xs font-medium text-soft-gray mb-1">Category</label>
					<select
						id="new-contact-category"
						bind:value={selectedCategoryId}
						class="w-full px-3 py-2 border border-sage-light rounded-lg text-sm focus:ring-2 focus:ring-sage/30 focus:border-sage transition-gentle"
					>
						{#each categories as category}
							<option value={category.id}>{category.name}</option>
						{/each}
					</select>
				</div>
				<div class="flex gap-2 pt-2">
					<button
						onclick={onCancel}
						class="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50"
					>
						Cancel
					</button>
					<button
						onclick={handleAddNew}
						disabled={!newContactName.trim()}
						class="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
					>
						Add Contact
					</button>
				</div>
			{/if}
		</div>
	{:else}
		<!-- Normal confirmation view -->
		<div class="space-y-3">
			<div class="flex items-center gap-3">
				<span class="text-2xl">{getTypeIcon(parsed.interaction_type)}</span>
				<div>
					<p class="font-medium text-gray-900">{formatContactNames()}</p>
					{#if parsed.interaction_type}
						<p class="text-sm text-gray-500 capitalize">{parsed.interaction_type}</p>
					{/if}
				</div>
			</div>

			{#if parsed.action === 'schedule_recurring' && parsed.recurring_dates && parsed.recurring_dates.length > 0}
				<!-- Recurring events display -->
				<div class="space-y-2">
					{#if parsed.recurrence_description}
						<div class="flex items-center gap-2 text-sm font-medium text-green-700">
							<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
							</svg>
							<span>{parsed.recurrence_description}</span>
						</div>
					{/if}
					<div class="bg-gray-50 rounded-lg p-3 max-h-32 overflow-y-auto">
						<p class="text-xs text-gray-500 mb-2">{parsed.recurring_dates.length} events:</p>
						<div class="space-y-1">
							{#each parsed.recurring_dates as dateStr}
								<div class="flex items-center gap-2 text-sm text-gray-600">
									<svg class="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
									</svg>
									<span>{formatRecurringDate(dateStr)}</span>
								</div>
							{/each}
						</div>
					</div>
				</div>
			{:else if parsed.timing || parsed.is_scheduled !== undefined}
				<div class="flex items-center gap-2 text-sm text-gray-600">
					<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
					</svg>
					<span>{formatTiming(parsed.timing, parsed.is_scheduled)}</span>
				</div>
			{/if}

			{#if parsed.location}
				<div class="flex items-center gap-2 text-sm text-gray-600">
					<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
					</svg>
					<span class="capitalize">{parsed.location}</span>
				</div>
			{/if}

			{#if parsed.notes}
				<div class="bg-gray-50 rounded-lg p-3 text-sm text-gray-600">
					"{parsed.notes}"
				</div>
			{/if}

			{#if parsed.action === 'update_contact' && parsed.field}
				<div class="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
					Update {parsed.field}: <strong>{parsed.value}</strong>
				</div>
			{/if}

			<div class="flex gap-2 pt-2">
				<button
					onclick={onCancel}
					class="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50"
				>
					Cancel
				</button>
				<button
					onclick={handleConfirm}
					class="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
				>
					Confirm
				</button>
			</div>
		</div>
	{/if}
</div>
