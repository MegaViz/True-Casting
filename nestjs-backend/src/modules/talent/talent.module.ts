import { Module } from "@nestjs/common";
import { BlocksModule } from "../blocks/blocks.module";
import { CatalogModule } from "../catalog/catalog.module";
import { HandlesModule } from "../handles/handles.module";
import { MatchingModule } from "../matching/matching.module";
import { MediaModule } from "../media/media.module";
import { MembersModule } from "../members/members.module";
import { SocialCallbackController } from "./social-callback.controller";
import { SocialConnectService } from "./social-connect.service";
import { ProfileViewsService } from "./profile-views.service";
import { TalentController } from "./talent.controller";
import { TalentService } from "./talent.service";
import { TalentSearchService } from "./talent-search.service";

@Module({
  imports: [
    CatalogModule,
    MediaModule,
    MembersModule,
    BlocksModule,
    MatchingModule,
    HandlesModule,
  ],
  controllers: [TalentController, SocialCallbackController],
  providers: [
    TalentService,
    TalentSearchService,
    SocialConnectService,
    ProfileViewsService,
  ],
  exports: [
    TalentService,
    TalentSearchService,
    SocialConnectService,
    ProfileViewsService,
  ],
})
export class TalentModule {}
