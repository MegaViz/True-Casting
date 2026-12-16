/**
 * Append-only audit trail for staff actions (audit_logs; a trigger refuses
 * UPDATE/DELETE). Written in the same transaction as the change it records.
 */
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { requestContext } from "../observability/request-context";
import type { Tx } from "../prisma/prisma.service";

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

export interface AuditActor {
  user: Pick<AuthUser, "id" | "role"> | null;
  ip?: string;
  userAgent?: string;
}

const json = (value: unknown): Prisma.InputJsonValue | undefined =>
  value === undefined
    ? undefined
    : (JSON.parse(
        JSON.stringify(value, (_k, item) =>
          typeof item === "bigint" ? item.toString() : item,
        ),
      ) as Prisma.InputJsonValue);

@Injectable()
export class AuditWriter {
  async write(tx: Tx, actor: AuditActor, entry: AuditEntry): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorMemberId: actor.user?.id ?? null,
        actorRole: actor.user?.role ?? "SYSTEM",
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: json(entry.before),
        after: json(entry.after),
        reason: entry.reason ?? null,
        ip: actor.ip?.slice(0, 64) ?? null,
        userAgent: actor.userAgent?.slice(0, 512) ?? null,
        requestId: requestContext.get()?.requestId ?? null,
      },
    });
  }
}
