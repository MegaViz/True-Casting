import { Module } from "@nestjs/common";
import { HandlesService } from "./handles.service";

/** Handle rules only (no controllers), so talent and company modules can import it. */
@Module({
  providers: [HandlesService],
  exports: [HandlesService],
})
export class HandlesModule {}
