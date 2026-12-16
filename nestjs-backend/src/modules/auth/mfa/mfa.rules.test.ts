import {
  allowedMethods,
  isMfaMandatory,
  isNewRecoveryFormat,
  lockMinutes,
  maskEmail,
  mfaMethodOf,
  newRecoveryCode,
  normaliseRecoveryCode,
  staffMfaState,
} from "./mfa.rules";

describe("mfaMethodOf", () => {
  it("prefers the stored method", () => {
    expect(mfaMethodOf({ mfaMethod: "EMAIL" })).toBe("EMAIL");
  });
  it("derives TOTP for accounts enrolled by the old code", () => {
    expect(
      mfaMethodOf({ mfaTotpSecretEnc: "x", mfaEnabledAt: new Date() }),
    ).toBe("TOTP");
  });
  it("is null without a secret or method", () => {
    expect(mfaMethodOf({ mfaEnabledAt: new Date() })).toBeNull();
    expect(mfaMethodOf({})).toBeNull();
  });
});

describe("staffMfaState", () => {
  const off = { superAdminMfaRequired: false };
  const on = { superAdminMfaRequired: true };
  it("needs nothing when nothing is required", () => {
    expect(staffMfaState({ role: "Admin", mfaMethod: null }, off, false)).toBe(
      "ok",
    );
  });
  it("the environment variable covers all staff", () => {
    expect(staffMfaState({ role: "Support", mfaMethod: null }, off, true)).toBe(
      "enrol",
    );
    expect(
      staffMfaState({ role: "Support", mfaMethod: "EMAIL" }, off, true),
    ).toBe("ok");
  });
  it("the policy only tightens Super Admins", () => {
    expect(staffMfaState({ role: "Support", mfaMethod: null }, on, false)).toBe(
      "ok",
    );
    expect(staffMfaState({ role: "Admin", mfaMethod: null }, on, false)).toBe(
      "enrol",
    );
  });
  it("EMAIL never satisfies a Super Admin, including after promotion", () => {
    expect(
      staffMfaState({ role: "Admin", mfaMethod: "EMAIL" }, on, false),
    ).toBe("enrol");
    expect(staffMfaState({ role: "Admin", mfaMethod: "TOTP" }, on, true)).toBe(
      "ok",
    );
  });
});

describe("policy helpers", () => {
  it("Super Admins may only use the authenticator", () => {
    expect(allowedMethods("Admin")).toEqual(["TOTP"]);
    expect(allowedMethods("member")).toEqual(["TOTP", "EMAIL"]);
  });
  it("2FA is mandatory only for staff the policy covers", () => {
    const on = { superAdminMfaRequired: true };
    const off = { superAdminMfaRequired: false };
    expect(isMfaMandatory({ role: "member" }, on, true)).toBe(false);
    expect(isMfaMandatory({ role: "Admin" }, on, false)).toBe(true);
    expect(isMfaMandatory({ role: "Admin" }, off, false)).toBe(false);
    expect(isMfaMandatory({ role: "Support" }, off, true)).toBe(true);
  });
});

describe("lock durations", () => {
  it("escalates and then stays at 24 hours", () => {
    expect([0, 1, 2, 3, 9].map(lockMinutes)).toEqual([
      15, 60, 240, 1_440, 1_440,
    ]);
  });
});

describe("maskEmail", () => {
  it("hides all but the first characters", () => {
    expect(maskEmail("vijay@gmail.com")).toBe("v••••@g••••.com");
  });
});

describe("recovery codes", () => {
  it("issues 16 base32 characters shown in four groups", () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    expect(isNewRecoveryFormat(code)).toBe(true);
  });
  it("normalises what a user types", () => {
    expect(normaliseRecoveryCode(" abcd-efgh ijkl-mnop ")).toBe(
      "ABCDEFGHIJKLMNOP",
    );
  });
  it("tells legacy codes apart", () => {
    expect(isNewRecoveryFormat("AB12C-3D4E5")).toBe(false);
  });
  it("does not repeat", () => {
    const codes = new Set(Array.from({ length: 200 }, newRecoveryCode));
    expect(codes.size).toBe(200);
  });
});
