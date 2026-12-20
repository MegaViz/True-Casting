# Mobile development standards

## Routes and data

- Keep Expo Router files in `src/app/` as thin wrappers; screens live in `src/features/<domain>/screens/` (see the boundaries in `README.md`). Return typed `Href` values from navigation helpers. `npx expo customize tsconfig.json` generates route declarations before typechecking a fresh checkout.
- Use `src/api/<domain>.ts` and TanStack Query for reads and mutations. Validate session, `/me`, and app configuration responses at the API boundary. Accept extra fields so additive server releases remain compatible.
- Show API errors by code. The route error boundary displays generic copy and gives users a retry. Crash telemetry is disabled by product decision.
- Use react-hook-form and Zod for forms. Save with the server version where the API supports optimistic concurrency. Confirm before discarding dirty listing steps.

## Storage and links

- Keep access tokens in memory and refresh tokens in SecureStore. Persist only the allowlisted query data in encrypted MMKV. Clear member-scoped state and realtime work on sign-out.
- Open member-supplied links through `src/lib/links.ts`, which permits HTTP and HTTPS. Keep store and authenticator links in their dedicated, trusted flows. Keep incoming links typed and validate route parameters before navigating.

## Lists and accessibility

- Use `FlashList` for growing collections. Put static content in `ListHeaderComponent`, keep stable row IDs, and use `onEndReached` with the cursor hook for paginated APIs. Keep refresh, error, and empty states available.
- Use translations and accessibility labels for controls. Check main screens at 200% Android font size. Apply a `maxFontSizeMultiplier` only to fixed-height chrome that visibly clips. Check chat and support composers with the software keyboard open on Android 15.

## Checks and release

- On Node 24, run `npm ci`, `npx expo customize tsconfig.json`, `npm run check`, `npx expo export --platform android --platform ios`, and `npx expo-doctor`. `npm run check` enforces the current coverage floors for API, auth, navigation and shared utilities.
- Use Jest for parsers, session and realtime logic, and React Native Testing Library for screen and control behaviour. A preview build on the dedicated Android emulator can run the manual Maestro workflow against seeded QA fixtures. [Maestro setup](e2e/README.md)
- Change native settings in `app.config.ts`. Run `npx expo prebuild --clean --no-install` in a disposable checkout and inspect the generated iOS privacy manifest after changing native dependencies or declarations. Verify the native preview build on each platform before sending a store release.
- Ship fixes through Google Play and the App Store. Configure `EXPO_PUBLIC_IOS_APP_STORE_ID` only for a build with a published iOS listing. The force-update screen uses the website download page when that listing or a store handler is unavailable.
