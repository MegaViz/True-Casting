import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { mfaAuth } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { getDeviceId } from '@/auth/device';
import { completeSignIn } from '@/auth/session';
import { ShieldCheck } from '@/components/icons';
import {
  AppText,
  Button,
  FadeInView,
  Header,
  InlineError,
  Screen,
  ScrollBody,
  TextField,
} from '@/components/ui';
import { OtpBoxes } from '@/features/auth/OtpBoxes';
import { useAuthFlow } from '@/features/auth/flow';
import { colors, fonts } from '@/theme';

const LENGTH = 6;

/** Second step of a sign-in: authenticator or emailed code, or a recovery code. */
export default function TwoFactor() {
  const { t } = useTranslation();
  const challenge = useAuthFlow((s) => s.challenge);
  const set = useAuthFlow((s) => s.set);
  const [mode, setMode] = useState<'code' | 'recovery'>('code');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(challenge?.resendAfter ?? 0);
  const [hint, setHint] = useState(challenge?.emailHint);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  if (!challenge) return <Redirect href="/sign-in" />;
  const email = challenge.method === 'EMAIL';

  const startOver = () => {
    set({ challenge: null });
    router.back();
  };

  const verify = async (value = code) => {
    if (mode === 'code' && value.length < LENGTH) {
      setError(t('Enter all 6 digits to continue.'));
      return;
    }
    if (mode === 'recovery' && recovery.trim().length < 8) {
      setError(t('Enter one of your recovery codes.'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await mfaAuth.verify({
        mfaToken: challenge.mfaToken,
        deviceId: await getDeviceId(),
        ...(mode === 'code' ? { code: value } : { recoveryCode: recovery.trim() }),
      });
      set({ challenge: null });
      await completeSignIn(session);
      // The root guard routes to onboarding or home for this role.
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
      if (hasCode(e, 'MFA_TOKEN_INVALID')) {
        set({ challenge: null });
        router.back();
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setSending(true);
    setError(null);
    try {
      const result = await mfaAuth.sendEmail(challenge.mfaToken);
      setResendIn(result.resendAfter);
      setHint(result.emailHint);
      setCode('');
    } catch (e) {
      setError(errorMessage(e));
      if (hasCode(e, 'MFA_TOKEN_INVALID')) startOver();
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen>
      <Header back />
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, gap: 16 }}>
        <FadeInView distance={10} style={{ gap: 10 }}>
          <View style={styles.badge}>
            <ShieldCheck size={24} color={colors.primary} />
          </View>
          <AppText style={styles.title}>{t('Two-factor verification')}</AppText>
        </FadeInView>
        {mode === 'code' ? (
          <FadeInView delay={70} distance={10} style={{ gap: 14 }}>
            <AppText style={{ color: colors.textSecondary }}>
              {email
                ? t('Enter the 6-digit code we emailed to {{email}}.', { email: hint ?? '' })
                : t('Enter the 6-digit code from your authenticator app.')}
            </AppText>
            <OtpBoxes
              value={code}
              onChange={(value) => {
                setError(null);
                setCode(value);
                if (value.length === LENGTH) void verify(value);
              }}
              error={Boolean(error)}
              accessibilityLabel={t('Verification code')}
            />
          </FadeInView>
        ) : (
          <TextField
            label={t('One of your recovery codes')}
            required
            value={recovery}
            onChangeText={(text) => {
              setError(null);
              setRecovery(text);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            placeholder="XXXX-XXXX-XXXX-XXXX"
          />
        )}
        <InlineError message={error} />
        <Button label={t('Verify')} arrow onPress={() => void verify()} loading={loading} />
        <View style={{ gap: 14 }}>
          {email && mode === 'code' ? (
            <AppText
              accessibilityRole="button"
              style={{
                color: resendIn > 0 ? colors.textSecondary : colors.primary,
                fontFamily: fonts.medium,
              }}
              onPress={() => {
                if (resendIn <= 0 && !sending) void resend();
              }}>
              {resendIn > 0
                ? t('Send a new code in {{seconds}}s', { seconds: resendIn })
                : t('Send a new code')}
            </AppText>
          ) : null}
          <AppText
            accessibilityRole="button"
            style={{ color: colors.primary, fontFamily: fonts.semibold }}
            onPress={() => {
              setMode(mode === 'code' ? 'recovery' : 'code');
              setError(null);
            }}>
            {mode === 'code' ? t('Use a recovery code') : t('Use my code instead')}
          </AppText>
          <AppText
            accessibilityRole="button"
            style={{ color: colors.textSecondary }}
            onPress={startOver}>
            {t('Start over')}
          </AppText>
        </View>
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    letterSpacing: -0.5,
    color: colors.ink,
  },
});
