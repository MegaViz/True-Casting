"use client";

/*
 * Direction contract (Operational Command Deck):
 * - THESIS: Separates urgent incident triage from quiet subsystem telemetry,
 *   replacing 6 uniform prose cards with a layered view for founders and ops.
 * - OWN-WORLD: True Casting Spotlight Admin tokens, Bricolage Grotesque + Plus
 *   Jakarta Sans, hairline borders, and semantic status pills.
 * - STORY: Staff immediately see platform verdict, active alerts with direct
 *   recovery links, subsystem health, 24h deliveries, schedules, errors & queues.
 * - FIRST VIEWPORT: PageTitle with live verdict pill + TabBar (Overview /
 *   Server errors / Background queues) + Verdict & Incident Triage Deck.
 * - FORM: Candidate 7 (Operational Command Deck), Operate mode, surface seed 0442893e.
 */

import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import { ErrorsPanel } from "@/app/(app)/(admin)/admin/system/components/errors-panel";
import {
  OverviewPanel,
  SystemHeaderMeta,
  type SystemTab,
  SystemTitleShell,
} from "@/app/(app)/(admin)/admin/system/components/overview-panel";
import { QueuesPanel } from "@/app/(app)/(admin)/admin/system/components/queues-panel";
import { SystemHealthSkeleton } from "@/app/(app)/(admin)/admin/system/components/system-skeleton";
import { PageHeaderActions } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import {
  Bug,
  Layers,
  RefreshCw,
  ScrollText,
  Server,
} from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { TabBar } from "@/components/ui/tab-bar";
import { useUrlState } from "@/hooks/use-url-state";
import { useSystemHealth } from "@/services/platform";

const PARAMS = ["tab"] as const;

function SystemContent() {
  const [params, setParams] = useUrlState(PARAMS);
  const { can } = useAdminPermissions();
  const canQueues = can("queues.read");
  const health = useSystemHealth();

  const tab: SystemTab =
    params.tab === "errors"
      ? "errors"
      : params.tab === "queues" && canQueues
        ? "queues"
        : "overview";

  const selectTab = (next: SystemTab) =>
    setParams({ tab: next === "overview" ? "" : next });

  const auditLink = (
    <Button size="sm" variant="outline" asChild>
      <Link href={"/admin/audit" as Route}>
        <ScrollText className="h-3.5 w-3.5" aria-hidden />
        Audit &amp; events
      </Link>
    </Button>
  );

  const headerActions = (
    <div className="flex items-center gap-2">
      {auditLink}
      <Button
        size="sm"
        variant="outline"
        loading={health.isFetching}
        onClick={() => void health.refetch()}
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Check again
      </Button>
    </div>
  );

  const tabItems = [
    {
      value: "overview" as const,
      label: "Overview",
      icon: <Server className="h-3.5 w-3.5" aria-hidden />,
      count: health.data ? health.data.alerts.length : undefined,
    },
    {
      value: "errors" as const,
      label: "Server errors",
      icon: <Bug className="h-3.5 w-3.5" aria-hidden />,
    },
    ...(canQueues
      ? [
          {
            value: "queues" as const,
            label: "Background queues",
            icon: <Layers className="h-3.5 w-3.5" aria-hidden />,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeaderActions>{headerActions}</PageHeaderActions>
      <SystemTitleShell
        meta={<SystemHeaderMeta data={health.data} />}
        actions={
          <div className="lg:hidden">
            {tab === "overview" ? auditLink : headerActions}
          </div>
        }
      />
      <TabBar
        label="System diagnostics"
        value={tab}
        onChange={selectTab}
        items={tabItems}
      />

      {tab === "overview" ? (
        <QueryState query={health} skeleton={<SystemHealthSkeleton />}>
          {(data) => (
            <OverviewPanel
              data={data}
              onRefresh={() => void health.refetch()}
              refreshing={health.isFetching}
              onSelectTab={selectTab}
            />
          )}
        </QueryState>
      ) : tab === "errors" ? (
        <ErrorsPanel />
      ) : (
        <QueuesPanel />
      )}
    </div>
  );
}

export default function SystemPage() {
  return (
    <RequirePermission permission="audit.read">
      <Suspense fallback={<SystemHealthSkeleton />}>
        <SystemContent />
      </Suspense>
    </RequirePermission>
  );
}
