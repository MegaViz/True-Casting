/**
 * Community Guidelines page (/community-guidelines, §10.3):
 * Uses the upgraded LegalLayout with all 9 sections from docs/LANDING_REDESIGN.md.
 */
import type { Metadata } from "next";
import { LegalLayout } from "@/components/landing/legal-layout";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Community Guidelines for Talent & Companies",
  description: `Read the community guidelines for talent and companies on ${project.name}, including rules on truthful listings, respectful conduct, reporting and child safety.`,
  canonical: "/community-guidelines",
});

export default function CommunityGuidelinesPage() {
  return (
    <LegalLayout
      path="/community-guidelines"
      eyebrow="Community"
      title="Community guidelines"
      lastUpdated="November 27, 2026"
      summary={`${project.name} works when everyone can trust each other. These guidelines apply to every talent, guardian and company on the platform. Breaking them can lead to a warning, suspension, a permanent block or removal of a listing.`}
    >
      <h2 id="be-who-you-say-you-are">1. Be who you say you are</h2>
      <ul>
        <li>Use your real name or recognised stage name on talent profiles.</li>
        <li>Provide accurate company details, work email, GSTIN and proof.</li>
        <li>
          Never impersonate another person, creator, casting director or
          production house.
        </li>
      </ul>

      <h2 id="post-real-opportunities">2. Post real opportunities</h2>
      <ul>
        <li>
          Listings must describe real work, an honest pay type (paid, barter,
          affiliate or reimbursement) and real shoot or campaign dates.
        </li>
        <li>
          &ldquo;Pay to audition&rdquo;, registration charges or any fees asked
          from talent are strictly prohibited.
        </li>
        <li>
          Every company is verified before it can post anything, including Brand
          Collabs and Casting Calls.
        </li>
      </ul>

      <h2 id="disclose-honestly">3. Disclose honestly</h2>
      <ul>
        <li>
          Include clear scene and content disclosures on every Casting Call
          before talent apply.
        </li>
        <li>
          Include the ASCI #ad disclosure on Brand Collabs and honour it when
          publishing content.
        </li>
      </ul>

      <h2 id="keep-it-respectful">4. Keep it respectful</h2>
      <ul>
        <li>
          Zero tolerance for harassment, hate speech, sexual content or threats.
        </li>
        <li>
          Offensive language in chat is automatically flagged to our safety
          moderators with surrounding context for review.
        </li>
      </ul>

      <h2 id="keep-contact-in-app">
        5. Keep contact in the app until selected
      </h2>
      <ul>
        <li>
          Phone numbers, emails, social handles and links stay masked until you
          are selected for that opportunity.
        </li>
        <li>
          Do not attempt to bypass masking using spelled-out numbers, images or
          coded messages.
        </li>
      </ul>

      <h2 id="protect-minors">6. Protect minors</h2>
      <ul>
        <li>
          Child artists join only through a parent or guardian account with
          verified ID, relationship proof and consent.
        </li>
        <li>
          No direct contact with child artists: all conversations route to the
          guardian, and child roles require a guardian present on set.
        </li>
      </ul>

      <h2 id="pay-what-you-agreed">7. Pay what you agreed</h2>
      <ul>
        <li>
          Terms logged in the in-chat agreed-terms card (amount, deliverables
          and dates) are a mutual commitment.
        </li>
        <li>Fulfil agreed deliverables and pay agreed amounts on schedule.</li>
      </ul>

      <h2 id="report-dont-retaliate">8. Report, don&apos;t retaliate</h2>
      <ul>
        <li>
          Use Report and Block on any chat, profile or listing that breaks these
          rules instead of escalating in messages.
        </li>
      </ul>

      <h2 id="enforcement">9. What happens when rules are broken</h2>
      <ul>
        <li>
          Our Trust &amp; Safety moderators review every report and flagged chat
          with context.
        </li>
        <li>
          Actions include dismissing false reports, issuing a formal warning,
          suspending or blocking an account, or removing a listing.
        </li>
        <li>
          Reasons for enforcement actions are always shared with the account
          holder.
        </li>
      </ul>
    </LegalLayout>
  );
}
