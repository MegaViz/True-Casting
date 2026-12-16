import { router, useLocalSearchParams } from 'expo-router';
import { Check, Ellipsis } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { catalogLookups, useCatalog, useMedia } from '@/api/account';
import { useThreads } from '@/api/chat';
import {
  useListingDetail,
  useRequestNegotiation,
  useTalentApplication,
  useTalentMe,
  useWithdrawApplication,
} from '@/api/talent';
import type { TalentApplicationDetail } from '@/api/types';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  Footer,
  Header,
  IconButton,
  NoteBox,
  QueryView,
  RemoteAvatar,
  Screen,
  ScrollBody,
  Tag,
  TextField,
  statusLabel,
  statusTone,
} from '@/components/ui';
import { VideoPlayer } from '@/components/ui/VideoPlayer';
import { AuditionSteps } from '@/features/applications/AuditionSteps';
import { Timeline } from '@/features/applications/Timeline';
import { castingAttachment, creatorAttachment } from '@/features/talent/attachments';
import { cityNames, deliverablesSummary, moneyOf } from '@/features/listings/present';
import {
  dateRange,
  dateTime,
  duration,
  paiseToInput,
  rupees,
  shortDate,
  toPaise,
} from '@/lib/format';
import { colors, fonts, radius, useScale } from '@/theme';

/** Figma frames 24–25: application detail. */
export default function ApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useTalentApplication(id);
  const { t } = useTranslation();
  return (
    <Screen>
      {!query.data ? <Header title={t('Application')} /> : null}
      <QueryView query={query}>{(app) => <Detail app={app} />}</QueryView>
    </Screen>
  );
}

function Detail({ app }: { app: TalentApplicationDetail }) {
  const { t } = useTranslation();
  const s = useScale();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const listing = useListingDetail(app.listing.id);
  const me = useTalentMe();
  const threads = useThreads();
  const audition = useMedia(app.audition?.mediaId);
  const withdraw = useWithdrawApplication(app.id);
  const negotiate = useRequestNegotiation(app.id);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const casting = app.listing.type === 'CASTING';
  const open = app.status === 'APPLIED' || app.status === 'SHORTLISTED';
  const thread = threads.items.find((th) => th.listing?.id === app.listing.id);
  const negotiation = app.negotiations[0];
  const l = listing.data;
  const role = l?.roles.find((r) => r.id === app.roleId);
  const paid = l ? l.compensation.type === 'PAID' || l.type === 'CASTING' : false;
  const needsKyc =
    open && paid && me.data && !me.data.kycVerified && me.data.kycStatus !== 'PENDING';

  const final =
    app.status === 'SELECTED'
      ? { label: t('Selected'), meta: dateTime(app.selectedAt), done: true }
      : app.status === 'DECLINED'
        ? { label: t('Declined'), meta: dateTime(app.declinedAt), done: true, negative: true }
        : app.status === 'WITHDRAWN'
          ? { label: t('Withdrawn'), meta: dateTime(app.withdrawnAt), done: true, negative: true }
          : { label: t('Selected'), meta: t('Waiting for update'), done: false };
  const timeline = [
    { label: t('Applied'), meta: dateTime(app.createdAt), done: true },
    app.shortlistedAt
      ? { label: t('Shortlisted'), meta: dateTime(app.shortlistedAt), done: true }
      : {
          label: casting ? t('Under review') : t('Shortlisted'),
          meta: t('Waiting for update'),
          done: false,
        },
    final,
  ];

  const details = l
    ? casting
      ? [
          [t('Role'), role?.title ?? ''],
          [moneyOf(l).label, moneyOf(l).full],
          [t('Dates'), dateRange(l.shoot.start, l.shoot.end)],
          [t('City'), cityNames(l, lookups)],
        ]
      : [
          [t('Deliverables'), deliverablesSummary(l.deliverables)],
          [moneyOf(l).label, moneyOf(l).full],
          [t('Dates'), dateRange(l.shoot.start, l.shoot.end)],
          [t('City'), cityNames(l, lookups)],
        ]
    : [];

  const confirmWithdraw = () =>
    Alert.alert(t('Withdraw application?'), t('The company will no longer see this application.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Withdraw'), style: 'destructive', onPress: () => withdraw.mutate() },
    ]);

  return (
    <>
      <Header
        title={t('Application')}
        right={
          open ? (
            <IconButton label={t('More options')} onPress={() => setMenu(true)}>
              <Ellipsis size={24} color={colors.text} />
            </IconButton>
          ) : undefined
        }
      />
      <ScrollBody contentContainerStyle={{ paddingTop: 18, gap: 16 }}>
        <Pressable
          onPress={() => router.push(`/listing/${app.listing.id}`)}
          accessibilityRole="link">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tag label={casting ? t('Casting Call') : t('Brand Collab')} />
            <Tag label={t(statusLabel(app.status))} tone={statusTone(app.status)} bordered />
          </View>
          <AppText style={[styles.title, { fontSize: s(25), lineHeight: s(30) }]}>
            {app.listing.title}
          </AppText>
          <AppText style={{ color: colors.textSecondary, fontSize: 14, marginTop: 6 }}>
            {t('{{company}} · Applied {{date}}', {
              company: app.listing.company.name,
              date: shortDate(app.createdAt),
            })}
          </AppText>
        </Pressable>

        {needsKyc ? (
          <NoteBox>
            <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
              {t('ID verification needed')}
            </AppText>
            <AppText style={{ color: '#5B4A50', marginTop: 6, lineHeight: 21 }}>
              {t('Companies can select you for paid work only after your ID is verified.')}
            </AppText>
            <Button
              label={t('Verify my ID')}
              size="sm"
              fullWidth={false}
              style={{ marginTop: 12 }}
              onPress={() => router.push('/onboarding/talent/kyc?edit=1')}
            />
          </NoteBox>
        ) : null}

        <Card>
          <AppText style={styles.cardTitle}>{t('Status timeline')}</AppText>
          <Timeline entries={timeline} />
          {app.declineReason ? (
            <AppText variant="small" style={{ marginTop: 12 }}>
              {t('Reason: {{reason}}', { reason: app.declineReason })}
            </AppText>
          ) : null}
        </Card>

        {details.length ? (
          <Card>
            <AppText style={[styles.cardTitle, { marginBottom: 10 }]}>
              {casting ? t('Casting details') : t('Campaign details')}
            </AppText>
            {details
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <View key={label} style={styles.detailRow}>
                  <AppText style={{ fontSize: 14, color: colors.textSecondary }}>{label}</AppText>
                  <AppText style={{ fontSize: 14, flexShrink: 1, textAlign: 'right' }}>
                    {value}
                  </AppText>
                </View>
              ))}
          </Card>
        ) : null}

        <Card>
          <AppText style={styles.cardTitle}>{t('What I submitted')}</AppText>
          <View style={styles.quoteBox}>
            <AppText variant="eyebrow">
              {app.agreedPaise ? t('Agreed amount') : t('My quote')}
            </AppText>
            <AppText style={styles.quote}>
              {rupees(app.agreedPaise ?? app.quotePaise)}
              {role?.payUnit === 'DAY' ? ` / ${t('day')}` : ''}
            </AppText>
          </View>
          {app.pitch ? (
            <AppText style={{ color: colors.textSecondary, fontSize: 14.5, lineHeight: 21 }}>
              {app.pitch}
            </AppText>
          ) : null}
          <View style={styles.attach}>
            <RemoteAvatar
              media={me.data?.profilePhoto}
              name={me.data?.displayName ?? '?'}
              size={44}
              rounded={22}
            />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontSize: 15, fontFamily: fonts.semibold }}>
                {casting ? t('Casting profile attached') : t('Creator profile attached')}
              </AppText>
              <AppText style={{ color: colors.textSecondary, fontSize: 13, marginTop: 3 }}>
                {me.data ? (casting ? castingAttachment(me.data) : creatorAttachment(me.data)) : ''}
              </AppText>
            </View>
            <Check size={20} color={colors.primary} />
          </View>
        </Card>

        {negotiation || open ? (
          <Card>
            <AppText style={styles.cardTitle}>{t('Negotiation')}</AppText>
            {negotiation ? (
              <>
                <View style={styles.negRow}>
                  <AppText variant="eyebrow">{t('Requested')}</AppText>
                  <AppText style={{ fontFamily: fonts.displayBold, fontSize: 20 }}>
                    {rupees(negotiation.requestedPaise)}
                  </AppText>
                  <Tag
                    label={t(statusLabel(negotiation.status))}
                    tone={statusTone(negotiation.status)}
                    bordered
                    style={{ marginLeft: 'auto' }}
                  />
                </View>
                {negotiation.reason ? (
                  <AppText
                    style={{
                      color: colors.textSecondary,
                      fontSize: 15.5,
                      lineHeight: 23,
                      marginTop: 8,
                    }}>
                    {negotiation.reason}
                  </AppText>
                ) : null}
              </>
            ) : (
              <AppText variant="small" style={{ marginTop: 10 }}>
                {t('Not happy with the budget? Ask the company for a different amount.')}
              </AppText>
            )}
            {open && negotiation?.status !== 'PENDING' ? (
              <Button
                label={t('Request a different amount')}
                variant="outline"
                size="md"
                style={{ marginTop: 14 }}
                onPress={() => setSheet(true)}
              />
            ) : null}
          </Card>
        ) : null}

        {app.audition ? (
          <Card>
            <AppText style={styles.cardTitle}>
              {duration(audition.data?.durationMs)
                ? t('Audition take · {{length}}', { length: duration(audition.data?.durationMs) })
                : t('Audition video')}
            </AppText>
            {audition.data?.url ? (
              <VideoPlayer uri={audition.data.url} height={200} style={{ marginTop: 18 }} />
            ) : null}
            <View style={{ marginTop: 16 }}>
              <AuditionSteps status={app.audition.status} />
            </View>
          </Card>
        ) : null}
      </ScrollBody>
      <Footer>
        <Button
          label={thread ? t('Open chat') : t('Waiting for the company to start the chat')}
          disabled={!thread}
          onPress={() => thread && router.push(`/chat/${thread.id}`)}
        />
      </Footer>

      <BottomSheet visible={menu} onClose={() => setMenu(false)}>
        <Pressable
          style={styles.menuItem}
          accessibilityRole="button"
          onPress={() => {
            setMenu(false);
            confirmWithdraw();
          }}>
          <AppText style={{ fontSize: 16, color: colors.primary }}>
            {t('Withdraw application')}
          </AppText>
        </Pressable>
      </BottomSheet>

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        eyebrow={t('Negotiate')}
        title={t('Request a different amount')}
        footer={
          <Button
            label={t('Send request')}
            loading={negotiate.isPending}
            disabled={!toPaise(amount) || reason.trim().length < 5}
            onPress={() =>
              negotiate.mutate(
                { requestedPaise: toPaise(amount) ?? 0, reason: reason.trim() },
                { onSuccess: () => setSheet(false) }
              )
            }
          />
        }>
        <TextField
          label={t('Your preferred amount (₹)')}
          required
          value={amount ? `₹${amount}` : ''}
          onChangeText={(v) => {
            const paise = toPaise(v);
            setAmount(paise ? paiseToInput(paise) : '');
          }}
          keyboardType="number-pad"
        />
        <View style={{ height: 14 }} />
        <TextField
          label={t('Why this amount? *')}
          multiline
          value={reason}
          onChangeText={setReason}
          error={
            reason.length > 0 && reason.trim().length < 5
              ? t('Write at least 5 characters ({{count}} more needed).', {
                  count: 5 - reason.trim().length,
                })
              : undefined
          }
          maxLength={500}
          placeholder={t('Explain extra deliverables, reach or production effort.')}
        />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.displayBold, letterSpacing: -0.5, color: colors.ink, marginTop: 10 },
  cardTitle: { fontFamily: fonts.displaySemi, fontSize: 17 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  quoteBox: {
    marginTop: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quote: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    letterSpacing: -0.4,
    color: colors.ink,
    marginTop: 4,
  },
  attach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  negRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  menuItem: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: 18,
    height: 48,
    justifyContent: 'center',
    marginBottom: 8,
  },
});
