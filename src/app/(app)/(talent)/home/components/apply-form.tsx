"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  castingAttachment,
  creatorAttachment,
} from "@/app/(app)/(talent)/home/utils/attachments";
import { Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api/errors";
import type { ListingDetail } from "@/lib/api/types";
import {
  formatDateRange,
  formatPaise,
  humanize,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useApply, useTalentMe } from "@/services/talent-me";

export function ApplyForm({
  listing,
  onSubmitted,
  onViewApplication,
}: {
  listing: ListingDetail;
  onSubmitted?: (applicationId: string) => void;
  onViewApplication?: (applicationId: string) => void;
}) {
  const router = useRouter();
  const id = useId();
  const me = useTalentMe();
  const apply = useApply();
  const casting = listing.type === "CASTING";
  const roles = listing.roles ?? [];

  const [roleId, setRoleId] = useState(
    roles.length === 1 ? (roles[0]?.id ?? "") : "",
  );
  const initialQuotePaise =
    roles.length === 1
      ? roles[0]?.payPaise
      : (listing.compensation.budgetMinPaise ?? me.data?.minRatePaise);
  const [quote, setQuote] = useState(() => paiseToRupees(initialQuotePaise));
  const [pitch, setPitch] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [availableTo, setAvailableTo] = useState("");
  const [negotiate, setNegotiate] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [audition, setAudition] = useState<string | null>(null);
  const [adOk, setAdOk] = useState(false);
  const [sceneOk, setSceneOk] = useState(false);
  const [guardianOk, setGuardianOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = roles.find((r) => r.id === roleId);
  const existing = listing.myApplication.find((a) =>
    casting && roleId ? a.roleId === roleId : !a.roleId || roles.length <= 1,
  );
  const needsAudition = Boolean(role?.auditionRequired);
  const needsAd = listing.disclosures.adDisclosureRequired;
  const needsScene = listing.disclosures.sceneCodes.length > 0;
  const needsGuardian = Boolean(
    me.data?.isMinor && (listing.hasChildRoles || role?.isChildRole),
  );

  const form = useFieldErrors(
    {
      roleId: {
        required: casting && roles.length > 0,
        label: "Role",
      },
      quote: {
        label: "Quote",
        rules: [
          (v: string) =>
            v && !/^\d+$/.test(v) ? "Enter a whole rupee amount" : undefined,
        ],
      },
      pitch: {
        label: "Pitch",
        rules: [
          (v: string) =>
            v.length > 2000 ? "Keep pitch under 2,000 characters" : undefined,
        ],
      },
      availableTo: {
        label: "Available until",
        rules: [
          (v: string) =>
            v && availableFrom && v < availableFrom
              ? "End date must be on or after start date"
              : undefined,
        ],
      },
      amount: {
        label: "Preferred amount",
        required: negotiate,
        rules: [
          (v: string) => {
            if (!negotiate) return undefined;
            const p = rupeesToPaise(v);
            return p && p > 0 ? undefined : "Enter a valid amount";
          },
        ],
      },
      reason: {
        label: "Reason",
        required: negotiate,
        rules: [
          (v: string) =>
            negotiate && v.trim().length < 5
              ? "Add a short reason (at least 5 characters)"
              : undefined,
        ],
      },
    },
    { roleId, quote, pitch, availableTo, amount, reason },
  );

  if (existing) {
    return (
      <Section title="Application sent">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              Current status
            </span>
            <StatusBadge status={existing.status} />
          </div>
          {onViewApplication ? (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => onViewApplication(existing.id)}
            >
              View application
            </Button>
          ) : (
            <Button variant="outline" className="w-full" asChild>
              <Link href={`/home/applications/${existing.id}`}>
                View application
              </Link>
            </Button>
          )}
        </div>
      </Section>
    );
  }

  async function submit() {
    setError(null);
    const ok = form.validate();
    if (!ok) return;
    if (needsAudition && !audition) {
      setError("Please upload your audition video for this role.");
      return;
    }
    if (needsAd && !adOk) {
      setError("Please acknowledge the #ad disclosure to apply.");
      return;
    }
    if (casting && needsScene && !sceneOk) {
      setError("Please confirm the scene and content disclosure.");
      return;
    }
    if (needsGuardian && !guardianOk) {
      setError("Guardian accompaniment confirmation is required.");
      return;
    }

    const quotePaise = rupeesToPaise(quote) ?? undefined;
    const negPaise = negotiate ? rupeesToPaise(amount) : null;

    try {
      const created = await apply.mutateAsync({
        listingId: listing.id,
        roleId: casting && roleId ? roleId : undefined,
        quotePaise,
        pitch: pitch.trim() || undefined,
        availableFrom: availableFrom || undefined,
        availableTo: availableTo || undefined,
        auditionMediaId: audition ?? undefined,
        negotiation:
          negotiate && negPaise
            ? { requestedPaise: negPaise, reason: reason.trim() || undefined }
            : undefined,
        disclosures: {
          ad: needsAd ? (listing.disclosureTexts.ad?.version ?? 1) : undefined,
          scene:
            casting && needsScene
              ? (listing.disclosureTexts.scene?.version ?? 1)
              : undefined,
          guardianNotice: needsGuardian ? true : undefined,
        },
      });
      if (onSubmitted) {
        onSubmitted(created.id);
      } else {
        router.push(`/home/applications/${created.id}`);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Section
      title="Review and apply"
      description="Your profile, stats, rates and reels are attached automatically."
    >
      <div className="space-y-4">
        {casting && roles.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-role`} required={form.required("roleId")}>
              Role
            </Label>
            <OptionSelect
              id={`${id}-role`}
              value={roleId}
              onValueChange={(value) => {
                setRoleId(value);
                form.touch("roleId");
                setQuote(
                  paiseToRupees(roles.find((r) => r.id === value)?.payPaise),
                );
              }}
              options={roles.map((r) => ({ value: r.id, label: r.title }))}
              placeholder="Choose a role"
            />
            {form.errors.roleId && (
              <p role="alert" className="text-[13px] text-destructive">
                {form.errors.roleId}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-quote`}>
            {role?.payUnit === "DAY" ? "My quote (₹ per day)" : "My quote (₹)"}
          </Label>
          <Input
            id={`${id}-quote`}
            inputMode="numeric"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            {...form.field("quote")}
          />
          {form.errors.quote && (
            <p role="alert" className="text-[13px] text-destructive">
              {form.errors.quote}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-avail-from`}>Available from</Label>
            <Input
              id={`${id}-avail-from`}
              type="date"
              value={availableFrom}
              onChange={(e) => setAvailableFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-avail-to`}>Available until</Label>
            <Input
              id={`${id}-avail-to`}
              type="date"
              min={availableFrom || undefined}
              value={availableTo}
              onChange={(e) => {
                setAvailableTo(e.target.value);
                form.touch("availableTo");
              }}
            />
            {form.errors.availableTo && (
              <p role="alert" className="text-[13px] text-destructive">
                {form.errors.availableTo}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-pitch`}>
            Why are you a great fit? (optional)
          </Label>
          <Textarea
            id={`${id}-pitch`}
            rows={3}
            maxLength={2000}
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            placeholder="Share relevant experience, audience fit, or turnaround..."
            {...form.field("pitch")}
          />
        </div>

        <div className="space-y-2 rounded-md border border-border p-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-neg`}
              checked={negotiate}
              onCheckedChange={(v) => setNegotiate(v === true)}
            />
            <Label htmlFor={`${id}-neg`} className="font-normal">
              Not happy with the budget? Request a different amount.
            </Label>
          </div>
          {negotiate && (
            <div className="space-y-2 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-amt`} required={form.required("amount")}>
                  Your preferred amount (₹)
                </Label>
                <Input
                  id={`${id}-amt`}
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  {...form.field("amount")}
                />
                {form.errors.amount && (
                  <p role="alert" className="text-[13px] text-destructive">
                    {form.errors.amount}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-why`} required={form.required("reason")}>
                  Why this amount?
                </Label>
                <Textarea
                  id={`${id}-why`}
                  rows={2}
                  value={reason}
                  placeholder="Explain extra deliverables, reach or production effort."
                  onChange={(e) => setReason(e.target.value)}
                  {...form.field("reason")}
                />
                {form.errors.reason && (
                  <p role="alert" className="text-[13px] text-destructive">
                    {form.errors.reason}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {needsAudition && (
          <div className="space-y-2 rounded-md border border-border p-3">
            <p className="text-sm font-medium">Self-tape audition required</p>
            {role?.auditionInstructions && (
              <p className="text-xs text-muted-foreground">
                {role.auditionInstructions}
              </p>
            )}
            {audition ? (
              <p className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
                <span>Audition uploaded</span>
                <button
                  type="button"
                  onClick={() => setAudition(null)}
                  className="inline-flex items-center font-medium underline max-sm:min-h-11"
                >
                  Replace
                </button>
              </p>
            ) : (
              <FileUpload
                kind="AUDITION"
                label="Upload your audition video"
                hint="MP4 or MOV"
                onUploaded={(m) => setAudition(m.id)}
              />
            )}
          </div>
        )}

        {needsAd && (
          <div className="flex items-start gap-2">
            <Checkbox
              id={`${id}-ad`}
              checked={adOk}
              onCheckedChange={(v) => setAdOk(v === true)}
            />
            <Label
              htmlFor={`${id}-ad`}
              className="font-normal leading-snug"
              required
            >
              {listing.disclosureTexts.ad?.text ??
                "I acknowledge the final amount, deliverables and ASCI #ad guidelines."}
            </Label>
          </div>
        )}

        {casting && needsScene && (
          <div className="flex items-start gap-2">
            <Checkbox
              id={`${id}-scene`}
              checked={sceneOk}
              onCheckedChange={(v) => setSceneOk(v === true)}
            />
            <Label
              htmlFor={`${id}-scene`}
              className="font-normal leading-snug"
              required
            >
              I have read the scene and content disclosure.
              {listing.disclosures.contentDisclosure && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  {listing.disclosures.contentDisclosure}
                </span>
              )}
            </Label>
          </div>
        )}

        {needsGuardian && (
          <div className="flex items-start gap-2">
            <Checkbox
              id={`${id}-guardian`}
              checked={guardianOk}
              onCheckedChange={(v) => setGuardianOk(v === true)}
            />
            <Label
              htmlFor={`${id}-guardian`}
              className="font-normal leading-snug"
              required
            >
              {listing.disclosureTexts.guardianNotice?.text ??
                "A parent or legal guardian must accompany the child on set at all times."}{" "}
              I will accompany the child on set.
            </Label>
          </div>
        )}

        <div className="rounded-md border border-border p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Final amount</p>
              <p className="text-lg font-semibold">
                {formatPaise(
                  (negotiate && rupeesToPaise(amount)) || rupeesToPaise(quote),
                )}
              </p>
            </div>
            <Pill tone="brand">
              {negotiate && rupeesToPaise(amount)
                ? "Negotiated quote"
                : "My quote"}
            </Pill>
          </div>
          <p className="mt-3 text-sm font-medium">Confirmed terms</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {[
              listing.deliverables
                .map((d) => `${d.count} × ${humanize(d.kind)}`)
                .join(", "),
              formatDateRange(listing.shoot.start, listing.shoot.end),
              me.data
                ? `${casting ? castingAttachment(me.data) : creatorAttachment(me.data)} attached`
                : "",
            ]
              .filter(Boolean)
              .map((term) => (
                <li key={term}>{term}</li>
              ))}
          </ul>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button className="w-full" loading={apply.isPending} onClick={submit}>
          Submit application
        </Button>
      </div>
    </Section>
  );
}
