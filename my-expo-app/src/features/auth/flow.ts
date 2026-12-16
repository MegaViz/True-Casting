import type { CountryCode } from 'libphonenumber-js';
import { create } from 'zustand';

import type { AccountType, MfaChallenge } from '@/api/types';
import { formatNationalPhone } from '@/lib/phone';

/** In-memory state of the sign-in / sign-up flow (phone never goes into a URL). */
interface AuthFlowState {
  mode: 'signin' | 'signup';
  accountType: AccountType | null;
  country: CountryCode;
  /** National digits without country code. */
  phone: string;
  consented: boolean;
  resendAfter: number;
  /** Code kept for the sign-in → "new number" → create account retry (valid server-side). */
  pendingCode: string | null;
  pendingGoogle: { token: string; at: number } | null;
  /** Shown on sign-up when sign-in redirected an unregistered phone or Google account. */
  unregisteredHint: 'phone' | 'google' | null;
  /** Second step of a sign-in. Memory only: never a query, never on disk (T8). */
  challenge: MfaChallenge | null;
  set: (patch: Partial<Omit<AuthFlowState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const initial = {
  mode: 'signin' as const,
  accountType: null,
  country: 'IN' as CountryCode,
  phone: '',
  consented: false,
  resendAfter: 30,
  pendingCode: null,
  pendingGoogle: null,
  unregisteredHint: null as 'phone' | 'google' | null,
  challenge: null as MfaChallenge | null,
};

export const useAuthFlow = create<AuthFlowState>((set) => ({
  ...initial,
  set: (patch) => set(patch),
  reset: () => set(initial),
}));

export function formatPhone(digits: string, country: CountryCode = 'IN') {
  return formatNationalPhone(digits, country);
}
