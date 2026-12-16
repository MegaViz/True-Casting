import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../billing/entitlements.module";
import { BlocksModule } from "../blocks/blocks.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { ListingsModule } from "../listings/listings.module";
import { MatchingModule } from "../matching/matching.module";
import { MediaModule } from "../media/media.module";
import { TalentModule } from "../talent/talent.module";
import { ApplicationsController } from "./applications.controller";
import { ApplicationsService } from "./applications.service";
import {
  CompanyDashboardController,
  CompanyDashboardService,
} from "./company-dashboard";

@Module({
  imports: [
    ListingsModule,
    TalentModule,
    CompanyModule,
    MediaModule,
    CatalogModule,
    BlocksModule,
    MatchingModule,
    EntitlementsModule,
  ],
  controllers: [ApplicationsController, CompanyDashboardController],
  providers: [ApplicationsService, CompanyDashboardService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
