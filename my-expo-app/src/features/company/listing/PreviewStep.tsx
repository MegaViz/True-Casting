import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { CatalogLookups } from '@/api/account';
import type { Listing } from '@/api/types';
import { AppText, Checkbox, ErrorState, LoadingState, NoteBox } from '@/components/ui';
import { ListingBody } from '@/features/listings/ListingBody';
import { colors, fonts } from '@/theme';

export function PreviewStep({
  listing,
  lookups,
  collab,
  asci,
  setAsci,
  problemList,
  error,
  refetch,
}: {
  listing: Listing | undefined;
  lookups: CatalogLookups;
  collab: boolean;
  asci: boolean;
  setAsci: (value: boolean) => void;
  problemList: string[];
  error: unknown;
  refetch: () => void;
}) {
  const { t } = useTranslation();
  return listing ? (
    <View style={{ gap: 18 }}>
      {problemList.length ? (
        <NoteBox>
          <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
            {t('Before you submit')}
          </AppText>
          {problemList.map((p) => (
            <AppText key={p} style={{ color: '#5B4A50', marginTop: 6 }}>
              • {p}
            </AppText>
          ))}
        </NoteBox>
      ) : null}
      <ListingBody listing={listing} lookups={lookups} />
      {collab ? (
        <Pressable
          style={{ flexDirection: 'row', gap: 12 }}
          onPress={() => {
            setAsci(!asci);
          }}>
          <Checkbox
            checked={asci}
            onChange={(v) => {
              setAsci(v);
            }}
          />
          <AppText style={{ flex: 1, color: colors.textSecondary, lineHeight: 21 }}>
            {t('I confirm this brief follows ASCI disclosure guidelines.')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  ) : error ? (
    <ErrorState error={error} onRetry={refetch} />
  ) : (
    <LoadingState />
  );
}
