import { connect } from "node:http2";
import jwt from "jsonwebtoken";
import type { OutboundMessage, PushSender } from "../../core/adapters/adapters";
import { httpJson } from "../http";

const TIMEOUT = 10_000;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
type Outcome = "sent" | "failed" | "invalid" | "skipped";

interface AndroidConfig {
  project: string;
  email: string;
  key: string;
}
interface IosConfig {
  keyId: string;
  teamId: string;
  key: string;
  bundleId: string;
  production: boolean;
}

function androidSender({ project, email, key }: AndroidConfig) {
  let cached: { token: string; expiresAt: number } | undefined;
  let pending: Promise<string> | undefined;
  async function getToken() {
    if (cached && cached.expiresAt > Date.now()) return cached.token;
    if (pending) return pending;
    pending = (async () => {
      const assertion = jwt.sign(
        { scope: "https://www.googleapis.com/auth/firebase.messaging" },
        key.replaceAll("\\n", "\n"),
        {
          algorithm: "RS256",
          issuer: email,
          audience: TOKEN_URL,
          expiresIn: "1h",
        },
      );
      const result = await httpJson(TOKEN_URL, {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }),
      });
      if (
        !result.ok ||
        typeof result.body?.access_token !== "string" ||
        typeof result.body?.expires_in !== "number"
      )
        throw new Error("FCM credentials rejected");
      cached = {
        token: result.body.access_token,
        expiresAt:
          Date.now() + Math.max(0, result.body.expires_in - 300) * 1000,
      };
      return cached.token;
    })();
    try {
      return await pending;
    } finally {
      pending = undefined;
    }
  }
  return async (token: string, message: OutboundMessage): Promise<Outcome> => {
    const accessToken = await getToken();
    const result = await httpJson(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(project)}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: message.title, body: message.body },
            ...(message.deepLink
              ? { data: { deepLink: message.deepLink } }
              : {}),
          },
        }),
      },
    );
    if (result.ok) return "sent";
    if (result.status === 401 && cached?.token === accessToken)
      cached = undefined;
    const details: { errorCode?: string }[] = Array.isArray(
      result.body?.error?.details,
    )
      ? result.body.error.details
      : [];
    return details.some((detail) => detail?.errorCode === "UNREGISTERED")
      ? "invalid"
      : "failed";
  };
}

function iosSender(config: IosConfig) {
  const origin = config.production
    ? "https://api.push.apple.com"
    : "https://api.sandbox.push.apple.com";
  let auth: { token: string; expiresAt: number } | undefined;
  return (token: string, message: OutboundMessage): Promise<Outcome> => {
    if (!/^[a-f0-9]{32,512}$/i.test(token)) return Promise.resolve("invalid");
    if (!auth || auth.expiresAt <= Date.now()) {
      auth = {
        token: jwt.sign({}, config.key.replaceAll("\\n", "\n"), {
          algorithm: "ES256",
          keyid: config.keyId,
          issuer: config.teamId,
        }),
        expiresAt: Date.now() + 45 * 60_000,
      };
    }
    const bearer = auth.token;
    return new Promise<Outcome>((resolve) => {
      const session = connect(origin);
      const timeout = setTimeout(() => complete("failed"), TIMEOUT);
      const complete = (result: Outcome) => {
        clearTimeout(timeout);
        resolve(result);
        session.destroy();
      };
      session.on("error", () => complete("failed"));
      const stream = session.request({
        ":method": "POST",
        ":path": `/3/device/${token}`,
        authorization: `bearer ${bearer}`,
        "apns-topic": config.bundleId,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
      });
      let status = 0;
      let body = "";
      stream.setEncoding("utf8");
      stream.on("response", (headers) => {
        status = headers[":status"] ?? 0;
      });
      stream.on("data", (chunk) => {
        body += chunk;
      });
      stream.on("error", () => complete("failed"));
      stream.on("end", () => {
        if (status === 403 && auth?.token === bearer) auth = undefined;
        complete(
          status === 200
            ? "sent"
            : status === 410 || body.includes('"BadDeviceToken"')
              ? "invalid"
              : "failed",
        );
      });
      stream.end(
        JSON.stringify({
          aps: {
            alert: { title: message.title, body: message.body },
            sound: "default",
          },
          ...(message.deepLink ? { deepLink: message.deepLink } : {}),
        }),
      );
    });
  };
}

export function createPushSender(
  android: AndroidConfig,
  ios?: IosConfig,
): PushSender {
  const sendAndroid = androidSender(android);
  const sendIos = ios ? iosSender(ios) : undefined;
  return {
    provider: "fcm",
    async send(devices, message) {
      const outcomes = await Promise.all(
        devices.map(async ({ token, platform }) => {
          const send = platform === "ANDROID" ? sendAndroid : sendIos;
          const status = send
            ? await Promise.resolve()
                .then(() => send(token, message))
                .catch(() => "failed" as const)
            : "skipped";
          return { token, status };
        }),
      );
      return {
        status: outcomes.some(({ status }) => status === "sent")
          ? "SENT"
          : outcomes.some(({ status }) => status === "failed")
            ? "FAILED"
            : "SKIPPED",
        invalidTokens: outcomes
          .filter(({ status }) => status === "invalid")
          .map(({ token }) => token),
      };
    },
  };
}
