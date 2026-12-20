"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
import {
  ArrowRight,
  CheckCircle2,
  Film,
  Plus,
  Sparkles,
  Trash2,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { catalogLookups, useCatalog } from "@/lib/api/catalog";
import { errorMessage, isApiError } from "@/lib/api/errors";
import {
  useCreateListing,
  usePatchListingById,
  useSubmitListingById,
} from "@/lib/api/listings";
import type {
  CompensationType,
  Deliverable,
  DeliverableKind,
  Listing,
  ListingType,
  ProjectType,
  SocialPlatform,
} from "@/lib/api/types";
import { PROJECT_TYPES } from "@/lib/api/types";
import {
  formatDate,
  formatRange,
  humanize,
  rupeesToPaise,
  todayIst,
} from "@/lib/format";
import { showSuccessToast } from "@/lib/shared/toast/toast-api";
import { cn } from "@/lib/utils";

const DELIVERABLE_OPTIONS: { value: DeliverableKind; label: string }[] = [
  { value: "IG_REEL", label: "Instagram reel" },
  { value: "IG_STORY", label: "Story set" },
  { value: "IG_POST", label: "Instagram post" },
  { value: "YT_VIDEO", label: "YouTube integration" },
  { value: "YT_SHORT", label: "YouTube short" },
  { value: "USAGE_ADDON", label: "Usage add-on (per month)" },
  { value: "FB_REEL", label: "Facebook reel" },
  { value: "EVENT", label: "Live / event" },
];

interface DeliverableRow extends Deliverable {
  uid: string;
}

const makeDeliverable = (kind: DeliverableKind, count = 1): DeliverableRow => ({
  uid: crypto.randomUUID(),
  kind,
  count,
});

export function CreateCampaignDrawer({
  open,
  onOpenChange,
  initialType,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType?: ListingType;
  onCreated?: (listing: Listing) => void;
}) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const createListing = useCreateListing();

  const [step, setStep] = useState<1 | 2 | 3 | "success">(initialType ? 2 : 1);
  const [type, setType] = useState<ListingType>(initialType ?? "COLLAB");
  const [draft, setDraft] = useState<Listing | null>(null);
  const [submittedListing, setSubmittedListing] = useState<Listing | null>(
    null,
  );

  // Step 2: Brief
  const [title, setTitle] = useState("");
  const [categoryCode, setCategoryCode] = useState("");
  const [cityId, setCityId] = useState("");
  const [isRemote, setIsRemote] = useState(true);
  const [languageCodes, setLanguageCodes] = useState<string[]>(["en"]);
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(["INSTAGRAM"]);
  const [projectType, setProjectType] = useState<ProjectType>("AD_TVC");
  const [description, setDescription] = useState("");

  // Step 3: Budget & publish
  const [compensationType, setCompensationType] =
    useState<CompensationType>("PAID");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [applyBy, setApplyBy] = useState("");
  const [shootStart, setShootStart] = useState("");
  const [shootEnd, setShootEnd] = useState("");
  const [deliverables, setDeliverables] = useState<DeliverableRow[]>(() => [
    makeDeliverable("IG_REEL", 1),
  ]);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const today = todayIst();
  const clearFieldError = (key: string) => {
    setError(null);
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const patch = usePatchListingById({ silent: true });
  const submit = useSubmitListingById();

  function resetAll() {
    setStep(initialType ? 2 : 1);
    setType(initialType ?? "COLLAB");
    setDraft(null);
    setSubmittedListing(null);
    setTitle("");
    setCategoryCode("");
    setCityId("");
    setIsRemote(true);
    setLanguageCodes(["en"]);
    setPlatforms(["INSTAGRAM"]);
    setProjectType("AD_TVC");
    setDescription("");
    setCompensationType("PAID");
    setBudgetMin("");
    setBudgetMax("");
    setApplyBy("");
    setShootStart("");
    setShootEnd("");
    setDeliverables([makeDeliverable("IG_REEL", 1)]);
    setPublishImmediately(true);
    setError(null);
    setFieldErrors({});
  }

  function handleOpenChange(next: boolean) {
    if (!next) resetAll();
    onOpenChange(next);
  }

  function toggleLang(code: string) {
    setLanguageCodes((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code],
    );
  }

  function togglePlatform(p: SocialPlatform) {
    setPlatforms((prev) =>
      prev.includes(p)
        ? prev.length > 1
          ? prev.filter((x) => x !== p)
          : prev
        : [...prev, p],
    );
  }

  async function ensureDraft(chosenType: ListingType): Promise<Listing> {
    if (draft && draft.type === chosenType) return draft;
    const created = await createListing.mutateAsync(chosenType);
    setDraft(created);
    return created;
  }

  async function goToStep2() {
    setError(null);
    setFieldErrors({});
    setStep(2);
  }

  async function goToStep3() {
    setError(null);
    const nextErrors: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 5) {
      nextErrors.title =
        "Enter a clear campaign title (at least 5 characters).";
    }
    if (!categoryCode) {
      nextErrors.categoryCode = "Select a primary category.";
    }
    if (!isRemote && !cityId) {
      nextErrors.cityId = "Pick a city or mark this campaign as Remote.";
    }
    if (!description.trim() || description.trim().length < 20) {
      nextErrors.description = "Write a brief of at least 20 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please fix the highlighted fields above before continuing.");
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      const current = await ensureDraft(type);
      const updated = await patch.mutateAsync({
        id: current.id,
        patch: {
          version: current.version,
          title: title.trim(),
          description: description.trim(),
          categoryCodes: [categoryCode],
          languageCodes,
          cityIds: !isRemote && cityId ? [Number(cityId)] : [],
          isRemote,
          platforms: type === "COLLAB" ? platforms : [],
          projectType: type === "CASTING" ? projectType : null,
        },
      });
      setDraft(updated);
      showSuccessToast("Brief saved");
      setStep(3);
    } catch (err) {
      if (isApiError(err) && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
        setError("Please check the highlighted fields above.");
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  }

  async function finalizeCampaign() {
    setError(null);
    if (!draft) return;
    const nextErrors: Record<string, string> = {};
    if (!applyBy) {
      nextErrors.applyBy = "Choose an applications closing date.";
    } else if (applyBy < today) {
      nextErrors.applyBy = "Applications closing date cannot be in the past.";
    }
    if (shootStart && shootStart < today) {
      nextErrors.shootStart = "Campaign start date cannot be in the past.";
    }
    if (shootEnd && shootEnd < today) {
      nextErrors.shootEnd = "Campaign end date cannot be in the past.";
    } else if (shootStart && shootEnd && shootEnd < shootStart) {
      nextErrors.shootEnd = "Campaign end date must be on or after start date.";
    }
    const minPaise = rupeesToPaise(budgetMin);
    const maxPaise = rupeesToPaise(budgetMax);
    if (
      compensationType === "PAID" &&
      minPaise === null &&
      maxPaise === null &&
      type === "COLLAB"
    ) {
      nextErrors.budget = "Enter a budget range for paid collaborations.";
    } else if (minPaise !== null && maxPaise !== null && maxPaise < minPaise) {
      nextErrors.budget = "Maximum budget must be at least minimum budget.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please fix the highlighted fields above before publishing.");
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      let current = await patch.mutateAsync({
        id: draft.id,
        patch: {
          version: draft.version,
          compensationType,
          budgetMinPaise: minPaise,
          budgetMaxPaise: maxPaise,
          deliverables:
            type === "COLLAB"
              ? deliverables.map(({ kind, count }) => ({ kind, count }))
              : [],
          applyBy,
          shootStart: shootStart || null,
          shootEnd: shootEnd || null,
        },
      });
      setDraft(current);

      if (publishImmediately) {
        current = await submit.mutateAsync(current.id);
        setSubmittedListing(current);
        setStep("success");
      } else {
        setSubmittedListing(current);
        showSuccessToast("Draft saved");
        onCreated?.(current);
        handleOpenChange(false);
      }
    } catch (err) {
      if (isApiError(err) && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
        setError("Please check the highlighted fields above.");
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  }

  const talentCategories = (catalog.data?.categories ?? []).filter(
    (c) => c.kind === "TALENT",
  );

  return (
    <RightDrawer open={open} onOpenChange={handleOpenChange}>
      <RightDrawerContent
        title={step === "success" ? "Campaign submitted" : "Create campaign"}
        brandLabel="TRUE CASTING"
        onBack={
          step === 2 && !initialType
            ? () => setStep(1)
            : step === 3
              ? () => setStep(2)
              : undefined
        }
        footer={
          step === 1 ? (
            <div className="flex justify-end">
              <Button loading={saving} onClick={goToStep2}>
                Continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : step === 2 ? (
            <div className="flex items-center justify-between gap-2">
              {!initialType ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
              ) : (
                <span />
              )}
              <Button loading={saving} onClick={goToStep3}>
                Continue to budget
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : step === 3 ? (
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button loading={saving} onClick={finalizeCampaign}>
                {publishImmediately ? "Publish campaign" : "Save as draft"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : undefined
        }
      >
        {step !== "success" && (
          <div className="mb-5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
              Step {step} of 3
            </span>
            <div className="flex gap-1.5">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={cn(
                    "h-1.5 w-8 rounded-full transition-colors",
                    Number(step) >= n ? "bg-brand" : "bg-muted",
                  )}
                />
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Choose a campaign type
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Select how you want talent to engage with this opportunity.
              </p>
            </div>

            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => setType("COLLAB")}
                className={cn(
                  "rounded-xl border p-4 text-left transition-all",
                  type === "COLLAB"
                    ? "border-brand bg-brand/6 ring-1 ring-brand/30"
                    : "border-border bg-card hover:border-border-strong",
                )}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand" />
                  <span className="font-display text-base font-semibold text-foreground">
                    Brand Collab
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Creator collaborations with Instagram, YouTube, or Facebook
                  deliverables and content usage rights.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setType("CASTING")}
                className={cn(
                  "rounded-xl border p-4 text-left transition-all",
                  type === "CASTING"
                    ? "border-brand bg-brand/6 ring-1 ring-brand/30"
                    : "border-border bg-card hover:border-border-strong",
                )}
              >
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-brand" />
                  <span className="font-display text-base font-semibold text-foreground">
                    Casting Call
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Actors, models, anchors, and performers for films, series,
                  commercial shoots, or live events.
                </p>
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Build your brief
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Matching talent see this overview when deciding to apply.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cc-title" required>
                Campaign title
              </Label>
              <Input
                id="cc-title"
                value={title}
                error={fieldErrors.title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError("title");
                }}
                placeholder={
                  type === "COLLAB"
                    ? "e.g. Summer Skincare Launch Reels"
                    : "e.g. Lead Female for Festive Jewellery TVC"
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cc-cat" required>
                  Category
                </Label>
                <OptionSelect
                  id="cc-cat"
                  value={categoryCode}
                  invalid={Boolean(
                    fieldErrors.categoryCode || fieldErrors.categoryCodes,
                  )}
                  onValueChange={(value) => {
                    setCategoryCode(value);
                    clearFieldError("categoryCode");
                    clearFieldError("categoryCodes");
                  }}
                  placeholder="Select category"
                  options={talentCategories.map((c) => ({
                    value: c.code,
                    label: c.label,
                  }))}
                />
                {(fieldErrors.categoryCode || fieldErrors.categoryCodes) && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {fieldErrors.categoryCode ?? fieldErrors.categoryCodes}
                  </p>
                )}
              </div>

              {type === "CASTING" && (
                <div className="space-y-1.5">
                  <Label htmlFor="cc-proj">Project type</Label>
                  <OptionSelect
                    id="cc-proj"
                    value={projectType}
                    onValueChange={(v) => setProjectType(v as ProjectType)}
                    options={PROJECT_TYPES}
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Location</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="cc-remote"
                  checked={isRemote}
                  onCheckedChange={(v) => {
                    setIsRemote(v === true);
                    clearFieldError("cityId");
                    clearFieldError("cityIds");
                  }}
                />
                <Label htmlFor="cc-remote" className="font-normal">
                  Remote / talent can shoot from anywhere
                </Label>
              </div>
              {!isRemote && (
                <>
                  <OptionSelect
                    value={cityId}
                    invalid={Boolean(fieldErrors.cityId || fieldErrors.cityIds)}
                    onValueChange={(value) => {
                      setCityId(value);
                      clearFieldError("cityId");
                      clearFieldError("cityIds");
                    }}
                    placeholder="Select city"
                    options={(catalog.data?.cities ?? []).map((c) => ({
                      value: String(c.id),
                      label: c.label,
                    }))}
                  />
                  {(fieldErrors.cityId || fieldErrors.cityIds) && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-destructive"
                    >
                      {fieldErrors.cityId ?? fieldErrors.cityIds}
                    </p>
                  )}
                </>
              )}
            </div>

            {type === "COLLAB" && (
              <div className="space-y-1.5">
                <Label>Platforms</Label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    ["INSTAGRAM", "YOUTUBE", "FACEBOOK"] as SocialPlatform[]
                  ).map((p) => {
                    const active = platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePlatform(p)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-brand bg-brand/10 text-brand"
                            : "border-border bg-surface text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {humanize(p)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Languages</Label>
              <div className="flex flex-wrap gap-1.5">
                {(catalog.data?.languages ?? []).slice(0, 8).map((l) => {
                  const active = languageCodes.includes(l.code);
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => toggleLang(l.code)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-brand bg-brand/10 text-brand"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cc-desc" required>
                Campaign brief
              </Label>
              <Textarea
                id="cc-desc"
                rows={4}
                value={description}
                error={fieldErrors.description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  clearFieldError("description");
                }}
                placeholder="Describe concept, key talking points, tone, and who fits best..."
              />
              {fieldErrors.description && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.description}
                </p>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Budget and publish
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Set compensation, timeline, deliverables, and go-live mode.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cc-comp">Compensation model</Label>
              <OptionSelect
                id="cc-comp"
                value={compensationType}
                onValueChange={(v) =>
                  setCompensationType(v as CompensationType)
                }
                options={[
                  { value: "PAID", label: "Paid" },
                  { value: "BARTER", label: "Barter" },
                  { value: "AFFILIATE", label: "Affiliate / commission" },
                  { value: "REIMBURSEMENT", label: "Expense reimbursement" },
                  { value: "UNPAID", label: "Unpaid / credits" },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cc-bmin">Budget from (₹)</Label>
                  <Input
                    id="cc-bmin"
                    inputMode="numeric"
                    value={budgetMin}
                    aria-invalid={Boolean(
                      fieldErrors.budget ?? fieldErrors.budgetMinPaise,
                    )}
                    onChange={(e) => {
                      setBudgetMin(e.target.value);
                      clearFieldError("budget");
                      clearFieldError("budgetMinPaise");
                    }}
                    placeholder="15000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cc-bmax">Budget to (₹)</Label>
                  <Input
                    id="cc-bmax"
                    inputMode="numeric"
                    value={budgetMax}
                    aria-invalid={Boolean(
                      fieldErrors.budget ?? fieldErrors.budgetMaxPaise,
                    )}
                    onChange={(e) => {
                      setBudgetMax(e.target.value);
                      clearFieldError("budget");
                      clearFieldError("budgetMaxPaise");
                    }}
                    placeholder="35000"
                  />
                </div>
              </div>
              {(fieldErrors.budget ||
                fieldErrors.budgetMinPaise ||
                fieldErrors.budgetMaxPaise) && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.budget ??
                    fieldErrors.budgetMinPaise ??
                    fieldErrors.budgetMaxPaise}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cc-applyby" required>
                  Applications close
                </Label>
                <Input
                  id="cc-applyby"
                  type="date"
                  min={today}
                  value={applyBy}
                  error={fieldErrors.applyBy}
                  onChange={(e) => {
                    setApplyBy(e.target.value);
                    clearFieldError("applyBy");
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-sstart">Campaign starts</Label>
                <Input
                  id="cc-sstart"
                  type="date"
                  min={today}
                  value={shootStart}
                  error={fieldErrors.shootStart}
                  onChange={(e) => {
                    setShootStart(e.target.value);
                    clearFieldError("shootStart");
                    clearFieldError("shootEnd");
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-send">Campaign ends</Label>
                <Input
                  id="cc-send"
                  type="date"
                  min={shootStart && shootStart >= today ? shootStart : today}
                  value={shootEnd}
                  error={fieldErrors.shootEnd}
                  onChange={(e) => {
                    setShootEnd(e.target.value);
                    clearFieldError("shootEnd");
                  }}
                />
              </div>
            </div>

            {type === "COLLAB" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Deliverables</Label>
                  <button
                    type="button"
                    onClick={() =>
                      setDeliverables((prev) => [
                        ...prev,
                        makeDeliverable("IG_STORY", 1),
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add deliverable
                  </button>
                </div>
                <div className="space-y-2">
                  {deliverables.map((d, idx) => (
                    <div key={d.uid} className="flex items-center gap-2">
                      <div className="flex-1">
                        <OptionSelect
                          value={d.kind}
                          onValueChange={(v) =>
                            setDeliverables((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, kind: v as DeliverableKind }
                                  : row,
                              ),
                            )
                          }
                          options={DELIVERABLE_OPTIONS}
                        />
                      </div>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        className="w-20"
                        value={d.count}
                        onChange={(e) =>
                          setDeliverables((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    count: Math.max(
                                      1,
                                      Number(e.target.value) || 1,
                                    ),
                                  }
                                : row,
                            ),
                          )
                        }
                      />
                      {deliverables.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            setDeliverables((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          aria-label="Remove deliverable"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              draft && (
                <div className="rounded-lg border border-border bg-surface-raised/50 p-3 text-xs text-muted-foreground">
                  Need multiple casting roles or audition instructions?{" "}
                  <Link
                    href={`/company/listings/${draft.id}/edit`}
                    className="font-semibold text-brand hover:underline"
                  >
                    Configure detailed roles in full editor →
                  </Link>
                </div>
              )
            )}

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-raised/50 p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Publish immediately
                </p>
                <p className="text-xs text-muted-foreground">
                  Submits for quality review and notifies matching talent as
                  soon as approved.
                </p>
              </div>
              <Switch
                checked={publishImmediately}
                onCheckedChange={setPublishImmediately}
                aria-label="Publish immediately"
              />
            </div>
          </div>
        )}

        {step === "success" && submittedListing && (
          <div className="space-y-5 py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <Pill tone="success">
                {submittedListing.status === "LIVE"
                  ? "CAMPAIGN IS LIVE"
                  : "CAMPAIGN SUBMITTED"}
              </Pill>
              <h2 className="font-display text-2xl font-bold text-foreground">
                Ready to meet the right talent.
              </h2>
              <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                {submittedListing.status === "LIVE"
                  ? "Your campaign is live and matching talent are already discovering your brief."
                  : "Your campaign is in moderation review. Matching talent will start seeing it as soon as approved."}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-raised/50 p-4 text-left text-xs space-y-2">
              <p className="font-display text-sm font-semibold text-foreground">
                {submittedListing.title}
              </p>
              <p className="text-muted-foreground">
                {look.category(submittedListing.categoryCodes[0])} ·{" "}
                {submittedListing.isRemote
                  ? "Remote"
                  : submittedListing.cityIds.map(look.city).join(", ")}{" "}
                ·{" "}
                {formatRange(
                  submittedListing.compensation.budgetMinPaise,
                  submittedListing.compensation.budgetMaxPaise,
                )}
              </p>
              <p className="text-muted-foreground">
                Closes {formatDate(submittedListing.applyBy)}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                onClick={() => {
                  onCreated?.(submittedListing);
                  handleOpenChange(false);
                }}
              >
                View campaign
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" asChild>
                <Link
                  href="/company/listings"
                  onClick={() => handleOpenChange(false)}
                >
                  Go to campaigns
                </Link>
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 text-xs font-medium text-destructive">
            {error}
          </p>
        )}
      </RightDrawerContent>
    </RightDrawer>
  );
}
