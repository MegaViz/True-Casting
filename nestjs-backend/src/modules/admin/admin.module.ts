import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { HandlesModule } from "../handles/handles.module";
import { MediaModule } from "../media/media.module";
import { SafetyModule } from "../safety/safety.module";
import { TalentModule } from "../talent/talent.module";
import { AdminSecurityController } from "./admin-security.controller";
import { AdminSecurityService } from "./admin-security.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { InsightsController } from "./insights.controller";
import { InsightsService } from "./insights.service";
import { StaffProfileService } from "./staff-profile.service";
import { SystemService } from "./system.service";

@Module({
  imports: [SafetyModule, AuthModule, MediaModule, TalentModule, HandlesModule],
  controllers: [AdminController, AdminSecurityController, InsightsController],
  providers: [
    AdminService,
    StaffProfileService,
    AdminSecurityService,
    InsightsService,
    SystemService,
  ],
})
export class AdminModule {}
