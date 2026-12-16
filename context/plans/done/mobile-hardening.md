---
last_updated: 2026-12-07
status: done
---
# Mobile app hardening plan

Source: [docs/MOBILE_AUDIT.md](../../../docs/MOBILE_AUDIT.md) (finding IDs below refer to it). Scope: `my-expo-app/` only. Baseline 2026-12-07 on `main` (`d2eece2`): `tsc` clean, ESLint 0 errors / 1 warning, Jest 77/77.

## Ground rules for every step

- Branch `chore/mobile-hardening`. One concern per step, one commit per step (`type(scope): summary`, per `context/code-quality.md`).
- No UI or behaviour change unless the step is marked **visible change** and names the bug it fixes.
- Every step runs, in `my-expo-app/`: `npm run typecheck`, `npm run lint`, `npm test`, then `$env:CI = "1"; npx expo export --platform android --platform ios`. Steps that add a native module or config plugin also run `npx expo prebuild --clean --no-install` into a scratch copy, plus `npx expo-doctor`. A native iOS compile is not possible on this Windows host: iOS is checked through export and prebuild output, and an EAS `preview` build is needed before release.
- Tests for everything touched: Jest for logic, RNTL for components.
- Prettier/ESLint `--fix` only on the files the step edits.
- No new dependency without the decision below being approved. Native changes go through `app.config.ts` and config plugins only (the `android/` and `ios/` folders are generated and gitignored).
- Update `context/features/mobile-app.md` in the same step when behaviour or setup changes (AGENTS.md rule 2).

## Decisions needed before Stage 1

| ID | Question | Recommendation |
|----|----------|----------------|
| D1 | Crash reporting vendor (H1) | `@sentry/react-native`: has an Expo config plugin, works with EAS source maps, and keeps the existing `EXPO_PUBLIC_SENTRY_DSN`. Needs a Sentry project and an `SENTRY_AUTH_TOKEN` EAS secret (owner action). |
| D2 | Over-the-air updates (M3) | Install `expo-updates`, keep `runtimeVersion: appVersion`, use the existing `eas.json` channels, and ship OTA for JS-only fixes to `preview` first. Alternative: delete the dead `updates` key and ship store builds only. |
| D3 | Certificate pinning (L4) | Not now. Revisit when E2EE ships; the rotation and outage risk outweighs the gain while TLS plus HSTS on the API is in place. |
| D4 | Tablets (L5) | Leave as is (phone-only, portrait). |
| D5 | `textMuted` contrast (M9) | Darken to `#6F6879` (5.0:1). Visible change: needs design sign-off. |
| D6 | iOS App Store id (M4) | Supply the numeric id once the app record exists. Until then the force-update screen uses the web download page on iOS. |

## Decisions recorded on 2026-12-07

- D1, D2 and D5 were resolved by the owner. Keep crash recovery in the app without adding telemetry integrations, ship through store builds, and retain the current muted text colour.
- D3 and D4 follow the recommendations above. D6 uses the website fallback until a numeric iOS App Store ID is configured for the build.

## Implementation record

- Stage 1 implementation is complete with the D1 decision above. Hosted PR CI runs once a PR is opened.
- Stage 2 implementation is complete with the D2 and D5 decisions above. Shortlist endpoints return complete collections, so their screens gain virtualization without a cursor contract change. M1 was reproduced on the Android 15 (API 35) emulator and fixed with Android `behavior="height"` in `app/chat/[threadId].tsx` and `app/support/[id].tsx` plus RNTL tests. M7 also split `app/company/(tabs)/talent.tsx` into `src/features/company/talent/{TalentCard,TalentFilterSheet}.tsx` with RNTL tests. The scratch iOS prebuild generated the required-reason manifest (`PrivacyInfo.xcprivacy`); Xcode archive validation remains a release check.
- Stage 3 is complete: L3 was verified at `font_scale = 2.0` on the Android 15 emulator and fixed via `maxFontSizeMultiplier` caps on fixed-height chrome and wrapping section headers; the manual Maestro workflow, `MOBILE_STANDARDS.md`, and updated `docs/MOBILE_AUDIT.md` are in place. Local verification passed (`npm run check` with 37 suites / 122 tests and coverage floors, Android + iOS `expo export`, and 20/20 `expo-doctor` checks); re-running Maestro against a rebuilt staging APK remains a release gate. See [audit status](../../../docs/MOBILE_AUDIT.md#implementation-status).

## Stage 1: High

| Step | Finding | Change | Tests |
|------|---------|--------|-------|
| 1.1 | H4 | `.github/workflows/ci-mobile.yml`: on PRs touching `my-expo-app/**` or `packages/validation/**`, run Node from `.nvmrc`/the web CI version, `npm ci`, `npm run check`, `expo export` (android + ios), `expo-doctor`. Also add `.expo/*` to ESLint `ignores` (L2) so CI starts at zero warnings. | CI run green on the branch. |
| 1.2 | H3 | `openUrl` in `src/lib/links.ts` accepts only `https:`/`http:` URLs parsed with `URL`; anything else is ignored. All callers keep their call sites. | `src/lib/__tests__/links.test.ts`: https opens; `javascript:`, `intent:`, `file:`, custom schemes, empty and malformed strings do not. |
| 1.3 | H2 | `export function ErrorBoundary` in `app/_layout.tsx` (Expo Router convention) rendering the existing `ErrorState` with **Try again** (`retry`). After 1.4 it also reports the error. Visible change only when a screen crashes (today: blank app). | RNTL: a throwing child renders the fallback; Retry re-renders. |
| 1.4 | H1 (D1) | Add `@sentry/react-native` and its config plugin. `src/lib/monitoring.ts` initialises only when `env.sentryDsn` is set, tags `appEnv`/version, and drops request headers, bodies and breadcrumb data (scrubs tokens, phone numbers, emails, OTPs). Wrap the root layout; report from the 1.3 boundary and from `errorMessage`'s runtime-error branch. EAS uploads source maps when `SENTRY_AUTH_TOKEN` is set. | Unit: the scrubber removes `Authorization`, `refreshToken`, phone and email patterns; no init without a DSN. |

## Stage 2: Medium

| Step | Finding | Change | Tests |
|------|---------|--------|-------|
| 2.1 | M4 | Force update: Android `market://details?id=${Application.applicationId}`; iOS uses `itms-apps://apps.apple.com/app/id<id>` only when an id is configured (D6), else the website download page. Bug fix; no visible change. | Unit test for the URL builder per platform and environment. |
| 2.2 | M6 | `routeForDeepLink`, `guardRedirect`, `homeFor` and the onboarding step helpers return `Href`; remove all 8 `as never` casts. | Existing guard and deep-link tests pass unchanged; `tsc` catches a bad route. |
| 2.3 | M2 | Zod schemas for `SessionPayload`, `MeResponse` and `AppConfig` in `src/api/schemas.ts`, applied where those three are fetched. Schemas are non-strict (unknown keys pass) so additive backend changes never break old builds. A parse failure reports to monitoring and surfaces as `ApiError('CONTRACT_MISMATCH')`. | Valid fixtures parse; a missing required field gives `CONTRACT_MISMATCH`; extra fields pass. |
| 2.4 | M5 | Move the paginated `ScrollView` + `.map` lists to `FlashList` with `onEndReached`: chat list, applications, wallet ledger, shortlists index and detail. Same rows, same styles. Screens that mix a header with the list use `ListHeaderComponent`, as `home.tsx` does. | RNTL: renders rows, loads the next page at the end, empty state; Maestro smoke on Android. |
| 2.5 | L1 | `stopRealtime` clears `typingTimers` and `invalidateTimers`. | Fake timers: no invalidation or state update after stop. |
| 2.6 | M8 | Tests for `src/auth/session.ts` (no token, cached start, offline start, refresh failure signs out, sign-out wipes) and `src/realtime/socket.ts` (connect, background grace, reconnect resync, teardown). Add a Jest coverage threshold for `src/api`, `src/auth`, `src/navigation`, `src/lib` at the level reached, so it only goes up. | The tests themselves. |
| 2.7 | M1 | **Verify first** on an Android 15 device or emulator: open a chat and a support thread, focus the composer. If the keyboard covers it, set `behavior="height"` on Android in both screens; if that still fails, propose `react-native-keyboard-controller` as a new decision. Bug fix only if reproduced. | Maestro step that types into the composer and asserts it is visible. |
| 2.8 | M10 | Run prebuild, inspect the merged iOS `PrivacyInfo.xcprivacy`, and add missing required-reason entries (UserDefaults, file timestamp, system boot time, disk space) via `ios.privacyManifests`. | Prebuild output diff recorded in the PR. |
| 2.9 | M7 | Split `app/company/listing/[id]/edit.tsx` into per-step components plus a `useListingDraft` hook under `src/features/company/listing/`; move the form to react-hook-form + zod like the other forms. Add `usePreventRemove` with a discard confirm when the current step is dirty (**visible change**: fixes silently lost edits). Then extract the chat thread's send/retry/pending-queue logic into `src/features/chat/useChatThread.ts`. `company/(tabs)/talent.tsx` follows the same pattern only if time allows. | RNTL for the editor steps (validation, save, discard confirm); unit tests for the extracted chat hook. |
| 2.10 | M9 (D5) | `textMuted` to the approved colour. **Visible change**: fixes WCAG AA contrast. | Contrast assertion in a theme unit test. |
| 2.11 | D2 | If approved: `expo-updates`, channel per profile, `checkAutomatically: ON_LOAD`, a short runbook in `docs/runbooks/mobile-ota.md` (when OTA is allowed: JS-only, same runtime version; rollback with `eas update:republish`). If rejected: delete the `updates` key. | Prebuild plus export; runbook reviewed. |

## Stage 3: Low and close-out

| Step | Finding | Change |
|------|---------|--------|
| 3.1 | L3 | Check the main screens at the largest system font on Android; cap `maxFontSizeMultiplier` only on fixed-height chrome that breaks (tab bar, status pills). Change nothing that does not break. |
| 3.2 | — | Add the Maestro flows to CI as a manual `workflow_dispatch` job (they need an emulator and a seeded API). |
| 3.3 | — | `my-expo-app/MOBILE_STANDARDS.md`: the conventions enforced above (folder layout, data layer, storage, links, lists, errors, a11y, testing, release/OTA). Link it from the README and `context/features/mobile-app.md`. |
| 3.4 | — | Update `docs/MOBILE_AUDIT.md` with each finding's status; move this plan to `context/plans/done/`. |

Not planned (documented in the audit): certificate pinning (D3), tablet layouts (D4), root/jailbreak detection (L6), E2EE crypto review (separate track).

## Order and size

Stage 1 is about one day of work and has no UI risk apart from the crash fallback. 2.1 to 2.6 are mechanical and independent. 2.7 and 2.8 need a device or prebuild check first. 2.9 is the largest step and the only refactor with a deliberate behaviour change. 2.10 and 2.11 wait on D5 and D2.
