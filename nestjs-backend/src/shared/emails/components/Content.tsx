/** Typography and content blocks shared by every template. */
import { Heading as H, Section, Text } from "@react-email/components";
import type * as React from "react";
import { Button } from "./Button";
import { colors, fonts, text } from "./theme";

export const Heading = ({ children }: { children: React.ReactNode }) => (
  <H as="h1" className="tc-ink" style={text.heading}>
    {children}
  </H>
);

export const Paragraph = ({ children }: { children: React.ReactNode }) => (
  <Text className="tc-text" style={text.body}>
    {children}
  </Text>
);

export const Cta = ({ href, label }: { href: string; label: string }) => (
  <Section style={{ margin: "20px 0 24px" }}>
    <Button href={href}>{label}</Button>
  </Section>
);

/** One-time code: large, spaced monospace digits with the expiry line under it. */
export const CodeBlock = ({
  code,
  expiry,
}: {
  code: string;
  expiry: string;
}) => (
  <Section className="tc-raised" style={styles.well}>
    <Text className="tc-ink" style={styles.code}>
      {code}
    </Text>
    <Text className="tc-muted" style={{ ...text.small, textAlign: "center" }}>
      {expiry}
    </Text>
  </Section>
);

/** Key/value rows (invoice number, amount, when a change happened). */
export const DetailList = ({
  rows,
}: {
  rows: { label: string; value: string }[];
}) => (
  <Section className="tc-raised" style={styles.well}>
    {rows.map((row) => (
      <Text key={row.label} className="tc-text" style={styles.row}>
        <span className="tc-muted" style={{ color: colors.muted }}>
          {row.label}
        </span>
        <br />
        <strong className="tc-ink" style={{ color: colors.ink }}>
          {row.value}
        </strong>
      </Text>
    ))}
  </Section>
);

/** "If this wasn't you…" security footnote. */
export const Notice = ({ children }: { children: React.ReactNode }) => (
  <Section className="tc-rule" style={styles.notice}>
    <Text className="tc-muted" style={text.small}>
      {children}
    </Text>
  </Section>
);

const styles = {
  well: {
    backgroundColor: colors.raised,
    border: `1px solid ${colors.border}`,
    borderRadius: "10px",
    padding: "16px 20px",
    margin: "8px 0 20px",
  },
  code: {
    fontFamily: fonts.mono,
    fontSize: "32px",
    lineHeight: "40px",
    letterSpacing: "8px",
    fontWeight: 700,
    color: colors.ink,
    textAlign: "center" as const,
    margin: "4px 0 6px",
  },
  row: { ...text.body, fontSize: "14px", margin: "0 0 10px" },
  notice: {
    borderTop: `1px solid ${colors.border}`,
    padding: "14px 0 0",
    margin: "8px 0 0",
  },
};
