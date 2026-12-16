/** Portfolio link rules; keep in step with nestjs-backend/src/core/text/profile-links.ts. */

/** The URL rules the API applies; the server never fetches the link. */
export function linkProblem(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:")
      return "Use a link that starts with https://.";
    if (parsed.username || parsed.password)
      return "Remove the sign-in part of the link.";
    const host = parsed.hostname;
    if (host === "localhost" || /^[\d.]+$/.test(host) || host.includes(":"))
      return "Use a website address, not an IP address.";
    return url.length > 500 ? "Use a shorter link." : null;
  } catch {
    return "Enter a full link, for example https://…";
  }
}
