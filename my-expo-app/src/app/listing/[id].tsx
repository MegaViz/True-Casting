import { router, useLocalSearchParams } from 'expo-router';
import { Check, Ellipsis } from '@/components/icons';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { newId } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { useApply, useListingDetail, useTalentMe } from '@/api/talent';
import type { ListingDetail } from '@/api/types';
import { ReportSheet } from '@/components/safety/ReportSheet';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  Footer,
  Header,
  IconButton,
  InlineError,
  NoteBox,
  QueryView,
  RemoteAvatar,
  Screen,
  ScrollBody,
  Tag,
  TextField,
} from '@/components/ui';
import { ApprovalCard } from '@/components/system/ApprovalCard';
import { ListingBody } from '@/features/listings/ListingBody';
import { deliverablesSummary, moneyOf } from '@/features/listings/present';
import { shareListing } from '@/features/listings/share';
import { dateRange, paiseToInput, rupees, toPaise } from '@/lib/format';
import { toast } from '@/state/toast';
import { creatorAttachment } from '@/features/talent/attachments';
import { colors, fonts, radius } from '@/theme';

/** Figma frames 20–22: listing detail with negotiate and "Review and apply" sheets. */
export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useListingDetail(id);
  const { t } = useTranslation();
  return (
    <Screen>
      {!query.data ? <Header title={t('Opportunity')} /> : null}
      <QueryView query={query}>{(listing) => <Detail listing={listing} />}</QueryView>
    </Screen>
  );
}

function Detail({ listing }: { listing: ListingDetail }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const me = useTalentMe();
  const apply = useApply();
  const idempotencyKey = useRef(newId());
  const collab = listing.type === 'COLLAB';
  const budget = listing.compensation.budgetMaxPaise ?? listing.compensation.budgetMinPaise;

  const [sheet, setSheet] = useState<null | 'negotiate' | 'apply' | 'menu' | 'report'>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [negotiation, setNegotiation] = useState<{ paise: number; reason: string } | null>(null);
  const [quote, setQuote] = useState(paiseToInput(budget));
  const [pitch, setPitch] = useState('');
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existing = listing.myApplication[0];
  const closed = !listing.acceptingApplications || listing.status !== 'LIVE';
  const money = moneyOf(listing);

  const submit = () => {
    setError(null);
    const quotePaise = toPaise(quote) ?? undefined;
    apply.mutate(
      {
        listingId: listing.id,
        quotePaise,
        pitch: pitch.trim() || undefined,
        negotiation: negotiation
          ? { requestedPaise: negotiation.paise, reason: negotiation.reason }
          : undefined,
        disclosures: {
          ad: listing.disclosureTexts.ad?.version,
          guardianNotice: listing.hasChildRoles || undefined,
        },
        idempotencyKey: idempotencyKey.current,
      },
      {
        onSuccess: (application) => {
          setSheet(null);
          toast.success(t('Application submitted'));
          router.replace(`/application/${application.id}`);
        },
        onError: (e) => setError(errorMessage(e)),
      }
    );
  };

  const finalPaise = negotiation?.paise ?? toPaise(quote);
  const profile = me.data;

  return (
    <>
      <Header
        title={collab ? t('Brand Collab') : t('Casting Call')}
        right={
          <IconButton label={t('More options')} onPress={() => setSheet('menu')}>
            <Ellipsis size={24} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollBody contentContainerStyle={{ paddingTop: 16 }}>
        <ListingBody listing={listing} lookups={lookups} />
        {negotiation ? (
          <View style={styles.requested}>
            <AppText variant="eyebrow">{t('Requested')}</AppText>
            <AppText style={{ fontFamily: fonts.bold, fontSize: 17 }}>
              {rupees(negotiation.paise)}
            </AppText>
            <Tag
              label={t('Sent with your application')}
              tone="pending"
              bordered
              style={{ marginLeft: 'auto' }}
            />
          </View>
        ) : null}
      </ScrollBody>

      <Footer style={{ flexDirection: 'row', gap: 12 }}>
        {existing ? (
          <Button
            label={t('View application')}
            arrow
            onPress={() => router.push(`/application/${existing.id}`)}
          />
        ) : closed ? (
          <Button label={t('Applications closed')} disabled />
        ) : profile && profile.kycStatus !== 'APPROVED' ? (
          // Applying waits for an admin-approved ID.
          <View style={{ flex: 1 }}>
            <ApprovalCard kind="talent" status={profile.kycStatus} />
          </View>
        ) : collab ? (
          <>
            <Button
              label={t('Negotiate')}
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => setSheet('negotiate')}
            />
            <Button
              label={t('Apply')}
              arrow
              style={{ flex: 1.6 }}
              onPress={() => {
                setAck(false);
                setSheet('apply');
              }}
            />
          </>
        ) : (
          <Button label={t('Apply')} arrow onPress={() => router.push(`/apply/${listing.id}`)} />
        )}
      </Footer>

      <BottomSheet
        visible={sheet === 'negotiate'}
        onClose={() => setSheet(null)}
        eyebrow={t('Negotiate')}
        title={t('Request a different amount')}
        footer={
          <Button
            label={t('Send request')}
            disabled={!toPaise(amount) || reason.trim().length < 5}
            onPress={() => {
              const paise = toPaise(amount);
              if (!paise) return;
              setNegotiation({ paise, reason: reason.trim() });
              setSheet('apply');
            }}
          />
        }>
        <View style={styles.offered}>
          <AppText style={{ color: colors.textOnDarkMuted, fontSize: 13.5 }}>
            {t('Offered budget')}
          </AppText>
          <AppText
            style={{ color: '#FFF', fontFamily: fonts.displayBold, fontSize: 24, marginTop: 4 }}>
            {money.full}
          </AppText>
        </View>
        <AppText style={styles.sheetLabel}>{t('Your preferred amount (₹)')}</AppText>
        <TextField
          value={amount ? `₹${amount}` : ''}
          onChangeText={(v) => {
            const paise = toPaise(v);
            setAmount(paise ? paiseToInput(paise) : '');
          }}
          placeholder="₹32,000"
          keyboardType="number-pad"
        />
        <AppText style={styles.sheetLabel}>{t('Why this amount? *')}</AppText>
        <TextField
          multiline
          value={reason}
          onChangeText={setReason}
          maxLength={500}
          placeholder={t('Explain extra deliverables, reach or production effort.')}
        />
        <AppText variant="caption" style={{ marginTop: 10 }}>
          {t('Your request is sent with your application. The company accepts or declines it.')}
        </AppText>
      </BottomSheet>

      <BottomSheet
        visible={sheet === 'apply'}
        onClose={() => setSheet(null)}
        eyebrow={t('Final confirmation')}
        title={t('Review and apply')}
        footer={
          <Button
            label={t('Submit application')}
            disabled={!ack}
            loading={apply.isPending}
            onPress={submit}
          />
        }>
        <Card style={styles.profileRow}>
          <RemoteAvatar
            media={profile?.profilePhoto}
            name={profile?.displayName ?? '?'}
            size={46}
            rounded={23}
          />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 15.5, fontFamily: fonts.semibold }}>
              {profile?.stageName || profile?.displayName}
            </AppText>
            <AppText style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>
              {profile ? t('{{items}} attached', { items: creatorAttachment(profile) }) : ''}
            </AppText>
          </View>
          <Check size={20} color={colors.primary} />
        </Card>
        <AppText style={styles.sheetLabel}>{t('My quote (₹)')}</AppText>
        <TextField
          value={quote ? `₹${quote}` : ''}
          onChangeText={(v) => {
            const paise = toPaise(v);
            setQuote(paise ? paiseToInput(paise) : '');
          }}
          keyboardType="number-pad"
        />
        <AppText style={styles.sheetLabel}>{t('Pitch (optional)')}</AppText>
        <TextField
          multiline
          value={pitch}
          onChangeText={setPitch}
          maxLength={1000}
          placeholder={t('Why are you a great fit? Mention availability.')}
        />
        <View style={styles.final}>
          <View style={styles.finalTop}>
            <View>
              <AppText style={styles.finalLabel}>{t('FINAL AMOUNT')}</AppText>
              <AppText style={styles.finalValue}>{rupees(finalPaise)}</AppText>
            </View>
            <Tag
              label={negotiation ? t('Negotiated quote') : t('My quote')}
              style={{ backgroundColor: '#FFF0F3' }}
            />
          </View>
          <View style={styles.finalBody}>
            <AppText style={{ fontSize: 16, marginBottom: 6 }}>{t('Confirmed terms')}</AppText>
            {[
              deliverablesSummary(listing.deliverables),
              dateRange(listing.shoot.start, listing.shoot.end)
                ? t('Campaign: {{dates}}', {
                    dates: dateRange(listing.shoot.start, listing.shoot.end),
                  })
                : null,
              profile ? t('{{items}} attached', { items: creatorAttachment(profile) }) : null,
            ]
              .filter(Boolean)
              .map((term) => (
                <View key={term} style={styles.term}>
                  <Check size={18} color={colors.primary} />
                  <AppText style={{ color: colors.textSecondary, fontSize: 15, flex: 1 }}>
                    {term}
                  </AppText>
                </View>
              ))}
          </View>
        </View>
        {listing.disclosures.adText ? (
          <NoteBox>
            <AppText>{listing.disclosures.adText}</AppText>
          </NoteBox>
        ) : null}
        <Pressable
          style={styles.ack}
          onPress={() => setAck((a) => !a)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: ack }}>
          <Checkbox checked={ack} onChange={setAck} />
          <AppText style={{ flex: 1, color: colors.textSecondary, fontSize: 15, lineHeight: 22 }}>
            {listing.disclosures.adDisclosureRequired
              ? t(
                  'I acknowledge the final amount, deliverables, disclosures and ASCI #ad guidelines.'
                )
              : t('I acknowledge the final amount and deliverables.')}
          </AppText>
        </Pressable>
        <InlineError message={error} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'menu'} onClose={() => setSheet(null)}>
        <View style={styles.menu}>
          <Pressable
            style={styles.menuItem}
            accessibilityRole="button"
            onPress={() => {
              setSheet(null);
              void shareListing(listing);
            }}>
            <AppText style={{ fontSize: 16 }}>{t('Share listing')}</AppText>
          </Pressable>
          <Pressable
            style={[styles.menuItem, styles.menuBorder]}
            accessibilityRole="button"
            onPress={() => setSheet('report')}>
            <AppText style={{ fontSize: 16, color: colors.primary }}>{t('Report listing')}</AppText>
          </Pressable>
        </View>
      </BottomSheet>

      <ReportSheet
        visible={sheet === 'report'}
        onClose={() => setSheet(null)}
        targetType="LISTING"
        targetId={listing.id}
      />
    </>
  );
}

const styles = StyleSheet.create({
  requested: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radius.lg,
  },
  offered: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  sheetLabel: { fontFamily: fonts.medium, fontSize: 14, marginTop: 14, marginBottom: 6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  final: {
    marginTop: 14,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  finalTop: {
    backgroundColor: colors.ink,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  finalLabel: { color: '#D0D0D6', fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1.2 },
  finalValue: { color: '#FFF', fontFamily: fonts.displayBold, fontSize: 24, marginTop: 4 },
  finalBody: { backgroundColor: colors.surface, padding: 16, gap: 8 },
  term: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ack: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 16 },
  menu: { backgroundColor: colors.surface, borderRadius: radius.lg, marginBottom: 8 },
  menuItem: { paddingHorizontal: 18, height: 48, justifyContent: 'center' },
  menuBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
});
