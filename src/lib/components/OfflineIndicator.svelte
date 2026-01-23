<script lang="ts">
	import { isOnline } from '$lib/stores/networkStatus';
	import { fly } from 'svelte/transition';
</script>

{#if !$isOnline}
	<div
		transition:fly={{ y: -20, duration: 200 }}
		class="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-white text-center py-2 px-4 text-sm font-medium shadow-md"
	>
		You are offline. Showing cached data.
	</div>
{/if}
