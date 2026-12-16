const templates: Readonly<Record<string, readonly string[]>> = {
  "application.shortlisted": ["companyName", "listingTitle"],
  "application.selected": ["companyName", "listingTitle"],
  "listing.approved": ["listingTitle"],
  "listing.rejected": ["listingTitle", "reason"],
  "listing.removed": ["listingTitle", "reason"],
  "listing.match": ["listingTitle"],
  "company.verified": ["credits"],
  "company.rejected": ["reason"],
  "kyc.approved": [],
  "kyc.rejected": ["reason"],
  "guardian.approved": [],
  "guardian.rejected": ["reason"],
};

export function whatsappTemplate(
  type: string,
  locale: string,
  params: Record<string, unknown>,
) {
  if (!Object.hasOwn(templates, type)) return null;
  const keys = templates[type] ?? [];
  const parameters = keys.map((key) => {
    const value = params[key];
    const text =
      typeof value === "string" || typeof value === "number"
        ? String(value).replace(/\s+/g, " ").trim()
        : "";
    return { type: "text", text: text || "—" };
  });
  return {
    name: type.replaceAll(".", "_"),
    language: { code: locale === "te" || locale === "hi" ? locale : "en" },
    ...(parameters.length
      ? { components: [{ type: "body", parameters }] }
      : {}),
  };
}
