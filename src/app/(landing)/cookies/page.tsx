/**
 * Cookie policy (/cookies, §11.7).
 */
import { LegalLayout } from "@/app/(landing)/components/legal-layout";
import { project } from "@/config/project";

export default function CookiePolicyPage() {
  return (
    <LegalLayout
      path="/cookies"
      title="Cookie Policy"
      lastUpdated="November 27, 2026"
      summary="How cookies and similar technologies work on the website and how you control them."
    >
      <h2 id="introduction">1. Introduction</h2>
      <p>
        This Cookie Policy explains how {project.legalName} (&quot;we&quot;,
        &quot;us&quot; and &quot;our&quot;) uses cookies and similar
        technologies to recognize you when you visit {project.name} at{" "}
        {project.domain} (&quot;Website&quot;). It explains what these
        technologies are and why we use them, as well as your rights to control
        our use of them.
      </p>

      <h2 id="what-are-cookies">2. What are cookies?</h2>
      <p>
        Cookies are small data files that are placed on your computer or mobile
        device when you visit a website. Cookies are widely used by website
        owners in order to make their websites work, or to work more
        efficiently, as well as to provide reporting information.
      </p>
      <p>
        Cookies set by the website owner (in this case, {project.legalName}) are
        called &quot;first-party cookies&quot;. Cookies set by parties other
        than the website owner are called &quot;third-party cookies&quot;.
        Third-party cookies enable third-party features or functionality to be
        provided on or through the website (e.g., advertising, interactive
        content, and analytics).
      </p>

      <h2 id="why-we-use-cookies">3. Why do we use cookies?</h2>
      <p>
        We use first- and third-party cookies for several reasons. Some cookies
        are required for technical reasons in order for our Website to operate,
        and we refer to these as &quot;essential&quot; or &quot;strictly
        necessary&quot; cookies. Other cookies also enable us to track and
        target the interests of our users to enhance the experience on our
        Online Properties. Third parties serve cookies through our Website for
        advertising, analytics, and other purposes.
      </p>

      <h2 id="types-of-cookies">4. Types of cookies we use</h2>

      <h3 id="essential-cookies">Essential website cookies</h3>
      <p>
        These cookies are strictly necessary to provide you with services
        available through our Website and to use some of its features, such as
        access to secure areas.
      </p>

      <h3 id="analytics-cookies">Analytics and customization cookies</h3>
      <p>
        These cookies collect information that is used either in aggregate form
        to help us understand how our Website is being used or how effective our
        marketing campaigns are, or to help us customize our Website for you.
      </p>

      <h3 id="functional-cookies">Functional cookies</h3>
      <p>
        These are used to recognize you when you return to our Website. This
        enables us to personalize our content for you, greet you by name, and
        remember your preferences (for example, your choice of language or
        region).
      </p>

      <h2 id="controlling-cookies">5. How can you control cookies?</h2>
      <p>
        You have the right to decide whether to accept or reject cookies. You
        can exercise your cookie rights by setting your preferences in the
        Cookie Consent Manager. The Cookie Consent Manager allows you to select
        which categories of cookies you accept or reject. Essential cookies
        cannot be rejected as they are strictly necessary to provide you with
        services.
      </p>
      <p>
        If you choose to reject cookies, you may still use our website though
        your access to some functionality and areas of our website may be
        restricted. You may also set or amend your web browser controls to
        accept or refuse cookies.
      </p>

      <h2 id="updates">6. Updates to this policy</h2>
      <p>
        We may update this Cookie Policy from time to time in order to reflect,
        for example, changes to the cookies we use or for other operational,
        legal, or regulatory reasons. Please therefore re-visit this Cookie
        Policy regularly to stay informed about our use of cookies and related
        technologies.
      </p>

      <h2 id="contact">7. Contact us</h2>
      <p>
        If you have any questions about our use of cookies or other
        technologies, please email us at:
      </p>
      <p>
        <strong>{project.legalName}</strong>
        <br />
        {project.supportEmail}
      </p>
    </LegalLayout>
  );
}
