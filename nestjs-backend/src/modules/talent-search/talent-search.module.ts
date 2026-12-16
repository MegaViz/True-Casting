import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../billing/entitlements.module";
import { BlocksModule } from "../blocks/blocks.module";
import { CatalogModule } from "../catalog/catalog.module";
import { MediaModule } from "../media/media.module";
import { TalentModule } from "../talent/talent.module";
import { CompanySearchService } from "./company-search.service";
import { ShortlistsService } from "./shortlists.service";
import { TalentSearchController } from "./talent-search.controller";

@Module({
  imports: [
    TalentModule,
    BlocksModule,
    MediaModule,
    CatalogModule,
    EntitlementsModule,
  ],
  controllers: [TalentSearchController],
  providers: [ShortlistsService, CompanySearchService],
})
export class TalentSearchModule {}
