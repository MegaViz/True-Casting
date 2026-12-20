"use client";

/**
 * Company onboarding steps 2 and 3 ("Your work", "Preferences"): what the
 * company hires for, and where, how much and in which languages. Each step
 * re-sends the saved profile with its own fields changed (PUT /company/me).
 */
import { useId, useMemo, useState } from "react";
import { Field } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowRight } from "@/components/ui/icons";
import { MultiSelect } from "@/components/ui/multi-select";
import { OptionSelect } from "@/components/ui/select";
import { FormSkeleton } from "@/components/ui/skeleton";
import { type RegisterDraftSave, useDraftSave } from "@/hooks/use-draft-save";
import { errorMessage } from "@/lib/api/errors";
import type { CompanyProfile, CompanyProfileInput } from "@/lib/api/types";
import { BUDGET_RANGES, HIRING_TYPES } from "@/lib/company-work";
import { useCatalog } from "@/services/catalog";
import { useUpdateCompany } from "@/services/company";

type Extra = Pick<
  CompanyProfileInput,
  | "hiringTypes"
  | "hiringCityIds"
  | "budgetRange"
  | "languageCodes"
  | "verifiedFirst"
>;

/** The saved profile as an update, so a step changes only its own fields. */
function useSaveStep(company: CompanyProfile, onSaved: () => void) {
  const update = useUpdateCompany();
  const [error, setError] = useState<string | null>(null);
  const canSave = Boolean(
    company.companyName &&
      company.representativeName &&
      company.workEmail &&
      company.categoryCode &&
      company.cityId,
  );
  const persist = (extra: Extra) =>
    update.mutateAsync({
      companyName: company.companyName,
      representativeName: company.representativeName ?? "",
      designation: company.designation,
      workEmail: company.workEmail ?? "",
      categoryCode: company.categoryCode ?? "",
      cityId: company.cityId ?? 0,
      website: company.website,
      logoMediaId: company.logo?.id ?? null,
      about: company.about,
      billingStateCode: company.billingStateCode,
      billingAddress: company.billingAddress,
      ...extra,
    });
  const save = async (extra: Extra) => {
    setError(null);
    try {
      await persist(extra);
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return { save, persist, canSave, error, pending: update.isPending };
}

function StepActions({
  pending,
  error,
  onSkip,
}: {
  pending: boolean;
  error: string | null;
  onSkip: () => void;
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-6">
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex min-h-11 items-center text-xs text-muted-foreground hover:text-foreground sm:min-h-0"
        >
          Skip for now
        </button>
        <Button type="submit" size="lg" loading={pending}>
          Save &amp; continue <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </>
  );
}

export function CompanyWorkStep({
  company,
  onSaved,
  registerSaveDraft,
}: {
  company: CompanyProfile;
  onSaved: () => void;
  registerSaveDraft?: RegisterDraftSave;
}) {
  const [types, setTypes] = useState<string[]>(company.hiringTypes ?? []);
  const { save, persist, canSave, error, pending } = useSaveStep(
    company,
    onSaved,
  );
  useDraftSave(registerSaveDraft, async () => {
    if (!canSave) return;
    await persist({ hiringTypes: types as Extra["hiringTypes"] }).catch(
      () => null,
    );
  });
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save({ hiringTypes: types as Extra["hiringTypes"] });
      }}
    >
      <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
        <div>
          <h2 className="font-display text-lg font-semibold">
            What do you hire for?
          </h2>
          <p className="text-xs text-muted-foreground">
            We&apos;ll tailor talent recommendations to your work.
          </p>
        </div>
        <MultiSelect
          options={HIRING_TYPES}
          value={types}
          onChange={setTypes}
          aria-label="What do you hire for?"
        />
      </div>
      <StepActions pending={pending} error={error} onSkip={onSaved} />
    </form>
  );
}

export function CompanyPreferencesStep({
  company,
  onSaved,
  registerSaveDraft,
}: {
  company: CompanyProfile;
  onSaved: () => void;
  registerSaveDraft?: RegisterDraftSave;
}) {
  const id = useId();
  const catalog = useCatalog();
  const [cityIds, setCityIds] = useState<number[]>(company.hiringCityIds ?? []);
  const [languages, setLanguages] = useState<string[]>(
    company.languageCodes ?? [],
  );
  const [budget, setBudget] = useState(company.budgetRange ?? "");
  const [verifiedFirst, setVerifiedFirst] = useState(
    company.verifiedFirst ?? true,
  );
  const { save, persist, canSave, error, pending } = useSaveStep(
    company,
    onSaved,
  );
  useDraftSave(registerSaveDraft, async () => {
    if (!canSave) return;
    await persist({
      hiringCityIds: cityIds,
      languageCodes: languages,
      budgetRange: (budget || null) as Extra["budgetRange"],
      verifiedFirst,
    }).catch(() => null);
  });
  const cities = useMemo(
    () =>
      (catalog.data?.cities ?? []).map((c) => ({
        value: c.id,
        label: c.label,
      })),
    [catalog.data],
  );
  const langs = useMemo(
    () =>
      (catalog.data?.languages ?? []).map((l) => ({
        value: l.code,
        label: l.label,
      })),
    [catalog.data],
  );
  if (catalog.isLoading) return <FormSkeleton rows={4} />;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save({
          hiringCityIds: cityIds,
          languageCodes: languages,
          budgetRange: (budget || null) as Extra["budgetRange"],
          verifiedFirst,
        });
      }}
    >
      <Field id={`${id}-cities`} label="Primary hiring cities">
        <MultiSelect
          id={`${id}-cities`}
          options={cities}
          value={cityIds}
          onChange={setCityIds}
          max={20}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id={`${id}-budget`} label="Typical project budget">
          <OptionSelect
            id={`${id}-budget`}
            value={budget}
            onValueChange={setBudget}
            options={BUDGET_RANGES}
            placeholder="Select a range"
          />
        </Field>
        <Field id={`${id}-lang`} label="Preferred languages">
          <MultiSelect
            id={`${id}-lang`}
            options={langs}
            value={languages}
            onChange={setLanguages}
          />
        </Field>
      </div>
      <label
        htmlFor={`${id}-vf`}
        className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5"
      >
        <span>
          <span className="block text-sm font-medium">
            Show verified talent first
          </span>
          <span className="block text-xs text-muted-foreground">
            Prioritize identity-verified profiles in search
          </span>
        </span>
        <Checkbox
          id={`${id}-vf`}
          checked={verifiedFirst}
          onCheckedChange={(v) => setVerifiedFirst(v === true)}
        />
      </label>
      <StepActions pending={pending} error={error} onSkip={onSaved} />
    </form>
  );
}
