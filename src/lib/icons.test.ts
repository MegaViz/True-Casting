import fs from "node:fs";
import path from "node:path";
import {
  ICON_COLOR_CLASSES,
  ICON_SIZES,
  renderedIconSize,
} from "@/components/ui/icons/icon";

describe("Icon wrapper utilities & registry", () => {
  test("renderedIconSize resolves Tailwind classes, presets, and numeric values", () => {
    expect(renderedIconSize(undefined, undefined)).toBe(24);
    expect(renderedIconSize("xs", undefined)).toBe(12);
    expect(renderedIconSize("sm", undefined)).toBe(14);
    expect(renderedIconSize("md", undefined)).toBe(16);
    expect(renderedIconSize("lg", undefined)).toBe(20);
    expect(renderedIconSize("xl", undefined)).toBe(24);
    expect(renderedIconSize("2xl", undefined)).toBe(32);
    expect(renderedIconSize(18, undefined)).toBe(18);
    expect(renderedIconSize(undefined, "h-4 w-4 text-muted-foreground")).toBe(
      16,
    );
    expect(renderedIconSize(undefined, "size-3.5")).toBe(14);
    expect(renderedIconSize(undefined, "h-[18px] w-[18px]")).toBe(18);
    expect(renderedIconSize(undefined, "h-[1.25rem] w-[1.25rem]")).toBe(20);
  });

  test("design token maps expose expected presets", () => {
    expect(Object.keys(ICON_SIZES)).toEqual([
      "xs",
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
    ]);
    expect(ICON_COLOR_CLASSES.accent).toBe("text-accent");
    expect(ICON_COLOR_CLASSES.destructive).toBe("text-destructive");
    expect(ICON_COLOR_CLASSES.muted).toBe("text-muted-foreground");
  });

  test("legacy custom icon files have been removed", () => {
    const repoRoot = path.resolve(__dirname, "../..");
    const removedPaths = [
      "src/components/ui/navigation-icons.tsx",
      "src/components/ui/icons/create-icon.tsx",
      "src/components/ui/icons/LICENSE.lucide",
      "src/components/ui/icons/glyphs",
      "src/components/ui/linkedin-icon.tsx",
      "src/components/ui/twitter-icon.tsx",
      "public/twitter.svg",
    ];
    for (const rel of removedPaths) {
      expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
    }
  });

  test("only the 4 unmatched icons fall back to lucide-react", () => {
    const repoRoot = path.resolve(__dirname, "../..");
    const itemsDir = path.join(repoRoot, "src/components/ui/icons/items");
    const files = fs.readdirSync(itemsDir);
    const fallbacks: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(path.join(itemsDir, file), "utf8");
      if (content.includes('from "lucide-react"')) {
        fallbacks.push(file);
      } else {
        expect(content).toMatch(/from "@animateicons\/react\/(lucide|huge)\//);
      }
    }
    expect(fallbacks.sort()).toEqual([
      "folder-kanban.tsx",
      "id-card.tsx",
      "library.tsx",
      "settings-2.tsx",
    ]);
  });
});
