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

<div class="bg-white border-2 border-sage/40 rounded-xl shadow-sm overflow-hidden">
	<!-- Header -->
	<div class="flex items-center justify-between px-3 py-2.5 bg-sage-light/50 border-b border-sage/20">
		<span class="text-xs font-medium text-sage-dark">Assistant</span>
		<button onclick={onCancel} class="text-soft-gray hover:text-charcoal transition-gentle" aria-label="Close">
			<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
			</svg>
		</button>
	</div>

	<!-- Conversation history (if any previous messages) -->
	{#if messages.length > 0}
		<div class="max-h-32 overflow-y-auto border-b border-sage-light/30">
			{#each messages as msg}
				<div class="px-3 py-2 {msg.role === 'user' ? 'bg-cream/50' : 'bg-white'}">
					<p class="text-[10px] text-soft-gray mb-0.5">{msg.role === 'user' ? 'You' : 'Assistant'}</p>
					<p class="text-xs text-charcoal">{msg.content}</p>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Current response -->
	<div class="p-3">
		<!-- Summary message -->
		<p class="text-sm text-charcoal mb-2.5">{summary}</p>

		<!-- Operations preview (if not just clarification) -->
		{#if pendingOperations.length > 0 && !needsClarification}
			<div class="mb-3 space-y-1">
				{#each pendingOperations as op}
					<div class="flex items-center gap-2 text-xs">
						<span class="w-4 h-4 flex items-center justify-center bg-sage-light text-sage-dark rounded text-[10px] font-medium">
							{getOperationIcon(op)}
						</span>
						<span class="text-soft-gray">{getOperationLabel(op)}</span>
					</div>
				{/each}
			</div>
		{/if}

		<!-- Follow-up input -->
		<div class="relative mb-2.5">
			<input
				type="text"
				bind:value={followUpInput}
				onkeydown={handleKeyDown}
				placeholder={needsClarification ? "Type your answer..." : "Or refine: 'make it 7pm instead'..."}
				disabled={isLoading}
				class="w-full px-2.5 py-2 pr-8 border border-sage-light rounded-lg focus:ring-2 focus:ring-sage/30 focus:border-sage text-xs disabled:bg-gray-50 transition-gentle placeholder:text-soft-gray/50"
			/>
			{#if followUpInput.trim()}
				<button
					onclick={handleFollowUp}
					disabled={isLoading}
					aria-label="Send follow-up"
					class="absolute right-2 top-1/2 -translate-y-1/2 text-sage hover:text-sage-dark disabled:text-gray-300 transition-gentle"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
					class="flex-1 px-3 py-1.5 border border-sage-light text-soft-gray rounded-lg hover:bg-sage-light/30 disabled:opacity-50 text-xs transition-gentle"
				>
					Cancel
				</button>
				<button
					onclick={onConfirm}
					disabled={isLoading}
					class="flex-1 px-3 py-1.5 bg-sage text-white rounded-lg hover:bg-sage-dark disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs transition-gentle"
				>
					{#if isLoading}
						<svg class="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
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
			<p class="text-[10px] text-soft-gray text-center">Type your response above</p>
		{/if}
	</div>
</div>
