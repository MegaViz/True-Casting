/**
 * Maps API deep links (`truecasting://…`, notification `deepLink`) and app
 * links (`https://<domain>/l/<slug>`) to in-app routes for the member's role.
 */
import type { Href } from 'expo-router';
import type { AccountType } from '@/api/types';

// Any app or website can open truecasting://, so only well-formed ids reach a route.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function routeForDeepLink(
  link: string | null | undefined,
  accountType: AccountType | null
): Href {
  const fallback = '/notifications';
  if (!link) return fallback;
  const match = /^truecasting:\/\/(.+)$/.exec(link);
  if (!match?.[1]) return fallback;
  const [section, rawId] = match[1].split('/');
  const id = rawId && UUID.test(rawId) ? rawId : undefined;
  const company = accountType === 'COMPANY';
  switch (section) {
    case 'invitations':
      return company ? '/company/listings' : '/applications';
    case 'applications':
      if (!id) return company ? '/company/listings' : '/applications';
      return company ? `/company/application/${id}` : `/application/${id}`;
    case 'listings':
      if (!id) return company ? '/company/listings' : '/home';
      return company ? `/company/listing/${id}` : `/listing/${id}`;
    case 'chat':
      return id ? `/chat/${id}` : company ? '/company/chats' : '/chats';
    case 'credits':
    case 'billing':
      return company ? '/company/wallet' : fallback;
    case 'company':
      return company
        ? rawId === 'team'
          ? '/company/team'
          : '/onboarding/company/verification'
        : fallback;
    case 'support':
      return id ? `/support/${id}` : '/support';
    case 'profile':
      return company ? '/company/profile' : '/profile';
    default:
      return fallback;
  }
}

/** Slug from `https://truecasting.in/l/<slug>` (or the staging domain). */
export function slugFromAppLink(url: string, domain: string | null): string | null {
  if (!domain) return null;
  const match = /^https?:\/\/([^/]+)\/l\/([A-Za-z0-9-]+)\/?(?:[?#].*)?$/.exec(url);
  if (!match || match[1] !== domain) return null;
  return match[2] ?? null;
}
