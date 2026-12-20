import { describe, expect, it } from "@jest/globals";
import {
  canBrowseBeforeVerification,
  canBrowseCompanyRoute,
  canBrowseTalentRoute,
} from "@/lib/auth/routes";

describe("limited workspace access", () => {
  it("allows only the final verification stages", () => {
    expect(canBrowseBeforeVerification("KYC")).toBe(true);
    expect(canBrowseBeforeVerification("VERIFICATION")).toBe(true);
    expect(canBrowseBeforeVerification("BASIC_DETAILS")).toBe(false);
    expect(canBrowseBeforeVerification("COMPANY_PROFILE")).toBe(false);
    expect(canBrowseBeforeVerification("ROLE")).toBe(false);
  });
});

describe("talent browsing before setup is complete", () => {
  it.each(["BASIC_DETAILS", "CREATOR", "RATES"] as const)(
    "limits %s to browsing",
    (step) => {
      expect(canBrowseTalentRoute(step, "/home/opportunities")).toBe(true);
      expect(canBrowseTalentRoute(step, "/home/listing/123")).toBe(true);
      expect(canBrowseTalentRoute(step, "/home/applications")).toBe(false);
      expect(canBrowseTalentRoute(step, "/home/chat")).toBe(false);
    },
  );
  it("retains workspace access after profile setup", () => {
    expect(canBrowseTalentRoute("KYC", "/home")).toBe(true);
    expect(canBrowseTalentRoute("DONE", "/home/chat")).toBe(true);
  });
});

describe("company browsing before setup is complete", () => {
  it.each(["COMPANY_PROFILE", "WORK_EMAIL"] as const)(
    "limits %s to workspace overview, talent discovery, and support",
    (step) => {
      expect(canBrowseCompanyRoute(step, "/company")).toBe(true);
      expect(canBrowseCompanyRoute(step, "/company/talent")).toBe(true);
      expect(canBrowseCompanyRoute(step, "/company/support")).toBe(true);
      expect(canBrowseCompanyRoute(step, "/company/wallet")).toBe(false);
      expect(canBrowseCompanyRoute(step, "/company/listings")).toBe(false);
    },
  );
  it("allows full workspace navigation during VERIFICATION and DONE", () => {
    expect(canBrowseCompanyRoute("VERIFICATION", "/company/wallet")).toBe(true);
    expect(canBrowseCompanyRoute("DONE", "/company/listings")).toBe(true);
  });
});
