import { Pill } from "@/components/ui/status-badge";

/** Report priority: P0 is minor safety (reviewed first). */
export function PriorityPill({ priority }: { priority: number }) {
  return (
    <Pill
      tone={priority === 0 ? "danger" : priority === 1 ? "warning" : "neutral"}
    >
      P{priority}
    </Pill>
  );
}
