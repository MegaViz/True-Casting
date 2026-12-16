/** Translator bound to the recipient's locale (core/i18n, English fallback). */
export type T = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export interface TemplateProps<P> {
  t: T;
  props: P;
  locale: string;
  /** Only for non-mandatory notification emails. */
  unsubscribeUrl?: string;
}

export const formatWhen = (iso: string | undefined, locale: string): string => {
  const date = iso ? new Date(iso) : new Date();
  return new Intl.DateTimeFormat(`${locale}-IN`, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
};
