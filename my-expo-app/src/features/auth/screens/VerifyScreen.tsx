import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { disclosureVersion, otp, useCatalog } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { getDeviceId } from '@/auth/device';
import { Clock, Pencil, ShieldCheck } from '@/components/icons';
import {
  AppText,
  Button,
  FadeInView,
  Header,
  InlineError,
  NoteBox,
  ScalePressable,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { OtpBoxes } from '@/components/ui/OtpBoxes';
import { finishFirstFactor } from '@/features/auth/services/firstFactor';
import { formatPhone, useAuthFlow } from '@/features/auth/flow';
import { useOtpRequest } from '@/features/auth/hooks/useOtpRequest';
import { getCountryOption, toE164Phone } from '@/lib/phone';
import { colors, fonts } from '@/theme';

const LENGTH = 6;

/** Figma frame 4: verify your number. */
export default function VerifyOtp() {
  const { t } = useTranslation();
  const flow = useAuthFlow();
  const catalog = useCatalog();
  const resend = useOtpRequest();
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(flow.resendAfter);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  if (!flow.phone) return <Redirect href="/sign-in" />;

  const verify = async (value = code) => {
    if (value.length < LENGTH) {
      setError(t('Enter all 6 digits to continue.'));
      return;
    }
    setLoading(true);
    setError(null);
    const signup = flow.mode === 'signup';
    try {
      const payload = await otp.verify({
        phone: toE164Phone(flow.phone, flow.country),
        code: value,
        deviceId: await getDeviceId(),
        ...(signup
          ? {
              // A registered number must not be signed in silently from Create account.
              intent: 'SIGNUP' as const,
              consents: {
                termsVersion: String(disclosureVersion(catalog.data, 'TERMS')),
                privacyVersion: String(disclosureVersion(catalog.data, 'PRIVACY')),
              },
            }
          : {}),
      });
      // A member with two-factor on gets a challenge: keep it in memory, never as a session.
      const outcome = await finishFirstFactor(payload);
      if (outcome === 'session') flow.reset();
      // The root guard routes to onboarding or home for this role.
    } catch (e) {
      if (hasCode(e, 'NEW_MEMBER_ACCOUNT_TYPE_REQUIRED', 'CONSENT_REQUIRED')) {
        if (flow.mode === 'signup') {
          // Terms were accepted on the sign-up screen; the same code stays valid for the role step.
          flow.set({ pendingCode: value, unregisteredHint: null });
          router.push('/role');
        } else {
          // Sign-in with an unregistered number: send the person to Create Your Account.
          flow.set({ mode: 'signup', pendingCode: null, unregisteredHint: 'phone' });
          router.replace('/sign-up');
        }
      } else if (hasCode(e, 'ALREADY_REGISTERED')) {
        // The code was used up: switch to sign-in so "Resend code" signs in to the existing account.
        flow.set({ mode: 'signin', pendingCode: null });
        setCode('');
        setSeconds(0);
        setError(t('This number is already registered. Tap Resend code to sign in instead.'));
      } else {
        setError(errorMessage(e));
        if (hasCode(e, 'OTP_TOO_MANY_ATTEMPTS')) setCode('');
      }
    } finally {
      setLoading(false);
    }
  };

  const onChange = (value: string) => {
    setError(null);
    setCode(value);
    if (value.length === LENGTH) void verify(value);
  };

  const resendCode = async () => {
    const ok = await resend.request(flow.phone, flow.mode, flow.accountType, false, flow.country);
    if (ok) {
      setSeconds(useAuthFlow.getState().resendAfter);
      setCode('');
    }
  };

  return (
    <Screen>
      <Header back />
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12 }}>
        <FadeInView distance={10}>
          <AppText style={styles.title}>{t('Verify your number')}</AppText>
          <AppText style={styles.sub}>{t('We sent a 6-digit verification code to')}</AppText>
          <View style={styles.phoneRow}>
            <AppText style={{ fontSize: 15.5, fontFamily: fonts.semibold, color: colors.ink }}>
              {getCountryOption(flow.country).dialCode} {formatPhone(flow.phone, flow.country)}
            </AppText>
            <ScalePressable
              style={styles.edit}
              onPress={() => router.back()}
              hitSlop={8}
              scaleTo={0.94}
              accessibilityRole="button"
              accessibilityLabel={t('Edit phone number')}>
              <AppText style={styles.editText}>{t('Edit')}</AppText>
              <Pencil size={13} color={colors.primary} />
            </ScalePressable>
          </View>
        </FadeInView>

        <FadeInView delay={80} distance={10} style={{ marginTop: 26 }}>
          <OtpBoxes
            value={code}
            onChange={onChange}
            error={Boolean(error)}
            accessibilityLabel={t('Verification code')}
          />
        </FadeInView>
        <InlineError message={error ?? resend.error} />

        <View style={styles.resend}>
          <Clock size={16} color={colors.textSecondary} />
          {seconds > 0 ? (
            <AppText style={{ color: colors.textSecondary, fontSize: 13.5 }}>
              {t('Resend in')}{' '}
              <AppText style={{ fontFamily: fonts.bold, fontSize: 13.5, color: colors.ink }}>
                00:{String(seconds).padStart(2, '0')}
              </AppText>
            </AppText>
          ) : (
            <AppText
              accessibilityRole="button"
              style={{ color: colors.primary, fontFamily: fonts.semibold, fontSize: 13.5 }}
              onPress={() => void resendCode()}>
              {resend.loading ? t('Sending…') : t('Resend code')}
            </AppText>
          )}
        </View>

        <NoteBox tone="beige" style={styles.warn}>
          <ShieldCheck size={19} color={colors.primary} />
          <AppText style={{ flex: 1, color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>
            {t(
              'Never share your verification code with anyone. True Casting will never call to ask for this code.'
            )}
          </AppText>
        </NoteBox>

        <Button
          label={t('Verify & Continue')}
          arrow
          loading={loading}
          onPress={() => void verify()}
          style={{ marginTop: 24 }}
        />
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.displayBold, fontSize: 27, letterSpacing: -0.5, color: colors.ink },
  sub: { color: colors.textSecondary, fontSize: 14.5, marginTop: 10 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  edit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  editText: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
  resend: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20 },
  warn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 24,
  },
});
