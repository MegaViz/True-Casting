import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import type { DeliverableKind, ListingRoleInput } from '@/api/types';
import { Minus, Plus } from '@/components/icons';
import { AppText, Card, SelectField, TextField } from '@/components/ui';
import { emptyRole, RoleSheet } from '@/features/company/components/RoleSheet';
import {
  ageRange,
  DELIVERABLE_KINDS,
  deliverableLabel,
  genderLabel,
  GENDERS,
  rolePay,
} from '@/lib/listingPresent';
import { colors, fonts, radius } from '@/theme';
import { Chips, Label, multiLabel } from '@/features/company/components/listing-editor/StepFields';
import type { DraftStepProps } from '@/features/company/components/listing-editor/useListingDraft';

export function RequirementsStep({ d, set, collab, lookups, setPicker }: DraftStepProps) {
  const { t } = useTranslation();

  const [roleEdit, setRoleEdit] = useState<{ index: number; role: ListingRoleInput } | null>(null);
  const deliverableCount = (kind: DeliverableKind) =>
    d.deliverables.find((x) => x.kind === kind)?.count ?? 0;
  const setDeliverable = (kind: DeliverableKind, count: number) => {
    const rest = d.deliverables.filter((x) => x.kind !== kind);
    set({ deliverables: count > 0 ? [...rest, { kind, count }] : rest });
  };

  return collab ? (
    <View style={{ gap: 18 }}>
      <View>
        <Label>{t('Deliverables')}</Label>
        <Card padded={false}>
          {DELIVERABLE_KINDS.filter((k) => k !== 'OTHER').map((kind, i) => (
            <View key={kind} style={[styles.counter, i > 0 && styles.border]}>
              <AppText style={{ flex: 1 }}>{deliverableLabel(kind, 2)}</AppText>
              <Pressable
                accessibilityLabel={t('Fewer')}
                style={styles.step}
                onPress={() => setDeliverable(kind, Math.max(0, deliverableCount(kind) - 1))}>
                <Minus size={16} color={colors.text} />
              </Pressable>
              <AppText style={{ width: 28, textAlign: 'center', fontFamily: fonts.bold }}>
                {deliverableCount(kind)}
              </AppText>
              <Pressable
                accessibilityLabel={t('More')}
                style={styles.step}
                onPress={() => setDeliverable(kind, deliverableCount(kind) + 1)}>
                <Plus size={16} color={colors.text} />
              </Pressable>
            </View>
          ))}
        </Card>
      </View>
      <TextField
        label={t('Minimum followers')}
        value={d.followerMin}
        onChangeText={(v) => set({ followerMin: v.replace(/\D/g, '') })}
        keyboardType="number-pad"
        placeholder="50000"
      />
      <TextField
        label={t('Maximum followers')}
        value={d.followerMax}
        onChangeText={(value) => set({ followerMax: value.replace(/\D/g, '') })}
        keyboardType="number-pad"
      />
      <SelectField
        label={t('Niche')}
        value={multiLabel(d.nicheCodes, lookups.niche)}
        placeholder={t('Select')}
        strongValue
        showChevron
        onPress={() => setPicker('niches')}
      />
      <View>
        <Label>{t('Gender preference')}</Label>
        <Chips
          multiple
          options={GENDERS.map((g) => ({ value: g.value, label: t(g.label) }))}
          value={d.genderPref}
          onChange={(v) => set({ genderPref: v })}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TextField
          label={t('Age from')}
          value={d.ageMin}
          onChangeText={(v) => set({ ageMin: v.replace(/\D/g, '').slice(0, 2) })}
          keyboardType="number-pad"
          containerStyle={{ flex: 1 }}
        />
        <TextField
          label={t('Age to')}
          value={d.ageMax}
          onChangeText={(v) => set({ ageMax: v.replace(/\D/g, '').slice(0, 2) })}
          keyboardType="number-pad"
          containerStyle={{ flex: 1 }}
        />
      </View>
    </View>
  ) : (
    <View style={{ gap: 12 }}>
      {d.roles.map((role, index) => (
        <Card
          key={`${role.title}-${index}`}
          onPress={() => setRoleEdit({ index, role })}
          style={{ gap: 6 }}>
          <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{role.title}</AppText>
          <AppText variant="small">
            {[
              genderLabel(role.gender),
              ageRange(role.ageMin, role.ageMax),
              rolePay({ ...role, id: '' }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          {role.isChildRole || role.auditionRequired ? (
            <AppText variant="caption">
              {[
                role.isChildRole ? t('Child role') : null,
                role.auditionRequired ? t('Audition required') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          ) : null}
        </Card>
      ))}
      <Pressable
        style={styles.addRole}
        onPress={() => setRoleEdit({ index: -1, role: emptyRole() })}
        accessibilityRole="button">
        <Plus size={20} color={colors.primary} />
        <AppText style={{ color: colors.primary, fontFamily: fonts.semibold }}>
          {t('Add a role')}
        </AppText>
      </Pressable>
      <RoleSheet
        value={roleEdit?.role ?? null}
        onClose={() => setRoleEdit(null)}
        onDelete={
          roleEdit && roleEdit.index >= 0
            ? () => {
                set({ roles: d.roles.filter((_, i) => i !== roleEdit.index) });
                setRoleEdit(null);
              }
            : undefined
        }
        onSave={(role) => {
          if (!roleEdit) return;
          set({
            roles:
              roleEdit.index >= 0
                ? d.roles.map((r, i) => (i === roleEdit.index ? role : r))
                : [...d.roles, role],
          });
          setRoleEdit(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.divider },
  step: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRole: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
});
