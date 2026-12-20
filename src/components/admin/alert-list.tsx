"use client";

/** What needs leadership's attention, most severe first. */
import type { Route } from "next";
import Link from "next/link";
import { Section } from "@/components/common/page-parts";
import { Pill } from "@/components/ui/status-badge";
import type { SystemAlert } from "@/services/platform";

const SEVERITY = {
  critical: { tone: "danger", label: "Critical" },
  warning: { tone: "warning", label: "Warning" },
  info: { tone: "info", label: "Notice" },
} as const;

export function AlertList({
  alerts,
  limit,
}: {
  alerts: SystemAlert[];
  limit?: number;
}) {
  const shown = limit ? alerts.slice(0, limit) : alerts;
  return (
    <Section
      title="Leadership alerts"
      actions={
        shown.length < alerts.length ? (
          <Link
            href={"/admin/system" as Route}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            All {alerts.length} alerts
          </Link>
        ) : null
      }
    >
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing needs attention right now.
        </p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {shown.map((alert) => (
            <li key={alert.key}>
              <Link
                href={alert.href as Route}
                className="flex flex-col gap-1.5 py-2.5 hover:underline sm:flex-row sm:items-center sm:gap-3"
              >
                <Pill
                  tone={SEVERITY[alert.severity].tone}
                  className="w-fit shrink-0"
                >
                  {SEVERITY[alert.severity].label}
                </Pill>
                <span className="min-w-0 flex-1 break-words leading-snug">
                  {alert.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
