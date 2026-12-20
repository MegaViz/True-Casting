"use client";

/** Header search: the company's talent matches, own posts and applications, grouped (WC-16). */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Search, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useCompanySearch } from "@/lib/api/talent";
import { humanize } from "@/lib/format";
import { useDebounce } from "@/lib/shared/hooks/use-debounce";

export function CompanySearch() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(value.trim(), 300);
  const results = useCompanySearch(q);

  useEffect(() => {
    if (mobileOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileOpen]);

  const groups = results.data
    ? [
        {
          title: "Talent",
          rows: results.data.talent.map((t) => ({
            id: t.id,
            label: t.name,
            meta: "",
            href: `/company/talent/${t.id}`,
          })),
        },
        {
          title: "Posts",
          rows: results.data.listings.map((l) => ({
            id: l.id,
            label: l.title || "Untitled draft",
            meta: humanize(l.status),
            href: `/company/listings/${l.id}`,
          })),
        },
        {
          title: "Applications",
          rows: results.data.applications.map((a) => ({
            id: a.id,
            label: a.talentName,
            meta: `${a.listingTitle} · ${humanize(a.status)}`,
            href: `/company/applications/${a.id}`,
          })),
        },
      ].filter((g) => g.rows.length > 0)
    : [];
  const show = open && q.length >= 2;
  const closeAll = () => {
    setOpen(false);
    setMobileOpen(false);
  };
  const seeAll = () => {
    closeAll();
    router.push(
      `/company/talent?q=${encodeURIComponent(value.trim())}` as Route,
    );
  };

  const resultsList = (
    <>
      {results.isLoading ? (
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
                    {row.meta && (
                      <span className="shrink-0 truncate text-xs text-muted-foreground">
                        {row.meta}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      <button
        type="button"
        onClick={seeAll}
        className="w-full border-t border-border px-3 py-2 text-left text-xs font-medium text-brand hover:bg-hover/60 focus-visible:bg-hover/60 focus-visible:outline-none"
      >
        See all talent
      </button>
    </>
  );

  return (
    <>
      <div className="md:hidden">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-11 w-11"
          aria-label="Search talent, posts and applications"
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
              onSubmit={(event) => {
                event.preventDefault();
                if (value.trim().length >= 2) seeAll();
              }}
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
                  placeholder="Search anything"
                  aria-label="Search talent, posts and applications"
                  inputSize="sm"
                  icon={<Search className="h-3.5 w-3.5" aria-hidden />}
                  wrapperClassName="flex-1"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 shrink-0"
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
        role="search"
        className="relative hidden md:block"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim().length >= 2) seeAll();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <Input
          type="search"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search anything"
          aria-label="Search talent, posts and applications"
          aria-expanded={show}
          aria-controls="company-search-results"
          inputSize="sm"
          icon={<Search className="h-3.5 w-3.5" aria-hidden />}
          className="w-64"
        />
        {show && (
          <div
            id="company-search-results"
            className="absolute right-0 z-50 mt-1 w-96 overflow-hidden rounded-lg border border-border bg-popover text-sm shadow-lg"
          >
            {resultsList}
          </div>
        )}
      </form>
    </>
  );
}
