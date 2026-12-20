import { useLocalSearchParams } from 'expo-router';

import { PublicProfileScreen } from '@/features/profiles/screens/PublicProfileScreen';

/** Company profile from the app link https://<domain>/c/<handle>. */
export default function CompanyProfileLink() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  return <PublicProfileScreen kind="company" handle={handle} />;
}
