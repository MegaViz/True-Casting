import { useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { keys } from '@/api/keys';
import { useConnectSocial, useRemoveSocial, useSaveSocial } from '@/api/talent';
import type { SocialPlatform, TalentProfile } from '@/api/types';
import { AppText, BottomSheet, Button, InlineError, TextField } from '@/components/ui';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { number } from '@truecasting/validation';
import { colors } from '@/theme';

export const PLATFORM_LABEL: Record<SocialPlatform, string> = {
  INSTAGRAM: 'Instagram',
  YOUTUBE: 'YouTube',
  FACEBOOK: 'Facebook',
};

const digits = (text: string) => text.replace(/[^\d]/g, '');

interface SocialSheetProps {
  platform: SocialPlatform | null;
  current: TalentProfile['social'][number] | undefined;
  canConnect: boolean;
  onClose: () => void;
}

export function SocialSheet(props: SocialSheetProps) {
  return props.platform ? <SocialForm {...props} platform={props.platform} /> : null;
}

function SocialForm({
  platform,
  current,
  canConnect,
  onClose,
}: SocialSheetProps & { platform: SocialPlatform }) {
  const { t } = useTranslation();
  const save = useSaveSocial();
  const remove = useRemoveSocial();
  const connect = useConnectSocial();
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [handle, setHandle] = useState(current?.handle ?? '');
  const [followers, setFollowers] = useState(current ? String(current.followers) : '');
  const [engagement, setEngagement] = useState(
    current?.engagementRate != null ? String(current.engagementRate) : ''
  );
  const [avgViews, setAvgViews] = useState(
    current?.avgViews != null ? String(current.avgViews) : ''
  );
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      handle: {
        label: 'Handle',
        required: true,
        rules: [
          (v: string) =>
            /[@].+\.[a-z]{2,}/i.test(v) || /(?:\+?\d[\d\s-]{8,}\d)/.test(v)
              ? 'Do not add phone numbers or email addresses here.'
              : undefined,
        ],
      },
      followers: {
        label: platform === 'YOUTUBE' ? 'Subscribers' : 'Followers',
        required: true,
        rules: [number(platform === 'YOUTUBE' ? 'Subscribers' : 'Followers', { min: 1 })],
      },
      engagement: {
        label: 'Engagement rate',
        rules: [
          (v: string) => number('Engagement rate', { min: 0, max: 100 })(v.replace(',', '.')),
        ],
      },
    },
    { handle, followers, engagement }
  );

  const name = PLATFORM_LABEL[platform];
  const verified = current?.badge === 'verified';

  const openProvider = async () => {
    setError(null);
    setConnecting(true);
    try {
      const { url } = await connect.mutateAsync(platform);
      const result = await WebBrowser.openAuthSessionAsync(url, 'truecasting://social-connected');
      if (result.type !== 'success') return;
      const status = new URL(result.url).searchParams.get('status');
      if (status !== 'connected') {
        setError(
          t(
            status === 'taken'
              ? 'This social account is already connected.'
              : 'Could not connect this account. Please try again.'
          )
        );
        return;
      }
      await queryClient.invalidateQueries({ queryKey: keys.talentMe });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setConnecting(false);
    }
  };

  const submit = () => {
    const trimmedHandle = handle.trim();
    const count = Number(digits(followers));
    const rate = engagement.trim() ? Number(engagement.replace(',', '.')) : null;
    setError(null);
    if (!form.validate()) return;
    save.mutate(
      {
        platform,
        handle: trimmedHandle,
        followers: count,
        engagementRate: rate,
        avgViews: avgViews.trim() ? Number(digits(avgViews)) : null,
      },
      {
        onSuccess: onClose,
        onError: (e) => setError(errorMessage(e)),
      }
    );
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      eyebrow={verified ? t('Verified stats') : t('Self-reported stats')}
      title={name}
      footer={
        <View style={{ gap: 10 }}>
          {canConnect && !verified ? (
            <Button
              label={t('Connect {{name}}', { name })}
              loading={connecting}
              disabled={save.isPending || remove.isPending}
              onPress={() => void openProvider()}
            />
          ) : null}
          {!verified ? (
            <Button
              label={t('Save')}
              loading={save.isPending}
              disabled={connecting || remove.isPending}
              onPress={submit}
            />
          ) : null}
          {current ? (
            <Button
              label={t('Remove {{name}}', { name })}
              variant="ghost"
              loading={remove.isPending}
              disabled={connecting || save.isPending}
              onPress={() =>
                remove.mutate(platform, {
                  onSuccess: onClose,
                  onError: (e) => setError(errorMessage(e)),
                })
              }
            />
          ) : null}
        </View>
      }>
      {verified ? (
        <AppText>{t('Your stats sync from {{name}}.', { name })}</AppText>
      ) : (
        <>
          <AppText variant="small" style={{ marginBottom: 16 }}>
            {t(
              'Add your numbers as they appear in your {{name}} insights. Brands see them with a "Self-reported" badge until verified stats are available.',
              { name }
            )}
          </AppText>
          <View style={{ gap: 14 }}>
            <TextField
              label={t('Handle')}
              required
              {...form.field('handle')}
              value={handle}
              onChangeText={(v) => {
                setHandle(v);
                setError(null);
              }}
              placeholder="@yourhandle"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={100}
            />
            <TextField
              label={platform === 'YOUTUBE' ? t('Subscribers') : t('Followers')}
              required
              {...form.field('followers')}
              value={followers}
              onChangeText={(v) => {
                setFollowers(digits(v));
                setError(null);
              }}
              keyboardType="number-pad"
              placeholder="128000"
            />
            <TextField
              label={t('Engagement rate (%)')}
              {...form.field('engagement')}
              value={engagement}
              onChangeText={(v) => {
                setEngagement(v);
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="4.8"
            />
            <TextField
              label={t('Average views (optional)')}
              value={avgViews}
              onChangeText={(v) => {
                setAvgViews(digits(v));
                setError(null);
              }}
              keyboardType="number-pad"
            />
          </View>
        </>
      )}
      <InlineError message={error} />
      <AppText variant="caption" style={{ marginTop: 10, color: colors.textMuted }}>
        {t('Do not add phone numbers or email addresses here.')}
      </AppText>
    </BottomSheet>
  );
}
