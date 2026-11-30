# Ticket types in Edit details (short design, approved 2026-11-30)

- **Why:** events with ticket types lost Add/Remove tickets, and types couldn't be changed once made. Manage it all from one place.
- **What:** Edit details gets a Ticket types section: one row per type (name box · A0001 to A1000 · Add|Remove · how many), plus + Add ticket type (name, letter, from, to). A plain event keeps Add/Remove tickets and gets Split into ticket types there. The separate Ticket types dialog and its ⋯ menu entry go away.
- **Rules:** rename any time. Add N: after the type's last number; the event's 10,000-ticket limit holds. Remove N: from the end, only tickets with no name and no check-in, else nothing is removed and the message names them. Letter locked once tickets exist. One Save changes for everything; a refused part is explained.
- **Approaches:** (1, picked — my call, user left the how to me) one database function `change_category` that locks the event and renames/adds/removes in one step; (2) several REST requests like plain add/remove — two admins can overwrite each other's type list; (3) send the whole list and diff on the server — most moving parts.
- **Not included:** changing a type's letter or first number; deleting a whole type.
