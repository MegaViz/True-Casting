import type { CountryCode } from 'libphonenumber-js';
import { router } from 'expo-router';
import { useState } from 'react';

import { otp } from '@/api/account';
import { errorMessage } from '@/api/errors';
import type { AccountType } from '@/api/types';
import { getDeviceId } from '@/auth/device';
import { toE164Phone } from '@/lib/phone';
import { useAuthFlow } from '@/features/auth/flow';

/** Requests an OTP and opens the verify screen. */
export function useOtpRequest() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = useAuthFlow((s) => s.set);

  const request = async (
    digits: string,
    mode: 'signin' | 'signup',
    accountType?: AccountType | null,
    navigate = true,
    country: CountryCode = 'IN'
  ) => {
    setLoading(true);
    setError(null);
    try {
      const result = await otp.request(
        toE164Phone(digits, country),
        await getDeviceId(),
        accountType ?? undefined
      );
      set({
        phone: digits,
        country,
        mode,
        resendAfter: result.resendAfter,
        pendingCode: null,
      });
      if (navigate) router.push('/verify');
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { request, loading, error };
}
