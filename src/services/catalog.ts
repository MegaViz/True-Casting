/** Public reference data, app config and auth config (long stale times). */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { keys } from "@/lib/api/keys";
import type { AppConfig, Catalog } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { resolveIndiaCities } from "@truecasting/shared/india-districts";
import { resolveIndiaLanguages } from "@truecasting/shared/india-languages";

export function useCatalog() {
  const { user } = useAuth();
  const locale = user?.locale ?? "en";
  return useQuery({
    queryKey: keys.catalog(locale),
    queryFn: async () => {
      const data = await api.get<Catalog>("/public/catalog", {
        auth: false,
        query: { locale },
      });
      return {
        ...data,
        cities: [...resolveIndiaCities(data.cities)],
        languages: resolveIndiaLanguages(data.languages),
      };
    },
    staleTime: 5 * 60_000,
  });
}

export function useAppConfig() {
  return useQuery({
    queryKey: keys.appConfig,
    queryFn: () => api.get<AppConfig>("/public/app-config", { auth: false }),
    staleTime: 60_000,
  });
}

/** Lookup helpers for rendering codes from the catalog. */
export function catalogLookups(catalog: Catalog | undefined) {
  const map = (rows: { code: string; label: string }[] | undefined) =>
    new Map((rows ?? []).map((row) => [row.code, row.label]));
  const categories = map(catalog?.categories);
  const languages = map(catalog?.languages);
  const niches = map(catalog?.niches);
  const interests = map(catalog?.interests);
  const scene = map(catalog?.sceneComfortOptions);
  const bodyTypes = map(catalog?.bodyTypes);
  const cities = new Map(
    (catalog?.cities ?? []).map((city) => [city.id, city.label]),
  );
  const label = (lookup: Map<string, string>) => (code: string) =>
    lookup.get(code) ?? code;
  return {
    category: label(categories),
    language: label(languages),
    niche: label(niches),
    interest: label(interests),
    scene: label(scene),
    bodyType: label(bodyTypes),
    city: (id: number | null | undefined) =>
      id === null || id === undefined ? "—" : (cities.get(id) ?? `#${id}`),
  };
}
