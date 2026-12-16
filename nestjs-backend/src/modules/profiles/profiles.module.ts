import { Module } from "@nestjs/common";
import { CompanyModule } from "../company/company.module";
import { HandlesModule } from "../handles/handles.module";
import { TalentModule } from "../talent/talent.module";
import { PublicProfilesController } from "./public-profiles.controller";
import { PublicProfilesService } from "./public-profiles.service";

@Module({
  imports: [HandlesModule, TalentModule, CompanyModule],
  controllers: [PublicProfilesController],
  providers: [PublicProfilesService],
})
export class ProfilesModule {}
