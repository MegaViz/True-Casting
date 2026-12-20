"use client";

/** Small building blocks shared by the insight views. */
import { type ReactNode, useEffect, useState } from "react";
import { Section } from "@/components/common/page-parts";
import { TablePagination } from "@/components/ui/table-pagination";
import { formatDate, humanize } from "@/lib/format";
import type { CohortRow, FunnelStep } from "@/services/platform";

export const count = (value: number) => value.toLocaleString("en-IN");
export const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${value}%`;

/** 0.4 → "24 min", 5.2 → "5.2 h", 60 → "2.5 d". */
export function hours(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value < 1) return `${Math.round(value * 60)} min`;
  return value < 48 ? `${value} h` : `${Math.round((value / 24) * 10) / 10} d`;
}

/** Table with a first column that names the row; auto-paginates large tables cleanly. */
export function FigureTable({
  caption,
  columns,
  rows,
  empty = "Nothing in this period.",
  paginateThreshold = 10,
}: {
  caption: string;
  columns: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty?: string;
  paginateThreshold?: number;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const shouldPaginate = rows.length > paginateThreshold;

  useEffect(() => {
    const maxIndex = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
    if (pageIndex > maxIndex) setPageIndex(maxIndex);
  }, [rows.length, pageIndex, pageSize]);

  if (rows.length === 0)
    return <p className="text-sm text-muted-foreground">{empty}</p>;

  const visibleRows = shouldPaginate
    ? rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
    : rows;

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {columns.map((column, i) => (
                <th
                  key={column}
                  scope="col"
                  className={`py-2 font-medium ${i === 0 ? "pr-3" : "px-3 text-right whitespace-nowrap"}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr
                key={row.key}
                className="border-b border-border/70 last:border-0"
              >
                {row.cells.map((cell, i) =>
                  i === 0 ? (
                    <th
                      key={columns[i]}
                      scope="row"
                      className="min-w-24 py-2 pr-3 text-left font-normal"
                    >
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={columns[i]}
                      className="px-3 py-2 text-right whitespace-nowrap tabular-nums"
                    >
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shouldPaginate && (
        <TablePagination
          pageIndex={pageIndex}
          pageSize={pageSize}
          currentCount={visibleRows.length}
          totalItems={rows.length}
          onPageChange={setPageIndex}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPageIndex(0);
          }}
          className="rounded-lg border border-border/70 px-3 py-2"
        />
      )}
    </div>
  );
}

/** Bar with its value and a track; the number is always visible. */
export function Meter({ value }: { value: number | null }) {
  return (
    <div className="mt-1 h-1.5 rounded bg-muted" aria-hidden>
      <div
        className="h-1.5 rounded bg-brand"
        style={{ width: `${Math.min(100, value ?? 0)}%` }}
      />
    </div>
  );
}

export function FunnelSteps({ steps }: { steps: FunnelStep[] }) {
  return (
    <ol className="space-y-3 text-sm">
      {steps.map((step, i) => (
        <li key={step.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span>{humanize(step.key)}</span>
            <span className="tabular-nums">
              <span className="font-semibold">{count(step.value)}</span>
              {i > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  {percent(step.fromStart)} of sign-ups
                </span>
              )}
            </span>
          </div>
          <Meter value={i === 0 ? 100 : step.fromStart} />
        </li>
      ))}
    </ol>
  );
}

/** Weekly cohorts: darker cells kept more members; the number is always shown. */
export function CohortTable({
  title,
  rows,
  weeks,
}: {
  title: string;
  rows: CohortRow[];
  weeks: number;
}) {
  return (
    <Section
      title={title}
      description="Share of each sign-up week that came back, per week after sign-up."
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No sign-ups in the last {weeks} weeks.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="text-muted-foreground">
                <th scope="col" className="py-1 pr-2 text-left font-medium">
                  Week of
                </th>
                <th scope="col" className="px-2 py-1 text-right font-medium">
                  Members
                </th>
                {Array.from({ length: weeks }, (_, i) => (
                  <th
                    key={i}
                    scope="col"
                    className="px-2 py-1 text-center font-medium"
                  >
                    W{i}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.cohort}>
                  <th
                    scope="row"
                    className="py-1 pr-2 text-left font-normal whitespace-nowrap"
                  >
                    {formatDate(row.cohort)}
                  </th>
                  <td className="px-2 py-1 text-right tabular-nums">
                    {count(row.size)}
                  </td>
                  {row.weeks.map((value, i) => (
                    <td
                      key={i}
                      title={
                        value === null
                          ? "Not measurable yet"
                          : `${value}% of ${row.size} members, week ${i}`
                      }
                      className="rounded px-2 py-1 text-center tabular-nums"
                      style={
                        value === null
                          ? undefined
                          : {
                              // Capped at 45% so text keeps its contrast in both themes.
                              backgroundColor: `color-mix(in srgb, var(--brand) ${Math.round(value * 0.45)}%, transparent)`,
                            }
                      }
                    >
                      {value === null ? (
                        <span className="text-muted-foreground">·</span>
                      ) : (
                        `${Math.round(value)}%`
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
