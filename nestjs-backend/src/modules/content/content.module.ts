import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module";
import {
  BannersAdminController,
  ContentController,
} from "./content.controller";
import { ContentService } from "./content.service";

@Module({
  imports: [MediaModule],
  controllers: [ContentController, BannersAdminController],
  providers: [ContentService],
})
export class ContentModule {}
