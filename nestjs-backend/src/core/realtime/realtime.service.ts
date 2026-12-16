/**
 * Emits Socket.io events from any process (api or worker) through the Redis
 * emitter; the adapter in every api process delivers them to local sockets.
 * Rooms: `member:{id}` (auto-joined on connect) and `thread:{id}`.
 */
import { Injectable } from "@nestjs/common";
import { Emitter } from "@socket.io/redis-emitter";
import Logger from "../../shared/utils/logger.util";
import { RedisService } from "../redis/redis.service";
import { REALTIME_NAMESPACE, SOCKET_IO_KEY } from "./redis-io.adapter";

export const memberRoom = (memberId: string) => `member:${memberId}`;
/** Company workspace members; joined by the gateway, never by request. */
export const companyRoom = (companyId: string) => `company:${companyId}`;
/** Staff who may answer support; joined by the gateway, never by request. */
export const SUPPORT_STAFF_ROOM = "staff:support";
/** Staff who moderate verifications or reports; joined by the gateway. */
export const ADMIN_QUEUE_ROOM = "staff:queues";
export const threadRoom = (threadId: string) => `thread:${threadId}`;
/** E2EE handshake messages for one device (only when the e2ee_chat flag is on). */
export const deviceRoom = (e2eeDeviceId: string) => `device:${e2eeDeviceId}`;

export const PRESENCE_TTL_MS = 60_000;
export const PRESENCE_HEARTBEAT_MS = 25_000;

const toWire = (payload: unknown) =>
  JSON.parse(
    JSON.stringify(payload, (_k, value) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
  );

@Injectable()
export class RealtimeService {
  private emitter?: Emitter;

  constructor(private readonly redis: RedisService) {}

  private get nsp() {
    // The emitter never awaits `publish`: route it through a client whose
    // rejections are logged, so a Redis blip or shutdown never crashes the process.
    const pub = this.redis.pub;
    const client = {
      publish: (channel: string, message: string | Buffer) =>
        pub.publish(channel, message).catch((error: Error) => {
          Logger.warn("Realtime publish failed", { message: error.message });
          return 0;
        }),
    };
    this.emitter ??= new Emitter(client, { key: SOCKET_IO_KEY });
    return this.emitter.of(REALTIME_NAMESPACE);
  }

  emitToMember(memberId: string, event: string, payload: unknown): void {
    try {
      this.nsp.to(memberRoom(memberId)).emit(event, toWire(payload));
    } catch (error) {
      Logger.warn("Realtime emit failed", {
        event,
        message: (error as Error).message,
      });
    }
  }

  emitToThread(threadId: string, event: string, payload: unknown): void {
    try {
      this.nsp.to(threadRoom(threadId)).emit(event, toWire(payload));
    } catch (error) {
      Logger.warn("Realtime emit failed", {
        event,
        message: (error as Error).message,
      });
    }
  }

  /** Rooms other than a member or a thread (for example the staff support inbox). */
  emitToRoom(room: string, event: string, payload: unknown): void {
    try {
      this.nsp.to(room).emit(event, toWire(payload));
    } catch (error) {
      Logger.warn("Realtime emit failed", {
        event,
        message: (error as Error).message,
      });
    }
  }

  /** Removes every socket of every member from a room (thread blocked or closed). */
  clearRoom(room: string): void {
    try {
      this.nsp.in(room).socketsLeave(room);
    } catch (error) {
      Logger.warn("Realtime room clear failed", {
        message: (error as Error).message,
      });
    }
  }

  // ------------------------------------------------------------- presence v2

  /**
   * Presence v2: one sorted set per member (and per open thread) whose members
   * are `{socketId}|{platform}` (thread: `{memberId}|{socketId}`) scored by
   * expiry. Gateways add on connect, remove on disconnect and refresh every
   * PRESENCE_HEARTBEAT_MS, so a crashed process drops out after PRESENCE_TTL_MS.
   * Lives on the LRU cache instance: an evicted key reads as offline (safe: push is sent).
   */
  presenceKey(memberId: string): string {
    return this.redis.key("presence", "v2", memberId);
  }

  threadPresenceKey(threadId: string): string {
    return this.redis.key("presence", "v2", "thread", threadId);
  }

  /** Adds (or refreshes) entries; each item is [key, member]. Best-effort. */
  async touchPresence(entries: [string, string][]): Promise<void> {
    if (entries.length === 0) return;
    const now = Date.now();
    const pipeline = this.redis.cache.multi();
    for (const key of new Set(entries.map(([key]) => key)))
      pipeline
        .zremrangebyscore(key, "-inf", now)
        .pexpire(key, PRESENCE_TTL_MS * 2);
    for (const [key, member] of entries)
      pipeline.zadd(key, now + PRESENCE_TTL_MS, member);
    await pipeline.exec().catch(() => undefined);
  }

  async dropPresence(entries: [string, string][]): Promise<void> {
    if (entries.length === 0) return;
    const pipeline = this.redis.cache.multi();
    for (const [key, member] of entries) pipeline.zrem(key, member);
    await pipeline.exec().catch(() => undefined);
  }

  /** Live (unexpired) set members. */
  async livePresence(key: string): Promise<string[]> {
    try {
      return await this.redis.cache.zrangebyscore(key, Date.now(), "+inf");
    } catch {
      return [];
    }
  }

  /**
   * True when the member has a live socket (optionally on one platform, e.g.
   * MOBILE for the push rule, decision Q-S4). Redis failure reads as offline.
   */
  async isOnline(memberId: string, platform?: string): Promise<boolean> {
    const live = await this.livePresence(this.presenceKey(memberId));
    return platform
      ? live.some((entry) => entry.endsWith(`|${platform}`))
      : live.length > 0;
  }

  /** Member ids with the thread open right now. */
  async threadPresentMembers(threadId: string): Promise<Set<string>> {
    const live = await this.livePresence(this.threadPresenceKey(threadId));
    return new Set(live.map((entry) => entry.split("|")[0] as string));
  }
}
