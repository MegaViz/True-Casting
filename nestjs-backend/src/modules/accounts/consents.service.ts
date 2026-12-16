/** Versioned consent records (terms, privacy, WhatsApp opt-in, marketing, guardian). */
import { Injectable } from "@nestjs/common";
import type { ConsentKind } from "@prisma/client";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";

interface ConsentMeta {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class ConsentsService {
  constructor(private readonly db: PrismaService) {}

  async record(
    tx: Tx | PrismaService,
    memberId: string,
    kind: ConsentKind,
    version: string,
    meta: ConsentMeta,
  ): Promise<void> {
    await tx.memberConsent.upsert({
      where: { memberId_kind_version: { memberId, kind, version } },
      create: {
        memberId,
        kind,
        version,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 512) ?? null,
      },
      update: { revokedAt: null, grantedAt: new Date() },
    });
  }

  async recordSignupConsents(
    tx: Tx,
    memberId: string,
    consents: {
      termsVersion: string;
      privacyVersion: string;
      whatsappOptIn?: boolean;
    },
    meta: ConsentMeta,
  ): Promise<void> {
    await this.record(tx, memberId, "TERMS", consents.termsVersion, meta);
    await this.record(tx, memberId, "PRIVACY", consents.privacyVersion, meta);
    if (consents.whatsappOptIn)
      await this.record(tx, memberId, "WHATSAPP_OPT_IN", "1", meta);
  }

  async revoke(memberId: string, kind: ConsentKind): Promise<void> {
    await this.db.memberConsent.updateMany({
      where: { memberId, kind, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async history(memberId: string) {
    const rows = await this.db.memberConsent.findMany({
      where: { memberId },
      orderBy: { grantedAt: "desc" },
    });
    return rows.map((row) => ({
      kind: row.kind,
      version: row.version,
      grantedAt: row.grantedAt,
      revokedAt: row.revokedAt,
    }));
  }

  async hasActive(memberId: string, kind: ConsentKind): Promise<boolean> {
    return (
      (await this.db.memberConsent.count({
        where: { memberId, kind, revokedAt: null },
      })) > 0
    );
  }
}
