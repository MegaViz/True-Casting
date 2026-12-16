import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  for (const path of ["/", "/talent", "/companies", "/pricing"]) {
    test(`${path} renders a page heading`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  }

  test("robots.txt points at the sitemap", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("/sitemap.xml");
    expect((await request.get("/sitemap.xml")).status()).toBe(200);
  });
});

test.describe("signed-out visitors", () => {
  for (const path of ["/home", "/company/wallet"]) {
    test(`${path} redirects to sign-in and keeps the target`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        `/auth/sign-in?next=${encodeURIComponent(path)}`,
      );
      await expect(
        page.getByRole("heading", { name: "Welcome back" }),
      ).toBeVisible();
    });
  }

  test("sign-in is served with a nonce CSP and noindex", async ({
    request,
  }) => {
    const response = await request.get("/auth/sign-in");
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src[^;]*'nonce-/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
  });
});

test("pages and static files send the same HSTS policy", async ({
  page,
  request,
}) => {
  const response = await page.goto("/");
  const pageHsts = response?.headers()["strict-transport-security"];
  const script = await page
    .locator('script[src*="/_next/static/"]')
    .first()
    .getAttribute("src");
  const asset = await request.get(script ?? "");

  expect(pageHsts).toBe("max-age=63072000; includeSubDomains; preload");
  expect(asset.headers()["strict-transport-security"]).toBe(pageHsts);
});
