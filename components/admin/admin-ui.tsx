"use client";

/**
 * Shared layout & form primitives for the Super Admin panel:
 * - `AdminToolbar`: clean single-row aligned filter bar with right-aligned reset/actions.
 * - `DirtyActionBar`: hidden until changes exist; renders Cancel + Save Changes on the right.
 */
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FilterX, Save, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function AdminToolbar({
  children,
  actions,
  hasActiveFilters = false,
  onResetFilters,
  className,
}: {
  children: ReactNode;
  actions?: ReactNode;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {children}
      </div>
      {(hasActiveFilters || actions) && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {hasActiveFilters && onResetFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onResetFilters}
            >
              <FilterX className="h-3.5 w-3.5" aria-hidden />
              Clear
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  );
}

export function DirtyActionBar({
  dirty,
  onCancel,
  onSave,
  saving = false,
  disabled = false,
  saveLabel = "Save changes",
  cancelLabel = "Cancel",
  submit = false,
  sticky = false,
  hint,
  className,
}: {
  dirty: boolean;
  onCancel: () => void;
  onSave?: () => void;
  saving?: boolean;
  disabled?: boolean;
  saveLabel?: string;
  cancelLabel?: string;
  /** Render Save as `type="submit"` inside a `<form>`. */
  submit?: boolean;
  /** Pin to the bottom of the viewport for long multi-section forms. */
  sticky?: boolean;
  hint?: ReactNode;
  className?: string;
}) {
  if (!dirty) return null;

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 animate-in fade-in-0 slide-in-from-bottom-1 duration-150 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
        sticky
          ? "sticky bottom-4 z-30 rounded-xl border border-border-strong bg-card/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85"
          : "border-t border-border/70 pt-3",
        className,
      )}
    >
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
          aria-hidden
        />
        <span className="min-w-0 break-words">{hint ?? "Unsaved changes"}</span>
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={onCancel}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          {cancelLabel}
        </Button>
        <Button
          type={submit ? "submit" : "button"}
          size="sm"
          loading={saving}
          disabled={disabled}
          onClick={submit ? undefined : onSave}
        >
          <Save className="h-3.5 w-3.5" aria-hidden />
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
