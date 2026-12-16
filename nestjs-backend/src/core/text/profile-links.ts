/** Portfolio and past-brand links: pure rules. The server never fetches a link. */
import { isIP } from "node:net";

export type ProfileLinkType = "PDF" | "SHOWREEL" | "PORTFOLIO";

const VIDEO_HOSTS = ["youtube.com", "youtu.be", "vimeo.com"];
const YOUTUBE_HOSTS = ["youtube.com", "youtu.be"];

const onHost = (hostname: string, hosts: string[]) =>
  hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));

/** https, no credentials, and a real domain name (no IP address, no localhost). */
export function isProfileLink(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.replace(/^\[|\]$|\.$/g, "");
  return (
    parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    isIP(host) === 0 &&
    host.includes(".") &&
    !host.endsWith(".localhost")
  );
}

export function profileLinkType(url: string): ProfileLinkType {
  const parsed = new URL(url);
  if (parsed.pathname.toLowerCase().endsWith(".pdf")) return "PDF";
  return onHost(parsed.hostname, VIDEO_HOSTS) ? "SHOWREEL" : "PORTFOLIO";
}

export function defaultLinkLabel(url: string): string {
  return onHost(new URL(url).hostname, YOUTUBE_HOSTS)
    ? "YouTube portfolio"
    : "Portfolio link";
}
