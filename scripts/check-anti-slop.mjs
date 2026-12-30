// Fails when a UI file reintroduces a banned pattern (see context/code-quality.md).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src/app", "src/components", "src/providers", "my-expo-app/src"];
const rules = [
  [/href=["'{]+#["'}]/, 'href="#" placeholder link'],
  [/bg-clip-text|text-transparent/, "gradient text"],
  [/radial-gradient\(/, "radial-gradient glow (use flat color or an image)"],
  [/(purple|indigo|violet|fuchsia)-\d/, "off-brand purple/indigo palette"],
  [/something went wrong/i, "generic error copy (say what failed and what to do)"],
  [/\b(seamless(ly)?|supercharge|revolutioni[sz]e|next-gen|cutting-edge|game-changer|all-in-one)\b/i, "banned buzzword"],
  [/[\u{1F300}-\u{1FAFF}\u{2728}\u{2B50}]/u, "emoji in UI source"],
  [/lorem ipsum|john doe|acme inc/i, "placeholder content"],
];
// social-icon.tsx holds other companies' brand colors, which are not ours to change.
const skip = /node_modules|\.next|\.expo|[\/]generated[\/]|social-icon\.tsx/;
let failures = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (skip.test(path)) continue;
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx$/.test(name)) scan(path);
  }
}

function scan(path) {
  readFileSync(path, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const [re, why] of rules) {
        if (re.test(line)) {
          console.error(`${path}:${i + 1}  ${why}`);
          failures++;
        }
      }
    });
}

for (const root of roots) walk(root);
if (failures) {
  console.error(`\n${failures} anti-slop violation(s). See context/code-quality.md.`);
  process.exit(1);
}
