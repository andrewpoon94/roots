import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC_API_KEY } from '$env/static/private';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';
import type {
	Operation,
	ExecutedOperation,
	AgenticResponse,
	ExecuteResponse,
	ConversationMessage
} from '$lib/types';

const anthropic = new Anthropic({
	apiKey: ANTHROPIC_API_KEY
});

const supabase = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY);

/* eslint-disable @typescript-eslint/no-explicit-any */

// Helper to create local ISO string (without Z suffix) for consistent date comparisons
function toLocalISOString(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	const hours = String(date.getHours()).padStart(2, '0');
	const minutes = String(date.getMinutes()).padStart(2, '0');
	const seconds = String(date.getSeconds()).padStart(2, '0');
	return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

async function getInteractionContext(): Promise<string> {
	const now = new Date();
	const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
	const twoWeeksAhead = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

	// Get recent past interactions (last 2 weeks)
	const { data: recentPast } = await supabase
		.from('interactions')
		.select(
			`
			id,
			type,
			occurred_at,
			scheduled_for,
			location,
			notes,
			interaction_contacts(contact:contacts(id, name))
		`
		)
		.not('occurred_at', 'is', null)
		.gte('occurred_at', toLocalISOString(twoWeeksAgo))
		.order('occurred_at', { ascending: false })
		.limit(20);

	// Get upcoming scheduled interactions (next 2 weeks)
	const { data: upcoming } = await supabase
		.from('interactions')
		.select(
			`
			id,
			type,
			scheduled_for,
			location,
			notes,
			interaction_contacts(contact:contacts(id, name))
		`
		)
		.not('scheduled_for', 'is', null)
		.gte('scheduled_for', toLocalISOString(now))
		.lte('scheduled_for', toLocalISOString(twoWeeksAhead))
		.order('scheduled_for', { ascending: true })
		.limit(20);

	const formatInteraction = (i: any, isUpcoming: boolean): string => {
		const contacts = i.interaction_contacts?.map((ic: any) => ic.contact?.name).filter(Boolean) || [];
		const contactStr = contacts.length > 0 ? contacts.join(', ') : 'unknown';
		const dateStr = isUpcoming
			? i.scheduled_for
				? new Date(i.scheduled_for).toLocaleDateString('en-US', {
						weekday: 'short',
						month: 'short',
						day: 'numeric',
						hour: 'numeric',
						minute: '2-digit'
					})
				: 'TBD'
			: i.occurred_at
				? new Date(i.occurred_at).toLocaleDateString('en-US', {
						weekday: 'short',
						month: 'short',
						day: 'numeric'
					})
				: 'unknown date';
		const locationStr = i.location ? ` @ ${i.location}` : '';
		return `- ${i.type} with ${contactStr} on ${dateStr}${locationStr} [id: ${i.id}]`;
	};

	let context = '';

	if (upcoming && upcoming.length > 0) {
		context += 'UPCOMING SCHEDULED:\n';
		context += upcoming.map((i) => formatInteraction(i, true)).join('\n');
		context += '\n\n';
	}

	if (recentPast && recentPast.length > 0) {
		context += 'RECENT PAST:\n';
		context += recentPast.map((i) => formatInteraction(i, false)).join('\n');
	}

	return context || 'No recent interactions.';
}

function buildSystemPrompt(contactList: string, interactionContext: string, todayStr: string, dayName: string, timezoneOffset: number): string {
	// Convert offset to timezone string (e.g., -5 -> "UTC-5", 5.5 -> "UTC+5:30")
	const offsetHours = Math.floor(Math.abs(timezoneOffset) / 60);
	const offsetMins = Math.abs(timezoneOffset) % 60;
	const sign = timezoneOffset <= 0 ? '+' : '-'; // JS offset is inverted
	const tzString = offsetMins > 0
		? `UTC${sign}${offsetHours}:${offsetMins.toString().padStart(2, '0')}`
		: `UTC${sign}${offsetHours}`;

	return `You are an assistant for Roots, a relationship tracking app. Your job is to understand what the user wants and return the DATABASE OPERATIONS needed.

## CONTEXT

### Today's Date
${todayStr} (${dayName})

### User's Timezone
${tzString}
IMPORTANT: Store all times in LOCAL time format (the user's timezone). Do NOT convert to UTC.
When the user says "7pm", store it as "T19:00:00" (no Z suffix). Do NOT add the Z suffix.
Example: "lunch at noon tomorrow" for 2024-01-14 -> "2024-01-14T12:00:00" (NOT "2024-01-14T17:00:00Z")

### Existing Contacts
${contactList}

### Recent & Upcoming Interactions
${interactionContext}

## YOUR TASK

Analyze the user's input and return a JSON object with:
1. "operations": An array of database operations to execute (in order)
2. "summary": A brief, friendly summary of what will happen (1-2 sentences)

If you need clarification, return:
{
  "operations": [],
  "summary": "Your question to the user",
  "needs_clarification": true
}

## AVAILABLE OPERATIONS

### create_contact
Creates a new contact. Use when user mentions someone not in the contacts list.
{
  "type": "create_contact",
  "name": "Full Name"
}

### create_interaction
Creates a new interaction with one or more contacts.
{
  "type": "create_interaction",
  "contact_ids": ["uuid1", "uuid2"],
  "interaction_type": "text" | "call" | "meal" | "drinks" | "activity",
  "occurred_at": "ISO timestamp" | null,
  "scheduled_for": "ISO timestamp" | null,
  "location": "optional location",
  "notes": "optional notes"
}
Interaction types:
- "text": Text message or chat
- "call": Phone or video call
- "meal": Eating together (breakfast, lunch, dinner, coffee, etc.)
- "drinks": Getting drinks together (beer, wine, cocktails, etc.)
- "activity": Doing an activity together (sports, hiking, games, etc.)
- Use occurred_at for past events, scheduled_for for future events
- For contact_ids, use the UUID from the contacts list
- For NEW contacts being created in the same request, use "$new_contact_0", "$new_contact_1", etc.

### update_interaction
Modifies an existing interaction. Use when user wants to add people, change time, update details.
{
  "type": "update_interaction",
  "interaction_id": "uuid from interactions context",
  "add_contact_ids": ["uuid"],
  "location": "new location",
  "notes": "additional notes",
  "scheduled_for": "new ISO timestamp"
}
- Only include fields that are being changed
- add_contact_ids can include "$new_contact_N" placeholders

### update_contact
Updates a contact's information.
{
  "type": "update_contact",
  "contact_id": "uuid",
  "updates": {
    "birthday": "MM-DD",
    "notes": "new notes"
  }
}
- Birthday format is MM-DD (month-day only, no year). Example: "03-15" for March 15th.

### delete_contact
Deletes a contact and all associated data.
{
  "type": "delete_contact",
  "contact_id": "uuid"
}
- Only use when user explicitly requests deletion

### delete_interaction
Deletes an interaction.
{
  "type": "delete_interaction",
  "interaction_id": "uuid"
}
- Only use when user explicitly requests deletion or cancellation

## RULES

1. Only delete data when user explicitly requests it (e.g., "delete", "remove", "cancel")
2. **CRITICAL: ALWAYS check existing contacts first!** Before creating a new contact, search the contacts list above. Use fuzzy matching - "Rush" matches "Rush Parekh", "Sarah" matches "Sarah Chen". Only use create_contact if the person is truly NOT in the contacts list.
3. Parse relative dates: "Wednesday" = next Wednesday, "tomorrow", "yesterday", etc.
4. For genuinely new contacts in an interaction, create_contact FIRST, then use placeholder in create_interaction/update_interaction
5. When user says something like "X is also with Y" about an existing event, use update_interaction to add Y
6. Keep summaries natural and conversational
7. When adding multiple people, include ALL of them in the operations - don't miss any names mentioned

## EXAMPLES

Input: "coffee with Sarah yesterday at Blue Bottle"
Output:
{
  "operations": [
    {
      "type": "create_interaction",
      "contact_ids": ["sarah-uuid-here"],
      "interaction_type": "meal",
      "occurred_at": "2024-01-13T10:00:00",
      "location": "Blue Bottle"
    }
  ],
  "summary": "Got it! Logged your coffee with Sarah at Blue Bottle."
}

Input: "my drinks on Wednesday is also with Rush and Claire"
(Assuming Rush Parekh exists in contacts with id "rush-uuid", Claire exists with id "claire-uuid", and there's a scheduled drinks on Wednesday)
Output:
{
  "operations": [
    {
      "type": "update_interaction",
      "interaction_id": "drinks-interaction-uuid",
      "add_contact_ids": ["rush-uuid", "claire-uuid"]
    }
  ],
  "summary": "Added Rush and Claire to your drinks on Wednesday!"
}

Input: "add Jamie (new person) to my lunch tomorrow"
(Assuming Jamie is NOT in the contacts list, and there's a lunch scheduled tomorrow)
Output:
{
  "operations": [
    {
      "type": "create_contact",
      "name": "Jamie"
    },
    {
      "type": "update_interaction",
      "interaction_id": "lunch-interaction-uuid",
      "add_contact_ids": ["$new_contact_0"]
    }
  ],
  "summary": "Created Jamie and added them to your lunch tomorrow!"
}

Input: "schedule lunch with Mike next Tuesday at noon"
Output:
{
  "operations": [
    {
      "type": "create_interaction",
      "contact_ids": ["mike-uuid"],
      "interaction_type": "meal",
      "scheduled_for": "2024-01-16T12:00:00"
    }
  ],
  "summary": "Scheduled lunch with Mike for Tuesday at noon."
}

Return ONLY valid JSON. No explanation or markdown.`;
}

function buildConversationMessages(
	conversation: ConversationMessage[],
	currentInput: string
): { role: 'user' | 'assistant'; content: string }[] {
	const messages: { role: 'user' | 'assistant'; content: string }[] = [];

	for (const msg of conversation) {
		messages.push({
			role: msg.role,
			content: msg.role === 'assistant' ? JSON.stringify({ operations: msg.operations, summary: msg.content }) : msg.content
		});
	}

	messages.push({ role: 'user', content: currentInput });

	return messages;
}

async function executeOperations(operations: Operation[]): Promise<ExecutedOperation[]> {
	console.log('=== EXECUTING OPERATIONS ===');
	console.log('Operations received:', JSON.stringify(operations, null, 2));

	const results: ExecutedOperation[] = [];
	const newContactMap: Record<string, string> = {};
	let newContactIndex = 0;

	for (const op of operations) {
		try {
			switch (op.type) {
				case 'create_contact': {
					console.log('Executing create_contact:', op.name);
					const { data, error } = await supabase
						.from('contacts')
						.insert({ name: op.name, category_id: op.category_id || null })
						.select('id')
						.single();

					if (error) {
						console.error('Create contact error:', error);
						throw error;
					}

					const placeholderKey = `$new_contact_${newContactIndex}`;
					newContactMap[placeholderKey] = data.id;
					newContactIndex++;
					console.log(`Created contact ${op.name} with id ${data.id}, placeholder: ${placeholderKey}`);

					results.push({
						...op,
						status: 'success',
						result: { contact_id: data.id }
					});
					break;
				}

				case 'create_interaction': {
					const resolvedIds = op.contact_ids
						.map((id) => (id.startsWith('$new_contact_') ? newContactMap[id] : id))
						.filter(Boolean);

					const { data: interaction, error } = await supabase
						.from('interactions')
						.insert({
							type: op.interaction_type,
							occurred_at: op.occurred_at || null,
							scheduled_for: op.scheduled_for || null,
							location: op.location || null,
							notes: op.notes || null
						})
						.select('id')
						.single();

					if (error) throw error;

					if (resolvedIds.length > 0) {
						const junctionRecords = resolvedIds.map((contactId) => ({
							interaction_id: interaction.id,
							contact_id: contactId
						}));
						await supabase.from('interaction_contacts').insert(junctionRecords);
					}

					results.push({
						...op,
						status: 'success',
						result: { interaction_id: interaction.id }
					});
					break;
				}

				case 'update_interaction': {
					console.log('Executing update_interaction:', JSON.stringify(op, null, 2));
					console.log('newContactMap:', newContactMap);

					const addIds = (op.add_contact_ids || [])
						.map((id) => (id.startsWith('$new_contact_') ? newContactMap[id] : id))
						.filter(Boolean);

					console.log('Resolved addIds:', addIds);

					if (addIds.length > 0) {
						const junctionRecords = addIds.map((contactId) => ({
							interaction_id: op.interaction_id,
							contact_id: contactId
						}));
						console.log('Inserting junction records:', junctionRecords);
						const { error: junctionError } = await supabase.from('interaction_contacts').insert(junctionRecords);
						if (junctionError) {
							console.error('Junction insert error:', junctionError);
							throw junctionError;
						}
					}

					const updates: Record<string, string | null> = {};
					if (op.location !== undefined) updates.location = op.location;
					if (op.notes !== undefined) updates.notes = op.notes;
					if (op.scheduled_for !== undefined) updates.scheduled_for = op.scheduled_for;

					console.log('Interaction updates:', updates);

					if (Object.keys(updates).length > 0) {
						const { data: updateData, error, count } = await supabase
							.from('interactions')
							.update(updates)
							.eq('id', op.interaction_id)
							.select();

						console.log('Update result - data:', updateData, 'error:', error, 'count:', count);

						if (error) {
							console.error('Interaction update error:', error);
							throw error;
						}

						if (!updateData || updateData.length === 0) {
							console.error('No rows updated! interaction_id may not exist:', op.interaction_id);
							throw new Error(`No interaction found with id ${op.interaction_id}`);
						}
					}

					results.push({ ...op, status: 'success' });
					break;
				}

				case 'update_contact': {
					// Resolve placeholder if this is a newly created contact
					const resolvedContactId = op.contact_id.startsWith('$new_contact_')
						? newContactMap[op.contact_id]
						: op.contact_id;

					if (!resolvedContactId) {
						throw new Error(`Could not resolve contact_id: ${op.contact_id}`);
					}

					const { error } = await supabase
						.from('contacts')
						.update(op.updates)
						.eq('id', resolvedContactId);

					if (error) throw error;
					results.push({ ...op, status: 'success' });
					break;
				}

				case 'delete_contact': {
					console.log('Executing delete_contact:', op.contact_id);
					const { error } = await supabase
						.from('contacts')
						.delete()
						.eq('id', op.contact_id);

					if (error) {
						console.error('Delete contact error:', error);
						throw error;
					}
					results.push({ ...op, status: 'success' });
					break;
				}

				case 'delete_interaction': {
					console.log('Executing delete_interaction:', op.interaction_id);
					const { error } = await supabase
						.from('interactions')
						.delete()
						.eq('id', op.interaction_id);

					if (error) {
						console.error('Delete interaction error:', error);
						throw error;
					}
					results.push({ ...op, status: 'success' });
					break;
				}
			}
		} catch (error) {
			results.push({
				...op,
				status: 'failed',
				error: error instanceof Error ? error.message : 'Unknown error'
			});
		}
	}

	return results;
}

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const { input, conversation = [], mode = 'parse' } = body as {
			input: string;
			conversation?: ConversationMessage[];
			mode?: 'parse' | 'execute';
			operations?: Operation[];
		};

		// Execute mode: just run the operations
		if (mode === 'execute' && body.operations) {
			const executedOps = await executeOperations(body.operations);
			const allSucceeded = executedOps.every((op) => op.status === 'success');
			const response: ExecuteResponse = {
				success: allSucceeded,
				operations: executedOps,
				summary: allSucceeded ? 'All operations completed successfully.' : 'Some operations failed.'
			};
			return json(response);
		}

		// Parse mode: get LLM to propose operations
		if (!input || typeof input !== 'string') {
			return json({ error: 'Input is required' }, { status: 400 });
		}

		// Fetch contacts and interaction context
		const { data: contacts, error: contactsError } = await supabase
			.from('contacts')
			.select('id, name')
			.order('name');

		if (contactsError) {
			console.error('Error fetching contacts:', contactsError);
			return json({ error: 'Failed to fetch contacts' }, { status: 500 });
		}

		const contactList =
			contacts?.map((c) => `${c.name} (id: ${c.id})`).join('\n') || 'No contacts yet';

		const interactionContext = await getInteractionContext();
		console.log('=== INTERACTION CONTEXT ===');
		console.log(interactionContext);

		// Get timezone offset from request body, default to 0 (UTC) if not provided
		// timezoneOffset is in minutes, positive for west of UTC (e.g., -300 for EST which is UTC-5)
		const timezoneOffset = body.timezoneOffset ?? 0;

		// Calculate the user's local date/time by adjusting for their timezone
		// JavaScript's getTimezoneOffset returns the offset in minutes from UTC
		// e.g., for EST (UTC-5), it returns 300
		const serverNow = new Date();
		const serverOffset = serverNow.getTimezoneOffset(); // Server's offset from UTC in minutes
		// Adjust from server time to user's local time
		const userLocalTime = new Date(serverNow.getTime() + (serverOffset - timezoneOffset) * 60 * 1000);

		const todayStr = `${userLocalTime.getFullYear()}-${String(userLocalTime.getMonth() + 1).padStart(2, '0')}-${String(userLocalTime.getDate()).padStart(2, '0')}`;
		const dayName = userLocalTime.toLocaleDateString('en-US', { weekday: 'long' });
		const systemPrompt = buildSystemPrompt(contactList, interactionContext, todayStr, dayName, timezoneOffset);
		const messages = buildConversationMessages(conversation, input);

		const message = await anthropic.messages.create({
			model: 'claude-haiku-4-5-20251001',
			max_tokens: 1024,
			messages,
			system: systemPrompt
		});

		const textContent = message.content.find((block) => block.type === 'text');
		if (!textContent || textContent.type !== 'text') {
			return json({ error: 'No response from AI' }, { status: 500 });
		}

		let parsed: AgenticResponse;
		try {
			let jsonText = textContent.text.trim();
			if (jsonText.startsWith('```')) {
				jsonText = jsonText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
			}
			parsed = JSON.parse(jsonText);
		} catch (parseError) {
			console.error('Failed to parse AI response:', textContent.text);
			return json({ error: 'Failed to parse AI response', raw: textContent.text }, { status: 500 });
		}

		return json(parsed);
	} catch (error) {
		console.error('Parse error:', error);
		return json({ error: 'Failed to parse input' }, { status: 500 });
	}
};
