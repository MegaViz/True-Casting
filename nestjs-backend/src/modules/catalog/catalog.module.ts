import { Module } from "@nestjs/common";
import { CatalogAdminController, CatalogAdminService } from "./catalog.admin";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";
import { PricingService } from "./pricing.service";

@Module({
  controllers: [CatalogController, CatalogAdminController],
  providers: [CatalogService, PricingService, CatalogAdminService],
  exports: [CatalogService, PricingService],
})
export class CatalogModule {}
