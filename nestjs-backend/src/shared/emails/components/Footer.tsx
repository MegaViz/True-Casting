import { Link, Section, Text } from "@react-email/components";
import { brand, text } from "./theme";

export interface FooterProps {
  /** Why the recipient got this email (localised). */
  reason: string;
  /** Localised "Privacy" / "Unsubscribe" labels and the support line. */
  supportLine: { privacy: string; unsubscribe: string; help: string };
  /** Only on non-mandatory notification emails (Q-E5). */
  unsubscribeUrl?: string;
}

/** Legal name, reason, privacy and (where allowed) unsubscribe. No third-party images (Q-E4). */
export const Footer = ({
  reason,
  supportLine,
  unsubscribeUrl,
}: FooterProps) => (
  <Section>
    <Text className="tc-muted" style={styles.line}>
      {reason}
    </Text>
    <Text className="tc-muted" style={styles.line}>
      {supportLine.help}{" "}
      <Link href={`mailto:${brand.supportEmail}`} style={styles.link}>
        {brand.supportEmail}
      </Link>
    </Text>
    <Text className="tc-muted" style={styles.line}>
      © {new Date().getFullYear()} {brand.company} ·{" "}
      <Link href={brand.privacyUrl} style={styles.link}>
        {supportLine.privacy}
      </Link>
      {unsubscribeUrl ? (
        <>
          {" · "}
          <Link href={unsubscribeUrl} style={styles.link}>
            {supportLine.unsubscribe}
          </Link>
        </>
      ) : null}
    </Text>
  </Section>
);

const styles = {
  line: { ...text.small, margin: "0 0 6px" },
  link: { color: "inherit", textDecoration: "underline" },
};
