import { Module } from "@nestjs/common";
import { BlocksModule } from "../blocks/blocks.module";
import { ChatCoreModule } from "../chat/chat.module";
import { CompanyModule } from "../company/company.module";
import { ListingsModule } from "../listings/listings.module";
import { ReportsModule } from "../reports/reports.module";
import { TalentModule } from "../talent/talent.module";
import { MemberModerationService } from "./member-moderation.service";
import { ReportQueueService } from "./report-queue.service";
import { SafetyAdminController, SafetyController } from "./safety.controller";
import { SafetyService } from "./safety.service";

@Module({
  imports: [
    ReportsModule,
    BlocksModule,
    ChatCoreModule,
    ListingsModule,
    TalentModule,
    CompanyModule,
  ],
  controllers: [SafetyController, SafetyAdminController],
  providers: [SafetyService, MemberModerationService, ReportQueueService],
  exports: [MemberModerationService],
})
export class SafetyModule {}
