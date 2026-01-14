<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
</script>

<div class="min-h-screen bg-gray-50">
	<!-- Desktop Navigation (hidden on mobile) -->
	<nav class="hidden sm:block bg-white shadow-sm">
		<div class="container mx-auto px-4">
			<div class="flex items-center justify-between h-16">
				<a href="/" class="text-2xl font-bold text-green-600">Roots</a>
				<div class="flex space-x-6">
					<a
						href="/"
						class="px-3 py-2 text-sm font-medium transition-colors hover:text-green-600"
						class:text-green-600={$page.url.pathname === '/'}
						class:text-gray-700={$page.url.pathname !== '/'}
					>
						Home
					</a>
					<a
						href="/contacts"
						class="px-3 py-2 text-sm font-medium transition-colors hover:text-green-600"
						class:text-green-600={$page.url.pathname.startsWith('/contacts')}
						class:text-gray-700={!$page.url.pathname.startsWith('/contacts')}
					>
						Contacts
					</a>
					<a
						href="/calendar"
						class="px-3 py-2 text-sm font-medium transition-colors hover:text-green-600"
						class:text-green-600={$page.url.pathname === '/calendar'}
						class:text-gray-700={$page.url.pathname !== '/calendar'}
					>
						Calendar
					</a>
					<a
						href="/categories"
						class="px-3 py-2 text-sm font-medium transition-colors hover:text-green-600"
						class:text-green-600={$page.url.pathname === '/categories'}
						class:text-gray-700={$page.url.pathname !== '/categories'}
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
	<nav class="sm:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom">
		<div class="flex justify-around items-center h-16">
			<a
				href="/"
				class="flex flex-col items-center justify-center w-full h-full transition-colors"
				class:text-green-600={$page.url.pathname === '/'}
				class:text-gray-500={$page.url.pathname !== '/'}
			>
				<span class="text-xl">🏠</span>
				<span class="text-xs mt-0.5">Home</span>
			</a>
			<a
				href="/contacts"
				class="flex flex-col items-center justify-center w-full h-full transition-colors"
				class:text-green-600={$page.url.pathname.startsWith('/contacts')}
				class:text-gray-500={!$page.url.pathname.startsWith('/contacts')}
			>
				<span class="text-xl">👥</span>
				<span class="text-xs mt-0.5">Contacts</span>
			</a>
			<a
				href="/calendar"
				class="flex flex-col items-center justify-center w-full h-full transition-colors"
				class:text-green-600={$page.url.pathname === '/calendar'}
				class:text-gray-500={$page.url.pathname !== '/calendar'}
			>
				<span class="text-xl">📅</span>
				<span class="text-xs mt-0.5">Calendar</span>
			</a>
			<a
				href="/categories"
				class="flex flex-col items-center justify-center w-full h-full transition-colors"
				class:text-green-600={$page.url.pathname === '/categories'}
				class:text-gray-500={$page.url.pathname !== '/categories'}
			>
				<span class="text-xl">⚙️</span>
				<span class="text-xs mt-0.5">Settings</span>
			</a>
		</div>
	</nav>
</div>

<style>
	.safe-area-bottom {
		padding-bottom: env(safe-area-inset-bottom);
	}
</style>
