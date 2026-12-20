import { JsonLd } from "@/components/seo/json-ld";
import {
  type FAQItem,
  generateFAQSchema,
} from "@/lib/shared/seo/schema-generator";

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
