import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";

const mutate = jest.fn();

jest.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "m1",
      accountType: "COMPANY",
      firstName: "",
      lastName: "",
      phone: "+919999999992",
      locale: "en",
    },
  }),
}));

jest.mock("@/services/account", () => ({
  useUpdateMe: () => ({ mutate, isPending: false }),
  useMe: () => ({ data: undefined }),
  useSessions: () => ({ data: { items: [] }, isLoading: false }),
  useRevokeSession: () => ({ mutateAsync: jest.fn() }),
  useNotificationPreferences: () => ({ data: { items: [] }, isLoading: false }),
  useSaveNotificationPreferences: () => ({
    mutateAsync: jest.fn(),
    isPending: false,
  }),
  useRecordConsent: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useRequestDeletion: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useCancelDeletion: () => ({ mutate: jest.fn(), isPending: false }),
  useRequestExport: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock("@/services/talent-me", () => ({
  useTalentMe: () => ({ data: undefined }),
  useSaveAvailability: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock("@/services/company", () => ({
  useCompany: () => ({
    data: { representativeName: "Rahul Varma" },
  }),
}));

jest.mock("@/components/common/auth/reauth-dialog", () => ({
  useReauth: () => ({ run: (fn: () => unknown) => fn() }),
}));

import { AccountSection } from "@/components/common/account-settings";

describe("AccountSection", () => {
  it("prefills first and last name from company representative when member names are empty", () => {
    render(<AccountSection />);

    expect(screen.getByLabelText(/First name/)).toHaveValue("Rahul");
    expect(screen.getByLabelText(/Last name/)).toHaveValue("Varma");
  });
});
