import { forwardRef, Module } from "@nestjs/common";
import { ApplicationsModule } from "../applications/applications.module";
import { BlocksModule } from "../blocks/blocks.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CompanyModule } from "../company/company.module";
import { CreditsModule } from "../credits/credits.module";
import { E2eeCoreModule } from "../e2ee/e2ee.module";
import { ListingsModule } from "../listings/listings.module";
import { TalentModule } from "../talent/talent.module";
import { ChatController } from "./chat.controller";
import { ChatGateway } from "./chat.gateway";
import { ChatService } from "./chat.service";
import {
  OffensiveTermsController,
  OffensiveTermsService,
} from "./offensive-terms.admin";

/** Chat business logic, shared by the api (controller + gateway) and the worker. */
@Module({
  imports: [
    ListingsModule,
    TalentModule,
    CompanyModule,
    CreditsModule,
    CatalogModule,
    ApplicationsModule,
    BlocksModule,
  ],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatCoreModule {}

/** HTTP + Socket.io surface (api process only). */
@Module({
  imports: [ChatCoreModule, forwardRef(() => E2eeCoreModule)],
  controllers: [ChatController, OffensiveTermsController],
  providers: [ChatGateway, OffensiveTermsService],
})
export class ChatModule {}
