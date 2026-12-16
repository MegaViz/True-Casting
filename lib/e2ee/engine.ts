/**
 * End-to-end encryption engine for company ↔ talent chat (MLS, RFC 9420,
 * via ts-mls; docs/adr/0008-chat-e2ee.md). Platform-neutral: storage, the
 * API and the crypto provider are injected. The same file ships in
 * my-expo-app/src/e2ee/engine.ts; keep the two copies identical.
 *
 * - One MLS device per browser profile / app install; its signature key never
 *   leaves the device. The server stores public material and orders commits.
 * - Every state change runs under one lock; group state is persisted after
 *   each change, plaintext is cached per message (MLS keys are single-use).
 * - Plaintext is padded to size buckets before encryption (Q-X12).
 * Never log message text, keys, key packages or ciphertext.
 */
import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  acceptAll,
  type CiphersuiteImpl,
  type ClientState,
  type CryptoProvider,
  createApplicationMessage,
  createCommit,
  createGroup,
  decodeGroupState,
  decodeMlsMessage,
  defaultCapabilities,
  defaultLifetime,
  emptyPskIndex,
  encodeGroupState,
  encodeMlsMessage,
  generateKeyPackageWithKey,
  getCiphersuiteFromName,
  getCiphersuiteImpl,
  joinGroup,
  type KeyPackage,
  type PrivateKeyPackage,
  type Proposal,
  processMessage,
  processPrivateMessage,
  zeroOutUint8Array,
} from "ts-mls";
import { defaultClientConfig } from "ts-mls/clientConfig.js";
import { makeKeyPackageRef } from "ts-mls/keyPackage.js";

export const CIPHERSUITE = "MLS_128_MLKEM512_CHACHA20POLY1305_SHA256_Ed25519";
const KEY_PACKAGE_TARGET = 30;
const KEY_PACKAGE_REFILL_BELOW = 10;
const PAD_BUCKETS = [256, 1024, 4096, 8192];
const BACKUP_ITERATIONS = 210_000;

// ------------------------------------------------------------------ ports

export interface E2eeStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
  clear(): Promise<void>;
}

export interface ServerDevice {
  id: string;
  memberId: string;
  deviceId: string;
  platform: string;
  credential: string;
}

export interface ThreadDevices {
  threadId: string;
  encryption: "NONE" | "MLS";
  epoch: string;
  groupId: string | null;
  canStart: boolean;
  devices: ServerDevice[];
}

export interface InboxItem {
  id: string;
  threadId: string;
  kind: "WELCOME" | "COMMIT";
  epoch: string;
  payload: string;
}

export interface E2eeApi {
  registerDevice(
    deviceId: string,
    body: { platform: string; credential: string },
  ): Promise<{ id: string }>;
  uploadKeyPackages(deviceId: string, keyPackages: string[]): Promise<unknown>;
  keyPackageCount(deviceId: string): Promise<{ available: number }>;
  claim(
    threadId: string,
    deviceIds: string[],
  ): Promise<{ items: { deviceId: string; keyPackage: string | null }[] }>;
  threadDevices(threadId: string): Promise<ThreadDevices>;
  commit(
    threadId: string,
    body: {
      deviceId: string;
      epoch: number;
      groupId?: string;
      commit?: string;
      welcome?: string;
      welcomeDeviceIds: string[];
    },
  ): Promise<{ epoch: string }>;
  inbox(
    deviceId: string,
    after: number,
  ): Promise<{ items: InboxItem[]; hasMore: boolean }>;
  ack(deviceId: string, upToId: number): Promise<unknown>;
  putBackup(version: number, blob: string): Promise<unknown>;
  getBackup(): Promise<{ version: number; blob: string } | null>;
  telemetry(reasonCode: DecryptFailure): Promise<unknown>;
}

export type DecryptFailure =
  | "NO_GROUP"
  | "EPOCH_MISSING"
  | "BAD_MESSAGE"
  | "WELCOME_FAILED"
  | "COMMIT_FAILED"
  | "STATE_LOST";

export interface EncryptedMessageLike {
  id: string;
  threadId: string;
  clientMsgId: string | null;
  ciphertext?: string;
  epoch?: string | null;
  senderDeviceId?: string | null;
}

/** Thrown when the server refused a commit/message for a stale epoch (sync, then retry). */
export class EpochConflict extends Error {}

// ------------------------------------------------------------------ helpers

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function fromB64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** UTF-8 then zero-padded to the next size bucket; text never contains NUL. */
export function pad(text: string): Uint8Array {
  const raw = enc.encode(text.replace(/\0/g, ""));
  const size = PAD_BUCKETS.find((b) => b >= raw.length) ?? raw.length;
  const out = new Uint8Array(size);
  out.set(raw);
  return out;
}

export function unpad(bytes: Uint8Array): string {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  return dec.decode(bytes.subarray(0, end));
}

const identityOf = (memberId: string, deviceId: string) =>
  `${memberId}:${deviceId}`;

function errorCode(error: unknown): string | undefined {
  const e = error as { code?: string; error?: { code?: string } };
  return e?.code ?? e?.error?.code;
}

interface Identity {
  memberId: string;
  deviceId: string;
  /** Server row id once registered. */
  serverId?: string;
  signKey: string;
  publicKey: string;
}

// ------------------------------------------------------------------ engine

export class E2eeEngine {
  private cs?: CiphersuiteImpl;
  private identity?: Identity;
  /** identity ("memberId:deviceId") → registered public signature key (b64). */
  private directory = new Map<string, string>();
  private lockChain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly options: {
      store: E2eeStore;
      api: E2eeApi;
      platform: "WEB" | "IOS" | "ANDROID";
      provider?: CryptoProvider;
      newDeviceId: () => string;
    },
  ) {}

  private get store() {
    return this.options.store;
  }

  private get api() {
    return this.options.api;
  }

  /** Serialises every state-changing operation (one group state per thread). */
  private lock<T>(run: () => Promise<T>): Promise<T> {
    const next = this.lockChain.then(run, run);
    this.lockChain = next.catch(() => undefined);
    return next;
  }

  private config() {
    return {
      ...defaultClientConfig,
      // Generous retention: history pages can be decrypted out of order.
      keyRetentionConfig: {
        retainKeysForGenerations: 1_000,
        retainKeysForEpochs: 16,
        maximumForwardRatchetSteps: 2_000,
      },
      authService: {
        // A leaf must carry the signature key the server registered for that device identity.
        validateCredential: async (
          credential: { credentialType: string; identity?: Uint8Array },
          signaturePublicKey: Uint8Array,
        ) => {
          if (credential.credentialType !== "basic" || !credential.identity)
            return false;
          const known = this.directory.get(dec.decode(credential.identity));
          return known !== undefined && known === toB64(signaturePublicKey);
        },
      },
    };
  }

  private async suite(): Promise<CiphersuiteImpl> {
    this.cs ??= await getCiphersuiteImpl(
      getCiphersuiteFromName(CIPHERSUITE),
      this.options.provider,
    );
    return this.cs;
  }

  /** This device's server row id (for `senderDeviceId` comparisons), once started. */
  get serverDeviceId(): string | undefined {
    return this.identity?.serverId;
  }

  get clientDeviceId(): string | undefined {
    return this.identity?.deviceId;
  }

  // -------------------------------------------------------------- bootstrap

  /** Creates or loads the device, registers it and refills key packages. */
  start(memberId: string): Promise<void> {
    return this.lock(async () => {
      const cs = await this.suite();
      const stored = await this.store.get("identity");
      let identity = stored ? (JSON.parse(stored) as Identity) : undefined;
      if (identity && identity.memberId !== memberId) {
        // Another account signed in on this device: never reuse its keys.
        await this.store.clear();
        identity = undefined;
      }
      if (!identity) {
        const keys = await cs.signature.keygen();
        identity = {
          memberId,
          deviceId: this.options.newDeviceId(),
          signKey: toB64(keys.signKey),
          publicKey: toB64(keys.publicKey),
        };
      }
      const registered = await this.api.registerDevice(identity.deviceId, {
        platform: this.options.platform,
        credential: identity.publicKey,
      });
      identity.serverId = registered.id;
      this.identity = identity;
      this.directory.set(
        identityOf(identity.memberId, identity.deviceId),
        identity.publicKey,
      );
      await this.store.set("identity", JSON.stringify(identity));
      await this.refillUnlocked();
    });
  }

  private requireIdentity(): Identity {
    if (!this.identity?.serverId) throw new Error("E2EE device not started");
    return this.identity;
  }

  private credential(identity: Identity) {
    return {
      credentialType: "basic" as const,
      identity: enc.encode(identityOf(identity.memberId, identity.deviceId)),
    };
  }

  private async newKeyPackage() {
    const identity = this.requireIdentity();
    const cs = await this.suite();
    return generateKeyPackageWithKey(
      this.credential(identity),
      defaultCapabilities(),
      defaultLifetime,
      [],
      {
        signKey: fromB64(identity.signKey),
        publicKey: fromB64(identity.publicKey),
      },
      cs,
    );
  }

  private async saveKeyPackage(pub: KeyPackage, priv: PrivateKeyPackage) {
    const cs = await this.suite();
    const ref = hex(await makeKeyPackageRef(pub, cs.hash));
    await this.store.set(
      `kp:${ref}`,
      JSON.stringify({
        pub: toB64(
          encodeMlsMessage({
            keyPackage: pub,
            wireformat: "mls_key_package",
            version: "mls10",
          }),
        ),
        init: toB64(priv.initPrivateKey),
        hpke: toB64(priv.hpkePrivateKey),
        sig: toB64(priv.signaturePrivateKey),
      }),
    );
  }

  /** Keeps the server pool topped up (also answers `e2ee.keypackages.low`). */
  refill(): Promise<void> {
    return this.lock(() => this.refillUnlocked());
  }

  private async refillUnlocked(): Promise<void> {
    const identity = this.requireIdentity();
    const { available } = await this.api.keyPackageCount(identity.deviceId);
    if (available >= KEY_PACKAGE_REFILL_BELOW) return;
    const batch: string[] = [];
    for (let i = available; i < KEY_PACKAGE_TARGET; i++) {
      const kp = await this.newKeyPackage();
      await this.saveKeyPackage(kp.publicPackage, kp.privatePackage);
      batch.push(
        toB64(
          encodeMlsMessage({
            keyPackage: kp.publicPackage,
            wireformat: "mls_key_package",
            version: "mls10",
          }),
        ),
      );
    }
    if (batch.length)
      await this.api.uploadKeyPackages(identity.deviceId, batch);
  }

  // -------------------------------------------------------------- group state

  private async loadGroup(threadId: string): Promise<ClientState | null> {
    const raw = await this.store.get(`group:${threadId}`);
    if (!raw) return null;
    const decoded = decodeGroupState(fromB64(raw), 0);
    if (!decoded) return null;
    return { ...decoded[0], clientConfig: this.config() } as ClientState;
  }

  private async saveGroup(threadId: string, state: ClientState) {
    await this.store.set(`group:${threadId}`, toB64(encodeGroupState(state)));
  }

  /** Local epoch of a thread's group, or null when this device is not in it. */
  async epochOf(threadId: string): Promise<bigint | null> {
    const state = await this.loadGroup(threadId);
    return state ? state.groupContext.epoch : null;
  }

  private async refreshDirectory(threadId: string): Promise<ThreadDevices> {
    const info = await this.api.threadDevices(threadId);
    for (const device of info.devices)
      this.directory.set(
        identityOf(device.memberId, device.deviceId),
        device.credential,
      );
    return info;
  }

  private leaves(state: ClientState) {
    const out: { identity: string; leafIndex: number }[] = [];
    state.ratchetTree.forEach((node, nodeIndex) => {
      if (node?.nodeType !== "leaf") return;
      const credential = node.leaf.credential;
      if (credential.credentialType === "basic")
        out.push({
          identity: dec.decode(credential.identity),
          leafIndex: nodeIndex / 2,
        });
    });
    return out;
  }

  private async claimAdds(threadId: string, devices: ServerDevice[]) {
    if (devices.length === 0) return { proposals: [], ids: [] as string[] };
    const { items } = await this.api.claim(
      threadId,
      devices.map((d) => d.id),
    );
    const proposals: Proposal[] = [];
    const ids: string[] = [];
    for (const item of items) {
      if (!item.keyPackage) continue;
      const decoded = decodeMlsMessage(fromB64(item.keyPackage), 0)?.[0];
      if (decoded?.wireformat !== "mls_key_package") continue;
      proposals.push({
        proposalType: "add",
        add: { keyPackage: decoded.keyPackage },
      });
      ids.push(item.deviceId);
    }
    return { proposals, ids };
  }

  /**
   * Starts encryption for a thread when the server allows it (contacts
   * revealed, flag on, every participant has a device): creates the group,
   * adds every other device and submits the epoch-0 commit.
   */
  startThread(threadId: string): Promise<boolean> {
    return this.lock(async () => {
      const identity = this.requireIdentity();
      const info = await this.refreshDirectory(threadId);
      if (info.encryption !== "NONE" || !info.canStart) return false;
      const cs = await this.suite();
      const others = info.devices.filter((d) => d.id !== identity.serverId);
      const { proposals, ids } = await this.claimAdds(threadId, others);
      const members = new Set(others.map((d) => d.memberId));
      const covered = new Set(
        others.filter((d) => ids.includes(d.id)).map((d) => d.memberId),
      );
      // Every other participant needs at least one reachable device.
      if ([...members].some((m) => !covered.has(m))) return false;
      const groupIdBytes = cs.rng.randomBytes(16);
      const groupId = toB64(groupIdBytes)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const own = await this.newKeyPackage();
      const state = await createGroup(
        groupIdBytes,
        own.publicPackage,
        own.privatePackage,
        [],
        cs,
        this.config(),
      );
      const result = await createCommit(
        { state, cipherSuite: cs },
        { extraProposals: proposals, ratchetTreeExtension: true },
      );
      try {
        await this.api.commit(threadId, {
          deviceId: identity.deviceId,
          epoch: 0,
          groupId,
          welcome: result.welcome
            ? toB64(
                encodeMlsMessage({
                  welcome: result.welcome,
                  wireformat: "mls_welcome",
                  version: "mls10",
                }),
              )
            : undefined,
          welcomeDeviceIds: ids,
        });
      } catch (error) {
        if (errorCode(error) === "E2EE_EPOCH_CONFLICT") return false;
        throw error;
      }
      result.consumed.forEach(zeroOutUint8Array);
      await this.saveGroup(threadId, result.newState);
      return true;
    });
  }

  /**
   * Brings the group's membership in line with the server's device list:
   * adds new devices (teammates, reinstalls), removes revoked or departed
   * ones. Any member may do it; the server keeps one commit per epoch.
   */
  reconcile(threadId: string): Promise<void> {
    return this.lock(() => this.reconcileUnlocked(threadId));
  }

  private async reconcileUnlocked(
    threadId: string,
    retried = false,
  ): Promise<void> {
    const identity = this.requireIdentity();
    const state = await this.loadGroup(threadId);
    if (!state) return;
    const info = await this.refreshDirectory(threadId);
    if (info.encryption !== "MLS") return;
    const mine = identityOf(identity.memberId, identity.deviceId);
    const inTree = this.leaves(state);
    const treeIds = new Set(inTree.map((l) => l.identity));
    const serverIds = new Set(
      info.devices.map((d) => identityOf(d.memberId, d.deviceId)),
    );
    const toAdd = info.devices.filter(
      (d) =>
        d.id !== identity.serverId &&
        !treeIds.has(identityOf(d.memberId, d.deviceId)),
    );
    const removals: Proposal[] = inTree
      .filter((l) => l.identity !== mine && !serverIds.has(l.identity))
      .map((l) => ({
        proposalType: "remove",
        remove: { removed: l.leafIndex },
      }));
    if (toAdd.length === 0 && removals.length === 0) return;
    const cs = await this.suite();
    const adds = await this.claimAdds(threadId, toAdd);
    const proposals = [...removals, ...adds.proposals];
    if (proposals.length === 0) return;
    const result = await createCommit(
      { state, cipherSuite: cs },
      { extraProposals: proposals, ratchetTreeExtension: true },
    );
    try {
      await this.api.commit(threadId, {
        deviceId: identity.deviceId,
        epoch: Number(state.groupContext.epoch),
        commit: toB64(encodeMlsMessage(result.commit)),
        welcome: result.welcome
          ? toB64(
              encodeMlsMessage({
                welcome: result.welcome,
                wireformat: "mls_welcome",
                version: "mls10",
              }),
            )
          : undefined,
        welcomeDeviceIds: adds.ids,
      });
    } catch (error) {
      if (errorCode(error) !== "E2EE_EPOCH_CONFLICT" || retried) throw error;
      // Someone else committed first: apply theirs, then try again.
      await this.syncUnlocked();
      return this.reconcileUnlocked(threadId, true);
    }
    result.consumed.forEach(zeroOutUint8Array);
    await this.saveGroup(threadId, result.newState);
  }

  // -------------------------------------------------------------- inbox

  /** Applies waiting welcomes and commits in order, then acknowledges them. */
  sync(): Promise<void> {
    return this.lock(() => this.syncUnlocked());
  }

  private async syncUnlocked(): Promise<void> {
    const identity = this.requireIdentity();
    for (let page = 0; page < 20; page++) {
      const { items, hasMore } = await this.api.inbox(identity.deviceId, 0);
      if (items.length === 0) return;
      for (const item of items) {
        if (item.kind === "WELCOME") await this.applyWelcome(item);
        else await this.applyCommit(item);
      }
      await this.api.ack(
        identity.deviceId,
        Number(items[items.length - 1]?.id ?? 0),
      );
      if (!hasMore) return;
    }
  }

  private async applyWelcome(item: InboxItem): Promise<void> {
    const existing = await this.loadGroup(item.threadId);
    if (existing && existing.groupContext.epoch >= BigInt(item.epoch)) return;
    try {
      await this.refreshDirectory(item.threadId);
      const cs = await this.suite();
      const decoded = decodeMlsMessage(fromB64(item.payload), 0)?.[0];
      if (decoded?.wireformat !== "mls_welcome")
        throw new Error("not a welcome");
      const refs = new Set(
        decoded.welcome.secrets.map((s) => hex(s.newMember)),
      );
      const match = (await this.store.keys("kp:")).find((key) =>
        refs.has(key.slice(3)),
      );
      if (!match) throw new Error("no matching key package");
      const kp = JSON.parse((await this.store.get(match)) as string) as {
        pub: string;
        init: string;
        hpke: string;
        sig: string;
      };
      const pub = decodeMlsMessage(fromB64(kp.pub), 0)?.[0];
      if (pub?.wireformat !== "mls_key_package")
        throw new Error("bad key package");
      const state = await joinGroup(
        decoded.welcome,
        pub.keyPackage,
        {
          initPrivateKey: fromB64(kp.init),
          hpkePrivateKey: fromB64(kp.hpke),
          signaturePrivateKey: fromB64(kp.sig),
        },
        emptyPskIndex,
        cs,
        undefined,
        undefined,
        this.config(),
      );
      await this.saveGroup(item.threadId, state);
      await this.store.delete(match);
    } catch {
      void this.api.telemetry("WELCOME_FAILED").catch(() => undefined);
    }
  }

  private async applyCommit(item: InboxItem): Promise<void> {
    const state = await this.loadGroup(item.threadId);
    if (!state) return; // Not in this group (yet): a welcome will follow.
    const target = BigInt(item.epoch);
    if (state.groupContext.epoch >= target) return; // Already applied (own commit).
    try {
      if (state.groupContext.epoch !== target - BigInt(1))
        throw new Error("gap");
      await this.refreshDirectory(item.threadId);
      const cs = await this.suite();
      const decoded = decodeMlsMessage(fromB64(item.payload), 0)?.[0];
      if (
        decoded?.wireformat !== "mls_private_message" &&
        decoded?.wireformat !== "mls_public_message"
      )
        throw new Error("not a commit");
      const result = await processMessage(
        decoded,
        state,
        emptyPskIndex,
        acceptAll,
        cs,
      );
      result.consumed.forEach(zeroOutUint8Array);
      if (result.newState.groupActiveState.kind === "removedFromGroup")
        await this.store.delete(`group:${item.threadId}`);
      else await this.saveGroup(item.threadId, result.newState);
    } catch {
      // Unrecoverable for this group: drop it so a peer can re-add this device.
      await this.store.delete(`group:${item.threadId}`);
      void this.api.telemetry("COMMIT_FAILED").catch(() => undefined);
    }
  }

  // -------------------------------------------------------------- messages

  /** Encrypts for the thread's current epoch; the caller retries once on EpochConflict after sync(). */
  encrypt(
    threadId: string,
    text: string,
    clientMsgId: string,
  ): Promise<{ ciphertext: string; epoch: number; deviceId: string }> {
    return this.lock(async () => {
      const identity = this.requireIdentity();
      const state = await this.loadGroup(threadId);
      if (!state) throw new Error("E2EE_NO_GROUP");
      const cs = await this.suite();
      const result = await createApplicationMessage(state, pad(text), cs);
      result.consumed.forEach(zeroOutUint8Array);
      await this.saveGroup(threadId, result.newState);
      // The sender cannot decrypt its own MLS message: keep the plaintext.
      await this.store.set(`own:${clientMsgId}`, text);
      return {
        ciphertext: toB64(
          encodeMlsMessage({
            privateMessage: result.privateMessage,
            wireformat: "mls_private_message",
            version: "mls10",
          }),
        ),
        epoch: Number(state.groupContext.epoch),
        deviceId: identity.deviceId,
      };
    });
  }

  /** Plaintext of an encrypted message, or null when this device cannot read it. */
  decrypt(message: EncryptedMessageLike): Promise<string | null> {
    return this.lock(() => this.decryptUnlocked(message, false));
  }

  private async decryptUnlocked(
    message: EncryptedMessageLike,
    retried: boolean,
  ): Promise<string | null> {
    const cacheKey = `pt:${message.threadId}:${message.id}`;
    const cached = await this.store.get(cacheKey);
    if (cached !== null) return cached;
    if (message.clientMsgId) {
      const own = await this.store.get(`own:${message.clientMsgId}`);
      if (own !== null) {
        await this.store.set(cacheKey, own);
        await this.store.delete(`own:${message.clientMsgId}`);
        return own;
      }
    }
    if (!message.ciphertext || !this.identity?.serverId) return null;
    if (message.senderDeviceId === this.identity.serverId) return null;
    const state = await this.loadGroup(message.threadId);
    const needSync =
      !state ||
      (message.epoch != null &&
        BigInt(message.epoch) > state.groupContext.epoch);
    if (needSync && !retried) {
      await this.syncUnlocked();
      return this.decryptUnlocked(message, true);
    }
    if (!state) {
      void this.api.telemetry("NO_GROUP").catch(() => undefined);
      return null;
    }
    try {
      const cs = await this.suite();
      const decoded = decodeMlsMessage(fromB64(message.ciphertext), 0)?.[0];
      if (decoded?.wireformat !== "mls_private_message")
        throw new Error("not a private message");
      const result = await processPrivateMessage(
        state,
        decoded.privateMessage,
        emptyPskIndex,
        cs,
      );
      if (result.kind !== "applicationMessage")
        throw new Error("not an application message");
      result.consumed.forEach(zeroOutUint8Array);
      await this.saveGroup(message.threadId, result.newState);
      const text = unpad(result.message);
      await this.store.set(cacheKey, text);
      return text;
    } catch {
      void this.api
        .telemetry(
          message.epoch != null &&
            BigInt(message.epoch) < state.groupContext.epoch - BigInt(15)
            ? "EPOCH_MISSING"
            : "BAD_MESSAGE",
        )
        .catch(() => undefined);
      return null;
    }
  }

  // -------------------------------------------------------------- backup (Q-X2 b)

  /**
   * Encrypts this device's decrypted history with a key derived from the
   * member's recovery passphrase and uploads it. The server cannot read it;
   * a forgotten passphrase means the backup is lost.
   */
  backup(passphrase: string): Promise<void> {
    return this.lock(async () => {
      const entries: Record<string, string> = {};
      // Decrypted history plus own sent messages not yet matched to a server id.
      for (const prefix of ["pt:", "own:"])
        for (const key of await this.store.keys(prefix))
          entries[key] = (await this.store.get(key)) ?? "";
      const cs = await this.suite();
      const salt = cs.rng.randomBytes(16);
      const nonce = cs.rng.randomBytes(12);
      const key = await pbkdf2Async(sha256, enc.encode(passphrase), salt, {
        c: BACKUP_ITERATIONS,
        dkLen: 32,
      });
      const ct = gcm(key, nonce).encrypt(enc.encode(JSON.stringify(entries)));
      await this.api.putBackup(
        1,
        toB64(
          enc.encode(
            JSON.stringify({
              v: 1,
              iter: BACKUP_ITERATIONS,
              salt: toB64(salt),
              nonce: toB64(nonce),
              ct: toB64(ct),
            }),
          ),
        ),
      );
    });
  }

  /** Restores history from the backup; false when there is none or the passphrase is wrong. */
  restore(passphrase: string): Promise<boolean> {
    return this.lock(async () => {
      const backup = await this.api.getBackup();
      if (!backup) return false;
      try {
        const box = JSON.parse(dec.decode(fromB64(backup.blob))) as {
          iter: number;
          salt: string;
          nonce: string;
          ct: string;
        };
        const key = await pbkdf2Async(
          sha256,
          enc.encode(passphrase),
          fromB64(box.salt),
          { c: box.iter, dkLen: 32 },
        );
        const plain = gcm(key, fromB64(box.nonce)).decrypt(fromB64(box.ct));
        const entries = JSON.parse(dec.decode(plain)) as Record<string, string>;
        for (const [k, v] of Object.entries(entries))
          if (k.startsWith("pt:") || k.startsWith("own:"))
            await this.store.set(k, v);
        return true;
      } catch {
        return false;
      }
    });
  }

  /** Sign-out / account switch: forget every key and cached message on this device. */
  wipe(): Promise<void> {
    return this.lock(async () => {
      this.identity = undefined;
      this.directory.clear();
      await this.store.clear();
    });
  }
}
