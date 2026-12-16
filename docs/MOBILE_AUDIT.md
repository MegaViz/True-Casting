---
last_updated: 2026-12-07
status: stable
---

# Mobile app audit (`my-expo-app/`)

Phase 2 of the mobile production-readiness review. Baseline on 2026-12-07: `tsc` clean, ESLint 0 errors (1 warning), Jest 77/77 passing in 24 suites.

Severity: **Critical** = data loss, security breach or store rejection now. **High** = production incident likely or invisible. **Medium** = real defect or risk with limited blast radius. **Low** = hygiene.

No Critical findings. Paths are relative to `my-expo-app/`.

## Implementation status

Updated 2026-12-07 on `chore/mobile-hardening`. The findings below preserve the original audit observations.

Local verification passed on Windows with 122 tests across 37 suites (typecheck, ESLint + Prettier, Jest with coverage floors, Android + iOS `expo export`, and 20/20 `expo-doctor` checks) and on Node 24 in Linux (generated Expo Router types, production bundles, 20/20 Expo Doctor checks, and scratch Android/iOS prebuilds).

| Finding | Status | Outcome |
| --- | --- | --- |
| H1 | Declined | External crash reporting was declined. The unused Sentry DSN configuration was removed. |
| H2 | Implemented | The Expo Router boundary displays a retry and generic error copy. A component test exercises a crash and recovery. |
| H3 | Implemented | Member links parse as URLs and open only with HTTP or HTTPS. Jest covers allowed schemes and invalid inputs. |
| H4 | Implemented | Mobile PR checks generate typed routes, run checks with coverage, export both bundles and run Expo Doctor. Hosted CI still requires a PR. |
| M1 | Implemented (reproduced on Android 15) | Reproduced on the Android 15 (API 35) emulator where the software keyboard covered both `chat-composer` and `support-composer`. Updated `app/chat/[threadId].tsx` and `app/support/[id].tsx` to `behavior="height"` on Android (with zero `keyboardVerticalOffset` on Android chat), covered by RNTL tests. Re-running `e2e/android-composers.yaml` against a rebuilt staging APK remains a release check. |
| M2 | Implemented | Session, MFA, `/me` and app-config boundaries validate responses while retaining extra fields. Invalid payloads surface as `CONTRACT_MISMATCH`. |
| M3 | Closed | Store builds were selected. Removed the unused updates, runtime version and release channels configuration. |
| M4 | Implemented | Android uses the running package ID. iOS uses an optional numeric build setting and falls back to the download page. |
| M5 | Implemented | Chat, applications and the wallet ledger virtualize cursor pages. Both shortlist screens virtualize the complete collections their existing endpoints return. |
| M6 | Implemented | Removed eight route bypass casts and checked navigation against generated declarations. |
| M7 | Implemented | Listing steps share a validated draft with confirmation before discarding changes. Chat send and retry live in `useChatThread`, and `app/company/(tabs)/talent.tsx` was split into `src/features/company/talent/{TalentCard,TalentFilterSheet}.tsx`. |
| M8 | Implemented | Added session, socket lifecycle, apply, chat, keyboard avoiding, font-scale chrome, talent search, route recovery, list and listing editor regression tests (37 suites, 122 tests). `npm run check` enforces per-directory coverage floors. |
| M9 | Declined | The current muted text colour was retained by design decision. The original WCAG AA contrast gap remains. |
| M10 | Implemented and prebuilt | A scratch iOS prebuild originally generated no app manifest. The updated prebuild generated `ios/TrueCasting/PrivacyInfo.xcprivacy` with UserDefaults (`CA92.1`), file timestamps (`C617.1`, `0A2A.1`, `3B52.1`), system boot time (`35F9.1`) and disk space (`E174.1`, `85F4.1`). Xcode archive validation remains a release check. |
| L1 | Implemented | Teardown clears typing and invalidation timers and ignores responses from closed connections. Fake-timer tests cover both paths. |
| L2 | Implemented | ESLint ignores generated `.expo` files. |
| L3 | Implemented (checked at 200% on Android 15) | Inspected Talent Home, Chats and Profile on the Android 15 (API 35) emulator at `font_scale = 2.0`. Capped `maxFontSizeMultiplier` on fixed-height tab, badge and filter chrome (`TabBar`, `ChatList`, `home.tsx`) and enabled wrapping on section headers, covered by RNTL tests. Re-running `e2e/android-large-text.yaml` against a rebuilt staging APK remains a release check. |
| L4 | Deferred | Certificate pinning stays outside this plan. |
| L5 | Closed | Retained the phone-first portrait layout. |
| L6 | Out of scope | Root and jailbreak detection remain outside this plan. |

## Findings

### High

| # | Area | Location | Problem | Fix |
|---|------|----------|---------|-----|
| H1 | Reliability | `src/config/env.ts:8`, `app.config.ts:171` | `sentryDsn` is plumbed into config but no crash SDK is installed. Production JS crashes, native crashes and the `console.error` in `src/api/errors.ts:186` go nowhere. | Add `@sentry/react-native` with its Expo config plugin, init in `app/_layout.tsx` only when a DSN is set, scrub `Authorization`/tokens/phone/email in `beforeSend`, upload source maps from EAS. |
| H2 | Reliability / UX | `app/_layout.tsx` (no `ErrorBoundary` export anywhere) | A render-time throw in any screen unmounts the whole tree: blank app or crash, no recovery. | Export `ErrorBoundary` from the root layout (Expo Router convention) using the existing `ErrorState` with a Retry, and report to Sentry. |
| H3 | Security | `src/lib/links.ts:31`, callers `src/features/chat/MessageBubble.tsx:73`, `src/features/talent/ProfileLinks.tsx:164`, `TalentProfileView.tsx:261,355,417` | `openUrl` opens any string another member controls (chat `POST_LINK` meta, profile links, showreel URL) with no scheme check, e.g. `intent:` / custom schemes (MASVS-PLATFORM-2). | Parse with `URL`; allow only `https:` (and `http:`); otherwise no-op. Unit test. |
| H4 | Release | `.github/workflows/` (only `ci-backend.yml`, `ci-web.yml`) | Mobile typecheck, lint, tests and bundle export never run on PRs; regressions reach builds unseen. | Add `ci-mobile.yml` (paths `my-expo-app/**`, `packages/validation/**`): `npm ci`, `npm run check`, `expo export` for android + ios, `expo-doctor`. |

### Medium

| # | Area | Location | Problem | Fix |
|---|------|----------|---------|-----|
| M1 | Platform | `app/chat/[threadId].tsx:336`, `app/support/[id].tsx:79` | `KeyboardAvoidingView` has `behavior={undefined}` on Android and relies on `adjustResize`. With SDK 58's mandatory edge-to-edge on Android 15+ the window may not resize, hiding the composer. **Verify on an Android 15 device before fixing.** | If confirmed: `behavior="height"` on Android (or `react-native-keyboard-controller` if that is not enough). |
| M2 | TypeScript / data | `src/api/types.ts` (1,170 lines, cast-only), `src/api/client.ts:73` | Responses are trusted by cast. A backend contract drift becomes an undefined-property crash deep in a screen instead of a clear error at the boundary. | Zod-parse the payloads the app cannot run without: `SessionPayload`, `MeResponse`, `AppConfig`. Not the whole surface. |
| M3 | Release | `app.config.ts:175`, `package.json` | `updates` and `runtimeVersion` are configured but `expo-updates` is not installed: OTA is neither on nor deliberately off. | Decide. Either install `expo-updates` with per-profile channels (already in `eas.json`) and a staged-rollout policy, or delete the dead `updates` key. |
| M4 | Bug | `app/(system)/force-update.tsx:10` | iOS store URL `itms-apps://apps.apple.com/app/true-casting` has no numeric app id, so it is not a valid listing. It only works because `canOpenURL` is false without `LSApplicationQueriesSchemes` and the web fallback runs. Android hard-codes the production package for staging/dev builds. | Use `Application.applicationId` on Android; take the iOS App Store id from `AppConfig.links` (or config `extra`), else the web fallback. |
| M5 | Performance | `src/features/chat/ChatList.tsx:332`, `app/(talent)/applications.tsx:191,206`, `app/company/wallet.tsx:226`, `app/company/shortlists/index.tsx:62`, `shortlists/[id].tsx:44` | Paginated lists render with `ScrollView` + `.map`: every loaded page stays mounted, and "load more" grows the tree without bound. | Move to `FlashList` as the feed, applicants and notifications screens already do; no visual change. |
| M6 | TypeScript | `app/_layout.tsx:76,98`, `app/notifications.tsx:139`, `app/(talent)/home.tsx:168`, `app/settings/profiles.tsx:25`, `src/features/company/MessageTalent.tsx:58`, `src/features/onboarding/talentSteps.ts:60`, `src/features/profiles/PublicProfileScreen.tsx:153` | 8 `as never` casts switch off typed routes; a renamed screen compiles and 404s at runtime. | Return `Href` from `routeForDeepLink`/`guardRedirect`/step helpers and drop the casts. |
| M7 | Architecture / UX | `app/company/listing/[id]/edit.tsx` (867 lines; 30-field `useState` at :146), `app/chat/[threadId].tsx` (696), `app/company/(tabs)/talent.tsx` (573) | Oversized screens mixing data, logic and UI. The listing editor skips the project's react-hook-form + zod convention, and back mid-step discards unsaved edits silently. | Split into feature components and hooks under `src/features/*`; add `usePreventRemove` with a discard confirm when the step is dirty. Behaviour stays the same apart from the confirm, which is called out. |
| M8 | Testing | `src/auth/session.ts`, `src/realtime/socket.ts` (461 lines), screens | No tests for bootstrap/offline-start/sign-out wipe or socket lifecycle; component tests cover two widgets; no coverage gate; Maestro flows not in CI. | Unit tests for `session.ts` and socket reconnect/teardown; RNTL tests for apply and chat send/retry; a coverage threshold on `src/api`, `src/auth`, `src/navigation`, `src/lib`. |
| M9 | Accessibility | `src/theme/colors.ts:30` (`textMuted #888092`, 27 uses) | 3.57:1 on `background` fails WCAG AA for body text (4.5:1). | Darken to ≥ 4.5:1 (e.g. `#6F6879`). **Visual change: needs design sign-off.** |
| M10 | Store compliance | `app.config.ts` (no `ios.privacyManifests`) | MMKV, UserDefaults and file-timestamp APIs need required-reason entries. Verify the merged `PrivacyInfo.xcprivacy` after prebuild or App Store Connect will warn or reject. | Check the prebuilt manifest and add missing `NSPrivacyAccessedAPITypes` via config. |

### Low

| # | Area | Location | Problem | Fix |
|---|------|----------|---------|-----|
| L1 | Memory / leaks | `src/realtime/socket.ts:52,105` vs `stopRealtime` at :376 | `typingTimers` and `invalidateTimers` survive `stopRealtime`, so an invalidation can fire on the post-sign-out cache and a typing timer can set state after teardown. | Clear both maps in `stopRealtime`; test. |
| L2 | DevEx | `eslint.config.js:7` | Lints generated `.expo/types` (the one baseline warning). | Add `.expo/*` to `ignores`. |
| L3 | Accessibility | `src/components/ui/AppText.tsx` | No font-scale policy; untested at 200% system font. | Test at max scale; cap `maxFontSizeMultiplier` only on fixed-height chrome (tab bar, pills) that breaks. |
| L4 | Security | network layer | No certificate pinning. Reasonable for MASVS L1; L2 (KYC documents, private chat) suggests it. Pinning adds rotation and outage risk. | Product decision. If yes: public-key pinning with a backup pin and a remote kill-switch. |
| L5 | Platform | `app.config.ts:64` | iOS `supportsTablet: false`; Android is unrestricted and portrait-locked, so tablets get a stretched phone layout. | Product decision; no change without one. |
| L6 | Security | none | No root/jailbreak signal. Low value against a determined attacker; server-side controls matter more. | Skip unless policy requires it. |

## Checked and holding up (keep as is)

- Access token in memory only; refresh token in SecureStore with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; device id in SecureStore.
- MMKV AES-256 with a Keychain/Keystore key; Android `allowBackup: false`; persisted-query allowlist excludes KYC, sessions and billing; sign-out wipes member data.
- One refresh mutex for parallel 401s, early refresh, non-refreshable auth codes, idempotency keys reused on retry, request timeout.
- Deep links: `truecasting://` ids must be UUIDs; app-link host checked; handle regex in `+native-intent`.
- `usePreventScreenCapture` on KYC, business proof and 2FA secrets.
- Release bundles strip `console.log`; R8 and resource shrink; production build refuses a non-https API.
- Realtime: background grace disconnect, resync on reconnect, debounced invalidation, full teardown on sign-out (apart from L1).
- TanStack Query follows NetInfo; offline banner; retry only on transient codes; mutation toasts are centralised.
- TypeScript strict plus `noUncheckedIndexedAccess`, zero `any`.
- 141 `accessibilityLabel`/`Role` uses; `IconButton` requires a label and has `hitSlop`; all RN `Animated` usage is on the native driver.

## Not covered by this audit

- `src/e2ee/` crypto internals (behind a flag that is off; needs a dedicated crypto review).
- Per-screen screen-reader pass and touch-target measurement on device.
- Native iOS build (Windows host): iOS is verified via `expo export` and prebuild output only.
