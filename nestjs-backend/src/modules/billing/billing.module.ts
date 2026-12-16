import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { CreditsModule } from "../credits/credits.module";
import { ListingsModule } from "../listings/listings.module";
import { MediaModule } from "../media/media.module";
import { EntitlementsModule } from "./entitlements.module";
import { PlansAdminController, PlansAdminService } from "./billing.admin";
import {
  BillingAdminController,
  BillingController,
  BillingPublicController,
  FakeCheckoutController,
} from "./billing.controller";
import { BillingAlerts } from "./billing-alerts";
import { BillingService } from "./billing.service";

@Module({
  imports: [
    CatalogModule,
    CreditsModule,
    CompanyModule,
    ListingsModule,
    MediaModule,
    EntitlementsModule,
  ],
  controllers: [
    BillingController,
    BillingPublicController,
    FakeCheckoutController,
    BillingAdminController,
    PlansAdminController,
  ],
  providers: [BillingService, PlansAdminService, BillingAlerts],
  exports: [BillingService],
})
export class BillingModule {}
