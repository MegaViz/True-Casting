/** Verifies Google ID tokens against Google's published signing keys. */
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { GoogleVerifier } from "../../core/adapters/adapters";
import { httpJson } from "../http";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

type Jwk = import("node:crypto").webcrypto.JsonWebKey & { kid?: string };

export function createGoogleVerifier(clientIds: string[]): GoogleVerifier {
  let keys: Jwk[] = [];
  let freshUntil = 0;

  async function refresh(): Promise<void> {
    const response = await httpJson(JWKS_URL);
    if (!response.ok || !Array.isArray(response.body?.keys))
      throw new Error("Google signing keys are unavailable");
    keys = response.body.keys as Jwk[];
    const maxAge = /max-age=(\d+)/.exec(
      response.headers.get("cache-control") ?? "",
    )?.[1];
    freshUntil = Date.now() + Number(maxAge ?? 300) * 1000;
  }

  async function keyFor(kid: string): Promise<crypto.KeyObject | null> {
    const cached = Date.now() < freshUntil;
    if (!cached) await refresh();
    let jwk = keys.find((key) => key.kid === kid);
    if (!jwk && cached) {
      await refresh();
      jwk = keys.find((key) => key.kid === kid);
    }
    return jwk ? crypto.createPublicKey({ key: jwk, format: "jwk" }) : null;
  }

  return {
    enabled: clientIds.length > 0,
    webClientId: clientIds[0] ?? null,
    verify: async (token) => {
      if (clientIds.length === 0) return null;
      try {
        const kid = jwt.decode(token, { complete: true })?.header.kid;
        const key = kid ? await keyFor(kid) : null;
        if (!key) return null;
        const claims = jwt.verify(token, key, {
          algorithms: ["RS256"],
          audience: clientIds as [string, ...string[]],
          issuer: ["https://accounts.google.com", "accounts.google.com"],
          maxAge: "5m",
        }) as jwt.JwtPayload;
        if (!claims.sub || !claims.email || claims.email_verified !== true)
          return null;
        return {
          subject: claims.sub,
          email: String(claims.email),
          firstName: String(claims.given_name ?? "").slice(0, 100),
          lastName: String(claims.family_name ?? "").slice(0, 100),
        };
      } catch {
        return null;
      }
    },
  };
}
