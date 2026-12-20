import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("@/components/common/brand-logo", () => ({
  BrandLogo: () => <span>True Casting</span>,
}));

jest.mock("@/components/ui/theme-toggle", () => ({
  ModeToggle: () => <button type="button">Theme</button>,
}));

import { OnboardingLayout } from "@/components/common/auth/onboarding-layout";

const STEPS = [
  { id: "basic", label: "Basic details" },
  { id: "roles", label: "What do you do?" },
  { id: "open-to", label: "What are you open to?" },
  { id: "rates", label: "My rates" },
  { id: "kyc", label: "ID verification" },
] as const;

describe("OnboardingLayout", () => {
  it("keeps step labels inline beside their step badge without flex-wrap", () => {
    render(
      <OnboardingLayout steps={STEPS} current="basic">
        <div>Step content</div>
      </OnboardingLayout>,
    );

    const list = screen.getByRole("list", { name: "Setup steps" });
    const items = list.querySelectorAll("li");
    expect(items).toHaveLength(STEPS.length);

    for (const [i, item] of items.entries()) {
      expect(item).toHaveClass("flex", "items-center");
      expect(item).not.toHaveClass("flex-wrap");

      const label = screen.getByText(STEPS[i].label);
      expect(label).toHaveClass("min-w-0");
      expect(item).toContainElement(label);
    }
  });
});
