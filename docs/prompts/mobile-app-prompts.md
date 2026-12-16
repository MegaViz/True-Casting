# Mobile App Prompts (React Native / Expo)

Copy-paste prompts for React Native apps, both Expo (managed or prebuild) and bare React Native.

- **Part A, one prompt:** audits, plans, implements and verifies in a single run.
- **Part B, two prompts:** large work only. Prompt 1 writes an implementation plan to a file; you review it; prompt 2 implements it.

Replace every `{{placeholder}}`. Use the same plan file path in both prompts of a pair. `{{setup}}` means: **Expo SDK or RN version, managed or bare, navigation library, state library, and whether you use EAS.** For general work (features, bugs, code review, tests), see [common-prompts.md](./common-prompts.md).

---

# Part A: One prompt

## 1. Reduce app size (Android, iOS, JavaScript)

```text
Reduce the app size of this React Native app on {{Android / iOS / both}}. Setup: {{setup}}. Current size: {{size}}. Do not change features.

Measure first, rank the savings, implement the safe ones, and measure again.

Measure:
- Android: per-device download size (Play Console, or bundletool for the AAB) and contents (APK Analyzer).
- iOS: App Store Connect / App Thinning size report.
- JavaScript: Expo Atlas, react-native-bundle-visualizer or source-map-explorer on the release bundle. List the 20 largest modules and whether each is needed at startup.

JavaScript:
- Whole-library imports (import _ from 'lodash'), full icon packs, big JSON files, duplicate package versions, polyfills Hermes does not need, dev-only code in release.
- Lighter replacements, preferring built-ins and installed packages; lazy-load screens and features not used at startup.

Android:
- Ship an AAB; enable ABI splits if APKs are needed. Remove ABIs only if no supported device needs them.
- R8 minify and resource shrinking for release, with keep rules for the libraries used. Hermes enabled.

iOS:
- Hermes, dead-code stripping and Release build settings.
- Asset catalogs so App Thinning works; heavy unused pods; large unused localizations from native dependencies.

Shared:
- Compress images (WebP); remove unused images, fonts and sounds; serve large media and ML models from a CDN or on demand.
- Unused or replaceable native modules and SDKs.
- For Expo prebuild, use app config plugins and expo-build-properties; do not edit generated native folders.

Report each change with its saving (measured or estimated) and risk. A release build must be tested after enabling R8; if you cannot build one, say so and give me the steps.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 2. Speed up app startup

```text
Make this app start faster. Setup: {{setup}}. Current cold start: {{time, device}}.

1. Measure cold start on a release build on a low-end Android device (not a dev build or emulator). If you cannot, give me the exact steps and trace the startup path in code.
2. Find what runs before the first screen: top-level imports with side effects, synchronous storage reads, large JSON parsing, SDK initialization (analytics, crash reporting, payments), font loading, and network calls blocking the splash screen.
3. Defer what the first screen does not need until after first render. Crash reporting must still start early enough to catch startup crashes.
4. Lazy-load screens and heavy modules; confirm Hermes and inline requires / lazy imports.
5. Hide the splash screen only when the first real screen is ready, with no blank flash or wrong auth screen. A failed startup request must not leave it stuck.

Report before/after numbers, or the steps to measure them.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 3. Make screens smooth (lists, re-renders, animations, images)

```text
Find and fix what makes {{screen / app}} slow or janky. Setup: {{setup}}. Profile with React DevTools and the Perf Monitor, and fix only what you can show is slow.

Lists:
- FlashList or LegendList for long or complex lists if installed; otherwise tune FlatList: stable keys, getItemLayout for fixed heights, sensible initialNumToRender / windowSize / maxToRenderPerBatch.
- Memoized rows with stable props; no formatting, filtering or sorting in renderItem.
- Pagination with a loading footer; no re-fetch on every focus; no vertical FlatList inside a ScrollView.

JS thread and re-renders:
- Context or store updates re-rendering whole screens; components subscribing to too much state.
- Expensive work in render or in effects on every render; style objects created each render.
- Timers, listeners or subscriptions not cleaned up; console.log in release builds.
- Heavy synchronous work (JSON, crypto, images) to defer or move native.
- Background screens that keep re-rendering.

Animations and gestures (60fps, 120 on ProMotion):
- Run on the UI thread: reanimated worklets, or Animated with useNativeDriver.
- gesture-handler instead of PanResponder.
- Animate transform and opacity; no setState per frame; no layout thrash during transitions.
- Respect "reduce motion".

Images:
- A cached image component (expo-image or similar) with memory and disk cache.
- Correctly sized images from the server/CDN; thumbnails in lists.
- Placeholders/blurhash; prefetch for the next screen where it helps.
- Compress and resize before upload; strip EXIF location unless needed.
- Memory use on long image lists.

Report before/after frame drops or render counts, or how to measure them on a low-end Android release build.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 4. Memory, crashes, battery and network use

```text
Find and fix memory leaks, crash risks and wasted battery or network in {{app / module}}. Setup: {{setup}}.

Memory and crashes:
- Listeners, subscriptions, timers, sockets and event emitters not removed on unmount.
- Async calls that continue after unmount (cancel with AbortController).
- Large data kept in global state or caches forever; heavy images or video kept on hidden screens.
- Unhandled promise rejections; missing error boundaries.
- JS and native module version mismatches.

Battery and network:
- Polling that should be push or websocket; polling or sockets running in the background.
- Location accuracy or frequency higher than needed; background location without a real need.
- Background tasks that ignore OS limits.
- Repeated downloads that should be cached; requests not batched.
- Wake locks, timers and animations on hidden screens (use AppState and navigation focus).

Report each issue with file:line, impact, fix and status, and how to check it with Android Studio Profiler / Xcode Instruments.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 5. Mobile security and permissions

For a full audit including the backend, use B3 in the common prompts.

```text
Audit the security and permissions of this React Native app against the OWASP Mobile Top 10 and MASVS, then fix the confirmed issues, critical first. Setup: {{setup}}. Keep features working. Review code and local config only.

Check and fix:
- Secrets in the JS bundle or native config. Anything in the app can be extracted: move them behind the backend. Report locations, never values, and tell me which to rotate.
- Tokens in expo-secure-store / Keychain / Keystore, not AsyncStorage or unencrypted MMKV. Migrate tokens already on the device so users are not logged out. Logout clears all user data.
- Sensitive data in logs, crash reports, analytics, screenshots or the app switcher: strip release logs, scrub PII, FLAG_SECURE where needed.
- Network: HTTPS only, no cleartext traffic, no disabled certificate validation. Assess certificate pinning but do not add it without a pin rotation plan I approve.
- Deep links and intents: validated parameters; sensitive actions require auth.
- WebViews: allow-listed origins, no file access, minimal bridge.
- Biometric login tied to a Keychain/Keystore key; session expiry.
- Android: no needless exported components, release not debuggable, allowBackup false or sensitive files excluded, R8 enabled.
- Prices, roles, feature flags and purchases verified on the server, not trusted from the client.
- Dependency vulnerabilities.
- If the app handles money or sensitive data: assess root/jailbreak detection and attestation (Play Integrity / App Attest), knowing they can be bypassed. Recommend only.

Permissions (merged AndroidManifest, Expo config, Info.plist, library-added):
- For each: which code uses it, whether it is needed, and whether it is asked in context with an explanation, not at launch.
- Remove unused ones, including those added by libraries.
- Clear iOS usage strings; "denied" and "denied forever" lead to settings.
- They match the store privacy forms.

Report each finding: severity, file:line, exploit scenario, fix, status. List what needs a backend, config or new-build change.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 6. Push notifications

```text
Review push notifications in this app, then set up or fix them using {{expo-notifications / Firebase / OneSignal}}. Adding its SDK is approved. Setup: {{setup}}.

- Ask for permission at a meaningful moment, not at first launch.
- Register the device token with the backend, refresh it when it changes, remove it on logout.
- Handle foreground, background and app-killed states (cold start from a notification).
- Tapping navigates to the right screen, after auth is ready.
- Android channels with sensible importance; iOS badge handling.
- Backend: handle invalid tokens; no sensitive data in the notification body.

Do not send notifications to real users. Give me a test checklist for both platforms and the credentials I must configure.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 7. Navigation and deep links

```text
Review and fix navigation and deep linking in this app. Setup: {{setup}}. Domain: {{domain}}. Scheme: {{scheme}}.

Navigation:
- Clear stacks, tabs and modals; auth switches stacks without flashing the wrong screen.
- Android back button and gestures work as expected, including modals and nested navigators.
- Unfocused screens unmount or pause work.
- Typed params; pass IDs, not large objects.
- State restored after the app is killed in the background.

Deep links (custom scheme, Android App Links, iOS Universal Links):
- Linking config maps URLs to screens with typed params.
- assetlinks.json and apple-app-site-association with the correct fingerprints and team IDs. Use the real values from config or ask me; never make them up.
- Works when the app is closed, in the background or open; when logged out, save the link, log in, then continue.
- Validate all parameters; unknown links go to a safe fallback.

Keep existing links working. Give me adb and xcrun commands to test each link.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 8. Platform UI and accessibility

```text
Audit and fix platform UI and accessibility in {{screens / whole app}}. Setup: {{setup}}. Fix shared components first; do not redesign.

Platform UI:
- Nothing hidden under notches, home indicator, status bar or Android navigation bar (edge-to-edge).
- Inputs never hidden by the keyboard; tap outside dismisses; "next" moves on; submit key submits.
- Correct keyboardType, textContentType and autoComplete for email, phone, OTP and passwords.
- Large text, small screens (iPhone SE, small Androids) and tablets do not break layouts.
- Android back button, iOS swipe back.

Accessibility (VoiceOver / TalkBack):
- accessibilityRole on every touchable, accessibilityLabel when there is no visible text, accessibilityState where relevant.
- Icon-only buttons labeled; decorative images hidden.
- Touch targets at least 44x44pt (hitSlop where needed).
- Logical reading order; grouped elements read as one where it makes sense.
- Errors and status changes announced.
- Contrast, bold text and reduce-motion respected.

Report issues and fixes per screen, with a VoiceOver and TalkBack checklist. State which devices you tested, if any.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 9. Dark mode and theming

```text
Audit theming and add or fix dark mode across {{app / screens}}. Setup: {{setup}}. Light mode must look the same as before.

- One theme source (colors, spacing, typography) that follows the system setting, with an optional saved user override.
- No hard-coded colors in components. List them first, then migrate them all.
- Status bar, navigation bar, splash screen, keyboard and native components follow the theme, with no flash at startup.
- Variants for images and illustrations that do not work on dark backgrounds.
- Contrast checked in both themes.

Search again for hard-coded colors at the end and justify any left.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 10. EAS Build, environments and OTA updates

```text
Review EAS for this Expo app, then set it up or fix it. Setup: {{setup}}.

- eas.json profiles: development, preview and production, with separate bundle IDs/app names for non-production if useful. Never change the production bundle ID.
- Environment variables per profile; secrets in EAS, not the repo. Only public values in EXPO_PUBLIC_*.
- Automatic version code / build number increments.
- EAS Update channels mapped to profiles; a runtimeVersion policy that keeps OTA updates off incompatible binaries.
- A rollback plan for a bad OTA update.
- A CI workflow to build on tag and submit to the stores.

Change configuration only: do not start cloud builds, publish updates or submit to stores. Explain what can and cannot ship by OTA, and list the commands and secrets I need.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 11. Crash reporting and analytics

```text
Review crash reporting and analytics, then set up or fix them using {{Sentry / Firebase Crashlytics / other}}. Adding its SDK is approved. Setup: {{setup}}.

- JS errors and native crashes captured, with source maps / dSYMs uploaded per release.
- Release and environment tags; user ID attached (no email or other PII unless needed and disclosed).
- An error boundary with a friendly fallback and "try again".
- Breadcrumbs for navigation and network, with sensitive data scrubbed.
- A small set of consistently named events (signup, key actions, purchase, errors).
- The user's tracking consent respected (and ATT on iOS if tracking is used).

Give me the steps to trigger a test crash and confirm a readable stack trace. List the keys and store privacy form changes I need.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 12. Testing (unit, component, E2E)

```text
Review test coverage in this React Native app, then set up or extend a practical test suite. Setup: {{setup}}.

- Jest + React Native Testing Library, querying by role/text like a user would. Adding these and {{Maestro / Detox}} as dev dependencies is approved if missing.
- Mock only native modules and the network.
- E2E tests for the 3-5 most important flows: {{e.g. login, signup, main action, purchase}}, against a test backend.
- testID only where text/role queries are not possible.
- CI runs unit tests on every PR, and E2E on a schedule or before release.

Write the tests for all listed flows, most critical first. Run what can run here and say what needs a device. If a test finds a bug, report it; do not bend the test.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 13. Store release readiness check and fix

```text
Check whether this app is ready for {{App Store / Google Play / both}}, then fix the failures that are safe to fix in code or config. Setup: {{setup}}. Check current store rules in the official docs. Give pass / fail / unknown with evidence:

- Icons (all sizes, Android adaptive), splash screen, app name, bundle ID / package name, version and build numbers.
- Signing correct (keystore backed up; Play App Signing).
- Release build: no dev menus, debug logs, test accounts, staging URLs or placeholder content.
- Target SDK meets the Google Play requirement; iOS uses the required Xcode/SDK.
- Privacy policy URL; App Store privacy labels and Play Data Safety match what the app and its SDKs collect; ATT prompt if tracking.
- Account deletion inside the app if users can sign up.
- Sign in with Apple, or an equivalent the guidelines accept, if other third-party logins are offered on iOS.
- Store billing for in-app purchases where required; restore purchases works.
- Permissions all needed, with clear usage strings.
- Works offline or fails gracefully; no crash on first launch with no network.
- Store listing: screenshots, description, keywords, support URL, content rating.
- Demo account and reviewer notes if login is required.

Fix rejection blockers first. Do not build in the cloud, sign or submit. End with the updated checklist and the blockers that still need me, with exact steps.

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

## B1. Code quality refactor

### B1, prompt 1: Audit and plan

```text
Audit this React Native codebase ({{setup}}) for quality and write a refactoring plan.

- Folder structure: features, shared components, hooks, services, navigation; is it consistent?
- Platform-specific code: Platform.select / .ios.tsx / .android.tsx instead of scattered if-checks.
- Styling used consistently; theme tokens instead of magic numbers.
- Business logic separated from UI; reusable hooks for shared logic.
- TypeScript: typed navigation params, API responses and props; no any.
- Lint rules for React Native and a pre-commit check.
- Screens over 300 lines that should be split.
- Dead code, duplicates, unused dependencies, and risky code with no tests.

Rank the findings by impact and split the cleanup into small PR-sized steps.

Write the plan to {{plan file, e.g. docs/plans/mobile-refactor.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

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
Implement the React Native refactoring plan in {{plan file, e.g. docs/plans/mobile-refactor.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Refactor rules:
- Behavior, UI, deep links, stored data keys and analytics event names stay the same unless the plan says otherwise.
- Write characterization tests before touching untested logic.
- Before deleting anything, search for imports, dynamic usage, native config and string references.
- Check that the app bundles for both platforms after each phase.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B2. API layer and offline support

### B2, prompt 1: Audit and plan

```text
Audit how {{app / feature}} talks to the backend and write a plan for a clean API layer that works on slow and flaky networks. Setup: {{setup}}.

API layer:
- One client: base URL from config, auth header, token refresh on 401 with a single refresh in flight, timeouts, consistent error mapping.
- Typed requests and responses (shared or generated from OpenAPI).
- No API calls in components without a data layer.
- Consistent pagination, cancellation and caching.
- Environment switching (dev/staging/prod) without code changes.

Offline:
- Connectivity detection with a clear banner; no raw network errors.
- Cached server data shown first (TanStack Query persistence or the existing layer).
- Queue for offline writes, with retries and conflict handling.
- Optimistic updates with rollback.
- Timeouts and backoff; requests cancelled when leaving a screen.
- Idempotency keys for retried writes. List the backend changes needed.
- Which data may be stored on the device, and clearing it on logout.

Explain the target structure and sync strategy, including which actions must never be queued (e.g. payments). Plan the migration screen by screen.

Write the plan to {{plan file, e.g. docs/plans/mobile-data-layer.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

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
Implement the API layer and offline plan in {{plan file, e.g. docs/plans/mobile-data-layer.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Data layer rules:
- Migrate screen by screen; the app must work after each one. Remove the old path only when nothing uses it.
- Never queue a write that is not safe to retry.
- Cached data and queued writes must never reach another user after logout or account switch.
- Test: offline start, network drop during a write, duplicate delivery, conflict, token expiry with parallel requests, and logout with queued writes.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B3. Upgrade Expo SDK / React Native

### B3, prompt 1: Audit and plan

```text
Plan the upgrade of this app from {{current Expo SDK / RN version}} to {{target}}. Setup: {{setup}}.

1. Read the official upgrade guide and changelog for each version in between (Expo release notes / React Native Upgrade Helper). If you cannot access one, say so; do not rely on memory.
2. List the breaking changes that affect this app, with file paths.
3. List every dependency that needs a compatible version, and any that has none.
4. Check libraries for New Architecture support if the upgrade enables it.
5. Note changes to minimum OS versions, Xcode, Gradle and Node.
6. Run the type check, linter and tests now, and record the baseline.

Write the plan to {{plan file, e.g. docs/plans/mobile-upgrade.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B3, prompt 2: Implement the plan

```text
Carry out the upgrade plan in {{plan file, e.g. docs/plans/mobile-upgrade.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Upgrade rules:
- For Expo, use `npx expo install --fix` and `npx expo-doctor`. The dependency changes listed in the plan are approved.
- Do not mix in unrelated changes or force peer dependencies.
- Change runtimeVersion as the project's policy requires, so OTA updates never reach an incompatible binary.
- Run the type check, tests and local builds for both platforms, compared with the baseline. Name any platform you could not build.
- Give me a manual test checklist for navigation, notifications, camera, payments and deep links.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```
