/**
 * Socket.io `/chat` namespace (chat + notifications).
 *
 * - Handshake: `auth.token` = access token, validated exactly like
 *   JwtAuthGuard (signature + session snapshot); the socket joins `member:{id}`.
 *   Rejections carry a stable code in `err.message` and `err.data.code`:
 *   AUTH_REQUIRED, SESSION_INVALID, ACCOUNT_BLOCKED, TOO_MANY_CONNECTIONS.
 * - Sessions are re-validated every 15 minutes; a `session.revoked` broadcast
 *   (sign-out, suspension, password reset) disconnects affected sockets at once.
 * - Presence v2 (RealtimeService): per-socket entries refreshed every 25 s, so a
 *   crashed process stops counting after 60 s.
 * Client events: thread.join / thread.leave / message.send / typing / read /
 * delivered / presence.query (all acked).
 */
import {
  Logger as NestLogger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Namespace, Socket } from "socket.io";
import type { ZodType } from "zod";
import { z } from "zod";
import { type AuthUser, isStaff } from "../../common/auth/auth-user";
import { hasPermission } from "../../common/auth/permissions";
import { envConfig } from "../../config/env.validation";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { resolveLocale, translate } from "../../core/i18n/i18n.service";
import { SecurityPolicyService } from "../../core/config/security-policy.service";
import { metrics } from "../../core/observability/metrics";
import { RateLimiterService } from "../../core/rate-limit/rate-limiter.service";
import {
  ADMIN_QUEUE_ROOM,
  companyRoom,
  deviceRoom,
  memberRoom,
  PRESENCE_HEARTBEAT_MS,
  RealtimeService,
  SUPPORT_STAFF_ROOM,
  threadRoom,
} from "../../core/realtime/realtime.service";
import { REALTIME_NAMESPACE } from "../../core/realtime/redis-io.adapter";
import { CHANNELS, RedisService } from "../../core/redis/redis.service";
import type { SessionRevokedMessage } from "../../core/session/session.service";
import { SessionService } from "../../core/session/session.service";
import { verifyAccessToken } from "../../shared/utils/auth-token.util";

import { DEFAULT_SECURITY_POLICY, staffMfaState } from "../auth/mfa/mfa.rules";
import { E2eeService } from "../e2ee/e2ee.service";
import { ChatService } from "./chat.service";
import { deliveredSchema, readSchema, socketSendSchema } from "./dto/chat.dto";

const REVALIDATE_MS = 15 * 60_000;
const TYPING_THROTTLE_MS = 2_000;
/** Concurrent sockets per member across all api instances (phone, tablet, a few tabs). */
const MAX_SOCKETS_PER_MEMBER = 10;
const threadIdSchema = z.object({ threadId: z.uuid() }).strict();

export type HandshakeCode =
  | "AUTH_REQUIRED"
  | "SESSION_INVALID"
  | "ACCOUNT_BLOCKED"
  | "TOO_MANY_CONNECTIONS";

class HandshakeError extends Error {
  constructor(readonly code: HandshakeCode) {
    super(code);
  }
}

interface SocketData {
  member: AuthUser;
  platform: string;
  /** Threads this socket joined (presence entries to refresh and drop). */
  threads: Set<string>;
  e2eeDeviceId?: string;
  revalidate?: ReturnType<typeof setInterval>;
  lastTypingAt?: number;
}

type Ack =
  | { ok: true; [key: string]: unknown }
  | { ok: false; error: { code: string; message: string } };

function errorAck(
  error: unknown,
  locale: ReturnType<typeof resolveLocale>,
): Ack {
  if (error instanceof DomainError)
    return {
      ok: false,
      error: {
        code: error.code,
        message:
          (locale === "en"
            ? undefined
            : translate(`errors.${error.code}`, {}, locale)) ?? error.message,
      },
    };
  return {
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "The chat server could not process that message. Send it again.",
    },
  };
}

function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new DomainError("VALIDATION_ERROR", undefined, "Invalid payload");
  return result.data;
}

@WebSocketGateway({ namespace: REALTIME_NAMESPACE })
export class ChatGateway
  implements OnGatewayInit, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer() private server!: Namespace;
  private readonly logger = new NestLogger("ChatGateway");
  private subscriber?: ReturnType<RedisService["subscriber"]>;
  private heartbeat?: ReturnType<typeof setInterval>;
  /** Set on shutdown: Redis clients close before sockets disconnect, so skip presence work. */
  private closing = false;

  constructor(
    private readonly chat: ChatService,
    private readonly sessions: SessionService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeService,
    private readonly limiter: RateLimiterService,
    private readonly policy: SecurityPolicyService,
    private readonly flags: FeatureFlagsService,
    private readonly e2ee: E2eeService,
  ) {}

  afterInit(server: Namespace): void {
    server.use((socket, next) => {
      this.authenticate(socket)
        .then(() => next())
        .catch((error: unknown) => {
          const code =
            error instanceof HandshakeError ? error.code : "SESSION_INVALID";
          metrics.socketConnectErrors.inc({ code });
          const rejection = new Error(code) as Error & {
            data?: { code: HandshakeCode };
          };
          rejection.data = { code };
          next(rejection);
        });
    });
    server.on("connection", (socket: Socket) => this.onConnected(socket));
    this.heartbeat = setInterval(
      () => void this.refreshPresence(),
      PRESENCE_HEARTBEAT_MS,
    );
    this.heartbeat.unref?.();
  }

  private async authenticate(socket: Socket): Promise<void> {
    const auth = socket.handshake.auth as
      | { token?: unknown; e2eeDeviceId?: unknown }
      | undefined;
    if (typeof auth?.token !== "string" || auth.token.length === 0)
      throw new HandshakeError("AUTH_REQUIRED");
    let payload: ReturnType<typeof verifyAccessToken>;
    try {
      payload = verifyAccessToken(auth.token);
    } catch {
      throw new HandshakeError("SESSION_INVALID");
    }
    const member = await this.sessions.load(payload.sid, payload.sub);
    if (!member || member.sessionVersion !== payload.sv)
      throw new HandshakeError("SESSION_INVALID");
    if (member.status === "BLOCKED" || member.status === "DELETED")
      throw new HandshakeError("ACCOUNT_BLOCKED");
    const live = await this.realtime.livePresence(
      this.realtime.presenceKey(member.id),
    );
    if (live.length >= MAX_SOCKETS_PER_MEMBER)
      throw new HandshakeError("TOO_MANY_CONNECTIONS");
    const data = socket.data as SocketData;
    data.member = member;
    data.platform = member.clientKind;
    data.threads = new Set();
    // E2EE device room: only a registered, unrevoked device of this member.
    if (typeof auth.e2eeDeviceId === "string" && auth.e2eeDeviceId.length <= 64)
      data.e2eeDeviceId = await this.e2ee
        .activeDeviceId(member.id, auth.e2eeDeviceId)
        .catch(() => undefined);
  }

  private onConnected(socket: Socket): void {
    const data = socket.data as SocketData;
    void socket.join(memberRoom(data.member.id));
    if (data.member.companyId)
      void socket.join(companyRoom(data.member.companyId));
    if (data.e2eeDeviceId) void socket.join(deviceRoom(data.e2eeDeviceId));
    void this.syncStaffRoom(socket);
    metrics.sockets.inc();
    void this.realtime.touchPresence([this.memberEntry(socket)]);
    data.revalidate = setInterval(() => {
      void this.sessions.load(data.member.sid, data.member.id).then((fresh) => {
        if (!fresh || fresh.sessionVersion !== data.member.sessionVersion)
          this.revoke(socket);
        else {
          data.member = fresh;
          void this.syncStaffRoom(socket);
        }
      });
    }, REVALIDATE_MS);
    data.revalidate.unref?.();
  }

  private memberEntry(socket: Socket): [string, string] {
    const data = socket.data as SocketData;
    return [
      this.realtime.presenceKey(data.member.id),
      `${socket.id}|${data.platform}`,
    ];
  }

  private threadEntry(socket: Socket, threadId: string): [string, string] {
    const data = socket.data as SocketData;
    return [
      this.realtime.threadPresenceKey(threadId),
      `${data.member.id}|${socket.id}`,
    ];
  }

  /** One pipeline per process: every local socket's member and thread entries. */
  private async refreshPresence(): Promise<void> {
    const entries: [string, string][] = [];
    for (const socket of this.server?.sockets.values() ?? []) {
      const data = socket.data as SocketData;
      if (!data.member) continue;
      entries.push(this.memberEntry(socket));
      for (const threadId of data.threads)
        entries.push(this.threadEntry(socket, threadId));
    }
    metrics.presenceEntries.set(entries.length);
    await this.realtime.touchPresence(entries);
  }

  /** Support events reach only staff who hold the permission right now. */
  private async syncStaffRoom(socket: Socket): Promise<void> {
    const { member } = socket.data as SocketData;
    // Staff who still owe 2FA enrolment stay out, as on the HTTP side (S15).
    const enrolled =
      isStaff(member) &&
      staffMfaState(
        member,
        await this.policy.get().catch(() => DEFAULT_SECURITY_POLICY),
        envConfig.STAFF_MFA_REQUIRED,
      ) === "ok";
    if (enrolled && hasPermission(member, "support.manage"))
      void socket.join(SUPPORT_STAFF_ROOM);
    else void socket.leave(SUPPORT_STAFF_ROOM);
    if (
      enrolled &&
      (hasPermission(member, "verifications.review") ||
        hasPermission(member, "reports.resolve"))
    )
      void socket.join(ADMIN_QUEUE_ROOM);
    else void socket.leave(ADMIN_QUEUE_ROOM);
  }

  handleDisconnect(socket: Socket): void {
    const data = socket.data as SocketData;
    if (!data.member) return;
    if (data.revalidate) clearInterval(data.revalidate);
    metrics.sockets.dec();
    if (this.closing) return;
    const threads = [...data.threads];
    data.threads.clear();
    void this.realtime
      .dropPresence([
        this.memberEntry(socket),
        ...threads.map((threadId) => this.threadEntry(socket, threadId)),
      ])
      .then(() =>
        Promise.all(
          threads.map((threadId) => this.announcePresence(socket, threadId)),
        ),
      );
  }

  private revoke(socket: Socket): void {
    socket.emit("session.revoked", {});
    socket.disconnect(true);
  }

  async onModuleInit(): Promise<void> {
    this.subscriber = this.redis.subscriber();
    this.subscriber.on("message", (_channel: string, raw: string) => {
      try {
        const message = JSON.parse(raw) as SessionRevokedMessage;
        void this.server
          ?.in(memberRoom(message.memberId))
          .local.fetchSockets()
          .then((sockets) => {
            for (const socket of sockets) {
              const member = (socket.data as SocketData).member;
              if (!message.sid || member?.sid === message.sid) {
                socket.emit(
                  message.workspaceChanged
                    ? "workspace.changed"
                    : "session.revoked",
                  {},
                );
                socket.disconnect(true);
              }
            }
          });
      } catch (error) {
        this.logger.warn(
          `Bad session.revoked message: ${(error as Error).message}`,
        );
      }
    });
    await this.subscriber.subscribe(CHANNELS.sessionRevoked);
  }

  async onModuleDestroy(): Promise<void> {
    this.closing = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
    await this.subscriber?.quit().catch(() => undefined);
  }

  // --------------------------------------------------------------- presence

  /**
   * Tells the thread room whether this member's side is present. "Online"
   * means the side has the conversation open (Q-S2); hidden members and a
   * switched-off flag never announce.
   */
  private async announcePresence(
    socket: Socket,
    threadId: string,
  ): Promise<void> {
    try {
      const { member } = socket.data as SocketData;
      if (!(await this.flags.isEnabled("chatPresence"))) return;
      if (!(await this.chat.activityVisible(member.id))) return;
      const present = await this.realtime.threadPresentMembers(threadId);
      this.realtime.emitToThread(threadId, "presence.updated", {
        threadId,
        memberId: member.id,
        side: member.companyId ? "COMPANY" : "TALENT",
        online: present.has(member.id),
      });
    } catch {
      // Presence is best-effort.
    }
  }

  // --------------------------------------------------------------- events

  private async handle(
    socket: Socket,
    event: string,
    run: () => Promise<Record<string, unknown>>,
  ): Promise<Ack> {
    try {
      const result = await run();
      metrics.socketEvents.inc({ event, result: "ok" });
      return { ok: true, ...result };
    } catch (error) {
      metrics.socketEvents.inc({ event, result: "error" });
      const { member } = socket.data as SocketData;
      return errorAck(
        error,
        resolveLocale(
          member?.locale,
          socket.handshake.headers["accept-language"],
        ),
      );
    }
  }

  @SubscribeMessage("thread.join")
  join(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "thread.join", async () => {
      const { threadId } = parse(threadIdSchema, body);
      const data = socket.data as SocketData;
      const limit = await this.limiter.consume("chatJoin", data.member.id);
      if (!limit.allowed)
        throw new DomainError("RATE_LIMITED", undefined, "Too many requests");
      await this.chat.participantThread(data.member, threadId);
      await socket.join(threadRoom(threadId));
      data.threads.add(threadId);
      await this.realtime.touchPresence([this.threadEntry(socket, threadId)]);
      void this.announcePresence(socket, threadId);
      return { threadId };
    });
  }

  @SubscribeMessage("thread.leave")
  leave(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "thread.leave", async () => {
      const { threadId } = parse(threadIdSchema, body);
      const data = socket.data as SocketData;
      await socket.leave(threadRoom(threadId));
      if (data.threads.delete(threadId)) {
        await this.realtime.dropPresence([this.threadEntry(socket, threadId)]);
        void this.announcePresence(socket, threadId);
      }
      return { threadId };
    });
  }

  @SubscribeMessage("message.send")
  send(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "message.send", async () => {
      const { threadId, ...input } = parse(socketSendSchema, body);
      const message = await this.chat.send(
        (socket.data as SocketData).member,
        threadId,
        input,
        (socket.data as SocketData).e2eeDeviceId,
      );
      return { message };
    });
  }

  @SubscribeMessage("typing")
  typing(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "typing", async () => {
      const { threadId } = parse(threadIdSchema, body);
      const data = socket.data as SocketData;
      if (!socket.rooms.has(threadRoom(threadId)))
        throw new DomainError("FORBIDDEN", undefined, "Join the thread first");
      const now = Date.now();
      if (!data.lastTypingAt || now - data.lastTypingAt > TYPING_THROTTLE_MS) {
        data.lastTypingAt = now;
        socket
          .to(threadRoom(threadId))
          .emit("typing", { threadId, memberId: data.member.id });
      }
      return {};
    });
  }

  @SubscribeMessage("read")
  read(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "read", async () => {
      const input = parse(
        readSchema.extend({ threadId: z.uuid() }).strict(),
        body,
      );
      return this.chat.markRead(
        (socket.data as SocketData).member,
        input.threadId,
        input.lastReadMessageId,
      );
    });
  }

  @SubscribeMessage("delivered")
  delivered(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "delivered", async () => {
      const input = parse(deliveredSchema, body);
      return this.chat.markDelivered(
        (socket.data as SocketData).member,
        input.threadId,
        input.lastDeliveredMessageId,
      );
    });
  }

  @SubscribeMessage("presence.query")
  presenceQuery(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    return this.handle(socket, "presence.query", async () => {
      const { threadId } = parse(threadIdSchema, body);
      const { member } = socket.data as SocketData;
      const thread = await this.chat.participantThread(member, threadId);
      if (!socket.rooms.has(threadRoom(threadId)))
        throw new DomainError("FORBIDDEN", undefined, "Join the thread first");
      if (!(await this.flags.isEnabled("chatPresence"))) return { peers: [] };
      const present = await this.realtime.threadPresentMembers(threadId);
      const isCompany = thread.companyId === member.companyId;
      const peers: { memberId: string; online: boolean }[] = [];
      for (const memberId of present) {
        if (memberId === member.id) continue;
        if ((memberId === thread.talentMemberId) !== isCompany) continue;
        if (await this.chat.activityVisible(memberId))
          peers.push({ memberId, online: true });
      }
      return { peers };
    });
  }
}
