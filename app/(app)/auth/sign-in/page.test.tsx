import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/auth/sign-in",
}));

jest.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    applySession: jest.fn(),
    signInWithPassword: jest.fn(),
    endReason: null,
    signOut: jest.fn(),
  }),
}));

jest.mock("@/lib/api/catalog", () => ({
  useAppConfig: () => ({ data: { featureFlags: { phoneLogin: true } } }),
}));

jest.mock("@/components/features/auth/google-button", () => ({
  GoogleButton: () => null,
}));

jest.mock("@/components/ui/theme-toggle", () => ({
  ModeToggle: () => null,
}));

import SignInPage from "./page";

describe("SignInPage", () => {
  it("provides a dedicated company sign-up link", () => {
    render(<SignInPage />);

    const companyLinks = screen.getAllByRole("link", {
      name: /sign up as a company|company sign up/i,
    });
    expect(companyLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of companyLinks) {
      expect(link).toHaveAttribute("href", "/auth/signup?role=company");
    }
  });
});
