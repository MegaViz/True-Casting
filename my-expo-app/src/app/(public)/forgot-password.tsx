import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { emailAuth } from '@/api/account';
import { errorMessage } from '@/api/errors';
import {
  AppText,
  Button,
  FadeInView,
  Header,
  InlineError,
  NoteBox,
  Screen,
  ScrollBody,
  TextField,
} from '@/components/ui';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { email as emailRule } from '@truecasting/validation';
import { colors, fonts } from '@/theme';

/**
 * Forgot password. The answer is the same for every address. The reset itself
 * finishes on the web page opened from the email: no reset token ever travels
 * in an app link another app could claim (D5).
 */
export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const form = useFieldErrors(
    { email: { label: 'Email', required: true, rules: [emailRule()] } },
    { email }
  );

  const submit = async () => {
    if (!form.validate()) return;
    setLoading(true);
    setError(null);
    try {
      await emailAuth.requestReset(email.trim());
      setSent(true);
    } catch (e) {
      // Rate-limit and network errors say nothing about the account, so they are shown as they are.
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Header back />
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, gap: 14 }}>
        <FadeInView distance={10}>
          <AppText variant="eyebrow">{t('Password recovery')}</AppText>
          <AppText style={styles.title}>{t('Forgot password?')}</AppText>
        </FadeInView>
        {sent ? (
          <FadeInView distance={10}>
            <NoteBox tone="spotlight">
              <AppText style={{ color: colors.spotlightInk, lineHeight: 21 }}>
                {t(
                  'If an account exists for that address, a reset link is on its way. Open it in your browser to choose a new password, then come back and sign in. If your account uses two-factor authentication, keep your authenticator app or a recovery code ready.'
                )}
              </AppText>
            </NoteBox>
          </FadeInView>
        ) : (
          <FadeInView delay={70} distance={10} style={{ gap: 14 }}>
            <AppText style={{ color: colors.textSecondary }}>
              {t('Enter your email and we will send you a link to reset your password.')}
            </AppText>
            <TextField
              label={t('Email')}
              value={email}
              onChangeText={(text) => {
                setError(null);
                setEmail(text);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              onSubmitEditing={() => void submit()}
              required
              {...form.field('email')}
            />
            <InlineError message={error} />
            <Button label={t('Send reset link')} onPress={() => void submit()} loading={loading} />
          </FadeInView>
        )}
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
