"use client";

/**
 * Full-page settings view shared by the talent, company and admin areas. It
 * replaces the app nav with a searchable settings sidebar grouped by category,
 * shows a Settings > Group > Page breadcrumb, and gives every section its own
 * route so links, reloads and back/forward all land on the same page.
 */
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  type IconComponent,
  Search,
} from "@/components/ui/icons";
import { HeaderActionsProvider } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

export type SettingsItem = {
  label: string;
  href: string;
  icon: IconComponent;
  description?: string;
  /** Extra words the sidebar search matches. */
  keywords?: string;
  /** Opens a page of the app instead of a settings section. */
  external?: boolean;
  /** The page renders its own title (and actions), so the layout skips its header. */
  ownTitle?: boolean;
};

export type SettingsGroup = { label: string; items: SettingsItem[] };

export function SettingsLayout({
  groups,
  backHref,
  children,
}: {
  groups: SettingsGroup[];
  backHref: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [actions, setActions] = useState<ReactNode>(null);

  // The admin host serves /admin/x as /x, so match either form.
  const isActive = (href: string) =>
    [pathname, `/admin${pathname}`].some(
      (p) => p === href || p.startsWith(`${href}/`),
    );
  const activeGroup = groups.find((g) =>
    g.items.some((i) => !i.external && isActive(i.href)),
  );
  const active = activeGroup?.items.find(
    (i) => !i.external && isActive(i.href),
  );

  const q = query.trim().toLowerCase();
  const visible = groups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (i) =>
          !q ||
          `${g.label} ${i.label} ${i.description ?? ""} ${i.keywords ?? ""}`
            .toLowerCase()
            .includes(q),
      ),
    }))
    .filter((g) => g.items.length > 0);

  const nav = (
    <nav
      aria-label="Settings"
      className="flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-4 lg:overflow-visible lg:pb-0"
    >
      {visible.map((group) => (
        <div key={group.label} className="contents lg:block">
          <p className="hidden px-2.5 pb-1 text-xs font-medium text-muted-foreground lg:block">
            {group.label}
          </p>
          <ul className="contents lg:block lg:space-y-0.5">
            {group.items.map((item) => {
              const current = !item.external && isActive(item.href);
              const ItemIcon = item.icon;
              return (
                <li key={item.href} className="shrink-0">
                  <Link
                    href={item.href as Route}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                      current
                        ? "bg-accent-soft font-semibold text-accent-text"
                        : "text-muted-foreground hover:bg-hover hover:text-foreground",
                    )}
                  >
                    <ItemIcon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.external && (
                      <ArrowUpRight
                        className="hidden h-3.5 w-3.5 shrink-0 lg:block"
                        aria-label="Opens in the app"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {visible.length === 0 && (
        <p className="px-2.5 py-2 text-sm text-muted-foreground">
          No settings match “{query.trim()}”.
        </p>
      )}
    </nav>
  );

  const header = (
    <div className="space-y-3">
      <Link
        href={backHref as Route}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-foreground hover:bg-hover"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Back to app
      </Link>
      <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 focus-within:border-ring">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search settings…"
          aria-label="Search settings"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>
    </div>
  );

  return (
    <HeaderActionsProvider value={setActions}>
      <WorkspaceShell
        sidebar={
          <aside
            data-app-sidebar
            className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-5 overflow-y-auto p-3 pt-4 lg:flex"
          >
            {header}
            {nav}
          </aside>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-3 border-b border-border p-3 lg:hidden">
            {header}
            {nav}
          </div>
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <li>Settings</li>
                {activeGroup && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    <li>{activeGroup.label}</li>
                  </>
                )}
                {active && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    <li aria-current="page" className="text-foreground">
                      {active.label}
                    </li>
                  </>
                )}
              </ol>
            </nav>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
          <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {active && !active.ownTitle && (
              <header className="space-y-1">
                <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
                  {active.label}
                </h1>
                {active.description && (
                  <p className="text-sm text-muted-foreground">
                    {active.description}
                  </p>
                )}
              </header>
            )}
            {children}
          </div>
        </div>
      </WorkspaceShell>
    </HeaderActionsProvider>
  );
}

/** A titled card of setting rows. */
export function SettingsCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {children}
      </div>
    </section>
  );
}

/** One setting: label and description on the left, its control on the right. */
export function SettingsRow({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <label
          htmlFor={htmlFor}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
