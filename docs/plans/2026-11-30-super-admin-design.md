# Super admin and the Team list (approved 2026-11-30)

- **Why:** tidy the list of people who help. Removing someone takes them off the list and signs them out; it doesn't lock them out (they can sign in again with the team passcode and reappear).
- **Sign-in:** same page; name + `SUPER_ADMIN_PASSCODE` (server setting). Everything an admin has, plus a **Team** page only the super admin sees. (Named Team, at /admin/team: /admin/people is an old address for the guest list.)
- **Team page:** everyone who signed in: name, role, last active (latest sign-in or scan). Remove (with confirm). The super admin can't be removed.
- **Removing:** gone from Team and from the Desk's per-volunteer list (their check-ins still count in totals); signed out within a minute (next page load or scan goes to sign-in).
- **Desk:** the super admin sees Remove on each name in the per-volunteer list; same action.
- **Approaches:** (1, picked) removed list cached in memory up to a minute — scans stay one database trip; (2) check every request — instant, slower door; (3) no check — doesn't sign out.
- **My calls:** people matched by name ignoring case; a `people` table records sign-ins; sessions carry their sign-in time; the super admin's session isn't removable.
- **Not included:** blocking, changing passcodes in the app, per-person passcodes.
