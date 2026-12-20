"use client";

/** Report a member, listing, message or thread to Trust & Safety. */
import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/select";
import type { ReportReason, ReportTargetType } from "@/lib/api/types";
import { useCreateReport } from "@/services/safety";

/** The seven reasons of the mobile app first, then the more specific ones. */
const REASONS: { reason: ReportReason; label: string }[] = [
  { reason: "ABUSIVE_LANGUAGE", label: "Inappropriate or abusive language" },
  { reason: "HARASSMENT", label: "Harassment" },
  { reason: "FAKE_PROFILE", label: "Fake profile or scam" },
  { reason: "SCAM", label: "Asking for money or payment" },
  { reason: "SCAM", label: "Misleading or fake listing" },
  { reason: "SPAM", label: "Spam" },
  { reason: "NUDITY_SEXUAL", label: "Nudity or sexual content" },
  { reason: "MINOR_SAFETY", label: "Child safety concern" },
  { reason: "CONTACT_SHARING", label: "Sharing contact details" },
  { reason: "PAYMENT_DISPUTE", label: "Payment dispute" },
  { reason: "OTHER", label: "Other" },
];

export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  subject,
  evidence,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: string;
  subject: string;
  /** End-to-end encrypted chat: decrypted messages sent with the report (Q-X4). */
  evidence?: { messageId: string; text: string }[];
}) {
  const id = useId();
  const report = useCreateReport();
  const [reason, setReason] = useState(REASONS[0].label);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report ${subject}`}
      description="Reports are confidential. Child safety reports are reviewed first."
      confirmLabel="Send report"
      reason={{
        label: "What happened? (optional)",
        minLength: 0,
        placeholder: "Anything that helps our team review this.",
        hint: "More detail helps our team act faster.",
      }}
      loading={report.isPending}
      onConfirm={async (details) => {
        const choice = REASONS.find((r) => r.label === reason) ?? REASONS[0];
        // Two choices share one API reason; the label keeps them apart.
        const note = [choice.reason === "SCAM" ? choice.label : "", details]
          .filter(Boolean)
          .join(" — ");
        await report.mutateAsync({
          targetType,
          targetId,
          reason: choice.reason,
          details: note || undefined,
          ...(evidence?.length ? { evidence } : {}),
        });
        onOpenChange(false);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-reason`}>Reason</Label>
        <OptionSelect
          id={`${id}-reason`}
          value={reason}
          onValueChange={setReason}
          options={REASONS.map((r) => ({ value: r.label, label: r.label }))}
        />
      </div>
    </ConfirmDialog>
  );
}
