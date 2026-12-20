import type { FAQItem } from "@/app/(landing)/utils/schema-generator";
import { project } from "@/config/project";

/**
 * Direct-answer FAQ blocks for /features: each answer leads with a direct
 * answer in the first sentence for featured snippets and AI answer engines.
 */
export const featuresFaqs: FAQItem[] = [
  {
    question: `What is the difference between a brand collab and a casting call on ${project.name}?`,
    answer:
      "A brand collab is paid or barter work promoting a brand on social media, showing the ASCI #ad disclosure. A casting call is a role in a film, streaming show (OTT) or ad from a verified company, with scene and content disclosures shown before you apply.",
  },
  {
    question: "What is included in a talent profile?",
    answer:
      "One profile covers both worlds: basic details, categories and interest badges; a Creator tab with platforms, niche, sample reels and a rate card; and a Casting tab with physical details, three photos, a showreel, scene comfort and a day rate.",
  },
  {
    question: "How do credits work for companies?",
    answer:
      "Posting and reviewing applicants are free, and one credit opens a chat with one talent for one post. If the talent does not reply within 72 hours, the credit is refunded automatically.",
  },
  {
    question: "How does talent search work?",
    answer:
      "Verified companies can search visible talent profiles using filters such as category, city, language, age and gender, view full profiles for free, and save candidates to shortlists.",
  },
];
