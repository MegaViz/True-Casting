/**
 * Browser side of E2EE (Q-X7 a): a persistent device per browser profile.
 * Values live in IndexedDB encrypted with a non-extractable AES-GCM key that
 * is itself stored in IndexedDB as a CryptoKey: script on this origin can use
 * it but never export it. Auth tokens stay in memory only (unchanged rule).
 */
"use client";

import { api, seg } from "@/lib/api/client";
import {
  type DecryptFailure,
  type E2eeApi,
  E2eeEngine,
  type E2eeStore,
  fromB64,
  toB64,
} from "@truecasting/shared/e2ee/engine";

const DB_NAME = "tc-e2ee";
const STORE = "kv";
const KEY_ID = "__wrapping_key__";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function tx<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class IndexedDbStore implements E2eeStore {
  private db?: Promise<IDBDatabase>;
  private key?: Promise<CryptoKey>;

  private open() {
    this.db ??= openDb();
    return this.db;
  }

  private async wrappingKey(): Promise<CryptoKey> {
    this.key ??= (async () => {
      const db = await this.open();
      const existing = await tx<CryptoKey | undefined>(db, "readonly", (s) =>
        s.get(KEY_ID),
      );
      if (existing) return existing;
      const created = await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      await tx(db, "readwrite", (s) => s.put(created, KEY_ID));
      return created;
    })();
    return this.key;
  }

  async get(key: string): Promise<string | null> {
    const db = await this.open();
    const box = await tx<{ iv: Uint8Array; ct: ArrayBuffer } | undefined>(
      db,
      "readonly",
      (s) => s.get(key),
    );
    if (!box) return null;
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: box.iv as Uint8Array<ArrayBuffer> },
      await this.wrappingKey(),
      box.ct,
    );
    return new TextDecoder().decode(plain);
  }

  async set(key: string, value: string): Promise<void> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await this.wrappingKey(),
      new TextEncoder().encode(value),
    );
    const db = await this.open();
    await tx(db, "readwrite", (s) => s.put({ iv, ct }, key));
  }

  async delete(key: string): Promise<void> {
    const db = await this.open();
    await tx(db, "readwrite", (s) => s.delete(key));
  }

  async keys(prefix: string): Promise<string[]> {
    const db = await this.open();
    const all = await tx<IDBValidKey[]>(db, "readonly", (s) => s.getAllKeys());
    return all.map(String).filter((k) => k !== KEY_ID && k.startsWith(prefix));
  }

  async clear(): Promise<void> {
    const db = await this.open();
    const keys = await this.keys("");
    for (const key of keys) await tx(db, "readwrite", (s) => s.delete(key));
  }
}

export const webE2eeApi: E2eeApi = {
  registerDevice: (deviceId, body) =>
    api.put(`/e2ee/devices/${seg(deviceId)}`, body),
  uploadKeyPackages: (deviceId, keyPackages) =>
    api.post(`/e2ee/devices/${seg(deviceId)}/key-packages`, { keyPackages }),
  keyPackageCount: (deviceId) =>
    api.get(`/e2ee/devices/${seg(deviceId)}/key-packages/count`),
  claim: (threadId, deviceIds) =>
    api.post("/e2ee/key-packages/claim", { threadId, deviceIds }),
  threadDevices: (threadId) =>
    api.get(`/e2ee/threads/${seg(threadId)}/devices`),
  commit: (threadId, body) =>
    api.post(`/e2ee/threads/${seg(threadId)}/commits`, body),
  inbox: (deviceId, after) =>
    api.get("/e2ee/inbox", { query: { deviceId, after } }),
  ack: (deviceId, upToId) => api.post("/e2ee/inbox/ack", { deviceId, upToId }),
  putBackup: (version, blob) => api.put("/e2ee/backup", { version, blob }),
  getBackup: () => api.get("/e2ee/backup"),
  telemetry: (reasonCode: DecryptFailure) =>
    api.post("/e2ee/telemetry", { reasonCode }),
};

let engine: E2eeEngine | null = null;

/** One engine per tab (state changes are serialised inside it). */
export function webE2ee(): E2eeEngine {
  engine ??= new E2eeEngine({
    store: new IndexedDbStore(),
    api: webE2eeApi,
    platform: "WEB",
    newDeviceId: () =>
      `web-${toB64(crypto.getRandomValues(new Uint8Array(12)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "")}`,
  });
  return engine;
}

/** Explicit sign-out on a shared computer: forget this browser's keys and history. */
export async function wipeWebE2ee(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await webE2ee()
    .wipe()
    .catch(() => undefined);
}

export { fromB64, toB64 };
