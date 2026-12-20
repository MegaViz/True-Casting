import { Trash2 } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { otp, useGoogleConfig, useMe, useRequestDeletion } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { getDeviceId } from '@/auth/device';
import { endSessionLocally, useSession } from '@/auth/session';
import { HeroCard } from '@/components/onboarding/HeroCard';
import {
  AppText,
  Button,
  Footer,
  Header,
  InlineError,
  NoteBox,
  Screen,
  ScrollBody,
  TextField,
} from '@/components/ui';
import { OtpBoxes } from '@/features/auth/OtpBoxes';
import { googleClientId, requestGoogleToken } from '@/features/auth/google';
import { useReauth } from '@/features/security/useReauth';
import { longDate } from '@/lib/format';
import { colors } from '@/theme';

type Proof =
  { otpCode: string } | { googleIdToken: string } | { password: string } | Record<string, never>;

/**
 * Account deletion (store requirement): 7-day grace period, cancel by signing
 * in again. The member confirms with what the account has: an SMS code, a
 * password or Google. With two-factor on (`deletionFactor` REAUTH) they
 * re-authenticate instead and send no factor.
 */
export default function DeleteAccount() {
  const { t } = useTranslation();
  const phone = useSession((s) => s.user?.phone ?? null);
  const googleConfig = useGoogleConfig();
  const me = useMe();
  const clientId = googleClientId(googleConfig.data);
  const remove = useRequestDeletion();
  const { run, sheet } = useReauth();
  const factor = me.data?.deletionFactor;
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    if (!phone)
      return setError(t('No phone number on this account. Contact support to delete it.'));
    setSending(true);
    setError(null);
    try {
      await otp.request(phone, await getDeviceId());
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const schedule = async (proof: Proof) => {
    setError(null);
    try {
      const submit = () => remove.mutateAsync(proof);
      const { scheduledFor } = await (factor === 'REAUTH' ? run(submit) : submit());
      await endSessionLocally(
        t('Your account will be deleted on {{date}}. Sign in before then to keep it.', {
          date: longDate(scheduledFor),
        })
      );
    } catch (e) {
      setCode('');
      // Cancelling the re-authentication sheet is not an error worth showing.
      if (!hasCode(e, 'REAUTH_REQUIRED')) setError(errorMessage(e));
    }
  };

  const confirmWithGoogle = async () => {
    if (!clientId) return;
    setSending(true);
    setError(null);
    try {
      const token = await requestGoogleToken(clientId);
      if (token) await schedule({ googleIdToken: token });
    } catch (e) {
      setError(errorMessage(e, t('Google sign-in failed. Please try again.')));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen>
      <Header title={t('Delete account')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 8, gap: 18 }}>
        <HeroCard icon={Trash2} eyebrow={t('Account')} title={t('Delete your account?')} />
        <NoteBox tone="beige">
          <AppText style={{ color: colors.textSecondary, lineHeight: 22 }}>
            {t(
              'Your profile, applications, chats and media are deleted after a 7-day grace period. Sign in again within 7 days to cancel. Invoices are kept as required by tax law.'
            )}
          </AppText>
        </NoteBox>
        {factor === 'REAUTH' ? (
          <AppText style={{ color: colors.textSecondary }}>
            {t('You will be asked to confirm with your password or code and your second factor.')}
          </AppText>
        ) : null}
        {factor === 'PASSWORD' ? (
          <TextField
            label={t('Password')}
            required
            value={password}
            onChangeText={(text) => {
              setError(null);
              setPassword(text);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
          />
        ) : null}
        {sent && factor !== 'REAUTH' && factor !== 'PASSWORD' ? (
          <View style={{ gap: 12 }}>
            <AppText>{t('Enter the code we sent to your phone.')}</AppText>
            <OtpBoxes
              value={code}
              onChange={setCode}
              accessibilityLabel={t('Verification code')}
              error={Boolean(error)}
            />
          </View>
        ) : null}
        <InlineError message={error} />
      </ScrollBody>
      <Footer>
        {factor === 'REAUTH' ? (
          <Button
            label={t('Delete my account')}
            loading={remove.isPending}
            onPress={() => void schedule({})}
          />
        ) : factor === 'PASSWORD' ? (
          <Button
            label={t('Delete my account')}
            loading={remove.isPending}
            onPress={() => {
              if (!password) setError(t('Enter your password.'));
              else void schedule({ password });
            }}
          />
        ) : sent ? (
          <Button
            label={t('Delete my account')}
            loading={remove.isPending}
            onPress={() => {
              if (code.length !== 6) setError(t('Enter all 6 digits to continue.'));
              else void schedule({ otpCode: code });
            }}
          />
        ) : !phone && clientId && factor === 'GOOGLE' ? (
          <Button
            label={t('Confirm deletion with Google')}
            loading={sending || remove.isPending}
            onPress={() => void confirmWithGoogle()}
          />
        ) : (
          <Button
            label={t('Send verification code')}
            loading={sending}
            onPress={() => void sendCode()}
          />
        )}
      </Footer>
      {sheet}
    </Screen>
  );
}
