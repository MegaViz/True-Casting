import { router } from 'expo-router';

import { PhoneAuth } from '@/features/auth/components/PhoneAuth';
import { useAuthFlow } from '@/features/auth/flow';
import { useOtpRequest } from '@/features/auth/hooks/useOtpRequest';

export default function SignIn() {
  const phone = useAuthFlow((s) => s.phone);
  const set = useAuthFlow((s) => s.set);
  const { request, loading, error } = useOtpRequest();
  return (
    <PhoneAuth
      mode="signin"
      initialPhone={phone}
      loading={loading}
      serverError={error}
      onSubmit={(digits, country) => void request(digits, 'signin', null, true, country)}
      onSwitch={() => {
        set({ mode: 'signup', pendingCode: null, unregisteredHint: null });
        router.replace('/sign-up');
      }}
    />
  );
}
