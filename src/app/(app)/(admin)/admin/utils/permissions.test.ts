import { describe, expect, it } from "@jest/globals";
import { allowed, can } from "@/app/(app)/(admin)/admin/utils/permissions";

describe("can", () => {
  it("requires every listed permission", () => {
    expect(can(["users.read", "users.moderate"], "users.read")).toBe(true);
    expect(can(["users.read"], "users.read", "users.moderate")).toBe(false);
  });

  it("denies when permissions are not loaded", () => {
    expect(can(undefined, "dashboard.read")).toBe(false);
  });
});

describe("allowed", () => {
  const items = [
    { name: "Dashboard", permission: "dashboard.read" as const },
    { name: "Pricing", permission: "pricing.manage" as const },
    { name: "Help" },
  ];

  it("keeps items without a permission and the granted ones", () => {
    expect(allowed(items, ["dashboard.read"]).map((i) => i.name)).toEqual([
      "Dashboard",
      "Help",
    ]);
  });

  it("hides Super Admin items from moderators", () => {
    const support = ["dashboard.read", "reports.resolve"] as const;
    expect(allowed(items, support).some((i) => i.name === "Pricing")).toBe(
      false,
    );
  });
});
