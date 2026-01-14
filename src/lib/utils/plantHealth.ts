import type { PlantHealth } from '$lib/types';
import { parseLocalDate } from './dateUtils';

/**
 * Calculate the health state of a contact based on days since last interaction
 * and their category's cadence.
 *
 * States:
 * - Thriving: ≤50% of cadence elapsed
 * - Healthy: 50-80% of cadence
 * - Needs attention: 80-100% of cadence
 * - Wilting: 100-150% overdue
 * - Dead: >150% overdue
 */
export function calculatePlantHealth(
	daysSinceLastInteraction: number | null,
	cadenceDays: number
): PlantHealth {
	// If no interaction yet, treat as needing attention
	if (daysSinceLastInteraction === null) {
		return 'needs-attention';
	}

	const ratio = daysSinceLastInteraction / cadenceDays;

	if (ratio <= 0.5) {
		return 'thriving';
	} else if (ratio <= 0.8) {
		return 'healthy';
	} else if (ratio <= 1.0) {
		return 'needs-attention';
	} else if (ratio <= 1.5) {
		return 'wilting';
	} else {
		return 'dead';
	}
}

/**
 * Calculate days overdue (positive) or days until due (negative)
 */
export function calculateDaysOverdue(
	daysSinceLastInteraction: number | null,
	cadenceDays: number
): number {
	if (daysSinceLastInteraction === null) {
		return cadenceDays; // Treat as fully overdue
	}
	return daysSinceLastInteraction - cadenceDays;
}

/**
 * Get a human-readable status text for the contact
 */
export function getStatusText(
	daysSinceLastInteraction: number | null,
	cadenceDays: number
): string {
	if (daysSinceLastInteraction === null) {
		return 'No interactions yet';
	}

	const daysOverdue = daysSinceLastInteraction - cadenceDays;

	if (daysOverdue > 0) {
		if (daysOverdue === 1) {
			return '1 day overdue';
		}
		if (daysOverdue < 7) {
			return `${daysOverdue} days overdue`;
		}
		const weeks = Math.floor(daysOverdue / 7);
		if (weeks === 1) {
			return '1 week overdue';
		}
		return `${weeks} weeks overdue`;
	} else if (daysOverdue === 0) {
		return 'Due today';
	} else {
		const daysUntil = Math.abs(daysOverdue);
		if (daysUntil === 1) {
			return 'Due in 1 day';
		}
		return `Due in ${daysUntil} days`;
	}
}

/**
 * Calculate days since a given date
 */
export function daysSince(date: string | Date | null): number | null {
	if (!date) return null;

	let then: Date;
	if (typeof date === 'string') {
		then = parseLocalDate(date);
	} else {
		then = new Date(date);
	}

	const now = new Date();

	// Reset time parts to compare just dates
	then.setHours(0, 0, 0, 0);
	now.setHours(0, 0, 0, 0);

	const diffMs = now.getTime() - then.getTime();
	return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}
