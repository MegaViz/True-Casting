/**
 * Privacy policy (/privacy, §11.7):
 * Includes the "In plain words" callout box at the top + existing template copy.
 */
import { LegalLayout } from "@/app/(landing)/components/legal-layout";
import { project } from "@/config/project";

export default function PrivacyPage() {
  return (
    <LegalLayout
      path="/privacy"
      title="Privacy Policy"
      lastUpdated="November 27, 2026"
      summary="How we collect, use, protect, and share information across our website and mobile apps."
    >
      <div className="mb-10 rounded-[20px] border border-(--spotlight)/50 bg-(--spotlight-soft)/55 p-6 text-foreground">
        <p className="mb-2 text-sm font-semibold text-(--spotlight-ink)">
          In plain words
        </p>
        <p className="mb-0 text-[15px] leading-relaxed text-foreground/90">
          We collect what we need to run {project.name}: your account, profile
          and the content you upload. We don&apos;t show your contact details to
          companies until you&apos;re selected, and we don&apos;t sell your
          personal data.
        </p>
      </div>

      <h2 id="introduction">1. Introduction</h2>
      <p>
        {project.legalName} (&quot;we&quot;, &quot;our&quot; or &quot;us&quot;)
        operates {project.name}, a marketplace for brand collaborations and
        casting calls, through our website and mobile apps. This policy explains
        what information we collect, how we use it, and the choices you have.
      </p>

      <h2 id="collection">2. Information we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> name, mobile number, email address,
          role (talent or company) and language preference.
        </li>
        <li>
          <strong>Profile data (talent):</strong> stage name, gender, date of
          birth, city, languages, categories, interests, social media handles
          and statistics, rates, physical details, photos, showreels and
          audition videos you choose to upload.
        </li>
        <li>
          <strong>Company data:</strong> company details, representative name,
          work email, GSTIN and business verification documents.
        </li>
        <li>
          <strong>Verification data:</strong> identity documents and selfies
          submitted for ID verification, and guardian documents and consent for
          minors.
        </li>
        <li>
          <strong>Activity data:</strong> listings, applications, negotiation
          requests, chat messages, reports, credit transactions and device and
          log information such as IP address and browser type.
        </li>
      </ul>

      <h2 id="use-of-information">3. How we use your information</h2>
      <ul>
        <li>
          To create and run your account and show your profile to companies.
        </li>
        <li>
          To match talent with relevant opportunities and send status alerts.
        </li>
        <li>To verify companies and talent and to protect minors.</li>
        <li>
          To keep the platform safe: masking contact details in chat, detecting
          offensive language, and handling reports.
        </li>
        <li>To process credits, refunds and invoices.</li>
        <li>To meet legal obligations and enforce our terms.</li>
      </ul>

      <h2 id="disclosure">4. Who we share it with</h2>
      <ul>
        <li>
          <strong>Other users:</strong> companies see the profiles of talent who
          are visible or who apply to their listings. Contact details stay
          masked in chat until the talent is selected.
        </li>
        <li>
          <strong>Service providers:</strong> hosting, storage, email delivery,
          messaging, verification and payment providers that process data on our
          behalf.
        </li>
        <li>
          <strong>Authorities:</strong> where required by law or to protect the
          safety of users.
        </li>
      </ul>
      <p>We do not sell your personal data.</p>

      <h2 id="children">5. Children</h2>
      <p>
        Users under 18 can join only through a parent or guardian who creates
        and runs the account. A minor&apos;s profile stays hidden until guardian
        ID and consent are approved, is never shown to unverified companies, and
        chats are routed to the guardian.
      </p>

      <h2 id="retention">6. Retention and your rights</h2>
      <p>
        We keep your data while your account is active and as long as needed for
        the purposes above or by law. You can access, correct or delete your
        data, and withdraw consent, by contacting us. Some records (for example,
        invoices) must be kept for legal reasons. Sign-in and security events
        (for example, when and from which IP address someone signed in or
        changed their password or two-factor settings) are kept for 180 days to
        protect accounts and then deleted. They never contain passwords or
        codes.
      </p>

      <h2 id="security">7. Security</h2>
      <p>
        We use administrative, technical and physical safeguards, including
        encryption in transit and hashed credentials. No system is perfectly
        secure; please tell us immediately if you suspect misuse of your
        account.
      </p>
      <p>
        Where end-to-end encryption is turned on for a conversation between a
        company and a talent, the text of new messages is encrypted on your
        device and only the people in that conversation can read it; we store it
        in a form we cannot read. Messages sent before encryption started,
        agreed terms, system notices, shared post links, and details such as who
        talks to whom and when are not end-to-end encrypted. If you report an
        encrypted message, your app sends us the messages you report so our
        safety team can review them. Support conversations are not end-to-end
        encrypted.
      </p>

      <h2 id="contact">8. Contact us</h2>
      <p>
        Questions about this policy or your data:
        <br />
        <strong>{project.legalName}</strong>
        <br />
        {project.supportEmail}
      </p>
    </LegalLayout>
  );
}
