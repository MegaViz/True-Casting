import { Injectable, type OnModuleInit } from "@nestjs/common";
import { JobRegistry } from "../../core/queue/job-registry";
import { InvitationsService } from "./invitations.service";

@Injectable()
export class InvitationsProcessor implements OnModuleInit {
  constructor(
    private readonly invitations: InvitationsService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("invitations.expire", async () => {
      await this.invitations.expireDue();
    });
  }
}
