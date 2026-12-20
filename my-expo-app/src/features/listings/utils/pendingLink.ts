import { prefs } from '@/lib/storage';

const KEY = 'link.pendingListing';

/** A listing opened from an app link before sign-in; opened again after onboarding. */
export function setPendingListing(id: string) {
  prefs.setString(KEY, id);
}

export function takePendingListing(): string | null {
  const id = prefs.getString(KEY);
  if (id) prefs.remove(KEY);
  return id;
}
