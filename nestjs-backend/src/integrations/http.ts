/** JSON over HTTPS for every provider adapter: 10 s timeout, no logging. */
// biome-ignore lint/suspicious/noExplicitAny: provider bodies are untyped; callers check the fields they use
export type ProviderJson = any;

export interface HttpResult {
  status: number;
  ok: boolean;
  body: ProviderJson;
  headers: Headers;
}

export async function httpJson(
  url: string,
  init: RequestInit = {},
): Promise<HttpResult> {
  const response = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // A non-JSON body is a provider failure; callers look at the status.
  }
  return {
    status: response.status,
    ok: response.ok,
    body,
    headers: response.headers,
  };
}
