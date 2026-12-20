import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { api } from '@/api/client';
import { useSaveCompanyHandle } from '@/api/company';
import { errorMessage } from '@/api/errors';
import { useSaveTalentHandle } from '@/api/talent';
import type { HandleCheck } from '@/api/types';
import { AppText, Button, TextField } from '@/components/ui';
import { longDate } from '@/lib/format';
import { useDebounced } from '@/lib/useDebounced';
import { toast } from '@/state/toast';
import { colors, fonts, radius } from '@/theme';
import { shareProfile } from '@/features/profiles/share';

const REASONS: Record<Extract<HandleCheck, { available: false }>['reason'], string> = {
  HANDLE_INVALID:
    'Use 3 to 30 lowercase letters, numbers, dots or underscores. Start and end with a letter or number.',
  HANDLE_RESERVED: "This handle isn't allowed.",
  HANDLE_OFFENSIVE: "This handle isn't allowed.",
  HANDLE_TAKEN: 'This handle is taken.',
};

const normalize = (value: string) => value.trim().replace(/^@/, '').toLowerCase();

/**
 * Public handle (talent `/@handle`, company `/c/handle`): live availability,
 * name-based suggestions, the 30-day change limit and a share button.
 * Saves on its own button, so it can sit inside a larger form.
 */
export function HandleEditor({
  kind,
  handle,
  nextChangeAt,
  suggestFrom,
}: {
  kind: 'talent' | 'company';
  handle: string;
  nextChangeAt: string | null;
  suggestFrom?: string;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(handle);
  const [saved, setSaved] = useState<{ handle: string; next: string | null } | null>(null);
  const saveTalent = useSaveTalentHandle();
  const saveCompany = useSaveCompanyHandle();
  const current = saved?.handle ?? handle;
  const nextAt = saved ? saved.next : nextChangeAt;
  const [mountedAt] = useState(() => Date.now());
  const locked = Boolean(nextAt && Date.parse(nextAt) > mountedAt);
  const value = normalize(draft);
  const debounced = useDebounced(value, 400);
  const name = useDebounced(suggestFrom?.trim() ?? '', 600);
  const dirty = value !== current;

  const check = useQuery({
    queryKey: ['handle-check', debounced],
    queryFn: () =>
      api.get<HandleCheck>('/public/handles/check', { query: { handle: debounced }, auth: false }),
    enabled: !locked && debounced.length > 0 && debounced !== current,
    staleTime: 30_000,
  });
  const suggested = useQuery({
    queryKey: ['handle-suggestions', name],
    queryFn: () =>
      api.get<{ suggestions: string[] }>('/public/handles/suggestions', {
        query: { name },
        auth: false,
      }),
    enabled: !locked && name.length > 0,
    staleTime: 60_000,
  });

  const result = check.data?.handle === value ? check.data : null;
  const suggestions = (
    result && !result.available ? result.suggestions : (suggested.data?.suggestions ?? [])
  ).filter((s) => s !== current && s !== value);
  const pending = saveTalent.isPending || saveCompany.isPending;

  const submit = () => {
    const onSuccess = (profile: { handle: string; nextHandleChangeAt: string | null }) => {
      setSaved({ handle: profile.handle, next: profile.nextHandleChangeAt });
      setDraft(profile.handle);
      toast.success(t('Handle saved'));
    };
    const onError = (error: unknown) => toast.error(t(errorMessage(error)));
    if (kind === 'company') saveCompany.mutate(value, { onSuccess, onError });
    else saveTalent.mutate({ handle: value }, { onSuccess, onError });
  };

  const status =
    !dirty || !value
      ? null
      : check.isFetching || debounced !== value
        ? { color: colors.textSecondary, text: t('Checking…') }
        : result?.available
          ? {
              color: colors.status.selected.text,
              text: t('@{{handle}} is available', { handle: value }),
            }
          : result
            ? { color: colors.primary, text: t(REASONS[result.reason]) }
            : null;

  return (
    <View style={{ gap: 8 }}>
      <TextField
        label={t('Public handle')}
        value={draft}
        onChangeText={setDraft}
        editable={!locked && !pending}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={31}
        right={
          <AppText style={{ color: colors.textSecondary, paddingRight: 12 }}>
            {kind === 'talent' ? '@' : '/c/'}
          </AppText>
        }
      />
      <AppText
        accessibilityLiveRegion="polite"
        style={{ fontSize: 12.5, color: status?.color ?? colors.textSecondary }}>
        {status?.text ??
          (locked && nextAt
            ? t('You can change your handle again on {{date}}.', { date: longDate(nextAt) })
            : t('You can change it once every 30 days. Old links keep working.'))}
      </AppText>
      {!locked && suggestions.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              onPress={() => setDraft(suggestion)}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radius.pill,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}>
              <AppText style={{ fontFamily: fonts.semibold, fontSize: 13 }}>@{suggestion}</AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!locked ? (
          <View style={{ flex: 1 }}>
            <Button
              label={t('Save handle')}
              size="sm"
              onPress={submit}
              loading={pending}
              disabled={!dirty || !result?.available}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button
            label={t('Share profile')}
            size="sm"
            variant="outline"
            onPress={() => void shareProfile(kind, current)}
          />
        </View>
      </View>
    </View>
  );
}
