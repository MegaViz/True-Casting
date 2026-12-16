/** YouTube Data API: the member's own channel, read only (OAuth with PKCE). */
import {
  type SocialConnector,
  SocialRevokedError,
  type SocialTokens,
} from "../../core/adapters/adapters";
import { httpJson, type ProviderJson } from "../http";
import { average, percent } from "../social-math";

const API = "https://www.googleapis.com/youtube/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function createYouTubeConnector(config: {
  clientId: string;
  clientSecret: string;
}): SocialConnector {
  const { clientId, clientSecret } = config;

  async function token(
    params: Record<string, string>,
    previous?: SocialTokens,
  ): Promise<SocialTokens> {
    const { ok, body } = await httpJson(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        ...params,
      }),
    });
    if (body?.error === "invalid_grant") throw new SocialRevokedError();
    if (!ok || !body?.access_token)
      throw new Error("YouTube token request failed");
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token ?? previous?.refreshToken ?? null,
      expiresAt: new Date(Date.now() + Number(body.expires_in ?? 3600) * 1000),
    };
  }

  async function get(path: string, tokens: SocialTokens) {
    const result = await httpJson(`${API}${path}`, {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    if (result.status === 401) throw new SocialRevokedError();
    if (!result.ok) throw new Error(`YouTube API answered ${result.status}`);
    return result.body;
  }

  /** Statistics of the last 10 uploads (none for an empty channel). */
  async function recentVideos(playlistId: string, tokens: SocialTokens) {
    const playlist = await get(
      `/playlistItems?part=contentDetails&maxResults=10&playlistId=${encodeURIComponent(playlistId)}`,
      tokens,
    );
    const ids: string[] = (playlist.items ?? []).map(
      (item: ProviderJson) => item.contentDetails.videoId,
    );
    if (ids.length === 0) return [];
    const videos = await get(
      `/videos?part=statistics&id=${encodeURIComponent(ids.join(","))}`,
      tokens,
    );
    return (videos.items ?? []).map((video: ProviderJson) => ({
      views: Number(video.statistics.viewCount ?? 0),
      reactions:
        Number(video.statistics.likeCount ?? 0) +
        Number(video.statistics.commentCount ?? 0),
    })) as { views: number; reactions: number }[];
  }

  return {
    authorizeUrl: (state, codeChallenge, redirectUri) =>
      `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/youtube.readonly",
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      })}`,
    exchange: (code, codeVerifier, redirectUri) =>
      token({
        grant_type: "authorization_code",
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
      }),
    refresh: (tokens) => {
      if (!tokens.refreshToken) throw new SocialRevokedError();
      return token(
        { grant_type: "refresh_token", refresh_token: tokens.refreshToken },
        tokens,
      );
    },
    fetchStats: async (tokens) => {
      const channel = (
        await get(
          "/channels?part=snippet,statistics,contentDetails&mine=true",
          tokens,
        )
      ).items?.[0];
      if (!channel) throw new Error("This Google account has no channel");
      const videos = await recentVideos(
        channel.contentDetails.relatedPlaylists.uploads,
        tokens,
      );
      const views = average(videos.map((v) => v.views));
      return {
        externalId: channel.id,
        handle: String(channel.snippet.customUrl ?? channel.snippet.title)
          .replace(/^@/, "")
          .slice(0, 100),
        profileUrl: `https://www.youtube.com/channel/${channel.id}`,
        followers: Number(channel.statistics.subscriberCount ?? 0),
        avgViews: views === null ? null : Math.round(views),
        engagementRate: percent(
          videos.filter((v) => v.views > 0).map((v) => v.reactions / v.views),
        ),
      };
    },
    revoke: async (tokens) => {
      await httpJson("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        body: new URLSearchParams({
          token: tokens.refreshToken ?? tokens.accessToken,
        }),
      });
    },
  };
}
