/**
 * Shared next/og 1200x630 Open Graph card generator (§12.1):
 * Velvet background, Spotlight star mark, Bricolage Grotesque display headline, gold underline.
 */
import { ImageResponse } from "next/og";
import { project } from "@/config/project";

export const ogSize = {
  width: 1200,
  height: 630,
};

export function createSpotlightOgImage({
  eyebrow,
  title,
  highlight,
}: {
  eyebrow?: string;
  title: string;
  highlight?: string;
}) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        background:
          "radial-gradient(ellipse 60% 80% at 95% 5%, rgba(215, 38, 61, 0.48), transparent 60%), radial-gradient(ellipse 50% 70% at 5% 95%, rgba(242, 169, 59, 0.24), transparent 60%), linear-gradient(160deg, #1d1224 0%, #0b0910 100%)",
        color: "#f7f3ef",
        fontFamily: "sans-serif",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <svg
            width="38"
            height="38"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 2 L19.6 12.4 L30 16 L19.6 19.6 L16 30 L12.4 19.6 L2 16 L12.4 12.4 Z"
              fill="#D7263D"
            />
            <circle cx="16" cy="16" r="3.2" fill="#F2A93B" />
          </svg>
          <span
            style={{
              fontSize: "26px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#f7f3ef",
            }}
          >
            {project.name}
          </span>
        </div>
        <span
          style={{
            fontSize: "18px",
            color: "#f2a93b",
            fontWeight: 600,
          }}
        >
          Hyderabad &middot; EN &middot; తె &middot; हि
        </span>
      </div>

      {/* Headline */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          maxWidth: "980px",
        }}
      >
        {eyebrow ? (
          <span
            style={{
              fontSize: "22px",
              fontWeight: 600,
              color: "#f2a93b",
            }}
          >
            {eyebrow}
          </span>
        ) : null}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: "64px",
            fontWeight: 600,
            lineHeight: 1.08,
            letterSpacing: "-0.03em",
            color: "#f7f3ef",
          }}
        >
          <span>{title}</span>
          {highlight ? (
            <span
              style={{
                color: "#f2a93b",
                fontStyle: "italic",
                marginTop: "6px",
              }}
            >
              {highlight}
            </span>
          ) : null}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid rgba(247, 243, 239, 0.16)",
          paddingTop: "24px",
          fontSize: "20px",
          color: "rgba(247, 243, 239, 0.75)",
        }}
      >
        <span>{project.tagline}</span>
        <span style={{ color: "#ff5c70", fontWeight: 600 }}>
          {project.domain}
        </span>
      </div>
    </div>,
    ogSize,
  );
}
