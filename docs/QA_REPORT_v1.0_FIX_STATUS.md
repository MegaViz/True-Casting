# QA Report v1.0: fix status (2026-12-06)

Source: `True_Casting_QA_Report v1.0.xlsx` (24 rows, tested 05-Dec-2026). B_009 is a duplicate of B_008.

"Earlier commit" = `0a7810f` (6 Dec). "This pass" = the uncommitted changes listed at the end.

| Ticket | Issue | Status | Where |
| --- | --- | --- | --- |
| B_001 | Sign-up with a registered number signs in silently | Fixed. Web was done in the earlier commit; this pass adds mobile | `otp.service.ts` (`intent: SIGNUP` → `ALREADY_REGISTERED`), web signup, mobile `verify.tsx`/`role.tsx` |
| B_002 | Account tab first/last name blank | Fixed (earlier commit) | `account-settings.tsx`, `talent.service.ts` backfill |
| B_003 | Talent sign-up accepts an invalid email | Fixed (earlier commit) | signup `accessProblem`/`sendCode` |
| B_004 | "95% top match" shown with no matches | Fixed (earlier commit) | `home/page.tsx` |
| B_005 | Add bio opens an editor with no Bio field | Fixed (earlier commit) | `setup-steps.tsx` BasicStep bio |
| B_006 | Validation error not visible on long forms | Fixed (earlier commit) | `focusFirstError` + message near Save |
| B_007 | Resend code sometimes does nothing | Fixed (this pass) | The button now stays locked for the server's full `Retry-After` (it used to cap at 60 s, so retries hit the same 429 and looked ignored). It also shows "A new code was sent" after each successful send, and the rate-limit text no longer says "this number" when it is the device limit |
| B_008 / B_009 | Rejection shown before any upload | Fixed. Earlier commit: the reason only shows for a real rejection. This pass: "Status: Not submitted" when nothing was submitted, and submitted/reviewed dates under a rejection so the company knows it was their own earlier document | `verification.service.ts`, `company-setup-steps.tsx` |
| B_010 | Generic date error under the campaign form | Fixed (earlier commit) | `create-campaign-drawer.tsx` per-field date rules |
| B_011 | Title error not inline, one at a time | Fixed (earlier commit) | same file, all field errors at once |
| B_012 | Blank "U —" talent in search/recommended | Fixed (earlier commit) | `talent-search.service.ts` excludes profiles with no name or category |
| B_013 | Niche search ("Lifestyle") returns nothing | Fixed (earlier commit) | `catalog.findByLabel` niches + `tcd.niche_codes` |
| B_014 | Empty drafts pile up, no delete | Fixed (earlier commit) | Draft only created on Step 2 save; `DELETE /listings/:id` + "Delete draft" action |
| B_015 | Admin sign-up/analytics charts show 0 | Fixed (earlier commit) | Live SQL series in `admin.service.ts` (column names checked against the schema in this pass) |
| B_016 | KPI "urgent" vs alert "overdue" | Fixed (earlier commit) | `urgent()` limited to the 20–24 h window |
| B_017 | Background worker never runs | **Needs a deploy from you.** Code side was done in the earlier commit (heartbeat, rollup on boot). The worker process is simply not deployed | New `docs/runbooks/worker.md`: add a second Coolify app running `npm run start:worker` |
| B_018 | Company name breaks mid-word | Fixed (earlier commit) | `table-layout: auto`, truncate + tooltip |
| B_019 | "Step 2 of 2" vs "Step 4 of 4" | Fixed. Earlier commit made both 4 steps; this pass also renames the sign-up wizard's last step from "Team & contact" to "Business verification", to match | verification/onboarding pages, signup `WIZARD_STEPS` |
| B_020 | Table headers run together, mixed case | Fixed (earlier commit) | `data-table.tsx` uppercase, nowrap headers |
| B_021 | Approve company verification → server error | Fixed (earlier commit) | Creates the wallet before the sign-up grant; post-commit Redis failure no longer 500s |
| B_022 | Audit Entity overlaps Actor | Fixed (earlier commit) | `audit/page.tsx` wrap + auto table layout |
| B_023 | Admin Role dropdown can't be chosen | Fixed (earlier commit) | Roles auto-seeded, portal dropdown `position: fixed` override removed |
| B_024 | No company sign-up entry point | Fixed (earlier commit) | "Sign up as a company" on Sign In and in the header → `/auth/signup?role=company` |

## Totals

- 24 rows: 23 unique issues, since B_009 = B_008.
- 18 were already fixed in commit `0a7810f`.
- 5 were fixed or completed in this pass: B_001 (mobile), B_007, B_008, B_009 and B_019 (label).
- 1 needs a deploy from you: B_017. Run the worker service; see the runbook.

## Checks run in this pass

- Web: `npm run type-check` passes; Biome lint shows the same 6 warnings as before.
- Mobile: `tsc --noEmit` passes, ESLint is clean, jest 77/77.
- Not done: a live browser or device run. A real QA re-test is still needed for every ticket.
