/**
 * Protocol self-check for the E2EE engine against an in-memory Delivery
 * Service that applies the same rules as nestjs-backend/src/modules/e2ee
 * (one commit per epoch, one claim per key package, per-device inbox).
 *   node --experimental-transform-types src/lib/e2ee/engine.selftest.mts
 *   E2EE_PROVIDER=noble … (the pure-JS provider the mobile app uses on Hermes)
 * Covers: group start, both directions, a new teammate device, removal of a
 * device (removed device cannot read later messages), an epoch conflict and
 * backup/restore. Exits non-zero on the first failure.
 */
// "hermes" mode: no WebCrypto subtle, only getRandomValues, as on React Native Hermes.
if (process.argv[2] === "hermes") {
  const { getRandomValues } = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", {
    value: { getRandomValues: getRandomValues.bind(globalThis.crypto) },
    configurable: true,
  });
}

import { installSubtleShim } from "../../../packages/shared/src/e2ee/subtle-shim.ts";

if (process.argv[2] === "hermes") installSubtleShim();

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { nobleCryptoProvider } from "ts-mls";
import {
  type E2eeApi,
  E2eeEngine,
  type E2eeStore,
  type InboxItem,
  pad,
  unpad,
} from "../../../packages/shared/src/e2ee/engine.ts";

class MemoryStore implements E2eeStore {
  data = new Map<string, string>();
  async get(k: string) {
    return this.data.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.data.set(k, v);
  }
  async delete(k: string) {
    this.data.delete(k);
  }
  async keys(prefix: string) {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix));
  }
  async clear() {
    this.data.clear();
  }
}

interface Device {
  id: string;
  memberId: string;
  deviceId: string;
  credential: string;
  revoked: boolean;
}

/** In-memory twin of the server's E2EE rules. */
class FakeServer {
  devices: Device[] = [];
  kps = new Map<string, string[]>();
  inboxes = new Map<string, InboxItem[]>();
  thread = {
    encryption: "NONE" as "NONE" | "MLS",
    epoch: 0,
    groupId: null as string | null,
  };
  participants = new Set<string>();
  messages: {
    id: string;
    ciphertext: string;
    epoch: string;
    senderDeviceId: string;
    clientMsgId: string;
  }[] = [];
  backup: { version: number; blob: string } | null = null;
  seq = 0;

  api(memberId: string): E2eeApi {
    const own = (deviceId: string) => {
      const d = this.devices.find(
        (x) => x.memberId === memberId && x.deviceId === deviceId && !x.revoked,
      );
      if (!d)
        throw Object.assign(new Error("unknown"), {
          code: "E2EE_DEVICE_UNKNOWN",
        });
      return d;
    };
    const active = () =>
      this.devices.filter(
        (d) => !d.revoked && this.participants.has(d.memberId),
      );
    return {
      registerDevice: async (deviceId, body) => {
        let d = this.devices.find(
          (x) => x.memberId === memberId && x.deviceId === deviceId,
        );
        if (!d) {
          d = {
            id: randomUUID(),
            memberId,
            deviceId,
            credential: body.credential,
            revoked: false,
          };
          this.devices.push(d);
        }
        return { id: d.id };
      },
      uploadKeyPackages: async (deviceId, list) => {
        const d = own(deviceId);
        this.kps.set(d.id, [...(this.kps.get(d.id) ?? []), ...list]);
        return {};
      },
      keyPackageCount: async (deviceId) => ({
        available: this.kps.get(own(deviceId).id)?.length ?? 0,
      }),
      claim: async (_threadId, ids) => ({
        items: ids.map((id) => ({
          deviceId: id,
          keyPackage: this.kps.get(id)?.shift() ?? null,
        })),
      }),
      threadDevices: async (threadId) => {
        const devices = active();
        const covered = new Set(devices.map((d) => d.memberId));
        return {
          threadId,
          encryption: this.thread.encryption,
          epoch: String(this.thread.epoch),
          groupId: this.thread.groupId,
          canStart:
            this.thread.encryption === "NONE" &&
            [...this.participants].every((m) => covered.has(m)),
          devices: devices.map((d) => ({
            id: d.id,
            memberId: d.memberId,
            deviceId: d.deviceId,
            platform: "WEB",
            credential: d.credential,
          })),
        };
      },
      commit: async (threadId, body) => {
        const sender = own(body.deviceId);
        if (
          body.epoch !== this.thread.epoch ||
          (body.epoch === 0 && this.thread.encryption !== "NONE")
        )
          throw Object.assign(new Error("conflict"), {
            code: "E2EE_EPOCH_CONFLICT",
          });
        this.thread.epoch += 1;
        if (body.epoch === 0) {
          this.thread.encryption = "MLS";
          this.thread.groupId = body.groupId ?? null;
        }
        const welcome = new Set(body.welcomeDeviceIds);
        for (const d of active()) {
          if (d.id === sender.id) continue;
          const kind = welcome.has(d.id) ? "WELCOME" : "COMMIT";
          const payload = kind === "WELCOME" ? body.welcome : body.commit;
          if (!payload) continue;
          const box = this.inboxes.get(d.id) ?? [];
          box.push({
            id: String(++this.seq),
            threadId,
            kind,
            epoch: String(this.thread.epoch),
            payload,
          });
          this.inboxes.set(d.id, box);
        }
        return { epoch: String(this.thread.epoch) };
      },
      inbox: async (deviceId) => ({
        items: [...(this.inboxes.get(own(deviceId).id) ?? [])],
        hasMore: false,
      }),
      ack: async (deviceId, upTo) => {
        const id = own(deviceId).id;
        this.inboxes.set(
          id,
          (this.inboxes.get(id) ?? []).filter((i) => Number(i.id) > upTo),
        );
        return {};
      },
      putBackup: async (version, blob) => {
        this.backup = { version, blob };
        return {};
      },
      getBackup: async () => this.backup,
      telemetry: async () => ({}),
    };
  }

  send(
    engineDeviceServerId: string,
    payload: { ciphertext: string; epoch: number },
    clientMsgId: string,
  ) {
    if (payload.epoch !== this.thread.epoch)
      throw Object.assign(new Error("stale"), { code: "E2EE_EPOCH_CONFLICT" });
    const message = {
      id: String(this.messages.length + 1),
      ciphertext: payload.ciphertext,
      epoch: String(payload.epoch),
      senderDeviceId: engineDeviceServerId,
      clientMsgId,
    };
    this.messages.push(message);
    return message;
  }
}

const THREAD = randomUUID();
const server = new FakeServer();
let counter = 0;
const makeDevice = async (memberId: string, mobile = false) => {
  const engine = new E2eeEngine({
    store: new MemoryStore(),
    api: server.api(memberId),
    platform: "WEB",
    // Talent devices act as the mobile app (noble provider) next to web devices: interop.
    provider:
      mobile ||
      ["noble", "hermes"].includes(
        process.argv[2] ?? process.env.E2EE_PROVIDER ?? "",
      )
        ? nobleCryptoProvider
        : undefined,
    newDeviceId: () => `device-${++counter}-${randomUUID().slice(0, 8)}`,
  });
  await engine.start(memberId);
  return engine;
};

const send = async (engine: E2eeEngine, text: string) => {
  const clientMsgId = randomUUID();
  const out = await engine.encrypt(THREAD, text, clientMsgId);
  return server.send(engine.serverDeviceId as string, out, clientMsgId);
};
const read = (engine: E2eeEngine, message: ReturnType<FakeServer["send"]>) =>
  engine.decrypt({ ...message, threadId: THREAD });

// Padding is reversible and bucketed.
assert.equal(pad("hi").length, 256);
assert.equal(unpad(pad("నమస్తే")), "నమస్తే");

const talent = "talent-member";
const owner = "company-owner";
const teammate = "company-teammate";
server.participants = new Set([talent, owner]);

const talentPhone = await makeDevice(talent, true);
const ownerWeb = await makeDevice(owner);

// 1. Group start (epoch 0 → 1) and both directions.
assert.equal(await ownerWeb.startThread(THREAD), true);
assert.equal(server.thread.encryption, "MLS");
await talentPhone.sync();
const m1 = await send(ownerWeb, "Hello from the company");
assert.equal(await read(talentPhone, m1), "Hello from the company");
assert.equal(
  await read(ownerWeb, m1),
  "Hello from the company",
  "sender reads own copy",
);
const m2 = await send(talentPhone, "Hi! Call me on 98480 22338");
assert.equal(await read(ownerWeb, m2), "Hi! Call me on 98480 22338");
// Second read uses the plaintext cache (MLS keys are single-use).
assert.equal(await read(ownerWeb, m2), "Hi! Call me on 98480 22338");

// 2. A new teammate joins: reconcile adds their device; they read only later messages (Q-X5).
server.participants.add(teammate);
const teammateWeb = await makeDevice(teammate);
await talentPhone.reconcile(THREAD);
await ownerWeb.sync();
await teammateWeb.sync();
assert.equal(await read(teammateWeb, m1), null, "no history before joining");
const m3 = await send(talentPhone, "Welcome to the thread");
assert.equal(await read(ownerWeb, m3), "Welcome to the thread");
assert.equal(await read(teammateWeb, m3), "Welcome to the thread");

// 3. Epoch conflict: two devices commit on the same epoch; the loser syncs and retries.
const talentTablet = await makeDevice(talent, true);
const ownerLaptop = await makeDevice(owner);
await Promise.all([ownerWeb.reconcile(THREAD), talentPhone.reconcile(THREAD)]);
for (const e of [ownerWeb, talentPhone, teammateWeb, talentTablet, ownerLaptop])
  await e.sync();
const m4 = await send(teammateWeb, "Everyone here?");
for (const e of [ownerWeb, talentPhone, talentTablet, ownerLaptop])
  assert.equal(await read(e, m4), "Everyone here?");

// 4. Revoke a device: it is removed and cannot read anything sent afterwards.
const revoked = server.devices.find((d) => d.id === ownerLaptop.serverDeviceId);
assert.ok(revoked);
revoked.revoked = true;
await talentPhone.reconcile(THREAD);
for (const e of [ownerWeb, teammateWeb, talentTablet]) await e.sync();
const m5 = await send(ownerWeb, "After the laptop was removed");
assert.equal(await read(talentPhone, m5), "After the laptop was removed");
assert.equal(await read(talentTablet, m5), "After the laptop was removed");
revoked.revoked = false; // let the old device poll its inbox
await ownerLaptop.sync().catch(() => undefined);
assert.equal(
  await read(ownerLaptop, m5),
  null,
  "removed device cannot decrypt",
);

// 5. Backup and restore on a fresh install of the same member.
await talentPhone.backup("correct horse battery staple");
const reinstalled = await makeDevice(talent);
assert.equal(await reinstalled.restore("wrong passphrase"), false);
assert.equal(await reinstalled.restore("correct horse battery staple"), true);
assert.equal(await read(reinstalled, m2), "Hi! Call me on 98480 22338");

// The server never saw plaintext.
const wire = JSON.stringify(server);
for (const text of ["Hello from the company", "98480 22338", "Everyone here?"])
  assert.ok(!wire.includes(text), "plaintext leaked to the server");

console.log(
  `e2ee engine self-test (${process.argv[2] ?? process.env.E2EE_PROVIDER ?? "webcrypto"}): all checks passed`,
);
