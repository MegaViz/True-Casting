/**
 * Sign-in and security trail (`auth_events`, kept 180 days). State changes are
 * written in the same transaction as the change. Sign-in and failure events
 * are best effort: they never block a sign-in. Staff events are also copied to
 * `audit_logs` under the action names System health and the leadership alert read.
 */
import { Injectable } from "@nestjs/common";
import type { ClientKind, MemberRole, Prisma } from "@prisma/client";
import { AuditWriter } from "../../../core/audit/audit.writer";
import { hmac } from "../../../core/crypto/hmac";
import { requestContext } from "../../../core/observability/request-context";
import { PrismaService, type Tx } from "../../../core/prisma/prisma.service";
import Logger from "../../../shared/utils/logger.util";

export const AUTH_EVENT_TYPES = [
  "sign_in.success",
  "sign_in.failed",
  "sign_in.locked",
  "sign_out",
  "sign_out.all",
  "session.revoked",
  "session.token_reuse",
  "mfa.challenge",
  "mfa.success",
  "mfa.failed",
  "mfa.locked",
  "mfa.email_sent",
  "mfa.recovery_used",
  "mfa.enabled",
  "mfa.switched",
  "mfa.disabled",
  "mfa.codes_regenerated",
  "mfa.admin_reset",
  "password.reset_requested",
  "password.reset",
  "password.reset_failed",
  "password.changed",
  "email.change_requested",
  "email.changed",
  "reauth.success",
  "reauth.failed",
  "policy.changed",
  "account.created",
] as const;
export type AuthEventType = (typeof AUTH_EVENT_TYPES)[number];

/** Keys that must never reach `detail` (codes, secrets, addresses). */
const FORBIDDEN_KEY = /code|secret|token|password|email|hash/i;

export interface AuthEventContext {
  ip?: string;
  userAgent?: string;
  clientKind?: ClientKind;
}

export interface AuthEventInput {
  member?: { id: string; role: MemberRole } | null;
  /** Sign-in identifier of an account that may not exist: stored as a keyed hash only. */
  identifier?: string;
  ctx?: AuthEventContext;
  detail?: Record<string, string | number | boolean | null>;
}

export const identifierHash = (identifier: string): string =>
  hmac(identifier.trim().toLowerCase(), "auth-identifier");

/** Drops anything that looks like a secret, so a careless caller cannot log one. */
export function safeDetail(
  detail: AuthEventInput["detail"],
): Prisma.InputJsonValue | undefined {
  if (!detail) return undefined;
  const entries = Object.entries(detail).filter(
    ([key]) => !FORBIDDEN_KEY.test(key),
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

const STAFF_AUDIT: Partial<Record<AuthEventType, string>> = {
  "sign_in.success": "staff.sign_in",
  "sign_in.failed": "staff.sign_in_failed",
  "session.token_reuse": "session.token_reuse",
  "mfa.enabled": "auth.mfa_enabled",
  "mfa.switched": "auth.mfa_switched",
  "mfa.disabled": "auth.mfa_disabled",
  "mfa.codes_regenerated": "auth.mfa_codes_regenerated",
  "password.reset": "auth.password_reset",
  "password.changed": "auth.password_changed",
};

@Injectable()
export class AuthEventsService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditWriter,
  ) {}

  /** Writes one row on `db` (pass the transaction for state changes). */
  async record(
    db: Tx | PrismaService,
    type: AuthEventType,
    input: AuthEventInput = {},
  ): Promise<void> {
    await db.authEvent.create({
      data: {
        type,
        memberId: input.member?.id ?? null,
        identifierHash: input.identifier
          ? identifierHash(input.identifier)
          : null,
        role: input.member?.role ?? null,
        clientKind: input.ctx?.clientKind ?? null,
        ip: input.ctx?.ip?.slice(0, 64) ?? null,
        userAgent: input.ctx?.userAgent?.slice(0, 512) ?? null,
        requestId: requestContext.get()?.requestId?.slice(0, 64) ?? null,
        detail: safeDetail(input.detail),
      },
    });
    const action = STAFF_AUDIT[type];
    if (action && input.member && input.member.role !== "member") {
      await this.audit.write(
        db as Tx,
        {
          // Only a completed sign-in proves who acted.
          user:
            type === "sign_in.failed" || type === "session.token_reuse"
              ? null
              : input.member,
          ip: input.ctx?.ip,
          userAgent: input.ctx?.userAgent,
        },
        { action, entityType: "member", entityId: input.member.id },
      );
    }
  }

  /** Best effort: used for sign-in and failure events. */
  async log(type: AuthEventType, input: AuthEventInput = {}): Promise<void> {
    await this.record(this.db, type, input).catch((error: unknown) =>
      Logger.error("Auth event not written", error, { type }),
    );
  }

  /** Deletes rows past retention in batches (worker `auth.purge`). */
  async purge(olderThanDays = 180, batch = 5_000): Promise<number> {
    let total = 0;
    for (;;) {
      const removed = await this.db.$executeRaw`
        DELETE FROM auth_events WHERE id IN (
          SELECT id FROM auth_events
          WHERE created_at < now() - make_interval(days => ${olderThanDays}::int)
          ORDER BY id LIMIT ${batch}::int)`;
      total += removed;
      if (removed < batch) return total;
    }
  }

  /** Newest first, keyset paged: `before` is the last id of the previous page. */
  async list(filter: {
    type?: string;
    memberId?: string;
    ip?: string;
    from?: Date;
    to?: Date;
    before?: bigint;
    limit: number;
  }) {
    const rows = await this.db.authEvent.findMany({
      where: {
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.memberId ? { memberId: filter.memberId } : {}),
        ...(filter.ip ? { ip: filter.ip } : {}),
        ...(filter.before ? { id: { lt: filter.before } } : {}),
        ...(filter.from || filter.to
          ? {
              createdAt: {
                ...(filter.from ? { gte: filter.from } : {}),
                ...(filter.to ? { lte: filter.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { id: "desc" },
      take: filter.limit + 1,
    });
    const page = rows.slice(0, filter.limit);
    return {
      items: page.map((row) => ({
        ...row,
        id: row.id.toString(),
        identifierHash: undefined,
      })),
      nextCursor:
        rows.length > filter.limit
          ? (page.at(-1)?.id.toString() ?? null)
          : null,
    };
  }
}
