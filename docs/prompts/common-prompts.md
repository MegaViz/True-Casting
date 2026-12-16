# Common Prompts (any codebase)

Copy-paste prompts for AI coding assistants (Claude Code, Cursor, Copilot, Windsurf and similar). They work in any language or stack. For platform-specific work, see [web-prompts.md](./web-prompts.md) and [mobile-app-prompts.md](./mobile-app-prompts.md).

## How to use

- **Part A, one prompt:** small and medium work. The assistant audits, plans, implements and verifies in a single run.
- **Part B, two prompts:** large work only. Prompt 1 audits and writes an implementation plan to a file. You review that file. Prompt 2 implements it. You can run prompt 2 in a new chat; the plan file carries the context.
- Replace every `{{placeholder}}` before sending. Use the same plan file path in both prompts of a pair.
- Give one task per prompt, and name the files or folders when you know them.
- Every prompt is complete: there is no suffix to add.

---

# Part A: One prompt

## 1. Understand a codebase or a piece of code

```text
Explain {{this whole codebase / file / function / flow}} to me as a developer who is new to it. Read only: do not change any files.

For a whole codebase, cover:
1. What the project does, in 3-5 sentences.
2. Tech stack: languages, frameworks, database and key libraries, with versions from the manifest files.
3. Folder structure: one line per top-level folder.
4. Entry points, and how requests or screens flow through the layers.
5. Data model: the main entities and how they relate.
6. Exact commands to install, run, test and build.
7. Conventions I must follow (naming, error handling, state management, styling).
8. Anything surprising, fragile or outdated I should know before touching it.

For a file, function or flow, cover:
1. What it does, in one paragraph.
2. How it works step by step, with line references.
3. Why it might be written this way.
4. Inputs, outputs and side effects.
5. Who calls it, and what would break if I changed it.
6. Bugs, risks or confusing parts.

Quote the file path for every claim. If something is unclear from the code, say so. Do not guess.
```

## 2. Build a feature (small or medium)

For a feature that spans many modules, use B1.

```text
Build: {{feature description}}
Acceptance criteria: {{requirements}}

1. Understand: read the relevant code. List the existing helpers, components and patterns to reuse. If a requirement is ambiguous, pick the most sensible reading, continue, and state it in the report. Ask only if a wrong guess would be costly to undo.
2. Plan briefly: every file to create or change, data and API changes, edge cases (empty, loading, error, permissions, concurrency), and what could break for existing users or callers.
3. Implement the smallest version that meets every acceptance criterion:
   - Match the existing style, structure and patterns.
   - Handle loading, empty, error and permission states.
   - Validate input at trust boundaries (API handlers, forms, external data).
   - Leave no placeholder code, TODOs or mock data.
   - Update every caller, type, export, fixture and doc the change affects.
4. Add or update tests for the new logic, then check each acceptance criterion one by one.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 3. Fix a bug or error

```text
Problem: {{what happens}}
Expected: {{what should happen}}
Steps to reproduce: {{steps}}
Error, stack trace or logs: {{paste, or "none"}}
Environment and when it started: {{local / staging / production, last change}}

1. Reproduce or trace it. Explain what the error means and follow the call chain to the exact line.
2. Identify the root cause with evidence from the code. If there are several possible causes, rank them and rule them out. If the evidence is not enough to fix it safely, ask for the specific missing information instead of guessing.
3. Find every caller of the code you will touch, and other places with the same bug pattern.
4. Fix the root cause once, in the shared code, with the smallest change that fully fixes it. Do not hide the error with try/catch, optional chaining or default values unless that is truly the right behavior, and tell me if it is.
5. Add a regression test that fails before the fix and passes after. Check that other callers still work.

Explain the root cause in plain words in the report.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 4. Review a change and fix the problems

```text
Review {{the current diff / branch / PR / files}} like a strict senior engineer, then fix the confirmed problems. If this is someone else's PR, report only and do not edit.

Check, in this order:
1. Correctness: logic bugs, wrong conditions, off-by-one, null/undefined, async mistakes, race conditions.
2. Security: injection, auth and authorization gaps, secrets, unsafe input, data exposure.
3. Data safety: migrations, destructive operations, missing transactions.
4. Breaking changes for callers, APIs or stored data.
5. Performance: N+1 queries, unnecessary loops or re-renders, missing indexes, large payloads.
6. Tests: is risky logic covered, and do the tests check real behavior?
7. Readability: dead code, duplication, over-engineering, unclear names.

Read the surrounding code, not just the diff. Skip style nits the linter handles. For each finding give: file:line, severity (critical / major / minor / nit), what is wrong, a concrete failure scenario, and the fix.
Fix critical and major findings, plus minor ones that are small and safe. Leave nits in the report. If the change is good, say so.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 5. Refactor one file or module

For a whole codebase or several modules, use B2.

```text
Refactor {{file / module / function}} to make it easier to read and maintain.

Hard rule: external behavior stays exactly the same: inputs, outputs, side effects, errors and public API.

1. Identify what is wrong: duplication, long functions, deep nesting, unclear names, mixed responsibilities, dead code.
2. Check that tests cover the current behavior. If not, write characterization tests first and run them.
3. Refactor in small, safe steps. Remove code only after checking imports, dynamic usage and string references.
4. Do not change formatting or unrelated code.
5. Run the tests before and after, and show both results.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 6. Fix slow performance

```text
{{feature / endpoint / screen}} is slow: {{symptom and numbers, e.g. "takes 4s to load"}}.

1. Measure or trace where the time goes before changing anything. If you cannot measure it here, say so and give the exact steps to measure it.
2. Look for: N+1 queries, missing indexes, unbounded queries, no pagination, repeated work in loops, blocking I/O on the main thread, sequential calls that could run in parallel, missing caching, large payloads, and heavy work at startup.
3. Rank the bottlenecks by impact, with evidence.
4. Fix the top ones with the smallest changes. Keep behavior identical and do not micro-optimize code off the hot path.
5. Measure again and report before/after numbers.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 7. Optimize the database and queries

```text
Review and optimize database usage in {{module or whole backend}} ({{database, ORM}}).

Check:
- N+1 queries and queries inside loops.
- Missing indexes for WHERE, JOIN, ORDER BY and foreign keys.
- SELECT *, or columns and relations that are loaded but not used.
- Unbounded queries with no LIMIT or pagination (prefer cursor pagination for large tables).
- Missing transactions around multi-step writes; wrong isolation levels.
- Lock contention, long transactions and possible deadlocks.
- Connection pool size and connection leaks.
- Data that should be cached, and how to invalidate it.

Rank the issues with file:line, the query, why it is slow or unsafe, and the fix. Then implement the query and code fixes. For index or schema changes, create the migration file with exact definitions and a note about locking on large tables, but do not run it against a shared or production database.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 8. Find risky code with no tests and write the tests

```text
Improve test coverage for {{file / module / whole repo}} using the existing test framework and conventions.

1. If a file or module is named, cover that. If the scope is the whole repo, rank the most dangerous untested areas (money, credits, auth, permissions, data deletion, migrations, parsers, date/time logic, concurrency, external integrations) and cover the top 3. For each area, say what is not covered and what could go wrong.
2. Write tests for:
   - The main success path.
   - Edge cases: empty, null, zero, max values, unicode, very long input, duplicates.
   - Error paths: invalid input, failed dependencies, timeouts.
   - Business rules and permissions.
3. Test behavior, not implementation details. Mock only external boundaries (network, DB, time, randomness). Use one clear focus and a descriptive name per test. No snapshot tests.
4. Run them. If a test exposes a bug, report it; do not bend the test to match the bug or change production code.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 9. Error handling, logging and observability

```text
Review and improve error handling, logging and observability in {{repo / service / module}}, using {{Sentry / OpenTelemetry / Datadog / what the project already uses}}.

Find and fix:
- Swallowed errors, unhandled promise rejections and missing await.
- Errors that leak internals (stack traces, SQL, secrets) to users.
- Inconsistent API error formats.
- Missing timeouts on network calls; missing retries with backoff for flaky calls; retries on non-idempotent operations.
- Logs that contain passwords, tokens or PII, or that lack context.

Then add what is missing:
- Structured JSON logs with request ID, user ID, operation and duration.
- Error tracking with source maps, release tags and PII scrubbed.
- Metrics: request rate, error rate, latency percentiles (p50/p95/p99), queue depth, DB pool usage.
- Tracing across services and to the database.
- Three alerts that would wake someone only for real user impact.

Use one consistent pattern based on the best one already in the code. Keep overhead low.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 10. Review and improve API design

```text
Review the API in {{folder / OpenAPI file}} and fix what can be fixed without breaking clients.

Check:
- Consistent naming, HTTP methods, status codes and URL structure.
- One consistent error response format.
- Pagination, filtering and sorting on list endpoints.
- Input validation and response shapes (no over-fetching or leaked internal fields).
- Idempotency for POST/PUT where retries happen (payments, orders).
- Versioning strategy and breaking-change risks.
- Auth and permission requirements documented for each endpoint.
- Rate limits and payload size limits.

List findings per endpoint and mark each as breaking or non-breaking. Check every client in the repo before calling a change non-breaking. Implement the non-breaking fixes and update the API docs and tests. For breaking ones, describe the migration path and leave them for my decision. Include a short API style guide based on the best patterns already in the code.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 11. Tighten type safety (TypeScript)

```text
Improve type safety in {{folder}} without changing runtime behavior.

1. Find every `any`, unsafe `as` cast, non-null assertion (`!`), `@ts-ignore` and `@ts-expect-error`.
2. Replace them with real types or type guards. Where external data needs schema validation that could reject input accepted today, list it for my decision.
3. Share types between frontend and backend where possible instead of duplicating them.
4. Check what would break if the missing `strict` flags were turned on, and list it without enabling them.
5. Justify every unsafe type you leave.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 12. Fix race conditions and concurrency bugs

```text
Find and fix race conditions and concurrency bugs in {{module}}.

Focus on: check-then-act patterns (check balance, then deduct), double submits, parallel requests on the same resource, counters and balances updated without atomic operations or locks, background jobs that can run twice, webhooks delivered more than once, and cache vs database inconsistencies.

For each one give the exact sequence of events that causes it, the impact and the fix: atomic update, unique constraint, transaction with the right isolation, row lock, idempotency key or distributed lock. Fix in order of impact, using the simplest mechanism that is correct, and add a test that runs the conflicting operations in parallel. If a constraint needs a migration, create the file, include a check for existing rows that would violate it, and do not run it against a shared database.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 13. Audit and update dependencies

For a major framework or language upgrade, use B4.

```text
Audit and update the dependencies in {{package.json / requirements.txt / go.mod / etc.}}.

1. Run the package manager's audit command and list vulnerabilities by severity, and whether the vulnerable code is reachable here.
2. List outdated packages: current, latest, and whether the upgrade is major.
3. Find unused dependencies (check configs, scripts, plugins and dynamic imports), duplicates (e.g. two date libraries), and heavy packages a built-in or lighter option could replace.
4. Implement in this order, verifying after each group: security fixes, safe minor/patch updates, then removal of packages proven unused. Keep the lockfile in sync.
5. Do not apply major upgrades or replace libraries. For each, read its migration guide, list the breaking changes that affect this code, and recommend an order.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 14. CI/CD pipeline

```text
Review the CI/CD pipeline for this repo on {{GitHub Actions / GitLab CI / other}}, then create or fix it.

- On every pull request: install from the lockfile with caching, then run lint, type check, unit tests and build. Jobs fail fast with clear errors.
- On merge to main: build and deploy to {{target}}, with secrets taken only from the CI secret store.
- Add: dependency caching, a concurrency group that cancels outdated PR runs (never a deploy in progress), pinned action versions, least-privilege CI token permissions, and a README status badge.

Run the same commands locally to prove they pass. Do not trigger a deploy. Explain every job in one line and list the secrets I must add.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 15. Docker image optimization

```text
Audit and optimize the Dockerfile(s) in this repo for size, build speed and security.

- Multi-stage build; final image has only runtime files.
- Small, pinned base image (slim/alpine/distroless where compatible).
- Layer order that maximizes cache hits (manifests and dependency install before source).
- A complete .dockerignore.
- Non-root user.
- No secrets in layers or build args.
- A HEALTHCHECK, and correct signal handling for graceful shutdown.

Build and start the image before and after, and report size and build time. If Docker is not available, say so and give me the commands.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 16. Write documentation

```text
Write or update {{README.md}} for this project based on the actual code, keeping existing content that is still correct.

- What it is and who it is for.
- Tech stack.
- Prerequisites and exact setup steps.
- Environment variables: a table with name, purpose, example value and whether it is required (never real secrets).
- How to run, test, lint and build.
- Folder structure overview.
- Deployment steps.
- Common problems and fixes.

Keep it short and scannable. Verify every command against the project's scripts. Change documentation only, and report anything you could not verify.
```

## 17. Commit message and PR description

```text
Look at the current diff and write the text below. Do not commit, push or change files.
1. A commit message in Conventional Commits format (feat/fix/refactor/perf/chore/docs/test), subject under 72 characters, plus a body explaining why.
2. A PR description with: Summary, What changed, Why, How to test (steps), Screenshots needed (yes/no), Risks and rollback plan, and Follow-ups.
Be specific; no filler. Do not claim tests were run unless you can see that they were.
```

## 18. Production readiness check and fix

```text
Check whether this app is ready for production, then fix the gaps that can be safely fixed in code. Give pass / fail / unknown for each item, with file paths as evidence:

- Environment config validated at startup; no secrets in code.
- Health check endpoint; graceful shutdown.
- Structured logging, error tracking and basic metrics.
- Database migrations, backups and a tested restore process.
- Rate limiting, timeouts and retries on external calls.
- Security headers, CORS, HTTPS-only.
- Background jobs: retries, dead-letter handling, idempotency.
- Caching strategy and cache invalidation.
- CI runs lint, type check, tests and build on every PR.
- Rollback plan for deploys.
- Load: what breaks first at 10x the current traffic?

Rank the failures and fix the small and medium ones, launch blockers first. For anything that needs infrastructure, accounts or a large change, give me the exact steps. End with the updated checklist and the top 5 things still open before launch.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

---

# Part B: Two prompts (large work)

Run prompt 1, review and edit the plan file, then run prompt 2.

## B1. Large feature

### B1, prompt 1: Audit and plan

```text
I want to build a large feature: {{feature description}}.
Requirements: {{requirements or acceptance criteria}}

Audit the codebase and write an implementation plan. Cover:
1. Your understanding of the requirement, the acceptance criteria, and every question or ambiguity.
2. Existing code, helpers, components and patterns to reuse (with file paths).
3. Every file to create or change, and why.
4. Data, schema and API changes, with migration steps.
5. Edge cases and failure modes (empty, loading, error, permissions, concurrency).
6. What could break for existing users or callers.
7. Tests and rollout.
8. The smallest version that delivers the core value, and what can wait.

Write the plan to {{plan file, e.g. docs/plans/feature.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B1, prompt 2: Implement the plan

```text
Implement the feature plan in {{plan file, e.g. docs/plans/feature.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Feature rules:
- Reuse existing helpers and components before writing new ones.
- Handle loading, empty, error and permission states. Validate input at every trust boundary.
- Leave no placeholder code, TODOs or mock data.
- At the end, check every acceptance criterion and mark it pass / fail / not verified.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B2. Codebase refactor and code quality

### B2, prompt 1: Audit and plan

```text
Audit {{whole repo / folders}} for code quality and write a refactoring plan.

Find:
- Unused files, exports, functions, components, variables, styles, env vars and dependencies. Say how each was verified unused (imports, dynamic usage, reflection, string references).
- Duplicate logic that should be one shared function.
- Abstractions with only one user, wrappers that add nothing, and config nobody sets.
- Commented-out code, stale TODOs and debug logs.
- Inconsistent patterns (e.g. three ways of fetching data or handling errors). Name the pattern to keep.
- Long functions, deep nesting, unclear names, oversized files and mixed responsibilities.
- Wrong layer boundaries and circular dependencies.
- Weak types, missing error handling, and risky code with no tests.
- Bugs. List them separately: a refactor must not silently change behavior.

Rank by payoff and risk. Plan characterization tests before any refactor of untested code. Do not propose rewrites or new abstractions without concrete evidence of the problem they solve.

Write the plan to {{plan file, e.g. docs/plans/refactor.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B2, prompt 2: Implement the plan

```text
Implement the refactoring plan in {{plan file, e.g. docs/plans/refactor.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Refactor rules:
- External behavior stays the same: inputs, outputs, side effects, errors and public API. Fix a listed bug only if the plan has a separate task for it.
- Write and run the characterization tests before touching untested code.
- Before deleting anything, search again for imports, dynamic usage and string references.
- Keep structural changes, deletions and bug fixes in separate phases. Do not reformat unrelated code.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B3. Full security audit and hardening

For smaller, platform-only security work, use the web or mobile security prompt.

### B3, prompt 1: Audit and plan

```text
Do a security audit of {{whole repo / module}} and write a hardening plan. I own this code or am authorized to test it. Review code and local config only; do not attack live systems.

Cover the OWASP Top 10 and these areas:
1. Authentication: password hashing, tokens and sessions, expiry, refresh, logout, MFA, brute-force protection.
2. Authorization: missing access checks, IDOR (can user A reach user B's data by changing an ID?), role escalation, admin routes.
3. Injection: SQL/NoSQL, command, template, path traversal, SSRF, XSS, header injection.
4. Input validation at every trust boundary, including file uploads (type, size, content, storage path).
5. Secrets: hard-coded keys, git history, logs, error messages, client bundles and mobile apps. Never print a secret value; give its location only.
6. Sensitive data: PII in logs, over-sharing in responses, encryption at rest and in transit.
7. Rate limiting and abuse: login, OTP, signup, password reset, expensive endpoints.
8. Dependencies with known vulnerabilities (run the audit command).
9. Configuration: CORS, cookies, security headers, debug mode, default credentials, stack traces in production.
10. Business logic: payments, credits, coupons, race conditions, replay, trusting client-sent values.

For each finding: severity (critical / high / medium / low), file:line, attack steps, impact and fix. Report only issues you can point to in the code; mark uncertain ones "needs verification".

Write the plan to {{plan file, e.g. docs/plans/security.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
- The plan file will describe real weaknesses: add a warning at its top not to publish it while they are open.
```

### B3, prompt 2: Implement the plan

```text
Implement the security hardening plan in {{plan file, e.g. docs/plans/security.md}}. Keep features working.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Apply these standards wherever the plan touches them:
- Schema validation at every API and form boundary; reject unknown fields.
- Authorization on every route, with ownership checks on every resource ID.
- Parameterized queries; no string-built SQL or shell commands.
- argon2id, or bcrypt with a proper cost. Existing users must still be able to log in.
- Short-lived access tokens, rotating refresh tokens, revocation on logout and password change.
- HttpOnly, Secure, SameSite cookies; CSRF protection where cookies carry auth.
- Rate limiting on auth, OTP, password reset and expensive endpoints.
- Security headers and a strict CORS allow-list.
- Generic client errors; detailed server logs without secrets or PII.
- Secrets in environment variables, validated at startup. Tell me which leaked keys I must rotate.
- File uploads: allow-listed types, size limit, content check, random names, no execution.
- Audit logs for login, role changes, payments and deletions.

Add a test for each critical and high fix that proves the attack now fails and legitimate use still works. Report behavior changes users will notice, and the config or env changes deployment needs.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B4. Major framework or language upgrade

### B4, prompt 1: Audit and plan

```text
Plan the upgrade of {{framework/library/language}} from {{current version}} to {{target version}}.

1. Read the official migration guide and changelog for every version in between. If you cannot access one, say so; do not rely on memory.
2. List every breaking change and deprecation that affects this codebase, with file paths.
3. List every dependency that needs a compatible version, and any that has none.
4. Put the steps in order, including codemods where available.
5. Run the build, type check, linter and tests now, and record the baseline.

Write the plan to {{plan file, e.g. docs/plans/upgrade.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B4, prompt 2: Implement the plan

```text
Carry out the upgrade plan in {{plan file, e.g. docs/plans/upgrade.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Upgrade rules:
- Do not upgrade unrelated packages or mix in refactors. The dependency changes listed in the plan are approved.
- Review every codemod's diff.
- Fix deprecations properly; do not silence them or force peer dependencies.
- Compare the final results with the baseline and give me a manual test checklist for the riskiest areas.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```
