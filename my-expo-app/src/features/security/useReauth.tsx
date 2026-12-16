import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { otp, security, useGoogleConfig } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import type { SecurityOverview } from '@/api/types';
import { getDeviceId } from '@/auth/device';
import { useSession } from '@/auth/session';
import { AppText, BottomSheet, Button, InlineError, TextField } from '@/components/ui';
import { OtpBoxes } from '@/features/auth/OtpBoxes';
import { googleClientId, requestGoogleToken } from '@/features/auth/google';
import { colors } from '@/theme';

type Run = <T>(action: () => Promise<T>) => Promise<T>;

/**
 * Re-authentication for sensitive actions. `run(action)` runs the action; on
 * 403 REAUTH_REQUIRED it opens the sheet and, after a successful proof, retries
 * once. A completed sign-in already counts for 10 minutes. Render `sheet` once
 * in the screen. Cancelling rejects with the original REAUTH_REQUIRED error.
 */
export function useReauth(): { run: Run; sheet: ReactNode } {
  const [open, setOpen] = useState(false);
  const pending = useRef<{ resolve: () => void; reject: () => void } | null>(null);

  const run = useCallback<Run>(async (action) => {
    try {
      return await action();
    } catch (error) {
      if (!hasCode(error, 'REAUTH_REQUIRED')) throw error;
      await new Promise<void>((resolve, reject) => {
        pending.current = { resolve, reject };
        setOpen(true);
      }).catch(() => {
        throw error;
      });
      return action();
    }
  }, []);

  const finish = (ok: boolean) => {
    setOpen(false);
    const current = pending.current;
    pending.current = null;
    if (ok) current?.resolve();
    else current?.reject();
  };

  return {
    run,
    sheet: (
      <ReauthSheet visible={open} onDone={() => finish(true)} onCancel={() => finish(false)} />
    ),
  };
}

/** Mounted per opening, so every field starts empty. */
function ReauthSheet({
  visible,
  onDone,
  onCancel,
}: {
  visible: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  return visible ? <ReauthSheetOpen onDone={onDone} onCancel={onCancel} /> : null;
}

function ReauthSheetOpen({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const phone = useSession((s) => s.user?.phone ?? null);
  const googleConfig = useGoogleConfig();
  const clientId = googleClientId(googleConfig.data);
  const [info, setInfo] = useState<SecurityOverview | null>(null);
  const [password, setPassword] = useState('');
  const [sms, setSms] = useState('');
  const [smsSent, setSmsSent] = useState(false);
  const [second, setSecond] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    security
      .overview()
      .then(setInfo)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  const primary = info?.reauthFactors.primary;
  const method = info?.reauthFactors.second ?? null;

  const send = async (kind: 'sms' | 'email') => {
    setBusy(true);
    setError(null);
    try {
      if (kind === 'sms' && phone) {
        await otp.request(phone, await getDeviceId());
        setSmsSent(true);
      } else if (kind === 'email') {
        await security.reauthEmailCode();
        setEmailSent(true);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (googleIdToken?: string) => {
    if (!info) return;
    if (primary === 'password' && !password) return setError(t('Enter your password.'));
    if (primary === 'sms' && sms.length !== 6)
      return setError(t('Enter all 6 digits to continue.'));
    if (method && !recovery && second.length !== 6)
      return setError(t('Enter all 6 digits to continue.'));
    if (method && recovery && second.trim().length < 8)
      return setError(t('Enter one of your recovery codes.'));
    setBusy(true);
    setError(null);
    try {
      await security.reauth({
        ...(primary === 'password' ? { password } : {}),
        ...(primary === 'sms' ? { smsCode: sms } : {}),
        ...(googleIdToken ? { googleIdToken } : {}),
        ...(method ? (recovery ? { recoveryCode: second.trim() } : { code: second }) : {}),
      });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    if (!clientId) return;
    setBusy(true);
    try {
      const token = await requestGoogleToken(clientId);
      if (token) await submit(token);
    } catch (e) {
      setError(errorMessage(e, t('Google sign-in failed. Please try again.')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible
      onClose={onCancel}
      eyebrow={t('Security')}
      title={t('Confirm it is you')}
      footer={
        primary === 'google' ? undefined : (
          <Button
            label={t('Continue')}
            onPress={() => void submit()}
            loading={busy}
            disabled={!info}
          />
        )
      }>
      <View style={{ gap: 14 }}>
        {primary === 'password' ? (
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
        {primary === 'sms' ? (
          <View style={{ gap: 10 }}>
            <Button
              label={smsSent ? t('Send the code again') : t('Text me a code')}
              variant="outline"
              size="md"
              loading={busy && !smsSent}
              onPress={() => void send('sms')}
            />
            <OtpBoxes
              value={sms}
              onChange={(value) => {
                setError(null);
                setSms(value);
              }}
              autoFocus={false}
              accessibilityLabel={t('Verification code')}
            />
          </View>
        ) : null}
        {primary === 'google' ? (
          <Button label={t('Confirm with Google')} onPress={() => void google()} loading={busy} />
        ) : null}
        {method ? (
          <View style={{ gap: 10 }}>
            {method === 'EMAIL' && !recovery ? (
              <Button
                label={emailSent ? t('Send a new code') : t('Email me a code')}
                variant="outline"
                size="md"
                loading={busy && !emailSent}
                onPress={() => void send('email')}
              />
            ) : null}
            {recovery ? (
              <TextField
                label={t('One of your recovery codes')}
                required
                value={second}
                onChangeText={(text) => {
                  setError(null);
                  setSecond(text);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="XXXX-XXXX-XXXX-XXXX"
              />
            ) : (
              <OtpBoxes
                value={second}
                onChange={(value) => {
                  setError(null);
                  setSecond(value);
                }}
                autoFocus={false}
                accessibilityLabel={
                  method === 'EMAIL'
                    ? t('Code from your email')
                    : t('Code from your authenticator app')
                }
              />
            )}
            <AppText
              accessibilityRole="button"
              style={{ color: colors.primary }}
              onPress={() => {
                setRecovery(!recovery);
                setSecond('');
                setError(null);
              }}>
              {recovery ? t('Use my code instead') : t('Use a recovery code')}
            </AppText>
          </View>
        ) : null}
        <InlineError message={error} />
      </View>
    </BottomSheet>
  );
}
