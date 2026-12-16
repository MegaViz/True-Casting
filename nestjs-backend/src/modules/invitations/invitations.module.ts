import { Module } from "@nestjs/common";
import { BlocksModule } from "../blocks/blocks.module";
import { ChatCoreModule } from "../chat/chat.module";
import { CompanyModule } from "../company/company.module";
import { ListingsModule } from "../listings/listings.module";
import { TalentModule } from "../talent/talent.module";
import { InvitationsController } from "./invitations.controller";
import { InvitationsService } from "./invitations.service";

@Module({
  imports: [
    ListingsModule,
    TalentModule,
    CompanyModule,
    BlocksModule,
    ChatCoreModule,
  ],
  controllers: [InvitationsController],
  providers: [InvitationsService],
  exports: [InvitationsService],
})
export class InvitationsModule {}
