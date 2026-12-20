/**
 * Authoritative site-wide FAQ data organized by category for /, /faq,
 * /talent, /companies, /brand-collabs, /casting-calls, /pricing, and /guardians.
 * Every answer leads with a direct, answer-ready first sentence (§4.4).
 */

import type { FAQItem } from "@/app/(landing)/utils/schema-generator";
import { project } from "@/config/project";

export type FaqCategory =
  | "General"
  | "Talent"
  | "Companies"
  | "Credits"
  | "Safety"
  | "Minors";

export interface CategorizedFaqItem extends FAQItem {
  id: string;
  category: FaqCategory;
  tags?: ("collab" | "casting")[];
}

export const FAQ_CATEGORIES: readonly FaqCategory[] = [
  "General",
  "Talent",
  "Companies",
  "Credits",
  "Safety",
  "Minors",
] as const;

/**
 * The 6 core Home page FAQs matching MARKETING_BLUEPRINT §2 S9 and §4.4 verbatim.
 */
export const homeFaqData: readonly FAQItem[] = [
  {
    question: `Is ${project.name} free for talent?`,
    answer: `Yes. Joining, building a profile and applying are free. ${project.name} takes nothing from your pay.`,
  },
  {
    question: "How do I know a casting call is real?",
    answer: `Every company on ${project.name} is verified with business proof, and every listing is reviewed by a person before it goes live. No genuine casting call asks you to pay or share your number first.`,
  },
  {
    question: "Who can see my phone number?",
    answer:
      "Nobody, until you're selected. Phone numbers, emails, social handles and links are hidden in chat until a company marks you selected for that role.",
  },
  {
    question: `How do companies pay to use ${project.name}?`,
    answer:
      "Posting, receiving applications, viewing profiles and searching talent are free. One credit opens a chat with one talent for one post. If the talent doesn't reply within 72 hours, the credit is refunded automatically.",
  },
  {
    question: "Can child artists join?",
    answer:
      "Yes, through a parent or guardian, who owns the account. A child's profile stays hidden until the guardian's ID and consent are approved, and all chats go to the guardian.",
  },
  {
    question: "Is there an app?",
    answer:
      "You can create your profile, apply to opportunities, and manage hiring on the web today. Mobile apps for Android and iOS are coming soon.",
  },
] as const;

export const categorizedFaqData: readonly CategorizedFaqItem[] = [
  // General (1–4)
  {
    id: "what-is-platform",
    category: "General",
    question: `What is ${project.name}?`,
    answer: `${project.name} is a free app for finding casting calls and brand collaborations in Hyderabad. Talent build one profile and apply to roles from verified companies. Companies post for free and pay one credit only to start a chat.`,
  },
  {
    id: "where-available",
    category: "General",
    question: `Where is ${project.name} available?`,
    answer: `${project.name} is now open in Hyderabad and the Telugu industry. We will expand to more cities over time.`,
  },
  {
    id: "is-there-an-app",
    category: "General",
    question: "Is there an app?",
    answer:
      "You can create your profile, apply to opportunities, and manage hiring on the web today. Mobile apps for Android and iOS are coming soon.",
  },
  {
    id: "supported-languages",
    category: "General",
    question: "Which languages are supported?",
    answer: `${project.name} is available in English today. Telugu and Hindi support are coming soon.`,
  },

  // Talent (5–13)
  {
    id: "free-for-talent",
    category: "Talent",
    tags: ["collab", "casting"],
    question: `Is ${project.name} free for talent?`,
    answer: `Yes. Joining, building a profile and applying are free. ${project.name} takes nothing from your pay.`,
  },
  {
    id: "who-can-join",
    category: "Talent",
    question: "Who can join as talent?",
    answer:
      "Actors, influencers, models, dancers, anchors, voice artists, directors, musicians, cinematographers, editors, makeup artists and crew can join. Child artists join through a parent or guardian.",
  },
  {
    id: "separate-profiles",
    category: "Talent",
    tags: ["collab", "casting"],
    question: "Do I need separate profiles for collabs and casting calls?",
    answer:
      "No. One profile has a Creator tab and a Casting tab, so you can pick every category that fits you.",
  },
  {
    id: "collab-vs-casting",
    category: "Talent",
    tags: ["collab", "casting"],
    question:
      "What's the difference between a brand collab and a casting call?",
    answer:
      "A brand collab is paid or barter work promoting a brand on social media. A casting call is a role in a film, streaming show (OTT) or ad, and may ask for an audition video.",
  },
  {
    id: "negotiate-budget",
    category: "Talent",
    tags: ["collab"],
    question: "Can I negotiate the budget?",
    answer:
      "Yes. You can send your preferred amount with a reason, and the company accepts or declines directly in the app.",
  },
  {
    id: "application-status",
    category: "Talent",
    tags: ["casting"],
    question: "How do I know where my application stands?",
    answer:
      "Every application shows its status (Applied, Shortlisted, Selected or Declined) and a timeline, with notifications whenever it changes.",
  },
  {
    id: "message-company-first",
    category: "Talent",
    question: "Can a company message me without applying?",
    answer:
      "Only companies can start a chat, and each one costs them a credit, so you only hear from companies that are serious.",
  },
  {
    id: "id-verification-talent",
    category: "Talent",
    tags: ["casting"],
    question: "Do I need to verify my ID?",
    answer: `Yes. Everyone on ${project.name} is ID-checked (Aadhaar or PAN plus a selfie, reviewed by our team) before they can apply.`,
  },
  {
    id: "how-talent-gets-paid",
    category: "Talent",
    tags: ["collab"],
    question: "How do I get paid?",
    answer:
      "You agree the amount, deliverables and dates with the company in chat; payment is made directly between you, outside the app.",
  },

  // Companies (14–19)
  {
    id: "cost-for-companies",
    category: "Companies",
    question: "How do companies pay?",
    answer:
      "Posting, receiving applications, viewing profiles and searching talent are free. One credit opens a chat with one talent for one post. If the talent doesn't reply within 72 hours, the credit is refunded automatically.",
  },
  {
    id: "why-verify-company",
    category: "Companies",
    tags: ["casting"],
    question: "Why do I need to verify my company?",
    answer: `Every company on ${project.name} is verified with work email and business proof before it can post anything. Verification protects talent and builds trust before you start a conversation.`,
  },
  {
    id: "post-before-verified",
    category: "Companies",
    tags: ["collab"],
    question: "Can I post before my company is verified?",
    answer: `No. Every company on ${project.name} must complete business verification before publishing brand collabs or casting calls.`,
  },
  {
    id: "are-listings-reviewed",
    category: "Companies",
    question: "Are opportunities reviewed before going live?",
    answer:
      "Yes. Every listing is reviewed by a person before it goes live. If we reject one, we tell you why so you can edit and resubmit.",
  },
  {
    id: "search-for-talent",
    category: "Companies",
    question: "Can I search for talent instead of waiting for applications?",
    answer:
      "Yes. Verified companies can search visible talent profiles with filters and save candidates to shortlists for free.",
  },
  {
    id: "featured-listing",
    category: "Companies",
    question: "What is a Featured listing?",
    answer:
      "A Featured listing appears higher in the feed for matching talent when the feature is enabled.",
  },

  // Credits (20–22)
  {
    id: "how-credits-work",
    category: "Credits",
    question: "How do credits work?",
    answer:
      "One credit opens a chat with one talent for one post, and that chat stays open for that post at no extra cost.",
  },
  {
    id: "no-reply-refund",
    category: "Credits",
    question: "What if the talent doesn't reply?",
    answer:
      "If the talent does not reply within 72 hours, your credit is refunded automatically to your wallet.",
  },
  {
    id: "how-to-get-credits",
    category: "Credits",
    question: "How do companies get credits?",
    answer:
      "Verified companies receive free credits when their business proof is approved. Online credit pack purchases are not enabled in this version.",
  },

  // Safety (23–27)
  {
    id: "contact-protection",
    category: "Safety",
    question: "Who can see my phone number?",
    answer:
      "Nobody, until you're selected. Phone numbers, emails, social handles and links are hidden in chat until a company marks you selected for that role.",
  },
  {
    id: "offensive-messages",
    category: "Safety",
    question: "What happens to abusive messages?",
    answer:
      "Abusive messages are flagged to our safety team automatically with context, and moderators can warn, suspend or block the sender.",
  },
  {
    id: "how-to-report",
    category: "Safety",
    question: "How do I report someone?",
    answer:
      "Use Report on any chat, profile or listing, choose a reason and submit. You can also block any account immediately.",
  },
  {
    id: "photos-files-in-chat",
    category: "Safety",
    question: "Can I share photos or files in chat?",
    answer:
      "No. Chat is text-only in this version, which prevents unwanted media and keeps conversations safer.",
  },
  {
    id: "ad-disclosure-meaning",
    category: "Safety",
    tags: ["collab"],
    question: "What does the #ad disclosure mean?",
    answer:
      "Brand collabs include the ASCI #ad disclosure so sponsored content is clearly labelled. You accept the disclosure before applying.",
  },

  // Minors (28–30)
  {
    id: "can-children-use",
    category: "Minors",
    tags: ["casting"],
    question: "Can child artists join?",
    answer:
      "Yes, through a parent or guardian, who owns the account. A child's profile stays hidden until the guardian's ID and consent are approved, and all chats go to the guardian.",
  },
  {
    id: "guardian-documents",
    category: "Minors",
    question: "What does a guardian need to submit?",
    answer:
      "A parent or guardian submits their ID, the child's ID, proof of relationship and signed consent. The child's profile stays hidden until approved.",
  },
  {
    id: "who-sees-child-profile",
    category: "Minors",
    question: "Who can see my child's profile?",
    answer:
      "Only verified companies can see an approved child profile, and every chat about your child routes directly to you as the guardian.",
  },
] as const;

export const faqData: FAQItem[] = categorizedFaqData.map(
  ({ question, answer }) => ({ question, answer }),
);

export function getFaqsByCategories(
  categories: readonly FaqCategory[],
  limit?: number,
): FAQItem[] {
  const filtered = categorizedFaqData.filter((item) =>
    categories.includes(item.category),
  );
  const sliced =
    typeof limit === "number" ? filtered.slice(0, limit) : filtered;
  return sliced.map(({ question, answer }) => ({ question, answer }));
}

export function getFaqsByTag(tag: "collab" | "casting", limit = 4): FAQItem[] {
  return categorizedFaqData
    .filter((item) => item.tags?.includes(tag))
    .slice(0, limit)
    .map(({ question, answer }) => ({ question, answer }));
}
