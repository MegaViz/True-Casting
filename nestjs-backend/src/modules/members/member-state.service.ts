/**
 * Writes to member state that other modules need to change (onboarding step,
 * locale, names) without owning the members table. Every change that affects
 * the session snapshot refreshes it.
 */
import { Injectable } from "@nestjs/common";
import type { Locale, OnboardingStep } from "@prisma/client";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";

@Injectable()
export class MemberStateService {
  constructor(
    private readonly db: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  /** Persists a new onboarding step; refreshes the snapshot when it changed. */
  async setOnboardingStep(
    memberId: string,
    step: OnboardingStep,
    tx?: Tx,
  ): Promise<void> {
    const client = tx ?? this.db;
    const updated = await client.member.updateMany({
      where: { id: memberId, NOT: { onboardingStep: step } },
      data: { onboardingStep: step },
    });
    if (updated.count > 0) await this.sessions.refreshMember(memberId);
  }

  async updateProfile(
    memberId: string,
    data: {
      firstName?: string;
      lastName?: string;
      locale?: Locale;
      chatActivityVisible?: boolean;
    },
  ) {
    const member = await this.db.member.update({
      where: { id: memberId },
      data,
    });
    if (data.locale) await this.sessions.refreshMember(memberId);
    return member;
  }

  contact(memberId: string) {
    return this.db.member.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        email: true,
        phoneE164: true,
        locale: true,
        firstName: true,
        lastName: true,
        status: true,
      },
    });
  }
}
