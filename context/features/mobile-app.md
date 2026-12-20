---
last_updated: 2026-12-20
status: stable
---
## Purpose
One Expo (React Native) app for both talent and companies. The role chosen at sign-up decides the whole inner app. It uses the same NestJS API and Socket.io namespace as the web.

## User Flow
- **Boot:** `src/app/_layout.tsx` loads fonts/i18n, restores the session (`bootstrapSession`, tokens in `expo-secure-store`), starts realtime, listens for notification taps and deep links, then `src/navigation/guard.ts` (pure, unit tested) routes by session, `/me` (account type, onboarding step, deletion state) and app config: `(public)` (welcome, role, sign-in, sign-up, verify, two-factor, email-sign-in, forgot-password), `(system)` (maintenance, force-update, unsupported, deletion-scheduled), `onboarding/{talent,company}`, or the main area.
- **Talent:** tabs `(talent)/{home,applications,chats,profile}`; feed filters, listing detail `listing/[id]`, apply `apply/[listingId]` (disclosures, quote/pitch, audition upload), `application/[id]` timeline + negotiation, chat `chat/[threadId]`, settings (language, notifications, privacy, blocked, delete, profiles).
- **Company:** `company/(tabs)/{dashboard,listings,talent,chats,profile}`, listing create/edit/applicants (`company/listing/…`), applicant review `company/application/[id]`, talent profiles and shortlists, wallet (`company/wallet`), unlock-chat sheet.
- **Onboarding talent:** basic (with State → City/District cascading picker, priority-ordered languages, handle editor, minor/guardian details) → roles → open-to (interests) → creator (social accounts, single primary niche matching web, 2 sample reels) → casting (appearance, 3 casting photos, showreel, scene comfort) → rates (rate card + day rate) → KYC; **company:** profile (representative, work email, category, logo upload, company name, handle, State → City/District, website/social handle, about) → work (hiring types) → preferences (hiring cities, budget, languages, verified-first) → business verification (see [accounts-and-onboarding](accounts-and-onboarding.md)). Both onboarding flows also provide a Sign out action and honor `featureFlags.phoneLogin` on sign-in/sign-up.
- **Share links:** `l/[slug]` opens a public listing from `https://<domain>/l/<slug>` app links; a pending link survives sign-in (`src/features/listings/utils/pendingLink.ts`).
- Offline: TanStack Query persisted to storage, mutations pause when offline (`onlineManager` + NetInfo), `OfflineBanner`.

## API Endpoints Touched
The full `/api/v1` surface used by talent and company (see [api-routes.md](../api-routes.md)); uses `X-Client: mobile`, refresh token in the request/response body, and the `/chat` Socket.io namespace. Never calls `/admin/*`.

## DB Models/Tables Touched
None directly. Server records used: `Device` (push token via `PUT /me/devices/:deviceId`), `RefreshToken` (client kind MOBILE, 60-day TTL).

## Plan/Tier Gating Logic (if applicable)
Same as the API: talent free; company credits/verification gates surfaced via error codes (`KYC_NOT_APPROVED`, `COMPANY_NOT_VERIFIED`, `INSUFFICIENT_CREDITS`, mapped to copy in `src/api/errors.ts`). Credit and plan purchases open web checkout from the wallet. Push is gated by `EXPO_PUBLIC_PUSH_ENABLED`.

## Related File Paths
- `my-expo-app/src/app/**` (expo-router thin route wrappers), `src/features/<name>/{screens,components,hooks,services,utils,index.ts}` (12 domains: `auth`, `system`, `listings`, `applications`, `chat`, `talent-profile`, `onboarding`, `settings`, `support`, `notifications`, `profiles`, `company`), `src/components/{ui,layout,common,icons.ts}` (including `ui/Motion.tsx` Reanimated primitives and `common/SignOutSheet.tsx` over `BottomSheet`), `src/api/` (client, hooks, keys, queryClient, errors, types, whatsappConsent), `src/auth/` (`session.ts`, `tokens.ts`, `secure.ts`, `device.ts`, `google.ts`), `src/i18n/{index,te.json,hi.json}`, `src/realtime/socket.ts`, `src/upload/`, `src/e2ee/`, `src/hooks/` (`useDebounced`, `useFieldErrors`), `src/store/` (`toast.ts`), `src/assets/` (`index.ts`, `images/`), `src/theme/` (`colors.ts`, `motion.ts`, `typography.ts`, `index.ts`), `src/config/env.ts`, `src/lib/` (`deepLinks`, `push`, `phone`, `storage`, `listingPresent`, `listingShare`, `profileShare`, `handleLink`, `attachments`, `talentSteps`).
- Config: `app.config.ts` (per-profile API URL and app id: dev `in.truecasting.app.dev`, preview `…app.staging`, production `in.truecasting.app`), `eas.json`, `metro.config.js`, `babel.config.js`.
- Tests: `src/**/__tests__/`, `jest.setup.ts`; Maestro flows `e2e/company-post-and-review.yaml`, `e2e/talent-signup-onboarding.yaml`.
- Docs: `my-expo-app/README.md`, `docs/plans/PHASE_3_MOBILE.md`.

## Known Issues / Edge Cases
- Match `figma-designs/` exactly: no extra screens, option lists or flows (the language chooser, consent screen and work-email code step were removed for this reason). Use "True Casting", not the Figma's stray "HypeKyte".
- **UI & Motion (2026-12-05):** Reanimated 4 UI-thread motion system (`src/theme/motion.ts`, `src/components/ui/Motion.tsx`) preserving Spotlight colors (`#D7263D`, `#F2A93B`, `#FBF8F4`, `#16121C`) and Bricolage Grotesque / Plus Jakarta Sans fonts while honoring `useReducedMotion()`; flat hairline elevation across cards, inputs, and `TabBar` (no drop shadows on cards/inputs) and redesigned `settings/index.tsx` + `TalentProfileView.tsx` (smooth multi-stop `LinearGradient` hero scrim replacing the sharp SVG polygon):
  - Core primitives: `ScalePressable`, `FadeInView`, `AnimatedProgressBar`, `PulseDot`, `TypingDots`; gradient `Button` with press spring and arrow micro-nudge; sliding-pill `Segmented`, Reanimated `Toggle`/`Checkbox`/`Radio`/`SelectChip`; focus-highlighted `TextField` with built-in password visibility toggle; `BottomSheet` with Reanimated backdrop fade, spring slide, and `Gesture.Pan()` drag-to-dismiss handle; `Skeleton` horizontal shimmer sweep.
  - Brand, navigation & screens: `TabBar` morphing pill (`LinearTransition`), `WaveHeader` velvet-crimson gradient with Spotlight ring, choreographed `welcome.tsx` collage fan-in, `OtpBoxes` blinking caret + digit pop + error shake, `ApprovalCard` / `ListingCard` / `LiveCampaign` / `TalentProfileView` / `Wallet` / `ChatList` / `chat/[threadId]` typing & send transitions, and animated `StepTracker` / `Timeline` / onboarding progress bars.
- **Performance (2026-12-05):** `app.config.ts` enables `experiments.reactCompiler: true` and embeds the 9 font faces (including `PlusJakartaSans_400Regular_Italic`) via the `expo-font` config plugin while `src/app/_layout.tsx` calls `useFonts(fontAssets)` across all platforms (synchronous no-op when natively embedded, runtime fallback on un-prebuilt dev clients/Expo Go); `metro.config.js` enables `inlineRequires: true`; `src/features/company/screens/TalentSearchScreen.tsx` renders a 2-column `FlashList`; `src/realtime/socket.ts`, `src/features/chat/hooks/useDecrypted.ts`, `src/features/chat/screens/ChatThreadScreen.tsx`, and `src/features/settings/screens/ChatBackupScreen.tsx` lazy-load `@/e2ee/mobile`; shortlist, mark notifications read, and chat mark-read mutations apply optimistic updates with rollback.
- Requires a native development build (MMKV, push, E2EE, Google Sign-In); Expo Go falls back silently to in-memory storage without loading `expo-notifications`. Local API: set `EXPO_PUBLIC_API_URL` in `my-expo-app/.env.local` to the machine's current LAN IP and restart Metro with `-c`.
- Root layout (`src/app/_layout.tsx`) switches `StatusBar` between `light` (on dark `WaveHeader` auth routes) and `dark` (on light screens) and only dehydrates `success` queries into persistent storage. `Footer` enforces `gap` and `insets.bottom` clearance, and tabbed screens use `useTabBarPadding` to clear the floating `TabBar`.
- Uses ESLint + Prettier (not Biome); run `npm run lint` in this folder.
- Push needs Firebase on Android or APNs on iOS and a configured backend provider.
- Tokens only in `expo-secure-store`; never AsyncStorage.

## Figma gap implementation

Native Google sign-in, OAuth social connections, company team settings, wallet entitlements, and role-aware support use the same API as web. The Android build uses its own Google project configuration when enabled. iOS needs an OAuth client and URL scheme for its bundle ID. The app opens the web checkout for billing.

## Two-factor and security (auth-security plan)
Phone, Google and email sign-in end in `finishFirstFactor`: a session is stored, a 2FA challenge goes to `/two-factor` and stays in the in-memory `useAuthFlow` store (never a query, never disk). `/email-sign-in` and `/forgot-password` exist because accounts created on the web have a password; the reset finishes on the web page opened from the email (no token in an app link). `src/features/settings/screens/SecurityScreen.tsx` manages the method (authenticator with QR drawn by `react-native-svg` from `qrcode` 1.5.4, "Open authenticator app" via `otpauth://`, or email code), recovery codes (Copy/Share, screenshots blocked) and the account email, all through `useReauth` (a bottom sheet that retries once). `NON_REFRESHABLE` in `src/api/client.ts` includes `MFA_CODE_INVALID`, `MFA_TOKEN_INVALID` and `INVALID_CREDENTIALS`, so a wrong code is never submitted twice. App 1.1.0 is the minimum version before the `memberMfa` flag is switched on. Maestro: `e2e/sign-in-two-factor.yaml`.

## Public handles

Public profile URLs (`/@handle`, `/c/handle`), the handle editor and old-handle redirects are described in [public profiles](public-profiles.md).

## Mobile hardening

- `src/api/schemas.ts` validates session and MFA responses, `/me`, and `/public/app-config` before state or cache updates. Extra fields pass through. `CONTRACT_MISMATCH` is a mobile client error and shows generic localized copy.
- The root Expo Router boundary hides the splash screen on a route crash and renders the existing error state with **Try again**. Member-supplied web links allow HTTP and HTTPS. Expo Router checks the route helpers against generated `Href` types.
- Chat, applications and the wallet ledger use virtualized cursor lists. Shortlist index and detail virtualize the collections returned by NestJS. Realtime teardown cancels pending typing, invalidation and receipt work and ignores results from a closed connection.
- Listing revisions use per-step components and a React Hook Form draft with Zod validation. Leaving a dirty step asks for confirmation. Chat send and retry share the same client message ID through the pending queue, and company talent discovery splits cards and filters into `src/features/company/components/talent-search/`.
- Android 15 chat and support composers (`src/features/chat/screens/ChatThreadScreen.tsx`, `src/features/support/screens/SupportThreadScreen.tsx`) use `KeyboardAvoidingView` `behavior="height"` on Android (`keyboardVerticalOffset` disabled on Android chat) so the edge-to-edge keyboard does not obscure inputs. Fixed-height tab, badge, and filter chrome (`TabBar`, `ChatList`, `TalentHomeScreen`) caps `maxFontSizeMultiplier` and wraps section headers cleanly at 200% system font scale.
- Release builds use store updates. Android uses its current application ID for the store link. iOS uses `EXPO_PUBLIC_IOS_APP_STORE_ID` when configured and otherwise opens the web download page. The iOS config declares privacy reasons for UserDefaults, timestamps, boot time and disk space.
- See [Mobile development standards](../../my-expo-app/MOBILE_STANDARDS.md) and the [hardening audit status](../../docs/MOBILE_AUDIT.md#implementation-status).
