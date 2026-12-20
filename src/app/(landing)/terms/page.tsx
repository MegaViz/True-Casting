/**
 * Terms of service (/terms, §11.7).
 */
import { LegalLayout } from "@/app/(landing)/components/legal-layout";
import { project } from "@/config/project";

export default function TermsPage() {
  return (
    <LegalLayout
      path="/terms"
      title="Terms of Service"
      lastUpdated="November 27, 2026"
      summary={`Terms governing talent, parent or guardian, and company accounts on ${project.name}.`}
    >
      <h2 id="agreement">1. Agreement to terms</h2>
      <p>
        These terms are an agreement between you and {project.legalName}{" "}
        (&quot;we&quot;, &quot;us&quot; or &quot;our&quot;) for your use of{" "}
        {project.name} on {project.domain} and our mobile apps (the
        &quot;Service&quot;). By using the Service you agree to these terms.
      </p>

      <h2 id="accounts">2. Accounts</h2>
      <ul>
        <li>You must give accurate information and keep it up to date.</li>
        <li>
          Users under 18 may use the Service only through an account created and
          run by a parent or guardian.
        </li>
        <li>You are responsible for activity on your account.</li>
      </ul>

      <h2 id="talent">3. Talent</h2>
      <p>
        Joining, building a profile and applying are free. Everyone on{" "}
        {project.name} completes an ID check before they can apply. When
        applying to a Brand Collab you agree to follow the ASCI guidelines and
        use the #ad disclosure.
      </p>

      <h2 id="companies">4. Companies</h2>
      <p>
        Posting a basic listing and viewing applicants is free. Every company is
        verified with business proof before it can post anything. Every listing
        is reviewed before it goes live and must describe the opportunity
        truthfully, including scene and content disclosures and an on-set
        guardian notice for child roles.
      </p>

      <h2 id="credits">5. Credits and payments</h2>
      <p>
        One credit unlocks chat with one talent for one listing. If the talent
        does not reply within 72 hours, the credit is refunded. Credits, plans
        and featured listings are priced as shown in the app, inclusive of
        applicable taxes, with GST invoices. Payments between companies and
        talent are agreed in chat and made outside the Service; we are not a
        party to them.
      </p>

      <h2 id="prohibited-activities">6. Prohibited activities</h2>
      <ul>
        <li>Posting fake, misleading or exploitative listings.</li>
        <li>Harassment, abusive language or unsafe requests.</li>
        <li>
          Sharing contact details to get around chat masking before selection.
        </li>
        <li>Impersonating another person or company.</li>
      </ul>
      <p>
        We may warn, suspend or block accounts and remove listings that break
        these rules.
      </p>

      <h2 id="limitation-liability">7. Limitation of liability</h2>
      <p>
        The Service connects talent and companies. To the extent permitted by
        law, we are not liable for the conduct of users or for agreements made
        between them.
      </p>

      <h2 id="contact">8. Contact us</h2>
      <p>
        <strong>{project.legalName}</strong>
        <br />
        {project.supportEmail}
      </p>
    </LegalLayout>
  );
}
