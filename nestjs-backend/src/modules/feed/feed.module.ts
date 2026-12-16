import { Module } from "@nestjs/common";
import { ApplicationsModule } from "../applications/applications.module";
import { BlocksModule } from "../blocks/blocks.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { ListingsModule } from "../listings/listings.module";
import { MatchingModule } from "../matching/matching.module";
import { TalentModule } from "../talent/talent.module";
import { FeedController } from "./feed.controller";
import { FeedService } from "./feed.service";

@Module({
  imports: [
    ListingsModule,
    TalentModule,
    BlocksModule,
    ApplicationsModule,
    CatalogModule,
    CompanyModule,
    MatchingModule,
  ],
  controllers: [FeedController],
  providers: [FeedService],
})
export class FeedModule {}
