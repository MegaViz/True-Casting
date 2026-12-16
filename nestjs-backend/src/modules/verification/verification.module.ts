import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { CreditsModule } from "../credits/credits.module";
import { MediaModule } from "../media/media.module";
import { TalentModule } from "../talent/talent.module";
import { VerificationAdminController } from "./verification.admin.controller";
import { VerificationController } from "./verification.controller";
import { RepresentativeIdService } from "./representative-id.service";
import { VerificationQueueService } from "./verification.queue";
import { VerificationService } from "./verification.service";

@Module({
  imports: [
    CompanyModule,
    TalentModule,
    CreditsModule,
    CatalogModule,
    MediaModule,
    AccountsModule,
  ],
  controllers: [VerificationController, VerificationAdminController],
  providers: [
    VerificationService,
    VerificationQueueService,
    RepresentativeIdService,
  ],
  exports: [VerificationService],
})
export class VerificationModule {}
