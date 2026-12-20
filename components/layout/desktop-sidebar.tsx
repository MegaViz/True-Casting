"use client";

/**
 * Fixed desktop navigation sidebar, mirroring the product workspace shell:
 * brand menu (resources, settings, theme), navigation, and a bottom account
 * profile card with avatar, name, email, and sign-out menu.
 */
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { m, useReducedMotion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import {
  isNavActive,
  resolveDisplayName,
  useShellConfig,
} from "@/components/layout/shell-config";
import { BrandLogo } from "@/components/shared/brand-logo";
import { NotificationBell } from "@/components/shared/notification-bell";
import { VerifiedTick } from "@/components/shared/verified-tick";
import {
  BookOpen,
  ChevronDown,
  ChevronsUpDown,
  FileText,
  Globe,
  HelpCircle,
  LogOut,
  type LucideIcon,
  Monitor,
  Moon,
  Settings,
  Sun,
} from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { SmartLink } from "@/components/ui/progress-link";
import { project } from "@/config/project";
import { useAuth } from "@/lib/auth-context";
import { useResponsiveLayout } from "@/lib/shared/contexts/responsive-layout-context";
import { useThemeTransition } from "@/lib/shared/hooks/use-theme-transition";
import { cn } from "@/lib/utils";

/**
 * Sidebar nav link with a shared sliding active indicator: one motion element
 * (layoutId) springs between items on navigation instead of an instant swap.
 */
function SidebarNavLink({
  href,
  title,
  active,
  collapsed,
  icon: Icon,
  label,
  badge,
}: {
  href: string;
  title: string;
  active: boolean;
  collapsed: boolean;
  icon: LucideIcon;
  label: string;
  badge?: number;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <SmartLink
      href={href}
      title={title}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "relative rounded-lg text-sm transition-colors duration-150 ease-out group select-none",
        collapsed
          ? "flex items-center justify-center h-9 w-9 mx-auto p-0"
          : "flex items-center gap-3 px-3 h-10",
        active
          ? "text-accent-text font-semibold"
          : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent font-medium",
      )}
    >
      {active && (
        <m.span
          layoutId="desktop-sidebar-active"
          aria-hidden
          className={cn(
            "absolute inset-0 rounded-lg bg-accent-soft",
            !collapsed && "border-l-[3px] border-brand",
          )}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 500, damping: 40 }
          }
        />
      )}
      <Icon
        className={cn(
          "relative z-10 h-[18px] w-[18px] flex-shrink-0 transition-colors duration-150",
          active
            ? "text-accent-text"
            : "text-muted-foreground group-hover:text-foreground",
        )}
      />
      {!collapsed && (
        <span className="relative z-10 truncate tracking-tight">{label}</span>
      )}
      {!!badge && (
        <span
          className={cn(
            "relative z-10 rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-4 text-brand-foreground tabular-nums",
            collapsed ? "absolute -right-1 -top-1" : "ml-auto",
          )}
        >
          {badge > 99 ? "99+" : badge}
          <span className="sr-only"> new</span>
        </span>
      )}
    </SmartLink>
  );
}

const MENU_ITEM =
  "flex items-center gap-2.5 rounded-sm px-3 py-2 text-[13px] cursor-pointer outline-none transition-colors hover:bg-muted focus:bg-muted dark:hover:bg-white/10 dark:focus:bg-white/10";

const DOCK_MENU_ITEM =
  "flex items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-[13px] cursor-pointer outline-none transition-colors hover:bg-muted focus:bg-muted data-[highlighted]:bg-muted";

const resourceItems = [
  { title: "FAQ", href: "/faq", icon: BookOpen },
  { title: "Contact us", href: "/contact", icon: HelpCircle },
  { title: "Privacy", href: "/privacy", icon: FileText },
];

const themeOptions = [
  { value: "system", icon: Monitor, label: "System" },
  { value: "light", icon: Sun, label: "Light" },
  { value: "dark", icon: Moon, label: "Dark" },
];

/** Top-left brand button: help, resources, settings and theme. */
function BrandMenu({ collapsed }: { collapsed: boolean }) {
  const {
    brandTitle,
    brandSubtitle,
    settingsHref,
    settingsLabel,
    supportHref,
    supportBadge,
  } = useShellConfig();
  const { theme, setTheme } = useThemeTransition();
  const [themeReady, setThemeReady] = React.useState(false);
  React.useEffect(() => setThemeReady(true), []);
  const menuTitle = brandTitle?.trim() || project.name;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center rounded-md hover:bg-sidebar-accent data-[state=open]:bg-selected focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer group min-w-0 gap-2 px-1.5 relative",
            brandTitle && !collapsed ? "h-10 flex-1" : "h-9",
          )}
          title={menuTitle}
          aria-label={`${menuTitle} menu`}
        >
          {brandTitle ? (
            <>
              <BrandLogo mark height={23} alt="" tone="dark" />
              {!collapsed && (
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate font-display text-[15px] font-bold tracking-[-0.025em] leading-tight text-[#F7F3EF]">
                    {brandTitle}
                  </p>
                  {brandSubtitle && (
                    <p className="truncate text-[11px] leading-tight text-muted-foreground">
                      {brandSubtitle}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <BrandLogo mark={collapsed} height={23} alt="" tone="dark" />
          )}
          {!collapsed && (
            <ChevronDown className="mr-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-[100] w-64 dropdown-pop rounded-lg border border-border bg-popover/95 p-1.5 text-popover-foreground shadow-lg"
        >
          {brandTitle && (
            <>
              <div className="flex items-center gap-2.5 px-2.5 py-2">
                <BrandLogo mark height={22} alt="" tone="auto" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold leading-tight text-foreground">
                    {brandTitle}
                  </p>
                  {brandSubtitle && (
                    <p className="truncate text-[11px] leading-tight text-muted-foreground">
                      {brandSubtitle}
                    </p>
                  )}
                </div>
              </div>
              <DropdownMenu.Separator className="my-1 h-px bg-border/60" />
            </>
          )}
          {resourceItems.map((item) => (
            <DropdownMenu.Item key={item.title} asChild>
              <SmartLink href={item.href} className={DOCK_MENU_ITEM}>
                <item.icon className="h-4 w-4 text-muted-foreground" />
                <span>{item.title}</span>
              </SmartLink>
            </DropdownMenu.Item>
          ))}
          {supportHref && (
            <DropdownMenu.Item asChild>
              <SmartLink href={supportHref} className={DOCK_MENU_ITEM}>
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">Support</span>
                {!!supportBadge && (
                  <span className="rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-4 text-brand-foreground tabular-nums">
                    {supportBadge > 99 ? "99+" : supportBadge}
                  </span>
                )}
              </SmartLink>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild>
            <SmartLink href={settingsHref} className={DOCK_MENU_ITEM}>
              <Settings className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1">{settingsLabel ?? "Settings"}</span>
            </SmartLink>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1.5 h-px bg-border/60" />
          <div className="flex items-center justify-between px-2.5 py-1">
            <span className="text-[11px] font-semibold text-muted-foreground/70">
              Theme
            </span>
            <div className="flex items-center gap-0.5 rounded-full border border-border bg-muted p-0.5">
              {themeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  onClick={(e) => setTheme(opt.value, e)}
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full transition-colors",
                    themeReady && theme === opt.value
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <opt.icon className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Bottom-left signed-in profile card and account menu. */
function AccountProfileMenu({ collapsed }: { collapsed: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const {
    settingsHref,
    settingsLabel,
    surfaceLabel,
    profileName,
    profileVerified,
    avatarUrl,
    onSignOut,
  } = useShellConfig();

  const displayName = resolveDisplayName(user, profileName);
  const contactLine = user?.email ?? user?.phone ?? "";

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center rounded-md transition-colors cursor-pointer hover:bg-sidebar-accent data-[state=open]:bg-selected focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed
              ? "mx-auto h-9 w-9 justify-center p-0"
              : "w-full gap-2.5 px-2 py-1.5 text-left",
          )}
          title={collapsed ? displayName || "Account menu" : undefined}
          aria-label="Account menu"
        >
          <NameAvatar
            name={displayName || surfaceLabel}
            src={avatarUrl ?? undefined}
            size="sm"
            role={user?.role}
            className="shrink-0"
          />
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[13px] font-medium leading-tight text-foreground">
                  <span className="truncate">
                    {displayName || surfaceLabel}
                  </span>
                  {profileVerified && <VerifiedTick className="text-[13px]" />}
                </div>
                {contactLine && (
                  <div className="truncate text-[11px] leading-tight text-muted-foreground">
                    {contactLine}
                  </div>
                )}
              </div>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="w-60 rounded-lg border border-border bg-popover/95 p-1.5 text-popover-foreground shadow-xl dropdown-pop z-[100]"
          side="top"
          sideOffset={8}
          align="start"
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2 mb-1 border-b border-border/50">
            <NameAvatar
              name={displayName || surfaceLabel}
              src={avatarUrl ?? undefined}
              size="sm"
              role={user?.role}
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 font-medium text-sm">
                <span className="truncate">{displayName || surfaceLabel}</span>
                {profileVerified && <VerifiedTick />}
              </div>
              {contactLine && (
                <div className="text-xs text-muted-foreground truncate">
                  {contactLine}
                </div>
              )}
              <span className="text-[11px] font-medium mt-0.5 inline-block text-muted-foreground">
                {surfaceLabel}
                {user?.role && user.role !== "member" ? ` · ${user.role}` : ""}
              </span>
            </div>
          </div>
          <DropdownMenu.Item asChild>
            <SmartLink href={settingsHref} className={MENU_ITEM}>
              <Settings className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1">{settingsLabel ?? "Settings"}</span>
            </SmartLink>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={MENU_ITEM}
            onSelect={() => router.push("/")}
          >
            <Globe className="h-4 w-4 text-muted-foreground" />
            <span>Public site</span>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border/60" />
          <DropdownMenu.Item
            className={cn(
              MENU_ITEM,
              "text-destructive hover:bg-destructive/10 focus:bg-destructive/10 dark:hover:bg-destructive/15 dark:focus:bg-destructive/15",
            )}
            onSelect={onSignOut}
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function DesktopSidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed } = useResponsiveLayout();
  const { groups, sidebarFooter, notificationArea } = useShellConfig();

  return (
    <aside
      data-app-sidebar
      className={cn(
        "fixed inset-y-0 left-0 z-50 bg-transparent flex flex-col overflow-visible motion-safe:transition-[width] motion-safe:duration-[380ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
        sidebarCollapsed ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex items-center flex-shrink-0",
          sidebarCollapsed
            ? "flex-col justify-center gap-2 px-2 py-2.5"
            : "h-14 justify-between gap-2 px-4",
        )}
      >
        <BrandMenu collapsed={sidebarCollapsed} />
        {notificationArea && (
          <NotificationBell area={notificationArea} align="start" />
        )}
      </div>

      <nav
        aria-label="Workspace"
        className={cn(
          "flex-1 overflow-y-auto py-3 px-3 sidebar-scrollbar",
          sidebarCollapsed ? "space-y-3" : "space-y-5",
        )}
      >
        {groups.map((group, index) => (
          <div key={group.label ?? index} className="space-y-1">
            {group.label && !sidebarCollapsed && (
              <div className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/75">
                {group.label}
              </div>
            )}
            {group.items.map((item) => (
              <SidebarNavLink
                key={item.href}
                href={item.href}
                title={item.name}
                label={item.name}
                icon={item.icon}
                badge={item.badge}
                active={isNavActive(pathname, item)}
                collapsed={sidebarCollapsed}
              />
            ))}
          </div>
        ))}
      </nav>

      {sidebarFooter && !sidebarCollapsed && (
        <div className="flex-shrink-0 p-2">{sidebarFooter}</div>
      )}
      <div className="flex-shrink-0 border-t border-sidebar-border/60 p-2">
        <AccountProfileMenu collapsed={sidebarCollapsed} />
      </div>
    </aside>
  );
}
