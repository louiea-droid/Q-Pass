# Q-Pass

## Always use skills and plugins

Before any task, check the available skills and plugins and use every one that fits — including the ones the user added. Don't skip a skill because the task looks small. If two fit, use the process skill first (brainstorming, debugging), then the build skills.

Which skills fit this project (Next.js app, Supabase database, phone scanner at the door):

| Doing this | Use |
|---|---|
| Any new feature or change in behaviour | `brainstorming` first, then `superpowers:writing-plans` |
| Carrying out a plan | `superpowers:subagent-driven-development` or `superpowers:executing-plans`, with `superpowers:test-driven-development` |
| A bug or failing test | `superpowers:systematic-debugging` |
| React / Next.js code | `react-best-practices`, `senior-fullstack`, `software-architecture` |
| `supabase/schema.sql`, SQL functions, queries | `supabase-postgres-best-practices` |
| Screens and layout | `frontend-design:frontend-design`, `ui-design-system`; touch / phone screens: `mobile-design` |
| Volunteer and guest flows (door, desk) | `ux-researcher-designer` |
| Speed, bundle size, loading | `web-performance-optimization` |
| Seeing it work in the browser | `run`, `webapp-testing`, `playwright-cli` |
| Words people read (README, messages on screen) | `humanizer` |
| Before saying it's done, committing or opening a PR | `superpowers:verification-before-completion`, `superpowers:requesting-code-review` |

## Working in this repo

- Run tests, `tsc` and lint from PowerShell: in Git Bash `vitest` reports "14 failed, no tests" because of the shell, not the code.
- There is only the live Supabase database. Never change its data without the user's OK; schema changes go in `supabase/schema.sql` and the user runs it in the Supabase SQL Editor.
