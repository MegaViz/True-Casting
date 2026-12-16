/**
 * Public profile pages by handle: `/@handle` (adult, visible talent) and
 * `/c/handle` (companies). Hidden, minor, suspended and unknown profiles all
 * answer the same 404 so the endpoint cannot be used to probe accounts;
 * deleted accounts answer 410; retired handles answer `moved`.
 */
import { Injectable } from "@nestjs/common";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService } from "../../core/prisma/prisma.service";
import { CompanyService } from "../company/company.service";
import {
  HandlesService,
  type ResolvedHandle,
} from "../handles/handles.service";
import { TalentService } from "../talent/talent.service";

const GONE = new Set(["DELETED", "PENDING_DELETION"]);
const LISTINGS_ON_PROFILE = 24;

type Owner = Exclude<ResolvedHandle, { kind: "tombstone" }>;

/** Whether a logged-out visitor may see this profile. */
export function isPublic(owner: Owner): boolean {
  if (owner.memberStatus !== "ACTIVE" || !owner.named) return false;
  if (owner.kind === "company") return true;
  return owner.visibility === "VISIBLE" && !owner.isMinor;
}

@Injectable()
export class PublicProfilesService {
  constructor(
    private readonly db: PrismaService,
    private readonly handles: HandlesService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
  ) {}

  async byHandle(raw: string) {
    const owner = await this.handles.resolve(raw);
    if (!owner) throw new DomainError("PROFILE_NOT_FOUND");
    if (owner.kind === "tombstone" || GONE.has(owner.memberStatus))
      throw new DomainError("PROFILE_GONE");
    if (!isPublic(owner)) throw new DomainError("PROFILE_NOT_FOUND");
    if (owner.moved)
      return {
        status: "moved" as const,
        type: owner.kind,
        handle: owner.handle,
      };
    if (owner.kind === "talent")
      return {
        status: "live" as const,
        type: "talent" as const,
        handle: owner.handle,
        talent: await this.talent.publicView(owner.id),
      };
    const [company, listings] = await Promise.all([
      this.company.publicView(owner.id),
      this.db.listing.findMany({
        where: { companyId: owner.id, status: "LIVE" },
        select: { slug: true, title: true, type: true, publishedAt: true },
        orderBy: { publishedAt: "desc" },
        take: LISTINGS_ON_PROFILE,
      }),
    ]);
    return {
      status: "live" as const,
      type: "company" as const,
      handle: owner.handle,
      company: { ...company, listings },
    };
  }

  /** Sitemap index of public profiles, cursor-paged by handle. */
  async index(query: {
    type: "talent" | "company";
    after?: string;
    limit: number;
  }) {
    const handle = query.after ? { gt: query.after } : undefined;
    const rows =
      query.type === "talent"
        ? await this.db.talentProfile.findMany({
            where: {
              handle,
              visibility: "VISIBLE",
              isMinor: false,
              displayName: { not: "" },
              member: { status: "ACTIVE" },
            },
            select: { handle: true, updatedAt: true },
            orderBy: { handle: "asc" },
            take: query.limit + 1,
          })
        : await this.db.companyProfile.findMany({
            where: {
              handle,
              companyName: { not: "" },
              member: { status: "ACTIVE" },
            },
            select: { handle: true, updatedAt: true },
            orderBy: { handle: "asc" },
            take: query.limit + 1,
          });
    const items = rows.slice(0, query.limit);
    return {
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)?.handle : null,
    };
  }
}
