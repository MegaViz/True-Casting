import * as Clipboard from 'expo-clipboard';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Share, View } from 'react-native';

import { security, useSecurity } from '@/api/account';
import { errorMessage, hasCode } from '@/api/errors';
import { keys } from '@/api/keys';
import type { MfaMethod, SecurityOverview } from '@/api/types';
import {
  AppText,
  Button,
  Checkbox,
  Header,
  InlineError,
  NoteBox,
  QueryView,
  Screen,
  ScrollBody,
  TextField,
} from '@/components/ui';
import { OtpBoxes } from '@/components/ui/OtpBoxes';
import { QrCode } from '@/features/settings/components/QrCode';
import { useReauth } from '@/features/settings/hooks/useReauth';
import { colors } from '@/theme';
import { email as emailRule } from '@truecasting/validation';

type View_ =
  { name: 'overview' } | { name: 'setup'; method: MfaMethod } | { name: 'codes'; codes: string[] };

const LABEL: Record<MfaMethod, string> = { TOTP: 'Authenticator app', EMAIL: 'Email code' };

/** Blocks screenshots and screen recording while a secret or recovery code is on screen. */
function ProtectedScreen() {
  usePreventScreenCapture('security-secret');
  return null;
}

/** Sign-in and security: email, two-factor method, recovery codes. Same states and actions as the web. */
export default function SecuritySettings() {
  const { t } = useTranslation();
  const query = useSecurity();
  const queryClient = useQueryClient();
  const { run, sheet } = useReauth();
  const [view, setView] = useState<View_>({ name: 'overview' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.security });
  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      // Cancelling the re-authentication sheet is not an error worth showing.
      if (!hasCode(e, 'REAUTH_REQUIRED')) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={t('Sign-in and security')} back />
      <ScrollBody contentContainerStyle={{ paddingTop: 8, gap: 18 }}>
        {view.name === 'setup' ? (
          <Setup
            method={view.method}
            run={run}
            onCancel={() => setView({ name: 'overview' })}
            onCodes={(codes) => setView({ name: 'codes', codes })}
          />
        ) : view.name === 'codes' ? (
          <Codes
            codes={view.codes}
            onDone={() => {
              setView({ name: 'overview' });
              void refresh();
            }}
          />
        ) : (
          <QueryView query={query}>
            {(info) => (
              <Overview
                info={info}
                busy={busy}
                error={error}
                onSetup={(method) => setView({ name: 'setup', method })}
                onNewCodes={() =>
                  void act(async () => {
                    const result = await run(() => security.newRecoveryCodes());
                    setView({ name: 'codes', codes: result.recoveryCodes });
                  })
                }
                onDisable={() =>
                  void act(async () => {
                    await run(() => security.disable());
                    await refresh();
                  })
                }
                run={run}
                onChanged={refresh}
              />
            )}
          </QueryView>
        )}
      </ScrollBody>
      {sheet}
    </Screen>
  );
}

function Overview({
  info,
  busy,
  error,
  onSetup,
  onNewCodes,
  onDisable,
  run,
  onChanged,
}: {
  info: SecurityOverview;
  busy: boolean;
  error: string | null;
  onSetup: (method: MfaMethod) => void;
  onNewCodes: () => void;
  onDisable: () => void;
  run: <T>(action: () => Promise<T>) => Promise<T>;
  onChanged: () => unknown;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: 18 }}>
      <NoteBox tone="beige">
        <AppText weight="semibold">{t('Two-factor authentication')}</AppText>
        <AppText style={{ color: colors.textSecondary, lineHeight: 22 }}>
          {info.method
            ? t('On: {{method}}. {{count}} recovery codes left.', {
                method: t(LABEL[info.method]),
                count: info.recoveryCodesLeft,
              })
            : t('Off. Ask for a code after your phone, Google or password sign-in.')}
        </AppText>
        {info.method === 'EMAIL' ? (
          <AppText style={{ color: colors.textSecondary, lineHeight: 22 }}>
            {t(
              'Codes go to {{email}}. If you sign in with Google this is the same mailbox, so an authenticator app protects you better.',
              { email: info.emailMasked ?? '' }
            )}
          </AppText>
        ) : null}
        {!info.method ? (
          <AppText style={{ color: colors.textSecondary, lineHeight: 22 }}>
            {t(
              'An authenticator app is the safer choice. Email codes also work, but are only as strong as your mailbox.'
            )}
          </AppText>
        ) : null}
      </NoteBox>
      <View style={{ gap: 10 }}>
        {info.allowedMethods
          .filter((method) => method !== info.method)
          .map((method) => (
            <Button
              key={method}
              label={
                info.method
                  ? t('Switch to {{method}}', { method: t(LABEL[method]).toLowerCase() })
                  : t('Use {{method}}', { method: t(LABEL[method]).toLowerCase() })
              }
              variant={info.method ? 'outline' : 'primary'}
              disabled={!info.canEnrol || busy}
              onPress={() => onSetup(method)}
            />
          ))}
        {info.method === 'TOTP' ? (
          <Button
            label={t('Set up a new device')}
            variant="outline"
            disabled={busy}
            onPress={() => onSetup('TOTP')}
          />
        ) : null}
        {info.method ? (
          <Button
            label={t('New recovery codes')}
            variant="outline"
            disabled={busy}
            onPress={onNewCodes}
          />
        ) : null}
        {info.method && !info.required ? (
          <Button label={t('Turn off')} variant="outline" disabled={busy} onPress={onDisable} />
        ) : null}
        {!info.canEnrol && !info.method ? (
          <AppText style={{ color: colors.textSecondary }}>
            {t('Two-factor authentication is not available yet.')}
          </AppText>
        ) : null}
      </View>
      <EmailBlock info={info} run={run} onChanged={onChanged} />
      <InlineError message={error} />
    </View>
  );
}

/** Add or change the account email: a code goes to the new address. */
function EmailBlock({
  info,
  run,
  onChanged,
}: {
  info: SecurityOverview;
  run: <T>(action: () => Promise<T>) => Promise<T>;
  onChanged: () => unknown;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!sent) {
        await run(() => security.changeEmail(address.trim().toLowerCase()));
        setSent(true);
      } else {
        await run(() => security.confirmEmail(code));
        setEditing(false);
        setSent(false);
        setAddress('');
        setCode('');
        await onChanged();
      }
    } catch (e) {
      if (!hasCode(e, 'REAUTH_REQUIRED')) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!editing)
    return (
      <View style={{ gap: 8 }}>
        <AppText style={{ color: colors.textSecondary }}>
          {info.emailMasked
            ? t('Email: {{email}}', { email: info.emailMasked })
            : t('No email on this account yet.')}
        </AppText>
        <Button
          label={info.emailMasked ? t('Change email') : t('Add email')}
          variant="outline"
          onPress={() => setEditing(true)}
        />
      </View>
    );
  return (
    <View style={{ gap: 12 }}>
      {!sent ? (
        <TextField
          label={t('New email address')}
          required
          error={address.trim() ? emailRule()(address.trim()) : undefined}
          value={address}
          onChangeText={(text) => {
            setError(null);
            setAddress(text);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
        />
      ) : (
        <>
          <AppText>{t('Enter the code we sent to the new address.')}</AppText>
          <OtpBoxes
            value={code}
            onChange={(value) => {
              setError(null);
              setCode(value);
            }}
            autoFocus={false}
            accessibilityLabel={t('Verification code')}
          />
          <AppText style={{ color: colors.textSecondary }}>
            {t('If that address belongs to someone else, no code arrives.')}
          </AppText>
        </>
      )}
      <InlineError message={error} />
      <Button
        label={sent ? t('Confirm') : t('Send code')}
        onPress={() => void submit()}
        loading={busy}
      />
      <Button
        label={t('Cancel')}
        variant="ghost"
        onPress={() => {
          setEditing(false);
          setSent(false);
          setError(null);
        }}
      />
    </View>
  );
}

function Setup({
  method,
  run,
  onCancel,
  onCodes,
}: {
  method: MfaMethod;
  run: <T>(action: () => Promise<T>) => Promise<T>;
  onCancel: () => void;
  onCodes: (codes: string[]) => void;
}) {
  const { t } = useTranslation();
  const [totp, setTotp] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    try {
      if (method === 'TOTP') setTotp(await run(() => security.totpSetup()));
      else setHint((await run(() => security.emailSetup())).emailHint);
    } catch (e) {
      if (hasCode(e, 'REAUTH_REQUIRED')) onCancel();
      else setError(errorMessage(e));
    }
  };

  const restart = () => {
    setError(null);
    void start();
  };

  // Start once per method (a request in an effect, state set in its callbacks); restarts are user actions.
  useEffect(() => {
    let cancelled = false;
    const begin =
      method === 'TOTP'
        ? run(() => security.totpSetup()).then((data) => {
            if (!cancelled) setTotp(data);
          })
        : run(() => security.emailSetup()).then((data) => {
            if (!cancelled) setHint(data.emailHint);
          });
    begin.catch((e: unknown) => {
      if (cancelled) return;
      if (hasCode(e, 'REAUTH_REQUIRED')) onCancel();
      else setError(errorMessage(e));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method]);

  const confirm = async (entered = code) => {
    if (entered.length !== 6) return setError(t('Enter all 6 digits to continue.'));
    setBusy(true);
    setError(null);
    try {
      const result = await run(() =>
        method === 'TOTP' ? security.totpConfirm(entered) : security.emailConfirm(entered)
      );
      onCodes(result.recoveryCodes);
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
      if (hasCode(e, 'MFA_SETUP_EXPIRED')) restart();
    } finally {
      setBusy(false);
    }
  };

  const openApp = async () => {
    if (!totp) return;
    try {
      await Linking.openURL(totp.otpauthUri);
    } catch {
      // No app registered for otpauth://: the key and the QR code still work.
      setNotice(
        t('No authenticator app was found. Copy the key or scan the QR code on another device.')
      );
    }
  };

  const ready = method === 'TOTP' ? Boolean(totp) : Boolean(hint);
  return (
    <View style={{ gap: 14 }}>
      {method === 'TOTP' ? <ProtectedScreen /> : null}
      <AppText variant="title">{t('Set up two-factor authentication')}</AppText>
      {method === 'TOTP' ? (
        <>
          <AppText>
            {t('Open your authenticator app and add this account. You can also copy the key.')}
          </AppText>
          <Button
            label={t('Open authenticator app')}
            onPress={() => void openApp()}
            disabled={!totp}
          />
          <Button
            label={t('Copy key')}
            variant="outline"
            disabled={!totp}
            onPress={() => {
              if (totp) void Clipboard.setStringAsync(totp.secret);
              setNotice(t('Key copied.'));
            }}
          />
          <Button
            label={showQr ? t('Hide QR code') : t('Show QR code for another device')}
            variant="ghost"
            disabled={!totp}
            onPress={() => setShowQr(!showQr)}
          />
          {showQr && totp ? (
            <View style={{ alignItems: 'center' }}>
              <QrCode value={totp.otpauthUri} />
            </View>
          ) : null}
          {notice ? <AppText style={{ color: colors.textSecondary }}>{notice}</AppText> : null}
        </>
      ) : (
        <AppText>
          {hint
            ? t('We emailed a 6-digit code to {{email}}.', { email: hint })
            : t('Sending a code to your email…')}
        </AppText>
      )}
      <OtpBoxes
        value={code}
        onChange={(value) => {
          setError(null);
          setCode(value);
          if (value.length === 6 && ready) void confirm(value);
        }}
        error={Boolean(error)}
        autoFocus={false}
        accessibilityLabel={t('Verification code')}
      />
      <InlineError message={error} />
      <Button
        label={t('Turn on two-factor authentication')}
        onPress={() => void confirm()}
        loading={busy}
        disabled={!ready}
      />
      {method === 'EMAIL' ? (
        <Button label={t('Send a new code')} variant="outline" onPress={restart} />
      ) : null}
      <Button label={t('Cancel')} variant="ghost" onPress={onCancel} />
    </View>
  );
}

/** The ten recovery codes, shown once. Offered as Copy and Share; screenshots are blocked. */
function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(false);
  const text = codes.join('\n');
  return (
    <View style={{ gap: 14 }}>
      <ProtectedScreen />
      <AppText variant="title">{t('Save your recovery codes')}</AppText>
      <AppText style={{ color: colors.textSecondary }}>
        {t('Each code works once if you lose your second factor. They will not be shown again.')}
      </AppText>
      <NoteBox tone="beige">
        {codes.map((code) => (
          <AppText
            key={code}
            selectable
            style={{ fontFamily: 'monospace', fontSize: 15, lineHeight: 26 }}>
            {code}
          </AppText>
        ))}
      </NoteBox>
      <Button
        label={t('Copy codes')}
        variant="outline"
        onPress={() => void Clipboard.setStringAsync(text)}
      />
      <Button
        label={t('Share codes')}
        variant="outline"
        onPress={() => void Share.share({ message: text })}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Checkbox checked={saved} onChange={setSaved} />
        <AppText style={{ flex: 1 }}>{t('I have stored these codes somewhere safe.')}</AppText>
      </View>
      <Button label={t('Done')} onPress={onDone} disabled={!saved} />
    </View>
  );
}
