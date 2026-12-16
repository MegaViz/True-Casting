# 📮 Postman

| File | What it is |
| --- | --- |
| `True-Casting.postman_collection.json` | Every API endpoint (v2.1), one folder per module |
| `True-Casting.postman_environment.json` | `base_url`, tokens, test credentials and path ids |
| `openapi.json` | The OpenAPI document the collection is built from |
| `generate-collection.mjs` | Rebuilds the two Postman files |

## Use

1. Import both Postman files and select **True Casting – Local**.
2. Set `password` (and `admin_email`) for a staff or company account, or use `member_phone` + `otp_code` for phone sign-in (local OTP codes print in the API logs; staging uses `OTP_TEST_CODE`).
3. Run **Auth › Sign in** or **Auth › Request OTP → Verify OTP**. The test scripts save `access_token`, `refresh_token` and `mfa_token`; every other request sends `Bearer {{access_token}}`.
4. Create requests (listing, shortlist, order…) save the new id into the matching `*_id` variable used by later requests.

Requests send `X-Client: mobile` from the collection pre-request script, so tokens come back in the body and no cookies are involved.

## Regenerate after API changes

```bash
cd nestjs-backend && npm run openapi:generate -- ../docs/postman/openapi.json && cd ..
node docs/postman/generate-collection.mjs
```

`openapi:generate` boots the app context, so it needs Redis reachable and a valid `.env` (no database queries are made).
