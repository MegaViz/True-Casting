import { zodResolver } from '@hookform/resolvers/zod';
import { personName } from '@truecasting/validation';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, User } from '@/components/icons';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { errorMessage, isApiError } from '@/api/errors';
import { useSaveBasic } from '@/api/talent';
import type { Catalog, OwnTalentProfile } from '@/api/types';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { StateCityFields } from '@/components/onboarding/StateCityFields';
import {
  AppText,
  Card,
  DateField,
  InlineError,
  LoadingState,
  NoteBox,
  PickerSheet,
  SelectField,
  TextField,
  mediaUrl,
} from '@/components/ui';
import { GENDERS } from '@/features/listings/present';
import { useTalentStep } from '@/features/onboarding/talentSteps';
import { HandleEditor } from '@/features/profiles/HandleEditor';
import { ageFromDob } from '@/lib/format';
import { resolveIndiaLanguages } from '@/lib/indiaLanguages';
import { toast } from '@/state/toast';
import { colors, fonts, radius } from '@/theme';
import { chooseSource, pickImage } from '@/upload/pickers';
import { useUpload } from '@/upload/useUpload';

const schema = z
  .object({
    displayName: z.string().trim().min(1, 'Enter your full name').max(80),
    stageName: z.string().trim().max(80),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER'], { message: 'Choose a gender' }),
    dob: z.string({ message: 'Enter your date of birth' }).min(10, 'Enter your date of birth'),
    cityId: z.number({ message: 'Choose your city' }).int().positive('Choose your city'),
    languageCodes: z.array(z.string()).min(1, 'Choose at least one language'),
    guardianName: z.string().trim().max(120),
    guardianRelationship: z.enum(['PARENT', 'LEGAL_GUARDIAN']).nullable(),
  })
  .superRefine((value, ctx) => {
    const nameIssue = personName('Full name')(value.displayName);
    if (nameIssue) {
      ctx.addIssue({ code: 'custom', path: ['displayName'], message: nameIssue });
    }
    const age = ageFromDob(value.dob);
    if (age < 1 || age > 100) {
      ctx.addIssue({ code: 'custom', path: ['dob'], message: 'Enter a valid date of birth' });
      return;
    }
    if (age < 18) {
      const guardianIssue = personName("Parent or guardian's name", 120)(value.guardianName);
      if (guardianIssue)
        ctx.addIssue({
          code: 'custom',
          path: ['guardianName'],
          message: guardianIssue,
        });
      if (!value.guardianRelationship)
        ctx.addIssue({
          code: 'custom',
          path: ['guardianRelationship'],
          message: 'Choose the relationship',
        });
    }
  });

type Form = z.infer<typeof schema>;

/** Figma frame 5: basic details (also "Personal details" from Settings with ?edit=1). */
export default function BasicDetails() {
  const step = useTalentStep('basic');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <BasicForm profile={step.profile.data} catalog={step.catalog.data} />;
}

function BasicForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const step = useTalentStep('basic');
  const save = useSaveBasic();
  const photo = useUpload('PROFILE_PHOTO');
  const [photoId, setPhotoId] = useState<string | null>(profile.profilePhoto?.id ?? null);
  const [localPhoto, setLocalPhoto] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'gender' | 'languages' | 'relationship'>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const languageOptions = useMemo(
    () => resolveIndiaLanguages(catalog.languages),
    [catalog.languages]
  );

  const { control, handleSubmit, setValue, setError, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    // Check a field when it is left, then on every change.
    mode: 'onTouched',
    defaultValues: {
      displayName: profile.displayName ?? '',
      stageName: profile.stageName ?? '',
      gender: profile.gender ?? undefined,
      dob: profile.dob ? profile.dob.slice(0, 10) : '',
      cityId: profile.cityId ?? 0,
      languageCodes: profile.languageCodes,
      guardianName: profile.guardian?.name ?? '',
      guardianRelationship: profile.guardian?.relationship ?? 'PARENT',
    },
  });
  const values = useWatch({ control });

  const dob = values.dob ?? '';
  const isMinor = dob.length === 10 && ageFromDob(dob) < 18 && ageFromDob(dob) >= 1;
  const errors = formState.errors;

  const choosePhoto = () =>
    chooseSource(t('Add profile photo'), async (source) => {
      const file = await pickImage({
        source: source === 'camera' ? 'camera' : 'library',
        square: true,
      });
      if (!file) return;
      setLocalPhoto(file.uri);
      const media = await photo.start(file);
      if (media) setPhotoId(media.id);
      else setLocalPhoto(null);
    });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    save.mutate(
      {
        displayName: values.displayName,
        stageName: values.stageName || null,
        gender: values.gender,
        dob: values.dob,
        cityId: values.cityId,
        languageCodes: values.languageCodes,
        profilePhotoMediaId: photoId,
        ...(isMinor && values.guardianRelationship
          ? { guardian: { name: values.guardianName, relationship: values.guardianRelationship } }
          : {}),
      },
      {
        onSuccess: () => {
          if (editing) {
            toast.success(t('Profile details saved'));
            router.back();
          } else step.next();
        },
        onError: (error) => {
          if (isApiError(error)) {
            const validFields = new Set<keyof Form>([
              'displayName',
              'stageName',
              'gender',
              'dob',
              'cityId',
              'languageCodes',
              'guardianName',
              'guardianRelationship',
            ]);
            for (const [key, msg] of Object.entries(error.fieldErrors)) {
              if (validFields.has(key as keyof Form)) {
                setError(key as keyof Form, { message: msg });
              }
            }
          }
          setServerError(errorMessage(error));
        },
      }
    );
  });

  const photoSource = localPhoto ?? mediaUrl(profile.profilePhoto, 'w320');
  const languageLabel = (values.languageCodes ?? [])
    .map((code) => languageOptions.find((l) => l.code === code)?.label ?? code)
    .join(', ');
  const genderValue = values.gender;
  const relationship = values.guardianRelationship;

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={User}
      title={t('Basic details')}
      subtitle={t('Start with the details people will see on your profile.')}
      showLogo={!editing}
      allowSignOut={!editing}
      ctaLabel={editing ? t('Save changes') : t('Continue')}
      ctaLoading={save.isPending}
      ctaDisabled={photo.state.status === 'uploading'}
      onContinue={() => void onSubmit()}>
      <Card style={styles.photoCard}>
        <View style={styles.photo}>
          {photoSource ? (
            <Image
              source={{ uri: photoSource }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : (
            <User size={34} color={colors.textMuted} />
          )}
        </View>
        <Pressable style={styles.photoBtn} onPress={choosePhoto} accessibilityRole="button">
          <Camera size={18} color={colors.text} />
          <AppText style={{ fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1 }}>
            {photo.state.status === 'uploading'
              ? t('Uploading {{percent}}%', { percent: photo.percent })
              : photoSource
                ? t('Change photo')
                : t('Add profile photo')}
          </AppText>
        </Pressable>
      </Card>

      <View style={styles.fields}>
        <Controller
          control={control}
          name="displayName"
          render={({ field }) => (
            <View>
              <TextField
                label={t('Full name')}
                required
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="Ananya Rao"
                autoComplete="name"
                maxLength={80}
                error={Boolean(errors.displayName)}
              />
              <InlineError message={errors.displayName?.message && t(errors.displayName.message)} />
            </View>
          )}
        />
        <Controller
          control={control}
          name="stageName"
          render={({ field }) => (
            <TextField
              label={t('Display / stage name')}
              value={field.value}
              onChangeText={field.onChange}
              placeholder="Ananya Rao"
              maxLength={80}
            />
          )}
        />
        <HandleEditor
          kind="talent"
          handle={profile.handle}
          nextChangeAt={profile.nextHandleChangeAt}
          suggestFrom={values.stageName || values.displayName}
        />
        <View style={styles.row}>
          <View style={{ flex: 0.9, minWidth: 0 }}>
            <SelectField
              label={t('Gender')}
              required
              value={
                genderValue ? t(GENDERS.find((g) => g.value === genderValue)?.label ?? '') : ''
              }
              placeholder={t('Select')}
              strongValue
              error={Boolean(errors.gender)}
              onPress={() => setPicker('gender')}
            />
            <InlineError message={errors.gender?.message && t(errors.gender.message)} />
          </View>
          <Controller
            control={control}
            name="dob"
            render={({ field }) => (
              <View style={{ flex: 1.25, minWidth: 0 }}>
                <DateField
                  label={t('Date of birth')}
                  required
                  value={field.value || null}
                  maximumDate={new Date()}
                  error={Boolean(errors.dob)}
                  onChange={(iso) => field.onChange(iso ?? '')}
                />
                <InlineError message={errors.dob?.message && t(errors.dob.message)} />
              </View>
            )}
          />
        </View>
        <StateCityFields
          cities={catalog.cities}
          value={values.cityId ?? 0}
          error={errors.cityId?.message && t(errors.cityId.message)}
          onChange={(id) => setValue('cityId', id, { shouldValidate: true })}
        />
        <View>
          <SelectField
            label={t('Languages spoken')}
            required
            value={languageLabel}
            placeholder={t('Telugu, Hindi, English')}
            strongValue
            showChevron
            error={Boolean(errors.languageCodes)}
            onPress={() => setPicker('languages')}
          />
          <InlineError message={errors.languageCodes?.message && t(errors.languageCodes.message)} />
        </View>

        {isMinor ? (
          <View style={styles.guardian}>
            <AppText variant="eyebrow">{t('Parent or guardian')}</AppText>
            <AppText variant="small" style={{ marginTop: 6 }}>
              {t(
                'This account is created and run by a parent or guardian. The profile stays hidden until guardian ID and consent are approved.'
              )}
            </AppText>
            <Controller
              control={control}
              name="guardianName"
              render={({ field }) => (
                <View style={{ marginTop: 14 }}>
                  <TextField
                    label={t("Guardian's full name")}
                    required
                    value={field.value}
                    onChangeText={field.onChange}
                    maxLength={120}
                    error={Boolean(errors.guardianName)}
                  />
                  <InlineError
                    message={errors.guardianName?.message && t(errors.guardianName.message)}
                  />
                </View>
              )}
            />
            <View style={{ marginTop: 14 }}>
              <SelectField
                label={t('Relationship')}
                required
                value={
                  relationship === 'PARENT'
                    ? t('Parent')
                    : relationship === 'LEGAL_GUARDIAN'
                      ? t('Legal guardian')
                      : ''
                }
                placeholder={t('Select')}
                strongValue
                showChevron
                onPress={() => setPicker('relationship')}
              />
              <InlineError
                message={
                  errors.guardianRelationship?.message && t(errors.guardianRelationship.message)
                }
              />
            </View>
          </View>
        ) : (
          <NoteBox tone="beige">
            <AppText style={{ color: colors.textSecondary, fontSize: 15, lineHeight: 22 }}>
              {t('Under 18? A parent or guardian must create and manage this account.')}
            </AppText>
          </NoteBox>
        )}
        <InlineError message={serverError} />
      </View>

      <PickerSheet
        visible={picker === 'gender'}
        title={t('Gender')}
        options={GENDERS.map((g) => ({ value: g.value, label: t(g.label) }))}
        value={genderValue ? [genderValue] : []}
        onChange={([v]) => v && setValue('gender', v, { shouldValidate: true })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'languages'}
        title={t('Languages spoken')}
        multiple
        max={10}
        options={languageOptions.map((l) => ({ value: l.code, label: l.label }))}
        value={values.languageCodes ?? []}
        onChange={(v) => setValue('languageCodes', v, { shouldValidate: true })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'relationship'}
        title={t('Relationship')}
        options={[
          { value: 'PARENT' as const, label: t('Parent') },
          { value: 'LEGAL_GUARDIAN' as const, label: t('Legal guardian') },
        ]}
        value={relationship ? [relationship] : []}
        onChange={([v]) => v && setValue('guardianRelationship', v, { shouldValidate: true })}
        onClose={() => setPicker(null)}
      />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  photoCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 },
  photo: {
    width: 60,
    height: 60,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.beigeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  photoBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
  },
  fields: { gap: 12, marginTop: 14 },
  row: { flexDirection: 'row', gap: 10 },
  guardian: {
    backgroundColor: colors.beigeSoft,
    borderRadius: radius.xl,
    padding: 16,
  },
});
