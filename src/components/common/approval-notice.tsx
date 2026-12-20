"use client";

/**
 * Accounts are approved by an admin after a document review (talent: Aadhaar
 * or PAN and a selfie; companies: business proof). Until then members can
 * browse, but talent cannot apply and companies cannot publish or unlock
 * chats. Shown as a slim banner in the shell and as a card where an action is
 * blocked; renders nothing once the account is approved.
 */
import type { Route } from "next";
import Link from "next/link";
import { Clock, ShieldAlert, ShieldCheck } from "@/components/ui/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useMe } from "@/services/account";
import { useCompany, useCompanyVerification } from "@/services/company";
import { useTalentMe } from "@/services/talent-me";

type Kind = "talent" | "company";

const UPLOAD_HREF: Record<Kind, Route> = {
  talent: "/home/profile?section=kyc" as Route,
  company: "/company/onboarding/verification" as Route,
};

interface NoticeSection {
  label: string;
  text: string;
}

interface NoticeCopy {
  icon: typeof Clock;
  title: string;
  badgeLabel?: string;
  body: string;
  sections?: NoticeSection[];
  cta: string | null;
  href: Route | null;
}

function companyCopy(
  status: string,
  reason: string | null | undefined,
  canManage: boolean,
): NoticeCopy {
  if (status === "PENDING" || status === "UNDER_REVIEW")
    return {
      icon: Clock,
      title: "Profile & business verification under review",
      badgeLabel: "Under verification",
      body: "Our team is reviewing your documents and will contact you within 24 hours. You can explore talent and draft campaigns now — publishing and chats unlock once approved.",
      sections: [
        {
          label: "Profile verification",
          text: "Our team is reviewing your documents and will contact you within 24 hours.",
        },
        {
          label: "Business verification",
          text: "Your business verification is under review. You can explore talent and draft campaigns now, and publish live campaigns, Casting Calls, and direct chats as soon as approved.",
        },
      ],
      cta: canManage ? "View verification status" : null,
      href: canManage ? ("/company/settings/company" as Route) : null,
    };
  if (status === "REJECTED")
    return {
      icon: ShieldAlert,
      title: "Profile & business verification needs attention",
      badgeLabel: "Verification not approved",
      body: reason ?? "Please upload a clearer document.",
      sections: [
        {
          label: "Profile verification",
          text:
            reason ??
            "Your submitted documents were not approved. Please upload clearer documents.",
        },
        {
          label: "Business verification",
          text: "Publishing live campaigns, Casting Calls, and direct outreach remain locked until your business proof is re-submitted and approved.",
        },
      ],
      cta: canManage ? "Upload again" : null,
      href: canManage ? UPLOAD_HREF.company : null,
    };
  return {
    icon: ShieldCheck,
    title: "Complete profile & business verification",
    badgeLabel: "Verification required",
    body: "Complete business verification to publish live campaigns and unlock direct outreach.",
    sections: [
      {
        label: "Profile verification",
        text: "Submit your profile and business documents so our team can review and approve your account.",
      },
      {
        label: "Business verification",
        text: "Complete business verification to publish live campaigns, run Casting Calls, and unlock direct outreach. You can explore talent and draft campaigns in the meantime.",
      },
    ],
    cta: canManage ? "Complete verification" : null,
    href: canManage ? UPLOAD_HREF.company : null,
  };
}

function talentCopy(status: string, reason?: string | null): NoticeCopy {
  const unlocks =
    "You can browse opportunities now and apply once you are approved.";
  if (status === "PENDING" || status === "UNDER_REVIEW")
    return {
      icon: Clock,
      title: "Your profile is under verification",
      body: `Our team is reviewing your documents and will contact you within 24 hours. ${unlocks}`,
      cta: null,
      href: null,
    };
  if (status === "REJECTED")
    return {
      icon: ShieldAlert,
      title: "Documents not approved",
      body: reason ?? "Please upload a clearer document.",
      cta: "Upload again",
      href: UPLOAD_HREF.talent,
    };
  return {
    icon: ShieldCheck,
    title: "Upload your ID to get approved",
    body: unlocks,
    cta: "Upload now",
    href: UPLOAD_HREF.talent,
  };
}

function copy(
  kind: Kind,
  status: string,
  reason?: string | null,
  canManage = true,
): NoticeCopy {
  return kind === "company"
    ? companyCopy(status, reason, canManage)
    : talentCopy(status, reason);
}

function useApprovalStatus(kind: Kind) {
  const talent = useTalentMe(kind === "talent");
  const company = useCompany(kind === "company");
  const verification = useCompanyVerification(kind === "company");
  const me = useMe(kind === "company");
  if (kind === "talent")
    return { status: talent.data?.kycStatus, reason: null, canManage: true };
  return {
    status: verification.data?.status ?? company.data?.verificationStatus,
    reason: verification.data?.latest?.reason ?? null,
    canManage: me.data?.companyRole !== "MEMBER",
  };
}

function ApprovalBanner({
  kind,
  rejected,
  notice,
  className,
}: {
  kind: Kind;
  rejected: boolean;
  notice: NoticeCopy;
  className?: string;
}) {
  const { icon: Icon, title, body, cta } = notice;
  return (
    <div
      role={rejected ? "alert" : "status"}
      className={cn(
        "mx-3 mt-2 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:mx-4 sm:items-center sm:gap-3 sm:px-4 sm:py-3 sm:text-sm lg:mx-6",
        rejected
          ? "border-destructive/40 bg-destructive/5 text-foreground dark:border-destructive/50 dark:bg-destructive/10"
          : "border-amber-300/90 bg-amber-50/90 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/45 dark:text-amber-100",
        className,
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0 sm:mt-0",
          rejected ? "text-destructive" : "text-amber-600 dark:text-amber-400",
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-3 sm:gap-y-1">
        <div className="min-w-0 flex-1 leading-relaxed">
          <span className="block font-semibold sm:inline sm:mr-1.5">
            {title}.
          </span>
          <span
            className={cn(
              "block sm:inline",
              rejected
                ? "text-muted-foreground"
                : "text-amber-900/85 dark:text-amber-200/90",
            )}
          >
            {body}
          </span>
        </div>
        {cta && (
          <Link
            href={UPLOAD_HREF[kind]}
            className="inline-flex w-fit shrink-0 items-center font-semibold text-brand underline-offset-2 hover:underline"
          >
            {cta}
          </Link>
        )}
      </div>
    </div>
  );
}

function ApprovalCard({
  kind,
  rejected,
  notice,
  className,
}: {
  kind: Kind;
  rejected: boolean;
  notice: NoticeCopy;
  className?: string;
}) {
  const { icon: Icon, title, body, cta } = notice;
  return (
    <div
      role={rejected ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3.5 sm:p-4",
        rejected
          ? "border-destructive/40 bg-destructive/5"
          : "border-border bg-card",
        className,
      )}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
          rejected
            ? "bg-destructive/10 text-destructive"
            : "bg-muted text-brand",
        )}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-1 text-xs sm:text-sm">
        <p className="font-semibold text-foreground">{title}</p>
        <p className="break-words leading-relaxed text-muted-foreground">
          {body}
        </p>
        {cta && (
          <Link
            href={UPLOAD_HREF[kind]}
            className="inline-block pt-1 font-semibold text-brand underline-offset-2 hover:underline"
          >
            {cta}
          </Link>
        )}
      </div>
    </div>
  );
}

function ApprovalBadge({
  kind,
  rejected,
  notice,
  canManage,
  className,
}: {
  kind: Kind;
  rejected: boolean;
  notice: NoticeCopy;
  canManage: boolean;
  className?: string;
}) {
  const { icon: Icon, title, badgeLabel, body, sections, cta, href } = notice;
  const pillText = badgeLabel ?? title;
  const pillClass = cn(
    "inline-flex max-w-[210px] sm:max-w-xs items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    rejected
      ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
      : "border-amber-300/90 bg-amber-50/90 text-amber-900 hover:bg-amber-100/80 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/70",
    className,
  );

  const trigger = href ? (
    <Link href={href} className={pillClass}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{pillText}</span>
    </Link>
  ) : (
    <button type="button" className={pillClass}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{pillText}</span>
    </button>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent
        side="bottom"
        align="start"
        sideOffset={8}
        className={cn(
          "rounded-xl border p-3.5 shadow-xl",
          sections ? "w-80 max-w-[calc(100vw-2rem)] sm:w-96" : "max-w-xs",
          rejected
            ? "border-destructive/40 bg-red-50 text-red-950 dark:border-destructive/60 dark:bg-red-950 dark:text-red-100"
            : "border-amber-300/90 bg-amber-50 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950 dark:text-amber-100",
        )}
      >
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
              rejected
                ? "bg-destructive/15 text-destructive"
                : "bg-amber-200/70 text-amber-800 dark:bg-amber-900/70 dark:text-amber-300",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-semibold leading-snug">{title}</p>
            {sections ? (
              <div className="space-y-2">
                {sections.map((section) => (
                  <div
                    key={section.label}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-xs leading-relaxed",
                      rejected
                        ? "border-destructive/20 bg-red-100/60 dark:border-destructive/30 dark:bg-red-900/30"
                        : "border-amber-200/80 bg-amber-100/50 dark:border-amber-800/60 dark:bg-amber-900/30",
                    )}
                  >
                    <p className="font-semibold">{section.label}</p>
                    <p
                      className={cn(
                        "mt-0.5",
                        rejected
                          ? "text-red-900/85 dark:text-red-200/90"
                          : "text-amber-900/85 dark:text-amber-200/90",
                      )}
                    >
                      {section.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p
                className={cn(
                  "text-xs leading-relaxed",
                  rejected
                    ? "text-red-900/85 dark:text-red-200/90"
                    : "text-amber-900/85 dark:text-amber-200/90",
                )}
              >
                {body}
              </p>
            )}
            {cta ? (
              <p className="pt-0.5 text-[11px] font-semibold underline underline-offset-2">
                Click to {cta.toLowerCase()}
              </p>
            ) : (
              kind === "company" &&
              !canManage && (
                <p
                  className={cn(
                    "text-[11px] font-medium",
                    rejected
                      ? "text-red-900/80 dark:text-red-200/80"
                      : "text-amber-900/80 dark:text-amber-200/80",
                  )}
                >
                  Contact your company admin to manage verification.
                </p>
              )
            )}
          </div>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export function ApprovalNotice({
  kind,
  variant = "card",
  className,
}: {
  kind: Kind;
  variant?: "banner" | "card" | "badge";
  className?: string;
}) {
  const { status, reason, canManage } = useApprovalStatus(kind);
  if (!status || status === "APPROVED" || status === "VERIFIED") return null;
  const notice = copy(kind, status, reason, canManage);
  const rejected = status === "REJECTED";

  if (variant === "badge")
    return (
      <ApprovalBadge
        kind={kind}
        rejected={rejected}
        notice={notice}
        canManage={canManage}
        className={className}
      />
    );

  if (variant === "banner")
    return (
      <ApprovalBanner
        kind={kind}
        rejected={rejected}
        notice={notice}
        className={className}
      />
    );

  return (
    <ApprovalCard
      kind={kind}
      rejected={rejected}
      notice={notice}
      className={className}
    />
  );
}
