/**
 * Super Admin system diagnostics hooks: server errors & BullMQ queues.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import type { FailedJob, Items, Page, QueueStat } from "@/lib/api/types";

const systemOpsKeys = {
  health: ["admin", "system", "health"] as const,
  errors: ["admin", "system", "errors"] as const,
  queues: ["admin", "queues"] as const,
};

export interface SystemErrorRow {
  fingerprint: string;
  source: "API" | "JOB" | string;
  location: string;
  name: string;
  code: string | null;
  message: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastRequestId: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export function useSystemErrors(
  filters: {
    status: "open" | "resolved";
    source?: "API" | "JOB";
    limit?: number;
  },
  enabled = true,
) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<SystemErrorRow>(
    [...systemOpsKeys.errors, query],
    (cursor) =>
      api.get<Page<SystemErrorRow>>("/admin/system/errors", {
        query: { ...query, cursor },
      }),
    { enabled, refetchInterval: 300_000 },
  );
}

export function useResolveSystemError() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fingerprint: string) =>
      api.post<{ fingerprint: string; resolved: boolean }>(
        `/admin/system/errors/${seg(fingerprint)}/resolve`,
        {},
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemOpsKeys.errors });
      queryClient.invalidateQueries({ queryKey: systemOpsKeys.health });
    },
    meta: { successToast: "Error marked as resolved" },
  });
}

export function useQueues(enabled = true) {
  return useQuery({
    queryKey: systemOpsKeys.queues,
    queryFn: () => api.get<Items<QueueStat>>("/admin/queues"),
    refetchInterval: 300_000,
    enabled,
  });
}

export function useFailedJobs(queue: string | null, enabled = true) {
  return useQuery({
    queryKey: [...systemOpsKeys.queues, "failed", queue],
    queryFn: () =>
      api.get<Items<FailedJob>>(`/admin/queues/${seg(queue ?? "")}/failed`),
    enabled: enabled && Boolean(queue),
  });
}

export function useRetryJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ queue, jobId }: { queue: string; jobId: string }) =>
      api.post<{ queue: string; jobId: string; retried: boolean }>(
        `/admin/queues/${seg(queue)}/jobs/${seg(jobId)}/retry`,
        {},
      ),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: systemOpsKeys.queues });
      queryClient.invalidateQueries({
        queryKey: [...systemOpsKeys.queues, "failed", vars.queue],
      });
      queryClient.invalidateQueries({ queryKey: systemOpsKeys.health });
    },
    meta: { successToast: "Job queued for retry" },
  });
}
