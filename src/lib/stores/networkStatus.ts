import { readable } from 'svelte/store';
import { browser } from '$app/environment';

/**
 * A readable store that tracks the browser's online/offline status.
 * Returns true when online, false when offline.
 * Server-side always returns true.
 */
export const isOnline = readable<boolean>(true, (set) => {
	if (!browser) {
		// Server-side: always online
		return;
	}

	// Set initial value
	set(navigator.onLine);

	// Listen for online/offline events
	const handleOnline = () => set(true);
	const handleOffline = () => set(false);

	window.addEventListener('online', handleOnline);
	window.addEventListener('offline', handleOffline);

	// Cleanup
	return () => {
		window.removeEventListener('online', handleOnline);
		window.removeEventListener('offline', handleOffline);
	};
});
