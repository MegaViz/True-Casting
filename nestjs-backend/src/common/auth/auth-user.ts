/**
 * The authenticated principal attached to `req.user` by JwtAuthGuard. It is
 * the cached session snapshot (`sess:{sid}`, 60 s), not a database row, so it
 * carries only what guards and policies need; services load rows themselves.
 */
import type {
  AccountType,
  ClientKind,
  CompanyMemberRole,
  Locale,
  MemberRole,
  MemberStatus,
  OnboardingStep,
} from "@prisma/client";

export interface AuthUser {
  id: string;
  sid: string;
  role: MemberRole;
  /** Staff permissions resolved from the role / staff role sections. */
  permissions: string[];
  staffRoleName: string | null;
  accountType: AccountType | null;
  status: MemberStatus;
  statusReason: string | null;
  sessionVersion: number;
  /** Raised by every 2FA or email change; re-authentication proofs are bound to it. */
  authVersion: number;
  onboardingStep: OnboardingStep;
  locale: Locale;
  talentId: string | null;
  companyId: string | null;
  companyVerified: boolean;
  companyRole: CompanyMemberRole | null;
  companySeatLocked: boolean;
  isMinor: boolean;
  mfaEnabled: boolean;
  mfaMethod: "EMAIL" | "TOTP" | null;
  clientKind: ClientKind;
  /** ms epoch when the refresh family expires (snapshot is invalid after it). */
  familyExpiresAt: number;
}

export const isStaff = (user: Pick<AuthUser, "role">): boolean =>
  user.role !== "member";
