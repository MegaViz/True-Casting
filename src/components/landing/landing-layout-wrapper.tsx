/**
 * Landing page scroll container: a fixed viewport with its own inner scroller
 * (#landing-scroll-container).
 */
import type React from "react";

interface LandingLayoutWrapperProps {
  children: React.ReactNode;
}

export function LandingLayoutWrapper({ children }: LandingLayoutWrapperProps) {
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden selection:bg-brand/30">
      <div
        id="landing-scroll-container"
        className="flex-1 bg-background text-foreground overflow-y-auto overflow-x-hidden relative flex flex-col"
      >
        {children}
      </div>
    </div>
  );
}
