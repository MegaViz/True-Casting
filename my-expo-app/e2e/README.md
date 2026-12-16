# End-to-end flows (Maestro)

Flows run against a **preview (staging) build** and the backend's OTP test numbers.

```powershell
maestro test -e PHONE=9000000001 -e OTP=123456 e2e/talent-signup-onboarding.yaml
maestro test -e PHONE=9000000002 -e OTP=123456 -e WORK_EMAIL=qa@brand.test -e EMAIL_CODE=000000 e2e/company-post-and-review.yaml
maestro test -e PHONE=9000000003 -e OTP=123456 -e CODE=000000 e2e/sign-in-two-factor.yaml   # member with 2FA already on
```

Covered: talent sign-up → basic details → roles → interests; company sign-up → profile →
work email → skip verification → post a brand collab. Apply-with-audition, unlock + chat and
account deletion need a seeded live listing and two devices; they are run manually from the
plan's device checklist until a seeded staging fixture exists.

## Android 15 hardening smoke

The `ci-mobile-maestro` workflow runs on demand on a dedicated Linux runner labelled `mobile-maestro`.
Have one booted API 35 emulator that supports the preview APK's ABI, with the APK installed,
the software keyboard enabled, and Maestro and `adb` on the runner's `PATH`. Use the
`mobile-preview` GitHub environment and a seeded English-language talent account with onboarding
complete and first-factor OTP sign-in.
The API must allow a test OTP for this account. Use the following environment secrets and variables.

| Name | Kind | Value |
| --- | --- | --- |
| `MAESTRO_PHONE` | Secret | Test account's 10-digit phone number |
| `MAESTRO_OTP` | Secret | Test OTP configured on the seeded API |
| `MAESTRO_CHAT_THREAD_ID` | Variable | Open chat where the account can send messages |
| `MAESTRO_CHAT_ROW_ID` | Variable | ID of a visible seeded chat. Use a row on page two for the pagination smoke. |
| `MAESTRO_SUPPORT_THREAD_ID` | Variable | Readable support thread for the same account |

The first flow signs in, scrolls to the seeded chat row, and types into chat and support with the
keyboard open. The second restarts the signed-in app at 200% font size and checks navigation to
Applications, Chats, and Profile. Inspect fixed-height elements visually for clipped labels.
