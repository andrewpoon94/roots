<script lang="ts">
	import type { PlantHealth } from '$lib/types';

	export let health: PlantHealth;
	export let size: 'sm' | 'md' | 'lg' = 'md';

	const icons: Record<PlantHealth, string> = {
		thriving: '🌳',
		healthy: '🌿',
		'needs-attention': '🌱',
		wilting: '🥀',
		dead: '💀'
	};

	const sizes = {
		sm: 'text-lg',
		md: 'text-2xl',
		lg: 'text-4xl'
	};
</script>

<span class={sizes[size]} title={health} role="img" aria-label={health}>
	{icons[health]}
</span>
