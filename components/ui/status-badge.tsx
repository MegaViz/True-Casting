/**
 * One mapping from every API status enum to a tone and label, so a status
 * looks the same in the portal and the admin panel.
 */
import { cn } from "@/lib/utils";

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand";

const TONES: Record<string, Tone> = {
  // listings
  DRAFT: "neutral",
  UNDER_REVIEW: "warning",
  LIVE: "success",
  CLOSED: "neutral",
  COMPLETED: "info",
  REJECTED: "danger",
  REMOVED: "danger",
  // applications
  APPLIED: "info",
  SHORTLISTED: "brand",
  SELECTED: "success",
  DECLINED: "neutral",
  WITHDRAWN: "neutral",
  // verification / KYC / review
  NOT_SUBMITTED: "neutral",
  VERIFIED: "success",
  PENDING: "warning",
  APPROVED: "success",
  // members
  ACTIVE: "success",
  SUSPENDED: "warning",
  BLOCKED: "danger",
  PENDING_DELETION: "warning",
  DELETED: "neutral",
  // orders / payments
  CREATED: "neutral",
  PAID: "success",
  CAPTURED: "success",
  FAILED: "danger",
  REFUNDED: "info",
  // threads / refunds
  OPEN: "info",
  NOT_DUE: "neutral",
  // reports
  IN_REVIEW: "warning",
  RESOLVED: "success",
  // media
  READY: "success",
  PROCESSING: "warning",
  UPLOADED: "info",
  PENDING_UPLOAD: "neutral",
  // terms
  PROPOSED: "warning",
  CONFIRMED: "success",
  SUPERSEDED: "neutral",
};

const LABELS: Record<string, string> = {
  UNDER_REVIEW: "Under review",
  NOT_SUBMITTED: "Not submitted",
  PENDING_DELETION: "Deletion scheduled",
  IN_REVIEW: "In review",
  NOT_DUE: "Not due",
  PENDING_UPLOAD: "Uploading",
};

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  info: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
  success:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  warning:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  danger:
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
  brand: "bg-brand/10 text-brand border-brand/30",
};

export function statusLabel(status: string): string {
  if (LABELS[status]) return LABELS[status];
  const text = status.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string | null | undefined;
  label?: string;
  className?: string;
}) {
  if (!status) return null;
  const tone = TONES[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {label ?? statusLabel(status)}
    </span>
  );
}

/** Generic pill for non-status facts (verified, minor, featured, …). */
export function Pill({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
