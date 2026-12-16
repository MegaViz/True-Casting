import {
  generateFAQSchema,
  type FAQItem,
} from "@/lib/shared/seo/schema-generator";
import { JsonLd } from "./json-ld";

interface FAQSchemaProps {
  faqs: FAQItem[];
}

/**
 * FAQ Schema component - renders JSON-LD for FAQPage
 * Use this component on any page with FAQ content
 */
export function FAQSchema({ faqs }: FAQSchemaProps) {
  const schema = generateFAQSchema(faqs);

  return <JsonLd data={schema} />;
}
