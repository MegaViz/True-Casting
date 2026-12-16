/**
 * JSON-LD structured-data injector. `serializeJsonLd` escapes `<` so embedded
 * `</script>` sequences in content cannot break out of the script tag.
 */
interface JsonLdProps {
  data: Record<string, unknown>;
}

const serializeJsonLd = (data: JsonLdProps["data"]): string =>
  JSON.stringify(data).replaceAll("<", "\\u003c");

export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD must be raw; serializeJsonLd escapes < so content cannot close the script tag
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
