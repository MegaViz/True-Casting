import { Module } from "@nestjs/common";
import { CompanyModule } from "../company/company.module";
import { MembersModule } from "../members/members.module";
import { TalentModule } from "../talent/talent.module";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";
import { ConsentsService } from "./consents.service";
import { ProvisioningService } from "./provisioning.service";

@Module({
  imports: [TalentModule, CompanyModule, MembersModule],
  controllers: [AccountsController],
  providers: [AccountsService, ProvisioningService, ConsentsService],
  exports: [AccountsService, ProvisioningService, ConsentsService],
})
export class AccountsModule {}
