import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { emailAuth } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { getDeviceId } from '@/auth/device';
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
import { finishFirstFactor } from '@/features/auth/services/firstFactor';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { email } from '@truecasting/validation';
import { colors, fonts } from '@/theme';

/** Email and password sign-in, for accounts created on the web (D5). Two-factor applies as everywhere. */
export default function EmailSignIn() {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const form = useFieldErrors(
    {
      identifier: {
        label: 'Email or username',
        required: true,
        rules: [
          (v: string) => (/\s/.test(v) ? 'Email or username cannot contain spaces.' : undefined),
          (v: string) =>
            v.includes('@')
              ? email()(v)
              : /^[a-zA-Z0-9_.-]+$/.test(v)
                ? undefined
                : 'Enter a valid email address or username.',
        ],
      },
      password: { label: 'Password', required: true },
    },
    { identifier, password }
  );

  const submit = async () => {
    if (!form.validate()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await emailAuth.signIn(identifier.trim(), password, await getDeviceId());
      setPassword('');
      await finishFirstFactor(result);
    } catch (e) {
      setError(
        hasCode(e, 'EMAIL_NOT_VERIFIED')
          ? t('Verify your email first. Check your inbox for the link.')
          : errorMessage(e)
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Header back />
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, gap: 16 }}>
        <FadeInView distance={10}>
          <AppText variant="eyebrow">{t('Account sign-in')}</AppText>
          <AppText style={styles.title}>{t('Sign in with email')}</AppText>
        </FadeInView>
        <FadeInView delay={70} distance={10} style={{ gap: 14 }}>
          <TextField
            label={t('Email or username')}
            value={identifier}
            onChangeText={(text) => {
              setError(null);
              setIdentifier(text);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            keyboardType="email-address"
            textContentType="username"
            required
            {...form.field('identifier')}
          />
          <TextField
            label={t('Password')}
            value={password}
            onChangeText={(text) => {
              setError(null);
              setPassword(text);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={() => void submit()}
            required
            {...form.field('password')}
          />
          <InlineError message={error} />
          <Button
            label={t('Sign in')}
            arrow
            onPress={() => void submit()}
            loading={loading}
            style={{ marginTop: 4 }}
          />
        </FadeInView>
        <View style={{ gap: 14, marginTop: 4 }}>
          <AppText
            accessibilityRole="link"
            style={{ color: colors.primary, fontFamily: fonts.semibold }}
            onPress={() => router.push('/forgot-password')}>
            {t('Forgot password?')}
          </AppText>
          <AppText style={{ color: colors.textSecondary, fontSize: 14 }}>
            {t('New to True Casting?')}{' '}
            <AppText
              accessibilityRole="link"
              style={{
                color: colors.primary,
                fontFamily: fonts.semibold,
                textDecorationLine: 'underline',
              }}
              onPress={() => router.replace('/sign-up')}>
              {t('Create account')}
            </AppText>
          </AppText>
        </View>
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 27,
    letterSpacing: -0.5,
    color: colors.ink,
    marginTop: 6,
  },
});
