/**
 * Date utilities for consistent local time handling across the app.
 * All dates are stored and compared as local time (no UTC conversion).
 */

/**
 * Creates a local ISO string (without Z suffix) for consistent date comparisons.
 * Use this instead of toISOString() which converts to UTC.
 */
export function toLocalISOString(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	const hours = String(date.getHours()).padStart(2, '0');
	const minutes = String(date.getMinutes()).padStart(2, '0');
	const seconds = String(date.getSeconds()).padStart(2, '0');
	return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

/**
 * Gets today's date as YYYY-MM-DD string in local time.
 */
export function getTodayString(): string {
	const now = new Date();
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Extracts YYYY-MM-DD from a date string, handling both UTC (Z suffix) and local formats.
 * For UTC dates, converts to local date first.
 */
export function getDateString(dateStr: string): string {
	if (dateStr.endsWith('Z')) {
		const date = new Date(dateStr);
		return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
	}
	return dateStr.slice(0, 10);
}

/**
 * Parses a date string to a Date object, handling both UTC and local formats.
 * - If ends with 'Z', parses as UTC (browser default)
 * - Otherwise, treats as local time
 */
export function parseLocalDate(dateStr: string): Date {
	if (dateStr.endsWith('Z')) {
		return new Date(dateStr);
	}
	// For local dates without time, add noon to avoid date boundary issues
	if (!dateStr.includes('T')) {
		return new Date(dateStr + 'T12:00:00');
	}
	return new Date(dateStr);
}
