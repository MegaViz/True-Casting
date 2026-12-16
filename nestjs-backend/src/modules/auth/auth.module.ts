import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { CompanyModule } from "../company/company.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CompanyInvitesController } from "./company-invites.controller";
import { DeletionController } from "./deletion.controller";
import { GoogleAuthService } from "./google/google-auth.service";
import { EmailChangeService } from "./email-change/email-change.service";
import { AuthEventsService } from "./events/auth-events.service";
import { EmailCodeService } from "./mfa/email-code.service";
import { MfaService } from "./mfa/mfa.service";
import { OtpService } from "./otp/otp.service";
import { SecurityController } from "./security/security.controller";
import { SecurityService } from "./security/security.service";
import { SessionsController } from "./sessions.controller";
import { StaffInvitesService } from "./staff-invites/staff-invites.service";

@Module({
  imports: [AccountsModule, CompanyModule],
  controllers: [
    AuthController,
    SessionsController,
    DeletionController,
    CompanyInvitesController,
    SecurityController,
  ],
  providers: [
    AuthService,
    OtpService,
    GoogleAuthService,
    MfaService,
    EmailCodeService,
    AuthEventsService,
    SecurityService,
    EmailChangeService,
    StaffInvitesService,
  ],
  exports: [
    AuthService,
    StaffInvitesService,
    MfaService,
    AuthEventsService,
    EmailChangeService,
    SecurityService,
  ],
})
export class AuthModule {}
