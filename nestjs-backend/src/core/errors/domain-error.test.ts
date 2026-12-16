import { DomainError } from "./domain-error";

test.each([
  ["ERROR", 400],
  ["INVALID_TOKEN", 400],
  ["INVALID_CURRENT_PASSWORD", 400],
  ["INVALID_CREDENTIALS", 401],
  ["REFRESH_MISSING", 401],
  ["REFRESH_INVALID", 401],
  ["REFRESH_EXPIRED", 401],
  ["REFRESH_REUSED", 401],
  ["STAFF_IDLE_TIMEOUT", 401],
  ["EMAIL_NOT_VERIFIED", 403],
  ["FORBIDDEN", 403],
  ["EMAIL_TAKEN", 409],
  ["VALIDATION_ERROR", 422],
  ["ACCOUNT_LOCKED", 423],
  ["RATE_LIMITED", 429],
] as const)("%s still maps to HTTP %i", (code, statusCode) => {
  expect(new DomainError(code)).toMatchObject({ code, statusCode });
});
