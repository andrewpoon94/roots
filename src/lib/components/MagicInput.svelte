<script lang="ts">
	import type { AgenticResponse } from '$lib/types';
	import { isOnline } from '$lib/stores/networkStatus';

	let input = $state('');
	let isLoading = $state(false);
	let error = $state<string | null>(null);

	interface Props {
		onParsed: (response: AgenticResponse, originalInput: string) => void;
		placeholder?: string;
		prefill?: string;
		disabled?: boolean;
	}

	let { onParsed, placeholder = 'What happened? (e.g., "Texted mom, she\'s doing well")', prefill = '', disabled = false }: Props = $props();

	// Derived: component is disabled when offline or explicitly disabled
	let isDisabled = $derived(disabled || !$isOnline);

	$effect(() => {
		if (prefill) {
			input = prefill;
		}
	});

	async function handleSubmit() {
		if (!input.trim() || isDisabled) return;

		isLoading = true;
		error = null;

		try {
			const response = await fetch('/api/parse', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					input: input.trim(),
					timezoneOffset: new Date().getTimezoneOffset()
				})
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || 'Failed to parse input');
			}

			// New agentic format returns operations and summary directly
			if (data.operations !== undefined && data.summary !== undefined) {
				const originalInput = input.trim();
				onParsed(data as AgenticResponse, originalInput);
				input = '';
			} else if (data.error) {
				throw new Error(data.error);
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Something went wrong';
		} finally {
			isLoading = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			handleSubmit();
		}
	}
</script>

<div class="w-full">
	<div class="relative">
		<textarea
			rows="3"
			bind:value={input}
			onkeydown={handleKeydown}
			placeholder={$isOnline ? placeholder : 'Offline - cannot submit'}
			disabled={isLoading || isDisabled}
			class="w-full px-5 py-4 pr-14 text-base border-2 border-sage/40 rounded-2xl bg-white shadow-sm focus:border-sage focus:shadow-md focus:outline-none disabled:bg-gray-50 disabled:cursor-not-allowed transition-gentle placeholder:text-soft-gray/60 resize-none"
		></textarea>
		<button
			onclick={handleSubmit}
			disabled={isLoading || isDisabled || !input.trim()}
			class="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-sage hover:text-sage-dark disabled:text-gray-300 disabled:cursor-not-allowed transition-gentle"
			aria-label="Submit"
		>
			{#if isLoading}
				<svg class="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
					<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
					<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
				</svg>
			{:else}
				<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
				</svg>
			{/if}
		</button>
	</div>
	{#if error}
		<p class="mt-2 text-xs text-blush-dark">{error}</p>
	{/if}
</div>
