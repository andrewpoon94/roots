/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';

declare let self: ServiceWorkerGlobalScope;

// Create a unique cache name for this deployment
const CACHE = `cache-${version}`;

// Assets to cache immediately on install
const STATIC_ASSETS = [
	...build, // the app itself (JS/CSS bundles)
	...files  // static files from /static
];

// Install: cache static assets
self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE)
			.then((cache) => cache.addAll(STATIC_ASSETS))
			.then(() => self.skipWaiting())
	);
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(
				keys
					.filter((key) => key !== CACHE)
					.map((key) => caches.delete(key))
			))
			.then(() => self.clients.claim())
	);
});

// Helper to check if a request is for an API/data endpoint
function isApiRequest(url: URL): boolean {
	// Supabase API calls
	if (url.hostname.includes('supabase')) return true;
	// Local API routes
	if (url.pathname.startsWith('/api/')) return true;
	// Auth-related
	if (url.pathname.includes('/auth/')) return true;
	return false;
}

// Helper to check if request is for a static asset
function isStaticAsset(url: URL): boolean {
	return STATIC_ASSETS.some((asset) => url.pathname === asset || url.pathname.endsWith(asset));
}

// Fetch handler with different strategies
self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);

	// Only handle same-origin and supabase requests
	if (url.origin !== self.location.origin && !url.hostname.includes('supabase')) {
		return;
	}

	// Skip non-GET requests (mutations should fail when offline)
	if (event.request.method !== 'GET') {
		return;
	}

	// API requests: Network-first (only cache as fallback for offline)
	if (isApiRequest(url)) {
		event.respondWith(networkFirst(event.request));
		return;
	}

	// Static assets: Cache-first (fast loads)
	if (isStaticAsset(url)) {
		event.respondWith(cacheFirst(event.request));
		return;
	}

	// HTML pages (navigation): Network-first with cache fallback
	if (event.request.mode === 'navigate') {
		event.respondWith(networkFirst(event.request));
		return;
	}

	// Everything else: try network, fall back to cache
	event.respondWith(networkFirst(event.request));
});

// Cache-first strategy: fast loads for static assets
async function cacheFirst(request: Request): Promise<Response> {
	const cached = await caches.match(request);
	if (cached) {
		return cached;
	}

	try {
		const response = await fetch(request);
		if (response.ok) {
			const cache = await caches.open(CACHE);
			cache.put(request, response.clone());
		}
		return response;
	} catch {
		// Return a basic offline response if nothing in cache
		return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
	}
}

// Network-first strategy: always fresh data when online
async function networkFirst(request: Request): Promise<Response> {
	try {
		const response = await fetch(request);

		// Cache successful GET responses for offline fallback
		if (response.ok && request.method === 'GET') {
			const cache = await caches.open(CACHE);
			cache.put(request, response.clone());
		}

		return response;
	} catch {
		// Network failed, try cache
		const cached = await caches.match(request);
		if (cached) {
			// Add header to indicate this is cached data
			const headers = new Headers(cached.headers);
			headers.set('X-From-Cache', 'true');
			return new Response(cached.body, {
				status: cached.status,
				statusText: cached.statusText,
				headers
			});
		}

		// Nothing in cache either
		return new Response(
			JSON.stringify({ error: 'You are offline and this data is not cached' }),
			{
				status: 503,
				statusText: 'Service Unavailable',
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}
}
