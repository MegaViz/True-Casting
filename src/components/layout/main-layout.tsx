"use client";

/**
 * App shell entry point: picks DesktopLayout or MobileLayout from the
 * responsive context and keeps both inside ResponsiveLayoutProvider.
 */
import { useMemo, useState } from "react";
import { SignOutConfirmDialog } from "@/components/common/sign-out-confirm-dialog";
import { DesktopLayout } from "@/components/layout/desktop-layout";
import { MobileLayout } from "@/components/layout/mobile-layout";
import {
  type ShellConfig,
  ShellConfigProvider,
} from "@/components/layout/shell-config";
import {
  ResponsiveLayoutProvider,
  useResponsiveLayout,
} from "@/providers/responsive-layout-context";

interface MainLayoutProps {
  children: React.ReactNode;
  className?: string;
}

function MainLayoutContent({ children, className }: MainLayoutProps) {
  const { isDesktop } = useResponsiveLayout();

  const content = (
    <div className="flex h-full min-h-0 w-full flex-col">{children}</div>
  );

  // Render the appropriate layout based on screen size
  if (isDesktop) {
    return <DesktopLayout className={className}>{content}</DesktopLayout>;
  }

  return <MobileLayout className={className}>{content}</MobileLayout>;
}

export function MainLayout({
  children,
  className,
  config,
}: MainLayoutProps & { config: ShellConfig }) {
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const shellConfig = useMemo<ShellConfig>(
    () => ({
      ...config,
      onSignOut: () => setConfirmSignOut(true),
    }),
    [config],
  );

  return (
    <ShellConfigProvider value={shellConfig}>
      <ResponsiveLayoutProvider>
        <MainLayoutContent className={className}>{children}</MainLayoutContent>
        <SignOutConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          onConfirm={config.onSignOut}
        />
      </ResponsiveLayoutProvider>
    </ShellConfigProvider>
  );
}
