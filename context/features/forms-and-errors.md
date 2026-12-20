---
last_updated: 2026-12-20
status: stable
---

# Forms, validation and error messages

## Purpose

Every form on web (marketing, talent, company, admin) and mobile checks fields as the user works, marks required fields with one red asterisk, and every failure — field or request — reads as plain language that says what went wrong and what to do next. Technical detail stays in logs.

## User Flow

1. A field shows its error when the user leaves it (blur), or on submit for every field; after that it re-checks on each keystroke and clears the moment the value is valid. Pickers (selects, dates, multi-selects) check on change.
2. Required fields show a red `*` next to the label. The asterisk comes from the same `required` flag the validator uses, so they cannot disagree.
3. On submit the API re-validates. A `VALIDATION_ERROR` puts its per-field messages inline on the matching fields (`body.email` or `email` matches `email`); they stay until that field changes. Anything else shows one message from the central error map.

## Building blocks

| Piece | Where | Notes |
| --- | --- | --- |
| Rules and form hook factory | `packages/validation/src/index.ts` (`@truecasting/validation`) | Import-free on purpose: web and mobile each resolve their own `node_modules`. Rules: `email`, `indianMobile`, `password` (same policy as `nestjs-backend/src/config/password.config.ts`), `passwordChecks`, `matches`, `personName`, `length`, `url`, `number`, `date`, `pattern`; any `(value) => string \| undefined` is a rule. |
| Web hook | `src/lib/validation/use-field-errors.ts` | `useFieldErrors(spec, values)` → `errors`, `required(k)`, `touch(k)`, `field(k)` (`{ error, onBlur }`), `validate()`, `setServerErrors(apiError.fieldErrors)`, `reset()`. |
| Mobile hook | `my-expo-app/src/lib/useFieldErrors.ts` | Same API. |
| Web label | `src/components/ui/label.tsx` (`Label required`, `RequiredMark`) | Used by `Field` (`src/components/common/page-parts.tsx`), `FloatingLabelInput`, `PasswordInput`, `ConfirmDialog` reasons. A legacy trailing `*` in label text renders as the same mark. |
| Mobile label | `my-expo-app/src/components/ui/TextField.tsx` (`FieldLabel required`, `FieldError`) | `TextField`, `SelectField`, `DateField` take `required` and `error` (a string shows the message under the field; `true` only colours the border). |
| Web error map | `src/lib/api/errors.ts` (`errorMessage`, `codeForStatus`) | Status → code for bodies without one (400/401/403/404/408/409/413/422/429/502–504/5xx). Runtime errors (`TypeError` etc.) never reach the UI: they are logged and the fallback is shown. `src/lib/api-error.ts` (toast extractor) delegates to it. Error toasts hide the stack-trace panel in production. |
| Mobile error map | `my-expo-app/src/api/errors.ts` | Server messages are localised (te/hi), so generic status copy (`STATUS_MESSAGES`) is used only when the response had no message. |
| API messages | `nestjs-backend/src/core/errors/zod-messages.ts` | Global Zod error map installed in `createHttpApp`: "Display name must be at least 3 characters." instead of Zod defaults. Messages a schema sets itself still win. |
| API envelope | `nestjs-backend/src/common/filters/all-exceptions.filter.ts` | Nest/Fastify built-in text ("Cannot GET /x", body-parser errors) is logged, never returned: `statusFallback` gives catalogue copy. Guard-thrown envelopes now get `requestId`/`timestamp` like every other error. In production every 5xx whose code is not in the catalogue returns the generic message. |

## API Endpoints Touched

None added. Every endpoint's error body is affected (see `docs/ERRORS.md`).

## DB Models/Tables Touched

None.

## Plan/Tier Gating Logic

None.

## Related File Paths

- `packages/validation/src/index.ts`, `packages/validation/src/index.test.ts`
- `src/lib/validation/use-field-errors.ts` (+ test), `src/lib/api/errors.ts` (+ test), `src/lib/api-error.ts`, `src/components/common/toast/toast-content.tsx`
- `src/components/ui/label.tsx`, `src/components/ui/input.tsx`, `src/app/(app)/auth/forgot-password/components/floating-input.tsx`, `src/components/common/page-parts.tsx`
- `my-expo-app/src/lib/useFieldErrors.ts`, `my-expo-app/src/components/ui/TextField.tsx`, `my-expo-app/src/api/errors.ts`
- Wiring: root `tsconfig.json` and `jest.config.js`; `my-expo-app/tsconfig.json` (path + include), `my-expo-app/metro.config.js` (`watchFolders`, `nodeModulesPaths`), `my-expo-app/package.json` jest (`moduleNameMapper`, `moduleDirectories`)
- `nestjs-backend/src/core/errors/zod-messages.ts` (+ test), `nestjs-backend/src/bootstrap/http-app.ts`, `nestjs-backend/src/common/filters/all-exceptions.filter.ts`, `nestjs-backend/src/core/errors/codes.ts`

## Known Issues / Edge Cases

- Zod failures and invalid pagination cursors use `DomainError("VALIDATION_ERROR", fields)` to preserve field details in the HTTP envelope.

- `errorMessage()` shows "Something went wrong on this page. Reload it and try again." for front-end runtime errors (TypeError etc.) instead of the "check your connection" default; an explicit caller fallback still wins (QA B_035).

- Validator messages are English. Mobile passes them through `t()`, so they translate once te/hi keys exist; today Telugu and Hindi users see English for client-side field errors (server messages are still localised).
- Forms already on react-hook-form keep their zod schemas (web `mode: "onChange"`, mobile now `mode: "onTouched"`); `buildPasswordSchema` delegates to the shared `password()` rule.
- Pure search/filter boxes, chat composers and OTP digit boxes are deliberately not validated.
- The listing editor autosaves drafts: its live title/description checks only guide; submit-time problems still come from the API preview.
- Admin pricing pack/plan editors keep their existing inline code check and clamped numeric inputs.
