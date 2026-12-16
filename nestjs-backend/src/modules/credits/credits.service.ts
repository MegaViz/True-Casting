/**
 * The only writer of wallets and credit_ledger. Every movement writes a
 * ledger row with `balance_after`; system reasons (sign-up grant, purchase,
 * plan grant, unlock, no-reply refund, chargeback) are unique per reference
 * (partial unique index), so retries and double clicks can never apply twice.
 * The wallet row is locked (FOR UPDATE) for the duration of a movement.
 */
import { Injectable } from "@nestjs/common";
import type { CreditLedger, LedgerReason } from "@prisma/client";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";

export interface LedgerRef {
  refType: string;
  refId: string;
}

export interface MovementInput extends LedgerRef {
  companyId: string;
  delta: number;
  reason: LedgerReason;
  actorMemberId?: string | null;
  note?: string | null;
}

export interface MovementResult {
  applied: boolean;
  balance: number;
  ledgerId: bigint | null;
}

export interface LedgerSubject {
  talentName: string | null;
  listingTitle: string | null;
  amountPaise: number | null;
  description: string | null;
}

@Injectable()
export class CreditsService {
  constructor(private readonly db: PrismaService) {}

  /** Serialises money movements of one company for the rest of the transaction. */
  async lockWallet(tx: Tx, companyId: string): Promise<number> {
    const [wallet] = await tx.$queryRaw<{ balance: number }[]>`
      SELECT balance FROM wallets WHERE company_id = ${companyId}::uuid FOR UPDATE`;
    if (!wallet)
      throw new DomainError("NOT_FOUND", undefined, "Wallet not found");
    return wallet.balance;
  }

  async createWallet(tx: Tx, companyId: string): Promise<void> {
    await tx.wallet.createMany({ data: [{ companyId }], skipDuplicates: true });
  }

  /**
   * Applies one ledger movement inside the caller's transaction. Returns
   * `applied: false` (and leaves the wallet unchanged) when a system movement
   * for the same reference already exists. Debits below zero throw
   * INSUFFICIENT_CREDITS.
   */
  async move(tx: Tx, input: MovementInput): Promise<MovementResult> {
    if (input.delta === 0)
      throw new DomainError("VALIDATION_ERROR", { delta: "Must not be zero" });
    const [wallet] = await tx.$queryRaw<{ balance: number }[]>`
      SELECT balance FROM wallets WHERE company_id = ${input.companyId}::uuid FOR UPDATE`;
    if (!wallet)
      throw new DomainError("NOT_FOUND", undefined, "Wallet not found");
    const balance = wallet.balance + input.delta;
    if (balance < 0)
      throw new DomainError("INSUFFICIENT_CREDITS", {
        balance: wallet.balance,
        required: -input.delta,
      });

    const [inserted] = await tx.$queryRaw<{ id: bigint }[]>`
      INSERT INTO credit_ledger (company_id, delta, balance_after, reason, ref_type, ref_id, actor_member_id, note)
      VALUES (${input.companyId}::uuid, ${input.delta}, ${balance}, ${input.reason}::"LedgerReason",
              ${input.refType}, ${input.refId}, ${input.actorMemberId ?? null}::uuid, ${input.note ?? null})
      ON CONFLICT (reason, ref_type, ref_id)
        WHERE reason IN ('SIGNUP_GRANT', 'PURCHASE', 'PLAN_GRANT', 'UNLOCK', 'NO_REPLY_REFUND', 'CHARGEBACK')
      DO NOTHING
      RETURNING id`;
    if (!inserted)
      return { applied: false, balance: wallet.balance, ledgerId: null };

    const purchased =
      input.reason === "PURCHASE" || input.reason === "PLAN_GRANT";
    await tx.wallet.update({
      where: { companyId: input.companyId },
      data: {
        balance,
        version: { increment: 1 },
        ...(purchased ? { lifetimePurchased: { increment: input.delta } } : {}),
        ...(input.reason === "UNLOCK"
          ? { lifetimeSpent: { increment: -input.delta } }
          : {}),
        ...(input.reason === "NO_REPLY_REFUND"
          ? { lifetimeSpent: { decrement: input.delta } }
          : {}),
      },
    });
    return { applied: true, balance, ledgerId: inserted.id };
  }

  async wallet(companyId: string) {
    const wallet = await this.db.wallet.findUnique({ where: { companyId } });
    if (!wallet)
      throw new DomainError("NOT_FOUND", undefined, "Wallet not found");
    return {
      balance: wallet.balance,
      lifetimePurchased: wallet.lifetimePurchased,
      lifetimeSpent: wallet.lifetimeSpent,
      updatedAt: wallet.updatedAt,
    };
  }

  async ledger(companyId: string, cursor: string | undefined, limit: number) {
    return this.ledgerPage({ companyIds: [companyId], cursor, limit });
  }

  /** Ledger rows of some (or all) companies, newest first, with what they were for. */
  async ledgerPage(query: {
    companyIds?: string[];
    movement?: "IN" | "OUT";
    reason?: LedgerReason;
    createdAt?: { gte?: Date; lt?: Date };
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor<{ id: string }>(query.cursor);
    const rows = await this.db.creditLedger.findMany({
      where: {
        ...(query.companyIds ? { companyId: { in: query.companyIds } } : {}),
        ...(query.movement
          ? { delta: query.movement === "IN" ? { gt: 0 } : { lt: 0 } }
          : {}),
        ...(query.reason ? { reason: query.reason } : {}),
        ...(query.createdAt ? { createdAt: query.createdAt } : {}),
        ...(after ? { id: { lt: BigInt(after.id) } } : {}),
      },
      orderBy: { id: "desc" },
      take: query.limit + 1,
    });
    const subjects = await this.subjects(rows);
    return toPage(
      rows,
      query.limit,
      (row) => ({
        id: row.id.toString(),
        companyId: row.companyId,
        delta: row.delta,
        balanceAfter: row.balanceAfter,
        reason: row.reason,
        refType: row.refType,
        refId: row.refId,
        note: row.note,
        createdAt: row.createdAt,
        subject: subjects.get(`${row.refType}:${row.refId}`) ?? null,
      }),
      (row) => ({ id: row.id.toString() }),
    );
  }

  /** Talent and post of an unlock, amount and description of an order (batched). */
  private async subjects(rows: CreditLedger[]) {
    const ids = (type: string) => [
      ...new Set(
        rows.flatMap((r) => (r.refType === type && r.refId ? [r.refId] : [])),
      ),
    ];
    const [threads, orders] = await Promise.all([
      this.db.chatThread.findMany({
        where: { id: { in: ids("THREAD") } },
        select: { id: true, talentId: true, listingId: true },
      }),
      this.db.order.findMany({
        where: { id: { in: ids("ORDER") } },
        select: { id: true, totalPaise: true, billingSnapshot: true },
      }),
    ]);
    const [talents, listings] = await Promise.all([
      this.db.talentProfile.findMany({
        where: { id: { in: threads.map((t) => t.talentId) } },
        select: { id: true, displayName: true, stageName: true },
      }),
      this.db.listing.findMany({
        where: { id: { in: threads.map((t) => t.listingId) } },
        select: { id: true, title: true },
      }),
    ]);
    const names = new Map(
      talents.map((t) => [t.id, t.stageName || t.displayName]),
    );
    const titles = new Map(listings.map((l) => [l.id, l.title]));
    const subjects = new Map<string, LedgerSubject>();
    for (const t of threads)
      subjects.set(`THREAD:${t.id}`, {
        talentName: names.get(t.talentId) ?? null,
        listingTitle: titles.get(t.listingId) ?? null,
        amountPaise: null,
        description: null,
      });
    for (const o of orders)
      subjects.set(`ORDER:${o.id}`, {
        talentName: null,
        listingTitle: null,
        amountPaise: Number(o.totalPaise),
        description:
          (o.billingSnapshot as { description?: string }).description ?? null,
      });
    return subjects;
  }
}
