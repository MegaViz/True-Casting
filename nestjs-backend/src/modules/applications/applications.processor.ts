/**
 * Application worker handlers:
 *  - applicants.digest (hourly): one "new applicants" notification per
 *    listing per hour for companies (batched instead of one per applicant)
 *  - applications.decline-remaining: bulk decline queued by the company
 */
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { JobRegistry } from "../../core/queue/job-registry";
import { CompanyDirectoryService } from "../company/company-directory.service";
import { ListingsService } from "../listings/listings.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { NotificationsService } from "../notifications/notifications.service";
import { ApplicationsService } from "./applications.service";

@Injectable()
export class ApplicationsProcessor implements OnModuleInit {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly listings: ListingsService,
    private readonly directory: CompanyDirectoryService,
    private readonly notifications: NotificationsService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("applicants.digest", () => this.digest());
    this.registry.register("applications.decline-remaining", async (data) => {
      await this.applications.runDeclineRemaining(
        String(data.listingId),
        String(data.actorMemberId),
      );
    });
  }

  /** The previous full clock hour; the dedupe key makes reruns harmless. */
  async digest(now = new Date()): Promise<number> {
    const until = new Date(now);
    until.setUTCMinutes(0, 0, 0);
    const since = new Date(until.getTime() - 3_600_000);
    const groups = await this.applications.newApplicantCounts(since, until);
    let sent = 0;
    for (const group of groups) {
      const [listing, recipients] = await Promise.all([
        this.listings.load(group.listingId).catch(() => null),
        this.directory.activeMemberIds(group.companyId),
      ]);
      if (!listing) continue;
      for (const memberId of recipients) {
        const created = await this.notifications.dispatch(
          notify(
            memberId,
            "applicants.new_digest",
            { listingTitle: listing.title, count: group._count._all },
            DEEP_LINKS.listing(listing.id),
          ),
          `digest:${group.listingId}:${since.toISOString()}:${memberId}`,
        );
        if (created) sent += 1;
      }
    }
    return sent;
  }
}
