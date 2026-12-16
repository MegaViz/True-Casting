import { Button as ReactEmailButton } from "@react-email/components";
import type * as React from "react";
import { colors, fonts } from "./theme";

interface ButtonProps {
  children: React.ReactNode;
  href: string;
}

/** Bulletproof CTA (React Email adds the mso padding for Outlook). One per email. */
export const Button = ({ children, href }: ButtonProps) => (
  <ReactEmailButton href={href} style={styles.button}>
    {children}
  </ReactEmailButton>
);

const styles = {
  button: {
    backgroundColor: colors.accentStrong,
    borderRadius: "8px",
    color: colors.accentText,
    fontFamily: fonts.sans,
    fontSize: "15px",
    fontWeight: 700,
    lineHeight: "20px",
    textDecoration: "none",
    textAlign: "center" as const,
    display: "inline-block",
    padding: "12px 24px",
  },
};
