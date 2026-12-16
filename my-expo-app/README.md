# True Casting mobile app

One React Native (Expo) app for **Talent** (influencers, actors, crew) and **Companies**
(brands, agencies, producers). The role chosen at sign-up decides the whole inner app.
Plan: [`docs/plans/PHASE_3_MOBILE.md`](../docs/plans/PHASE_3_MOBILE.md). API contract:
[`docs/API.md`](../docs/API.md), realtime: [`docs/REALTIME.md`](../docs/REALTIME.md).

## Stack

Expo SDK 58 (development builds, New Architecture, Hermes) · Expo Router · TanStack Query
(persisted in MMKV) · Zustand · react-hook-form + zod · expo-secure-store · socket.io-client ·
i18next (en / te / hi) · FlashList · expo-image / expo-video / expo-image-picker · Jest + RNTL ·
Maestro.

## Run

```powershell
npm install
$env:EXPO_PUBLIC_API_URL = "http://192.168.1.20:5003"   # your machine's LAN IP running nestjs-backend
npx expo run:android                                      # development build (MMKV needs a native build)
```

| Profile (`eas.json`) | `APP_ENV`   | API                                              | App id                       |
| -------------------- | ----------- | ------------------------------------------------ | ---------------------------- |
| development          | development | `EXPO_PUBLIC_API_URL` or `http://localhost:5003` | `in.truecasting.app.dev`     |
| preview              | preview     | `https://api-staging.truecasting.in`             | `in.truecasting.app.staging` |
| production           | production  | `https://api.truecasting.in`                     | `in.truecasting.app`         |

Optional: `EXPO_PUBLIC_PUSH_ENABLED=true` (only after FCM/APNs and the backend push adapter
exist), `EXPO_PUBLIC_APP_LINK_DOMAIN`, and `EXPO_PUBLIC_IOS_APP_STORE_ID` for a published iOS
listing. Environment and release conventions are in [Mobile development standards](MOBILE_STANDARDS.md).

## Checks

```powershell
npx expo customize tsconfig.json
npm run check
$env:CI = "1"; npx expo export --platform android --platform ios
npx expo-doctor
```

## Structure

```
app/                      Expo Router routes
  (public)/               welcome, language, role, sign-in, sign-up, verify, consent
  (system)/               force-update, maintenance, deletion-scheduled, unsupported
  onboarding/talent/      basic, roles, open-to, creator, casting, rates, kyc
  onboarding/company/     profile, work-email, verification
  (talent)/               tabs: home, applications, chats, profile
  company/(tabs)/         tabs: dashboard, listings, talent, chats, wallet
  company/…               listing editor, applicants, applicant, talent profile, shortlists
  listing/ apply/ application/ chat/ notifications settings/ l/[slug]
src/api/                  typed client (refresh mutex), errors, query keys, domain hooks
src/auth/                 session store, secure token storage, device id
src/realtime/             socket lifecycle and event → cache updates
src/upload/               pickers with permission flows, resumable multipart uploader
src/navigation/guard.ts   role, onboarding, app-config and deletion routing (unit tested)
src/features/             screens' building blocks per domain
src/components/ui/        design-system primitives (from the Figma implementation)
src/i18n/                 en source strings; te.json / hi.json filled by translators
e2e/                      Maestro flows
```

## Rules

- Tokens: access token in memory, refresh token in the Keychain/Keystore only.
- Screens never call `fetch`; every read goes through TanStack Query, every error is handled by
  `error.code`.
- Purchases are web-only on mobile (plan §5.10); push, SMS autofill and social OAuth are built
  behind flags and switched off.
- UI strings are English source keys wrapped in `t()`; add translations to `te.json` / `hi.json`.
