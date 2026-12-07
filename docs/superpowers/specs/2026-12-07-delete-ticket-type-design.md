# Delete a ticket type

## Why
An admin sometimes no longer needs a ticket type on an event and wants to remove it and add a different one. Today a saved type can't be deleted. Its Remove only takes tickets off the end, and it keeps at least one.

## Decisions (user's)
- A saved ticket type can be deleted in Edit details.
- **The letter can be reused (option B), with a warning.** If old tickets with that letter were printed, they would scan as tickets of the new type.

## Design
- **Edit details → Ticket types:** each saved type has a **Delete type** button.
  - It first shows a confirm box: "Delete {name}? Its tickets {L}{from} to {L}{to} are deleted when you save, and printed {name} tickets stop working. If a new ticket type uses the letter {L} later, old {L} tickets would scan as that type."
  - Once confirmed, the row shows "{name} will be deleted when you save." with an **Undo** button. Nothing changes until Save.
- **Rules,** checked in the app and again in the database:
  - Refused when any ticket of the type has a name or a check-in. The message names up to 5 of them: "Can't delete {name}: K0001, K0003 given or checked in. Clear them first."
  - At least one ticket type must stay: "Keep at least one ticket type."
  - A new type added in the same save may use the deleted type's letter.
- **Database:** `change_categories` accepts `{ "letter": "K", "delete": true }` in `p_changes`. It deletes that type's tickets and removes the type, all in the same step as the other type changes. Scans already in the log stay. The user runs the updated `supabase/schema.sql` in the Supabase SQL Editor.
- Other ticket types' tickets, QR codes and check-ins don't change.

## Non-goals
- Changing a saved type's letter or first ticket.
- Deleting types on events without ticket types.

## Approaches
- **Extend the existing one-step save (picked):** one database function, so a refused delete leaves everything as it was.
- **A separate "delete type" action:** it could run apart from the other changes in the same save and leave a half-applied state.
