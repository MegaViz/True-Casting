"use client";

import { useEffect, useMemo, useState } from "react";
import { useAdminPermissions } from "@/app/(app)/(admin)/admin/components/admin-context";
import { QUEUE_DESCRIPTIONS } from "@/app/(app)/(admin)/admin/system/utils/system-helpers";
import { Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { RefreshCw, RotateCcw, ShieldX } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { formatDateTime, formatRelative, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFailedJobs, useQueues, useRetryJob } from "@/services/system-ops";

export function QueuesPanel() {
  const { can } = useAdminPermissions();
  const canRead = can("queues.read");
  const canManage = can("queues.manage");

  const queuesQuery = useQueues(canRead);
  const [selectedQueue, setSelectedQueue] = useState<string | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  const items = queuesQuery.data?.items ?? [];

  useEffect(() => {
    if (!items.length) return;
    if (selectedQueue && items.some((q) => q.name === selectedQueue)) return;
    const firstFailed = items.find((q) => q.counts.failed > 0);
    setSelectedQueue((firstFailed ?? items[0]).name);
  }, [items, selectedQueue]);

  const failedQuery = useFailedJobs(selectedQueue, canRead);
  const retryMutation = useRetryJob();

  const totals = useMemo(() => {
    return items.reduce(
      (acc, q) => ({
        waiting: acc.waiting + q.counts.waiting,
        active: acc.active + q.counts.active,
        delayed: acc.delayed + q.counts.delayed,
        failed: acc.failed + q.counts.failed,
        completed: acc.completed + q.counts.completed,
      }),
      { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 },
    );
  }, [items]);

  if (!canRead) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-md space-y-2 rounded-xl border border-border bg-card p-6 text-center"
      >
        <ShieldX
          className="mx-auto h-6 w-6 text-muted-foreground"
          aria-hidden
        />
        <p className="font-medium text-foreground">
          Queue access is not enabled for your role
        </p>
        <p className="text-sm text-muted-foreground">
          Ask a Super Admin for the queues permission to view background jobs.
        </p>
      </div>
    );
  }

  return (
    <QueryState query={queuesQuery}>
      {() => (
        <div className="space-y-4">
          {/* Summary Totals Strip */}
          <dl className="grid grid-cols-2 divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            {[
              { label: "Waiting", value: totals.waiting },
              { label: "Active", value: totals.active },
              { label: "Delayed", value: totals.delayed },
              {
                label: "Failed",
                value: totals.failed,
                danger: totals.failed > 0,
              },
              { label: "Completed", value: totals.completed },
            ].map((item) => (
              <div key={item.label} className="px-4 py-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  {item.label}
                </dt>
                <dd
                  className={cn(
                    "mt-0.5 font-display text-xl font-bold tabular-nums",
                    item.danger
                      ? "text-red-700 dark:text-red-300"
                      : "text-foreground",
                  )}
                >
                  {item.value.toLocaleString("en-IN")}
                </dd>
              </div>
            ))}
          </dl>

          {/* BullMQ Queues Table */}
          <Section
            title="BullMQ queues"
            description="Select any queue row to inspect or retry its failed jobs."
            actions={
              <Button
                size="sm"
                variant="outline"
                loading={queuesQuery.isFetching}
                onClick={() => void queuesQuery.refetch()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                Refresh
              </Button>
            }
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Queue
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-medium"
                    >
                      Waiting
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-medium"
                    >
                      Active
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-medium"
                    >
                      Delayed
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-medium"
                    >
                      Failed
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Completed
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {items.map((queue) => {
                    const selected = queue.name === selectedQueue;
                    const hasFailed = queue.counts.failed > 0;
                    return (
                      <tr
                        key={queue.name}
                        className={cn(
                          "transition-colors",
                          selected
                            ? "bg-surface-raised"
                            : "hover:bg-surface-raised/50",
                        )}
                      >
                        <th scope="row" className="px-4 py-3 text-left">
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSelectedQueue(queue.name)}
                            className="flex w-full flex-col rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-foreground">
                                {queue.name}
                              </span>
                              {selected && <Pill tone="brand">Selected</Pill>}
                            </span>
                            <span className="mt-0.5 text-xs font-normal text-muted-foreground">
                              {QUEUE_DESCRIPTIONS[queue.name] ??
                                humanize(queue.name)}
                            </span>
                          </button>
                        </th>
                        <td
                          className={cn(
                            "px-3 py-3 text-right tabular-nums",
                            queue.counts.waiting > 0
                              ? "font-semibold text-amber-800 dark:text-amber-300"
                              : "text-muted-foreground",
                          )}
                        >
                          {queue.counts.waiting.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {queue.counts.active.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                          {queue.counts.delayed.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {hasFailed ? (
                            <Pill tone="danger">
                              {queue.counts.failed.toLocaleString("en-IN")}
                            </Pill>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {queue.counts.completed.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>

          {/* Failed Jobs Inspector */}
          {selectedQueue && (
            <Section
              title={`Failed jobs · ${selectedQueue}`}
              description={
                QUEUE_DESCRIPTIONS[selectedQueue] ??
                "Up to 50 most recent failed jobs in this queue."
              }
              actions={
                <Button
                  size="sm"
                  variant="outline"
                  loading={failedQuery.isFetching}
                  onClick={() => void failedQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Reload failed jobs
                </Button>
              }
              bodyClassName="p-0"
            >
              <QueryState
                query={failedQuery}
                isEmpty={(res) => res.items.length === 0}
                empty={{
                  illustration: "tasks",
                  title: `No failed jobs in ${selectedQueue}`,
                  description:
                    "Failed jobs appear here when retries are exhausted and can be retried individually.",
                }}
              >
                {(res) => (
                  <div className="divide-y divide-border/70">
                    {res.items.map((job) => {
                      const retrying =
                        retryMutation.isPending && retryingJobId === job.id;
                      return (
                        <div
                          key={job.id}
                          className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-foreground">
                                {job.name}
                              </span>
                              <span className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                                #{job.id}
                              </span>
                              <Pill tone="neutral">
                                {job.attemptsMade}{" "}
                                {job.attemptsMade === 1
                                  ? "attempt"
                                  : "attempts"}
                              </Pill>
                              {job.finishedOn && (
                                <span
                                  title={formatDateTime(job.finishedOn)}
                                  className="text-xs text-muted-foreground"
                                >
                                  Failed {formatRelative(job.finishedOn)}
                                </span>
                              )}
                            </div>
                            <p className="break-words font-mono text-xs text-red-700 dark:text-red-300">
                              {job.failedReason || "No error message recorded."}
                            </p>
                          </div>
                          {canManage && (
                            <div className="flex shrink-0 justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                loading={retrying}
                                disabled={retryMutation.isPending && !retrying}
                                onClick={() => {
                                  setRetryingJobId(job.id);
                                  retryMutation.mutate(
                                    { queue: selectedQueue, jobId: job.id },
                                    {
                                      onSettled: () => setRetryingJobId(null),
                                    },
                                  );
                                }}
                              >
                                <RotateCcw
                                  className="h-3.5 w-3.5"
                                  aria-hidden
                                />
                                Retry job
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </QueryState>
            </Section>
          )}
        </div>
      )}
    </QueryState>
  );
}
