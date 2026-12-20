import { useLocalSearchParams } from 'expo-router';

import { PublicProfileScreen } from '@/features/profiles/screens/PublicProfileScreen';

/** Talent profile; https://<domain>/@handle arrives here through +native-intent. */
export default function TalentProfileLink() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  return <PublicProfileScreen kind="talent" handle={handle} />;
}
