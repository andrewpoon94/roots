<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
</script>

<div class="min-h-screen bg-gray-50">
	<!-- Navigation -->
	<nav class="bg-white shadow-sm">
		<div class="container mx-auto px-4">
			<div class="flex items-center justify-between h-16">
				<div class="flex space-x-8">
					<a
						href="/"
						class="px-3 py-2 text-sm font-medium transition-colors"
						class:text-blue-600={$page.url.pathname === '/'}
						class:text-gray-700={$page.url.pathname !== '/'}
					>
						🏠 Home
					</a>
					<a
						href="/contacts"
						class="px-3 py-2 text-sm font-medium transition-colors"
						class:text-blue-600={$page.url.pathname.startsWith('/contacts')}
						class:text-gray-700={!$page.url.pathname.startsWith('/contacts')}
					>
						👥 Contacts
					</a>
					<a
						href="/calendar"
						class="px-3 py-2 text-sm font-medium transition-colors"
						class:text-blue-600={$page.url.pathname === '/calendar'}
						class:text-gray-700={$page.url.pathname !== '/calendar'}
					>
						📅 Calendar
					</a>
					<a
						href="/categories"
						class="px-3 py-2 text-sm font-medium transition-colors"
						class:text-blue-600={$page.url.pathname === '/categories'}
						class:text-gray-700={$page.url.pathname !== '/categories'}
					>
						⚙️ Categories
					</a>
				</div>
			</div>
		</div>
	</nav>

	<!-- Main content -->
	<main class="pb-16">
		<slot />
	</main>
</div>
