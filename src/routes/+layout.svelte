<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import OfflineIndicator from '$lib/components/OfflineIndicator.svelte';
</script>

<OfflineIndicator />

<div class="min-h-screen bg-cream">
	<!-- Desktop Navigation (hidden on mobile) -->
	<nav class="hidden sm:block bg-white/80 backdrop-blur-sm shadow-sm border-b border-sage-light">
		<div class="container mx-auto px-4">
			<div class="flex items-center justify-between h-14">
				<a href="/" class="text-xl font-bold text-sage-dark">Roots</a>
				<div class="flex space-x-6">
					<a
						href="/"
						class="px-3 py-2 text-sm font-medium transition-gentle hover:text-sage"
						class:text-sage={$page.url.pathname === '/'}
						class:text-soft-gray={$page.url.pathname !== '/'}
					>
						Home
					</a>
					<a
						href="/contacts"
						class="px-3 py-2 text-sm font-medium transition-gentle hover:text-sage"
						class:text-sage={$page.url.pathname.startsWith('/contacts')}
						class:text-soft-gray={!$page.url.pathname.startsWith('/contacts')}
					>
						Contacts
					</a>
					<a
						href="/calendar"
						class="px-3 py-2 text-sm font-medium transition-gentle hover:text-sage"
						class:text-sage={$page.url.pathname === '/calendar'}
						class:text-soft-gray={$page.url.pathname !== '/calendar'}
					>
						Calendar
					</a>
					<a
						href="/categories"
						class="px-3 py-2 text-sm font-medium transition-gentle hover:text-sage"
						class:text-sage={$page.url.pathname === '/categories'}
						class:text-soft-gray={$page.url.pathname !== '/categories'}
					>
						Categories
					</a>
				</div>
			</div>
		</div>
	</nav>

	<!-- Main content -->
	<main class="pb-20 sm:pb-8">
		<slot />
	</main>

	<!-- Mobile Bottom Navigation -->
	<nav class="sm:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-sage-light safe-area-bottom">
		<div class="flex justify-around items-center h-14">
			<a
				href="/"
				class="flex flex-col items-center justify-center w-full h-full transition-gentle"
				class:text-sage={$page.url.pathname === '/'}
				class:text-soft-gray={$page.url.pathname !== '/'}
			>
				<span class="text-lg">🏠</span>
				<span class="text-[10px] mt-0.5 font-medium">Home</span>
			</a>
			<a
				href="/contacts"
				class="flex flex-col items-center justify-center w-full h-full transition-gentle"
				class:text-sage={$page.url.pathname.startsWith('/contacts')}
				class:text-soft-gray={!$page.url.pathname.startsWith('/contacts')}
			>
				<span class="text-lg">👥</span>
				<span class="text-[10px] mt-0.5 font-medium">Contacts</span>
			</a>
			<a
				href="/calendar"
				class="flex flex-col items-center justify-center w-full h-full transition-gentle"
				class:text-sage={$page.url.pathname === '/calendar'}
				class:text-soft-gray={$page.url.pathname !== '/calendar'}
			>
				<span class="text-lg">📅</span>
				<span class="text-[10px] mt-0.5 font-medium">Calendar</span>
			</a>
			<a
				href="/categories"
				class="flex flex-col items-center justify-center w-full h-full transition-gentle"
				class:text-sage={$page.url.pathname === '/categories'}
				class:text-soft-gray={$page.url.pathname !== '/categories'}
			>
				<span class="text-lg">⚙️</span>
				<span class="text-[10px] mt-0.5 font-medium">Settings</span>
			</a>
		</div>
	</nav>
</div>

<style>
	.safe-area-bottom {
		padding-bottom: env(safe-area-inset-bottom);
	}
</style>
