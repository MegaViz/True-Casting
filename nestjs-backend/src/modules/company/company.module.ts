import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../billing/entitlements.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CreditsModule } from "../credits/credits.module";
import { HandlesModule } from "../handles/handles.module";
import { MediaModule } from "../media/media.module";
import { MembersModule } from "../members/members.module";
import { CompanyController } from "./company.controller";
import { CompanyDirectoryService } from "./company-directory.service";
import { CompanyTeamController } from "./company-team.controller";
import { CompanyTeamService } from "./company-team.service";
import { CompanyService } from "./company.service";

@Module({
  imports: [
    CatalogModule,
    CreditsModule,
    MediaModule,
    MembersModule,
    EntitlementsModule,
    HandlesModule,
  ],
  controllers: [CompanyController, CompanyTeamController],
  providers: [CompanyService, CompanyDirectoryService, CompanyTeamService],
  exports: [CompanyService, CompanyDirectoryService, CompanyTeamService],
})
export class CompanyModule {}
