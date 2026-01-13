<script lang="ts">
	import type { Operation, ConversationMessage } from '$lib/types';

	interface Props {
		messages: ConversationMessage[];
		pendingOperations: Operation[];
		summary: string;
		needsClarification?: boolean;
		isLoading?: boolean;
		onConfirm: () => void;
		onCancel: () => void;
		onFollowUp: (message: string) => void;
	}

	let {
		messages,
		pendingOperations,
		summary,
		needsClarification = false,
		isLoading = false,
		onConfirm,
		onCancel,
		onFollowUp
	}: Props = $props();

	let followUpInput = $state('');

	function handleFollowUp() {
		if (followUpInput.trim() && !isLoading) {
			onFollowUp(followUpInput.trim());
			followUpInput = '';
		}
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			handleFollowUp();
		}
	}

	function getOperationLabel(op: Operation): string {
		switch (op.type) {
			case 'create_contact':
				return `Add contact: ${op.name}`;
			case 'create_interaction':
				return `Log ${op.interaction_type}${op.scheduled_for ? ' (scheduled)' : ''}`;
			case 'update_interaction':
				return 'Update interaction';
			case 'update_contact':
				return 'Update contact info';
			default:
				return 'Operation';
		}
	}

	function getOperationIcon(op: Operation): string {
		switch (op.type) {
			case 'create_contact':
				return '+';
			case 'create_interaction':
				return op.scheduled_for ? 'S' : 'L';
			case 'update_interaction':
				return 'U';
			case 'update_contact':
				return 'E';
			default:
				return '?';
		}
	}
</script>

<div class="bg-white border-2 border-green-200 rounded-xl shadow-sm overflow-hidden">
	<!-- Header -->
	<div class="flex items-center justify-between px-4 py-3 bg-green-50 border-b border-green-100">
		<span class="text-sm font-medium text-green-700">Assistant</span>
		<button onclick={onCancel} class="text-gray-400 hover:text-gray-600" aria-label="Close">
			<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
			</svg>
		</button>
	</div>

	<!-- Conversation history (if any previous messages) -->
	{#if messages.length > 0}
		<div class="max-h-40 overflow-y-auto border-b border-gray-100">
			{#each messages as msg}
				<div class="px-4 py-2 {msg.role === 'user' ? 'bg-gray-50' : 'bg-white'}">
					<p class="text-xs text-gray-400 mb-1">{msg.role === 'user' ? 'You' : 'Assistant'}</p>
					<p class="text-sm text-gray-700">{msg.content}</p>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Current response -->
	<div class="p-4">
		<!-- Summary message -->
		<p class="text-gray-800 mb-3">{summary}</p>

		<!-- Operations preview (if not just clarification) -->
		{#if pendingOperations.length > 0 && !needsClarification}
			<div class="mb-4 space-y-1">
				{#each pendingOperations as op}
					<div class="flex items-center gap-2 text-sm">
						<span class="w-5 h-5 flex items-center justify-center bg-green-100 text-green-700 rounded text-xs font-medium">
							{getOperationIcon(op)}
						</span>
						<span class="text-gray-600">{getOperationLabel(op)}</span>
					</div>
				{/each}
			</div>
		{/if}

		<!-- Follow-up input -->
		<div class="relative mb-3">
			<input
				type="text"
				bind:value={followUpInput}
				onkeydown={handleKeyDown}
				placeholder={needsClarification ? "Type your answer..." : "Or refine: 'make it 7pm instead'..."}
				disabled={isLoading}
				class="w-full px-3 py-2 pr-10 border border-gray-200 rounded-lg focus:border-green-500 focus:outline-none text-sm disabled:bg-gray-50"
			/>
			{#if followUpInput.trim()}
				<button
					onclick={handleFollowUp}
					disabled={isLoading}
					aria-label="Send follow-up"
					class="absolute right-2 top-1/2 -translate-y-1/2 text-green-600 hover:text-green-700 disabled:text-gray-300"
				>
					<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
					</svg>
				</button>
			{/if}
		</div>

		<!-- Action buttons -->
		{#if !needsClarification && pendingOperations.length > 0}
			<div class="flex gap-2">
				<button
					onclick={onCancel}
					disabled={isLoading}
					class="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
				>
					Cancel
				</button>
				<button
					onclick={onConfirm}
					disabled={isLoading}
					class="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
				>
					{#if isLoading}
						<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
							<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
							<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
						</svg>
						<span>Saving...</span>
					{:else}
						<span>Confirm</span>
					{/if}
				</button>
			</div>
		{:else if needsClarification}
			<p class="text-xs text-gray-400 text-center">Type your response above</p>
		{/if}
	</div>
</div>
