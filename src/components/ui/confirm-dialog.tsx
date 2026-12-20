"use client";

/**
 * Confirmation dialog with semantic tone callouts, action icons, and optional
 * required reason (moderation and rejections are explained and audited).
 */
import { type ReactNode, useId, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  X,
} from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type ConfirmDialogTone =
  | "default"
  | "success"
  | "destructive"
  | "warning";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Clear-cut confirmation message/summary rendered inside the dialog body. */
  details?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  tone?: ConfirmDialogTone;
  confirmVariant?: ButtonProps["variant"];
  confirmIcon?: ReactNode;
  cancelIcon?: ReactNode;
  /** Require a reason of at least `minLength` characters. */
  reason?: {
    label?: string;
    minLength?: number;
    placeholder?: string;
    hint?: string;
  };
  /** Extra fields rendered above the reason (e.g. suspension days). */
  children?: ReactNode;
  loading?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
}

const TONE_STYLES: Record<
  ConfirmDialogTone,
  { iconWrap: string; icon: typeof Info }
> = {
  default: {
    iconWrap: "bg-muted text-foreground",
    icon: Info,
  },
  success: {
    iconWrap: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    icon: CheckCircle2,
  },
  destructive: {
    iconWrap: "bg-red-500/15 text-red-700 dark:text-red-400",
    icon: AlertTriangle,
  },
  warning: {
    iconWrap: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    icon: AlertCircle,
  },
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  details,
  confirmLabel = "Confirm",
  destructive,
  tone,
  confirmVariant,
  confirmIcon,
  cancelIcon,
  reason,
  children,
  loading,
  onConfirm,
}: ConfirmDialogProps) {
  const [text, setText] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);
  const id = useId();
  const minLength = reason?.minLength ?? 3;
  const trimmedLength = text.trim().length;
  const invalid = reason ? trimmedLength < minLength : false;
  const showReasonError =
    Boolean(reason) &&
    minLength > 0 &&
    (reasonTouched || text.length > 0) &&
    trimmedLength < minLength;

  const resolvedTone: ConfirmDialogTone =
    tone ?? (destructive ? "destructive" : "default");
  const resolvedVariant: ButtonProps["variant"] =
    confirmVariant ??
    (destructive || resolvedTone === "destructive"
      ? "destructive"
      : resolvedTone === "success"
        ? "success"
        : "default");

  const resolvedConfirmIcon =
    confirmIcon !== undefined ? (
      confirmIcon
    ) : resolvedTone === "success" ? (
      <Check className="h-4 w-4" aria-hidden />
    ) : resolvedTone === "destructive" ? (
      <X className="h-4 w-4" aria-hidden />
    ) : null;

  const resolvedCancelIcon =
    cancelIcon !== undefined ? (
      cancelIcon
    ) : (
      <X className="h-4 w-4 opacity-70" aria-hidden />
    );

  const toneStyle = TONE_STYLES[resolvedTone];
  const ToneIcon = toneStyle.icon;

  // Always show a clear-cut message inside the dialog body rather than an empty card.
  const bodyNotice = details ?? (!children && !reason ? description : null);
  const headerDescription = details
    ? description
    : children || reason
      ? description
      : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setText("");
          setReasonTouched(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                toneStyle.iconWrap,
              )}
              aria-hidden
            >
              <ToneIcon className="h-4 w-4" />
            </span>
            <DialogTitle>{title}</DialogTitle>
          </div>
          {headerDescription ? (
            <DialogDescription className="pl-9">
              {headerDescription}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">
              {typeof description === "string"
                ? description
                : `Confirm action: ${title}`}
            </DialogDescription>
          )}
        </DialogHeader>
        <form
          id={`${id}-form`}
          className="space-y-3 px-1"
          onSubmit={async (event) => {
            event.preventDefault();
            setReasonTouched(true);
            if (invalid || loading) return;
            try {
              await onConfirm(text.trim());
              setText("");
              setReasonTouched(false);
            } catch {
              // MutationCache / caller reports the error; keep dialog open and reason text intact.
            }
          }}
        >
          {bodyNotice && (
            <div className="py-0.5 text-sm leading-relaxed text-foreground">
              {bodyNotice}
            </div>
          )}
          {children}
          {reason && (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-reason`} required={minLength > 0}>
                {reason.label ?? "Reason"}
              </Label>
              <Textarea
                id={`${id}-reason`}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (!reasonTouched) setReasonTouched(true);
                }}
                onBlur={() => setReasonTouched(true)}
                placeholder={
                  reason.placeholder ?? "Write a clear, specific explanation…"
                }
                rows={4}
                maxLength={2000}
                required={minLength > 0}
                aria-invalid={showReasonError || undefined}
                aria-describedby={`${id}-hint`}
                className={cn(
                  showReasonError &&
                    "border-destructive focus-visible:border-destructive",
                )}
              />
              {showReasonError ? (
                <p
                  id={`${id}-hint`}
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-destructive animate-in fade-in-0 slide-in-from-top-1 duration-150"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>
                    Please enter at least {minLength} characters (
                    {minLength - trimmedLength} more needed).
                  </span>
                </p>
              ) : (
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                  {reason.hint ??
                    `At least ${minLength} characters. This is recorded in the audit log.`}
                </p>
              )}
            </div>
          )}
        </form>
        <DialogFooter>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {resolvedCancelIcon}
              Cancel
            </Button>
            <Button
              type="submit"
              form={`${id}-form`}
              variant={resolvedVariant}
              disabled={invalid}
              loading={loading}
            >
              {resolvedConfirmIcon}
              {confirmLabel}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
