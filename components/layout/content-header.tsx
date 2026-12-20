"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { useShellConfig } from "@/components/layout/shell-config";
/**
 * App header: auto-generated breadcrumbs plus right-side page actions.
 * Page actions / custom breadcrumbs are injected from the responsive-layout
 * context, normally set by the PageHeaderActions portal component.
 */
import { NotificationBell } from "@/components/shared/notification-bell";
import {
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "@/components/ui/icons";
import { useResponsiveLayout } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

interface ContentHeaderProps {
  className?: string;
  onMobileMenuClick?: () => void;
}

const SEGMENT_LABELS: Record<string, string> = {
  company: "Company",
  admin: "Admin",
  member: "Member",
  kyc: "Talent KYC",
  "app-config": "App config",
};

function labelFor(segment: string): string {
  return (
    SEGMENT_LABELS[segment] ??
    segment.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

interface Crumb {
  label: string;
  terminal: boolean;
  href: string;
  value: string;
}

function buildCrumbs(pathname: string) {
  const parts = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];

  let accumulatedPath = "";
  parts.forEach((part, i) => {
    accumulatedPath += `/${part}`;
    // UUID-like segments get a generic "Detail" label to keep crumbs readable.
    const isIdish = /^[a-f0-9-]{16,}$/i.test(part);
    crumbs.push({
      label: isIdish ? "Detail" : labelFor(part),
      terminal: i === parts.length - 1,
      href: accumulatedPath,
      value: part,
    });
  });

  return crumbs;
}

export function ContentHeader({
  className,
  onMobileMenuClick,
}: ContentHeaderProps) {
  const pathname = usePathname();
  const { headerActions, customBreadcrumbs, sidebarCollapsed, toggleCollapse } =
    useResponsiveLayout();
  const { headerBadge, headerExtras, notificationArea } = useShellConfig();

  const crumbs = buildCrumbs(pathname || "");

  return (
    <header
      className={cn(
        "sticky top-0 z-40 flex min-h-12 items-center gap-3 overflow-visible px-4 pointer-events-none lg:px-6 glass-header",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden pointer-events-auto">
        {onMobileMenuClick && (
          <button
            type="button"
            onClick={onMobileMenuClick}
            className="lg:hidden inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-white dark:hover:bg-muted transition-colors"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={toggleCollapse}
          className="hidden lg:flex p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white dark:hover:bg-muted transition-colors"
          title={sidebarCollapsed ? "Open sidebar" : "Close sidebar"}
          aria-label={sidebarCollapsed ? "Open sidebar" : "Close sidebar"}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {customBreadcrumbs ? (
          <div className="hidden min-w-0 items-center lg:flex">
            {customBreadcrumbs}
          </div>
        ) : (
          <nav
            aria-label="Breadcrumb"
            className="hidden min-w-0 items-center gap-0.5 lg:flex"
          >
            {crumbs.map((c, i) => (
              <React.Fragment key={c.href}>
                {i > 0 && (
                  <ChevronRight className="h-3 w-3 text-muted-foreground/30 flex-shrink-0 mx-0.5" />
                )}
                {c.terminal ? (
                  <span className="text-[12px] truncate text-foreground/80 font-medium">
                    {c.label}
                  </span>
                ) : (
                  <Link
                    href={c.href as Route}
                    className={cn(
                      "text-[12px] truncate text-muted-foreground hover:text-foreground transition-colors cursor-pointer",
                    )}
                  >
                    {c.label}
                  </Link>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        {headerBadge && (
          <div className="hidden lg:flex shrink-0 items-center">
            {headerBadge}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end ml-auto pointer-events-auto">
        <div className="flex max-w-full items-center gap-1.5 overflow-visible sm:gap-2">
          {headerActions && (
            <div className="hidden lg:flex items-center gap-1.5">
              {headerActions}
            </div>
          )}
          {headerActions && headerExtras && (
            <span
              aria-hidden
              className="hidden lg:block h-4 w-px bg-border/80 mx-0.5"
            />
          )}
          {headerExtras}
          {notificationArea && (
            <div className="lg:hidden">
              <NotificationBell area={notificationArea} align="end" />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
