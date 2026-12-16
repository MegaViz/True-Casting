/**
 * Background modules and worker-only job handlers. Imported by the
 * worker (with BullMQ consumers) and by e2e tests (inline jobs); never by the
 * api AppModule.
 */
import { Module } from "@nestjs/common";
import { CoreModule } from "./core/core.module";
import { AccountsModule } from "./modules/accounts/accounts.module";
import { LifecycleProcessor } from "./modules/accounts/lifecycle.processor";
import { AdminProcessor } from "./modules/admin/admin.processor";
import { ApplicationsModule } from "./modules/applications/applications.module";
import { ApplicationsProcessor } from "./modules/applications/applications.processor";
import { AuthModule } from "./modules/auth/auth.module";
import { BillingModule } from "./modules/billing/billing.module";
import { BillingProcessor } from "./modules/billing/billing.processor";
import { ChatCoreModule } from "./modules/chat/chat.module";
import { ChatProcessor } from "./modules/chat/chat.processor";
import { CompanyModule } from "./modules/company/company.module";
import { E2eeCoreModule, E2eeProcessor } from "./modules/e2ee/e2ee.module";
import { InvitationsModule } from "./modules/invitations/invitations.module";
import { InvitationsProcessor } from "./modules/invitations/invitations.processor";
import { ListingsModule } from "./modules/listings/listings.module";
import { ListingsProcessor } from "./modules/listings/listings.processor";
import { MediaModule } from "./modules/media/media.module";
import { MembersModule } from "./modules/members/members.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { NotificationsProcessor } from "./modules/notifications/notifications.processor";
import { PlatformProcessor } from "./modules/platform/platform.processor";
import { ReportsModule } from "./modules/reports/reports.module";
import { SafetyModule } from "./modules/safety/safety.module";
import { SupportModule } from "./modules/support/support.module";
import { TalentModule } from "./modules/talent/talent.module";
import { VerificationProcessor } from "./modules/verification/verification.processor";

@Module({
  imports: [
    CoreModule,
    AuthModule,
    AccountsModule,
    MembersModule,
    MediaModule,
    TalentModule,
    CompanyModule,
    ListingsModule,
    ApplicationsModule,
    ChatCoreModule,
    E2eeCoreModule,
    NotificationsModule,
    ReportsModule,
    SafetyModule,
    BillingModule,
    InvitationsModule,
    SupportModule,
  ],
  providers: [
    NotificationsProcessor,
    ChatProcessor,
    E2eeProcessor,
    ListingsProcessor,
    ApplicationsProcessor,
    BillingProcessor,
    InvitationsProcessor,
    VerificationProcessor,
    LifecycleProcessor,
    PlatformProcessor,
    AdminProcessor,
  ],
})
export class ProcessorsModule {}
