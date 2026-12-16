/** Prisma client singleton (PostgreSQL via the pg driver adapter). */

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { requestContext } from "../core/observability/request-context";
import { envConfig } from "./env.validation";

function instrumentPool(pool: pg.Pool): pg.Pool {
  const patchedClients = new WeakSet<object>();
  const wrapQuery = <T extends { query: (...args: never[]) => unknown }>(
    target: T,
  ) => {
    const origQuery = target.query.bind(target) as (
      ...args: unknown[]
    ) => unknown;
    target.query = ((...args: unknown[]) => {
      if (!requestContext.get()) return origQuery(...args);
      const start = performance.now();
      const result = origQuery(...args);
      if (
        result &&
        typeof (result as PromiseLike<unknown>).then === "function"
      ) {
        const record = () => {
          requestContext.addDb(performance.now() - start);
        };
        (result as PromiseLike<unknown>).then(record, record);
      }
      return result;
    }) as T["query"];
  };

  wrapQuery(pool as unknown as { query: (...args: never[]) => unknown });
  const origConnect = pool.connect.bind(pool) as (
    ...args: unknown[]
  ) => unknown;
  pool.connect = ((...args: unknown[]) => {
    const result = origConnect(...args);
    if (
      result &&
      typeof (result as PromiseLike<pg.PoolClient>).then === "function"
    ) {
      return (result as Promise<pg.PoolClient>).then((client) => {
        if (client && !patchedClients.has(client)) {
          patchedClients.add(client);
          wrapQuery(
            client as unknown as { query: (...args: never[]) => unknown },
          );
        }
        return client;
      });
    }
    return result;
  }) as typeof pool.connect;
  return pool;
}

/** Shared pool; exported so metrics can report pool saturation. */
export const pgPool = instrumentPool(
  new pg.Pool({
    connectionString: envConfig.DATABASE_URL,
    max: envConfig.DB_POOL_MAX,
    statement_timeout: envConfig.DB_STATEMENT_TIMEOUT_MS || undefined,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: `tc-${envConfig.PROCESS_ROLE}`,
  }),
);

declare global {
  // Reused across hot reloads in development.
  var __prisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__prisma ??
  new PrismaClient({
    adapter: new PrismaPg(pgPool),
    // Expected constraint violations are mapped to domain errors; tests stay quiet.
    log: process.env.NODE_ENV === "test" ? [] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}
