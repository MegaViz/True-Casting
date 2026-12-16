/**
 * CDN-friendly caching for /api/v1/public/* responses: strong ETag over the
 * JSON body, `304 Not Modified` on a matching If-None-Match.
 */
import { sha256Hex } from "../../core/crypto/hmac";
import type { HttpReply, HttpRequest } from "./http-adapter";

export function sendPublicCached<T>(
  req: HttpRequest,
  reply: HttpReply,
  body: T,
  options: { maxAge?: number; sMaxAge?: number } = {},
): T | undefined {
  let json: string;
  try {
    json = JSON.stringify(body);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    json = JSON.stringify(body, (_k, value) =>
      typeof value === "bigint" ? value.toString() : value,
    );
  }
  const etag = `"${sha256Hex(json).slice(0, 32)}"`;
  reply.header("ETag", etag);
  reply.header(
    "Cache-Control",
    `public, max-age=${options.maxAge ?? 60}, s-maxage=${options.sMaxAge ?? 300}, stale-while-revalidate=600`,
  );
  reply.header("Vary", "Accept-Language");
  if (req.headers["if-none-match"] === etag) {
    reply.status(304);
    return undefined;
  }
  // Reuse the serialized JSON so Fastify does not stringify `body` a second time.
  reply.type("application/json; charset=utf-8");
  (reply as { serializer?: (fn: (p: unknown) => string) => void }).serializer?.(
    (payload) => payload as string,
  );
  return json as unknown as T;
}
