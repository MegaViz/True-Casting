import { useLocalSearchParams } from 'expo-router';
import { Ellipsis } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { useTalentProfile } from '@/api/company';
import { ReportSheet } from '@/components/common/ReportSheet';
import {
  AppText,
  BottomSheet,
  Button,
  Footer,
  Header,
  IconButton,
  QueryView,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { ShortlistSheet } from '@/features/company/components/ShortlistSheet';
import { MessageTalent } from '@/features/company/components/MessageTalent';
import { TalentProfileView } from '@/components/common/TalentProfileView';
import { colors, radius } from '@/theme';

/** Talent profile as a company sees it (no contact details), with shortlist and report. */
export default function CompanyTalentProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const profile = useTalentProfile(id);
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const [sheet, setSheet] = useState<null | 'menu' | 'shortlist' | 'report' | 'message' | 'invite'>(
    null
  );

  return (
    <Screen>
      <Header
        title={t('Talent profile')}
        right={
          <IconButton label={t('More options')} onPress={() => setSheet('menu')}>
            <Ellipsis size={24} color={colors.text} />
          </IconButton>
        }
      />
      <QueryView query={profile}>
        {(data) => (
          <>
            <ScrollBody contentContainerStyle={{ paddingTop: 10, paddingBottom: 30 }}>
              <TalentProfileView profile={data} catalog={catalog.data} lookups={lookups} />
            </ScrollBody>
            <Footer>
              <Button
                label={t('Invite to opportunity')}
                variant="outline"
                onPress={() => setSheet('invite')}
              />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Button
                  label={t('Save to shortlist')}
                  variant="outline"
                  style={{ flex: 1 }}
                  onPress={() => setSheet('shortlist')}
                />
                <Button
                  label={t('Message')}
                  style={{ flex: 1 }}
                  onPress={() => setSheet('message')}
                />
              </View>
            </Footer>
          </>
        )}
      </QueryView>
      {id ? (
        <ShortlistSheet
          talentId={id}
          visible={sheet === 'shortlist'}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {id ? (
        <MessageTalent
          talentId={id}
          talentName={profile.data?.stageName || profile.data?.displayName || t('Talent')}
          visible={sheet === 'message'}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {id ? (
        <ReportSheet
          visible={sheet === 'report'}
          onClose={() => setSheet(null)}
          targetType="TALENT"
          targetId={id}
        />
      ) : null}
      {id && sheet === 'invite' ? (
        <MessageTalent
          talentId={id}
          talentName={profile.data?.displayName ?? ''}
          visible
          invitation
          onClose={() => setSheet(null)}
        />
      ) : null}
      <BottomSheet visible={sheet === 'menu'} onClose={() => setSheet(null)}>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, marginBottom: 8 }}>
          <Pressable
            style={{ padding: 18 }}
            onPress={() => setSheet('report')}
            accessibilityRole="button">
            <AppText style={{ color: colors.primary, fontSize: 16 }}>{t('Report profile')}</AppText>
          </Pressable>
        </View>
      </BottomSheet>
    </Screen>
  );
}
