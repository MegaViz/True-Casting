import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";

const totpSetup = jest.fn(async () => ({
  secret: "JBSWY3DPEHPK3PXP",
  otpauthUri: "otpauth://totp/True%20Casting:asha?secret=JBSWY3DPEHPK3PXP",
}));

jest.mock("@/components/common/auth/reauth-dialog", () => ({
  useReauth: () => ({ run: (action: () => unknown) => action() }),
}));
jest.mock("@/services/auth", () => ({ authRequests: { totpSetup } }));

import { TwoFactorSetup } from "@/components/common/auth/two-factor-setup";

describe("TwoFactorSetup (authenticator)", () => {
  it("shows the QR code for the setup key once the lazy QR library loads", async () => {
    render(<TwoFactorSetup method="TOTP" onDone={() => {}} />);

    const qr = await screen.findByRole("img", {
      name: "QR code for your authenticator app",
    });
    expect(qr.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    expect(totpSetup).toHaveBeenCalledTimes(1);
  });
});
