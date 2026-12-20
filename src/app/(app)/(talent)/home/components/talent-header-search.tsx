"use client";

/** Talent workspace header search: submits to the opportunities feed. Owns its state so the memoised shell config never freezes it. */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search } from "@/components/ui/icons";

export function TalentHeaderSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus();
  }, [mobileOpen]);

  return (
    <>
      <button
        type="button"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg sm:hidden"
        aria-label="Open opportunity search"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((open) => !open)}
      >
        <Search className="h-4 w-4" aria-hidden />
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const q = query.trim();
          setMobileOpen(false);
          if (window.location.pathname === "/home/opportunities") {
            window.dispatchEvent(
              new CustomEvent("tc:opportunity-search", { detail: q }),
            );
            return;
          }
          router.push(
            (q
              ? `/home/opportunities?q=${encodeURIComponent(q)}`
              : "/home/opportunities") as Route,
          );
        }}
        className={
          mobileOpen
            ? "absolute inset-x-2 top-full z-50 rounded-lg border border-border bg-card p-2 shadow-lg sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none"
            : "hidden sm:block"
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") setMobileOpen(false);
        }}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anything"
            aria-label="Search opportunities"
            className="h-11 w-full rounded-lg sm:h-8 sm:w-44 border border-border bg-surface pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-brand focus:outline-none md:w-56"
          />
        </div>
      </form>
    </>
  );
}
