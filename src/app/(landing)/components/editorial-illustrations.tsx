"use client";

/**
 * Built-in flat editorial vector illustrations for all 13 illustration slots.
 * Uses Spotlight palette tokens (crimson accent, spotlight gold, ink/ivory currentColor)
 * with uniform line weights and no gradients, automatically adapting to light and dark mode.
 * Replaced automatically when an image exists at the matching public/images/landing path.
 */
import type { LandingMediaId } from "@/app/(landing)/utils/media";
import { cn } from "@/lib/utils";

interface EditorialIllustrationProps {
  id: LandingMediaId;
  className?: string;
}

export function EditorialIllustration({
  id,
  className,
}: EditorialIllustrationProps) {
  const svgProps = {
    viewBox: "0 0 320 240",
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    className: cn("h-full w-full text-foreground", className),
    "aria-hidden": true as const,
  };

  switch (id) {
    case "IMG-HOME-05":
      return (
        <svg {...svgProps} viewBox="0 0 400 225">
          {/* Chaotic chat scraps on left */}
          <rect
            x="24"
            y="42"
            width="76"
            height="32"
            rx="10"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="2.5"
            transform="rotate(-8 24 42)"
          />
          <rect
            x="36"
            y="96"
            width="84"
            height="36"
            rx="10"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="2.5"
            transform="rotate(6 36 96)"
          />
          <rect
            x="20"
            y="148"
            width="70"
            height="30"
            rx="10"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="2.5"
            transform="rotate(-4 20 148)"
          />
          <path
            d="M126 70 C 160 88, 170 105, 198 112"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <path
            d="M132 114 L 198 112"
            stroke="var(--spotlight)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M112 162 C 155 148, 175 126, 198 112"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="2.5"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          {/* Spotlight cone */}
          <polygon
            points="196,112 248,54 248,170"
            fill="var(--spotlight)"
            fillOpacity="0.14"
          />
          <circle cx="204" cy="112" r="12" fill="var(--spotlight)" />
          {/* Clean listing card on right */}
          <rect
            x="248"
            y="48"
            width="128"
            height="128"
            rx="16"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <rect
            x="266"
            y="68"
            width="52"
            height="10"
            rx="5"
            fill="var(--accent)"
          />
          <rect
            x="266"
            y="92"
            width="92"
            height="10"
            rx="5"
            fill="currentColor"
            fillOpacity="0.8"
          />
          <rect
            x="266"
            y="110"
            width="72"
            height="8"
            rx="4"
            fill="currentColor"
            fillOpacity="0.3"
          />
          <rect
            x="266"
            y="138"
            width="92"
            height="22"
            rx="11"
            fill="var(--spotlight)"
          />
        </svg>
      );

    case "IMG-HOME-07":
      return (
        <svg {...svgProps}>
          {/* Doorway */}
          <path
            d="M118 192 V54 C118 46 124 40 132 40 H188 C196 40 202 46 202 54 V192"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="94"
            y1="192"
            x2="226"
            y2="192"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Credit token */}
          <circle
            cx="72"
            cy="112"
            r="24"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <circle
            cx="72"
            cy="112"
            r="14"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M98 112 H144"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M136 104 L146 112 L136 120"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Chat bubble on right */}
          <rect
            x="176"
            y="76"
            width="96"
            height="68"
            rx="16"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M196 144 L184 162 L214 144"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <line
            x1="196"
            y1="102"
            x2="252"
            y2="102"
            stroke="currentColor"
            strokeOpacity="0.6"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="196"
            y1="118"
            x2="236"
            y2="118"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Credit return arc */}
          <path
            d="M224 162 C 224 198, 72 198, 72 146"
            stroke="var(--spotlight)"
            strokeWidth="3"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
          <path
            d="M65 154 L72 143 L79 154"
            stroke="var(--spotlight)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="152"
            cy="186"
            r="18"
            fill="var(--bg)"
            stroke="var(--spotlight)"
            strokeWidth="2.5"
          />
          <path
            d="M152 175v11l7 4"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "IMG-TAL-03":
      return (
        <svg {...svgProps} viewBox="0 0 240 240">
          <rect
            x="48"
            y="24"
            width="144"
            height="192"
            rx="24"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="100"
            y1="40"
            x2="140"
            y2="40"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect
            x="64"
            y="66"
            width="112"
            height="52"
            rx="12"
            fill="var(--spotlight-soft)"
            stroke="var(--spotlight)"
            strokeWidth="2.5"
          />
          <circle cx="84" cy="92" r="4" fill="var(--spotlight)" />
          <circle cx="98" cy="92" r="4" fill="var(--spotlight)" />
          <circle cx="112" cy="92" r="4" fill="var(--spotlight)" />
          <circle cx="126" cy="92" r="4" fill="var(--spotlight)" />
          <circle cx="140" cy="92" r="4" fill="var(--spotlight)" />
          <circle cx="154" cy="92" r="4" fill="var(--spotlight)" />
          {/* Lock badge */}
          <rect
            x="96"
            y="146"
            width="48"
            height="36"
            rx="8"
            fill="var(--accent)"
          />
          <path
            d="M108 146 V136 C108 128 132 128 132 136 V146"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="120" cy="164" r="4" fill="var(--bg)" />
        </svg>
      );

    case "IMG-COM-02":
      return (
        <svg {...svgProps}>
          <rect
            x="78"
            y="34"
            width="128"
            height="164"
            rx="16"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="102"
            y1="72"
            x2="178"
            y2="72"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="102"
            y1="96"
            x2="164"
            y2="96"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="102"
            y1="120"
            x2="148"
            y2="120"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx="136"
            cy="158"
            r="14"
            stroke="var(--accent)"
            strokeWidth="3"
          />
          {/* Magnifying lens */}
          <circle
            cx="204"
            cy="146"
            r="36"
            fill="var(--bg)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="230"
            y1="172"
            x2="256"
            y2="198"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="204" cy="146" r="22" fill="var(--spotlight)" />
          <path
            d="M194 146 L201 153 L215 138"
            stroke="#16121c"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "IMG-CC-02":
      return (
        <svg {...svgProps} viewBox="0 0 240 240">
          {/* Clapperboard base */}
          <rect
            x="38"
            y="88"
            width="164"
            height="114"
            rx="14"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          {/* Hinged clapper top */}
          <path
            d="M38 88 L194 52 L200 76 L44 112 Z"
            fill="var(--accent)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <line
            x1="74"
            y1="80"
            x2="86"
            y2="102"
            stroke="var(--bg)"
            strokeWidth="3"
          />
          <line
            x1="114"
            y1="71"
            x2="126"
            y2="93"
            stroke="var(--bg)"
            strokeWidth="3"
          />
          <line
            x1="154"
            y1="62"
            x2="166"
            y2="84"
            stroke="var(--bg)"
            strokeWidth="3"
          />
          {/* Gold Verified seal */}
          <circle
            cx="176"
            cy="166"
            r="30"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M163 166 L172 175 L190 157"
            stroke="#16121c"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "IMG-SAF-02":
      return (
        <svg {...svgProps}>
          <rect
            x="86"
            y="54"
            width="116"
            height="142"
            rx="12"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <rect
            x="108"
            y="78"
            width="22"
            height="22"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="2.5"
          />
          <rect
            x="156"
            y="78"
            width="22"
            height="22"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="2.5"
          />
          <rect
            x="108"
            y="114"
            width="22"
            height="22"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="2.5"
          />
          <rect
            x="156"
            y="114"
            width="22"
            height="22"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="2.5"
          />
          <rect
            x="132"
            y="156"
            width="24"
            height="40"
            rx="4"
            fill="var(--accent)"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <circle
            cx="206"
            cy="76"
            r="28"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M194 76 L202 84 L218 67"
            stroke="#16121c"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "IMG-SAF-03":
      return (
        <svg {...svgProps}>
          <rect
            x="52"
            y="56"
            width="216"
            height="110"
            rx="20"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M84 166 L68 194 L112 166"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {[88, 110, 132, 154, 176, 198, 220].map((cx) => (
            <circle key={cx} cx={cx} cy="111" r="6.5" fill="var(--spotlight)" />
          ))}
          <rect
            x="216"
            y="38"
            width="38"
            height="32"
            rx="8"
            fill="var(--accent)"
          />
          <path
            d="M225 38 V30 C225 22 245 22 245 30 V38"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "IMG-SAF-04":
      return (
        <svg {...svgProps}>
          <path
            d="M96 198 V52 C96 44 102 38 110 38 H186 C194 38 200 44 200 52 V198"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="72"
            y1="198"
            x2="248"
            y2="198"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx="148"
            cy="108"
            r="14"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path
            d="M142 122 L148 110 L154 122 L152 140 H144 Z"
            fill="var(--accent)"
          />
          <rect
            x="184"
            y="88"
            width="84"
            height="58"
            rx="14"
            fill="var(--bg)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="202"
            y1="112"
            x2="250"
            y2="112"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="202"
            y1="126"
            x2="236"
            y2="126"
            stroke="currentColor"
            strokeOpacity="0.4"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "IMG-SAF-05":
      return (
        <svg {...svgProps}>
          <rect
            x="52"
            y="64"
            width="170"
            height="96"
            rx="18"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line
            x1="78"
            y1="100"
            x2="188"
            y2="100"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="78"
            y1="122"
            x2="156"
            y2="122"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Crimson flag + shield */}
          <line
            x1="216"
            y1="54"
            x2="216"
            y2="180"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M216 58 H274 L258 80 L274 102 H216 Z"
            fill="var(--accent)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle
            cx="216"
            cy="180"
            r="10"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
        </svg>
      );

    case "IMG-SAF-06":
      return (
        <svg {...svgProps}>
          {/* Protective shield */}
          <path
            d="M160 32 L244 64 V124 C244 170 206 198 160 214 C114 198 76 170 76 124 V64 Z"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Guardian figure + minor figure */}
          <circle
            cx="136"
            cy="96"
            r="16"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path
            d="M110 154 C110 132 162 132 162 154"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx="186"
            cy="112"
            r="12"
            fill="var(--accent)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path
            d="M168 158 C168 140 204 140 204 158"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "IMG-FAQ-01":
      return (
        <svg {...svgProps} viewBox="0 0 240 240">
          <path
            d="M84 82 C84 52 158 52 158 86 C158 112 120 116 120 144"
            stroke="var(--accent)"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M84 82 C84 52 158 52 158 86 C158 112 120 116 120 144"
            stroke="var(--bg)"
            strokeWidth="8"
            strokeDasharray="6 10"
            strokeLinecap="butt"
          />
          <circle
            cx="120"
            cy="180"
            r="14"
            fill="var(--spotlight)"
            stroke="currentColor"
            strokeWidth="3"
          />
        </svg>
      );

    case "IMG-CON-01":
      return (
        <svg {...svgProps} viewBox="0 0 240 240">
          <path
            d="M36 120 L204 48 L156 192 L116 144 L36 120 Z"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M204 48 L116 144 L116 184 L138 164"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="88" cy="112" r="6" fill="var(--spotlight)" />
        </svg>
      );

    case "IMG-404-01":
    default:
      return (
        <svg {...svgProps}>
          {/* Empty spotlight beam */}
          <polygon
            points="160,18 92,188 228,188"
            fill="var(--spotlight)"
            fillOpacity="0.16"
          />
          <ellipse
            cx="160"
            cy="188"
            rx="74"
            ry="18"
            fill="var(--spotlight)"
            fillOpacity="0.28"
            stroke="var(--spotlight)"
            strokeWidth="2.5"
          />
          {/* Resting clapperboard */}
          <rect
            x="116"
            y="144"
            width="88"
            height="48"
            rx="8"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            d="M116 144 L196 122 L202 134 L122 156 Z"
            fill="var(--accent)"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
