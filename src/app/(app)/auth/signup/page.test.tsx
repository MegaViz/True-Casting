import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api/errors";

const requestOtp = jest.fn(async () => ({ resendAfter: 30, expiresIn: 300 }));
const verifyOtp = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams("role=talent"),
  usePathname: () => "/auth/signup",
}));

jest.mock("@/services/auth", () => ({
  authRequests: { requestOtp, verifyOtp },
  isMfaChallenge: () => false,
}));

jest.mock("@/services/account", () => ({
  accountRequests: { updateMe: jest.fn(async () => ({ user: {} })) },
}));

jest.mock("@/services/company", () => ({
  useCompany: () => ({ data: undefined }),
}));

jest.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: null, loading: false, applySession: jest.fn() }),
}));

jest.mock("@/app/(app)/auth/utils/phone-otp", () => ({
  DEV_OTP_CODE: "",
  normalizePhone: (p: string) => `+91${p}`,
  consentVersions: async () => ({ termsVersion: "1", privacyVersion: "1" }),
}));

jest.mock("@/lib/bff-api-client", () => ({
  getDeviceId: () => "dev-1234",
}));

jest.mock("@/components/common/auth/google-button", () => ({
  GoogleButton: () => null,
}));

jest.mock("@/components/ui/theme-toggle", () => ({
  ModeToggle: () => null,
}));

import SignUpPage from "./page";

describe("SignUpPage", () => {
  beforeEach(() => {
    requestOtp.mockClear();
    verifyOtp.mockReset();
  });

  it("shows invalid talent email once inline and blocks sending OTP", async () => {
    const user = userEvent.setup();
    render(<SignUpPage />);

    await user.type(screen.getByLabelText(/Email address/), "notanemail");
    await user.type(screen.getByLabelText(/Mobile number/), "9999999991");
    await user.click(screen.getByRole("button", { name: "Send code" }));

    expect(screen.getAllByText(/Enter a valid email address/i)).toHaveLength(1);
    expect(requestOtp).not.toHaveBeenCalled();
  });

  it("shows an already-registered error with a sign-in link when OTP verification returns ALREADY_REGISTERED", async () => {
    verifyOtp.mockRejectedValueOnce(
      new ApiError(409, {
        code: "ALREADY_REGISTERED",
        message: "Already registered",
      }),
    );
    const user = userEvent.setup();
    render(<SignUpPage />);

    await user.type(screen.getByLabelText(/Mobile number/), "9999999991");
    await user.click(screen.getByRole("button", { name: "Send code" }));

    const firstOtp = await screen.findByLabelText("Digit 1");
    await user.click(firstOtp);
    await user.paste("123456");

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Continue/ }));

    expect(verifyOtp).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/This mobile number is already registered/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Sign in instead" }),
    ).toHaveAttribute("href", "/auth/sign-in");
  });
});
