"use client";

import {
  date,
  length,
  number,
  personName,
  type Rule,
} from "@truecasting/validation";
/**
 * Talent profile setup steps (the mobile "Build your profile" flow): basic
 * details, roles, interests, creator details, casting details, rates and ID
 * verification. Used by the onboarding wizard and by the profile page.
 */
import {
  type MutableRefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { HandleEditor } from "@/components/common/handle-editor";
import { Field } from "@/components/common/page-parts";
import { LinksEditor } from "@/components/common/profile-links";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { StateCityFields } from "@/components/common/state-city-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import { OptionSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { type RegisterDraftSave, useDraftSave } from "@/hooks/use-draft-save";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type {
  Catalog,
  Gender,
  KycDocType,
  MediaView,
  OwnTalentProfile,
  SocialPlatform,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import {
  formatPaise,
  humanize,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/format";
import { resolveIndiaLanguages } from "@truecasting/shared/india-languages";
import { mergeRateCard, RATE_CARD_FORM, rateCardToForm } from "@/lib/rate-card";
import { isSocialPostUrl } from "@/lib/social-links";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { docLabel } from "@/lib/verification";
import {
  useAttachMedia,
  useConnectSocial,
  useDisconnectSocial,
  useGuardianConsent,
  useMyKyc,
  useRateSuggestions,
  useSaveBasic,
  useSaveCasting,
  useSaveCategories,
  useSaveCreator,
  useSaveInterests,
  useSaveRates,
  useSaveSocial,
  useSubmitKyc,
} from "@/services/talent-me";

const socialLink: Rule = (v: string) =>
  !v.trim() || isSocialPostUrl(v)
    ? undefined
    : "Use an Instagram, YouTube or Facebook link that starts with https.";

export const INFLUENCER = "INFLUENCER";
export const TRAVEL_SKILL = "Willing to travel";

export interface StepProps {
  profile: OwnTalentProfile;
  catalog: Catalog;
  /** Called after a successful save. */
  onDone: () => void;
  /** Optional cancel handler (shown on inline profile editing). */
  onCancel?: () => void;
  submitLabel?: string;
  registerSaveDraft?: RegisterDraftSave;
}

function StepFooter({
  busy,
  submitLabel,
  defaultLabel = "Continue",
  submitType = "button",
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  submitLabel?: string;
  defaultLabel?: string;
  submitType?: "button" | "submit";
  onSubmit?: () => void;
  onCancel?: () => void;
}) {
  if (!onCancel) {
    return (
      <div className="flex justify-end border-t border-border/60 pt-3">
        <Button
          type={submitType}
          loading={busy}
          onClick={submitType === "button" ? onSubmit : undefined}
        >
          {submitLabel ?? defaultLabel}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-3">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        type={submitType}
        loading={busy}
        onClick={submitType === "button" ? onSubmit : undefined}
      >
        {submitLabel ?? defaultLabel}
      </Button>
    </div>
  );
}

function ageOf(dob: string): number | null {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

function Errors({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

/** Scrolls smoothly to and focuses the first invalid control after form.validate() fails. */
function focusFirstError(container: HTMLElement | null) {
  requestAnimationFrame(() => {
    const target = container?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [role="alert"]',
    );
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLButtonElement
    ) {
      target.focus({ preventScroll: true });
    }
  });
}

/** Runs a save and calls onDone, collecting an error message. */
function useRunner(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (
    fn: () => Promise<unknown>,
    /** Puts API field errors inline; returns true when any matched. */
    onFieldErrors?: (errors: Record<string, string>) => boolean,
  ) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      onDone();
    } catch (e) {
      if (!(isApiError(e) && onFieldErrors?.(e.fieldErrors)))
        setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { error, setError, busy, run };
}

// ─── 1. Basic details ───────────────────────────────────────────────────────

export function BasicStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const id = useId();
  const containerRef = useRef<HTMLFormElement>(null);
  const save = useSaveBasic();
  const { error, setError, busy, run } = useRunner(onDone);
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState(
    () =>
      profile.displayName ||
      [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim(),
  );
  const [stageName, setStageName] = useState(profile.stageName ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [gender, setGender] = useState<string>(profile.gender ?? "");
  const [dob, setDob] = useState(profile.dob?.slice(0, 10) ?? "");
  const [cityId, setCityId] = useState(
    profile.cityId ? String(profile.cityId) : "",
  );
  const [languages, setLanguages] = useState<string[]>(
    profile.languageCodes ?? [],
  );
  const [photo, setPhoto] = useState<MediaView | null>(profile.profilePhoto);
  const [isMinorDeclared, setIsMinorDeclared] = useState(
    Boolean(profile.isMinor || profile.guardian),
  );
  const [guardianName, setGuardianName] = useState(
    profile.guardian?.name ?? "",
  );
  const [relationship, setRelationship] = useState<string>(
    profile.guardian?.relationship ?? "PARENT",
  );
  const age = dob ? ageOf(dob) : null;
  const minor = isMinorDeclared || (age !== null && age < 18);
  const form = useFieldErrors(
    {
      displayName: {
        label: "Full name",
        required: true,
        rules: [personName("Full name")],
      },
      stageName: {
        label: "Stage name",
        rules: [length("Stage name", { max: 80 })],
      },
      bio: {
        label: "Bio",
        rules: [length("Bio", { max: 1000 })],
      },
      gender: { label: "Gender", required: true },
      dob: {
        label: "Date of birth",
        required: true,
        rules: [date("Date of birth", { notFuture: true })],
      },
      cityId: { label: "City", required: true },
      languageCodes: { label: "Languages", required: true },
      guardianName: {
        label: "Parent or guardian's name",
        required: minor,
        rules: [personName("Parent or guardian's name")],
      },
    },
    {
      displayName,
      stageName,
      bio,
      gender,
      dob,
      cityId,
      languageCodes: languages,
      guardianName: minor ? guardianName : "",
    },
  );

  const basicPayload = () => ({
    displayName: displayName.trim(),
    stageName: stageName.trim() || null,
    bio: bio.trim() || null,
    gender: gender as Gender,
    dob,
    cityId: Number(cityId),
    languageCodes: languages,
    profilePhotoMediaId: photo?.id ?? null,
    ...(minor
      ? {
          guardian: {
            name: guardianName.trim(),
            relationship: relationship as "PARENT" | "LEGAL_GUARDIAN",
          },
        }
      : {}),
  });

  useDraftSave(registerSaveDraft, async () => {
    if (
      personName("Full name")(displayName) ||
      (stageName.trim() && length("Stage name", { max: 80 })(stageName)) ||
      (bio.trim() && length("Bio", { max: 1000 })(bio)) ||
      !gender ||
      !dob ||
      date("Date of birth", { notFuture: true })(dob) ||
      !cityId ||
      languages.length === 0 ||
      (minor && Boolean(personName("Parent or guardian's name")(guardianName)))
    )
      return;
    await save.mutateAsync(basicPayload()).catch(() => null);
  });

  return (
    <form
      ref={containerRef}
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.validate()) {
          setError("Please fix the highlighted fields above before saving.");
          focusFirstError(containerRef.current);
          return;
        }
        run(() => save.mutateAsync(basicPayload()), form.setServerErrors);
      }}
    >
      <div className="space-y-2">
        <p className="text-sm font-medium">Profile photo</p>
        {photo ? (
          <p className="text-sm text-muted-foreground">
            Photo added.{" "}
            <button
              type="button"
              className="inline-flex min-h-11 items-center underline sm:min-h-0"
              onClick={() => setPhoto(null)}
            >
              Change photo
            </button>
          </p>
        ) : (
          <FileUpload
            kind="PROFILE_PHOTO"
            label="Add profile photo"
            hint="JPG or PNG"
            onUploaded={setPhoto}
          />
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          id={`${id}-name`}
          label="Full name"
          required={form.required("displayName")}
          error={form.errors.displayName}
        >
          <Input
            id={`${id}-name`}
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            onBlur={() => form.touch("displayName")}
          />
        </Field>
        <Field
          id={`${id}-stage`}
          label="Display / stage name"
          error={form.errors.stageName}
        >
          <Input
            id={`${id}-stage`}
            value={stageName}
            onChange={(e) => setStageName(e.target.value)}
            onBlur={() => form.touch("stageName")}
          />
        </Field>
        <div className="min-w-0 sm:col-span-2">
          <HandleEditor
            kind="talent"
            handle={profile.handle}
            nextChangeAt={profile.nextHandleChangeAt}
            suggestFrom={stageName || displayName}
          />
        </div>
        <Field
          id={`${id}-gender`}
          label="Gender"
          required={form.required("gender")}
          error={form.errors.gender}
        >
          <OptionSelect
            id={`${id}-gender`}
            value={gender}
            invalid={Boolean(form.errors.gender)}
            onValueChange={(value) => {
              setGender(value);
              form.touch("gender");
            }}
            placeholder="Select"
            options={[
              { value: "FEMALE", label: "Female" },
              { value: "MALE", label: "Male" },
              { value: "OTHER", label: "Other" },
            ]}
          />
        </Field>
        <Field
          id={`${id}-dob`}
          label="Date of birth"
          required={form.required("dob")}
          error={form.errors.dob}
        >
          <DatePicker
            id={`${id}-dob`}
            value={dob}
            max={new Date().toISOString().slice(0, 10)}
            fromYear={1940}
            toYear={new Date().getFullYear()}
            placeholder="Select date of birth"
            onChange={(value) => {
              setDob(value);
              form.touch("dob");
            }}
          />
        </Field>
        <StateCityFields
          id={id}
          cities={catalog.cities}
          value={cityId}
          required={form.required("cityId")}
          error={form.errors.cityId}
          onChange={(value) => {
            setCityId(value);
            form.touch("cityId");
          }}
        />
      </div>
      <Field
        id={`${id}-lang`}
        label="Languages spoken"
        required={form.required("languageCodes")}
        error={form.errors.languageCodes}
      >
        <MultiSelect
          id={`${id}-lang`}
          options={resolveIndiaLanguages(catalog.languages).map((l) => ({
            value: l.code,
            label: l.label,
          }))}
          value={languages}
          onChange={(value) => {
            setLanguages(value);
            form.touch("languageCodes");
          }}
        />
      </Field>
      <Field
        id={`${id}-bio`}
        label="Bio"
        hint={`${bio.trim().length}/1000 characters`}
        error={form.errors.bio}
      >
        <Textarea
          id={`${id}-bio`}
          rows={3}
          maxLength={1000}
          placeholder="Tell brands and casting directors about your style, experience and notable work."
          value={bio}
          error={form.errors.bio}
          onChange={(e) => setBio(e.target.value)}
          onBlur={() => form.touch("bio")}
        />
      </Field>
      <div className="flex items-center gap-2 pt-1">
        <Checkbox
          id={`${id}-minor-toggle`}
          checked={minor}
          onCheckedChange={(checked) => setIsMinorDeclared(checked === true)}
        />
        <Label htmlFor={`${id}-minor-toggle`} className="font-normal">
          This profile is for a minor (under 18)
        </Label>
      </div>
      {minor && (
        <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3">
          <p className="text-sm">
            Under 18? A parent or guardian must create and manage this account.
            Your profile stays hidden until their ID and consent are approved.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              id={`${id}-guardian`}
              label="Parent or guardian"
              required={form.required("guardianName")}
              error={form.errors.guardianName}
            >
              <Input
                id={`${id}-guardian`}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                onBlur={() => form.touch("guardianName")}
              />
            </Field>
            <Field id={`${id}-rel`} label="Relationship">
              <OptionSelect
                id={`${id}-rel`}
                value={relationship}
                onValueChange={setRelationship}
                options={[
                  { value: "PARENT", label: "Parent" },
                  { value: "LEGAL_GUARDIAN", label: "Legal guardian" },
                ]}
              />
            </Field>
          </div>
        </div>
      )}
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        submitType="submit"
        onCancel={onCancel}
      />
    </form>
  );
}

// ─── 2. Roles ───────────────────────────────────────────────────────────────

export function RolesStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const save = useSaveCategories();
  const { error, setError, busy, run } = useRunner(onDone);
  const [influencer, setInfluencer] = useState(
    profile.categoryCodes.includes(INFLUENCER),
  );
  const [casting, setCasting] = useState(
    profile.categoryCodes.some((c) => c !== INFLUENCER),
  );
  const [roles, setRoles] = useState<string[]>(
    profile.categoryCodes.filter((c) => c !== INFLUENCER),
  );
  useDraftSave(registerSaveDraft, async () => {
    const codes = [
      ...(influencer ? [INFLUENCER] : []),
      ...(casting ? roles : []),
    ];
    if (codes.length === 0 || (casting && roles.length === 0)) return;
    await save.mutateAsync({ categoryCodes: codes }).catch(() => null);
  });
  const options = catalog.categories.filter(
    (c) =>
      c.kind === "TALENT" &&
      c.code !== INFLUENCER &&
      (c.track === "CASTING" || c.track === "BOTH"),
  );
  const card = (
    on: boolean,
    set: (v: boolean) => void,
    title: string,
    body: string,
  ) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => set(!on)}
      className={`w-full rounded-lg border p-4 text-left ${on ? "border-primary bg-primary/5" : "border-border"}`}
    >
      <span className="block font-display text-lg font-semibold">{title}</span>
      <span className="block text-sm text-muted-foreground">{body}</span>
    </button>
  );
  return (
    <div className="space-y-4">
      {card(
        influencer,
        setInfluencer,
        "Influencer",
        "Brand campaigns, social content and creator partnerships",
      )}
      {card(
        casting,
        setCasting,
        "Casting Talent",
        "Actors, models, performers and production crew",
      )}
      {casting && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            Select your casting roles ({roles.length} selected)
          </p>
          <MultiSelect
            options={options.map((o) => ({ value: o.code, label: o.label }))}
            value={roles}
            onChange={setRoles}
            max={5}
          />
        </div>
      )}
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onSubmit={() => {
          const codes = [
            ...(influencer ? [INFLUENCER] : []),
            ...(casting ? roles : []),
          ];
          if (codes.length === 0 || (casting && roles.length === 0))
            return setError("Choose at least one role.");
          run(() => save.mutateAsync({ categoryCodes: codes }));
        }}
      />
    </div>
  );
}

// ─── 3. Open to ─────────────────────────────────────────────────────────────

export function OpenToStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const save = useSaveInterests();
  const { error, setError, busy, run } = useRunner(onDone);
  const [selected, setSelected] = useState<string[]>(profile.interestCodes);
  useDraftSave(registerSaveDraft, async () => {
    if (selected.length === 0) return;
    await save.mutateAsync({ interestCodes: selected }).catch(() => null);
  });
  return (
    <div className="space-y-4">
      <MultiSelect
        options={catalog.interests.map((i) => ({
          value: i.code,
          label: i.label,
        }))}
        value={selected}
        onChange={setSelected}
        max={15}
      />
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onSubmit={() => {
          if (selected.length === 0)
            return setError("Pick at least one option to continue.");
          run(() => save.mutateAsync({ interestCodes: selected }));
        }}
      />
    </div>
  );
}

// ─── 4a. Creator details ────────────────────────────────────────────────────

const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "YOUTUBE", label: "YouTube" },
  { value: "FACEBOOK", label: "Facebook" },
];

type SocialRowFlush = (
  silentInvalid: boolean,
) => Promise<"saved" | "unchanged" | "invalid">;

function SocialRow({
  profile,
  platform,
  label,
  flushRef,
}: {
  profile: OwnTalentProfile;
  platform: SocialPlatform;
  label: string;
  flushRef?: MutableRefObject<Map<SocialPlatform, SocialRowFlush>>;
}) {
  const id = useId();
  const save = useSaveSocial();
  const current = profile.social.find((s) => s.platform === platform);
  const [handle, setHandle] = useState(current?.handle ?? "");
  const [followers, setFollowers] = useState(
    current ? String(current.followers) : "",
  );
  const [engagement, setEngagement] = useState(
    current?.engagementRate != null ? String(current.engagementRate) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const connect = useConnectSocial();
  const disconnect = useDisconnectSocial();
  const connected = current?.badge === "verified";
  const canConnect = profile.socialConnect.includes(platform);

  const flushImplRef = useRef<SocialRowFlush>(async () => "unchanged");
  flushImplRef.current = async (silentInvalid: boolean) => {
    if (connected) return "unchanged";
    const normalizedHandle = handle.trim().replace(/^@/, "");
    if (!normalizedHandle && !followers) return "unchanged";
    if (!normalizedHandle || !followers) {
      if (!silentInvalid) setError("Enter the handle and followers.");
      return "invalid";
    }
    const engagementRate = engagement.trim() ? Number(engagement.trim()) : null;
    if (
      engagementRate !== null &&
      !(engagementRate >= 0 && engagementRate <= 100)
    ) {
      if (!silentInvalid)
        setError("Engagement must be a number from 0 to 100.");
      return "invalid";
    }
    if (
      current &&
      current.handle === normalizedHandle &&
      current.followers === Number(followers) &&
      (current.engagementRate ?? null) === engagementRate
    ) {
      return "unchanged";
    }
    if (!silentInvalid) setError(null);
    try {
      await save.mutateAsync({
        platform,
        handle: normalizedHandle,
        followers: Number(followers),
        engagementRate,
      });
      return "saved";
    } catch (e) {
      if (!silentInvalid) setError(errorMessage(e));
      return "invalid";
    }
  };
  useEffect(() => {
    if (!flushRef) return;
    flushRef.current.set(platform, (silent) => flushImplRef.current(silent));
    return () => {
      flushRef.current.delete(platform);
    };
  }, [flushRef, platform]);
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SocialPlatformIcon platform={platform} />
          <p className="text-sm font-medium">{label}</p>
        </div>
        <div className="flex items-center gap-2">
          {current && (
            <Pill tone={connected ? "success" : "neutral"}>
              {connected ? "Verified stats" : "Self-reported"}
            </Pill>
          )}
          {connected ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              loading={disconnect.isPending}
              onClick={() => disconnect.mutate(platform)}
            >
              Disconnect
            </Button>
          ) : (
            canConnect && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={connect.isPending}
                onClick={async () => {
                  setError(null);
                  try {
                    await connect.mutateAsync(platform);
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              >
                Connect
              </Button>
            )
          )}
        </div>
      </div>
      {connected ? (
        <p className="text-xs text-muted-foreground">
          @{current?.handle} · {current?.followers.toLocaleString("en-IN")}{" "}
          followers
          {current?.engagementRate != null &&
            ` · ${current.engagementRate}% engagement`}
          . Stats refresh daily from {label}.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <Input
            aria-label={`${label} handle`}
            placeholder="@handle"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            id={`${id}-h`}
          />
          <Input
            aria-label={`${label} followers`}
            placeholder="Followers"
            inputMode="numeric"
            value={followers}
            onChange={(e) => setFollowers(e.target.value.replace(/\D/g, ""))}
          />
          <Input
            aria-label={`${label} engagement`}
            placeholder="Engagement %"
            inputMode="decimal"
            value={engagement}
            onChange={(e) => setEngagement(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            loading={save.isPending}
            onClick={async () => {
              setError(null);
              if (!handle.trim() || !followers)
                return setError("Enter the handle and followers.");
              const engagementRate = engagement ? Number(engagement) : null;
              if (
                engagementRate !== null &&
                !(engagementRate >= 0 && engagementRate <= 100)
              )
                return setError("Engagement must be a number from 0 to 100.");
              try {
                await save.mutateAsync({
                  platform,
                  handle: handle.trim().replace(/^@/, ""),
                  followers: Number(followers),
                  engagementRate,
                });
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          >
            Save
          </Button>
        </div>
      )}
      <Errors message={error} />
    </div>
  );
}

export function CreatorStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const id = useId();
  const creatorRef = useRef<HTMLDivElement>(null);
  const socialFlushRef = useRef(new Map<SocialPlatform, SocialRowFlush>());
  const save = useSaveCreator();
  const { error, setError, busy, run } = useRunner(onDone);
  const [niche, setNiche] = useState(profile.creator?.nicheCodes[0] ?? "");
  const [reel1, setReel1] = useState(profile.creator?.sampleReelUrls[0] ?? "");
  const [reel2, setReel2] = useState(profile.creator?.sampleReelUrls[1] ?? "");
  const [title1, setTitle1] = useState(
    profile.creator?.sampleReelTitles[0] ?? "",
  );
  const [title2, setTitle2] = useState(
    profile.creator?.sampleReelTitles[1] ?? "",
  );
  const [audience, setAudience] = useState(
    profile.creator?.audienceNotes ?? "",
  );
  const form = useFieldErrors(
    {
      niche: { label: "Primary niche", required: true },
      audience: {
        label: "Audience location",
        rules: [length("Audience location", { max: 500 })],
      },
      reel1: { label: "Sample reel 1", rules: [socialLink] },
      reel2: { label: "Sample reel 2", rules: [socialLink] },
      title1: { label: "Title", rules: [length("Title", { max: 40 })] },
      title2: { label: "Title", rules: [length("Title", { max: 40 })] },
    },
    { niche, audience, reel1, reel2, title1, title2 },
  );

  const flushSocials = async (silentInvalid: boolean) => {
    const savedPlatforms: SocialPlatform[] = [];
    let anyInvalid = false;
    for (const p of PLATFORMS) {
      const fn = socialFlushRef.current.get(p.value);
      if (!fn) continue;
      const res = await fn(silentInvalid);
      if (res === "saved") savedPlatforms.push(p.value);
      else if (res === "invalid") anyInvalid = true;
    }
    return { savedPlatforms, anyInvalid };
  };

  useDraftSave(registerSaveDraft, async () => {
    const { savedPlatforms } = await flushSocials(true);
    const rows = [
      { url: reel1.trim(), title: title1.trim() },
      { url: reel2.trim(), title: title2.trim() },
    ].filter((row) => row.url);
    const reels = rows.map((row) => row.url);
    const validReels =
      reels.every((u) => !socialLink(u)) &&
      reels.length + profile.media.sampleReels.filter((r) => r.media).length >=
        2;
    const hasSocial = profile.social.length > 0 || savedPlatforms.length > 0;
    if (
      !niche ||
      !hasSocial ||
      !validReels ||
      Boolean(length("Audience location", { max: 500 })(audience)) ||
      Boolean(length("Title", { max: 40 })(title1)) ||
      Boolean(length("Title", { max: 40 })(title2))
    )
      return;
    await save
      .mutateAsync({
        nicheCodes: [niche],
        rateCard: profile.creator?.rateCard ?? [],
        audienceNotes: audience.trim() || null,
        sampleReelUrls: reels,
        sampleReelTitles: rows.map((row) => row.title),
      })
      .catch(() => null);
  });

  return (
    <div ref={creatorRef} className="space-y-4">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          Enter a handle and follower count manually to save, or connect your
          account where supported for verified stats.
        </p>
        {PLATFORMS.map((p) => (
          <SocialRow
            key={p.value}
            profile={profile}
            platform={p.value}
            label={p.label}
            flushRef={socialFlushRef}
          />
        ))}
      </div>
      <Field
        id={`${id}-niche`}
        label="Primary niche"
        required={form.required("niche")}
        error={form.errors.niche}
      >
        <Combobox
          id={`${id}-niche`}
          value={niche}
          onValueChange={(value) => {
            setNiche(value);
            form.touch("niche");
          }}
          placeholder="Select your niche"
          searchPlaceholder="Search niche…"
          options={catalog.niches.map((n) => ({
            value: n.code,
            label: n.label,
          }))}
        />
      </Field>
      <Field
        id={`${id}-aud`}
        label="Audience location"
        error={form.errors.audience}
      >
        <Input
          id={`${id}-aud`}
          maxLength={500}
          placeholder="India · 82%"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          onBlur={() => form.touch("audience")}
        />
      </Field>
      <Field
        id={`${id}-r1`}
        label="Sample reel or video 1"
        error={form.errors.reel1}
      >
        <Input
          id={`${id}-r1`}
          type="url"
          placeholder="https://instagram.com/reel/…"
          value={reel1}
          onChange={(e) => setReel1(e.target.value)}
          onBlur={() => form.touch("reel1")}
        />
      </Field>
      <Field
        id={`${id}-t1`}
        label="Title for reel 1 (optional)"
        error={form.errors.title1}
      >
        <Input
          id={`${id}-t1`}
          maxLength={40}
          value={title1}
          onChange={(e) => setTitle1(e.target.value)}
          onBlur={() => form.touch("title1")}
        />
      </Field>
      <Field
        id={`${id}-r2`}
        label="Sample reel or video 2"
        error={form.errors.reel2}
      >
        <Input
          id={`${id}-r2`}
          type="url"
          placeholder="https://youtube.com/watch/…"
          value={reel2}
          onChange={(e) => setReel2(e.target.value)}
          onBlur={() => form.touch("reel2")}
        />
      </Field>
      <Field
        id={`${id}-t2`}
        label="Title for reel 2 (optional)"
        error={form.errors.title2}
      >
        <Input
          id={`${id}-t2`}
          maxLength={40}
          value={title2}
          onChange={(e) => setTitle2(e.target.value)}
          onBlur={() => form.touch("title2")}
        />
      </Field>
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onSubmit={async () => {
          setError(null);
          const { savedPlatforms, anyInvalid } = await flushSocials(false);
          if (anyInvalid) {
            setError("Please fix the social account fields highlighted above.");
            focusFirstError(creatorRef.current);
            return;
          }
          const rows = [
            { url: reel1.trim(), title: title1.trim() },
            { url: reel2.trim(), title: title2.trim() },
          ].filter((row) => row.url);
          const reels = rows.map((row) => row.url);
          if (!form.validate()) {
            setError("Please fix the highlighted fields above before saving.");
            focusFirstError(creatorRef.current);
            return;
          }
          const totalSocials = new Set([
            ...profile.social.map((s) => s.platform),
            ...savedPlatforms,
          ]);
          if (totalSocials.size === 0)
            return setError(
              "Add at least one social account above, then continue.",
            );
          if (
            reels.length +
              profile.media.sampleReels.filter((r) => r.media).length <
            2
          )
            return setError("Add links to two sample reels or videos.");
          run(
            () =>
              save.mutateAsync({
                nicheCodes: [niche],
                rateCard: profile.creator?.rateCard ?? [],
                audienceNotes: audience.trim() || null,
                sampleReelUrls: reels,
                sampleReelTitles: rows.map((row) => row.title),
              }),
            form.setServerErrors,
          );
        }}
      />
    </div>
  );
}

// ─── 4b. Casting details ────────────────────────────────────────────────────

const PHOTO_LABELS = ["Close-up", "Mid-shot", "Full-length"];

export function CastingStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const id = useId();
  const castingRef = useRef<HTMLDivElement>(null);
  const save = useSaveCasting();
  const attach = useAttachMedia();
  const { error, setError, busy, run } = useRunner(onDone);
  const c = profile.casting;
  const [height, setHeight] = useState(c?.heightCm ? String(c.heightCm) : "");
  const [bodyType, setBodyType] = useState(c?.bodyType ?? "");
  const [ageMin, setAgeMin] = useState(
    c?.screenAgeMin ? String(c.screenAgeMin) : "",
  );
  const [ageMax, setAgeMax] = useState(
    c?.screenAgeMax ? String(c.screenAgeMax) : "",
  );
  const [travel, setTravel] = useState(
    c?.skills.includes(TRAVEL_SKILL) ?? false,
  );
  const [scene, setScene] = useState<string[]>(c?.sceneComfortCodes ?? []);
  const [baseCityId, setBaseCityId] = useState(
    c?.baseCityId ? String(c.baseCityId) : "",
  );
  const photos = profile.media.castingPhotos;
  const showreel = profile.media.showreel.find((m) => m.media);
  const [showreelUrl, setShowreelUrl] = useState(c?.showreelUrl ?? "");
  const ageRule = number("Screen age", { min: 1, max: 100, integer: true });
  const form = useFieldErrors(
    {
      heightCm: {
        label: "Height",
        required: true,
        rules: [number("Height", { min: 50, max: 250, integer: true })],
      },
      bodyType: { label: "Body type", required: true },
      screenAgeMin: {
        label: "Screen age from",
        required: true,
        rules: [ageRule],
      },
      screenAgeMax: {
        label: "Screen age to",
        required: true,
        rules: [
          ageRule,
          (v) =>
            ageMin && Number(v) < Number(ageMin)
              ? "Must be the same as or higher than the starting age."
              : undefined,
        ],
      },
      showreelUrl: { label: "Showreel link", rules: [socialLink] },
    },
    {
      heightCm: height,
      bodyType,
      screenAgeMin: ageMin,
      screenAgeMax: ageMax,
      showreelUrl: showreel ? "" : showreelUrl,
    },
  );
  useDraftSave(registerSaveDraft, async () => {
    const h = Number(height);
    const a1 = Number(ageMin);
    const a2 = Number(ageMax);
    if (
      number("Height", { min: 50, max: 250, integer: true })(height) ||
      !bodyType ||
      ageRule(ageMin) ||
      ageRule(ageMax) ||
      a2 < a1 ||
      photos.filter((p) => p.media).length < 3 ||
      (!showreel && socialLink(showreelUrl))
    )
      return;
    const skills = (c?.skills ?? []).filter((s) => s !== TRAVEL_SKILL);
    await save
      .mutateAsync({
        heightCm: h,
        bodyType,
        screenAgeMin: a1,
        screenAgeMax: a2,
        sceneComfortCodes: scene,
        sceneComfortConfirmed: true,
        skills: travel ? [...skills, TRAVEL_SKILL] : skills,
        dayRatePaise: c?.dayRatePaise ?? null,
        baseCityId: baseCityId ? Number(baseCityId) : null,
        showreelUrl: showreelUrl.trim() || null,
      })
      .catch(() => null);
  });
  return (
    <div ref={castingRef} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          id={`${id}-h`}
          label="Height (cm)"
          required={form.required("heightCm")}
          error={form.errors.heightCm}
        >
          <Input
            id={`${id}-h`}
            inputMode="numeric"
            value={height}
            onChange={(e) => setHeight(e.target.value.replace(/\D/g, ""))}
            onBlur={() => form.touch("heightCm")}
          />
        </Field>
        <Field
          id={`${id}-b`}
          label="Body type"
          required={form.required("bodyType")}
          error={form.errors.bodyType}
        >
          <OptionSelect
            id={`${id}-b`}
            value={bodyType}
            onValueChange={(value) => {
              setBodyType(value);
              form.touch("bodyType");
            }}
            placeholder="Select"
            options={catalog.bodyTypes.map((b) => ({
              value: b.code,
              label: b.label,
            }))}
          />
        </Field>
        <Field id={`${id}-basecity`} label="Base city">
          <OptionSelect
            id={`${id}-basecity`}
            value={baseCityId}
            onValueChange={setBaseCityId}
            placeholder="Same as profile city"
            options={[
              { value: "", label: "Same as profile city" },
              ...catalog.cities.map((ct) => ({
                value: String(ct.id),
                label: ct.label,
              })),
            ]}
          />
        </Field>
        <Field
          id={`${id}-a1`}
          label="Screen age from"
          required={form.required("screenAgeMin")}
          error={form.errors.screenAgeMin}
        >
          <Input
            id={`${id}-a1`}
            inputMode="numeric"
            value={ageMin}
            onChange={(e) => setAgeMin(e.target.value.replace(/\D/g, ""))}
            onBlur={() => form.touch("screenAgeMin")}
          />
        </Field>
        <Field
          id={`${id}-a2`}
          label="Screen age to"
          required={form.required("screenAgeMax")}
          error={form.errors.screenAgeMax}
        >
          <Input
            id={`${id}-a2`}
            inputMode="numeric"
            value={ageMax}
            onChange={(e) => setAgeMax(e.target.value.replace(/\D/g, ""))}
            onBlur={() => form.touch("screenAgeMax")}
          />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-travel`}
          checked={travel}
          onCheckedChange={(v) => setTravel(v === true)}
        />
        <label htmlFor={`${id}-travel`} className="text-sm">
          Willing to travel for shoots outside your city
        </label>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Photos without heavy filters</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PHOTO_LABELS.map((label, index) => {
            const item = photos.find(
              (p) => p.position === index + 1 || p.position === index,
            );
            return (
              <div key={label} className="space-y-1">
                <p className="text-xs text-muted-foreground">{label}</p>
                {item?.media ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                    <span>Added</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      loading={attach.isPending}
                      onClick={() =>
                        attach
                          .mutateAsync({
                            slot: "CASTING_PHOTO",
                            position: item.position,
                            mediaId: null,
                          })
                          .catch((e) => setError(errorMessage(e)))
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <FileUpload
                    kind="CASTING_PHOTO"
                    label={label}
                    onUploaded={async (media) => {
                      try {
                        await attach.mutateAsync({
                          slot: "CASTING_PHOTO",
                          position: index,
                          mediaId: media.id,
                        });
                      } catch (e) {
                        setError(errorMessage(e));
                      }
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">
          Showreel or intro video (optional)
        </p>
        {showreel ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
            <span className="text-muted-foreground">Showreel added.</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={attach.isPending}
              onClick={() =>
                attach
                  .mutateAsync({
                    slot: "SHOWREEL",
                    position: showreel.position,
                    mediaId: null,
                  })
                  .catch((e) => setError(errorMessage(e)))
              }
            >
              Remove
            </Button>
          </div>
        ) : (
          <FileUpload
            kind="SHOWREEL"
            label="Upload an MP4"
            onUploaded={async (media) => {
              try {
                await attach.mutateAsync({
                  slot: "SHOWREEL",
                  position: 0,
                  mediaId: media.id,
                });
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          />
        )}
        {!showreel && (
          <Field
            id={`${id}-reel`}
            label="Or paste a link"
            error={form.errors.showreelUrl}
          >
            <Input
              id={`${id}-reel`}
              type="url"
              placeholder="https://youtube.com/watch?v=…"
              value={showreelUrl}
              onChange={(e) => setShowreelUrl(e.target.value)}
              onBlur={() => form.touch("showreelUrl")}
            />
          </Field>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Scene comfort preferences</p>
        <p className="text-xs text-muted-foreground">
          Pick the scenes you are comfortable with. Leave all unselected if none
          apply.
        </p>
        <MultiSelect
          options={catalog.sceneComfortOptions.map((s) => ({
            value: s.code,
            label: s.label,
          }))}
          value={scene}
          onChange={setScene}
        />
      </div>
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onSubmit={() => {
          const h = Number(height);
          const a1 = Number(ageMin);
          const a2 = Number(ageMax);
          if (!form.validate()) {
            setError("Please fix the highlighted fields above before saving.");
            focusFirstError(castingRef.current);
            return;
          }
          if (photos.filter((p) => p.media).length < 3)
            return setError(
              "Add all three photos (close-up, mid-shot and full-length).",
            );
          const reelLink = showreelUrl.trim();
          const skills = (c?.skills ?? []).filter((s) => s !== TRAVEL_SKILL);
          run(
            () =>
              save.mutateAsync({
                heightCm: h,
                bodyType,
                screenAgeMin: a1,
                screenAgeMax: a2,
                sceneComfortCodes: scene,
                sceneComfortConfirmed: true,
                skills: travel ? [...skills, TRAVEL_SKILL] : skills,
                dayRatePaise: c?.dayRatePaise ?? null,
                baseCityId: baseCityId ? Number(baseCityId) : null,
                showreelUrl: reelLink || null,
              }),
            form.setServerErrors,
          );
        }}
      />
    </div>
  );
}

// ─── 5. Rates ───────────────────────────────────────────────────────────────

export function RatesStep({
  profile,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const id = useId();
  const ratesRef = useRef<HTMLDivElement>(null);
  const suggestions = useRateSuggestions();
  const saveCreator = useSaveCreator({ silent: true });
  const saveRates = useSaveRates();
  const { error, setError, busy, run } = useRunner(onDone);
  const creator = profile.categoryCodes.includes(INFLUENCER);
  const casting = profile.categoryCodes.some((c) => c !== INFLUENCER);
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(rateCardToForm(profile.creator?.rateCard ?? [])).map(
        ([kind, paise]) => [kind, paiseToRupees(paise)],
      ),
    ),
  );
  const [day, setDay] = useState(paiseToRupees(profile.dayRatePaise));
  const form = useFieldErrors(
    {
      day: {
        label: "Day rate",
        required: casting,
        rules: [number("Day rate", { min: 1, integer: true })],
      },
    },
    { day },
  );
  useDraftSave(registerSaveDraft, async () => {
    const rateCard = mergeRateCard(
      profile.creator?.rateCard ?? [],
      Object.fromEntries(
        RATE_CARD_FORM.map(({ kind }) => [
          kind,
          rupeesToPaise(values[kind] ?? ""),
        ]),
      ),
    );
    const dayInvalid =
      (casting && !day.trim()) ||
      Boolean(number("Day rate", { min: 1, integer: true })(day));
    if (dayInvalid || (creator && rateCard.length === 0)) return;
    try {
      if (creator)
        await saveCreator.mutateAsync({
          nicheCodes: profile.creator?.nicheCodes ?? [],
          rateCard,
          audienceNotes: profile.creator?.audienceNotes ?? null,
          sampleReelUrls: profile.creator?.sampleReelUrls ?? [],
          sampleReelTitles: profile.creator?.sampleReelTitles ?? [],
        });
      await saveRates.mutateAsync({
        minRatePaise: rateCard.length
          ? Math.min(...rateCard.map((r) => r.pricePaise))
          : null,
        dayRatePaise: rupeesToPaise(day),
      });
    } catch {
      // Allow exiting even if server rejects partial data.
    }
  });
  return (
    <div ref={ratesRef} className="space-y-4">
      {suggestions.data && suggestions.data.suggestions.length > 0 && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          Suggested rates: based on your followers and engagement, similar
          profiles charge{" "}
          {formatPaise(
            Math.min(...suggestions.data.suggestions.map((s) => s.minPaise)),
          )}
          –
          {formatPaise(
            Math.max(...suggestions.data.suggestions.map((s) => s.maxPaise)),
          )}
          . You set the final rate.
        </p>
      )}
      {creator && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Creator rate card</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {RATE_CARD_FORM.map(({ kind, label, unitHint }) => (
              <Field
                key={kind}
                id={`${id}-${kind}`}
                label={unitHint ? `${label} (${unitHint})` : label}
              >
                <Input
                  id={`${id}-${kind}`}
                  inputMode="numeric"
                  placeholder="₹"
                  value={values[kind] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [kind]: e.target.value.replace(/\D/g, ""),
                    }))
                  }
                />
              </Field>
            ))}
          </div>
        </div>
      )}
      {(casting || creator) && (
        <Field
          id={`${id}-day`}
          label={
            casting
              ? "Day rate / project expectation (₹ per day)"
              : "Shoot day (₹ per day)"
          }
          required={form.required("day")}
          error={form.errors.day}
        >
          <Input
            id={`${id}-day`}
            inputMode="numeric"
            value={day}
            onChange={(e) => setDay(e.target.value.replace(/\D/g, ""))}
            onBlur={() => form.touch("day")}
          />
        </Field>
      )}
      {/* Settings shows its own links editor; inline editing passes onCancel. */}
      {creator && !onCancel && (
        <LinksEditor kind="PORTFOLIO" links={profile.links} />
      )}
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onSubmit={() => {
          const rateCard = mergeRateCard(
            profile.creator?.rateCard ?? [],
            Object.fromEntries(
              RATE_CARD_FORM.map(({ kind }) => [
                kind,
                rupeesToPaise(values[kind] ?? ""),
              ]),
            ),
          );
          if (!form.validate()) {
            setError("Please fix the highlighted fields above before saving.");
            focusFirstError(ratesRef.current);
            return;
          }
          if (creator && rateCard.length === 0)
            return setError("Add a price for at least one type of content.");
          const dayPaise = rupeesToPaise(day);
          run(async () => {
            if (creator)
              await saveCreator.mutateAsync({
                nicheCodes: profile.creator?.nicheCodes ?? [],
                rateCard,
                audienceNotes: profile.creator?.audienceNotes ?? null,
                sampleReelUrls: profile.creator?.sampleReelUrls ?? [],
                sampleReelTitles: profile.creator?.sampleReelTitles ?? [],
              });
            await saveRates.mutateAsync({
              minRatePaise: rateCard.length
                ? Math.min(...rateCard.map((r) => r.pricePaise))
                : null,
              dayRatePaise: dayPaise,
            });
          });
        }}
      />
    </div>
  );
}

// ─── 6. ID verification ─────────────────────────────────────────────────────

type Subject = "SELF" | "GUARDIAN" | "CHILD";

function IdBlock({
  title,
  subject,
  onSubmitted,
}: {
  title: string;
  subject: Subject;
  onSubmitted?: () => void;
}) {
  const id = useId();
  const kyc = useMyKyc();
  const submit = useSubmitKyc();
  const existing = kyc.data?.items.find(
    (k) => k.subject === subject && k.status !== "REJECTED",
  );
  const childDocs = subject === "CHILD";
  const [docType, setDocType] = useState<KycDocType>(
    childDocs ? "BIRTH_CERTIFICATE" : "AADHAAR",
  );
  // A birth certificate or school ID has no number to enter (MI-14).
  const numbered =
    docType === "AADHAAR" || docType === "PAN" || docType === "PASSPORT";
  const [last4, setLast4] = useState("");
  const [doc, setDoc] = useState<MediaView | null>(null);
  const [selfie, setSelfie] = useState<MediaView | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last4Label =
    docType === "AADHAAR" ? "Last 4 digits" : "Last 4 characters";
  const form = useFieldErrors(
    {
      last4: {
        label: last4Label,
        required: numbered,
        rules: [
          (v: string) =>
            (docType === "AADHAAR" ? /^\d{4}$/ : /^[A-Z0-9]{4}$/).test(v)
              ? undefined
              : docType === "AADHAAR"
                ? "Enter the last 4 digits of your Aadhaar."
                : docType === "PASSPORT"
                  ? "Enter the last 4 characters of your Passport."
                  : "Enter the last 4 characters of your PAN.",
        ],
      },
    },
    { last4: numbered ? last4 : "" },
  );
  if (kyc.isLoading) return <Skeleton className="h-24 w-full rounded-md" />;
  if (existing)
    return (
      <div className="flex items-center justify-between rounded-md border border-border p-3 text-sm">
        <span>
          {title}: {docLabel(existing.docType, existing.idLast4)}
        </span>
        <Pill tone={existing.status === "APPROVED" ? "success" : "warning"}>
          {humanize(existing.status)}
        </Pill>
      </div>
    );
  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <p className="text-sm font-medium">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id={`${id}-t`} label="Document" required>
          <OptionSelect
            id={`${id}-t`}
            value={docType}
            onValueChange={(v) => setDocType(v as KycDocType)}
            options={[
              ...(childDocs
                ? [
                    { value: "BIRTH_CERTIFICATE", label: "Birth certificate" },
                    { value: "SCHOOL_ID", label: "School ID" },
                  ]
                : []),
              { value: "AADHAAR", label: "Aadhaar" },
              { value: "PAN", label: "PAN" },
              { value: "PASSPORT", label: "Passport" },
            ]}
          />
        </Field>
        {numbered && (
          <Field
            id={`${id}-l`}
            label={last4Label}
            required={form.required("last4")}
            error={form.errors.last4}
          >
            <Input
              id={`${id}-l`}
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.toUpperCase())}
              onBlur={() => form.touch("last4")}
            />
          </Field>
        )}
      </div>
      {doc ? (
        <p className="text-sm text-muted-foreground">
          Document uploaded.{" "}
          <button
            type="button"
            className="inline-flex min-h-11 items-center underline sm:min-h-0"
            onClick={() => setDoc(null)}
          >
            Change
          </button>
        </p>
      ) : (
        <FileUpload
          kind="KYC_DOC"
          label="Upload a clear photo of the document"
          onUploaded={setDoc}
        />
      )}
      {subject === "SELF" &&
        (selfie ? (
          <p className="text-sm text-muted-foreground">
            Selfie uploaded.{" "}
            <button
              type="button"
              className="inline-flex min-h-11 items-center underline sm:min-h-0"
              onClick={() => setSelfie(null)}
            >
              Change
            </button>
          </p>
        ) : (
          <FileUpload
            kind="SELFIE"
            label="Take or upload a live selfie"
            onUploaded={setSelfie}
          />
        ))}
      {subject === "SELF" && (
        <div className="flex items-start gap-2">
          <Checkbox
            id={`${id}-consent`}
            checked={consent}
            onCheckedChange={(v) => setConsent(v === true)}
          />
          <label htmlFor={`${id}-consent`} className="text-sm">
            I consent to identity verification for this account.
          </label>
        </div>
      )}
      <Errors message={error} />
      <div className="flex justify-end">
        <Button
          variant="outline"
          loading={submit.isPending}
          onClick={async () => {
            setError(null);
            if (!form.validate()) return;
            if (!doc) return setError("Upload a clear photo of the document.");
            if (subject === "SELF" && !selfie)
              return setError("Take or upload a live selfie to continue.");
            if (subject === "SELF" && !consent)
              return setError("Consent to identity verification to continue.");
            try {
              await submit.mutateAsync({
                subject,
                docType,
                ...(numbered ? { idLast4: last4 } : {}),
                docMediaIds: [doc.id],
                selfieMediaId: selfie?.id,
              });
              onSubmitted?.();
            } catch (e) {
              setError(errorMessage(e));
            }
          }}
        >
          Submit {title.toLowerCase()}
        </Button>
      </div>
    </div>
  );
}

export function KycStep({
  profile,
  catalog,
  onDone,
  onCancel,
  submitLabel,
  registerSaveDraft,
}: StepProps) {
  const consent = useGuardianConsent();
  const { error, setError, busy, run } = useRunner(onDone);
  const [proof, setProof] = useState<MediaView | null>(null);
  const [agree, setAgree] = useState(false);
  const kyc = useMyKyc();
  const needsConsent = profile.isMinor && !profile.guardianConsent;
  const version =
    catalog.disclosures.find((d) => d.code === "GUARDIAN_CONSENT")?.version ??
    1;
  useDraftSave(registerSaveDraft, async () => {
    if (!(profile.isMinor && needsConsent && proof && agree)) return;
    await consent
      .mutateAsync({
        guardianName: profile.guardian?.name ?? "",
        relationship: profile.guardian?.relationship ?? "PARENT",
        relationshipProofMediaId: proof.id,
        consentTextVersion: version,
      })
      .catch(() => null);
  });
  return (
    <div className="space-y-4">
      {profile.isMinor ? (
        <>
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            The profile stays hidden until consent is accepted. All chats go to
            the guardian.
          </p>
          <IdBlock title="Guardian ID" subject="GUARDIAN" />
          <IdBlock
            title="Child's birth certificate or school ID"
            subject="CHILD"
          />
          {needsConsent && (
            <div className="space-y-3 rounded-md border border-border p-3">
              <p className="text-sm font-medium">Proof of relationship</p>
              {proof ? (
                <p className="text-sm text-muted-foreground">
                  Proof uploaded.{" "}
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center underline sm:min-h-0"
                    onClick={() => setProof(null)}
                  >
                    Change
                  </button>
                </p>
              ) : (
                <FileUpload
                  kind="KYC_DOC"
                  label="Upload proof of relationship"
                  onUploaded={setProof}
                />
              )}
              <div className="flex items-start gap-2">
                <Checkbox
                  id="guardian-agree"
                  checked={agree}
                  onCheckedChange={(v) => setAgree(v === true)}
                />
                <label htmlFor="guardian-agree" className="text-sm">
                  I consent to create and manage this profile as the parent or
                  legal guardian.
                </label>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <IdBlock title="Aadhaar or PAN" subject="SELF" />
          <p className="text-xs text-muted-foreground">
            Our team reviews your ID within 24 hours. You can browse
            opportunities meanwhile and apply once you are approved.
          </p>
        </>
      )}
      <Errors message={error} />
      <StepFooter
        busy={busy}
        submitLabel={submitLabel}
        defaultLabel="Finish profile"
        onCancel={onCancel}
        onSubmit={() => {
          if (profile.isMinor && needsConsent) {
            if (!proof || !agree)
              return setError(
                "Upload proof of relationship and accept the consent.",
              );
            return run(() =>
              consent.mutateAsync({
                guardianName: profile.guardian?.name ?? "",
                relationship: profile.guardian?.relationship ?? "PARENT",
                relationshipProofMediaId: proof.id,
                consentTextVersion: version,
              }),
            );
          }
          // Accounts are approved by hand after the ID review: no skipping.
          const submitted = kyc.data?.items.some(
            (k) => k.subject === "SELF" && k.status !== "REJECTED",
          );
          if (!profile.isMinor && !submitted)
            return setError(
              "Upload your Aadhaar or PAN and a live selfie, then submit them.",
            );
          onDone();
        }}
      />
    </div>
  );
}
