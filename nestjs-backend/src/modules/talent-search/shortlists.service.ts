/** Company shortlists of talent (owner-scoped; foreign ids are 404). */
import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService } from "../../core/prisma/prisma.service";
import { toCsv } from "../../core/text/csv";
import { maskOptional } from "../../core/text/contact-masker";
import { EntitlementsService } from "../billing/entitlements.service";
import { CatalogService } from "../catalog/catalog.service";
import { TalentService } from "../talent/talent.service";

const MAX_SHORTLISTS = 50;
const MAX_ITEMS = 500;
const PREVIEW_SIZE = 3;
/** A few extra, because hidden profiles are left out of the preview. */
const PREVIEW_CANDIDATES = 6;

@Injectable()
export class ShortlistsService {
  constructor(
    private readonly db: PrismaService,
    private readonly talent: TalentService,
    private readonly catalog: CatalogService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private async owned(user: AuthUser, shortlistId: string) {
    const list = await this.db.shortlist.findUnique({
      where: { id: shortlistId },
    });
    if (!list || list.companyId !== user.companyId)
      throw new DomainError("NOT_FOUND");
    return list;
  }

  async list(user: AuthUser) {
    const rows = await this.db.shortlist.findMany({
      where: { companyId: user.companyId as string },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { items: true } },
        items: {
          orderBy: { createdAt: "desc" },
          take: PREVIEW_CANDIDATES,
          select: { talentId: true },
        },
      },
    });
    const profiles = await this.talent.viewManyAsCompany(
      user,
      rows.flatMap((row) => row.items.map((item) => item.talentId)),
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      itemsCount: row._count.items,
      updatedAt: row.updatedAt,
      preview: row.items
        .flatMap(({ talentId }) => {
          const profile = profiles.get(talentId);
          return profile
            ? [
                {
                  talentId,
                  name: profile.stageName || profile.displayName,
                  photo: profile.profilePhoto,
                },
              ]
            : [];
        })
        .slice(0, PREVIEW_SIZE),
    }));
  }

  async get(user: AuthUser, shortlistId: string) {
    const list = await this.owned(user, shortlistId);
    const items = await this.db.shortlistItem.findMany({
      where: { shortlistId },
      orderBy: { createdAt: "desc" },
      take: MAX_ITEMS,
    });
    const profiles = await this.talent.viewManyAsCompany(
      user,
      items.map((item) => item.talentId),
    );
    return {
      id: list.id,
      name: list.name,
      items: items.map((item) => ({
        talentId: item.talentId,
        note: item.note,
        listingId: item.listingId,
        addedAt: item.createdAt,
        // Profiles that became invisible (blocked, hidden, minor rules) are listed without details.
        profile: profiles.get(item.talentId) ?? null,
      })),
    };
  }

  /** Saved list as CSV (plan perk). Never contains handles, links, phone or email. */
  async export(user: AuthUser, shortlistId: string) {
    const list = await this.get(user, shortlistId);
    await this.entitlements.require(user.companyId as string, "exports");
    const names = await this.catalog.labelMaps(user.locale);
    const rupees = (paise: number | null) =>
      paise === null ? "" : paise / 100;
    return {
      fileName: "shortlist.csv",
      csv: toCsv([
        [
          "Name",
          "City",
          "Categories",
          "Languages",
          "Followers",
          "Engagement %",
          "Minimum rate (INR)",
          "Day rate (INR)",
          "ID verified",
          "Note",
        ],
        ...list.items.flatMap(({ profile, note }) =>
          profile
            ? [
                [
                  profile.stageName || profile.displayName,
                  names.city(profile.cityId),
                  profile.categoryCodes.map(names.category).join(", "),
                  profile.languageCodes.map(names.language).join(", "),
                  profile.followersTotal,
                  profile.social.find((s) => s.engagementRate !== null)
                    ?.engagementRate ?? "",
                  rupees(profile.minRatePaise),
                  rupees(profile.dayRatePaise),
                  profile.kycVerified ? "Yes" : "No",
                  note ?? "",
                ],
              ]
            : [],
        ),
      ]),
    };
  }

  async create(user: AuthUser, name: string) {
    const count = await this.db.shortlist.count({
      where: { companyId: user.companyId as string },
    });
    if (count >= MAX_SHORTLISTS)
      throw new DomainError("VALIDATION_ERROR", {
        name: `At most ${MAX_SHORTLISTS} shortlists`,
      });
    const row = await this.db.shortlist.create({
      data: { companyId: user.companyId as string, name },
    });
    return {
      id: row.id,
      name: row.name,
      itemsCount: 0,
      updatedAt: row.updatedAt,
      preview: [],
    };
  }

  async rename(user: AuthUser, shortlistId: string, name: string) {
    await this.owned(user, shortlistId);
    const row = await this.db.shortlist.update({
      where: { id: shortlistId },
      data: { name },
    });
    return { id: row.id, name: row.name, updatedAt: row.updatedAt };
  }

  async remove(user: AuthUser, shortlistId: string): Promise<void> {
    await this.owned(user, shortlistId);
    await this.db.shortlist.delete({ where: { id: shortlistId } });
  }

  async addItem(
    user: AuthUser,
    shortlistId: string,
    talentId: string,
    input: { note?: string; listingId?: string },
  ) {
    await this.owned(user, shortlistId);
    // Only talent this company may see can be shortlisted.
    await this.talent.viewAsCompany(user, talentId);
    const count = await this.db.shortlistItem.count({ where: { shortlistId } });
    if (count >= MAX_ITEMS)
      throw new DomainError("VALIDATION_ERROR", {
        talentId: `At most ${MAX_ITEMS} people per shortlist`,
      });
    const data = {
      note: maskOptional(input.note) ?? null,
      listingId: input.listingId ?? null,
    };
    await this.db.shortlistItem.upsert({
      where: { shortlistId_talentId: { shortlistId, talentId } },
      create: { shortlistId, talentId, ...data },
      update: data,
    });
    await this.db.shortlist.update({
      where: { id: shortlistId },
      data: { updatedAt: new Date() },
    });
    return { shortlistId, talentId, ...data };
  }

  async removeItem(
    user: AuthUser,
    shortlistId: string,
    talentId: string,
  ): Promise<void> {
    await this.owned(user, shortlistId);
    await this.db.shortlistItem.deleteMany({
      where: { shortlistId, talentId },
    });
  }
}
