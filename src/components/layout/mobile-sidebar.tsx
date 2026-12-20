"use client";

/**
 * Mobile drawer navigation from the shell config. Arranged by frequency of
 * real-world use (primary workspace -> account/support -> compact resources)
 * in a single scrollable container with a compact account, theme and sign-out
 * footer so every option remains reachable on any mobile screen height.
 */
import { usePathname } from "next/navigation";
import {
  isNavActive,
  resolveDisplayName,
  useShellConfig,
} from "@/components/layout/shell-config";
import { VerifiedTick } from "@/components/shared/verified-tick";
import {
  BookOpen,
  FileText,
  Globe,
  HelpCircle,
  LogOut,
} from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { SmartLink } from "@/components/ui/progress-link";
import { ThemeSegmentedControl } from "@/components/ui/theme-segmented-control";
import { useAuth } from "@/lib/auth-context";
import { useResponsiveLayout } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

const resourceItems = [
  { title: "FAQ", href: "/faq", icon: BookOpen },
  { title: "Contact us", href: "/contact", icon: HelpCircle },
  { title: "Privacy", href: "/privacy", icon: FileText },
  { title: "Public site", href: "/", icon: Globe },
];

interface MobileSidebarProps {
  className?: string;
  onNavigate?: () => void;
}

export function MobileSidebar({ className, onNavigate }: MobileSidebarProps) {
  const pathname = usePathname();
  const { closeDrawer } = useResponsiveLayout();
  const { user } = useAuth();
  const {
    groups,
    settingsHref,
    supportHref,
    supportBadge,
    surfaceLabel,
    profileName,
    profileVerified,
    avatarUrl,
    sidebarFooter,
    onSignOut,
  } = useShellConfig();

  const handleNavigation = () => {
    closeDrawer();
    onNavigate?.();
  };

  const displayName = resolveDisplayName(user, profileName);

  const itemClass = (active: boolean) =>
    cn(
      "relative flex w-full items-center gap-3 px-3 min-h-[44px] py-2 rounded-lg text-sm select-none transition-colors duration-150",
      active
        ? "border-l-[3px] border-brand bg-accent-soft text-accent-text font-semibold"
        : "text-muted-foreground font-medium hover:text-foreground hover:bg-sidebar-accent",
    );

  return (
    <div
      className={cn(
        "flex flex-col min-h-full overflow-y-auto overscroll-contain sidebar-scrollbar",
        className,
      )}
    >
      <nav aria-label="Workspace" className="px-3 py-3 space-y-5">
        {groups.map((group, groupIndex) => (
          <div key={group.label ?? groupIndex}>
            {group.label && (
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/75">
                {group.label}
              </div>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isNavActive(pathname, item);
                const Icon = item.icon;
                return (
                  <SmartLink
                    key={item.href}
                    href={item.href}
                    onClick={handleNavigation}
                    className={itemClass(active)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon className="h-[18px] w-[18px] flex-shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    {!!item.badge && (
                      <span className="ml-auto rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand-foreground tabular-nums">
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </SmartLink>
                );
              })}
            </div>
          </div>
        ))}

        <div>
          <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/75">
            Resources
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {supportHref && (
              <SmartLink
                href={supportHref}
                onClick={handleNavigation}
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/30 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground sm:min-h-[40px]"
              >
                <HelpCircle className="h-3.5 w-3.5 flex-shrink-0" />
                <span className="truncate flex-1">Support</span>
                {!!supportBadge && (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand-foreground tabular-nums">
                    {supportBadge > 99 ? "99+" : supportBadge}
                  </span>
                )}
              </SmartLink>
            )}
            {resourceItems.map((item) => (
              <SmartLink
                key={item.title}
                href={item.href}
                onClick={handleNavigation}
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/30 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground sm:min-h-[40px]"
              >
                <item.icon className="h-3.5 w-3.5 flex-shrink-0" />
                <span className="truncate">{item.title}</span>
              </SmartLink>
            ))}
          </div>
        </div>
      </nav>

      {sidebarFooter && (
        // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: closes the drawer after a link inside is followed
        <div className="px-3 pb-3" onClick={handleNavigation}>
          {sidebarFooter}
        </div>
      )}

      <div className="mt-auto border-t border-sidebar-border bg-sidebar px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] space-y-2.5">
        <SmartLink
          href={settingsHref}
          onClick={handleNavigation}
          className="flex items-center gap-2.5 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/30 px-2.5 py-2 transition-colors hover:bg-sidebar-accent"
        >
          <NameAvatar
            name={displayName || surfaceLabel}
            src={avatarUrl ?? undefined}
            size="sm"
            role={user?.role}
          />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[13px] font-medium text-foreground">
              <span className="truncate">{displayName || surfaceLabel}</span>
              {profileVerified && <VerifiedTick className="text-[13px]" />}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {user?.email ?? user?.phone} · {surfaceLabel}
            </p>
          </div>
        </SmartLink>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/20 px-3 py-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Theme
          </span>
          <ThemeSegmentedControl />
        </div>

        <button
          type="button"
          onClick={() => {
            handleNavigation();
            onSignOut();
          }}
          className="flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="h-[18px] w-[18px] flex-shrink-0" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}
