import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Gender, ListingRoleInput } from '@/api/types';
import {
  AppText,
  BottomSheet,
  Button,
  InlineError,
  SelectChip,
  TextField,
  Toggle,
} from '@/components/ui';
import { GENDERS } from '@/features/listings/present';
import { paiseToInput, toPaise } from '@/lib/format';
import { useFieldErrors } from '@/lib/useFieldErrors';
import { length } from '@truecasting/validation';
import { fonts } from '@/theme';

export const emptyRole = (): ListingRoleInput => ({
  title: '',
  gender: null,
  ageMin: null,
  ageMax: null,
  isChildRole: false,
  description: null,
  payPaise: null,
  payUnit: 'DAY',
  openings: 1,
  auditionRequired: false,
  auditionInstructions: null,
});

const num = (v: string) => {
  const n = Number(v.replace(/\D/g, ''));
  return n > 0 ? n : null;
};

/** Add or edit one casting role. */
interface RoleSheetProps {
  value: ListingRoleInput | null;
  onSave: (role: ListingRoleInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function RoleSheet(props: RoleSheetProps) {
  return props.value ? <RoleForm {...props} value={props.value} /> : null;
}

function RoleForm({
  value,
  onSave,
  onDelete,
  onClose,
}: RoleSheetProps & { value: ListingRoleInput }) {
  const { t } = useTranslation();
  const [role, setRole] = useState<ListingRoleInput>(value);
  const [error, setError] = useState<string | null>(null);
  const patch = (p: Partial<ListingRoleInput>) => setRole((r) => ({ ...r, ...p }));
  const form = useFieldErrors(
    {
      title: {
        label: 'Role title',
        required: true,
        rules: [length('Role title', { min: 2, max: 120 })],
      },
      ageMax: {
        label: 'Age to',
        rules: [
          (v: string) =>
            role.ageMin && Number(v) < role.ageMin
              ? 'Must be the same as or higher than the starting age.'
              : undefined,
        ],
      },
      auditionInstructions: { label: 'Audition instructions', required: role.auditionRequired },
    },
    {
      title: role.title,
      ageMax: role.ageMax ? String(role.ageMax) : '',
      auditionInstructions: role.auditionRequired ? (role.auditionInstructions ?? '') : '',
    }
  );

  const save = () => {
    setError(null);
    if (!form.validate()) return;
    if (role.isChildRole && (!role.ageMax || role.ageMax >= 18))
      return setError(t('Child roles need an age range under 18.'));
    if (!role.isChildRole && role.ageMin !== null && role.ageMin < 18)
      return setError(t('Roles for under-18s must be marked as child roles.'));
    onSave({ ...role, title: role.title.trim() });
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      eyebrow={t('Casting role')}
      title={value.title ? t('Edit role') : t('Add a role')}
      footer={
        <View style={{ gap: 10 }}>
          <Button label={t('Save role')} onPress={save} />
          {onDelete ? <Button label={t('Remove role')} variant="ghost" onPress={onDelete} /> : null}
        </View>
      }>
      <View style={{ gap: 14 }}>
        <TextField
          label={t('Role title')}
          required
          {...form.field('title')}
          value={role.title}
          onChangeText={(v) => patch({ title: v })}
          placeholder={t('Maya · Lead support')}
          maxLength={120}
        />
        <View>
          <AppText style={{ fontFamily: fonts.semibold, marginBottom: 10 }}>{t('Gender')}</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <SelectChip
              size="sm"
              label={t('Any')}
              selected={role.gender === null}
              onPress={() => patch({ gender: null })}
            />
            {GENDERS.map((g) => (
              <SelectChip
                key={g.value}
                size="sm"
                label={t(g.label)}
                selected={role.gender === g.value}
                onPress={() => patch({ gender: g.value as Gender })}
              />
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TextField
            label={t('Age from')}
            value={role.ageMin ? String(role.ageMin) : ''}
            onChangeText={(v) => patch({ ageMin: num(v) })}
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
            maxLength={2}
          />
          <TextField
            label={t('Age to')}
            {...form.field('ageMax')}
            value={role.ageMax ? String(role.ageMax) : ''}
            onChangeText={(v) => patch({ ageMax: num(v) })}
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
            maxLength={2}
          />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <AppText style={{ fontFamily: fonts.semibold }}>{t('Child role')}</AppText>
            <AppText variant="small">{t('Visible to minors through their guardians only')}</AppText>
          </View>
          <Toggle value={role.isChildRole} onChange={(v) => patch({ isChildRole: v })} />
        </View>
        <TextField
          label={t('Description')}
          multiline
          value={role.description ?? ''}
          onChangeText={(v) => patch({ description: v || null })}
          maxLength={2000}
        />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
          <TextField
            label={t('Pay (₹)')}
            value={role.payPaise ? `₹${paiseToInput(role.payPaise)}` : ''}
            onChangeText={(v) => patch({ payPaise: toPaise(v) })}
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
          <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 6 }}>
            <SelectChip
              size="sm"
              label={t('per day')}
              selected={role.payUnit === 'DAY'}
              onPress={() => patch({ payUnit: 'DAY' })}
            />
            <SelectChip
              size="sm"
              label={t('project')}
              selected={role.payUnit === 'PROJECT'}
              onPress={() => patch({ payUnit: 'PROJECT' })}
            />
          </View>
        </View>
        <TextField
          label={t('Openings')}
          value={String(role.openings)}
          onChangeText={(v) => patch({ openings: num(v) ?? 1 })}
          keyboardType="number-pad"
          maxLength={3}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold }}>
            {t('Audition video required')}
          </AppText>
          <Toggle value={role.auditionRequired} onChange={(v) => patch({ auditionRequired: v })} />
        </View>
        {role.auditionRequired ? (
          <TextField
            label={t('Audition instructions')}
            required
            {...form.field('auditionInstructions')}
            multiline
            value={role.auditionInstructions ?? ''}
            onChangeText={(v) => patch({ auditionInstructions: v || null })}
            placeholder={t('Perform the attached scene in Telugu, 1 minute max.')}
            maxLength={2000}
          />
        ) : null}
        <InlineError message={error} />
      </View>
    </BottomSheet>
  );
}
