/**
 * Connected social accounts (OAuth). Tokens are stored encrypted and never
 * leave this service; a platform without a connector keeps manual entry.
 */
import crypto from "node:crypto";
import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { SocialAccount, SocialPlatform } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import {
  SOCIAL_CONNECTORS,
  type SocialConnector,
  type SocialConnectors,
  SocialRevokedError,
  type SocialTokens,
} from "../../core/adapters/adapters";
import { decryptField, encryptField } from "../../core/crypto/field-encryption";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService } from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { RedisService } from "../../core/redis/redis.service";
import Logger from "../../shared/utils/logger.util";
import { TalentService } from "./talent.service";

const STATE_TTL_SECONDS = 600;
const STALE_MS = 86_400_000;
/** YouTube tokens live an hour, Meta's 60 days: both refresh inside this margin. */
const REFRESH_MARGIN_MS = 7 * 86_400_000;

interface ConnectState {
  memberId: string;
  talentId: string;
  platform: SocialPlatform;
  verifier: string;
  mobile: boolean;
}

const tokensOf = (account: SocialAccount): SocialTokens => ({
  accessToken: decryptField(account.accessTokenEnc as string),
  refreshToken: account.refreshTokenEnc
    ? decryptField(account.refreshTokenEnc)
    : null,
  expiresAt: account.tokenExpiresAt,
});

const tokenColumns = (tokens: SocialTokens) => ({
  accessTokenEnc: encryptField(tokens.accessToken),
  refreshTokenEnc: tokens.refreshToken
    ? encryptField(tokens.refreshToken)
    : null,
  tokenExpiresAt: tokens.expiresAt,
});

@Injectable()
export class SocialConnectService implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly talent: TalentService,
    private readonly registry: JobRegistry,
    @Inject(SOCIAL_CONNECTORS) private readonly connectors: SocialConnectors,
  ) {}

  onModuleInit(): void {
    this.registry.register("social.refresh", () => this.refreshStale());
  }

  private connector(platform: SocialPlatform): SocialConnector {
    const connector = this.connectors[platform];
    if (!connector) throw new DomainError("SOCIAL_CONNECT_FAILED");
    return connector;
  }

  private redirectUri(platform: SocialPlatform): string {
    return `${envConfig.BACKEND_URL ?? ""}/api/v1/social/callback/${platform}`;
  }

  private stateKey(state: string): string {
    return this.redis.key(
      "social-state",
      crypto.createHash("sha256").update(state).digest("hex"),
    );
  }

  async connect(user: AuthUser, platform: SocialPlatform) {
    const connector = this.connector(platform);
    if (!user.talentId) throw new DomainError("PROFILE_NOT_FOUND");
    if (user.isMinor) throw new DomainError("FORBIDDEN");
    const state = crypto.randomBytes(32).toString("base64url");
    const verifier = crypto.randomBytes(32).toString("base64url");
    await this.redis.cache.set(
      this.stateKey(state),
      JSON.stringify({
        memberId: user.id,
        talentId: user.talentId,
        platform,
        verifier,
        mobile: user.clientKind === "MOBILE",
      } satisfies ConnectState),
      "EX",
      STATE_TTL_SECONDS,
    );
    const challenge = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64url");
    return {
      url: connector.authorizeUrl(state, challenge, this.redirectUri(platform)),
    };
  }

  /** Fixed destinations only; nothing from the request reaches the URL. */
  private destination(
    mobile: boolean,
    status: "connected" | "failed" | "taken",
  ): string {
    return mobile
      ? `truecasting://social-connected?status=${status}`
      : `${envConfig.FRONTEND_URL ?? project.url}/home/profile?social=${status}`;
  }

  /** Finishes the sign-in at the platform; returns where to send the browser. */
  async callback(
    platform: SocialPlatform,
    query: { state?: string; code?: string },
  ): Promise<string> {
    const stored = query.state
      ? await this.redis.cache.getdel(this.stateKey(query.state))
      : null;
    if (!stored) return this.destination(false, "failed");
    const state = JSON.parse(stored) as ConnectState;
    if (state.platform !== platform || !query.code)
      return this.destination(state.mobile, "failed");
    try {
      await this.finish(state, query.code);
      return this.destination(state.mobile, "connected");
    } catch (error) {
      const taken =
        error instanceof DomainError && error.code === "SOCIAL_ACCOUNT_TAKEN";
      if (!taken)
        Logger.warn("Social connect failed", {
          platform,
          message: (error as Error).message,
        });
      return this.destination(state.mobile, taken ? "taken" : "failed");
    }
  }

  private async finish(state: ConnectState, code: string): Promise<void> {
    const member = await this.db.member.findUnique({
      where: { id: state.memberId },
      select: { status: true, talentProfile: { select: { isMinor: true } } },
    });
    if (member?.status !== "ACTIVE" || member.talentProfile?.isMinor !== false)
      throw new DomainError("FORBIDDEN");
    const connector = this.connector(state.platform);
    const tokens = await connector.exchange(
      code,
      state.verifier,
      this.redirectUri(state.platform),
    );
    const stats = await connector.fetchStats(tokens);
    await this.talent.saveConnectedSocial(
      state.talentId,
      state.platform,
      stats,
      tokenColumns(tokens),
    );
  }

  private async revoke(account: SocialAccount): Promise<void> {
    if (account.connection !== "OAUTH" || !account.accessTokenEnc) return;
    try {
      await this.connectors[account.platform]?.revoke(tokensOf(account));
    } catch (error) {
      // The local tokens are deleted either way.
      Logger.warn("Social revoke failed", {
        platform: account.platform,
        message: (error as Error).message,
      });
    }
  }

  async disconnect(user: AuthUser, platform: SocialPlatform) {
    const account = await this.db.socialAccount.findFirst({
      where: { talentId: user.talentId ?? undefined, platform },
    });
    if (user.talentId && account) await this.revoke(account);
    return this.talent.deleteSocial(user, platform);
  }

  /** Account deletion. */
  async revokeAll(memberId: string): Promise<void> {
    const accounts = await this.db.socialAccount.findMany({
      where: { talent: { memberId }, connection: "OAUTH" },
    });
    for (const account of accounts) await this.revoke(account);
  }

  /** Daily: stats older than 24 hours; a withdrawn permission becomes self-reported. */
  async refreshStale(): Promise<number> {
    let afterId: string | undefined;
    let refreshed = 0;
    for (;;) {
      const batch = await this.db.socialAccount.findMany({
        where: {
          connection: "OAUTH",
          lastSyncedAt: { lt: new Date(Date.now() - STALE_MS) },
          ...(afterId ? { id: { gt: afterId } } : {}),
        },
        orderBy: { id: "asc" },
        take: 100,
      });
      for (const account of batch)
        if (await this.refreshOne(account)) refreshed += 1;
      if (batch.length < 100) return refreshed;
      afterId = batch[batch.length - 1]?.id;
    }
  }

  private async refreshOne(account: SocialAccount): Promise<boolean> {
    const connector = this.connectors[account.platform];
    if (!connector || !account.accessTokenEnc) return false;
    try {
      let tokens = tokensOf(account);
      const expiresAt = tokens.expiresAt?.getTime() ?? 0;
      if (expiresAt - Date.now() < REFRESH_MARGIN_MS)
        tokens = await connector.refresh(tokens);
      await this.talent.saveConnectedSocial(
        account.talentId,
        account.platform,
        await connector.fetchStats(tokens),
        tokenColumns(tokens),
      );
      return true;
    } catch (error) {
      if (error instanceof SocialRevokedError)
        await this.talent.dropConnection(account.talentId, account.platform);
      else
        Logger.warn("Social refresh failed", {
          platform: account.platform,
          message: (error as Error).message,
        });
      return false;
    }
  }
}
