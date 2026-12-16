/**
 * Reference data (categories, interests, niches, languages, cities, scene
 * comfort options, body types, disclosure texts) with per-locale cached
 * views, code validation for profile/listing writes, and the public
 * app-config document.
 */
import { Injectable } from "@nestjs/common";
import type { CategoryKind, Locale } from "@prisma/client";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import { CacheService } from "../../core/cache/cache.service";
import {
  APP_CONFIG_CACHE_KEY,
  FeatureFlagsService,
} from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { label } from "../../core/i18n/i18n.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import { referenceFallbackCatalog } from "../../scripts/reference-data";
import { MEDIA_POLICIES } from "../media/media.policy";

export const CATALOG_TAG = "catalog";

export interface CodeSets {
  talentCategories: Map<string, string>; // code → track
  companyCategories: Set<string>;
  interests: Set<string>;
  niches: Set<string>;
  languages: Set<string>;
  cities: Map<number, string>; // id → state code
  sceneComfort: Set<string>;
  bodyTypes: Set<string>;
}

const asList = <T extends { sort: number }>(rows: T[]) =>
  [...rows].sort((a, b) => a.sort - b.sort);

@Injectable()
export class CatalogService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly flags: FeatureFlagsService,
  ) {}

  /** Localised catalogue for clients (`GET /public/catalog`). */
  async catalog(locale: Locale) {
    const cacheKey = `catalog:${locale}`;
    const cached = await this.cache.get<{
      categories: {
        code: string;
        kind: CategoryKind;
        track: string;
        label: string;
      }[];
      interests: { code: string; label: string }[];
      niches: { code: string; label: string }[];
      languages: { code: string; label: string }[];
      cities: { id: number; label: string; state: string; stateCode: string }[];
      sceneComfortOptions: { code: string; label: string }[];
      bodyTypes: { code: string; label: string }[];
      disclosures: { code: string; version: number; text: string }[];
    }>(cacheKey);
    if (
      cached &&
      cached.cities.length > 0 &&
      cached.languages.length > 0 &&
      cached.categories.length > 0
    ) {
      return cached;
    }

    const [
      categories,
      interests,
      niches,
      languages,
      cities,
      scene,
      bodyTypes,
      disclosures,
    ] = await Promise.all([
      this.db.category.findMany({ where: { active: true } }),
      this.db.interest.findMany({ where: { active: true } }),
      this.db.niche.findMany({ where: { active: true } }),
      this.db.language.findMany({ where: { active: true } }),
      this.db.city.findMany({ where: { active: true } }),
      this.db.sceneComfortOption.findMany({ where: { active: true } }),
      this.db.bodyType.findMany({ where: { active: true } }),
      this.latestDisclosures(),
    ]);
    const simple = (rows: { code: string; labels: unknown; sort: number }[]) =>
      asList(rows).map((row) => ({
        code: row.code,
        label: label(row.labels, locale),
      }));
    const fallback = referenceFallbackCatalog();
    const hasDbRows =
      cities.length > 0 && languages.length > 0 && categories.length > 0;
    const orFallback = <T>(dbRows: T[], fbRows: T[]): T[] =>
      dbRows.length > 0 ? dbRows : fbRows;

    const result = {
      categories: orFallback(
        asList(categories).map((c) => ({
          code: c.code,
          kind: c.kind,
          track: c.track,
          label: label(c.labels, locale),
        })),
        fallback.categories,
      ),
      interests: orFallback(simple(interests), fallback.interests),
      niches: orFallback(simple(niches), fallback.niches),
      languages: orFallback(simple(languages), fallback.languages),
      cities: orFallback(
        asList(cities).map((c) => ({
          id: c.id,
          label: label(c.labels, locale),
          state: c.state,
          stateCode: c.stateCode,
        })),
        fallback.cities,
      ),
      sceneComfortOptions: orFallback(
        simple(scene),
        fallback.sceneComfortOptions,
      ),
      bodyTypes: orFallback(simple(bodyTypes), fallback.bodyTypes),
      disclosures: orFallback(
        disclosures.map((d) => ({
          code: d.code,
          version: d.version,
          text: label(d.body, locale),
        })),
        fallback.disclosures,
      ),
    };
    if (hasDbRows) {
      await this.cache.set(cacheKey, result, 3600, [CATALOG_TAG]);
    }
    return result;
  }

  /** Code → label lookups in one locale (exports). */
  async labelMaps(locale: Locale) {
    const catalog = await this.catalog(locale);
    const byCode = (rows: { code: string; label: string }[]) => {
      const map = new Map(rows.map((row) => [row.code, row.label]));
      return (code: string) => map.get(code) ?? code;
    };
    const cities = new Map(catalog.cities.map((c) => [c.id, c.label]));
    return {
      category: byCode(catalog.categories),
      language: byCode(catalog.languages),
      city: (id: number | null) => (id === null ? "" : (cities.get(id) ?? "")),
    };
  }

  /** Talent categories, niches and cities whose label, in any language, contains `text`. */
  async findByLabel(
    text: string,
  ): Promise<{ categories: string[]; niches: string[]; cityIds: number[] }> {
    const needle = text.trim().toLowerCase();
    const catalogs = await Promise.all(
      (["en", "te", "hi"] as const).map((locale) => this.catalog(locale)),
    );
    const hit = (row: { label: string }) =>
      row.label.toLowerCase().includes(needle);
    return {
      categories: [
        ...new Set(
          catalogs.flatMap((c) =>
            c.categories
              .filter((row) => row.kind === "TALENT" && hit(row))
              .map((row) => row.code),
          ),
        ),
      ],
      niches: [
        ...new Set(
          catalogs.flatMap((c) =>
            c.niches
              .filter(
                (row) => hit(row) || row.code.toLowerCase().includes(needle),
              )
              .map((row) => row.code),
          ),
        ),
      ],
      cityIds: [
        ...new Set(
          catalogs.flatMap((c) => c.cities.filter(hit).map((row) => row.id)),
        ),
      ],
    };
  }

  /** Active codes for validation (cached 5 min, invalidated with the catalog). */
  async codeSets(): Promise<CodeSets> {
    const cacheKey = "catalog:codes";
    type RawCodeSets = {
      talentCategories: [string, string][];
      companyCategories: string[];
      interests: string[];
      niches: string[];
      languages: string[];
      cities: [number, string][];
      sceneComfort: string[];
      bodyTypes: string[];
    };
    const cached = await this.cache.get<RawCodeSets>(cacheKey);
    const load = async (): Promise<RawCodeSets> => {
      const [
        categories,
        interests,
        niches,
        languages,
        cities,
        scene,
        bodyTypes,
      ] = await Promise.all([
        this.db.category.findMany({
          where: { active: true },
          select: { code: true, kind: true, track: true },
        }),
        this.db.interest.findMany({
          where: { active: true },
          select: { code: true },
        }),
        this.db.niche.findMany({
          where: { active: true },
          select: { code: true },
        }),
        this.db.language.findMany({
          where: { active: true },
          select: { code: true },
        }),
        this.db.city.findMany({
          where: { active: true },
          select: { id: true, stateCode: true },
        }),
        this.db.sceneComfortOption.findMany({
          where: { active: true },
          select: { code: true },
        }),
        this.db.bodyType.findMany({
          where: { active: true },
          select: { code: true },
        }),
      ]);
      const fb = referenceFallbackCatalog();
      const orFb = <T>(rows: T[], fbRows: T[]) =>
        rows.length > 0 ? rows : fbRows;
      const talentCats = categories
        .filter((c) => c.kind === "TALENT")
        .map((c) => [c.code, c.track] as [string, string]);
      const companyCats = categories
        .filter((c) => c.kind === "COMPANY")
        .map((c) => c.code);
      const raw: RawCodeSets = {
        talentCategories: orFb(
          talentCats,
          fb.categories
            .filter((c) => c.kind === "TALENT")
            .map((c) => [c.code, c.track] as [string, string]),
        ),
        companyCategories: orFb(
          companyCats,
          fb.categories.filter((c) => c.kind === "COMPANY").map((c) => c.code),
        ),
        interests: orFb(
          interests.map((r) => r.code),
          fb.interests.map((r) => r.code),
        ),
        niches: orFb(
          niches.map((r) => r.code),
          fb.niches.map((r) => r.code),
        ),
        languages: orFb(
          languages.map((r) => r.code),
          fb.languages.map((r) => r.code),
        ),
        cities: orFb(
          cities.map((c) => [c.id, c.stateCode] as [number, string]),
          fb.cities.map((c) => [c.id, c.stateCode] as [number, string]),
        ),
        sceneComfort: orFb(
          scene.map((r) => r.code),
          fb.sceneComfortOptions.map((r) => r.code),
        ),
        bodyTypes: orFb(
          bodyTypes.map((r) => r.code),
          fb.bodyTypes.map((r) => r.code),
        ),
      };
      if (cities.length > 0 && languages.length > 0 && categories.length > 0) {
        await this.cache.set(cacheKey, raw, 300, [CATALOG_TAG]);
      }
      return raw;
    };
    const raw =
      cached &&
      cached.cities.length > 0 &&
      cached.languages.length > 0 &&
      cached.talentCategories.length > 0
        ? cached
        : await load();
    return {
      talentCategories: new Map(raw.talentCategories),
      companyCategories: new Set(raw.companyCategories),
      interests: new Set(raw.interests),
      niches: new Set(raw.niches),
      languages: new Set(raw.languages),
      cities: new Map(raw.cities),
      sceneComfort: new Set(raw.sceneComfort),
      bodyTypes: new Set(raw.bodyTypes),
    };
  }

  /** Throws VALIDATION_ERROR listing unknown codes for the given field. */
  assertCodes(
    field: string,
    values: readonly (string | number)[],
    allowed: { has(value: never): boolean },
  ): void {
    const unknown = values.filter((value) => !allowed.has(value as never));
    if (unknown.length > 0) {
      throw new DomainError("VALIDATION_ERROR", {
        [field]: `Unknown value(s): ${unknown.join(", ")}`,
      });
    }
  }

  async categoryTracks(
    codes: string[],
  ): Promise<{ creator: boolean; casting: boolean }> {
    const sets = await this.codeSets();
    const tracks = codes.map((code) => sets.talentCategories.get(code));
    return {
      creator: tracks.some((t) => t === "CREATOR" || t === "BOTH"),
      casting: tracks.some((t) => t === "CASTING" || t === "BOTH"),
    };
  }

  async categoryKind(code: string): Promise<CategoryKind | undefined> {
    const sets = await this.codeSets();
    if (sets.talentCategories.has(code)) return "TALENT";
    if (sets.companyCategories.has(code)) return "COMPANY";
    return undefined;
  }

  async latestDisclosures() {
    const rows = await this.db.disclosureText.findMany({
      where: { active: true },
      orderBy: [{ code: "asc" }, { version: "desc" }],
    });
    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows)
      if (!latest.has(row.code)) latest.set(row.code, row);
    return [...latest.values()];
  }

  /** Latest active version of a disclosure (ASCI_AD, SCENE, GUARDIAN_NOTICE, TERMS, PRIVACY, GUARDIAN_CONSENT). */
  async disclosureVersion(code: string): Promise<number | null> {
    const row = await this.db.disclosureText.findFirst({
      where: { code, active: true },
      orderBy: { version: "desc" },
    });
    return row?.version ?? null;
  }

  /** Public app configuration for clients: forced updates, flags, upload limits, contacts. */
  async appConfig() {
    const [rows, flags] = await Promise.all([
      this.cache.getOrSet(APP_CONFIG_CACHE_KEY, 60, () =>
        this.db.appConfig.findMany(),
      ),
      this.flags.all(),
    ]);
    const value = (key: string) =>
      rows.find((row) => row.key === key)?.value ?? null;
    return {
      minVersion: {
        android: value("min_version_android"),
        ios: value("min_version_ios"),
      },
      maintenance: flags.maintenance,
      maintenanceMessage: value("maintenance_message"),
      featureFlags: flags,
      mediaLimits: Object.fromEntries(
        Object.entries(MEDIA_POLICIES).map(([kind, policy]) => [
          kind,
          {
            mimeTypes: policy.mime,
            maxBytes: policy.maxBytes,
            maxDurationSeconds: policy.maxDurationMs
              ? policy.maxDurationMs / 1000
              : null,
          },
        ]),
      ),
      support: {
        email: envConfig.SUPPORT_EMAIL,
        grievanceOfficer: value("grievance_officer") ?? {
          email: envConfig.SUPPORT_EMAIL,
        },
      },
      links: { website: project.url },
    };
  }

  async invalidate(): Promise<void> {
    await this.cache.delByTag(CATALOG_TAG);
  }
}
