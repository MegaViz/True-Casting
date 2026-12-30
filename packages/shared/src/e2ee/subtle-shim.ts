/**
 * Minimal `crypto.subtle` for React Native / Hermes, which has none. ts-mls's
 * pure-JS (noble) provider still routes HKDF through @hpke/core (HMAC) and,
 * once `subtle` exists, signs with WebCrypto Ed25519. Exactly those calls are
 * implemented here with audited noble primitives (HMAC, SHA-2, Ed25519);
 * anything else throws so a new WebCrypto dependency fails loudly.
 * Shared by web and mobile via `@truecasting/shared/e2ee/subtle-shim`.
 */
import { ed25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";

type HashName = "SHA-256" | "SHA-384" | "SHA-512";
const HASHES = { "SHA-256": sha256, "SHA-384": sha384, "SHA-512": sha512 };

interface ShimKey {
  readonly __shim: true;
  readonly kind: "HMAC" | "HKDF" | "Ed25519";
  readonly hash: HashName;
  /** HMAC: key bytes. Ed25519: 32-byte secret or public key. */
  readonly bytes: Uint8Array;
  readonly algorithm: { name: string; hash?: { name: HashName } };
  readonly type: "secret" | "private" | "public";
  readonly extractable: boolean;
  readonly usages: string[];
}

/** RFC 8410 PKCS#8 wrapper for a raw Ed25519 secret (what ts-mls stores from exportKey). */
function ed25519Pkcs8(secret: Uint8Array): Uint8Array {
  return new Uint8Array([
    0x30,
    0x2e,
    0x02,
    0x01,
    0x00,
    0x30,
    0x05,
    0x06,
    0x03,
    0x2b,
    0x65,
    0x70,
    0x04,
    0x22,
    0x04,
    0x20,
    ...secret,
  ]);
}

const edKey = (
  bytes: Uint8Array,
  type: "private" | "public",
  extractable: boolean,
  usages: string[],
): ShimKey => ({
  __shim: true,
  kind: "Ed25519",
  hash: "SHA-512",
  bytes,
  algorithm: { name: "Ed25519" },
  type,
  extractable,
  usages,
});

const algName = (algorithm: unknown): string =>
  typeof algorithm === "string"
    ? algorithm
    : ((algorithm as { name?: string })?.name ?? "");

const buffer = (out: Uint8Array): ArrayBuffer =>
  out.buffer.slice(
    out.byteOffset,
    out.byteOffset + out.byteLength,
  ) as ArrayBuffer;

const toBytes = (data: BufferSource): Uint8Array =>
  data instanceof Uint8Array
    ? data
    : ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data);

const hashName = (algorithm: unknown): HashName => {
  const a = algorithm as { hash?: string | { name?: string }; name?: string };
  const name =
    typeof a === "string"
      ? a
      : typeof a.hash === "string"
        ? a.hash
        : (a.hash?.name ?? a.name);
  if (name !== "SHA-256" && name !== "SHA-384" && name !== "SHA-512")
    throw new Error(`subtle shim: unsupported hash ${String(name)}`);
  return name;
};

const unsupported = (op: string) => () =>
  Promise.reject(new Error(`subtle shim: ${op} is not supported`));

export function createSubtleShim(): SubtleCrypto {
  const shim = {
    async digest(algorithm: AlgorithmIdentifier, data: BufferSource) {
      return buffer(HASHES[hashName(algorithm)](toBytes(data)));
    },
    async importKey(
      format: string,
      keyData: BufferSource,
      algorithm: unknown,
      extractable: boolean,
      usages: string[],
    ): Promise<ShimKey> {
      const name = algName(algorithm);
      const bytes = toBytes(keyData).slice();
      if (name === "Ed25519") {
        if (format === "raw" && bytes.length === 32)
          return edKey(bytes, "public", extractable, usages);
        if (format === "pkcs8" && bytes.length === 48)
          return edKey(bytes.slice(16), "private", extractable, usages);
        throw new Error(`subtle shim: Ed25519 ${format} key`);
      }
      if (format === "raw" && name === "HKDF")
        return {
          __shim: true,
          kind: "HKDF",
          hash: "SHA-256",
          bytes,
          algorithm: { name: "HKDF" },
          type: "secret",
          extractable: false,
          usages,
        };
      if (format !== "raw" || name !== "HMAC")
        throw new Error(`subtle shim: importKey ${format}/${name}`);
      const hash = hashName(algorithm);
      return {
        __shim: true,
        kind: "HMAC",
        hash,
        bytes,
        algorithm: { name: "HMAC", hash: { name: hash } },
        type: "secret",
        extractable,
        usages,
      };
    },
    async generateKey(
      algorithm: unknown,
      extractable: boolean,
      usages: string[],
    ) {
      if (algName(algorithm) !== "Ed25519")
        throw new Error(`subtle shim: generateKey ${algName(algorithm)}`);
      const secret = ed25519.utils.randomSecretKey();
      return {
        privateKey: edKey(secret, "private", extractable, ["sign"]),
        publicKey: edKey(ed25519.getPublicKey(secret), "public", true, [
          "verify",
        ]),
        usages,
      };
    },
    async exportKey(format: string, key: ShimKey) {
      if (key.kind !== "Ed25519" || !key.extractable)
        throw new Error("subtle shim: exportKey");
      if (format === "raw" && key.type === "public") return buffer(key.bytes);
      if (format === "pkcs8" && key.type === "private")
        return buffer(ed25519Pkcs8(key.bytes));
      throw new Error(`subtle shim: exportKey ${format}`);
    },
    async sign(algorithm: unknown, key: ShimKey, data: BufferSource) {
      const name = algName(algorithm);
      if (!key.__shim || name !== key.kind)
        throw new Error("subtle shim: sign");
      if (key.kind === "Ed25519") {
        if (key.type !== "private") throw new Error("subtle shim: sign key");
        return buffer(ed25519.sign(toBytes(data), key.bytes));
      }
      return buffer(hmac(HASHES[key.hash], key.bytes, toBytes(data)));
    },
    async verify(
      algorithm: unknown,
      key: ShimKey,
      signature: BufferSource,
      data: BufferSource,
    ) {
      if (key.kind === "Ed25519")
        return ed25519.verify(toBytes(signature), toBytes(data), key.bytes);
      const expected = new Uint8Array(await shim.sign(algorithm, key, data));
      const given = toBytes(signature);
      if (expected.length !== given.length) return false;
      let diff = 0;
      for (let i = 0; i < given.length; i++)
        diff |= (expected[i] ?? 0) ^ (given[i] ?? 0);
      return diff === 0;
    },
    async deriveBits(
      algorithm: {
        name: string;
        hash: unknown;
        salt: BufferSource;
        info: BufferSource;
      },
      key: ShimKey,
      length: number,
    ) {
      if (algorithm.name !== "HKDF" || key.kind !== "HKDF" || length % 8 !== 0)
        throw new Error("subtle shim: deriveBits");
      return buffer(
        hkdf(
          HASHES[hashName(algorithm)],
          key.bytes,
          toBytes(algorithm.salt),
          toBytes(algorithm.info),
          length / 8,
        ),
      );
    },
    deriveKey: unsupported("deriveKey"),
    encrypt: unsupported("encrypt"),
    decrypt: unsupported("decrypt"),
    wrapKey: unsupported("wrapKey"),
    unwrapKey: unsupported("unwrapKey"),
  };
  return shim as unknown as SubtleCrypto;
}

/** Installs the shim when the runtime has no `crypto.subtle` (Hermes). No-op elsewhere. */
export function installSubtleShim(): void {
  const g = globalThis as { crypto?: { subtle?: SubtleCrypto } };
  if (!g.crypto) throw new Error("crypto.getRandomValues is required");
  if (g.crypto.subtle) return;
  Object.defineProperty(g.crypto, "subtle", {
    value: createSubtleShim(),
    configurable: true,
  });
}
