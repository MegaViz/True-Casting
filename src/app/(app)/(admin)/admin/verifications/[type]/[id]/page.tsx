"use client";

/**
 * Verification review: submitted facts, private documents (60-second links,
 * re-signed on demand; every view is audited), format hints, then approve or
 * reject with a reason shown to the member.
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { ReviewBanner } from "@/app/(app)/(admin)/admin/verifications/components/review-timer";
import {
  DefinitionList,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { VerificationDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ArrowLeft, Check, Download, X } from "@/components/ui/icons";
import { MediaGallery } from "@/components/ui/media-viewer";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import type {
  CompanyProfile,
  VerificationDetail,
  VerificationDocument,
  VerificationType,
} from "@/lib/api/types";
import {
  formatBytes,
  formatDate,
  formatDateTime,
  humanize,
} from "@/lib/format";
import { GSTIN_MESSAGES, gstinProblem } from "@/lib/validation/identity";
import { docLabel } from "@/lib/verification";
import {
  consentPdf,
  useVerificationDecision,
  useVerificationDetail,
  viewDocument,
} from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";

const str = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "—";

type Lookups = ReturnType<typeof catalogLookups>;

interface TalentRecord {
  fullName?: string;
  displayName?: string;
  dob?: string | null;
  isMinor?: boolean;
  cityId?: number | null;
  categoryCodes?: string[];
}

function TalentFacts({
  talent,
  lookups,
}: {
  talent: TalentRecord | null | undefined;
  lookups: Lookups;
}) {
  if (!talent) return null;
  return (
    <DefinitionList
      items={[
        { label: "Full name", value: talent.fullName || "—" },
        { label: "Display name", value: talent.displayName || "—" },
        {
          label: "Birth date",
          value: talent.dob ? formatDate(talent.dob) : "—",
        },
        { label: "Minor", value: talent.isMinor ? "Yes" : "No" },
        { label: "City", value: lookups.city(talent.cityId) },
        {
          label: "Profile type",
          value:
            (talent.categoryCodes ?? []).map(lookups.category).join(", ") ||
            "—",
        },
      ]}
    />
  );
}

function Facts({
  type,
  detail,
  lookups,
}: {
  type: VerificationType;
  detail: VerificationDetail;
  lookups: Lookups;
}) {
  const record = detail.record;
  if (type === "companies" || type === "representatives") {
    const company = record.company as CompanyProfile | undefined;
    const companyFacts = [
      { label: "Company", value: company?.companyName },
      {
        label: "Category",
        value: company?.categoryCode
          ? lookups.category(company.categoryCode)
          : "—",
      },
      { label: "City", value: lookups.city(company?.cityId) },
    ];
    if (type === "representatives")
      return (
        <DefinitionList
          items={[
            ...companyFacts,
            {
              label: "Representative",
              value: company?.representativeName ?? "—",
            },
            {
              label: "Document",
              value: docLabel(str(record.docType), record.idLast4 as string),
            },
            {
              label: "Submitted",
              value: formatDateTime(str(record.submittedAt)),
            },
            { label: "Previous reason", value: str(record.reason) },
          ]}
        />
      );
    const gstin = str(record.gstin);
    const problem = gstin !== "—" ? gstinProblem(gstin) : null;
    return (
      <DefinitionList
        items={[
          ...companyFacts,
          {
            label: "Representative",
            value: `${company?.representativeName ?? "—"} (${company?.designation ?? "—"})`,
          },
          {
            label: "Work email",
            value: (
              <>
                {company?.workEmail ?? "—"}{" "}
                {company?.workEmailVerified ? (
                  <Pill tone="success">verified</Pill>
                ) : (
                  <Pill tone="warning">unverified</Pill>
                )}
                {company?.workEmailIsFreemail && (
                  <Pill tone="warning">free mail</Pill>
                )}
              </>
            ),
          },
          { label: "Website", value: company?.website ?? "—" },
          {
            label: "GSTIN",
            value: (
              <span>
                <span className="font-mono">{gstin}</span>
                {problem && (
                  <span className="ml-2 text-xs text-amber-700 dark:text-amber-300">
                    {GSTIN_MESSAGES[problem]}
                  </span>
                )}
              </span>
            ),
          },
          {
            label: "Billing state code",
            value: company?.billingStateCode ?? "—",
          },
          {
            label: "Submitted",
            value: formatDateTime(str(record.submittedAt)),
          },
          { label: "Previous reason", value: str(record.reason) },
        ]}
      />
    );
  }
  if (type === "kyc") {
    return (
      <div className="space-y-4">
        <DefinitionList
          items={[
            { label: "Subject", value: humanize(str(record.subject)) },
            {
              label: "Document",
              value: docLabel(str(record.docType), record.idLast4 as string),
            },
            {
              label: "Member",
              value: (
                <Link
                  className="underline"
                  href={`/admin/users/${str(record.memberId)}` as Route}
                >
                  Open member
                </Link>
              ),
            },
            { label: "Provider", value: str(record.provider) },
            {
              label: "Same ID on other accounts",
              value:
                typeof record.duplicateAccounts === "number" ? (
                  record.duplicateAccounts > 0 ? (
                    <Pill tone="danger">
                      {record.duplicateAccounts} other account(s)
                    </Pill>
                  ) : (
                    "None"
                  )
                ) : record.idHashPresent ? (
                  "—"
                ) : (
                  "Full number not provided"
                ),
            },
            {
              label: "Submitted",
              value: formatDateTime(str(record.submittedAt)),
            },
          ]}
        />
        {Boolean(record.talent) && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Talent profile
            </p>
            <TalentFacts
              talent={record.talent as TalentRecord}
              lookups={lookups}
            />
          </div>
        )}
      </div>
    );
  }
  const talent = record.talent as TalentRecord | undefined;
  const guardian = record.guardian as
    | {
        name: string;
        relationship: string;
        phone: string | null;
        email: string | null;
      }
    | undefined;
  const kyc =
    (record.kyc as
      | {
          id: string;
          subject: string;
          docType: string;
          idLast4: string | null;
          status: string;
        }[]
      | undefined) ?? [];
  return (
    <div className="space-y-4">
      <DefinitionList
        items={[
          {
            label: "Child",
            value: `${talent?.displayName ?? "—"}${talent?.dob ? ` (born ${formatDate(talent.dob)})` : ""}`,
          },
          { label: "City", value: lookups.city(talent?.cityId) },
          {
            label: "Guardian",
            value: guardian?.name ?? str(record.guardianName),
          },
          {
            label: "Relationship",
            value: humanize(guardian?.relationship ?? str(record.relationship)),
          },
          { label: "Guardian phone", value: guardian?.phone ?? "—" },
          { label: "Guardian email", value: guardian?.email ?? "—" },
          {
            label: "Consent text version",
            value: str(record.consentTextVersion),
          },
          {
            label: "Consented",
            value: formatDateTime(str(record.consentedAt)),
          },
        ]}
      />
      <div>
        <p className="text-xs text-muted-foreground">Linked KYC</p>
        <ul className="mt-1 space-y-1 text-sm">
          {kyc.map((k) => (
            <li key={k.id} className="flex items-center gap-2">
              {humanize(k.subject)}: {docLabel(k.docType, k.idLast4)}{" "}
              <StatusBadge status={k.status} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Guardian and child KYC must be approved before consent.
        </p>
      </div>
    </div>
  );
}

function DocumentFiles({
  documents,
  consentFor,
}: {
  documents: VerificationDocument[];
  /** Talent id of a minor: adds the signed consent as the last document. */
  consentFor?: string;
}) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);
  const download = async () => {
    if (!consentFor) return;
    setDownloading(true);
    setFailed(false);
    try {
      const pdf = await consentPdf(consentFor);
      const bytes = Uint8Array.from(atob(pdf.contentBase64), (c) =>
        c.charCodeAt(0),
      );
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = pdf.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };
  if (documents.length === 0 && !consentFor) return null;
  return (
    <ul className="mb-4 divide-y divide-border rounded-lg border border-border text-sm">
      {documents.map((doc, i) => (
        <li
          key={doc.id}
          className="flex items-center justify-between gap-2 px-3 py-2"
        >
          <span className="min-w-0 truncate">
            {doc.fileName ?? `Document ${i + 1}`}
            {doc.sizeBytes !== null && (
              <span className="text-muted-foreground">
                {" "}
                · {formatBytes(doc.sizeBytes)}
              </span>
            )}
          </span>
          {doc.readable ? (
            <Pill tone="success">Readable</Pill>
          ) : (
            <Pill tone="warning">Not readable</Pill>
          )}
        </li>
      ))}
      {consentFor && (
        <li className="flex items-center justify-between gap-2 px-3 py-2">
          <span>Signed guardian consent (PDF)</span>
          <Button
            size="sm"
            variant="outline"
            disabled={downloading}
            onClick={download}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            {downloading ? "Preparing…" : "Download"}
          </Button>
        </li>
      )}
      {failed && (
        <li role="alert" className="px-3 py-2 text-xs text-destructive">
          The consent PDF could not be generated. Try again.
        </li>
      )}
    </ul>
  );
}

export default function VerificationDetailPage() {
  const params = useParams<{ type: VerificationType; id: string }>();
  const router = useRouter();
  const type = params.type;
  const detail = useVerificationDetail(type, params.id);
  const decide = useVerificationDecision(type, params.id);
  const [action, setAction] = useState<"approve" | "reject" | null>(null);
  const lookups = catalogLookups(useCatalog().data);

  return (
    <RequirePermission permission="verifications.review">
      <QueryState query={detail} skeleton={<VerificationDetailSkeleton />}>
        {(data) => {
          const status = str(data.record.status);
          const pending = status === "UNDER_REVIEW" || status === "PENDING";
          const companyProfile = data.record.company as
            | CompanyProfile
            | undefined;
          const talentRecord = data.record.talent as
            | { displayName?: string }
            | undefined;
          const subjectName =
            type === "companies"
              ? (companyProfile?.companyName ?? "this company")
              : type === "kyc"
                ? `${humanize(str(data.record.subject))} (${docLabel(str(data.record.docType), data.record.idLast4 as string | null)})`
                : type === "representatives"
                  ? `the representative of ${companyProfile?.companyName ?? "this company"}`
                  : (talentRecord?.displayName ?? "this minor talent");
          const headerActions = (
            <>
              <Button size="sm" variant="ghost" asChild>
                <Link href={`/admin/verifications?type=${type}` as Route}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Back to queue
                </Link>
              </Button>
              {pending && (
                <>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setAction("reject")}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => setAction("approve")}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    Approve
                  </Button>
                </>
              )}
            </>
          );
          return (
            <div className="space-y-4">
              <PageHeaderActions>{headerActions}</PageHeaderActions>
              <PageTitle
                title={
                  type === "companies"
                    ? "Company verification"
                    : type === "kyc"
                      ? "Talent KYC"
                      : type === "representatives"
                        ? "Representative ID"
                        : "Guardian consent"
                }
                meta={<StatusBadge status={status} />}
                actions={
                  <div className="flex flex-wrap justify-end gap-2 lg:hidden">
                    {headerActions}
                  </div>
                }
              />
              {pending && (
                <ReviewBanner
                  submittedAt={str(
                    data.record.submittedAt ?? data.record.consentedAt,
                  )}
                />
              )}
              <div className="grid items-start gap-4 lg:grid-cols-[24rem_minmax(0,1fr)]">
                <Section title="Submission" className="lg:sticky lg:top-14">
                  <Facts type={type} detail={data} lookups={lookups} />
                </Section>
                <Section
                  title="Documents"
                  description="Links expire after 60 seconds; reopening a document fetches a fresh link and is audited."
                >
                  <DocumentFiles
                    documents={data.documents}
                    consentFor={type === "minors" ? params.id : undefined}
                  />
                  <MediaGallery
                    items={data.documents}
                    refresh={(media) => viewDocument(media.id)}
                    emptyLabel="No documents attached"
                  />
                </Section>
              </div>
              <ConfirmDialog
                open={action !== null}
                onOpenChange={(open) => !open && setAction(null)}
                title={`${action === "approve" ? "Approve" : "Reject"} ${
                  {
                    companies: "company verification",
                    kyc: "talent KYC",
                    minors: "guardian consent",
                    representatives: "representative ID",
                  }[type]
                }?`}
                description={
                  action === "approve"
                    ? `Confirm verification approval for ${subjectName}.`
                    : `Reject ${subjectName} and explain what needs to be fixed.`
                }
                details={
                  action === "approve" ? (
                    <div className="space-y-2.5">
                      <p className="font-display text-[15px] font-semibold tracking-tight text-foreground">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Ready to approve
                        </span>{" "}
                        {subjectName}
                      </p>
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        {type === "companies" ? (
                          <>
                            The company will be marked{" "}
                            <span className="font-medium text-foreground">
                              verified
                            </span>
                            ,{" "}
                            <span className="font-medium text-foreground">
                              Casting Calls
                            </span>{" "}
                            will unlock,{" "}
                            <span className="font-medium text-foreground">
                              sign-up credits
                            </span>{" "}
                            will be granted once, and the team will be notified.
                          </>
                        ) : type === "kyc" ? (
                          "The member's identity will be marked verified so they can be selected for paid opportunities, and they will be notified."
                        ) : type === "representatives" ? (
                          "The representative ID will be marked approved and the company will be notified."
                        ) : (
                          "Guardian authorization will be approved for this minor profile and the member will be notified."
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="font-display text-[15px] font-semibold tracking-tight text-foreground">
                        <span className="text-destructive">
                          Rejecting verification
                        </span>{" "}
                        for {subjectName}
                      </p>
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        The reason below will be sent to the member so they can
                        fix the issue and resubmit their documents.
                      </p>
                    </div>
                  )
                }
                tone={action === "approve" ? "success" : "destructive"}
                confirmVariant={
                  action === "approve" ? "success" : "destructive"
                }
                confirmIcon={
                  action === "approve" ? (
                    <Check className="h-4 w-4" aria-hidden />
                  ) : (
                    <X className="h-4 w-4" aria-hidden />
                  )
                }
                confirmLabel={action === "approve" ? "Approve" : "Reject"}
                destructive={action === "reject"}
                reason={
                  action === "reject"
                    ? { label: "Reason shown to the member", minLength: 3 }
                    : undefined
                }
                loading={decide.isPending}
                onConfirm={async (reason) => {
                  if (!action) return;
                  await decide.mutateAsync({ decision: action, reason });
                  setAction(null);
                  router.push(`/admin/verifications?type=${type}` as Route);
                }}
              />
            </div>
          );
        }}
      </QueryState>
    </RequirePermission>
  );
}
