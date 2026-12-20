/**
 * Copies src/config/project.ts (project identity, the brand source of truth)
 * verbatim into each backend's src/config/project.ts with a GENERATED banner.
 *
 *   node scripts/sync-project-config.mjs          # write copies
 *   node scripts/sync-project-config.mjs --check  # exit 1 if a copy is stale
 *
 * The API folder is skipped if it is missing.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(rootDir, "src", "config", "project.ts");
const BACKENDS = ["nestjs-backend"];

const BANNER = `// -----------------------------------------------------------------------------
// GENERATED FILE DO NOT EDIT DIRECTLY.
// Source: config/project.ts
// Run 'node scripts/sync-project-config.mjs' to sync.
// -----------------------------------------------------------------------------

`;

const check = process.argv.includes("--check");
const expected = BANNER + fs.readFileSync(SOURCE, "utf8");
let stale = 0;

for (const backend of BACKENDS) {
  const backendDir = path.join(rootDir, backend);
  if (!fs.existsSync(backendDir)) continue;
  const dest = path.join(backendDir, "src", "config", "project.ts");
  const current = fs.existsSync(dest) ? fs.readFileSync(dest, "utf8") : "";
  if (current === expected) continue;
  if (check) {
    console.error(`Stale: ${path.relative(rootDir, dest)}`);
    stale++;
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, expected, "utf8");
  console.log(`Synced src/config/project.ts -> ${path.relative(rootDir, dest)}`);
}

if (check && stale > 0) {
  console.error("Run: node scripts/sync-project-config.mjs");
  process.exit(1);
}
