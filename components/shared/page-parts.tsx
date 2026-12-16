"use client";

/**
 * Layout pieces shared by portal and admin screens: page title bar, sticky
 * header action portal, section card, labelled form field and definition list.
 */
import { cloneElement, isValidElement, type ReactNode, useEffect } from "react";
import {
  SlateStatCard,
  type SlateTone,
} from "@/components/shared/slate-stat-card";
import { AlertCircle } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { useSetHeaderActions } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

/** Pins primary page action buttons into the sticky top ContentHeader bar on desktop. */
export function PageHeaderActions({ children }: { children: ReactNode }) {
  const setHeaderActions = useSetHeaderActions();
  useEffect(() => {
    if (!setHeaderActions) return;
    setHeaderActions(children);
    return () => setHeaderActions(null);
  }, [children, setHeaderActions]);
  return null;
}

export function PageTitle({
  eyebrow,
  title,
  description,
  actions,
  meta,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 border-b border-border/70 pb-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        {eyebrow && (
          <p className="text-[11px] font-semibold tracking-wider text-brand uppercase">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-foreground sm:text-2xl">
            {title}
          </h1>
          {meta}
        </div>
        {description && (
          <p className="max-w-3xl text-[13px] leading-snug text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}

export function Section({
  id,
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "min-w-0 rounded-xl border border-border bg-card",
        id && "scroll-mt-16",
        className,
      )}
    >
      {(title || actions) && (
        <header className="flex flex-col gap-2 border-b border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[13px] font-semibold tracking-tight text-foreground">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:shrink-0">
              {actions}
            </div>
          )}
        </header>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Field({
  id,
  label,
  error,
  hint,
  required,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const control =
    error &&
    isValidElement<Record<string, unknown>>(children) &&
    (children.type as { displayName?: string })?.displayName === "Input" &&
    children.props["aria-invalid"] === undefined
      ? cloneElement(children, { "aria-invalid": true })
      : children;

  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {control}
      {error ? (
        <div
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-destructive animate-in fade-in-0 slide-in-from-top-1 duration-150"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function DefinitionList({
  items,
  className,
}: {
  items: { label: ReactNode; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl
      className={cn("grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2", className)}
    >
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static label/value pairs
        <div key={index} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 break-words text-foreground">
            {item.value ?? "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type StatTone =
  | "brand"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "violet"
  | "teal";

const STAT_TONE_MAP: Record<StatTone, SlateTone> = {
  brand: "brand",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
  violet: "accent",
  teal: "teal",
};

export function StatCard({
  label,
  value,
  hint,
  tone,
  icon,
  href,
  loading = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: StatTone;
  icon?: ReactNode;
  href?: string;
  loading?: boolean;
  className?: string;
}) {
  return (
    <SlateStatCard
      label={label}
      value={value}
      hint={hint}
      tone={tone ? STAT_TONE_MAP[tone] : "brand"}
      icon={icon}
      href={href}
      loading={loading}
      className={className}
    />
  );
}
