/**
 * Per-request context in AsyncLocalStorage. Fastify's onRequest hook opens the
 * store (see main.ts / http-bootstrap.ts); the auth guard adds the member id.
 * Every log line written while handling the request carries these fields.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";

export interface RequestContextStore {
  requestId: string;
  memberId?: string;
  clientKind?: string;
  appVersion?: string;
  dbMs?: number;
  dbCount?: number;
  redisMs?: number;
  redisCount?: number;
  guardMs?: number;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

const INCOMING_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Accept a caller-supplied X-Request-Id only when it is a safe token. */
export function resolveRequestId(incoming: unknown): string {
  return typeof incoming === "string" && INCOMING_ID.test(incoming)
    ? incoming
    : crypto.randomUUID();
}

export const requestContext = {
  run<T>(store: RequestContextStore, fn: () => T): T {
    return storage.run(store, fn);
  },
  get(): RequestContextStore | undefined {
    return storage.getStore();
  },
  set(patch: Partial<RequestContextStore>): void {
    const store = storage.getStore();
    if (store) Object.assign(store, patch);
  },
  addDb(ms: number): void {
    const store = storage.getStore();
    if (!store) return;
    store.dbMs = (store.dbMs ?? 0) + ms;
    store.dbCount = (store.dbCount ?? 0) + 1;
  },
  addRedis(ms: number): void {
    const store = storage.getStore();
    if (!store) return;
    store.redisMs = (store.redisMs ?? 0) + ms;
    store.redisCount = (store.redisCount ?? 0) + 1;
  },
  addGuard(ms: number): void {
    const store = storage.getStore();
    if (!store) return;
    store.guardMs = (store.guardMs ?? 0) + ms;
  },
};
