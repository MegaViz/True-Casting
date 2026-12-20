"use client";

/**
 * Company sign-up steps 2 and 3 (Figma "Tell us about your company" and
 * "Verify your business"), shared by /auth/signup and /company/onboarding.
 * Same fields and rules as the mobile app: company type, name, city, website
 * (plus representative and work email, collected in step 1 on sign-up), then
 * one business-proof document and the authorisation checkbox. Accounts are
 * approved by an admin after the review, never automatically.
 */
import { useId, useMemo, useRef, useState } from "react";
import { HandleEditor } from "@/components/common/handle-editor";
import { Field } from "@/components/common/page-parts";
import { StateCityFields } from "@/components/common/state-city-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileUpload } from "@/components/ui/file-upload";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  ShieldAlert,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MediaPreview } from "@/components/ui/media-viewer";
import { FormSkeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { type RegisterDraftSave, useDraftSave } from "@/hooks/use-draft-save";
import { errorMessage } from "@/lib/api/errors";
import type { CompanyProfile, MediaView } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { cn, emailFieldError, isValidEmail } from "@/lib/utils";
import {
  GSTIN_MESSAGES,
  gstinProblem,
  normalizeGstin,
} from "@/lib/validation/identity";
import { normalizeWebsite, websiteProblem } from "@/lib/website";
import { useCatalog } from "@/services/catalog";
import {
  useCompanyVerification,
  useSubmitVerification,
  useUpdateCompany,
} from "@/services/company";

/** "studio.in", a full link, or an @handle (same as mobile). */
const normalizeLink = normalizeWebsite;

type Errors = Partial<
  Record<
    | "representativeName"
    | "workEmail"
    | "categoryCode"
    | "companyName"
    | "cityId"
    | "website",
    string
  >
>;

function detailsErrors(form: {
  name: string;
  email: string;
  categoryCode: string;
  companyName: string;
  cityId: string;
  link: string;
}): Errors {
  const errors: Errors = {};
  if (form.name.length < 2) errors.representativeName = "Enter your name";
  if (!isValidEmail(form.email)) errors.workEmail = "Enter a valid work email";
  if (!form.categoryCode) errors.categoryCode = "Choose what describes you";
  if (form.companyName.trim().length < 2)
    errors.companyName = "Enter the registered business name";
  if (!form.cityId) errors.cityId = "Choose a city";
  const siteProblem = websiteProblem(form.link);
  if (siteProblem) errors.website = siteProblem;
  return errors;
}

export function CompanyDetailsStep({
  company,
  initialDetails,
  onBack,
  onSaved,
  registerSaveDraft,
}: {
  company: CompanyProfile;
  /** Name and work email from sign-up step 1; asked here when absent. */
  initialDetails?: { representativeName: string; workEmail: string };
  onBack?: () => void;
  onSaved: () => void;
  registerSaveDraft?: RegisterDraftSave;
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const catalog = useCatalog();
  const update = useUpdateCompany();
  const [representativeName, setRepresentativeName] = useState(
    company.representativeName || initialDetails?.representativeName || "",
  );
  const [workEmail, setWorkEmail] = useState(
    company.workEmail || initialDetails?.workEmail || "",
  );
  const [categoryCode, setCategoryCode] = useState(company.categoryCode ?? "");
  const [companyName, setCompanyName] = useState(company.companyName ?? "");
  const [cityId, setCityId] = useState(
    company.cityId ? String(company.cityId) : "",
  );
  const [website, setWebsite] = useState(company.website ?? "");
  const [about, setAbout] = useState(company.about ?? "");
  const [logo, setLogo] = useState<MediaView | null>(company.logo ?? null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const liveWorkEmailError =
    errors.workEmail ??
    emailFieldError(workEmail, {
      required: Boolean(touched.workEmail),
      label: "work email",
    });
  const liveRepNameError =
    errors.representativeName ??
    ((touched.representativeName || representativeName.length > 0) &&
    representativeName.trim().length < 2
      ? "Enter your name (at least 2 characters)."
      : undefined);
  const liveCompanyNameError =
    errors.companyName ??
    ((touched.companyName || companyName.length > 0) &&
    companyName.trim().length < 2
      ? "Enter the registered business name."
      : undefined);
  const normalizedSite = normalizeLink(website);
  const liveWebsiteError =
    errors.website ?? websiteProblem(normalizedSite) ?? undefined;

  const categories = useMemo(
    () => (catalog.data?.categories ?? []).filter((c) => c.kind === "COMPANY"),
    [catalog.data],
  );

  const save = async () => {
    const name = representativeName.trim();
    const email = workEmail.trim().toLowerCase();
    const link = normalizeLink(website);
    const next = detailsErrors({
      name,
      email,
      categoryCode,
      companyName,
      cityId,
      link,
    });
    setErrors(next);
    setServerError(null);
    if (Object.keys(next).length > 0) {
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], [data-invalid="true"]',
        );
        (first ?? formRef.current)?.scrollIntoView({
          block: "center",
          behavior: "smooth",
        });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    const city = catalog.data?.cities.find((c) => c.id === Number(cityId));
    try {
      await update.mutateAsync({
        companyName: companyName.trim(),
        representativeName: name,
        designation: company.designation,
        workEmail: email,
        categoryCode,
        cityId: Number(cityId),
        website: link || null,
        logoMediaId: logo?.id ?? null,
        about: about.trim() || null,
        billingStateCode: company.billingStateCode ?? city?.stateCode ?? null,
        billingAddress: company.billingAddress,
      });
      onSaved();
    } catch (error) {
      setServerError(errorMessage(error));
    }
  };

  const saveDraft = async () => {
    const name = representativeName.trim();
    const email = workEmail.trim().toLowerCase();
    const link = normalizeLink(website);
    if (
      Object.keys(
        detailsErrors({
          name,
          email,
          categoryCode,
          companyName,
          cityId,
          link,
        }),
      ).length > 0
    )
      return;
    const city = catalog.data?.cities.find((c) => c.id === Number(cityId));
    await update
      .mutateAsync({
        companyName: companyName.trim(),
        representativeName: name,
        designation: company.designation,
        workEmail: email,
        categoryCode,
        cityId: Number(cityId),
        website: link || null,
        logoMediaId: logo?.id ?? null,
        about: about.trim() || null,
        billingStateCode: company.billingStateCode ?? city?.stateCode ?? null,
        billingAddress: company.billingAddress,
      })
      .catch(() => null);
  };

  useDraftSave(registerSaveDraft, saveDraft);

  if (catalog.isLoading) return <FormSkeleton rows={4} />;

  return (
    <form
      ref={formRef}
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          id={`${id}-rep`}
          label="Your name"
          error={liveRepNameError}
          required
        >
          <Input
            id={`${id}-rep`}
            autoComplete="name"
            placeholder="Enter your name"
            value={representativeName}
            onChange={(e) => {
              setRepresentativeName(e.target.value);
              setErrors((prev) => ({
                ...prev,
                representativeName: undefined,
              }));
            }}
            onBlur={() =>
              setTouched((prev) => ({ ...prev, representativeName: true }))
            }
          />
        </Field>
        <Field
          id={`${id}-email`}
          label="Official work email"
          error={liveWorkEmailError}
          required
        >
          <Input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={workEmail}
            onChange={(e) => {
              setWorkEmail(e.target.value);
              setErrors((prev) => ({ ...prev, workEmail: undefined }));
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, workEmail: true }))}
          />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="sr-only">What describes your company?</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {categories.map((c) => {
            const selected = categoryCode === c.code;
            return (
              <button
                key={c.code}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setCategoryCode(c.code)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-4 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand bg-brand/[0.06] ring-1 ring-brand/20"
                    : "border-border bg-card hover:border-border/80 hover:bg-hover",
                )}
              >
                <Building2
                  className={cn(
                    "h-4 w-4 shrink-0",
                    selected ? "text-brand" : "text-muted-foreground",
                  )}
                  aria-hidden
                />
                <span className="flex-1">{c.label}</span>
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded border",
                    selected
                      ? "border-brand bg-brand text-brand-foreground"
                      : "border-border",
                  )}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
        {errors.categoryCode && (
          <p className="text-sm text-destructive">{errors.categoryCode}</p>
        )}
      </fieldset>

      <div className="space-y-2">
        <p className="text-sm font-medium">Company logo</p>
        <div className="flex items-center gap-4">
          {logo?.url ? (
            <MediaPreview
              media={logo}
              variant="w320"
              className="h-16 w-16 rounded-2xl"
              alt="Company logo"
            />
          ) : (
            <span
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
              aria-hidden
            >
              <Building2 className="h-6 w-6" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <FileUpload
              kind="LOGO"
              label={logo ? "Replace logo" : "Upload company logo"}
              hint="Square PNG or JPG works best."
              onUploaded={setLogo}
            />
            {logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1"
                onClick={() => setLogo(null)}
              >
                Remove logo
              </Button>
            )}
          </div>
        </div>
      </div>

      <Field
        id={`${id}-name`}
        label="Company name"
        error={liveCompanyNameError}
        required
      >
        <Input
          id={`${id}-name`}
          autoComplete="organization"
          placeholder="Registered business name"
          maxLength={120}
          value={companyName}
          onChange={(e) => {
            setCompanyName(e.target.value);
            setErrors((prev) => ({ ...prev, companyName: undefined }));
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, companyName: true }))}
        />
      </Field>
      <HandleEditor
        kind="company"
        handle={company.handle}
        nextChangeAt={company.nextHandleChangeAt}
        suggestFrom={companyName}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StateCityFields
          id={id}
          cities={catalog.data?.cities ?? []}
          value={cityId}
          error={errors.cityId}
          onChange={(nextCity) => {
            setCityId(nextCity);
            setErrors((prev) => ({ ...prev, cityId: undefined }));
          }}
        />
        <Field
          id={`${id}-web`}
          label="Website or social handle"
          error={liveWebsiteError}
        >
          <Input
            id={`${id}-web`}
            inputMode="url"
            autoCapitalize="none"
            placeholder="website.com or @handle"
            maxLength={300}
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value);
              setErrors((prev) => ({ ...prev, website: undefined }));
            }}
          />
        </Field>
      </div>

      <Field id={`${id}-about`} label="About company">
        <Textarea
          id={`${id}-about`}
          rows={3}
          maxLength={2000}
          placeholder="What kind of creative work do you produce?"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
        />
      </Field>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}
      <div className="flex justify-end gap-3">
        {onBack && (
          <Button type="button" variant="outline" size="lg" onClick={onBack}>
            Back
          </Button>
        )}
        <Button type="submit" size="lg" loading={update.isPending}>
          Continue <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </form>
  );
}

export function BusinessProofStep({
  onBack,
  onDone,
  registerSaveDraft,
}: {
  onBack?: () => void;
  onDone: () => void;
  registerSaveDraft?: RegisterDraftSave;
}) {
  const id = useId();
  const state = useCompanyVerification();
  const submit = useSubmitVerification();
  const [doc, setDoc] = useState<MediaView | null>(null);
  // null until edited, so a GSTIN from an earlier submission prefills.
  const [gstinInput, setGstinInput] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const status = state.data?.status ?? "NOT_SUBMITTED";
  const latest = state.data?.latest;
  const gstin = normalizeGstin(gstinInput ?? latest?.gstin ?? "");
  const gstinError = gstin ? gstinProblem(gstin) : null;

  useDraftSave(registerSaveDraft, async () => {
    if (
      status === "VERIFIED" ||
      status === "UNDER_REVIEW" ||
      gstinError ||
      !doc ||
      !authorized
    )
      return;
    await submit
      .mutateAsync({
        documentMediaIds: [doc.id],
        ...(gstin ? { gstin } : {}),
      })
      .catch(() => null);
  });

  if (state.isLoading) return <FormSkeleton rows={3} showActions={false} />;

  if (status === "VERIFIED" || status === "UNDER_REVIEW") {
    const verified = status === "VERIFIED";
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-sm">
          {verified ? (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 text-emerald-600"
              aria-hidden
            />
          ) : (
            <Clock className="mt-0.5 h-5 w-5 text-amber-600" aria-hidden />
          )}
          <div className="space-y-1">
            <p className="font-medium">
              {verified ? "Your company is verified" : "Pending approval"}
            </p>
            <p className="text-muted-foreground">
              {verified
                ? `Verified on ${formatDateTime(state.data?.verifiedAt)}.`
                : `Submitted ${formatDateTime(latest?.submittedAt)}. Our team reviews documents within 24 hours. You can explore talent and draft listings meanwhile; publishing and chats unlock once you are approved.`}
            </p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={onDone}>
            Enter workspace <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
    );
  }

  const send = async () => {
    setError(null);
    if (gstinError) return setError(GSTIN_MESSAGES[gstinError]);
    if (!doc) return setError("Upload your business proof to continue.");
    if (!authorized)
      return setError(
        "Please confirm you are authorized to represent this company.",
      );
    try {
      await submit.mutateAsync({
        documentMediaIds: [doc.id],
        ...(gstin ? { gstin } : {}),
      });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      {status === "REJECTED" && latest?.status === "REJECTED" && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3.5 text-xs sm:p-4 sm:text-sm"
        >
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            aria-hidden
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-semibold text-foreground">
              Verification was not approved
            </p>
            <p className="break-words leading-relaxed text-muted-foreground">
              {latest?.reason ?? "Please upload a clearer document."}
            </p>
            <p className="text-muted-foreground">
              Your submission from {formatDateTime(latest?.submittedAt)} was
              reviewed {formatDateTime(latest?.reviewedAt)}. Upload a new
              document below to try again.
            </p>
          </div>
        </div>
      )}
      {!latest && (
        <p className="text-sm text-muted-foreground">
          Status:{" "}
          <span className="font-medium text-foreground">Not submitted</span>
        </p>
      )}

      <Field
        id={`${id}-gstin`}
        label="GSTIN number (optional)"
        error={
          gstinInput !== null && gstin.length >= 15 && gstinError
            ? GSTIN_MESSAGES[gstinError]
            : undefined
        }
      >
        <Input
          id={`${id}-gstin`}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={17}
          placeholder="36ABCDE1234F1Z5"
          value={gstin}
          onChange={(e) => setGstinInput(e.target.value)}
        />
      </Field>

      {doc ? (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm">
          <FileText className="h-5 w-5 text-muted-foreground" aria-hidden />
          <span className="flex-1 font-medium">Business proof uploaded</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Remove document"
            onClick={() => setDoc(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <FileUpload
          kind="VERIFICATION_DOC"
          label="Upload business proof"
          hint="GST, Udyam, incorporation, Film Chamber or production-house proof · PDF or image"
          onUploaded={setDoc}
        />
      )}

      <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
        <CheckCircle2
          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
          aria-hidden
        />
        <div>
          <p className="font-medium">Reviewed within 24 hours</p>
          <p className="text-muted-foreground">
            You can explore talent and draft your first listing while we verify.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2">
        <Checkbox
          id={`${id}-auth`}
          checked={authorized}
          onCheckedChange={(v) => setAuthorized(v === true)}
        />
        <Label htmlFor={`${id}-auth`} className="text-sm font-normal">
          I&apos;m authorized to represent this company.
        </Label>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        {onBack && (
          <Button type="button" variant="outline" size="lg" onClick={onBack}>
            Back
          </Button>
        )}
        <Button
          size="lg"
          loading={submit.isPending}
          onClick={() => void send()}
        >
          Enter workspace <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
