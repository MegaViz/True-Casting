// Per-route first-load JS and CSS (gzip level 6) from the production build in .next/ (plan Phase 0.3 / W5).
//   npm run build && node scripts/bundle-budget.mjs [--check]
// With --check it exits 1 when a surface budget is exceeded or GSAP reaches a signed-in route.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";

const root = ".next/server/app";

// First-load JS gzip (KB) budgets per route/surface:
// - Dashboards (/(app)/(talent|company|admin)/...): <= 335 KB gz (heavy form/2FA routes have tight per-route caps)
// - Marketing (/(landing)/...): <= 250 KB gz
// - Auth (/auth/reset-password etc.): <= 320 KB gz
const SURFACE_BUDGET_KB = {
  dashboard: 335,
  marketing: 250,
  auth: 320,
};
const ROUTE_BUDGET_OVERRIDES_KB = {
  "/(app)/(talent)/home/profile": 415,
  "/(app)/(company)/company/settings/company": 365,
  "/(app)/(company)/company/settings/security": 355,
  "/(app)/(admin)/admin/(settings)/settings/security": 355,
  "/(app)/(talent)/home/onboarding": 350,
};
const GSAP_ALLOWED = (route) => !route.startsWith("/(app)/");

function* manifests(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* manifests(full);
    else if (entry.name === "page_client-reference-manifest.js") yield full;
  }
}

const cache = new Map();
const size = (file) => {
  if (!cache.has(file)) {
    const fullPath = path.join(".next", file);
    if (!fs.existsSync(fullPath)) {
      cache.set(file, { raw: 0, gz: 0, gsap: false });
    } else {
      const buf = fs.readFileSync(fullPath);
      cache.set(file, {
        raw: buf.length,
        gz: zlib.gzipSync(buf, { level: 6 }).length,
        gsap:
          file.endsWith(".js") && /ScrollTrigger/.test(buf.toString("utf8")),
      });
    }
  }
  return cache.get(file);
};

function surfaceFor(route) {
  if (route.startsWith("/(app)/auth")) return "auth";
  if (
    route.startsWith("/(app)/(talent)") ||
    route.startsWith("/(app)/(company)") ||
    route.startsWith("/(app)/(admin)")
  ) {
    return "dashboard";
  }
  if (route.startsWith("/(landing)")) return "marketing";
  return "other";
}

function parseManifest(file) {
  const text = fs.readFileSync(file, "utf8");
  const sandbox = { globalThis: { __RSC_MANIFEST: {} } };
  vm.runInNewContext(text, sandbox, { filename: file });
  return sandbox.globalThis.__RSC_MANIFEST ?? {};
}

function isGlobalFallbackEntry(entryKey, route) {
  if (route === "/_not-found" || route === "/_global-error") return false;
  return (
    entryKey.endsWith("/builtin/not-found") ||
    entryKey === "[project]/src/app/global-error" ||
    entryKey === "[project]/src/app/global-not-found"
  );
}

const rows = [];
for (const file of manifests(root)) {
  const entries = parseManifest(file);
  for (const [key, manifest] of Object.entries(entries)) {
    const route = key.replace(/\/page$/, "") || "/";
    const jsFiles = new Set(
      Object.entries(manifest.entryJSFiles ?? {})
        .filter(([entryKey]) => !isGlobalFallbackEntry(entryKey, route))
        .flatMap(([, files]) => files),
    );
    const cssFiles = new Set(
      Object.entries(manifest.entryCSSFiles ?? {})
        .filter(([entryKey]) => !isGlobalFallbackEntry(entryKey, route))
        .flatMap(([, files]) => files)
        .map((entry) => (typeof entry === "string" ? entry : entry?.path))
        .filter(Boolean),
    );
    let raw = 0;
    let gz = 0;
    let gsap = false;
    for (const f of jsFiles) {
      const s = size(f);
      raw += s.raw;
      gz += s.gz;
      gsap ||= s.gsap;
    }
    let cssGz = 0;
    for (const f of cssFiles) {
      cssGz += size(f).gz;
    }
    rows.push({
      route,
      surface: surfaceFor(route),
      files: jsFiles.size,
      rawKB: Math.round(raw / 1024),
      gzKB: Math.round(gz / 1024),
      cssGzKB: Math.round(cssGz / 1024),
      gsap,
    });
  }
}
rows.sort((a, b) => b.gzKB - a.gzKB);
console.table(rows);

if (process.argv.includes("--check")) {
  const failures = rows.filter((r) => {
    const budget =
      ROUTE_BUDGET_OVERRIDES_KB[r.route] ?? SURFACE_BUDGET_KB[r.surface];
    return (budget && r.gzKB > budget) || (r.gsap && !GSAP_ALLOWED(r.route));
  });
  if (failures.length) {
    console.error("Over budget:", failures);
    process.exit(1);
  }
}
