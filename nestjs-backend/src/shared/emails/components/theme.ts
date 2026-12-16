import { project } from "../../../config/project";

/**
 * Email-safe tokens (context/design.md "Spotlight"). Keep every value literal so
 * React Email can inline it. Web fonts load where clients allow; Outlook and
 * Gmail use the fallback stack, which must look right on its own.
 */
export const fonts = {
  sans: "'Plus Jakarta Sans', 'Segoe UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif",
  display:
    "'Bricolage Grotesque', 'Plus Jakarta Sans', 'Segoe UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif",
  mono: "ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace",
};

/** Light palette (Premiere Red on warm ivory); accent mirrors config/project.ts. */
export const colors = {
  canvas: "#fbf8f4",
  card: "#ffffff",
  raised: "#f7f3ee",
  border: "#e9e2d9",
  ink: "#16121c",
  text: "#3a3341",
  muted: "#6f6878",
  accent: project.colors.accent,
  /** Darker accent: white on it passes WCAG AA for the 14 px button label. */
  accentStrong: project.colors.accentHover,
  accentText: "#ffffff",
};

/** Dark palette, applied by prefers-color-scheme and Outlook.com's data-ogsc/ogsb. */
export const dark = {
  canvas: "#0b0910",
  card: "#14111a",
  raised: "#1a1621",
  border: "#2a2433",
  ink: "#f7f3ef",
  text: "#c5c7cf",
  muted: "#9d95a6",
  accent: "#ff5c70",
};

export const text = {
  heading: {
    fontFamily: fonts.display,
    fontSize: "24px",
    lineHeight: "31px",
    fontWeight: 700,
    color: colors.ink,
    margin: "0 0 12px",
    letterSpacing: "-0.4px",
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: "15px",
    lineHeight: "24px",
    color: colors.text,
    margin: "0 0 12px",
  },
  small: {
    fontFamily: fonts.sans,
    fontSize: "13px",
    lineHeight: "20px",
    color: colors.muted,
    margin: "0",
  },
};

// Brand values come from config/project.ts; change them there, not here.
export const brand = {
  productName: project.name,
  website: project.url,
  company: project.legalName,
  supportEmail: project.supportEmail,
  privacyUrl: `${project.url.replace(/\/$/, "")}/privacy`,
};

/** Locales written right to left (none today; kept so `dir` is never hard-coded). */
export const RTL_LOCALES: readonly string[] = [];
