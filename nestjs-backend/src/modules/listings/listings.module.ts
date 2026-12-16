import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { MediaModule } from "../media/media.module";
import { ListingViewsService } from "./listing-views.service";
import {
  ListingsAdminController,
  ListingsController,
  ListingsPublicController,
} from "./listings.controller";
import { ListingsService } from "./listings.service";
import { ListingsFeedService } from "./listings-feed.service";

@Module({
  imports: [CatalogModule, CompanyModule, MediaModule],
  controllers: [
    ListingsController,
    ListingsAdminController,
    ListingsPublicController,
  ],
  providers: [ListingsService, ListingsFeedService, ListingViewsService],
  exports: [ListingsService, ListingsFeedService, ListingViewsService],
})
export class ListingsModule {}
