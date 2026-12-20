import { describe, expect, it } from "@jest/globals";
import { termMatches } from "@/app/(app)/(admin)/admin/(settings)/offensive-terms/utils/terms";
import { changedKeys } from "@/app/(app)/(admin)/admin/audit/utils/audit";
import { homeFor } from "@/lib/auth/routes";
import { planParts, validateFile } from "@/lib/upload/uploader";
import { webPathForDeepLink } from "@/services/notifications";

describe("homeFor", () => {
  const base = {
    role: "member" as const,
    accountType: "COMPANY" as const,
    onboardingStep: "DONE" as const,
    mfaEnabled: false,
  };

  it("sends staff to the admin panel", () => {
    expect(homeFor({ ...base, role: "Support" })).toBe("/admin");
    expect(homeFor({ ...base, role: "Admin" }, "/admin/users")).toBe(
      "/admin/users",
    );
  });

  it("keeps companies in onboarding until profile and email are done", () => {
    expect(homeFor({ ...base, onboardingStep: "WORK_EMAIL" })).toBe(
      "/company/onboarding",
    );
    expect(homeFor(base, "/company/listings")).toBe("/company/listings");
    expect(homeFor(base, "//evil.example")).toBe("/company");
  });

  it("sends talent to profile setup, then their member area", () => {
    const talent = { ...base, accountType: "TALENT" as const };
    expect(homeFor({ ...talent, onboardingStep: "BASIC_DETAILS" })).toBe(
      "/home/onboarding",
    );
    expect(homeFor(talent)).toBe("/home");
    expect(homeFor(talent, "/home/applications")).toBe("/home/applications");
  });
});

describe("webPathForDeepLink", () => {
  it("maps app links to member routes for talent", () => {
    expect(webPathForDeepLink("truecasting://chat/t1", "member")).toBe(
      "/home/chat/t1",
    );
    expect(webPathForDeepLink("truecasting://applications/a1", "member")).toBe(
      "/home/applications/a1",
    );
  });

  it("maps app links to portal routes", () => {
    expect(webPathForDeepLink("truecasting://chat/t1")).toBe(
      "/company/chat/t1",
    );
    expect(webPathForDeepLink("truecasting://credits")).toBe("/company/wallet");
    expect(webPathForDeepLink("https://elsewhere")).toBe("/company");
    expect(webPathForDeepLink("https://elsewhere", "member")).toBe("/home");
    expect(webPathForDeepLink(null, "admin")).toBe("/admin");
  });
});

describe("termMatches", () => {
  it("supports word, substring and regex modes", () => {
    expect(termMatches({ term: "scam", match: "WORD" }, "a scam!")).toBe(true);
    expect(termMatches({ term: "scam", match: "WORD" }, "scampi")).toBe(false);
    expect(termMatches({ term: "scam", match: "SUBSTRING" }, "scampi")).toBe(
      true,
    );
    expect(termMatches({ term: "fr[e3]e", match: "REGEX" }, "FR3E")).toBe(true);
    expect(termMatches({ term: "(", match: "REGEX" }, "x")).toBe(false);
  });
});

describe("changedKeys", () => {
  it("lists fields that differ", () => {
    expect(changedKeys({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 })).toEqual([
      "b",
      "c",
    ]);
    expect(changedKeys(null, { a: 1 })).toEqual(["a"]);
  });
});

describe("uploads", () => {
  it("splits a file into fixed-size parts", () => {
    expect(planParts(20, 8)).toEqual([
      { partNumber: 1, start: 0, end: 8 },
      { partNumber: 2, start: 8, end: 16 },
      { partNumber: 3, start: 16, end: 20 },
    ]);
  });

  it("mirrors the media policy", () => {
    const limit = {
      mimeTypes: ["image/jpeg"],
      maxBytes: 1000,
      maxDurationSeconds: null,
    };
    expect(validateFile({ type: "image/jpeg", size: 10 }, limit)).toBeNull();
    expect(validateFile({ type: "image/png", size: 10 }, limit)).toMatch(
      /type/,
    );
    expect(validateFile({ type: "image/jpeg", size: 2000 }, limit)).toMatch(
      /large/,
    );
    expect(validateFile({ type: "image/jpeg", size: 0 }, limit)).toMatch(
      /empty/,
    );
  });
});
