/**
 * App links for public profiles: https://<domain>/@handle opens the
 * `/u/[handle]` screen (a route folder cannot start with `@`); `/c/<handle>`
 * maps one to one. Other paths pass through unchanged.
 */
export function profileLinkPath(path: string): string {
  let pathname: string;
  try {
    pathname = new URL(path, 'https://app.invalid').pathname;
  } catch {
    return path;
  }
  const match = /^\/(?:@|%40)([A-Za-z0-9._]{3,30})\/?$/.exec(pathname);
  return match?.[1] ? `/u/${match[1].toLowerCase()}` : path;
}

/** Public web URL of a profile, for the share sheet. */
export function profileWebUrl(origin: string, kind: 'talent' | 'company', handle: string): string {
  return `${origin.replace(/\/+$/, '')}${kind === 'talent' ? `/@${handle}` : `/c/${handle}`}`;
}
