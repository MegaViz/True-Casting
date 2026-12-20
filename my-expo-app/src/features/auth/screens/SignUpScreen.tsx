import { router } from 'expo-router';

import { PhoneAuth } from '@/features/auth/components/PhoneAuth';
import { useAuthFlow } from '@/features/auth/flow';
import { useOtpRequest } from '@/features/auth/hooks/useOtpRequest';

/** Figma "Create Your Account": phone, terms checkbox, Send OTP. Role comes after the code. */
export default function SignUp() {
  const phone = useAuthFlow((s) => s.phone);
  const set = useAuthFlow((s) => s.set);
  const { request, loading, error } = useOtpRequest();
  return (
    <PhoneAuth
      mode="signup"
      initialPhone={phone}
      loading={loading}
      serverError={error}
      onSubmit={(digits, country) => {
        set({ consented: true });
        void request(digits, 'signup', null, true, country);
      }}
      onSwitch={() => {
        set({ mode: 'signin', pendingCode: null, unregisteredHint: null });
        router.replace('/sign-in');
      }}
    />
  );
}
