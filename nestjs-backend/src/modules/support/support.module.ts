import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../billing/entitlements.module";
import {
  SupportAdminController,
  SupportController,
} from "./support.controller";
import { SupportService } from "./support.service";

@Module({
  imports: [EntitlementsModule],
  controllers: [SupportController, SupportAdminController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
