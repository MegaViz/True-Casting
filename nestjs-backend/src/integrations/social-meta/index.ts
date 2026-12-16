/**
 * Instagram (professional accounts) and Facebook Pages through the Meta Graph
 * API. The first Page the member grants is used; Instagram is the account
 * linked to that Page.
 */
import {
  type SocialConnector,
  SocialRevokedError,
  type SocialTokens,
} from "../../core/adapters/adapters";
import { httpJson, type ProviderJson } from "../http";
import { percent } from "../social-math";

const SCOPES = {
  INSTAGRAM: "instagram_basic,pages_show_list,pages_read_engagement",
  FACEBOOK: "pages_show_list,pages_read_engagement",
};

interface Post {
  reactions: number;
}

export function createMetaConnector(config: {
  platform: "INSTAGRAM" | "FACEBOOK";
  appId: string;
  appSecret: string;
  version: string;
}): SocialConnector {
  const graph = `https://graph.facebook.com/${config.version}`;

  function checked(result: Awaited<ReturnType<typeof httpJson>>) {
    // Code 190: the token expired, was revoked, or the password changed.
    if (result.status === 401 || result.body?.error?.code === 190)
      throw new SocialRevokedError();
    if (!result.ok) throw new Error(`Meta API answered ${result.status}`);
    return result.body;
  }

  const get = async (path: string, accessToken: string) =>
    checked(
      await httpJson(`${graph}${path}`, {
        headers: { authorization: `Bearer ${accessToken}` },
      }),
    );

  async function token(params: Record<string, string>): Promise<SocialTokens> {
    const body = checked(
      await httpJson(`${graph}/oauth/access_token`, {
        method: "POST",
        body: new URLSearchParams({
          client_id: config.appId,
          client_secret: config.appSecret,
          ...params,
        }),
      }),
    );
    return {
      accessToken: body.access_token,
      refreshToken: null,
      expiresAt: body.expires_in
        ? new Date(Date.now() + Number(body.expires_in) * 1000)
        : null,
    };
  }

  /** Long-lived token (60 days); a long-lived one can be exchanged again. */
  const longLived = (accessToken: string) =>
    token({
      grant_type: "fb_exchange_token",
      fb_exchange_token: accessToken,
    });

  const engagement = (posts: Post[], followers: number) =>
    followers > 0 ? percent(posts.map((p) => p.reactions / followers)) : null;

  async function instagram(pages: ProviderJson[], accessToken: string) {
    const page = pages.find((item) => item.instagram_business_account);
    if (!page) throw new Error("No professional Instagram account is linked");
    const account = page.instagram_business_account;
    const media = await get(
      `/${account.id}/media?limit=10&fields=like_count,comments_count`,
      accessToken,
    );
    const followers = Number(account.followers_count ?? 0);
    const posts: Post[] = (media.data ?? []).map((item: ProviderJson) => ({
      reactions:
        Number(item.like_count ?? 0) + Number(item.comments_count ?? 0),
    }));
    return {
      externalId: String(account.id),
      handle: String(account.username),
      profileUrl: `https://www.instagram.com/${account.username}`,
      followers,
      avgViews: null,
      engagementRate: engagement(posts, followers),
    };
  }

  async function facebook(pages: ProviderJson[]) {
    const page = pages[0];
    if (!page) throw new Error("No Facebook Page was shared");
    const feed = await get(
      `/${page.id}/posts?limit=10&fields=likes.summary(true).limit(0),comments.summary(true).limit(0)`,
      page.access_token,
    );
    const followers = Number(page.followers_count ?? page.fan_count ?? 0);
    const posts: Post[] = (feed.data ?? []).map((item: ProviderJson) => ({
      reactions:
        Number(item.likes?.summary?.total_count ?? 0) +
        Number(item.comments?.summary?.total_count ?? 0),
    }));
    return {
      externalId: String(page.id),
      handle: String(page.name).slice(0, 100),
      profileUrl: page.link ?? null,
      followers,
      avgViews: null,
      engagementRate: engagement(posts, followers),
    };
  }

  return {
    // Meta keeps the code bound to the app secret; PKCE is for Google only.
    authorizeUrl: (state, _codeChallenge, redirectUri) =>
      `https://www.facebook.com/${config.version}/dialog/oauth?${new URLSearchParams(
        {
          client_id: config.appId,
          redirect_uri: redirectUri,
          response_type: "code",
          scope: SCOPES[config.platform],
          state,
        },
      )}`,
    exchange: async (code, _codeVerifier, redirectUri) =>
      longLived((await token({ code, redirect_uri: redirectUri })).accessToken),
    refresh: (tokens) => longLived(tokens.accessToken),
    fetchStats: async (tokens) => {
      const { data } = await get(
        "/me/accounts?fields=id,name,link,access_token,followers_count,fan_count,instagram_business_account{id,username,followers_count}",
        tokens.accessToken,
      );
      return config.platform === "INSTAGRAM"
        ? instagram(data ?? [], tokens.accessToken)
        : facebook(data ?? []);
    },
    revoke: async (tokens) => {
      await httpJson(`${graph}/me/permissions`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${tokens.accessToken}` },
      });
    },
  };
}
