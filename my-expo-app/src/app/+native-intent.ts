import { profileLinkPath } from '@/features/profiles/handleLink';

/** Rewrites incoming app links before routing (expo-router native intent). */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return profileLinkPath(path);
}
