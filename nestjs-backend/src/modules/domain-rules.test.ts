/** Status machines, policies and onboarding rules (pure functions). */
import {
  APPLICATION_TRANSITIONS,
  canApply,
  isPaidWork,
  roleFits,
} from "./applications/applications.transitions";
import {
  computeCompanyOnboarding,
  isFreemail,
} from "./company/company.onboarding";
import {
  canTransition,
  LISTING_TRANSITIONS,
  type ListingForValidation,
  submitProblems,
} from "./listings/listings.rules";
import {
  bucketFor,
  canUpload,
  MEDIA_POLICIES,
  sniffMatches,
} from "./media/media.policy";
import {
  ageOn,
  completeness,
  computeTalentOnboarding,
  type TalentOnboardingState,
} from "./talent/talent.onboarding";
import {
  canCompanyView,
  followerTier,
  nextVisibility,
} from "./talent/talent.policy";

describe("listing transitions", () => {
  test("only the documented moves are allowed", () => {
    expect(canTransition("submit", "DRAFT")).toBe(true);
    expect(canTransition("submit", "REJECTED")).toBe(true);
    expect(canTransition("submit", "LIVE")).toBe(false);
    expect(canTransition("approve", "UNDER_REVIEW")).toBe(true);
    expect(canTransition("approve", "DRAFT")).toBe(false);
    expect(canTransition("close", "LIVE")).toBe(true);
    expect(canTransition("close", "CLOSED")).toBe(false);
    expect(canTransition("complete", "CLOSED")).toBe(true);
    expect(canTransition("remove", "COMPLETED")).toBe(false);
    expect(LISTING_TRANSITIONS.reject.to).toBe("REJECTED");
  });
});

const baseListing = (
  overrides: Partial<ListingForValidation> = {},
): ListingForValidation => ({
  type: "COLLAB",
  title: "Summer skincare launch",
  description: "We need creators for a two-week skincare launch campaign.",
  categoryCodes: ["INFLUENCER"],
  languageCodes: ["te"],
  cityIds: [1],
  isRemote: false,
  platforms: ["INSTAGRAM"],
  compensationType: "PAID",
  budgetMinPaise: 1_000_000n,
  budgetMaxPaise: 2_000_000n,
  barterDetails: null,
  barterValuePaise: null,
  affiliateTerms: null,
  reimbursementCapPaise: null,
  deliverables: [{ kind: "IG_REEL", count: 1 }],
  applyBy: new Date(Date.now() + 7 * 86_400_000),
  shootStart: null,
  shootEnd: null,
  sceneDisclosureConfirmed: false,
  projectType: null,
  roles: [],
  ...overrides,
});

describe("listing submit validation", () => {
  test("a complete paid collab passes", () => {
    expect(submitProblems(baseListing())).toEqual({});
  });

  test("type-specific compensation fields are required", () => {
    expect(
      submitProblems(baseListing({ budgetMaxPaise: null })),
    ).toHaveProperty("budget");
    expect(
      submitProblems(baseListing({ compensationType: "BARTER" })),
    ).toHaveProperty("barter");
    expect(
      submitProblems(baseListing({ compensationType: "AFFILIATE" })),
    ).toHaveProperty("affiliateTerms");
    expect(
      submitProblems(baseListing({ compensationType: "REIMBURSEMENT" })),
    ).toHaveProperty("reimbursementCap");
    expect(
      submitProblems(baseListing({ compensationType: "UNPAID" })),
    ).toHaveProperty("compensationType");
    expect(submitProblems(baseListing({ platforms: [] }))).toHaveProperty(
      "platforms",
    );
    expect(submitProblems(baseListing({ deliverables: [] }))).toHaveProperty(
      "deliverables",
    );
  });

  test("dates, ranges and location", () => {
    expect(
      submitProblems(
        baseListing({ applyBy: new Date(Date.now() - 2 * 86_400_000) }),
      ),
    ).toHaveProperty("applyBy");
    expect(
      submitProblems(baseListing({ budgetMinPaise: 3_000_000n })),
    ).toHaveProperty("budget");
    expect(
      submitProblems(baseListing({ cityIds: [], isRemote: false })),
    ).toHaveProperty("cityIds");
    expect(
      submitProblems(baseListing({ cityIds: [], isRemote: true })),
    ).not.toHaveProperty("cityIds");
    expect(
      submitProblems(
        baseListing({
          shootStart: new Date("2026-05-10"),
          shootEnd: new Date("2026-05-01"),
        }),
      ),
    ).toHaveProperty("shootEnd");
  });

  test("casting calls need roles, confirmed scene disclosures and consistent child roles", () => {
    const casting = (
      roles: ListingForValidation["roles"],
      confirmed = true,
      projectType: string | null = "WEB_SERIES",
    ) =>
      submitProblems(
        baseListing({
          type: "CASTING",
          compensationType: "PAID",
          platforms: [],
          deliverables: [],
          roles,
          sceneDisclosureConfirmed: confirmed,
          projectType,
        }),
      );
    const role = {
      title: "Lead",
      isChildRole: false,
      ageMin: 20,
      ageMax: 30,
      auditionRequired: false,
      auditionInstructions: null,
    };
    expect(casting([role])).toEqual({});
    expect(casting([role], true, null)).toHaveProperty("projectType");
    expect(casting([])).toHaveProperty("roles");
    expect(casting([role], false)).toHaveProperty("sceneDisclosureCodes");
    expect(
      casting([{ ...role, isChildRole: true, ageMin: 8, ageMax: 20 }]),
    ).toHaveProperty(["roles.0.ageMax"]);
    expect(casting([{ ...role, ageMin: 10, ageMax: 14 }])).toHaveProperty([
      "roles.0.isChildRole",
    ]);
    expect(casting([{ ...role, auditionRequired: true }])).toHaveProperty([
      "roles.0.auditionInstructions",
    ]);
  });
});

describe("application transitions and rules", () => {
  test("pipeline moves", () => {
    expect(canApply("shortlist", "APPLIED")).toBe(true);
    expect(canApply("shortlist", "SHORTLISTED")).toBe(false);
    expect(canApply("select", "SHORTLISTED")).toBe(true);
    expect(canApply("select", "DECLINED")).toBe(false);
    expect(canApply("withdraw", "SELECTED")).toBe(false);
    expect(APPLICATION_TRANSITIONS.withdraw.actor).toBe("TALENT");
  });

  test("minors only fit child roles, adults never do", () => {
    expect(roleFits({ talentIsMinor: true, role: { isChildRole: true } })).toBe(
      true,
    );
    expect(
      roleFits({ talentIsMinor: true, role: { isChildRole: false } }),
    ).toBe(false);
    expect(
      roleFits({ talentIsMinor: false, role: { isChildRole: true } }),
    ).toBe(false);
    expect(roleFits({ talentIsMinor: true, role: null })).toBe(false);
    expect(roleFits({ talentIsMinor: false, role: null })).toBe(true);
  });

  test("paid work detection for the KYC gate", () => {
    expect(isPaidWork("PAID", null)).toBe(true);
    expect(isPaidWork("UNPAID", 5000n)).toBe(true);
    expect(isPaidWork("UNPAID", 0n)).toBe(false);
    expect(isPaidWork("BARTER", null)).toBe(false);
  });
});

const talentState = (
  overrides: Partial<TalentOnboardingState> = {},
): TalentOnboardingState => ({
  basic: {
    displayName: "Asha",
    gender: "FEMALE",
    dob: new Date("1999-01-01"),
    cityId: 1,
    languageCount: 1,
    isMinor: false,
    guardianName: null,
  },
  categoryCount: 1,
  tracks: { creator: true, casting: false },
  interestCount: 2,
  creator: { socialAccounts: 1, niches: 1, sampleReels: 2 },
  casting: {
    heightCm: null,
    bodyType: null,
    screenAge: false,
    castingPhotos: 0,
    sceneComfortConfirmed: false,
  },
  rates: { minRatePaise: 500_000n, dayRatePaise: null, rateCardEntries: 1 },
  kycSubmitted: false,
  ...overrides,
});

describe("talent onboarding", () => {
  test("a complete creator still needs the ID upload before DONE", () => {
    const status = computeTalentOnboarding(talentState());
    expect(status.step).toBe("KYC");
    expect(status.missing).toEqual([
      { step: "KYC", fields: ["kycSubmission"] },
    ]);
    expect(
      computeTalentOnboarding(talentState({ kycSubmitted: true })).step,
    ).toBe("DONE");
  });

  test("a submitted ID lets the member in even with earlier steps unfinished", () => {
    const status = computeTalentOnboarding(
      talentState({
        kycSubmitted: true,
        creator: { socialAccounts: 1, niches: 1, sampleReels: 1 },
      }),
    );
    expect(status.step).toBe("DONE");
    expect(status.missing).toEqual([
      { step: "CREATOR", fields: ["sampleReels"] },
    ]);
  });

  test("steps progress in order and depend on category tracks", () => {
    expect(
      computeTalentOnboarding(
        talentState({ basic: { ...talentState().basic, cityId: null } }),
      ).step,
    ).toBe("BASIC_DETAILS");
    expect(
      computeTalentOnboarding(talentState({ categoryCount: 0 })).step,
    ).toBe("CATEGORIES");
    expect(
      computeTalentOnboarding(talentState({ interestCount: 0 })).step,
    ).toBe("INTERESTS");
    expect(
      computeTalentOnboarding(
        talentState({
          creator: { socialAccounts: 1, niches: 1, sampleReels: 1 },
        }),
      ).step,
    ).toBe("CREATOR");
    const casting = computeTalentOnboarding(
      talentState({ tracks: { creator: false, casting: true } }),
    );
    expect(casting.step).toBe("CASTING");
    expect(casting.missing[0]?.fields).toEqual([
      "heightCm",
      "bodyType",
      "screenAge",
      "castingPhotos",
      "sceneComfortCodes",
    ]);
  });

  test("minors need guardian details", () => {
    const minor = talentState({
      basic: { ...talentState().basic, isMinor: true, guardianName: null },
    });
    expect(computeTalentOnboarding(minor).missing[0]).toEqual({
      step: "BASIC_DETAILS",
      fields: ["guardian"],
    });
  });

  test("age is computed on IST calendar days", () => {
    expect(
      ageOn(new Date("2008-05-10T00:00:00Z"), new Date("2026-05-09T12:00:00Z")),
    ).toBe(17);
    // 9 May 20:00 UTC is already 10 May in IST.
    expect(
      ageOn(new Date("2008-05-10T00:00:00Z"), new Date("2026-05-09T20:00:00Z")),
    ).toBe(18);
  });

  test("completeness is bounded", () => {
    const score = completeness(talentState({ kycSubmitted: true }), true, true);
    expect(score).toBeGreaterThan(80);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe("company onboarding", () => {
  const state = {
    companyName: "Acme",
    representativeName: "Ravi",
    designation: "Manager",
    categoryCode: "D2C_BRAND",
    cityId: 1,
    workEmail: "ravi@acme.in",
    workEmailVerified: true,
    verificationStatus: "NOT_SUBMITTED" as const,
  };
  test("business proof is required; designation and email confirmation are optional", () => {
    expect(computeCompanyOnboarding(state).step).toBe("VERIFICATION");
    expect(
      computeCompanyOnboarding({ ...state, verificationStatus: "REJECTED" })
        .step,
    ).toBe("VERIFICATION");
  });
  test("a submitted company with a complete profile is DONE", () => {
    const submitted = { ...state, verificationStatus: "UNDER_REVIEW" as const };
    expect(computeCompanyOnboarding(submitted).step).toBe("DONE");
    expect(
      computeCompanyOnboarding({ ...submitted, workEmailVerified: false }).step,
    ).toBe("DONE");
    expect(
      computeCompanyOnboarding({ ...submitted, designation: null }).step,
    ).toBe("DONE");
    expect(
      computeCompanyOnboarding({ ...submitted, workEmail: null }).step,
    ).toBe("COMPANY_PROFILE");
  });
  test("free-mail detection", () => {
    expect(isFreemail("someone@gmail.com")).toBe(true);
    expect(isFreemail("hr@acme.in")).toBe(false);
  });
});

describe("talent visibility policy", () => {
  test("minors are visible to verified companies only, blocks hide everyone", () => {
    expect(
      canCompanyView(
        { visibility: "VISIBLE", isMinor: false, blocked: false },
        { companyVerified: false },
      ),
    ).toBe(true);
    expect(
      canCompanyView(
        { visibility: "VISIBLE", isMinor: true, blocked: false },
        { companyVerified: false },
      ),
    ).toBe(false);
    expect(
      canCompanyView(
        { visibility: "VISIBLE", isMinor: true, blocked: false },
        { companyVerified: true },
      ),
    ).toBe(true);
    expect(
      canCompanyView(
        { visibility: "VISIBLE", isMinor: false, blocked: true },
        { companyVerified: true },
      ),
    ).toBe(false);
    expect(
      canCompanyView(
        { visibility: "HIDDEN_PENDING_CONSENT", isMinor: true, blocked: false },
        { companyVerified: true },
      ),
    ).toBe(false);
  });

  test("visibility transitions never override admin or user hides", () => {
    expect(nextVisibility("VISIBLE", true, false)).toBe(
      "HIDDEN_PENDING_CONSENT",
    );
    expect(nextVisibility("HIDDEN_PENDING_CONSENT", true, true)).toBe(
      "VISIBLE",
    );
    expect(nextVisibility("HIDDEN_PENDING_CONSENT", false, false)).toBe(
      "VISIBLE",
    );
    expect(nextVisibility("HIDDEN_BY_ADMIN", false, true)).toBe(
      "HIDDEN_BY_ADMIN",
    );
  });

  test("follower tiers", () => {
    expect(followerTier(9_999)).toBe("NANO");
    expect(followerTier(10_000)).toBe("MICRO");
    expect(followerTier(2_000_000)).toBe("MEGA");
  });
});

describe("media policy", () => {
  test("uploaders by account type", () => {
    expect(
      canUpload("CASTING_PHOTO", { role: "member", accountType: "TALENT" }),
    ).toBe(true);
    expect(
      canUpload("CASTING_PHOTO", { role: "member", accountType: "COMPANY" }),
    ).toBe(false);
    expect(
      canUpload("VERIFICATION_DOC", { role: "member", accountType: "COMPANY" }),
    ).toBe(true);
    expect(canUpload("BANNER", { role: "Admin", accountType: null })).toBe(
      true,
    );
    expect(canUpload("INVOICE_PDF", { role: "Admin", accountType: null })).toBe(
      false,
    );
  });

  test("minors' public media goes private; documents are always private", () => {
    expect(bucketFor("PROFILE_PHOTO", false)).toBe("PUBLIC_MEDIA");
    expect(bucketFor("PROFILE_PHOTO", true)).toBe("PRIVATE_MEDIA");
    expect(bucketFor("KYC_DOC", false)).toBe("PRIVATE_DOCS");
    expect(bucketFor("AUDITION", false)).toBe("PRIVATE_MEDIA");
    expect(MEDIA_POLICIES.SHOWREEL.maxDurationMs).toBe(300_000);
  });

  test("magic bytes must match the declared type", () => {
    expect(
      sniffMatches("image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
    ).toBe(true);
    expect(
      sniffMatches(
        "image/png",
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe(true);
    expect(
      sniffMatches("image/png", Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
    ).toBe(false);
    expect(sniffMatches("application/pdf", Buffer.from("%PDF-1.7"))).toBe(true);
    expect(
      sniffMatches(
        "video/mp4",
        Buffer.from("\u0000\u0000\u0000\u0018ftypmp42", "latin1"),
      ),
    ).toBe(true);
    expect(
      sniffMatches(
        "image/webp",
        Buffer.from("RIFF\u0000\u0000\u0000\u0000WEBP", "latin1"),
      ),
    ).toBe(true);
    expect(sniffMatches("text/html", Buffer.from("<html>"))).toBe(false);
  });
});
