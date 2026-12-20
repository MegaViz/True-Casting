import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useBillingCatalog } from '@/api/company';
import type { CompensationType } from '@/api/types';
import { AppText, Checkbox, NoteBox, SelectField, TextField } from '@/components/ui';
import { paiseToInput, rupees, toPaise } from '@/lib/format';
import { colors, fonts } from '@/theme';
import { Chips, Label, multiLabel } from '@/features/company/components/listing-editor/StepFields';
import type { DraftStepProps } from '@/features/company/components/listing-editor/useListingDraft';

const COLLAB_PAY: CompensationType[] = ['PAID', 'BARTER', 'AFFILIATE', 'REIMBURSEMENT'];
const CASTING_PAY: CompensationType[] = ['PAID', 'UNPAID'];
const PAY_LABEL: Record<CompensationType, string> = {
  PAID: 'Paid',
  BARTER: 'Barter',
  AFFILIATE: 'Affiliate',
  REIMBURSEMENT: 'Reimbursement',
  UNPAID: 'Unpaid',
};

export function BudgetStep({
  d,
  set,
  collab,
  lookups,
  setPicker,
  owner,
}: DraftStepProps & { owner: boolean }) {
  const { t } = useTranslation();
  const billing = useBillingCatalog();
  return (
    <View style={{ gap: 16 }}>
      {owner ? (
        <View>
          <Label>{t('Listing type')}</Label>
          <Chips
            options={[
              { value: '', label: t('Free') },
              ...(billing.data?.promotions ?? []).map((item) => ({
                value: item.code,
                label: `${item.label} · ${rupees(item.totalPaise)}`,
              })),
            ]}
            value={[d.promotionCode ?? '']}
            onChange={([value]) => set({ promotionCode: value || null })}
          />
        </View>
      ) : null}
      {collab ? (
        <TextField
          label={t('Your #ad disclosure (optional)')}
          value={d.adDisclosureText}
          onChangeText={(adDisclosureText) => set({ adDisclosureText })}
          multiline
          maxLength={500}
        />
      ) : null}
      <View>
        <Label>{t('Pay type')}</Label>
        <Chips
          options={(collab ? COLLAB_PAY : CASTING_PAY).map((p) => ({
            value: p,
            label: t(PAY_LABEL[p]),
          }))}
          value={d.compensationType ? [d.compensationType] : []}
          onChange={([v]) => set({ compensationType: v ?? null })}
        />
      </View>
      {collab && d.compensationType === 'PAID' ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TextField
            label={t('Budget from (₹)')}
            value={d.budgetMin ? `₹${d.budgetMin}` : ''}
            onChangeText={(v) => set({ budgetMin: paiseToInput(toPaise(v)) })}
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
          <TextField
            label={t('Budget to (₹)')}
            value={d.budgetMax ? `₹${d.budgetMax}` : ''}
            onChangeText={(v) => set({ budgetMax: paiseToInput(toPaise(v)) })}
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
        </View>
      ) : null}
      {collab && d.compensationType === 'BARTER' ? (
        <>
          <TextField
            label={t('What the creator gets')}
            value={d.barterDetails}
            onChangeText={(v) => set({ barterDetails: v })}
            multiline
            maxLength={1000}
          />
          <TextField
            label={t('Value (₹)')}
            value={d.barterValue ? `₹${d.barterValue}` : ''}
            onChangeText={(v) => set({ barterValue: paiseToInput(toPaise(v)) })}
            keyboardType="number-pad"
          />
        </>
      ) : null}
      {collab && d.compensationType === 'AFFILIATE' ? (
        <TextField
          label={t('Affiliate terms')}
          value={d.affiliateTerms}
          onChangeText={(v) => set({ affiliateTerms: v })}
          multiline
          maxLength={1000}
        />
      ) : null}
      {collab && d.compensationType === 'REIMBURSEMENT' ? (
        <TextField
          label={t('Reimbursement cap (₹)')}
          value={d.reimbursementCap ? `₹${d.reimbursementCap}` : ''}
          onChangeText={(v) => set({ reimbursementCap: paiseToInput(toPaise(v)) })}
          keyboardType="number-pad"
        />
      ) : null}
      {collab ? (
        <NoteBox>
          <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
            {t('#ad disclosure')}
          </AppText>
          <AppText style={{ color: '#5B4A50', marginTop: 6, lineHeight: 21 }}>
            {t(
              'Talent must accept the ASCI #ad disclosure when applying. It is shown on your listing.'
            )}
          </AppText>
        </NoteBox>
      ) : (
        <>
          <SelectField
            label={t('Scene disclosures')}
            value={multiLabel(d.sceneCodes, lookups.scene)}
            placeholder={t('None')}
            strongValue
            showChevron
            onPress={() => setPicker('scenes')}
          />
          <TextField
            label={t('Content disclosure (optional)')}
            value={d.contentDisclosure}
            onChangeText={(v) => set({ contentDisclosure: v })}
            multiline
            maxLength={1000}
          />
          <Pressable
            style={{ flexDirection: 'row', gap: 12 }}
            onPress={() => set({ sceneConfirmed: !d.sceneConfirmed })}>
            <Checkbox checked={d.sceneConfirmed} onChange={(v) => set({ sceneConfirmed: v })} />
            <AppText style={{ flex: 1, color: colors.textSecondary, lineHeight: 21 }}>
              {t(
                'I confirm these scene disclosures are complete. Talent see them before applying.'
              )}
            </AppText>
          </Pressable>
        </>
      )}
    </View>
  );
}
