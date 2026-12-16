import { Share } from 'react-native';

import { env } from '@/config/env';
import i18n from '@/i18n';

/** Shares the public listing link (https://<domain>/l/<slug>), which opens the app when installed. */
export function shareListing(listing: { slug: string; title: string }) {
  const domain = env.appLinkDomain ?? 'truecasting.in';
  const url = `https://${domain}/l/${listing.slug}`;
  return Share.share({
    message: i18n.t('{{title}} on True Casting: {{url}}', { title: listing.title, url }),
    url,
  });
}
