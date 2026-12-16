/**
 * Application status machine (pure, unit tested):
 *   APPLIED → SHORTLISTED | DECLINED | SELECTED | WITHDRAWN
 *   SHORTLISTED → SELECTED | DECLINED | WITHDRAWN
 * Each transition is a conditional update and writes application_events.
 */
import type {
  ActorKind,
  ApplicationStatus,
  CompensationType,
} from "@prisma/client";

export type ApplicationAction = "shortlist" | "decline" | "select" | "withdraw";

export const APPLICATION_TRANSITIONS: Record<
  ApplicationAction,
  { from: ApplicationStatus[]; to: ApplicationStatus; actor: ActorKind }
> = {
  shortlist: { from: ["APPLIED"], to: "SHORTLISTED", actor: "COMPANY" },
  decline: {
    from: ["APPLIED", "SHORTLISTED"],
    to: "DECLINED",
    actor: "COMPANY",
  },
  select: {
    from: ["APPLIED", "SHORTLISTED"],
    to: "SELECTED",
    actor: "COMPANY",
  },
  withdraw: {
    from: ["APPLIED", "SHORTLISTED"],
    to: "WITHDRAWN",
    actor: "TALENT",
  },
};

export const canApply = (
  action: ApplicationAction,
  from: ApplicationStatus,
): boolean => APPLICATION_TRANSITIONS[action].from.includes(from);

/** Paid work requires approved KYC before selection. */
export function isPaidWork(
  compensationType: CompensationType | null,
  rolePayPaise: bigint | null,
): boolean {
  return (
    compensationType === "PAID" || (rolePayPaise !== null && rolePayPaise > 0n)
  );
}

export interface RoleFitInput {
  talentIsMinor: boolean;
  role: { isChildRole: boolean } | null;
}

/** Minors may apply only to child roles; adults never to child roles. */
export function roleFits(input: RoleFitInput): boolean {
  if (!input.role) return !input.talentIsMinor;
  return input.role.isChildRole === input.talentIsMinor;
}
