import * as WebBrowser from 'expo-web-browser';

import { queryClient } from '@/api/queryClient';
import { keys } from '@/api/keys';
import type { AppConfig } from '@/api/types';

const DEFAULT_WEBSITE = 'https://truecasting.in';

function website(): string {
  const config = queryClient.getQueryData<AppConfig>(keys.appConfig);
  return (config?.links.website ?? DEFAULT_WEBSITE).replace(/\/+$/, '');
}

export type WebPage =
  | 'terms'
  | 'privacy'
  | 'community-guidelines'
  | 'safety'
  | 'faq'
  | 'contact'
  | 'guardians'
  | 'pricing'
  | `company/listings/${string}`
  | 'company/wallet/buy';

/** Opens a page of the True Casting website in the in-app browser. */
export function openWebPage(page: WebPage) {
  return WebBrowser.openBrowserAsync(`${website()}/${page}`);
}

export function openUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return WebBrowser.openBrowserAsync(parsed.href);
  }
}

export function supportEmail(): string {
  const config = queryClient.getQueryData<AppConfig>(keys.appConfig);
  return config?.support.email ?? 'support@truecasting.in';
}
