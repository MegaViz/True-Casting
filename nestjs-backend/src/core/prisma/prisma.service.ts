/**
 * Prisma access for DI. `PrismaService` is the shared client (same instance as
 * config/db.config.ts, which scripts keep using). `runInTransaction` retries
 * serialization failures and deadlocks with jitter.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../../config/db.config";

/** Injection token whose value is the shared PrismaClient. */
export abstract class PrismaService extends PrismaClient {}

export const prismaProvider = { provide: PrismaService, useValue: prisma };

export type Tx = Prisma.TransactionClient;

export interface TransactionOptions {
  isolation?: Prisma.TransactionIsolationLevel;
  retries?: number;
  timeoutMs?: number;
}

const RETRYABLE_SQLSTATE = new Set(["40001", "40P01"]);

/** True for write conflicts / serialization failures / deadlocks. */
export function isRetryableTxError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    code?: string;
    name?: string;
    message?: string;
    meta?: unknown;
    cause?: unknown;
  };
  if (err.code === "P2034" || err.name === "TransactionWriteConflict")
    return true;
  if (err.code && RETRYABLE_SQLSTATE.has(err.code)) return true;
  const text = `${err.message ?? ""} ${JSON.stringify(err.meta ?? {})}`;
  if (
    /TransactionWriteConflict|could not serialize access|deadlock detected|40001|40P01/i.test(
      text,
    )
  )
    return true;
  return err.cause ? isRetryableTxError(err.cause) : false;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runInTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  // Serializable transactions conflict more under load; give them more attempts.
  const retries =
    options.retries ?? (options.isolation === "Serializable" ? 8 : 3);
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel:
          options.isolation ?? Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: options.timeoutMs ?? 15_000,
        maxWait: 5_000,
      });
    } catch (error) {
      if (attempt >= retries || !isRetryableTxError(error)) throw error;
      await sleep(Math.min(20 * 2 ** attempt, 500) + Math.random() * 50);
    }
  }
}
