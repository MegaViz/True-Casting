import { Share } from 'react-native';

import { env } from '@/config/env';
import i18n from '@/i18n';
import { profileWebUrl } from '@/features/profiles/handleLink';

/** Shares the public profile link (https://<domain>/@handle or /c/handle), which opens the app when installed. */
export function shareProfile(kind: 'talent' | 'company', handle: string) {
  const url = profileWebUrl(`https://${env.appLinkDomain ?? 'truecasting.in'}`, kind, handle);
  return Share.share({ message: i18n.t('My profile on True Casting: {{url}}', { url }), url });
}
