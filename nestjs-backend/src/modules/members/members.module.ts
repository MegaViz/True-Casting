import { Module } from "@nestjs/common";
import { MemberStateService } from "./member-state.service";

@Module({ providers: [MemberStateService], exports: [MemberStateService] })
export class MembersModule {}
