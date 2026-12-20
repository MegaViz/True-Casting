"use client";

import { length } from "@truecasting/validation";
/**
 * 3-step listing editor (PRD flow 4.4): Basics → Requirements → Budget and
 * publish. Changes autosave (PATCH /listings/:id with the current version;
 * casting roles via PUT /roles) one request at a time. A stale version shows
 * a conflict dialog; leaving with unsaved changes asks first.
 */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Field, Section } from "@/components/shared/page-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Trash2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type MultiOption, MultiSelect } from "@/components/ui/multi-select";
import { OptionSelect } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinners";
import { Stepper } from "@/components/ui/stepper";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/lib/api/account";
import { useBillingCatalog } from "@/lib/api/billing";
import { useCatalog } from "@/lib/api/catalog";
import { errorMessage, hasCode, isApiError } from "@/lib/api/errors";
import { useListing, usePatchListing, usePutRoles } from "@/lib/api/listings";
import type {
  CompensationType,
  Deliverable,
  DeliverableKind,
  Gender,
  Listing,
  ListingPatch,
  ListingRoleInput,
  SocialPlatform,
} from "@/lib/api/types";
import { PROJECT_TYPES } from "@/lib/api/types";
import {
  formatPaise,
  paiseToRupees,
  rupeesToPaise,
  toDateInput,
  todayIst,
} from "@/lib/format";
import { showSuccessToast } from "@/lib/shared/toast/toast-api";
import { cn } from "@/lib/utils";
import { useFieldErrors } from "@/lib/validation/use-field-errors";

type StepId = "basics" | "requirements" | "budget";
type Draft = Omit<ListingPatch, "version">;

const AUTOSAVE_MS = 1200;

const GENDERS: MultiOption<Gender>[] = [
  { value: "FEMALE", label: "Female" },
  { value: "MALE", label: "Male" },
  { value: "OTHER", label: "Other" },
];
const PLATFORMS: MultiOption<SocialPlatform>[] = [
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "YOUTUBE", label: "YouTube" },
  { value: "FACEBOOK", label: "Facebook" },
];
const DELIVERABLES: { value: DeliverableKind; label: string }[] = [
  { value: "IG_REEL", label: "Instagram reel" },
  { value: "IG_STORY", label: "Story set" },
  { value: "IG_POST", label: "Instagram post" },
  { value: "YT_VIDEO", label: "YouTube integration" },
  { value: "YT_SHORT", label: "YouTube short" },
  { value: "USAGE_ADDON", label: "Usage add-on (/ month)" },
  { value: "FB_POST", label: "Facebook post" },
  { value: "FB_REEL", label: "Facebook reel" },
  { value: "LIVE", label: "Live session" },
  { value: "EVENT", label: "Event appearance" },
  { value: "OTHER", label: "Other" },
];
const COLLAB_PAY: { value: CompensationType; label: string }[] = [
  { value: "PAID", label: "Paid" },
  { value: "BARTER", label: "Barter (product or service)" },
  { value: "AFFILIATE", label: "Affiliate / commission" },
  { value: "REIMBURSEMENT", label: "Reimbursement" },
];
const CASTING_PAY: { value: CompensationType; label: string }[] = [
  { value: "PAID", label: "Paid" },
  { value: "UNPAID", label: "Unpaid" },
];

function draftFrom(listing: Listing): Draft {
  return {
    title: listing.title,
    description: listing.description,
    categoryCodes: listing.categoryCodes,
    languageCodes: listing.languageCodes,
    cityIds: listing.cityIds,
    isRemote: listing.isRemote,
    platforms: listing.platforms,
    compensationType: listing.compensation.type,
    budgetMinPaise: listing.compensation.budgetMinPaise,
    budgetMaxPaise: listing.compensation.budgetMaxPaise,
    barterDetails: listing.compensation.barterDetails,
    barterValuePaise: listing.compensation.barterValuePaise,
    affiliateTerms: listing.compensation.affiliateTerms,
    reimbursementCapPaise: listing.compensation.reimbursementCapPaise,
    deliverables: listing.deliverables ?? [],
    genderPref: listing.requirements.genderPref,
    ageMin: listing.requirements.ageMin,
    ageMax: listing.requirements.ageMax,
    followerMin: listing.requirements.followerMin,
    followerMax: listing.requirements.followerMax ?? null,
    projectType: listing.projectType ?? null,
    adDisclosureText: listing.disclosures.adText ?? null,
    promotionCode: listing.promotionChoice ?? null,
    nicheCodes: listing.requirements.nicheCodes,
    applyBy: toDateInput(listing.applyBy) || null,
    shootStart: toDateInput(listing.shoot.start) || null,
    shootEnd: toDateInput(listing.shoot.end) || null,
    locationText: listing.shoot.location,
    sceneDisclosureCodes: listing.disclosures.sceneCodes,
    contentDisclosure: listing.disclosures.contentDisclosure,
  };
}

/** Existing roles keep their id so their applicants stay (the API updates by id). */
function rolesFrom(listing: Listing): ListingRoleInput[] {
  return listing.roles.map((role) => ({ ...role }));
}

const emptyRole = (): ListingRoleInput => ({
  title: "",
  gender: null,
  ageMin: null,
  ageMax: null,
  isChildRole: false,
  description: null,
  payPaise: null,
  payUnit: "DAY",
  openings: 1,
  auditionRequired: false,
  auditionInstructions: null,
});

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

/** The roles endpoint replaces the whole list, so only send complete roles. */
function rolesReady(roles: ListingRoleInput[]): boolean {
  return (
    roles.length > 0 &&
    roles.every(
      (role) =>
        role.title.trim().length >= 2 &&
        (role.ageMin === null ||
          role.ageMax === null ||
          role.ageMin <= role.ageMax),
    )
  );
}

export function ListingEditor({
  listing,
  initialStep,
}: {
  listing: Listing;
  initialStep?: StepId;
}) {
  const router = useRouter();
  const id = useId();
  const catalog = useCatalog();
  const billingCatalog = useBillingCatalog();
  const owner = useMe().data?.companyRole !== "MEMBER";
  const refetch = useListing(listing.id).refetch;
  const patch = usePatchListing(listing.id, { silent: true });
  const putRoles = usePutRoles(listing.id, { silent: true });

  const [step, setStep] = useState<StepId>(initialStep ?? "basics");
  const [draft, setDraft] = useState<Draft>(() => draftFrom(listing));
  const [roles, setRoles] = useState<ListingRoleInput[]>(() =>
    rolesFrom(listing),
  );
  const [sceneConfirmed, setSceneConfirmed] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [navigating, setNavigating] = useState<StepId | "preview" | null>(null);
  const [reloading, setReloading] = useState(false);

  const version = useRef(listing.version);
  const pendingPatch = useRef<Draft>({});
  const pendingRoles = useRef<ListingRoleInput[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const isCasting = listing.type === "CASTING";

  const flush = useCallback(
    async (notify = false): Promise<boolean> => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (running.current) await running.current;
      const body = pendingPatch.current;
      const candidateRoles = pendingRoles.current;
      const nextRoles =
        candidateRoles && rolesReady(candidateRoles) ? candidateRoles : null;
      if (Object.keys(body).length === 0 && !nextRoles) {
        if (candidateRoles) setSaveState("pending");
        return !candidateRoles;
      }
      pendingPatch.current = {};
      pendingRoles.current = nextRoles ? null : candidateRoles;
      setSaveState("saving");
      setSaveError(null);
      const work = (async () => {
        try {
          if (Object.keys(body).length > 0) {
            const saved = await patch.mutateAsync({
              ...body,
              version: version.current,
            });
            version.current = saved.version;
          }
          if (nextRoles) {
            const saved = await putRoles.mutateAsync({
              version: version.current,
              roles: nextRoles,
            });
            version.current = saved.version;
          }
          setFieldErrors({});
          setSaveState("saved");
          if (notify) showSuccessToast("Changes saved");
          return true;
        } catch (error) {
          if (hasCode(error, "VERSION_CONFLICT")) {
            setConflict(true);
          } else {
            // Keep the unsaved values for the next attempt.
            pendingPatch.current = { ...body, ...pendingPatch.current };
            if (nextRoles && !pendingRoles.current)
              pendingRoles.current = nextRoles;
            if (isApiError(error) && error.code === "VALIDATION_ERROR")
              setFieldErrors(error.fieldErrors);
            setSaveError(errorMessage(error));
          }
          setSaveState("error");
          return false;
        } finally {
          running.current = null;
        }
      })();
      running.current = work;
      return work;
    },
    [patch, putRoles],
  );

  const schedule = useCallback(() => {
    setSaveState("pending");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush();
    }, AUTOSAVE_MS);
  }, [flush]);

  const set = useCallback(
    <K extends keyof Draft>(key: K, value: Draft[K]) => {
      setDraft((current) => ({ ...current, [key]: value }));
      pendingPatch.current = { ...pendingPatch.current, [key]: value };
      schedule();
    },
    [schedule],
  );

  const updateRoles = (next: ListingRoleInput[]) => {
    setRoles(next);
    pendingRoles.current = next;
    schedule();
  };

  // Leave-page guard while changes are unsaved.
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (
        saveState === "pending" ||
        saveState === "saving" ||
        saveState === "error"
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const reloadLatest = async () => {
    setReloading(true);
    try {
      const result = await refetch();
      if (result.data) {
        version.current = result.data.version;
        setDraft(draftFrom(result.data));
        setRoles(rolesFrom(result.data));
        pendingPatch.current = {};
        pendingRoles.current = null;
      }
      setConflict(false);
      setSaveState("idle");
    } finally {
      setReloading(false);
    }
  };

  const options = useMemo(() => {
    const c = catalog.data;
    return {
      categories: (c?.categories ?? [])
        .filter((x) => x.kind === "TALENT")
        .filter((x) =>
          isCasting
            ? x.track === "CASTING" || x.track === "BOTH"
            : x.track === "CREATOR" || x.track === "BOTH",
        )
        .map((x) => ({ value: x.code, label: x.label })),
      languages: (c?.languages ?? []).map((x) => ({
        value: x.code,
        label: x.label,
      })),
      cities: (c?.cities ?? []).map((x) => ({
        value: x.id,
        label: `${x.label}, ${x.state}`,
      })),
      niches: (c?.niches ?? []).map((x) => ({ value: x.code, label: x.label })),
      scenes: (c?.sceneComfortOptions ?? []).map((x) => ({
        value: x.code,
        label: x.label,
      })),
      disclosure: (code: string) =>
        c?.disclosures.find((d) => d.code === code)?.text,
    };
  }, [catalog.data, isCasting]);

  const goTo = async (next: StepId | "preview") => {
    setNavigating(next);
    try {
      const ok = await flush(true);
      if (!ok) return;
      if (next === "preview")
        router.push(`/company/listings/${listing.id}/preview` as Route);
      else setStep(next);
    } finally {
      setNavigating(null);
    }
  };

  // Drafts autosave, so these only guide; the API decides at submit.
  const live = useFieldErrors(
    {
      title: {
        label: "Title",
        required: true,
        rules: [length("Title", { min: 5, max: 140 })],
      },
      description: {
        label: "Description",
        required: true,
        rules: [length("Description", { min: 20, max: 5000 })],
      },
    },
    { title: draft.title ?? "", description: draft.description ?? "" },
  );
  const err = (key: string) =>
    (key === "title" || key === "description" ? live.errors[key] : undefined) ??
    fieldErrors[key];
  const rupees = (value: number | null | undefined) => paiseToRupees(value);

  const citySummary = draft.isRemote
    ? "Remote"
    : (draft.cityIds ?? [])
        .map(
          (cityId) =>
            options.cities.find((c) => c.value === cityId)?.label.split(",")[0],
        )
        .filter(Boolean)
        .slice(0, 3)
        .join(", ") || "No cities selected";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <Stepper
          steps={[
            { id: "basics", label: "Basics" },
            { id: "requirements", label: "Requirements" },
            { id: "budget", label: "Budget & publish" },
          ]}
          current={step}
          onSelect={(next) => goTo(next as StepId)}
        />
        <p
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          aria-live="polite"
        >
          {(saveState === "saving" || saveState === "pending") &&
            !(pendingRoles.current && !rolesReady(pendingRoles.current)) && (
              <Spinner size="xs" aria-hidden="true" />
            )}
          {saveState === "pending" &&
          pendingRoles.current &&
          !rolesReady(pendingRoles.current)
            ? "Finish each role (title, ages) to save roles"
            : saveState === "saving" || saveState === "pending"
              ? "Saving…"
              : saveState === "saved"
                ? "All changes saved"
                : saveState === "error"
                  ? "Not saved"
                  : "Autosave ready"}
        </p>
      </div>

      {saveError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm"
        >
          <span className="min-w-0 flex-1 break-words leading-relaxed">
            {saveError}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="w-fit shrink-0"
            loading={saveState === "saving"}
            onClick={() => flush(true)}
          >
            Retry save
          </Button>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {step === "basics" && (
            <Section
              title="Basics"
              description="What the opportunity is and where it happens."
            >
              <div className="space-y-4">
                <Field
                  id={`${id}-title`}
                  label="Title"
                  required
                  error={err("title")}
                  hint="At least 5 characters."
                >
                  <Input
                    id={`${id}-title`}
                    value={draft.title ?? ""}
                    maxLength={140}
                    onChange={(e) => set("title", e.target.value)}
                    onBlur={() => live.touch("title")}
                  />
                </Field>
                <Field
                  id={`${id}-desc`}
                  label="Description"
                  required
                  error={err("description")}
                  hint="At least 20 characters. Contact details are hidden from talent automatically."
                >
                  <Textarea
                    id={`${id}-desc`}
                    rows={6}
                    maxLength={5000}
                    value={draft.description ?? ""}
                    onChange={(e) => set("description", e.target.value)}
                    onBlur={() => live.touch("description")}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id={`${id}-cat`}
                    label="Categories"
                    required
                    error={err("categoryCodes")}
                  >
                    <MultiSelect
                      id={`${id}-cat`}
                      aria-label="Categories"
                      options={options.categories}
                      value={draft.categoryCodes ?? []}
                      max={10}
                      onChange={(v) => set("categoryCodes", v)}
                    />
                  </Field>
                  <Field
                    id={`${id}-lang`}
                    label="Languages"
                    required
                    error={err("languageCodes")}
                  >
                    <MultiSelect
                      id={`${id}-lang`}
                      aria-label="Languages"
                      options={options.languages}
                      value={draft.languageCodes ?? []}
                      max={10}
                      onChange={(v) => set("languageCodes", v)}
                    />
                  </Field>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id={`${id}-remote`}
                    checked={draft.isRemote ?? false}
                    onCheckedChange={(v) => set("isRemote", v)}
                  />
                  <Label htmlFor={`${id}-remote`}>
                    Remote (talent can be anywhere)
                  </Label>
                </div>
                <Field
                  id={`${id}-cities`}
                  label="Cities"
                  error={err("cityIds")}
                  hint="Choose at least one city unless the listing is remote."
                >
                  <MultiSelect
                    id={`${id}-cities`}
                    aria-label="Cities"
                    options={options.cities}
                    value={draft.cityIds ?? []}
                    max={20}
                    onChange={(v) => set("cityIds", v)}
                  />
                </Field>
              </div>
            </Section>
          )}

          {step === "requirements" && !isCasting && (
            <Section
              title="Requirements"
              description="Who you want to work with and what they deliver."
            >
              <div className="space-y-4">
                <Field
                  id={`${id}-plat`}
                  label="Platforms"
                  required
                  error={err("platforms")}
                >
                  <MultiSelect
                    id={`${id}-plat`}
                    aria-label="Platforms"
                    options={PLATFORMS}
                    value={draft.platforms ?? []}
                    onChange={(v) => set("platforms", v)}
                  />
                </Field>
                <Field
                  id={`${id}-niche`}
                  label="Niches"
                  error={err("nicheCodes")}
                >
                  <MultiSelect
                    id={`${id}-niche`}
                    aria-label="Niches"
                    options={options.niches}
                    value={draft.nicheCodes ?? []}
                    max={10}
                    onChange={(v) => set("nicheCodes", v)}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field
                    id={`${id}-fmin`}
                    label="Followers from"
                    error={err("followerMin")}
                  >
                    <Input
                      id={`${id}-fmin`}
                      type="number"
                      min={0}
                      value={draft.followerMin ?? ""}
                      onChange={(e) =>
                        set(
                          "followerMin",
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </Field>
                  <Field
                    id={`${id}-fmax`}
                    label="Followers to"
                    error={
                      err("followerMax") ??
                      (draft.followerMin != null &&
                      draft.followerMax != null &&
                      draft.followerMax < draft.followerMin
                        ? "Must be at least the lower limit."
                        : undefined)
                    }
                  >
                    <Input
                      id={`${id}-fmax`}
                      type="number"
                      min={0}
                      value={draft.followerMax ?? ""}
                      onChange={(e) =>
                        set(
                          "followerMax",
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </Field>
                  <Field
                    id={`${id}-amin`}
                    label="Minimum age"
                    error={err("ageMin")}
                  >
                    <Input
                      id={`${id}-amin`}
                      type="number"
                      min={1}
                      max={100}
                      value={draft.ageMin ?? ""}
                      onChange={(e) =>
                        set(
                          "ageMin",
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </Field>
                  <Field
                    id={`${id}-amax`}
                    label="Maximum age"
                    error={err("ageMax")}
                  >
                    <Input
                      id={`${id}-amax`}
                      type="number"
                      min={1}
                      max={100}
                      value={draft.ageMax ?? ""}
                      onChange={(e) =>
                        set(
                          "ageMax",
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </Field>
                </div>
                <Field
                  id={`${id}-gender`}
                  label="Gender preference"
                  hint="Leave empty for any."
                >
                  <MultiSelect
                    id={`${id}-gender`}
                    aria-label="Gender preference"
                    options={GENDERS}
                    value={draft.genderPref ?? []}
                    onChange={(v) => set("genderPref", v)}
                  />
                </Field>
                <DeliverablesEditor
                  value={draft.deliverables ?? []}
                  error={err("deliverables")}
                  onChange={(v) => set("deliverables", v)}
                />
              </div>
            </Section>
          )}

          {step === "requirements" && isCasting && (
            <div className="space-y-4">
              <Section title="Project type">
                <Field
                  id={`${id}-ptype`}
                  label="What are you casting for?"
                  required
                  error={err("projectType")}
                >
                  <div
                    id={`${id}-ptype`}
                    role="radiogroup"
                    aria-label="Project type"
                    className="flex flex-wrap gap-2"
                  >
                    {PROJECT_TYPES.map((type) => (
                      <Button
                        key={type.value}
                        type="button"
                        size="sm"
                        role="radio"
                        aria-checked={draft.projectType === type.value}
                        variant={
                          draft.projectType === type.value
                            ? "default"
                            : "outline"
                        }
                        onClick={() => set("projectType", type.value)}
                      >
                        {type.label}
                      </Button>
                    ))}
                  </div>
                </Field>
              </Section>
              <RolesEditor
                roles={roles}
                errors={fieldErrors}
                onChange={updateRoles}
              />
              <Section
                title="Scene and content disclosure"
                description="Talent see this before applying. Be specific about anything sensitive."
              >
                <div className="space-y-4">
                  <Field
                    id={`${id}-scenes`}
                    label="Scenes this project includes"
                    error={err("sceneDisclosureCodes")}
                  >
                    <MultiSelect
                      id={`${id}-scenes`}
                      aria-label="Scene disclosures"
                      options={options.scenes}
                      value={draft.sceneDisclosureCodes ?? []}
                      onChange={(v) => set("sceneDisclosureCodes", v)}
                    />
                  </Field>
                  <Field
                    id={`${id}-content`}
                    label="Additional content notes"
                    error={err("contentDisclosure")}
                  >
                    <Textarea
                      id={`${id}-content`}
                      rows={3}
                      maxLength={1000}
                      value={draft.contentDisclosure ?? ""}
                      onChange={(e) =>
                        set("contentDisclosure", e.target.value || null)
                      }
                    />
                  </Field>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`${id}-confirm`}
                      checked={sceneConfirmed}
                      onCheckedChange={(v) => {
                        setSceneConfirmed(v === true);
                        pendingPatch.current = {
                          ...pendingPatch.current,
                          sceneDisclosureConfirmed: v === true,
                        };
                        schedule();
                      }}
                    />
                    <Label
                      htmlFor={`${id}-confirm`}
                      className="text-sm font-normal leading-snug"
                    >
                      I confirm the scene disclosures above are complete (an
                      empty list is fine if none apply).
                    </Label>
                  </div>
                </div>
              </Section>
            </div>
          )}

          {step === "budget" && (
            <Section
              title="Budget and publish"
              description="Amounts are in rupees. Talent see the budget after signing in to the app."
            >
              <div className="space-y-4">
                <Field
                  id={`${id}-comp`}
                  label="Compensation"
                  required
                  error={err("compensationType")}
                >
                  <OptionSelect
                    id={`${id}-comp`}
                    value={draft.compensationType ?? ""}
                    onValueChange={(v) =>
                      set(
                        "compensationType",
                        (v || null) as CompensationType | null,
                      )
                    }
                    options={isCasting ? CASTING_PAY : COLLAB_PAY}
                    placeholder="Choose"
                  />
                </Field>
                {!isCasting && draft.compensationType === "PAID" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      id={`${id}-bmin`}
                      label="Budget from (₹)"
                      error={err("budgetMinPaise") ?? err("budget")}
                    >
                      <Input
                        id={`${id}-bmin`}
                        type="number"
                        min={0}
                        value={rupees(draft.budgetMinPaise)}
                        onChange={(e) =>
                          set("budgetMinPaise", rupeesToPaise(e.target.value))
                        }
                      />
                    </Field>
                    <Field
                      id={`${id}-bmax`}
                      label="Budget up to (₹)"
                      error={err("budgetMaxPaise")}
                    >
                      <Input
                        id={`${id}-bmax`}
                        type="number"
                        min={0}
                        value={rupees(draft.budgetMaxPaise)}
                        onChange={(e) =>
                          set("budgetMaxPaise", rupeesToPaise(e.target.value))
                        }
                      />
                    </Field>
                  </div>
                )}
                {!isCasting && draft.compensationType === "BARTER" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      id={`${id}-barter`}
                      label="What the talent receives"
                      error={err("barterDetails") ?? err("barter")}
                    >
                      <Textarea
                        id={`${id}-barter`}
                        rows={2}
                        maxLength={1000}
                        value={draft.barterDetails ?? ""}
                        onChange={(e) =>
                          set("barterDetails", e.target.value || null)
                        }
                      />
                    </Field>
                    <Field
                      id={`${id}-bval`}
                      label="Approximate value (₹)"
                      error={err("barterValuePaise")}
                    >
                      <Input
                        id={`${id}-bval`}
                        type="number"
                        min={0}
                        value={rupees(draft.barterValuePaise)}
                        onChange={(e) =>
                          set("barterValuePaise", rupeesToPaise(e.target.value))
                        }
                      />
                    </Field>
                  </div>
                )}
                {!isCasting && draft.compensationType === "AFFILIATE" && (
                  <Field
                    id={`${id}-aff`}
                    label="Affiliate terms"
                    error={err("affiliateTerms")}
                  >
                    <Textarea
                      id={`${id}-aff`}
                      rows={2}
                      maxLength={1000}
                      value={draft.affiliateTerms ?? ""}
                      onChange={(e) =>
                        set("affiliateTerms", e.target.value || null)
                      }
                    />
                  </Field>
                )}
                {!isCasting && draft.compensationType === "REIMBURSEMENT" && (
                  <Field
                    id={`${id}-reimb`}
                    label="Reimbursement cap (₹)"
                    error={
                      err("reimbursementCapPaise") ?? err("reimbursementCap")
                    }
                  >
                    <Input
                      id={`${id}-reimb`}
                      type="number"
                      min={0}
                      value={rupees(draft.reimbursementCapPaise)}
                      onChange={(e) =>
                        set(
                          "reimbursementCapPaise",
                          rupeesToPaise(e.target.value),
                        )
                      }
                    />
                  </Field>
                )}
                {isCasting && (
                  <p className="text-sm text-muted-foreground">
                    Pay is set per role in the Requirements step.
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field
                    id={`${id}-apply`}
                    label="Apply by"
                    required
                    error={err("applyBy")}
                  >
                    <DatePicker
                      id={`${id}-apply`}
                      min={todayIst()}
                      value={draft.applyBy ?? ""}
                      invalid={Boolean(err("applyBy"))}
                      placeholder="Select deadline"
                      onChange={(nextDate) => set("applyBy", nextDate || null)}
                    />
                  </Field>
                  <Field
                    id={`${id}-start`}
                    label={isCasting ? "Shoot starts" : "Campaign starts"}
                    error={err("shootStart")}
                  >
                    <DatePicker
                      id={`${id}-start`}
                      max={draft.shootEnd ?? undefined}
                      value={draft.shootStart ?? ""}
                      invalid={Boolean(err("shootStart"))}
                      placeholder="Select start date"
                      onChange={(nextDate) =>
                        set("shootStart", nextDate || null)
                      }
                    />
                  </Field>
                  <Field
                    id={`${id}-end`}
                    label={isCasting ? "Shoot ends" : "Campaign ends"}
                    error={err("shootEnd")}
                  >
                    <DatePicker
                      id={`${id}-end`}
                      min={draft.shootStart ?? undefined}
                      value={draft.shootEnd ?? ""}
                      invalid={Boolean(err("shootEnd"))}
                      placeholder="Select end date"
                      onChange={(nextDate) => set("shootEnd", nextDate || null)}
                    />
                  </Field>
                </div>
                <Field
                  id={`${id}-loc`}
                  label="Location"
                  error={err("locationText")}
                >
                  <Input
                    id={`${id}-loc`}
                    maxLength={200}
                    value={draft.locationText ?? ""}
                    onChange={(e) =>
                      set("locationText", e.target.value || null)
                    }
                  />
                </Field>

                {!isCasting && (
                  <Field
                    id={`${id}-adtext`}
                    label="Your #ad disclosure text (optional)"
                    hint="Shown to talent above the ASCI guidance."
                    error={err("adDisclosureText")}
                  >
                    <Textarea
                      id={`${id}-adtext`}
                      rows={2}
                      maxLength={500}
                      value={draft.adDisclosureText ?? ""}
                      onChange={(e) =>
                        set("adDisclosureText", e.target.value || null)
                      }
                    />
                  </Field>
                )}
                {owner ? (
                  <Field id={`${id}-promo`} label="Listing type">
                    <div
                      id={`${id}-promo`}
                      role="radiogroup"
                      aria-label="Listing type"
                      className="flex flex-wrap gap-2"
                    >
                      {[
                        { value: "", label: "Free" },
                        ...(billingCatalog.data?.promotions ?? []).map((p) => ({
                          value: p.code,
                          label: `${p.label} · ${formatPaise(p.totalPaise)}`,
                        })),
                      ].map((choice) => (
                        <Button
                          key={choice.value || "free"}
                          type="button"
                          size="sm"
                          role="radio"
                          aria-checked={
                            (draft.promotionCode ?? "") === choice.value
                          }
                          variant={
                            (draft.promotionCode ?? "") === choice.value
                              ? "default"
                              : "outline"
                          }
                          onClick={() =>
                            set("promotionCode", choice.value || null)
                          }
                        >
                          {choice.label}
                        </Button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Nothing is charged before approval. A featured slot from
                      your plan is used automatically; otherwise you pay once
                      the post is live.
                    </p>
                  </Field>
                ) : null}

                <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3 text-sm">
                  <p className="font-medium">Disclosures talent will see</p>
                  {!isCasting && draft.adDisclosureText && (
                    <p className="text-muted-foreground">
                      {draft.adDisclosureText}
                    </p>
                  )}
                  {!isCasting && (
                    <p className="text-muted-foreground">
                      {options.disclosure("ASCI_AD") ??
                        "Sponsored posts must be labelled as advertisements (#ad) under the ASCI guidelines."}
                    </p>
                  )}
                  {isCasting && (
                    <p className="text-muted-foreground">
                      Scenes:{" "}
                      {(draft.sceneDisclosureCodes ?? []).length > 0
                        ? (draft.sceneDisclosureCodes ?? [])
                            .map(
                              (code) =>
                                options.scenes.find((s) => s.value === code)
                                  ?.label ?? code,
                            )
                            .join(", ")
                        : "none declared"}
                    </p>
                  )}
                  {isCasting && roles.some((r) => r.isChildRole) && (
                    <p className="text-muted-foreground">
                      {options.disclosure("GUARDIAN_NOTICE") ??
                        "Child roles: a parent or guardian must be present on set at all times."}
                    </p>
                  )}
                </div>
              </div>
            </Section>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              loading={
                navigating === (step === "budget" ? "requirements" : "basics")
              }
              onClick={() =>
                goTo(step === "budget" ? "requirements" : "basics")
              }
              disabled={step === "basics" || navigating !== null}
            >
              Back
            </Button>
            {step === "budget" ? (
              <Button
                loading={navigating === "preview"}
                disabled={navigating !== null}
                onClick={() => goTo("preview")}
              >
                Preview and submit
              </Button>
            ) : (
              <Button
                loading={
                  navigating === (step === "basics" ? "requirements" : "budget")
                }
                disabled={navigating !== null}
                onClick={() =>
                  goTo(step === "basics" ? "requirements" : "budget")
                }
              >
                Next
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-14">
          <Section
            title="Live draft summary"
            description="Updates automatically as you edit."
          >
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Title
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {draft.title?.trim() || "Untitled draft"}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-border/70 pt-2.5">
                <div>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    Format
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-foreground">
                    {isCasting ? "Casting Call" : "Brand Collab"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    Location
                  </dt>
                  <dd className="mt-0.5 truncate text-xs font-medium text-foreground">
                    {citySummary}
                  </dd>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-border/70 pt-2.5">
                <div>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    {isCasting ? "Roles" : "Deliverables"}
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium tabular-nums text-foreground">
                    {isCasting
                      ? `${roles.length} role${roles.length === 1 ? "" : "s"}`
                      : `${(draft.deliverables ?? []).length} item${(draft.deliverables ?? []).length === 1 ? "" : "s"}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    Apply by
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-foreground">
                    {draft.applyBy || "Not set"}
                  </dd>
                </div>
              </div>
            </dl>
            <Button
              size="sm"
              variant="outline"
              className="mt-4 w-full"
              loading={navigating === "preview"}
              disabled={navigating !== null}
              onClick={() => goTo("preview")}
            >
              Preview & submit
            </Button>
          </Section>
        </aside>
      </div>

      <Dialog open={conflict} onOpenChange={setConflict}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>This listing changed elsewhere</DialogTitle>
            <DialogDescription>
              Someone (or another tab) saved a newer version. Reload it to
              continue; your unsaved edits in this tab will be replaced.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <div className="flex justify-end">
              <Button loading={reloading} onClick={reloadLatest}>
                Reload latest version
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DeliverablesEditor({
  value,
  error,
  onChange,
}: {
  value: Deliverable[];
  error?: string;
  onChange: (value: Deliverable[]) => void;
}) {
  const id = useId();
  const update = (index: number, patch: Partial<Deliverable>) =>
    onChange(
      value.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Deliverables{" "}
        <span className="text-destructive" aria-hidden>
          *
        </span>
      </p>
      {value.map((item, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity besides position
          key={index}
          className="grid items-end gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_6rem_1fr_auto]"
        >
          <div className="space-y-1">
            <Label htmlFor={`${id}-${index}-kind`} className="text-xs">
              Type
            </Label>
            <OptionSelect
              id={`${id}-${index}-kind`}
              value={item.kind}
              onValueChange={(v) =>
                update(index, { kind: v as DeliverableKind })
              }
              options={DELIVERABLES}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-${index}-count`} className="text-xs">
              Count
            </Label>
            <Input
              id={`${id}-${index}-count`}
              type="number"
              min={1}
              max={100}
              value={item.count}
              onChange={(e) =>
                update(index, {
                  count: Math.max(1, Number(e.target.value) || 1),
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-${index}-notes`} className="text-xs">
              Notes
            </Label>
            <Input
              id={`${id}-${index}-notes`}
              maxLength={300}
              value={item.notes ?? ""}
              onChange={(e) =>
                update(index, { notes: e.target.value || undefined })
              }
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove deliverable ${index + 1}`}
            onClick={() => onChange(value.filter((_v, i) => i !== index))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={value.length >= 20}
        onClick={() => onChange([...value, { kind: "IG_REEL", count: 1 }])}
      >
        <Plus className="h-3.5 w-3.5" /> Add deliverable
      </Button>
    </div>
  );
}

function RolesEditor({
  roles,
  errors,
  onChange,
}: {
  roles: ListingRoleInput[];
  errors: Record<string, string>;
  onChange: (roles: ListingRoleInput[]) => void;
}) {
  const id = useId();
  const update = (index: number, patch: Partial<ListingRoleInput>) =>
    onChange(
      roles.map((role, i) => (i === index ? { ...role, ...patch } : role)),
    );
  const num = (value: string) => (value === "" ? null : Number(value));

  return (
    <Section
      title="Roles"
      description="Each role gets its own applicants. Child roles (under 18) need a guardian on set."
      actions={
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={roles.length >= 30}
          onClick={() => onChange([...roles, emptyRole()])}
        >
          <Plus className="h-3.5 w-3.5" /> Add role
        </Button>
      }
    >
      {roles.length === 0 && (
        <p
          className={cn(
            "text-sm",
            errors.roles ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {errors.roles ?? "Add at least one role."}
        </p>
      )}
      <div className="space-y-4">
        {roles.map((role, index) => {
          const e = (field: string) => errors[`roles.${index}.${field}`];
          const prefix = `${id}-${index}`;
          return (
            <fieldset
              // biome-ignore lint/suspicious/noArrayIndexKey: roles are replaced as a list
              key={index}
              className="space-y-3 rounded-md border border-border p-3"
            >
              <legend className="px-1 text-sm font-medium">
                Role {index + 1}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  id={`${prefix}-title`}
                  label="Role title"
                  required
                  error={e("title")}
                >
                  <Input
                    id={`${prefix}-title`}
                    maxLength={120}
                    value={role.title}
                    onChange={(ev) => update(index, { title: ev.target.value })}
                  />
                </Field>
                <Field id={`${prefix}-gender`} label="Gender">
                  <OptionSelect
                    id={`${prefix}-gender`}
                    value={role.gender ?? ""}
                    onValueChange={(v) =>
                      update(index, { gender: (v || null) as Gender | null })
                    }
                    options={[
                      { value: "", label: "Any" },
                      ...GENDERS.map((g) => ({
                        value: g.value,
                        label: g.label,
                      })),
                    ]}
                  />
                </Field>
                <Field
                  id={`${prefix}-amin`}
                  label="Age from"
                  error={e("ageMin")}
                >
                  <Input
                    id={`${prefix}-amin`}
                    type="number"
                    min={1}
                    max={100}
                    value={role.ageMin ?? ""}
                    onChange={(ev) =>
                      update(index, { ageMin: num(ev.target.value) })
                    }
                  />
                </Field>
                <Field id={`${prefix}-amax`} label="Age to" error={e("ageMax")}>
                  <Input
                    id={`${prefix}-amax`}
                    type="number"
                    min={1}
                    max={100}
                    value={role.ageMax ?? ""}
                    onChange={(ev) =>
                      update(index, { ageMax: num(ev.target.value) })
                    }
                  />
                </Field>
                <Field id={`${prefix}-pay`} label="Pay (₹)">
                  <Input
                    id={`${prefix}-pay`}
                    type="number"
                    min={0}
                    value={paiseToRupees(role.payPaise)}
                    onChange={(ev) =>
                      update(index, {
                        payPaise: rupeesToPaise(ev.target.value),
                      })
                    }
                  />
                </Field>
                <Field id={`${prefix}-unit`} label="Pay unit">
                  <OptionSelect
                    id={`${prefix}-unit`}
                    value={role.payUnit ?? "DAY"}
                    onValueChange={(v) =>
                      update(index, { payUnit: v as "DAY" | "PROJECT" })
                    }
                    options={[
                      { value: "DAY", label: "Per day" },
                      { value: "PROJECT", label: "Per project" },
                    ]}
                  />
                </Field>
                <Field id={`${prefix}-open`} label="Openings">
                  <Input
                    id={`${prefix}-open`}
                    type="number"
                    min={1}
                    max={500}
                    value={role.openings}
                    onChange={(ev) =>
                      update(index, {
                        openings: Math.max(1, Number(ev.target.value) || 1),
                      })
                    }
                  />
                </Field>
              </div>
              <Field id={`${prefix}-desc`} label="Description">
                <Textarea
                  id={`${prefix}-desc`}
                  rows={2}
                  maxLength={2000}
                  value={role.description ?? ""}
                  onChange={(ev) =>
                    update(index, { description: ev.target.value || null })
                  }
                />
              </Field>
              <div className="flex flex-wrap gap-5">
                <div className="flex items-center gap-2">
                  <Switch
                    id={`${prefix}-child`}
                    checked={role.isChildRole}
                    onCheckedChange={(v) => update(index, { isChildRole: v })}
                  />
                  <Label htmlFor={`${prefix}-child`}>
                    Child role (under 18)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id={`${prefix}-aud`}
                    checked={role.auditionRequired}
                    onCheckedChange={(v) =>
                      update(index, { auditionRequired: v })
                    }
                  />
                  <Label htmlFor={`${prefix}-aud`}>
                    Audition video required
                  </Label>
                </div>
              </div>
              {e("isChildRole") && (
                <p role="alert" className="text-xs text-destructive">
                  {e("isChildRole")}
                </p>
              )}
              {role.auditionRequired && (
                <Field
                  id={`${prefix}-ainst`}
                  label="Audition instructions"
                  required
                  error={e("auditionInstructions")}
                >
                  <Textarea
                    id={`${prefix}-ainst`}
                    rows={2}
                    maxLength={2000}
                    value={role.auditionInstructions ?? ""}
                    onChange={(ev) =>
                      update(index, {
                        auditionInstructions: ev.target.value || null,
                      })
                    }
                  />
                </Field>
              )}
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange(roles.filter((_r, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove role
                </Button>
              </div>
            </fieldset>
          );
        })}
      </div>
    </Section>
  );
}
