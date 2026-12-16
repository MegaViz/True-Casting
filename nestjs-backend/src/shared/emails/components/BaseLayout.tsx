import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
} from "@react-email/components";
import type * as React from "react";
import { project } from "../../../config/project";
import { Footer, type FooterProps } from "./Footer";
import { brand, colors, dark, fonts, RTL_LOCALES } from "./theme";

export interface BaseLayoutProps extends FooterProps {
  preview: string;
  locale: string;
  children: React.ReactNode;
}

/**
 * Dark mode: prefers-color-scheme (Apple Mail, some others) plus Outlook.com's
 * [data-ogsc]/[data-ogsb]. Gmail apps invert on their own; colours and the
 * padded PNG wordmark are chosen to stay legible when they do.
 */
const DARK_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap');
@media only screen and (max-width: 600px) { .tc-shell { width: 100% !important; } .tc-pad { padding-left: 20px !important; padding-right: 20px !important; } }
@media (prefers-color-scheme: dark) {
  .tc-body, .tc-shell { background-color: ${dark.canvas} !important; }
  .tc-card { background-color: ${dark.card} !important; border-color: ${dark.border} !important; }
  .tc-ink { color: ${dark.ink} !important; }
  .tc-text { color: ${dark.text} !important; }
  .tc-muted, .tc-muted a { color: ${dark.muted} !important; }
  .tc-raised { background-color: ${dark.raised} !important; border-color: ${dark.border} !important; }
  .tc-rule { border-color: ${dark.border} !important; }
  .tc-light { display: none !important; } .tc-dark { display: block !important; }
}
[data-ogsc] .tc-ink { color: ${dark.ink} !important; }
[data-ogsc] .tc-text { color: ${dark.text} !important; }
[data-ogsc] .tc-muted, [data-ogsc] .tc-muted a { color: ${dark.muted} !important; }
[data-ogsb] .tc-body, [data-ogsb] .tc-shell { background-color: ${dark.canvas} !important; }
[data-ogsb] .tc-card { background-color: ${dark.card} !important; }
[data-ogsb] .tc-raised { background-color: ${dark.raised} !important; }
`;

export const BaseLayout = ({
  preview,
  locale,
  children,
  reason,
  unsubscribeUrl,
  supportLine,
}: BaseLayoutProps) => (
  <Html lang={locale} dir={RTL_LOCALES.includes(locale) ? "rtl" : "ltr"}>
    <Head>
      <meta name="color-scheme" content="light dark" />
      <meta name="supported-color-schemes" content="light dark" />
      <style>{DARK_CSS}</style>
    </Head>
    <Preview>{preview}</Preview>
    <Body className="tc-body" style={styles.body}>
      <Container className="tc-shell" style={styles.container}>
        <Section className="tc-pad" style={styles.header}>
          <Link href={brand.website} style={styles.logoLink}>
            <Img
              className="tc-light"
              src={project.logos.emailWordmark}
              width="150"
              height="30"
              alt={brand.productName}
              style={styles.logo}
            />
            <Img
              className="tc-dark"
              src={project.logos.emailWordmarkDark}
              width="150"
              height="30"
              alt={brand.productName}
              style={styles.darkLogo}
            />
          </Link>
        </Section>
        <Section className="tc-card tc-pad" style={styles.card}>
          {children}
        </Section>
        <Section className="tc-pad" style={styles.footer}>
          <Footer
            reason={reason}
            unsubscribeUrl={unsubscribeUrl}
            supportLine={supportLine}
          />
        </Section>
      </Container>
    </Body>
  </Html>
);

const styles = {
  body: {
    backgroundColor: colors.canvas,
    margin: "0",
    padding: "0",
    fontFamily: fonts.sans,
    color: colors.text,
    WebkitFontSmoothing: "antialiased" as const,
  },
  container: { margin: "0 auto", padding: "32px 12px", maxWidth: "600px" },
  header: { padding: "0 32px 20px" },
  logoLink: { textDecoration: "none", display: "inline-block" },
  logo: { display: "block", border: "none" },
  darkLogo: { display: "none", border: "none" },
  card: {
    backgroundColor: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: "12px",
    padding: "32px 32px 20px",
  },
  footer: { padding: "20px 32px 0" },
};
