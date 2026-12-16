import { SetMetadata } from "@nestjs/common";
import type { RateLimitPolicyName } from "../../core/rate-limit/policies";

export const RATE_LIMIT_KEY = "rate_limit_policies";

/**
 * Applies named rate-limit policies (core/rate-limit/policies.ts). IP-keyed
 * policies run before authentication, member-keyed ones after it.
 */
export const RateLimit = (...policies: RateLimitPolicyName[]) =>
  SetMetadata(RATE_LIMIT_KEY, policies);
