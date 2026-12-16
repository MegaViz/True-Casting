import { SetMetadata } from "@nestjs/common";

/**
 * Marks a cookie-authenticated mutation for the CSRF origin gate. The gate
 * only applies when the request carries cookies (G1): Bearer / mobile
 * requests have no ambient credentials and pass.
 */
export const REQUIRE_TRUSTED_ORIGIN_KEY = "require_trusted_origin";
export const RequireTrustedOrigin = () =>
  SetMetadata(REQUIRE_TRUSTED_ORIGIN_KEY, true);
