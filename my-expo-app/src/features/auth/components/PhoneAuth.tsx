import type { CountryCode } from 'libphonenumber-js';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { googleSignIn, useAppConfig, useGoogleConfig } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { getDeviceId } from '@/auth/device';
import { WaveHeader } from '@/features/auth/components/WaveHeader';
import { ChevronDown } from '@/components/icons';
import {
  AppText,
  Button,
  Checkbox,
  FadeInView,
  FieldError,
  NoteBox,
  ScalePressable,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { CountryCodeSheet } from '@/components/ui/CountryCodeSheet';
import { openWebPage } from '@/lib/links';
import {
  formatNationalPhone,
  getCountryOption,
  sanitizeNationalDigits,
  validatePhone,
} from '@/lib/phone';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { colors, fonts, radius, useScale } from '@/theme';
import { finishFirstFactor } from '@/features/auth/services/firstFactor';
import { useAuthFlow } from '@/features/auth/flow';
import { freshGoogleToken, googleClientId, requestGoogleToken } from '@/auth/google';

/** Figma frames 2–3: phone sign-in / create account (India +91 default + international). */
export function PhoneAuth({
  mode,
  initialPhone,
  loading,
  serverError,
  onSubmit,
  onSwitch,
}: {
  mode: 'signin' | 'signup';
  initialPhone: string;
  loading: boolean;
  serverError: string | null;
  onSubmit: (digits: string, country: CountryCode) => void;
  onSwitch: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const s = useScale();
  const flowCountry = useAuthFlow((st) => st.country);
  const unregisteredHint = useAuthFlow((st) => st.unregisteredHint);
  const appConfig = useAppConfig();
  const phoneLogin = appConfig.data?.featureFlags.phoneLogin !== false;
  const headingSize = { fontSize: s(24), lineHeight: s(30) };
  const [country, setCountry] = useState<CountryCode>(flowCountry);
  const [digits, setDigits] = useState(initialPhone);
  const [focused, setFocused] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const googleConfig = useGoogleConfig();
  const clientId = googleClientId(googleConfig.data);

  const selectedCountry = getCountryOption(country);
  const form = useFieldErrors(
    {
      phone: {
        label: 'Phone number',
        required: true,
        rules: [(v: string) => validatePhone(v, country) ?? undefined],
      },
    },
    { phone: digits }
  );

  const submit = () => {
    if (googleBusy || loading) return;
    if (!form.validate()) return;
    if (mode === 'signup' && !agreed) {
      setError(t('Please accept the Terms & Conditions and Privacy Policy.'));
      return;
    }
    setError('');
    useAuthFlow.getState().set({ pendingGoogle: null, unregisteredHint: null });
    onSubmit(digits, country);
  };

  const continueWithGoogle = async () => {
    if (!clientId || googleBusy || loading) return;
    if (mode === 'signup' && !agreed) {
      setError(t('Please accept the Terms & Conditions and Privacy Policy.'));
      return;
    }
    setGoogleBusy(true);
    setError('');
    const flow = useAuthFlow.getState();
    try {
      const fresh = freshGoogleToken(flow.pendingGoogle);
      const token = fresh ?? (await requestGoogleToken(clientId));
      if (!token) return;
      const pendingGoogle = {
        token,
        at: fresh && flow.pendingGoogle ? flow.pendingGoogle.at : Date.now(),
      };
      try {
        const session = await googleSignIn({ idToken: token, deviceId: await getDeviceId() });
        // With two-factor on this is a challenge: finishFirstFactor routes to the code screen.
        const outcome = await finishFirstFactor(session);
        if (outcome === 'session') flow.reset();
      } catch (e) {
        if (!hasCode(e, 'NEW_MEMBER_ACCOUNT_TYPE_REQUIRED', 'CONSENT_REQUIRED')) throw e;
        flow.set({
          pendingGoogle,
          pendingCode: null,
          consented: mode === 'signup',
          unregisteredHint: mode === 'signin' ? 'google' : null,
        });
        router.push(mode === 'signup' ? '/role' : '/sign-up');
      }
    } catch (e) {
      flow.set({ pendingGoogle: null });
      setError(errorMessage(e, t('Google sign-in failed. Please try again.')));
    } finally {
      setGoogleBusy(false);
    }
  };

  const shownError = error || serverError;

  return (
    <Screen edgesTop={false}>
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 0, flexGrow: 1 }} bounces={false}>
        <WaveHeader>
          {mode === 'signin' ? (
            <AppText style={[styles.heading, headingSize]}>
              {t('Welcome to')}{' '}
              <AppText style={[styles.heading, headingSize, { color: colors.primary }]}>
                True{' '}
              </AppText>
              Casting
            </AppText>
          ) : (
            <AppText style={[styles.heading, headingSize]}>{t('Create Your Account')}</AppText>
          )}
          <AppText style={styles.sub}>
            {mode === 'signin'
              ? t('And discover collaborations that fit your creative vibe.')
              : t('Join True Casting and discover collaborations that fit your vibe.')}
          </AppText>
        </WaveHeader>

        <FadeInView delay={90} distance={10} style={styles.form}>
          {mode === 'signup' && unregisteredHint ? (
            <NoteBox tone="spotlight" style={{ marginBottom: 16 }}>
              <AppText style={{ color: colors.spotlightInk, fontSize: 13.5, lineHeight: 20 }}>
                {unregisteredHint === 'google'
                  ? t(
                      'This Google account has no True Casting account yet. Accept the terms below to continue.'
                    )
                  : t(
                      'This number is not registered yet. Accept the terms below to create an account.'
                    )}
              </AppText>
            </NoteBox>
          ) : null}

          {phoneLogin ? (
            <>
              <AppText style={styles.label}>
                {t('Phone number')}
                <AppText style={{ color: colors.primary }}> *</AppText>
              </AppText>
              <View
                style={[
                  styles.phoneBox,
                  focused && styles.phoneBoxFocused,
                  shownError || form.errors.phone ? styles.phoneBoxError : null,
                ]}>
                <ScalePressable
                  style={styles.code}
                  scaleTo={0.95}
                  onPress={() => setPickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('Country code {{name}} {{dial}}', {
                    name: selectedCountry.name,
                    dial: selectedCountry.dialCode,
                  })}>
                  <AppText style={{ fontSize: 20 }}>{selectedCountry.flag}</AppText>
                  <AppText style={styles.dial}>{selectedCountry.dialCode}</AppText>
                  <ChevronDown size={16} color={colors.textSecondary} />
                </ScalePressable>
                <View style={styles.sep} />
                <TextInput
                  value={formatNationalPhone(digits, country)}
                  onChangeText={(text) => {
                    setError('');
                    const next = sanitizeNationalDigits(text, country);
                    if (next.detectedCountry && next.detectedCountry !== country) {
                      setCountry(next.detectedCountry);
                    }
                    setDigits(next.digits);
                  }}
                  onFocus={() => setFocused(true)}
                  onBlur={() => {
                    setFocused(false);
                    form.touch('phone');
                  }}
                  placeholder={country === 'IN' ? '98765 43210' : t('Enter your phone number')}
                  placeholderTextColor={colors.textPlaceholder}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  accessibilityLabel={t('Phone number')}
                  style={styles.input}
                  maxLength={country === 'IN' ? 11 : 22}
                  returnKeyType="done"
                  onSubmitEditing={submit}
                  aria-required
                />
              </View>
              <FieldError error={form.errors.phone} />
            </>
          ) : mode === 'signin' ? (
            <Button
              label={t('Sign in with email')}
              onPress={() => router.push('/email-sign-in')}
              style={{ marginBottom: 4 }}
            />
          ) : !clientId ? (
            <NoteBox tone="beige">
              <AppText style={{ color: colors.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                {t('Phone sign-up is not available yet. Sign in with an existing email account.')}
              </AppText>
            </NoteBox>
          ) : null}

          {mode === 'signup' && (phoneLogin || clientId) ? (
            <Pressable
              style={styles.agree}
              onPress={() => {
                const next = !agreed;
                setAgreed(next);
                if (next) setError('');
              }}>
              <Checkbox
                checked={agreed}
                onChange={(next) => {
                  setAgreed(next);
                  if (next) setError('');
                }}
                testID="consent-checkbox"
              />
              <AppText style={styles.agreeText}>
                {t('I agree to the')}{' '}
                <AppText style={styles.link} onPress={() => void openWebPage('terms')}>
                  {t('Terms & Conditions')}
                </AppText>{' '}
                {t('and')}{' '}
                <AppText style={styles.link} onPress={() => void openWebPage('privacy')}>
                  {t('Privacy Policy')}
                </AppText>
                .<AppText style={{ color: colors.primary }}> *</AppText>
              </AppText>
            </Pressable>
          ) : null}

          {shownError ? <AppText style={styles.error}>{shownError}</AppText> : null}

          {phoneLogin ? (
            <Button
              label={t('Send OTP')}
              arrow
              onPress={submit}
              loading={loading}
              disabled={googleBusy}
              style={{ marginTop: mode === 'signup' ? 18 : 24 }}
            />
          ) : null}
          {clientId ? (
            <View style={{ gap: 12, marginTop: 16 }}>
              {phoneLogin || mode === 'signin' ? (
                <View style={styles.orRow}>
                  <View style={styles.orLine} />
                  <AppText variant="caption" style={{ fontFamily: fonts.semibold }}>
                    {t('OR')}
                  </AppText>
                  <View style={styles.orLine} />
                </View>
              ) : null}
              <Button
                label={t('Continue with Google')}
                variant="outline"
                onPress={() => void continueWithGoogle()}
                loading={googleBusy}
                disabled={loading}
              />
            </View>
          ) : null}
        </FadeInView>

        <View style={[styles.bottom, { paddingBottom: insets.bottom + 20, gap: 14 }]}>
          {mode === 'signin' && phoneLogin ? (
            <Pressable
              onPress={() => router.push('/email-sign-in')}
              accessibilityRole="link"
              hitSlop={8}>
              <AppText style={styles.linkStrong}>{t('Sign in with email instead')}</AppText>
            </Pressable>
          ) : null}
          <Pressable onPress={onSwitch} accessibilityRole="link" hitSlop={8}>
            <AppText style={{ color: colors.textSecondary, fontSize: 14 }}>
              {mode === 'signin' ? t('New to True Casting?') : t('Already a member?')}{' '}
              <AppText style={styles.linkStrong}>
                {mode === 'signin' ? t('Create account') : t('Sign in')}
              </AppText>
            </AppText>
          </Pressable>
        </View>
      </ScrollBody>

      <CountryCodeSheet
        visible={pickerOpen}
        country={country}
        onSelect={(code) => {
          setError('');
          setCountry(code);
          setDigits(sanitizeNationalDigits(digits, code).digits);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    lineHeight: 30,
    color: '#F7F3EF',
    letterSpacing: -0.4,
  },
  sub: { color: colors.textOnDarkMuted, fontSize: 14.5, lineHeight: 21, marginTop: 8 },
  form: { paddingHorizontal: 20, paddingTop: 20 },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 13.5,
    marginBottom: 8,
    color: colors.textSecondary,
  },
  phoneBox: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  phoneBoxFocused: {
    borderColor: colors.ink,
    borderWidth: 1.5,
  },
  phoneBoxError: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  code: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 },
  dial: { fontSize: 15, fontFamily: fonts.semibold },
  sep: { width: 1, height: 24, backgroundColor: colors.border, marginHorizontal: 10 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 48,
    fontSize: 15.5,
    fontFamily: fonts.regular,
    color: colors.text,
    padding: 0,
  },
  agree: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 18 },
  agreeText: { flex: 1, color: colors.textSecondary, fontSize: 13.5, lineHeight: 20 },
  link: { color: colors.primary, textDecorationLine: 'underline', fontSize: 13.5 },
  linkStrong: {
    color: colors.primary,
    fontFamily: fonts.semibold,
    textDecorationLine: 'underline',
    fontSize: 14,
  },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.divider },
  error: { color: colors.primary, fontSize: 13, marginTop: 10, fontFamily: fonts.medium },
  bottom: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingTop: 28 },
});
