import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { errorMessage, isApiError } from '@/api/errors';
import { useTalentLinks } from '@/api/talent';
import type { TalentLink, TalentLinkKind } from '@/api/types';
import { ExternalLink, Lock, Trash2 } from '@/components/icons';
import { AppText, Button, InlineError, Tag, TextField } from '@/components/ui';
import { openUrl } from '@/lib/links';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { colors, fonts } from '@/theme';

import { SectionCard } from '@/components/ui/SectionCard';

const TYPE_LABEL: Record<TalentLink['type'], string> = {
  PDF: 'PDF',
  SHOWREEL: 'Showreel',
  PORTFOLIO: 'Portfolio',
};

/** The URL rules the API applies; the server never fetches the link. */
export function linkProblem(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return 'Use a link that starts with https://';
    if (parsed.username || parsed.password) return 'Remove the sign-in part of the link.';
    const host = parsed.hostname;
    if (host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':'))
      return 'Use a website address, not an IP address.';
    return url.length > 500 ? 'Use a shorter link.' : null;
  } catch {
    return 'Enter a full link, for example https://...';
  }
}

/** Owner: add and remove portfolio or past-brand links (at most 10 each). */
export function LinksEditor({ kind, links }: { kind: TalentLinkKind; links: TalentLink[] }) {
  const { t } = useTranslation();
  const { add, remove } = useTalentLinks();
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const brand = kind === 'PAST_BRAND';
  const mine = links.filter((l) => l.kind === kind);
  const form = useFieldErrors(
    {
      url: { label: 'Link', required: true, rules: [(v: string) => linkProblem(v) ?? undefined] },
      label: { label: 'Brand or campaign name', required: brand },
    },
    { url, label: brand ? label : '' }
  );

  const submit = async () => {
    const value = url.trim();
    setError(null);
    if (!form.validate()) return;
    try {
      await add.mutateAsync({ kind, url: value, ...(label.trim() ? { label: label.trim() } : {}) });
      setUrl('');
      setLabel('');
      form.reset();
    } catch (e) {
      if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
    }
  };

  return (
    <SectionCard title={brand ? t('Past brand links') : t('Portfolio links')}>
      <View style={{ gap: 10 }}>
        {mine.map((link) => (
          <View key={link.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.label} numberOfLines={1}>
                {link.label}
              </AppText>
              <AppText variant="caption" numberOfLines={1}>
                {link.url}
              </AppText>
            </View>
            <Tag label={t(TYPE_LABEL[link.type])} size="xs" tone="outline" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Remove {{label}}', { label: link.label })}
              hitSlop={10}
              onPress={() =>
                Alert.alert(t('Remove this link?'), link.label, [
                  { text: t('Cancel'), style: 'cancel' },
                  {
                    text: t('Remove'),
                    style: 'destructive',
                    onPress: () => remove.mutate(link.id),
                  },
                ])
              }>
              <Trash2 size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        ))}
        {mine.length < 10 ? (
          <>
            {brand ? (
              <TextField
                label={t('Brand or campaign')}
                required
                {...form.field('label')}
                value={label}
                onChangeText={setLabel}
                maxLength={80}
              />
            ) : null}
            <TextField
              label={t('Link')}
              required
              {...form.field('url')}
              value={url}
              onChangeText={(v) => {
                setUrl(v);
                setError(null);
              }}
              placeholder="https://"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <InlineError message={error} />
            <Button
              label={t('Add link')}
              variant="outline"
              loading={add.isPending}
              onPress={() => void submit()}
            />
          </>
        ) : (
          <AppText variant="caption">{t('You can add up to 10 links.')}</AppText>
        )}
      </View>
    </SectionCard>
  );
}

/** Company view: type, label and an open button; URLs stay hidden until unlocked. */
export function LinksList({ links }: { links: TalentLink[] }) {
  const { t } = useTranslation();
  if (links.length === 0) return null;
  return (
    <SectionCard title={t('Portfolio links')}>
      <View style={{ gap: 10 }}>
        {links.map((link) => (
          <View key={link.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.label} numberOfLines={1}>
                {link.label}
              </AppText>
              <AppText variant="caption">
                {link.kind === 'PAST_BRAND' ? t('Past brand') : t(TYPE_LABEL[link.type])}
              </AppText>
            </View>
            {link.url ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('Open {{label}}', { label: link.label })}
                hitSlop={10}
                onPress={() => void openUrl(link.url ?? '')}>
                <ExternalLink size={18} color={colors.text} />
              </Pressable>
            ) : (
              <Lock
                size={16}
                color={colors.textMuted}
                accessibilityLabel={t('Hidden until unlocked')}
              />
            )}
          </View>
        ))}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: fonts.semibold, fontSize: 14.5 },
});
