export interface Category {
	id: string;
	user_id: string | null;
	name: string;
	cadence_days: number;
	created_at: string;
}

export interface Contact {
	id: string;
	user_id: string | null;
	name: string;
	birthday: string | null;
	notes: string | null;
	category_id: string | null;
	created_at: string;
	category?: Category;
}

export interface Interaction {
	id: string;
	type: 'text' | 'call' | 'meal' | 'drinks' | 'activity';
	occurred_at: string | null;
	scheduled_for: string | null;
	location: string | null;
	notes: string | null;
	created_at: string;
	contacts?: Contact[]; // Multiple contacts via interaction_contacts junction table
}

export type PlantHealth = 'thriving' | 'healthy' | 'needs-attention' | 'wilting' | 'dead';

// Agentic operation types
export type InteractionType = 'text' | 'call' | 'meal' | 'drinks' | 'activity';

// Icon mapping for interaction types
export const interactionIcons: Record<InteractionType, string> = {
	text: '💬',
	call: '📞',
	meal: '🍜',
	drinks: '🍺',
	activity: '🏃'
};

export interface CreateContactOp {
	type: 'create_contact';
	name: string;
	category_id?: string;
}

export interface CreateInteractionOp {
	type: 'create_interaction';
	contact_ids: string[]; // Can include placeholders like "$new_contact_0"
	interaction_type: InteractionType;
	occurred_at?: string;
	scheduled_for?: string;
	location?: string;
	notes?: string;
}

export interface UpdateInteractionOp {
	type: 'update_interaction';
	interaction_id: string;
	add_contact_ids?: string[]; // Contacts to add (can include placeholders)
	location?: string;
	notes?: string;
	scheduled_for?: string;
}

export interface UpdateContactOp {
	type: 'update_contact';
	contact_id: string;
	updates: {
		name?: string;
		birthday?: string;
		notes?: string;
		category_id?: string;
	};
}

export interface DeleteContactOp {
	type: 'delete_contact';
	contact_id: string;
}

export interface DeleteInteractionOp {
	type: 'delete_interaction';
	interaction_id: string;
}

export type Operation = CreateContactOp | CreateInteractionOp | UpdateInteractionOp | UpdateContactOp | DeleteContactOp | DeleteInteractionOp;

export type ExecutedOperation = Operation & {
	status: 'success' | 'failed';
	error?: string;
	result?: {
		contact_id?: string;
		interaction_id?: string;
	};
};

export interface AgenticResponse {
	operations: Operation[];
	summary: string;
	needs_clarification?: boolean;
}

export interface ExecuteResponse {
	success: boolean;
	operations: ExecutedOperation[];
	summary: string;
}

export interface ConversationMessage {
	role: 'user' | 'assistant';
	content: string;
	operations?: Operation[]; // For assistant messages, the proposed operations
}
