import { router } from 'expo-router';

import { isMfaChallenge, type SignInResult } from '@/api/types';
import { completeSignIn } from '@/auth/session';
import { useAuthFlow } from '@/features/auth/flow';

/**
 * Every first factor (phone code, Google, email + password) ends here. A
 * session is stored; a 2FA challenge goes to the two-factor screen and is kept
 * in memory only. `completeSignIn` therefore only ever receives a session.
 */
export async function finishFirstFactor(result: SignInResult): Promise<'session' | 'challenge'> {
  if (isMfaChallenge(result)) {
    useAuthFlow.getState().set({ challenge: result });
    router.push('/two-factor');
    return 'challenge';
  }
  await completeSignIn(result);
  return 'session';
}
