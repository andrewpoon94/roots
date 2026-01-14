# Roots: Build Plan

## Project Overview

**Roots** is a personal relationship management web app (PWA) that helps users maintain meaningful connections with friends and family through natural language logging, smart reminders, and a social calendar.

**Core Innovation:** A single natural language input field that parses plain English into structured relationship data.

**Target Platforms:** iPhone (Safari PWA) and MacBook (browser)

---

## Tech Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| Framework | **SvelteKit** | Lightweight, fast, excellent PWA support, Claude Code handles it well |
| Database | **Supabase** (PostgreSQL) | Free tier, auth-ready, real-time capable, data portable |
| Styling | **Tailwind CSS** | Rapid prototyping, utility-first |
| NLP Parsing | **Anthropic Claude API** | Parse natural language input into structured data |
| Email | **Resend** | Free tier (100/day), simple API |
| Hosting | **Vercel** | Free tier, native SvelteKit support, easy deploys |

---

## Data Model (Supabase Tables)

### `contacts`
```sql
create table contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  name text not null,
  birthday date,
  notes text,
  category_id uuid references categories(id),
  created_at timestamp with time zone default now()
);
```

### `categories`
```sql
create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  name text not null,
  cadence_days integer not null default 30,
  created_at timestamp with time zone default now()
);
```

### `interactions`
```sql
create table interactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('text', 'call', 'hangout', 'meetup')),
  occurred_at timestamp with time zone,
  scheduled_for timestamp with time zone,
  location text,
  notes text,
  created_at timestamp with time zone default now()
);
```

### `interaction_contacts` (Junction Table)
```sql
create table interaction_contacts (
  id uuid primary key default gen_random_uuid(),
  interaction_id uuid references interactions(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  created_at timestamp with time zone default now(),
  unique(interaction_id, contact_id)
);
```

### Notes on Schema
- `occurred_at` is for past interactions (texts, calls, hangouts)
- `scheduled_for` is for future meetups
- `location` captures context like "coffee" or "dinner at Mario's"
- Plant health is **calculated**, not stored: `days_since_last_interaction / category.cadence_days`

---

## Application Structure

```
roots/
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── MagicInput.svelte        # The NLP text field
│   │   │   ├── ConfirmationCard.svelte  # Shows parsed result for approval
│   │   │   ├── ContactCard.svelte       # Contact in list view
│   │   │   ├── ContactRow.svelte        # Contact in table view
│   │   │   ├── PlantIcon.svelte         # Health indicator (5 states)
│   │   │   ├── NurtureList.svelte       # "Nurture soon" section
│   │   │   ├── UpcomingList.svelte      # "Coming up" section
│   │   │   ├── CalendarView.svelte      # Social calendar
│   │   │   └── SortFilterBar.svelte     # Sort/filter controls for contacts list
│   │   ├── server/
│   │   │   ├── nlp.ts                   # Claude API parsing logic
│   │   │   ├── supabase.ts              # Database client
│   │   │   └── email.ts                 # Resend integration
│   │   ├── stores/
│   │   │   ├── contacts.ts              # Svelte store for contacts
│   │   │   └── interactions.ts          # Svelte store for interactions
│   │   └── utils/
│   │       ├── plantHealth.ts           # Calculate health state
│   │       └── dateParser.ts            # Helper for relative dates
│   ├── routes/
│   │   ├── +page.svelte                 # Home: Magic input + Nurture + Upcoming
│   │   ├── +layout.svelte               # App shell, nav
│   │   ├── contacts/
│   │   │   ├── +page.svelte             # Contact list (sortable, filterable)
│   │   │   └── [id]/+page.svelte        # Contact detail + history
│   │   ├── calendar/
│   │   │   └── +page.svelte             # Social calendar view
│   │   ├── categories/
│   │   │   └── +page.svelte             # Manage categories + cadences
│   │   └── api/
│   │       ├── parse/+server.ts         # NLP parsing endpoint
│   │       └── reminder-cron/+server.ts # Daily reminder check (called by cron)
│   └── app.html
├── static/
│   └── manifest.json                    # PWA manifest
├── supabase/
│   └── migrations/                      # SQL migration files
├── .env                                 # API keys (local only)
├── svelte.config.js
├── tailwind.config.js
└── package.json
```

---

## Feature Specifications

### 1. Magic Input (Core Feature)

**Component:** `MagicInput.svelte`

**Behavior:**
- Single text field, always visible at top of home screen
- Placeholder: "What happened?" 
- On submit, sends input to `/api/parse`
- Displays `ConfirmationCard` with parsed result
- User can Edit or Save

**API Endpoint:** `/api/parse/+server.ts`

**Claude API Prompt:**
```
You are a parser for a relationship tracking app. Extract structured data from the user's natural language input.

The user's contacts are: [list of contact names]

Extract:
- contact_name: The person mentioned (must match a known contact, or flag as new)
- interaction_type: One of "text", "call", "hangout", "meetup"
- timing: Parse relative dates like "today", "yesterday", "tomorrow", "Friday", "in two days" into ISO timestamps
- is_scheduled: true if this is a future event, false if it already happened
- location: Any location or activity mentioned (e.g., "coffee", "dinner", "their place")
- notes: Any other relevant information

If the input is updating a contact's facts (like birthday), return:
- action: "update_contact"
- field: The field being updated (e.g., "birthday", "notes")
- value: The new value

Return JSON only. No explanation.
```

**Parse Examples:**

| Input | Parsed Output |
|-------|---------------|
| "Texted Sarah, her kids are doing well" | `{contact: "Sarah", type: "text", timing: "now", is_scheduled: false, notes: "her kids are doing well"}` |
| "Coffee with Marcus tomorrow at 10am" | `{contact: "Marcus", type: "meetup", timing: "tomorrow 10:00", is_scheduled: true, location: "coffee"}` |
| "Sarah's birthday is March 15" | `{action: "update_contact", contact: "Sarah", field: "birthday", value: "03-15"}` |

**Edge Cases to Handle:**
- Unknown contact → Prompt: "I don't know [name] yet. Add them?"
- Ambiguous contact (two Sarahs) → Prompt: "Which one? Sarah Chen or Sarah M?"
- Ambiguous date → Prompt: "This Wednesday or next Wednesday?"

---

### 2. Home Screen

**Route:** `/+page.svelte`

**Layout:**
```
┌─────────────────────────────────┐
│  [What happened?            ]   │  ← MagicInput
├─────────────────────────────────┤
│  🌱 Nurture Soon                │
│  ┌─────────────────────────┐    │
│  │ 🥀 Sarah (3 weeks)      │    │
│  │ 🌿 Mom (8 days)         │    │
│  │ 🌱 Jake (2 days)        │    │
│  └─────────────────────────┘    │
├─────────────────────────────────┤
│  📅 Coming Up                   │
│  ┌─────────────────────────┐    │
│  │ Marcus – Tomorrow, ☕    │    │
│  │ Jake – Friday, 🍽️       │    │
│  └─────────────────────────┘    │
└─────────────────────────────────┘
```

**Nurture List Logic:**
- Query contacts joined with their most recent interaction
- Calculate `days_overdue = days_since_last_interaction - category.cadence_days`
- Sort by `days_overdue` descending
- Show top 5-10

**Plant Icon States:**

| State | Condition | Icon |
|-------|-----------|------|
| Thriving | ≤50% of cadence elapsed | 🌳 |
| Healthy | 50-80% of cadence | 🌿 |
| Needs attention | 80-100% of cadence | 🌱 |
| Wilting | 100-150% overdue | 🥀 |
| Dead | >150% overdue | 💀 |

---

### 3. Contacts List View

**Route:** `/contacts/+page.svelte`

**Purpose:** View and manage all contacts with sorting and filtering.

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│  All Contacts                        [+ Add New]    │
├─────────────────────────────────────────────────────┤
│  Sort by: [Days Overdue ▼]    Filter: [All ▼]       │
├─────────────────────────────────────────────────────┤
│  🥀  Sarah Chen        Close Friends    3 wks overdue │
│  🥀  Uncle Bob         Family           2 wks overdue │
│  🌱  Mom               Family           Due in 2 days │
│  🌿  Marcus            Close Friends    Texted 3d ago │
│  🌳  Jake              Work Friends     Met yesterday │
└─────────────────────────────────────────────────────┘
```

**Sortable By:**
- Name (A-Z, Z-A)
- Category (alphabetical)
- Last interaction (most recent first, oldest first)
- Days overdue (most overdue first) ← **DEFAULT**
- Upcoming birthday (soonest first)

**Filterable By:**
- Category (dropdown: "All", "Close Friends", "Family", etc.)
- Health status (dropdown: "All", "Overdue", "Needs Attention", "Healthy", "Thriving")

**Each Row Shows:**
- Plant icon (health status)
- Contact name
- Category (as colored tag/pill)
- Status text: either "X days overdue", "Due in X days", or "Last: [type] X days ago"

**Interactions:**
- Tap row → navigates to contact detail page
- "Add New" button → opens modal or navigates to add contact form

---

### 4. Contact Detail Page

**Route:** `/contacts/[id]/+page.svelte`

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│  ← Back                                    [Edit]   │
├─────────────────────────────────────────────────────┤
│                      🌿                             │
│                 Sarah Chen                          │
│              Close Friends · 🎂 Mar 15              │
├─────────────────────────────────────────────────────┤
│  Notes                                              │
│  ┌─────────────────────────────────────────────┐   │
│  │ Has two kids (Emma and Jack). Loves hiking. │   │
│  │ Works at Google. Allergic to shellfish.     │   │
│  └─────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────┤
│  History                                            │
│  ┌─────────────────────────────────────────────┐   │
│  │ 📱 Jan 5 – Texted                           │   │
│  │    "Her kids are doing well"                │   │
│  │ ☕ Dec 28 – Coffee at Blue Bottle           │   │
│  │    "Talked about her new project"           │   │
│  │ 📞 Dec 15 – Called                          │   │
│  │    "Caught up on holidays"                  │   │
│  └─────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────┤
│  [Log Interaction]      [Schedule Meetup]           │
└─────────────────────────────────────────────────────┘
```

**Sections:**
- Header: Plant icon, name, category, birthday
- Notes: Freeform text area for persistent facts (editable inline)
- History: Chronological list of all interactions (newest first)
- Quick Actions: 
  - "Log Interaction" → Opens MagicInput pre-filled with contact name
  - "Schedule Meetup" → Opens MagicInput pre-filled: "Meetup with [name]"

---

### 5. Social Calendar

**Route:** `/calendar/+page.svelte`

**View:** Month calendar showing only scheduled meetups from this app.

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│  ←  January 2026  →                                 │
├─────────────────────────────────────────────────────┤
│  Sun   Mon   Tue   Wed   Thu   Fri   Sat            │
│                     1     2     3     4             │
│                                 ┌──┐                │
│                                 │☕│                │
│   5     6     7     8     9    10    11             │
│              ┌──┐                                   │
│              │🍽️│                                   │
│  ...                                                │
└─────────────────────────────────────────────────────┘

Upcoming:
• Jan 3, 2pm – Coffee with Marcus
• Jan 7, 7pm – Dinner with Jake
```

**Features:**
- Month view with dots/icons on days with meetups
- List view below calendar showing upcoming meetups
- Tap event → goes to contact detail page

**Query:**
```sql
select i.*, array_agg(c.name) as contact_names
from interactions i
join interaction_contacts ic on i.id = ic.interaction_id
join contacts c on ic.contact_id = c.id
where i.scheduled_for is not null
  and i.scheduled_for >= now()
group by i.id
order by i.scheduled_for asc
```

---

### 6. Categories Management

**Route:** `/categories/+page.svelte`

**Purpose:** Create and manage relationship categories with their reminder cadences.

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│  Categories                          [+ Add New]    │
├─────────────────────────────────────────────────────┤
│  Close Friends          Every 7 days      [Edit]    │
│  Family                 Every 14 days     [Edit]    │
│  Work Friends           Every 30 days     [Edit]    │
│  Old Colleagues         Every 90 days     [Edit]    │
└─────────────────────────────────────────────────────┘
```

**Default Categories (seed data):**
- Close Friends: 7 days
- Family: 14 days
- Friends: 21 days
- Work Friends: 30 days
- Acquaintances: 90 days

---

### 7. Email Reminders

**Trigger:** Daily cron job (Vercel Cron or Supabase Edge Function)

**Endpoint:** `/api/reminder-cron/+server.ts`

**Logic:**
1. Query all contacts where `days_since_last_interaction >= category.cadence_days`
2. Group by user
3. Send one email per user with list of contacts needing attention

**Email Template:**
```
Subject: 🌱 Time to nurture some relationships

Hey!

These people could use some attention:

🥀 Sarah – last contact 3 weeks ago
🥀 Uncle Bob – last contact 6 weeks ago  
🌱 Mom – last contact 10 days ago

[Check in with Sarah] [Schedule meetup with Sarah]
[Check in with Uncle Bob] [Schedule meetup with Uncle Bob]
...

– Roots
```

**CTA Links:**
- "Check in" → `sms:+{phone}` (opens iMessage with contact) or deep link to contact in app
- "Schedule meetup" → Deep link to app with pre-filled MagicInput: "Meetup with {name}"

---

## Navigation Structure

**Bottom Nav (mobile) / Sidebar (desktop):**
- 🏠 Home (default)
- 👥 Contacts
- 📅 Calendar
- ⚙️ Settings (categories, account)

---

## Build Sequence

### Phase 1: Foundation
1. Initialize SvelteKit project: `npm create svelte@latest roots`
2. Install dependencies: Tailwind CSS, Supabase client
3. Set up Supabase project at supabase.com
4. Create database tables (run migrations)
5. Create Supabase client in `src/lib/server/supabase.ts`
6. Build basic routes structure (home, contacts, calendar, categories)
7. Create `+layout.svelte` with navigation
8. Set up PWA manifest and basic service worker

### Phase 2: Core Data & Manual CRUD
9. Build categories management page with add/edit/delete
10. Build contact creation form (manual, for testing)
11. Build contacts list page with basic display
12. Build contact detail page with notes and history
13. Implement `plantHealth.ts` utility function
14. Build `PlantIcon.svelte` component

### Phase 3: The Magic Box
15. Set up Anthropic API key in environment
16. Create `/api/parse/+server.ts` endpoint with Claude integration
17. Build `MagicInput.svelte` component
18. Build `ConfirmationCard.svelte` component  
19. Wire up parse → confirm → save flow
20. Handle edge cases (unknown contact, ambiguous matches, date parsing)
21. Make MagicInput the primary input method across the app

### Phase 4: Views & Polish
22. Build `NurtureList.svelte` with proper sorting logic
23. Build `UpcomingList.svelte` for scheduled meetups
24. Complete home page layout
25. Build `SortFilterBar.svelte` component
26. Add sorting and filtering to contacts list
27. Build `CalendarView.svelte` (month view)
28. Responsive design pass (iPhone + MacBook)

### Phase 5: Reminder System
29. Set up Resend account and add API key
30. Create email utility in `src/lib/server/email.ts`
31. Create `/api/reminder-cron/+server.ts` endpoint
32. Build email template with deep links
33. Set up Vercel Cron to hit endpoint daily (cron expression: `0 9 * * *` for 9am)
34. Test end-to-end reminder flow

### Phase 6: Final Polish
35. Loading states and skeleton screens
36. Error handling and error boundaries
37. Empty states ("No contacts yet", "All caught up!", "Nothing scheduled")
38. PWA install prompt
39. Final responsive tweaks
40. Deploy to Vercel

---

## Environment Variables

Create `.env` file (never commit this):

```
# Supabase
PUBLIC_SUPABASE_URL=https://your-project.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Anthropic (for NLP parsing)
ANTHROPIC_API_KEY=sk-ant-...

# Resend (for email)
RESEND_API_KEY=re_...

# App URL (for email deep links)
PUBLIC_APP_URL=https://your-app.vercel.app
```

---

## Supabase Setup Commands

Run these in Supabase SQL Editor after creating project:

```sql
-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- Categories table
create table categories (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id),
  name text not null,
  cadence_days integer not null default 30,
  created_at timestamp with time zone default now()
);

-- Contacts table
create table contacts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id),
  name text not null,
  birthday date,
  notes text,
  category_id uuid references categories(id),
  created_at timestamp with time zone default now()
);

-- Interactions table
create table interactions (
  id uuid primary key default uuid_generate_v4(),
  type text not null check (type in ('text', 'call', 'hangout', 'meetup')),
  occurred_at timestamp with time zone,
  scheduled_for timestamp with time zone,
  location text,
  notes text,
  created_at timestamp with time zone default now()
);

-- Junction table for many-to-many relationship between interactions and contacts
create table interaction_contacts (
  id uuid primary key default uuid_generate_v4(),
  interaction_id uuid references interactions(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  created_at timestamp with time zone default now(),
  unique(interaction_id, contact_id)
);

-- Indexes for common queries
create index idx_contacts_user_id on contacts(user_id);
create index idx_contacts_category_id on contacts(category_id);
create index idx_interaction_contacts_interaction_id on interaction_contacts(interaction_id);
create index idx_interaction_contacts_contact_id on interaction_contacts(contact_id);
create index idx_interactions_scheduled_for on interactions(scheduled_for);

-- Row Level Security (RLS)
alter table categories enable row level security;
alter table contacts enable row level security;
alter table interactions enable row level security;

-- Policies (users can only see their own data)
create policy "Users can view own categories" on categories for select using (auth.uid() = user_id);
create policy "Users can insert own categories" on categories for insert with check (auth.uid() = user_id);
create policy "Users can update own categories" on categories for update using (auth.uid() = user_id);
create policy "Users can delete own categories" on categories for delete using (auth.uid() = user_id);

create policy "Users can view own contacts" on contacts for select using (auth.uid() = user_id);
create policy "Users can insert own contacts" on contacts for insert with check (auth.uid() = user_id);
create policy "Users can update own contacts" on contacts for update using (auth.uid() = user_id);
create policy "Users can delete own contacts" on contacts for delete using (auth.uid() = user_id);

create policy "Users can view own interactions" on interactions for select using (
  id in (select interaction_id from interaction_contacts where contact_id in (select id from contacts where user_id = auth.uid()))
);
create policy "Users can insert own interactions" on interactions for insert with check (true);
create policy "Users can update own interactions" on interactions for update using (
  id in (select interaction_id from interaction_contacts where contact_id in (select id from contacts where user_id = auth.uid()))
);
create policy "Users can delete own interactions" on interactions for delete using (
  id in (select interaction_id from interaction_contacts where contact_id in (select id from contacts where user_id = auth.uid()))
);

-- Junction table policies
alter table interaction_contacts enable row level security;

create policy "Users can view own interaction_contacts" on interaction_contacts for select using (
  contact_id in (select id from contacts where user_id = auth.uid())
);
create policy "Users can insert own interaction_contacts" on interaction_contacts for insert with check (
  contact_id in (select id from contacts where user_id = auth.uid())
);
create policy "Users can delete own interaction_contacts" on interaction_contacts for delete using (
  contact_id in (select id from contacts where user_id = auth.uid())
);

-- Seed default categories (run after user signs up, or modify for your user_id)
-- insert into categories (user_id, name, cadence_days) values
--   ('your-user-id', 'Close Friends', 7),
--   ('your-user-id', 'Family', 14),
--   ('your-user-id', 'Friends', 21),
--   ('your-user-id', 'Work Friends', 30),
--   ('your-user-id', 'Acquaintances', 90);
```

---

## Success Criteria

The app is "done" when you can:

1. ✅ Open it on your iPhone and it feels like a native app
2. ✅ Type "Texted mom, she's doing well" and have it save correctly
3. ✅ Type "Coffee with Jake Friday at 2pm" and see it on the calendar
4. ✅ View all contacts sorted by who needs attention most
5. ✅ Filter contacts by category or health status
6. ✅ See a contact's full history and notes on their detail page
7. ✅ Get an email reminder when you've neglected someone
8. ✅ Tap a reminder link and have iMessage open with that person

---

## Commands for Claude Code

When starting, tell Claude Code:

```
Read BUILD_PLAN.md and start with Phase 1. Initialize the SvelteKit project with TypeScript, install Tailwind CSS, and set up the basic route structure. Don't implement features yet—just get the skeleton in place.
```

For subsequent phases:

```
Continue with Phase 2 of BUILD_PLAN.md. Build the categories management page and contact creation form.
```

---

## Notes for Development

- **Auth:** This plan assumes single-user for MVP. Supabase Auth is wired up in the schema (user_id foreign keys) so multi-user is possible later, but skip the login flow initially—just hardcode a test user_id or disable RLS during development.

- **Mobile-first:** Design for iPhone screen width first (375px), then expand for larger screens.

- **Error handling:** Wrap all Supabase calls in try/catch. Show toast notifications for errors, not alerts.

- **TypeScript:** Use strict types for all data models. Create types in `src/lib/types.ts`.
