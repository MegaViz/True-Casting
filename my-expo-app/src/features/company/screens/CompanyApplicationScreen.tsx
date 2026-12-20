import { useLocalSearchParams } from 'expo-router';
import { Ellipsis, PlayCircle } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { catalogLookups, useBlockMember, useCatalog } from '@/api/account';
import {
  useApplicationDecision,
  useAuditionUrl,
  useBillingCatalog,
  useCompanyApplication,
  useCompanyTimeline,
  useDeclineApplication,
  useNegotiationDecision,
  useOwnListing,
} from '@/api/company';
import { errorMessage, hasCode } from '@/api/errors';
import type { ApplicationDetail } from '@/api/types';
import { ReportSheet } from '@/components/common/ReportSheet';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  Footer,
  Header,
  IconButton,
  InlineError,
  NoteBox,
  QueryView,
  RemoteAvatar,
  Screen,
  ScrollBody,
  StatusBadge,
  TextField,
} from '@/components/ui';
import { VideoPlayer } from '@/components/ui/VideoPlayer';
import { AuditionSteps } from '@/components/common/AuditionSteps';
import { ShortlistSheet } from '@/features/company/components/ShortlistSheet';
import { UnlockSheet, useUnlockFlow } from '@/components/common/UnlockChat';
import { TalentProfileView } from '@/components/common/TalentProfileView';
import { dateTime, duration, rupees } from '@/lib/format';
import { colors, fonts, radius } from '@/theme';

/** Applicant detail with every company decision (§6.3, §R4). */
export default function CompanyApplication() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCompanyApplication(id);
  const { t } = useTranslation();
  return (
    <Screen>
      {!query.data ? <Header title={t('Applicant')} /> : null}
      <QueryView query={query}>{(app) => <Detail app={app} />}</QueryView>
    </Screen>
  );
}

function Detail({ app }: { app: ApplicationDetail }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const listing = useOwnListing(app.listingId);
  const timeline = useCompanyTimeline(app.id);
  const shortlist = useApplicationDecision(app.id, 'shortlist');
  const select = useApplicationDecision(app.id, 'select');
  const complete = useApplicationDecision(app.id, 'complete');
  const decline = useDeclineApplication(app.id);
  const negotiation = useNegotiationDecision(app.id);
  const block = useBlockMember();
  const pricing = useBillingCatalog();
  const [showAudition, setShowAudition] = useState(false);
  const audition = useAuditionUrl(app.id, showAudition);
  const unlock = useUnlockFlow(app.listingId, app.talentId);
  const [sheet, setSheet] = useState<null | 'menu' | 'decline' | 'report' | 'shortlist'>(null);
  const [reason, setReason] = useState('');
  const [kycBlocked, setKycBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name =
    app.profile?.stageName ||
    app.profile?.displayName ||
    app.profileSnapshot?.displayName ||
    t('Talent');
  const pending = app.negotiations.find((n) => n.status === 'PENDING');
  const role = listing.data?.roles.find((r) => r.id === app.roleId);

  const cost = pricing.data?.unlockCost ?? 1;

  const doSelect = () => {
    setError(null);
    select.mutate(undefined, {
      onError: (e) => {
        if (hasCode(e, 'KYC_REQUIRED')) setKycBlocked(true);
        else setError(errorMessage(e));
      },
    });
  };

  return (
    <>
      <Header
        title={t('Applicant')}
        right={
          <IconButton label={t('More options')} onPress={() => setSheet('menu')}>
            <Ellipsis size={24} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollBody contentContainerStyle={{ paddingTop: 12, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RemoteAvatar media={app.profile?.profilePhoto} name={name} size={48} rounded={14} />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontFamily: fonts.displaySemi, fontSize: 18 }}>{name}</AppText>
            <AppText variant="small">
              {[listing.data?.title, role?.title].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          <StatusBadge status={app.status} />
        </View>

        <Card>
          <AppText variant="eyebrow">{app.agreedPaise ? t('Agreed amount') : t('Quote')}</AppText>
          <AppText style={styles.quote}>
            {rupees(app.agreedPaise ?? app.quotePaise)}
            {role?.payUnit === 'DAY' ? ` / ${t('day')}` : ''}
          </AppText>
          {app.pitch ? (
            <AppText style={{ color: colors.textSecondary, lineHeight: 23 }}>{app.pitch}</AppText>
          ) : null}
        </Card>

        {pending ? (
          <Card style={{ gap: 10 }}>
            <AppText style={styles.cardTitle}>{t('Negotiation request')}</AppText>
            <AppText style={{ fontFamily: fonts.displayBold, fontSize: 20 }}>
              {rupees(pending.requestedPaise)}
            </AppText>
            {pending.reason ? (
              <AppText style={{ color: colors.textSecondary }}>{pending.reason}</AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
              <Button
                label={t('Decline')}
                variant="outline"
                size="md"
                style={{ flex: 1 }}
                loading={negotiation.isPending && negotiation.variables?.decision === 'decline'}
                onPress={() =>
                  negotiation.mutate({ negotiationId: pending.id, decision: 'decline' })
                }
              />
              <Button
                label={t('Accept')}
                size="md"
                style={{ flex: 1 }}
                loading={negotiation.isPending && negotiation.variables?.decision === 'accept'}
                onPress={() =>
                  negotiation.mutate({ negotiationId: pending.id, decision: 'accept' })
                }
              />
            </View>
          </Card>
        ) : null}

        {app.audition ? (
          <Card style={{ gap: 12 }}>
            <AppText style={styles.cardTitle}>
              {duration(audition.data?.media?.durationMs)
                ? t('Audition take · {{length}}', {
                    length: duration(audition.data?.media?.durationMs),
                  })
                : t('Audition video')}
            </AppText>
            {showAudition && audition.data?.media?.url ? (
              <VideoPlayer uri={audition.data.media.url} height={220} />
            ) : (
              <Pressable
                style={styles.video}
                onPress={() => setShowAudition(true)}
                accessibilityRole="button"
                accessibilityLabel={t('Watch audition')}>
                <PlayCircle size={44} color="#FFF" strokeWidth={1.6} />
                <AppText style={{ color: '#FFF', marginTop: 10 }}>
                  {audition.isFetching ? t('Loading…') : t('Watch audition')}
                </AppText>
              </Pressable>
            )}
            <AuditionSteps status={app.audition.status} />
          </Card>
        ) : null}

        {kycBlocked ? (
          <NoteBox>
            <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
              {t('ID verification pending')}
            </AppText>
            <AppText style={{ color: '#5B4A50', marginTop: 6, lineHeight: 21 }}>
              {t(
                'This talent must complete ID verification before selection for paid work. We have notified them.'
              )}
            </AppText>
          </NoteBox>
        ) : null}
        <InlineError message={error} />

        {timeline.data?.items.length ? (
          <Card>
            <AppText style={styles.cardTitle}>{t('History')}</AppText>
            {timeline.data.items.map((e) => (
              <View key={e.id} style={styles.event}>
                <StatusBadge status={e.toStatus} size="xs" />
                <AppText variant="small" style={{ flex: 1, textAlign: 'right' }}>
                  {dateTime(e.createdAt)}
                </AppText>
              </View>
            ))}
          </Card>
        ) : null}

        {app.profile ? (
          <TalentProfileView profile={app.profile} catalog={catalog.data} lookups={lookups} />
        ) : (
          <NoteBox tone="beige">
            <AppText style={{ color: colors.textSecondary }}>
              {t(
                'The full profile is no longer visible. The details submitted with the application are shown above.'
              )}
            </AppText>
          </NoteBox>
        )}
      </ScrollBody>

      <Footer style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            label={
              unlock.existing
                ? t('Open chat')
                : cost === 1
                  ? t('Unlock · 1 credit')
                  : t('Unlock · {{count}} credits', { count: cost })
            }
            variant="outline"
            style={{ flex: 1 }}
            onPress={unlock.start}
          />
          {app.status === 'APPLIED' ? (
            <Button
              label={t('Shortlist')}
              variant="outline"
              style={{ flex: 1 }}
              loading={shortlist.isPending}
              onPress={() => shortlist.mutate()}
            />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {app.status === 'APPLIED' || app.status === 'SHORTLISTED' ? (
            <Button
              label={t('Select')}
              style={{ flex: 1 }}
              loading={select.isPending}
              onPress={doSelect}
            />
          ) : app.status === 'SELECTED' && !app.completedAt ? (
            <Button
              label={t('Mark completed')}
              style={{ flex: 1 }}
              loading={complete.isPending}
              onPress={() => complete.mutate()}
            />
          ) : null}
        </View>
        {app.status === 'APPLIED' || app.status === 'SHORTLISTED' ? (
          <Button label={t('Decline')} variant="ghost" onPress={() => setSheet('decline')} />
        ) : null}
      </Footer>

      <UnlockSheet
        listingId={app.listingId}
        talentId={app.talentId}
        talentName={name}
        visible={unlock.open}
        onClose={unlock.close}
      />
      <ShortlistSheet
        talentId={app.talentId}
        visible={sheet === 'shortlist'}
        onClose={() => setSheet(null)}
      />
      <ReportSheet
        visible={sheet === 'report'}
        onClose={() => setSheet(null)}
        targetType="TALENT"
        targetId={app.talentId}
      />
      <BottomSheet visible={sheet === 'menu'} onClose={() => setSheet(null)}>
        <View style={styles.menu}>
          <MenuRow label={t('Save to shortlist')} onPress={() => setSheet('shortlist')} />
          <MenuRow label={t('Report')} danger onPress={() => setSheet('report')} />
          {app.talentMemberId ? (
            <MenuRow
              label={t('Block')}
              onPress={() => {
                setSheet(null);
                if (app.talentMemberId) block.mutate(app.talentMemberId);
              }}
            />
          ) : null}
        </View>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'decline'}
        onClose={() => setSheet(null)}
        eyebrow={t('Decline')}
        title={t('Decline this application?')}
        footer={
          <Button
            label={t('Decline')}
            loading={decline.isPending}
            onPress={() =>
              decline.mutate(reason.trim() || undefined, { onSuccess: () => setSheet(null) })
            }
          />
        }>
        <TextField
          label={t('Reason (optional, shown to the talent)')}
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={500}
        />
      </BottomSheet>
    </>
  );
}

function MenuRow({
  label,
  onPress,
  danger,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable style={styles.menuItem} onPress={onPress} accessibilityRole="button">
      <AppText style={{ fontSize: 16, color: danger ? colors.primary : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  quote: { fontFamily: fonts.displayBold, fontSize: 24, marginTop: 4, marginBottom: 4 },
  cardTitle: { fontFamily: fonts.displaySemi, fontSize: 17 },
  video: {
    height: 160,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    marginTop: 4,
  },
  menu: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    marginBottom: 8,
    overflow: 'hidden',
  },
  menuItem: {
    paddingHorizontal: 18,
    height: 48,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
});
