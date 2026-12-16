import { usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { z } from 'zod';

import type { CatalogLookups } from '@/api/account';
import { useOwnListing, usePatchListing, usePutRoles } from '@/api/company';
import { errorMessage, hasCode } from '@/api/errors';
import type { Listing, ListingPatch, ListingRoleInput } from '@/api/types';
import { paiseToInput, toPaise } from '@/lib/format';
import { toast } from '@/state/toast';

type Step = 0 | 1 | 2 | 3;
export type ListingPicker = 'categories' | 'languages' | 'cities' | 'niches' | 'scenes';

function fromListing(listing: Listing) {
  return {
    title: listing.title,
    description: listing.description,
    categoryCodes: listing.categoryCodes,
    languageCodes: listing.languageCodes,
    cityIds: listing.cityIds,
    isRemote: listing.isRemote,
    platforms: listing.platforms,
    applyBy: listing.applyBy?.slice(0, 10) ?? null,
    shootStart: listing.shoot.start?.slice(0, 10) ?? null,
    shootEnd: listing.shoot.end?.slice(0, 10) ?? null,
    locationText: listing.shoot.location ?? '',
    deliverables: listing.deliverables,
    followerMin: listing.requirements.followerMin ? String(listing.requirements.followerMin) : '',
    followerMax: listing.requirements.followerMax ? String(listing.requirements.followerMax) : '',
    projectType: listing.projectType,
    adDisclosureText: listing.disclosures.adText ?? '',
    promotionCode: listing.promotionChoice ?? null,
    nicheCodes: listing.requirements.nicheCodes,
    genderPref: listing.requirements.genderPref,
    ageMin: listing.requirements.ageMin ? String(listing.requirements.ageMin) : '',
    ageMax: listing.requirements.ageMax ? String(listing.requirements.ageMax) : '',
    compensationType: listing.compensation.type,
    budgetMin: paiseToInput(listing.compensation.budgetMinPaise),
    budgetMax: paiseToInput(listing.compensation.budgetMaxPaise),
    barterDetails: listing.compensation.barterDetails ?? '',
    barterValue: paiseToInput(listing.compensation.barterValuePaise),
    affiliateTerms: listing.compensation.affiliateTerms ?? '',
    reimbursementCap: paiseToInput(listing.compensation.reimbursementCapPaise),
    sceneCodes: listing.disclosures.sceneCodes,
    sceneConfirmed: listing.disclosures.sceneCodes.length > 0,
    contentDisclosure: listing.disclosures.contentDisclosure ?? '',
    roles: listing.roles,
  };
}

type ListingDraft = Omit<ReturnType<typeof fromListing>, 'roles'> & { roles: ListingRoleInput[] };

export interface DraftStepProps {
  d: ListingDraft;
  set: (patch: Partial<ListingDraft>) => void;
  collab: boolean;
  lookups: CatalogLookups;
  setPicker: (value: ListingPicker) => void;
}

const num = (v: string) => (v.trim() ? Number(v.replace(/\D/g, '')) || null : null);
const validRange = (min: number | null, max: number | null) => !min || !max || min <= max;

const basics = z.object({
  title: z.string().trim().min(5, 'Enter a listing title of at least 5 characters.'),
  description: z.string().trim().min(20, 'Describe the brief in at least 20 characters.'),
  categoryCodes: z.array(z.string()).min(1, 'Choose at least one talent category.'),
  languageCodes: z.array(z.string()).min(1, 'Choose at least one language.'),
  isRemote: z.boolean(),
  cityIds: z.array(z.number()),
  platforms: z.array(z.string()),
  projectType: z.string().nullable(),
  shootStart: z.string().nullable(),
  shootEnd: z.string().nullable(),
  applyBy: z.string().nullable(),
});
const requirements = z
  .object({
    followerMin: z.string(),
    followerMax: z.string(),
    ageMin: z.string(),
    ageMax: z.string(),
  })
  .refine(
    (d) => validRange(num(d.followerMin), num(d.followerMax)),
    'Minimum followers cannot exceed maximum followers.'
  )
  .refine(
    (d) => validRange(num(d.ageMin), num(d.ageMax)),
    'Minimum age cannot exceed maximum age.'
  );
const roles = z.object({
  roles: z.array(z.object({ title: z.string() })).min(1, 'Add at least one role.'),
});
const budget = z
  .object({ budgetMin: z.string(), budgetMax: z.string() })
  .refine(
    (d) => validRange(toPaise(d.budgetMin), toPaise(d.budgetMax)),
    'Minimum budget cannot exceed maximum budget.'
  );

function validate(step: Step, collab: boolean, draft: ListingDraft) {
  if (step === 0) {
    return basics
      .refine(
        (d) => d.isRemote || d.cityIds.length > 0,
        'Choose at least one city or mark this as remote.'
      )
      .refine((d) => !collab || d.platforms.length > 0, 'Choose at least one platform.')
      .refine((d) => collab || !!d.projectType, 'Choose a project type.')
      .refine(
        (d) => !d.shootStart || !d.shootEnd || d.shootStart <= d.shootEnd,
        'End date must be on or after the start date.'
      )
      .refine(
        (d) => !d.applyBy || !d.shootEnd || d.applyBy <= d.shootEnd,
        'Apply-by date cannot be after the end date.'
      )
      .safeParse(draft).error?.issues[0]?.message;
  }
  if (step === 1) return (collab ? requirements : roles).safeParse(draft).error?.issues[0]?.message;
  if (step === 2 && collab) return budget.safeParse(draft).error?.issues[0]?.message;
}

function stepPatch(
  step: Step,
  d: ListingDraft,
  collab: boolean,
  owner: boolean
): Omit<ListingPatch, 'version'> {
  if (step === 0)
    return {
      title: d.title.trim(),
      description: d.description.trim(),
      categoryCodes: d.categoryCodes,
      languageCodes: d.languageCodes,
      cityIds: d.cityIds,
      isRemote: d.isRemote,
      applyBy: d.applyBy,
      shootStart: d.shootStart,
      shootEnd: d.shootEnd,
      locationText: d.locationText.trim() || null,
      ...(collab ? { platforms: d.platforms } : { projectType: d.projectType }),
    };
  if (step === 1)
    return collab
      ? {
          deliverables: d.deliverables,
          followerMin: num(d.followerMin),
          followerMax: num(d.followerMax),
          nicheCodes: d.nicheCodes,
          genderPref: d.genderPref,
          ageMin: num(d.ageMin),
          ageMax: num(d.ageMax),
        }
      : {};
  return collab
    ? {
        compensationType: d.compensationType,
        budgetMinPaise: toPaise(d.budgetMin),
        budgetMaxPaise: toPaise(d.budgetMax),
        barterDetails: d.barterDetails.trim() || null,
        barterValuePaise: toPaise(d.barterValue),
        affiliateTerms: d.affiliateTerms.trim() || null,
        reimbursementCapPaise: toPaise(d.reimbursementCap),
        adDisclosureText: d.adDisclosureText.trim() || null,
        ...(owner ? { promotionCode: d.promotionCode } : {}),
      }
    : {
        compensationType: d.compensationType,
        sceneDisclosureCodes: d.sceneCodes,
        sceneDisclosureConfirmed: d.sceneConfirmed,
        contentDisclosure: d.contentDisclosure.trim() || null,
        ...(owner ? { promotionCode: d.promotionCode } : {}),
      };
}

export function useListingDraft(listing: Listing, owner: boolean, canStay: boolean) {
  const { t } = useTranslation();
  const collab = listing.type === 'COLLAB';
  const [step, setStep] = useState<Step>(0);
  const [error, setError] = useState<string | null>(null);
  const own = useOwnListing(listing.id);
  const patch = usePatchListing(listing.id);
  const putRoles = usePutRoles(listing.id);
  const saving = useRef(false);
  const discardOpen = useRef(false);
  const {
    control,
    getValues,
    setValue,
    reset,
    formState: { isDirty },
  } = useForm<ListingDraft>({
    defaultValues: fromListing(listing),
  });
  const d = useWatch({ control, compute: () => getValues() });

  const set = (changes: Partial<ListingDraft>) => {
    if (saving.current) return;
    setError(null);
    for (const field of Object.keys(changes) as (keyof ListingDraft)[]) {
      const value = changes[field];
      if (value !== undefined) setValue(field, value, { shouldDirty: true });
    }
  };

  const discard = (next: () => void) => {
    if (saving.current || discardOpen.current) return;
    if (!isDirty) return next();
    discardOpen.current = true;
    const close = () => {
      discardOpen.current = false;
    };
    Alert.alert(
      t('Discard unsaved changes?'),
      t('Your changes on this step will be lost.'),
      [
        { text: t('Cancel'), style: 'cancel', onPress: close },
        {
          text: t('Discard'),
          style: 'destructive',
          onPress: () => {
            close();
            reset();
            next();
          },
        },
      ],
      { cancelable: true, onDismiss: close }
    );
  };

  const busy = patch.isPending || putRoles.isPending;
  usePreventRemove(canStay && (isDirty || busy), ({ repeat }) => discard(repeat));

  const back = () =>
    discard(() => {
      setError(null);
      setStep((step - 1) as Step);
    });

  const saveStep = async () => {
    if (step === 3 || saving.current || discardOpen.current) return;
    setError(null);
    const values = getValues();
    const problem = validate(step, collab, values);
    if (problem) return setError(t(problem));
    saving.current = true;
    try {
      const version = (own.data ?? listing).version;
      if (step === 1 && !collab) {
        const saved = await putRoles.mutateAsync({ version, roles: values.roles });
        reset({ ...values, roles: saved.roles });
      } else {
        await patch.mutateAsync({ ...stepPatch(step, values, collab, owner), version });
        reset(values);
      }
      setStep((step + 1) as Step);
    } catch (e) {
      if (hasCode(e, 'VERSION_CONFLICT')) {
        await own.refetch();
        toast.error(
          t(
            'This listing was changed elsewhere. We loaded the latest version; please check and continue.'
          )
        );
      } else setError(errorMessage(e));
    } finally {
      saving.current = false;
    }
  };

  return { d, set, step, error, setError, busy, saveStep, back };
}
