import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';

const supabase = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY);

/**
 * One-time migration endpoint to convert birthdays from YYYY-MM-DD to MM-DD format.
 *
 * IMPORTANT: Before running this migration, you need to change the column type in Supabase.
 * Run this SQL in your Supabase SQL Editor:
 *
 * -- Step 1: Change birthday column from date to text
 * ALTER TABLE contacts
 * ALTER COLUMN birthday TYPE text
 * USING TO_CHAR(birthday, 'MM-DD');
 *
 * This single command changes the column type AND converts existing dates to MM-DD format.
 * After running this SQL, the migration endpoint is no longer needed.
 */
export const POST: RequestHandler = async () => {
	try {
		// Fetch all contacts with birthdays
		const { data: contacts, error: fetchError } = await supabase
			.from('contacts')
			.select('id, birthday')
			.not('birthday', 'is', null);

		if (fetchError) {
			return json({ error: fetchError.message }, { status: 500 });
		}

		if (!contacts || contacts.length === 0) {
			return json({ message: 'No birthdays to migrate', count: 0 });
		}

		let migratedCount = 0;
		const errors: string[] = [];

		for (const contact of contacts) {
			if (!contact.birthday) continue;

			// Check if already in MM-DD format (2 parts)
			const parts = contact.birthday.split('-');
			if (parts.length === 2) {
				// Already migrated
				continue;
			}

			if (parts.length === 3) {
				// Convert YYYY-MM-DD to MM-DD
				const newBirthday = `${parts[1]}-${parts[2]}`;

				const { error: updateError } = await supabase
					.from('contacts')
					.update({ birthday: newBirthday })
					.eq('id', contact.id);

				if (updateError) {
					errors.push(`Failed to update contact ${contact.id}: ${updateError.message}`);
				} else {
					migratedCount++;
				}
			}
		}

		return json({
			message: 'Migration complete',
			totalContacts: contacts.length,
			migratedCount,
			errors: errors.length > 0 ? errors : undefined
		});
	} catch (error) {
		console.error('Migration error:', error);
		return json({ error: 'Migration failed' }, { status: 500 });
	}
};

/**
 * GET endpoint to check current birthday format status
 */
export const GET: RequestHandler = async () => {
	try {
		const { data: contacts, error } = await supabase
			.from('contacts')
			.select('id, name, birthday')
			.not('birthday', 'is', null);

		if (error) {
			return json({ error: error.message }, { status: 500 });
		}

		const status = contacts?.map(c => {
			const parts = c.birthday?.split('-') || [];
			return {
				id: c.id,
				name: c.name,
				birthday: c.birthday,
				format: parts.length === 2 ? 'MM-DD' : parts.length === 3 ? 'YYYY-MM-DD' : 'unknown'
			};
		});

		return json({ contacts: status });
	} catch (error) {
		return json({ error: 'Failed to check status' }, { status: 500 });
	}
};
