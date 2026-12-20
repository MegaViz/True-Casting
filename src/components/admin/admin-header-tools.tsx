"use client";

/**
 * Admin header: environment badge and global search (ids jump straight to
 * a record; text searches members and companies).
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Search, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useAdminSearch } from "@/lib/api/admin";
import { formatPaise, humanize } from "@/lib/format";
import { useDebounce } from "@/lib/shared/hooks/use-debounce";
import { cn } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function EnvironmentBadge() {
  const env = process.env.NEXT_PUBLIC_DEPLOY_ENV?.trim() || "development";
  const production = env === "production";
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-1.5 py-0.5 text-[11px] font-semibold uppercase sm:px-2",
        production
          ? "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
      )}
      title="Environment"
    >
      {env === "development" ? "dev" : env}
    </span>
  );
}

export function GlobalSearch() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(value.trim(), 300);
  const results = useAdminSearch(q);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k")
        return;
      event.preventDefault();
      if (window.innerWidth < 768) {
        setMobileOpen(true);
      } else {
        form.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileOpen]);

  const groups = results.data
    ? [
        {
          title: "Members",
          rows: results.data.users.map((u) => ({
            id: u.id,
            label: u.name,
            meta: `${humanize(u.accountType ?? "staff")} · ${humanize(u.status)}`,
            href: `/admin/users/${u.id}`,
          })),
        },
        {
          title: "Reports",
          rows: results.data.reports.map((r) => ({
            id: r.id,
            label: humanize(r.reason),
            meta: `P${r.priority} · ${humanize(r.status)}`,
            href: `/admin/reports/${r.id}`,
          })),
        },
        {
          title: "Payments",
          rows: results.data.payments.map((p) => ({
            id: p.id,
            label: p.companyName || p.invoiceNumber || p.id.slice(0, 8),
            meta: `${formatPaise(p.totalPaise)} · ${p.invoiceNumber ?? humanize(p.status)}`,
            href: `/admin/payments?q=${encodeURIComponent(p.invoiceNumber ?? p.companyName)}`,
          })),
        },
        {
          title: "Posts",
          rows: results.data.listings.map((l) => ({
            id: l.id,
            label: l.title,
            meta: humanize(l.status),
            href: `/admin/listings/${l.id}`,
          })),
        },
      ].filter((g) => g.rows.length > 0)
    : [];
  const show = open && q.length >= 2;

  const closeAll = () => {
    setOpen(false);
    setMobileOpen(false);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (text.length < 2) return;
    closeAll();
    // A bare id is most often a member; the user page links onward.
    router.push(
      (UUID.test(text)
        ? `/admin/users/${text}`
        : `/admin/users?q=${encodeURIComponent(text)}`) as Route,
    );
  };

  const resultsList = results.isLoading ? (
    <p className="px-3 py-2 text-muted-foreground">Searching…</p>
  ) : results.error ? (
    <p role="alert" className="px-3 py-2 text-destructive">
      Search failed. Try again.
    </p>
  ) : groups.length === 0 ? (
    <p className="px-3 py-2 text-muted-foreground">No matches.</p>
  ) : (
    groups.map((group) => (
      <div key={group.title} className="py-1">
        <p className="px-3 py-1 text-[11px] font-semibold text-muted-foreground uppercase">
          {group.title}
        </p>
        <ul>
          {group.rows.map((row) => (
            <li key={row.id}>
              <Link
                href={row.href as Route}
                onClick={closeAll}
                className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-hover/60 focus-visible:bg-hover/60 focus-visible:outline-none"
              >
                <span className="min-w-0 truncate">{row.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {row.meta}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    ))
  );

  return (
    <>
      <div className="md:hidden">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label="Search members, reports, payments or posts"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          <Search className="h-4 w-4" aria-hidden />
        </Button>
        {mobileOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
              aria-hidden="true"
              onClick={closeAll}
            />
            <form
              role="search"
              className="fixed inset-x-3 top-12 z-50 overflow-hidden rounded-xl border border-border bg-popover p-2 text-sm shadow-xl"
              onSubmit={handleSubmit}
              onKeyDown={(event) => {
                if (event.key === "Escape") closeAll();
              }}
            >
              <div className="flex items-center gap-1.5">
                <Input
                  ref={mobileInputRef}
                  type="search"
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setOpen(true);
                  }}
                  placeholder="Search members, reports, payments, posts"
                  aria-label="Search members, reports, payments or posts"
                  inputSize="sm"
                  icon={<Search className="h-3.5 w-3.5" aria-hidden />}
                  wrapperClassName="flex-1"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  aria-label="Close search"
                  onClick={closeAll}
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              {q.length >= 2 && (
                <div className="mt-2 max-h-[60vh] overflow-y-auto border-t border-border/70 pt-1">
                  {resultsList}
                </div>
              )}
            </form>
          </>
        )}
      </div>

      <form
        ref={form}
        role="search"
        className="relative hidden md:block"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        onSubmit={handleSubmit}
      >
        <Input
          type="search"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search members, reports, payments, posts (Ctrl K)"
          aria-label="Search members, reports, payments or posts"
          aria-expanded={show}
          aria-controls="admin-search-results"
          inputSize="sm"
          icon={<Search className="h-3.5 w-3.5" aria-hidden />}
          className="w-72"
        />
        {show && (
          <div
            id="admin-search-results"
            className="absolute right-0 z-50 mt-1 w-96 overflow-hidden rounded-lg border border-border bg-popover text-sm shadow-lg"
          >
            {resultsList}
          </div>
        )}
      </form>
    </>
  );
}
