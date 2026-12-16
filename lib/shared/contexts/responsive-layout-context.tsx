"use client";

/**
 * App-wide responsive layout state: screen-size class, sidebar/drawer state,
 * and slots for pages to inject header actions/breadcrumbs into the shared
 * layout chrome (including the CI Insights page-specific layout flags).
 */
import type React from "react";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";

// Breakpoints matching the wireframe requirements
const BREAKPOINTS = {
  mobile: 768, // Below 768px is mobile
  tablet: 1024, // 768px to 1024px is tablet
  desktop: 1024, // 1024px and above is desktop
} as const;

export type ScreenSize = "mobile" | "tablet" | "desktop";

interface ResponsiveLayoutContextType {
  // Screen size detection
  screenSize: ScreenSize;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;

  // Sidebar state management
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;

  // Actions
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  collapseSidebar: () => void;
  expandSidebar: () => void;
  toggleCollapse: () => void;

  // Mobile drawer state
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;

  // Dynamic header actions
  headerActions: React.ReactNode | null;
  setHeaderActions: (actions: React.ReactNode | null) => void;

  // Custom header breadcrumbs
  customBreadcrumbs: React.ReactNode | null;
  setCustomBreadcrumbs: (crumbs: React.ReactNode | null) => void;

  // CI Insights layout states
  ciTitle: string | null;
  setCiTitle: (title: string | null) => void;
  ciHistoryCollapsed: boolean;
  setCiHistoryCollapsed: (collapsed: boolean) => void;
  ciReportsCollapsed: boolean;
  setCiReportsCollapsed: (collapsed: boolean) => void;
  ciMobileHistoryOpen: boolean;
  setCiMobileHistoryOpen: (open: boolean) => void;
  ciMobileReportsOpen: boolean;
  setCiMobileReportsOpen: (open: boolean) => void;
}

const ResponsiveLayoutContext = createContext<
  ResponsiveLayoutContextType | undefined
>(undefined);

const HeaderActionsSetterContext = createContext<
  ((actions: React.ReactNode | null) => void) | undefined
>(undefined);

export function ResponsiveLayoutProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Lazy initializer reads window.innerWidth synchronously on client, avoiding the
  // "desktop flash then jump to mobile" race that appears after client-side sign-in.
  const [screenSize, setScreenSize] = useState<ScreenSize>(() => {
    if (typeof window === "undefined") return "desktop";
    const w = window.innerWidth;
    if (w < BREAKPOINTS.mobile) return "mobile";
    if (w < BREAKPOINTS.tablet) return "tablet";
    return "desktop";
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [headerActions, setHeaderActions] = useState<React.ReactNode | null>(
    null,
  );
  const [customBreadcrumbs, setCustomBreadcrumbs] =
    useState<React.ReactNode | null>(null);

  // CI Insights layout states
  const [ciTitle, setCiTitle] = useState<string | null>(null);
  const [ciHistoryCollapsed, setCiHistoryCollapsed] = useState(false);
  const [ciReportsCollapsed, setCiReportsCollapsed] = useState(false);
  const [ciMobileHistoryOpen, setCiMobileHistoryOpen] = useState(false);
  const [ciMobileReportsOpen, setCiMobileReportsOpen] = useState(false);

  // Screen size detection
  useEffect(() => {
    const updateScreenSize = () => {
      const width = window.innerWidth;
      if (width < BREAKPOINTS.mobile) {
        setScreenSize("mobile");
      } else if (width < BREAKPOINTS.tablet) {
        setScreenSize("tablet");
      } else {
        setScreenSize("desktop");
      }
    };

    updateScreenSize();
    window.addEventListener("resize", updateScreenSize);
    return () => window.removeEventListener("resize", updateScreenSize);
  }, []);

  // Auto-close drawer when switching to desktop
  useEffect(() => {
    if (screenSize === "desktop") {
      setIsDrawerOpen(false);
    }
  }, [screenSize]);

  // Computed values
  const isMobile = screenSize === "mobile";
  const isTablet = screenSize === "tablet";
  const isDesktop = screenSize === "desktop";

  // For mobile/tablet, sidebar is controlled by drawer state
  // For desktop, sidebar is always "open" but can be collapsed
  const sidebarOpen = isDesktop ? true : isDrawerOpen;

  // Actions for desktop sidebar
  const collapseSidebar = useCallback(() => {
    if (isDesktop) {
      setSidebarCollapsed(true);
    }
  }, [isDesktop]);

  const expandSidebar = useCallback(() => {
    if (isDesktop) {
      setSidebarCollapsed(false);
    }
  }, [isDesktop]);

  const toggleCollapse = useCallback(() => {
    if (isDesktop) {
      setSidebarCollapsed((prev) => !prev);
    }
  }, [isDesktop]);

  // Actions for mobile/tablet drawer
  const openDrawer = useCallback(() => {
    if (!isDesktop) {
      setIsDrawerOpen(true);
    }
  }, [isDesktop]);

  const closeDrawer = useCallback(() => {
    if (!isDesktop) {
      setIsDrawerOpen(false);
    }
  }, [isDesktop]);

  const toggleDrawer = useCallback(() => {
    if (!isDesktop) {
      setIsDrawerOpen((prev) => !prev);
    }
  }, [isDesktop]);

  // On mobile/tablet the sidebar exists only as a drawer; collapse controls
  // are desktop-only and are no-ops otherwise.

  // Legacy actions (for backward compatibility)
  const openSidebar = isDesktop ? expandSidebar : openDrawer;
  const closeSidebar = isDesktop ? collapseSidebar : closeDrawer;
  const toggleSidebar = isDesktop ? toggleCollapse : toggleDrawer;

  const value: ResponsiveLayoutContextType = {
    screenSize,
    isMobile,
    isTablet,
    isDesktop,
    sidebarOpen,
    sidebarCollapsed,
    openSidebar,
    closeSidebar,
    toggleSidebar,
    collapseSidebar,
    expandSidebar,
    toggleCollapse,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleDrawer,
    headerActions,
    setHeaderActions,
    customBreadcrumbs,
    setCustomBreadcrumbs,
    ciTitle,
    setCiTitle,
    ciHistoryCollapsed,
    setCiHistoryCollapsed,
    ciReportsCollapsed,
    setCiReportsCollapsed,
    ciMobileHistoryOpen,
    setCiMobileHistoryOpen,
    ciMobileReportsOpen,
    setCiMobileReportsOpen,
  };

  return (
    <HeaderActionsSetterContext.Provider value={setHeaderActions}>
      <ResponsiveLayoutContext.Provider value={value}>
        {children}
      </ResponsiveLayoutContext.Provider>
    </HeaderActionsSetterContext.Provider>
  );
}

/** Provides responsive state; throws outside a ResponsiveLayoutProvider. */
export function useResponsiveLayout() {
  const context = useContext(ResponsiveLayoutContext);
  if (context === undefined) {
    throw new Error(
      "useResponsiveLayout must be used within a ResponsiveLayoutProvider",
    );
  }
  return context;
}

/** Stable setter for header actions; does not subscribe to headerActions reads. */
export function useSetHeaderActions() {
  return useContext(HeaderActionsSetterContext);
}

/** Lets layouts outside the app shell (the settings view) host PageHeaderActions. */
export const HeaderActionsProvider = HeaderActionsSetterContext.Provider;
