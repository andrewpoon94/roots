# Feature To-dos

Additional features and improvements not covered in BUILD_PLAN.md.

---

## 1. Birthday without year requirement

**Description:** Users should be able to enter a contact's birthday without specifying the year. Only month and day should be required.

**Reason:** Many people don't know (or don't want to track) the birth year of their contacts - they just want to remember the date for annual celebrations.

**Implementation notes:**

- Store birthday as month-day only (e.g., `03-15` for March 15)
- UI should allow entering just month/day
- NLP parser should accept inputs like "Sarah's birthday is March 15" without requiring a year

---

## 2. Support multiple contacts per interaction

**Description:** Allow an Interaction to be associated with multiple Contacts, enabling group hangouts and meetups.

**Reason:** Currently each Interaction has a single `contact_id`. Real-world interactions often involve multiple people (e.g., "Dinner with Sarah and Mike").

**Implementation notes:**

- Change from one-to-many to many-to-many relationship
- Create a junction table `interaction_contacts` with `interaction_id` and `contact_id`
- Update types, queries, and UI to handle multiple contacts per interaction
- Update NLP parser to recognize multiple names in input

---

## 3. Improve chat interface intuitiveness

**Description:** Enhance the chat/magic input interface to be more intuitive and user-friendly.

**Reason:** The current chat interface could be improved to better guide users on what inputs are supported and provide clearer feedback.

**Implementation notes:**

- TBD based on user feedback and testing

## 4. Make Future Interactions on Contact Cards Cleaner

## 5. Work out why Claire Dennis is 895 days overdue, and why Cute always has a skull

## 6. Add location of contact!!!!!
