import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared inset workspace geometry for organization and client sessions. */
export function WorkspaceShell({
  sidebar,
  collapsed = false,
  bottomBar = false,
  children,
}: {
  sidebar: ReactNode;
  collapsed?: boolean;
  /** Reserve a 36px full-width bottom bar (logo menu left, assistant right) on desktop. */
  bottomBar?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-bottom-bar={bottomBar ? "true" : undefined}
      className="group/shell relative h-dvh overflow-hidden bg-sidebar text-foreground"
    >
      {sidebar}
      <div
        className={cn(
          "flex h-dvh flex-col p-1 transition-[padding] duration-200 ease-out motion-reduce:transition-none",
          collapsed ? "lg:pl-16" : "lg:pl-64",
          bottomBar && "lg:pb-9",
        )}
      >
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-background app-panel dark:border-white/[0.06]">
          {children}
        </div>
      </div>
    </div>
  );
}
