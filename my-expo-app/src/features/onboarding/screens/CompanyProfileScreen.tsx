import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Building2, Camera } from '@/components/icons';
import { type ComponentProps, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { useCatalog } from '@/api/account';
import { useCompany, useUpdateCompany } from '@/api/company';
import { HandleEditor } from '@/components/common/HandleEditor';
import { errorMessage, isApiError } from '@/api/errors';
import type { Catalog, CompanyProfile } from '@/api/types';
import { CompanyStepFrame } from '@/features/onboarding/components/CompanyStepFrame';
import { StateCityFields } from '@/features/onboarding/components/StateCityFields';
import {
  AppText,
  Button,
  Card,
  InlineError,
  LoadingState,
  PickerSheet,
  SelectField,
  TextField,
  mediaUrl,
} from '@/components/ui';
import { resolveIndiaCities } from '@truecasting/shared/india-districts';
import { toast } from '@/store/toast';
import { normalizeWebsite, websiteProblem } from '@/lib/website';
import { colors, fonts, radius } from '@/theme';
import { chooseSource, pickImage } from '@/upload/pickers';
import { useUpload } from '@/upload/useUpload';

const schema = z
  .object({
    companyName: z.string().trim().min(2, 'Enter the registered business name').max(120),
    representativeName: z.string().trim().min(2, 'Enter your name').max(120),
    workEmail: z.string().trim().toLowerCase().email('Enter a valid work email').max(254),
    categoryCode: z.string().min(1, 'Choose what describes you'),
    cityId: z.number().int().positive('Choose a city'),
    website: z.string().trim().max(300),
    about: z.string().trim().max(2000),
  })
  .superRefine((value, ctx) => {
    const issue = websiteProblem(value.website);
    if (issue) ctx.addIssue({ code: 'custom', path: ['website'], message: issue });
  });

type Form = z.infer<typeof schema>;

/** Company sign-up step 1 of 4: "Tell us about your company" (mirrors web CompanyDetailsStep). */
export default function CompanyProfileStep() {
  const company = useCompany();
  const catalog = useCatalog();
  if (!company.data || !catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <CompanyForm data={company.data} catalogData={catalog.data} />;
}

function CompanyForm({ data, catalogData }: { data: CompanyProfile; catalogData: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const save = useUpdateCompany();
  const logoUpload = useUpload('LOGO');
  const [logoId, setLogoId] = useState<string | null>(data.logo?.id ?? null);
  const [localLogo, setLocalLogo] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [picker, setPicker] = useState<null | 'category'>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const { control, handleSubmit, setValue, setError, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    // Check a field when it is left, then on every change.
    mode: 'onTouched',
    defaultValues: {
      companyName: data.companyName ?? '',
      representativeName: data.representativeName ?? '',
      workEmail: data.workEmail ?? '',
      categoryCode: data.categoryCode ?? '',
      cityId: data.cityId ?? 0,
      website: data.website ?? '',
      about: data.about ?? '',
    },
  });
  const values = useWatch({ control });
  const categories = useMemo(
    () => (catalogData.categories ?? []).filter((c) => c.kind === 'COMPANY'),
    [catalogData]
  );
  const allCities = useMemo(() => resolveIndiaCities(catalogData.cities), [catalogData.cities]);
  const errors = formState.errors;

  const chooseLogo = () =>
    chooseSource(t('Upload company logo'), async (source) => {
      const file = await pickImage({
        source: source === 'camera' ? 'camera' : 'library',
        square: true,
      });
      if (!file) return;
      setLocalLogo(file.uri);
      setLogoRemoved(false);
      const media = await logoUpload.start(file);
      if (media) setLogoId(media.id);
      else setLocalLogo(null);
    });

  const onSubmit = handleSubmit((form) => {
    setServerError(null);
    const city = allCities.find((c) => c.id === form.cityId);
    save.mutate(
      {
        companyName: form.companyName,
        representativeName: form.representativeName,
        designation: data.designation,
        workEmail: form.workEmail,
        categoryCode: form.categoryCode,
        cityId: form.cityId,
        website: normalizeWebsite(form.website) || null,
        about: form.about.trim() || null,
        logoMediaId: logoId,
        billingStateCode: data.billingStateCode ?? city?.stateCode ?? null,
        billingAddress: data.billingAddress,
      },
      {
        onSuccess: () => {
          if (editing) {
            toast.success(t('Company profile saved'));
            router.back();
          } else router.push('/onboarding/company/work');
        },
        onError: (e) => {
          if (isApiError(e)) {
            const fields = new Set<keyof Form>([
              'companyName',
              'representativeName',
              'workEmail',
              'categoryCode',
              'cityId',
              'website',
              'about',
            ]);
            for (const [key, msg] of Object.entries(e.fieldErrors)) {
              if (fields.has(key as keyof Form)) {
                setError(key as keyof Form, { message: msg });
              }
            }
          }
          setServerError(errorMessage(e));
        },
      }
    );
  });

  const field = (
    name: 'companyName' | 'representativeName' | 'workEmail' | 'website' | 'about',
    label: string,
    extra: Partial<ComponentProps<typeof TextField>> = {}
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f }) => (
        <View>
          <TextField
            label={label}
            value={f.value}
            onChangeText={f.onChange}
            onBlur={f.onBlur}
            error={Boolean(errors[name])}
            required={name !== 'website' && name !== 'about'}
            {...extra}
          />
          <InlineError message={errors[name]?.message && t(errors[name]?.message ?? '')} />
        </View>
      )}
    />
  );

  const categoryLabel = categories.find((c) => c.code === values.categoryCode)?.label ?? '';
  const logoSource = logoRemoved ? null : (localLogo ?? mediaUrl(data.logo, 'w320'));

  return (
    <CompanyStepFrame
      step={1}
      count={4}
      eyebrow={t('Set up your workspace')}
      title={t('Tell us about your company')}
      subtitle={t('Use official details so talent can see who is behind each opportunity.')}
      allowSignOut={!editing}
      onBack={editing ? () => router.back() : undefined}
      footer={
        <Button
          label={editing ? t('Save changes') : t('Continue')}
          loading={save.isPending}
          disabled={logoUpload.state.status === 'uploading'}
          onPress={() => void onSubmit()}
        />
      }>
      {field('representativeName', t('Your name'), {
        placeholder: t('Enter your name'),
        autoComplete: 'name',
        maxLength: 120,
      })}
      {field('workEmail', t('Official work email'), {
        keyboardType: 'email-address',
        autoCapitalize: 'none',
        autoComplete: 'email',
        placeholder: 'you@company.com',
      })}
      <View>
        <SelectField
          label={t('What describes your company?')}
          required
          value={categoryLabel}
          placeholder={t('Select a category')}
          strongValue
          showChevron
          error={Boolean(errors.categoryCode)}
          onPress={() => setPicker('category')}
        />
        <InlineError message={errors.categoryCode?.message && t(errors.categoryCode.message)} />
      </View>
      <View style={{ gap: 8 }}>
        <AppText style={styles.logoLabel}>{t('Company logo')}</AppText>
        <Card style={styles.logoCard}>
          <View style={styles.logoBox}>
            {logoSource ? (
              <Image
                source={{ uri: logoSource }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            ) : (
              <Building2 size={28} color={colors.textMuted} />
            )}
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Pressable style={styles.logoBtn} onPress={chooseLogo} accessibilityRole="button">
              <Camera size={17} color={colors.text} />
              <AppText style={{ fontFamily: fonts.semibold, fontSize: 13.5 }}>
                {logoUpload.state.status === 'uploading'
                  ? t('Uploading {{percent}}%', { percent: logoUpload.percent })
                  : logoSource
                    ? t('Replace logo')
                    : t('Upload company logo')}
              </AppText>
            </Pressable>
            {logoSource ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => {
                  setLogoId(null);
                  setLocalLogo(null);
                  setLogoRemoved(true);
                }}>
                <AppText style={styles.removeLogo}>{t('Remove logo')}</AppText>
              </Pressable>
            ) : (
              <AppText variant="caption">{t('Square PNG or JPG works best.')}</AppText>
            )}
          </View>
        </Card>
      </View>
      {field('companyName', t('Company name'), {
        placeholder: t('Registered business name'),
        maxLength: 120,
      })}
      <HandleEditor
        kind="company"
        handle={data.handle}
        nextChangeAt={data.nextHandleChangeAt}
        suggestFrom={values.companyName}
      />
      <StateCityFields
        cities={catalogData.cities}
        value={values.cityId ?? 0}
        error={errors.cityId?.message && t(errors.cityId.message)}
        onChange={(id) => setValue('cityId', id, { shouldValidate: true })}
      />
      {field('website', t('Website or social handle'), {
        keyboardType: 'url',
        autoCapitalize: 'none',
        placeholder: t('website.com or @handle'),
      })}
      {field('about', t('About company'), {
        multiline: true,
        maxLength: 2000,
        placeholder: t('What kind of creative work do you produce?'),
      })}
      <InlineError message={serverError} />
      <PickerSheet
        visible={picker === 'category'}
        title={t('What describes your company?')}
        options={categories.map((c) => ({ value: c.code, label: c.label }))}
        value={values.categoryCode ? [values.categoryCode] : []}
        onChange={([v]) => v && setValue('categoryCode', v, { shouldValidate: true })}
        onClose={() => setPicker(null)}
      />
    </CompanyStepFrame>
  );
}

const styles = StyleSheet.create({
  logoLabel: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.textSecondary },
  logoCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 },
  logoBox: {
    width: 60,
    height: 60,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.beigeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  logoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
  },
  removeLogo: { fontSize: 12.5, color: colors.primary, fontFamily: fonts.medium },
});
