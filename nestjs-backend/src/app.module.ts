import { Module } from "@nestjs/common";
import {
  APP_FILTER,
  APP_GUARD,
  APP_INTERCEPTOR,
  DiscoveryModule,
} from "@nestjs/core";

import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { AccessGuard } from "./common/guards/access.guard";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import {
  MemberRateLimitGuard,
  RateLimitGuard,
} from "./common/guards/rate-limit.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { TrustedOriginGuard } from "./common/guards/trusted-origin.guard";
import { CoreModule } from "./core/core.module";
import { IdempotencyInterceptor } from "./core/idempotency/idempotency.interceptor";
import { OpenApiController } from "./core/openapi/openapi.controller";
import { AccountsModule } from "./modules/accounts/accounts.module";
import { AdminModule } from "./modules/admin/admin.module";
import { ApplicationsModule } from "./modules/applications/applications.module";
import { AuthModule } from "./modules/auth/auth.module";
import { BillingModule } from "./modules/billing/billing.module";
import { CatalogModule } from "./modules/catalog/catalog.module";
import { ChatModule } from "./modules/chat/chat.module";
import { E2eeModule } from "./modules/e2ee/e2ee.module";
import { CompanyModule } from "./modules/company/company.module";
import { ContentModule } from "./modules/content/content.module";
import { CreditsModule } from "./modules/credits/credits.module";
import { FeedModule } from "./modules/feed/feed.module";
import { HealthModule } from "./modules/health/health.module";
import { InvitationsModule } from "./modules/invitations/invitations.module";
import { ListingsModule } from "./modules/listings/listings.module";
import { MediaModule } from "./modules/media/media.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { ProfilesModule } from "./modules/profiles/profiles.module";
import { SafetyModule } from "./modules/safety/safety.module";
import { SupportModule } from "./modules/support/support.module";
import { TalentModule } from "./modules/talent/talent.module";
import { TalentSearchModule } from "./modules/talent-search/talent-search.module";
import { VerificationModule } from "./modules/verification/verification.module";

/**
 * API root module: register new modules ONLY here. Guard order matters:
 *   TrustedOrigin (CSRF when cookies are present) → RateLimit (IP) →
 *   JwtAuth (session snapshot) → Roles → Access (status, MFA, capabilities,
 *   maintenance) → MemberRateLimit (per member).
 * Routes require auth unless @Public().
 */
@Module({
  imports: [
    DiscoveryModule,
    CoreModule,
    HealthModule,
    AuthModule,
    AccountsModule,
    CatalogModule,
    MediaModule,
    TalentModule,
    CompanyModule,
    ProfilesModule,
    VerificationModule,
    ListingsModule,
    FeedModule,
    ApplicationsModule,
    TalentSearchModule,
    NotificationsModule,
    ChatModule,
    E2eeModule,
    InvitationsModule,
    CreditsModule,
    BillingModule,
    SafetyModule,
    SupportModule,
    ContentModule,
    AdminModule,
  ],
  controllers: [OpenApiController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_GUARD, useClass: TrustedOriginGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_GUARD, useClass: MemberRateLimitGuard },
  ],
})
export class AppModule {}
