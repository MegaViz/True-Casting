# True Casting agent instructions

This project uses a `/context` folder as its source of truth. Always check [`context/context.md`](./context/context.md) first to find the relevant feature/plan/schema file before making changes.

## Rules

1. **Token efficiency (critical).** Do not load the entire `/context` folder into context for every task. Use `context/context.md` to identify only the 1-3 relevant files for the current task and read only those.
2. **Keep context current.** After completing any task that changes a feature, you MUST update its corresponding file in `/context/features/` before finishing the task. If no file exists yet for a new feature, create one following the template (`last_updated`, `status` frontmatter and the sections Purpose, User Flow, API Endpoints Touched, DB Models/Tables Touched, Plan/Tier Gating Logic, Related File Paths, Known Issues / Edge Cases), and add it to `context/context.md`. Also update `context/schema.md` when the Prisma schema changes and `context/api-routes.md` when an endpoint is added, changed or removed.
3. **Plans.** When asked to create a plan, write it to `/context/plans/[name].md` (frontmatter `last_updated`, `status: planned | in-progress | done`). When a plan is completed, move it to `/context/plans/done/` — never delete it.
4. **Guardrails.** Read [`context/guardrails.md`](./context/guardrails.md) before running anything that touches a database, deploys, sends email/SMS, moves money, or deletes data. Safe commands are in [`context/setup.md`](./context/setup.md).
5. **Code quality.** Follow [`context/code-quality.md`](./context/code-quality.md) on every change (conventions, linting, commit format, tests). Run the checks listed in `context/setup.md` for every package you touch before finishing.
6. **Frontmatter discipline.** Every file in `/context` (except `context.md`) starts with `last_updated: YYYY-MM-DD` and `status: stable | draft | deprecated`. Trust `stable`, verify `draft`, and flag `deprecated`. If a context file disagrees with the code, the code wins: fix the file.

## Repository map (one line each; details in `context/folder-structure.md`)

- `src/` (`app/`, `components/`, `services/`, `lib/`, `providers/`, `hooks/`, `store/`, `config/`, `types/`, `proxy.ts`): Next.js 16 web app (marketing site, talent/company/admin surfaces). Details and placement rules: [`README.md`](./README.md#️-folder-structure--conventions).
- `nestjs-backend/`: the only API (NestJS + Fastify + Prisma + PostgreSQL + Redis/BullMQ + Socket.io).
- `my-expo-app/`: Expo React Native app for talent and companies (`src/app/` thin routes + `src/features/<name>/` slices + shared `src/components/{ui,layout,common}`).
- `docs/`: human docs (`API.md` contract, `ERRORS.md`, `REALTIME.md`, ADRs, runbooks). `AI_CONTEXT.md` is the earlier hand-written overview and still lists pre-refactor web paths; prefer `/context`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
