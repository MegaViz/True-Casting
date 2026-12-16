/** Crypto, cursors, offensive matcher, error mapping, i18n and request ids. */

import {
  hasPermission,
  resolvePermissions,
  sectionsOf,
} from "../common/auth/permissions";
import { constraintCode } from "../common/filters/all-exceptions.filter";
import {
  decodeCursor,
  encodeCursor,
  toPage,
} from "../common/pagination/cursor";
import { sanitizeForLog } from "../shared/utils/logger.util";
import {
  decryptField,
  encryptField,
  needsReencryption,
} from "./crypto/field-encryption";
import { hmac, randomNumericCode, safeEqualHex } from "./crypto/hmac";
import { resolveLocale, translate } from "./i18n/i18n.service";
import { resolveRequestId } from "./observability/request-context";
import { isRetryableTxError } from "./prisma/prisma.service";
import { OffensiveMatcher } from "./text/offensive-matcher";

describe("field encryption", () => {
  test("round-trips and is randomised per call", () => {
    const a = encryptField("ఆధార్ last4 1234");
    const b = encryptField("ఆధార్ last4 1234");
    expect(a).not.toBe(b);
    expect(decryptField(a)).toBe("ఆధార్ last4 1234");
    expect(needsReencryption(a)).toBe(false);
  });

  test("detects tampering and unknown keys", () => {
    const value = encryptField("secret");
    const [id, iv, tag, data] = value.split(":");
    const flipped = Buffer.from(data as string, "base64");
    flipped[0] = (flipped[0] as number) ^ 0xff;
    expect(() =>
      decryptField([id, iv, tag, flipped.toString("base64")].join(":")),
    ).toThrow();
    expect(() => decryptField(`v9:${iv}:${tag}:${data}`)).toThrow();
    expect(needsReencryption(`v0:${iv}:${tag}:${data}`)).toBe(true);
  });
});

describe("hmac helpers", () => {
  test("purpose separation and constant-time compare", () => {
    expect(hmac("x", "a")).not.toBe(hmac("x", "b"));
    expect(safeEqualHex(hmac("x"), hmac("x"))).toBe(true);
    expect(safeEqualHex(hmac("x"), "abcd")).toBe(false);
    for (let i = 0; i < 50; i += 1)
      expect(randomNumericCode()).toMatch(/^\d{6}$/);
  });
});

describe("cursors", () => {
  test("round-trip, malformed input is a validation error", () => {
    const cursor = encodeCursor({ at: "2026-01-01T00:00:00.000Z", id: "abc" });
    expect(decodeCursor(cursor)).toEqual({
      at: "2026-01-01T00:00:00.000Z",
      id: "abc",
    });
    expect(decodeCursor(undefined)).toBeUndefined();
    expect(() => decodeCursor("not-base64-json")).toThrow(
      "Some details need fixing",
    );
  });

  test("toPage trims the look-ahead row", () => {
    const page = toPage(
      [1, 2, 3],
      2,
      (n) => n * 10,
      (n) => ({ n }),
    );
    expect(page.items).toEqual([10, 20]);
    expect(decodeCursor(page.nextCursor as string)).toEqual({ n: 2 });
    expect(
      toPage(
        [1],
        2,
        (n) => n,
        (n) => ({ n }),
      ).nextCursor,
    ).toBeNull();
  });
});

describe("offensive matcher", () => {
  const matcher = new OffensiveMatcher([
    { term: "idiot", match: "WORD", severity: "LOW" },
    { term: "scam", match: "SUBSTRING", severity: "HIGH" },
    { term: "^send nudes", match: "REGEX", severity: "HIGH" },
    { term: "బూతు", match: "WORD", severity: "LOW" },
  ]);
  test("word, substring, regex and Telugu terms; leetspeak folded", () => {
    expect(matcher.find("you idiot")).toEqual([
      { term: "idiot", severity: "LOW" },
    ]);
    expect(matcher.find("idiotic plan")).toEqual([]);
    expect(matcher.find("this is a sc4m")).toEqual([
      { term: "scam", severity: "HIGH" },
    ]);
    expect(matcher.find("scammers everywhere").map((h) => h.term)).toEqual([
      "scam",
    ]);
    expect(matcher.find("send nudes now").map((h) => h.term)).toEqual([
      "^send nudes",
    ]);
    expect(matcher.find("ఇది బూతు మాట").map((h) => h.term)).toEqual(["బూతు"]);
    expect(matcher.find("1d10t and scam")[0]?.severity).toBe("HIGH");
  });
});

describe("error mapping", () => {
  test("constraint names map to domain codes", () => {
    expect(
      constraintCode({
        message:
          "Unique constraint failed on the constraint: `applications_unique_apply`",
      }),
    ).toBe("ALREADY_APPLIED");
    expect(
      constraintCode({
        meta: {
          driverAdapterError: {
            cause: { constraint: { index: "negotiations_one_pending" } },
          },
        },
      }),
    ).toBe("NEGOTIATION_PENDING");
    expect(constraintCode({ message: "something else" })).toBeUndefined();
  });

  test("serialization failures are retryable", () => {
    expect(isRetryableTxError({ code: "P2034" })).toBe(true);
    expect(
      isRetryableTxError({
        message: "could not serialize access due to concurrent update",
      }),
    ).toBe(true);
    expect(isRetryableTxError({ cause: { code: "40P01" } })).toBe(true);
    expect(isRetryableTxError({ code: "P2002" })).toBe(false);
  });
});

describe("i18n", () => {
  test("locale resolution and English fallback", () => {
    expect(resolveLocale("te", "hi")).toBe("te");
    expect(resolveLocale(null, "hi-IN,hi;q=0.9,en;q=0.8")).toBe("hi");
    expect(resolveLocale(undefined, "fr-FR")).toBe("en");
    expect(
      translate("notifications.kyc.rejected.body", { reason: "blurry" }, "te"),
    ).toBe("మీ గుర్తింపు ధృవీకరణ ఆమోదించబడలేదు: blurry");
    expect(translate("missing.key")).toBeUndefined();
  });
});

describe("request ids and log redaction", () => {
  test("only safe incoming ids are accepted", () => {
    expect(resolveRequestId("abcdef12-3456")).toBe("abcdef12-3456");
    expect(resolveRequestId("<script>")).not.toBe("<script>");
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("PII and secrets are redacted at any depth", () => {
    const out = sanitizeForLog({
      user: {
        phone: "+919848022222",
        email: "a@b.c",
        nested: [{ password: "x", code: "123456" }],
      },
      ok: 1,
    }) as {
      user: {
        phone: string;
        email: string;
        nested: { password: string; code: string }[];
      };
      ok: number;
    };
    expect(out.user.phone).toBe("[REDACTED]");
    expect(out.user.email).toBe("[REDACTED]");
    expect(out.user.nested[0].password).toBe("[REDACTED]");
    expect(out.user.nested[0].code).toBe("[REDACTED]");
    expect(out.ok).toBe(1);
  });
});

describe("permissions", () => {
  const user = (
    role: "Admin" | "Support" | "member",
    sections: string[] | null,
  ) => ({
    role,
    permissions: resolvePermissions(role, sections),
  });
  test("Support cannot manage payments, pricing or the team", () => {
    const support = user("Support", null);
    expect(hasPermission(support, "reports.resolve")).toBe(true);
    expect(hasPermission(support, "payments.manage")).toBe(false);
    expect(hasPermission(support, "team.manage")).toBe(false);
    expect(resolvePermissions("member", null)).toEqual([]);
    expect(resolvePermissions("Admin", null).length).toBeGreaterThan(
      resolvePermissions("Support", null).length,
    );
  });
  test("a staff role grants exactly its sections", () => {
    const finance = user("Support", ["dashboard", "payments", "settings"]);
    expect(hasPermission(finance, "payments.manage")).toBe(true);
    expect(hasPermission(finance, "dashboard.read")).toBe(true);
    expect(hasPermission(finance, "verifications.review")).toBe(false);
    expect(sectionsOf(finance.permissions)).toEqual([
      "dashboard",
      "payments",
      "settings",
    ]);
    expect(hasPermission(user("Admin", null), "team.manage")).toBe(true);
  });
});
