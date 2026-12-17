/**
 * Support conversations between members and platform staff. Text is stored
 * exactly as written (encrypted at rest) and rendered as plain text by every
 * client. The only module that writes support_threads and support_messages.
 */
import { Injectable } from "@nestjs/common";
import type { Prisma, SupportMessage, SupportThread } from "@prisma/client";
import { type AuthUser, isStaff } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { decryptField, encryptField } from "../../core/crypto/field-encryption";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import {
  RealtimeService,
  SUPPORT_STAFF_ROOM,
} from "../../core/realtime/realtime.service";
import { staffWithPermission } from "../admin/staff-directory";
import { EntitlementsService } from "../billing/entitlements.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import type {
  InboxQuery,
  OpenDto,
  SupportMessagesQuery,
  SupportSendDto,
} from "./dto/support.dto";

type Actor = AuditActor & { user: AuthUser };

const MAX_UNRESOLVED = 5;

const messageDto = (message: SupportMessage) => ({
  id: message.id.toString(),
  threadId: message.threadId,
  fromStaff: message.fromStaff,
  text: decryptField(message.bodyEnc),
  clientMsgId: message.clientMsgId,
  createdAt: message.createdAt,
});

const threadDto = (thread: SupportThread) => ({
  isTeam: thread.id === thread.memberId,
  id: thread.id,
  category: thread.category,
  subject: thread.subject,
  status: thread.status,
  unread: thread.unreadUser,
  lastMessageAt: thread.lastMessageAt,
  resolvedAt: thread.resolvedAt,
  createdAt: thread.createdAt,
});

const MEMBER_SUMMARY = {
  id: true,
  accountType: true,
  status: true,
  statusReason: true,
  suspendedUntil: true,
  email: true,
  phoneE164: true,
  firstName: true,
  username: true,
  createdAt: true,
  talentProfile: { select: { displayName: true } },
  companyProfile: { select: { companyName: true } },
} satisfies Prisma.MemberSelect;
type MemberSummary = Prisma.MemberGetPayload<{ select: typeof MEMBER_SUMMARY }>;

const memberName = (m: MemberSummary) =>
  m.talentProfile?.displayName ||
  m.companyProfile?.companyName ||
  m.firstName ||
  m.username;

const staffThreadDto = (thread: SupportThread & { member: MemberSummary }) => ({
  ...threadDto(thread),
  unread: thread.unreadStaff,
  priority: thread.priority,
  assignedTo: thread.assignedTo,
  member: {
    id: thread.member.id,
    name: memberName(thread.member),
    accountType: thread.member.accountType,
    status: thread.member.status,
  },
});

@Injectable()
export class SupportService {
  constructor(
    private readonly db: PrismaService,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditWriter,
    private readonly realtime: RealtimeService,
    private readonly entitlements: EntitlementsService,
  ) {}

  // ------------------------------------------------------------------ member

  /** Staff write as staff only, so they never own a conversation. */
  private assertMember(user: AuthUser): void {
    if (isStaff(user)) throw new DomainError("FORBIDDEN");
  }

  /** Another member's conversation looks exactly like a missing one. */
  private async own(user: AuthUser, id: string): Promise<SupportThread> {
    this.assertMember(user);
    const thread = await this.db.supportThread.findFirst({
      where: { id, memberId: user.id },
    });
    if (!thread) throw new DomainError("THREAD_NOT_FOUND");
    return thread;
  }

  async threads(user: AuthUser, cursor: string | undefined, limit: number) {
    this.assertMember(user);
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const at = after ? new Date(after.at) : null;
    const rows = await this.db.supportThread.findMany({
      where: {
        memberId: user.id,
        ...(after && at
          ? {
              OR: [
                { lastMessageAt: { lt: at } },
                { lastMessageAt: at, id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    return toPage(rows, limit, threadDto, (row) => ({
      at: row.lastMessageAt.toISOString(),
      id: row.id,
    }));
  }

  async thread(user: AuthUser, id: string) {
    return threadDto(await this.own(user, id));
  }

  /** A message this sender already sent with the same client id. */
  private sentBefore(senderMemberId: string, clientMsgId: string) {
    return this.db.supportMessage.findUnique({
      where: { senderMemberId_clientMsgId: { senderMemberId, clientMsgId } },
    });
  }

  async open(user: AuthUser, input: OpenDto) {
    this.assertMember(user);
    const repeated = await this.sentBefore(user.id, input.clientMsgId);
    if (repeated) return this.thread(user, repeated.threadId);
    if (input.category === "APPEAL" && user.status !== "SUSPENDED")
      throw new DomainError("APPEAL_NOT_AVAILABLE");
    const priority = user.companyId
      ? (await this.entitlements.forCompany(user.companyId)).prioritySupport
      : false;
    const { thread, message } = await runInTransaction(async (tx) => {
      // Serialises this member's opens, so the limits hold under concurrency.
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${user.id}::uuid FOR UPDATE`;
      const unresolved = await tx.supportThread.findMany({
        where: {
          memberId: user.id,
          id: { not: user.id },
          status: { not: "RESOLVED" },
        },
        select: { category: true },
      });
      if (unresolved.length >= MAX_UNRESOLVED)
        throw new DomainError("SUPPORT_LIMIT_REACHED");
      const appeal = input.category === "APPEAL";
      if (appeal && unresolved.some((t) => t.category === "APPEAL"))
        throw new DomainError("APPEAL_NOT_AVAILABLE");
      const created = await tx.supportThread.create({
        data: {
          memberId: user.id,
          category: input.category,
          subject: input.subject,
          priority,
          unreadStaff: 1,
        },
      });
      const first = await this.insert(tx, created.id, user.id, false, input);
      await this.alertStaff(tx, created, user.id, {
        type: appeal ? "admin.appeal_received" : "admin.support_message",
        event: "support.opened",
      });
      return { thread: created, message: first };
    });
    this.broadcast(thread, message);
    return threadDto(thread);
  }

  private insert(
    tx: Tx,
    threadId: string,
    senderMemberId: string,
    fromStaff: boolean,
    input: SupportSendDto,
  ) {
    return tx.supportMessage.create({
      data: {
        threadId,
        senderMemberId,
        fromStaff,
        bodyEnc: encryptField(input.text),
        clientMsgId: input.clientMsgId,
      },
    });
  }

  /** The assignee hears about it; an unassigned conversation goes to every handler. */
  private async alertStaff(
    tx: Tx,
    thread: SupportThread,
    memberId: string,
    alert: {
      type: "admin.appeal_received" | "admin.support_message";
      event: "support.opened" | "support.message";
    },
  ): Promise<void> {
    const [member, handlers] = await Promise.all([
      tx.member.findUniqueOrThrow({
        where: { id: memberId },
        select: MEMBER_SUMMARY,
      }),
      staffWithPermission(tx, "support.manage"),
    ]);
    const recipients =
      thread.assignedTo && handlers.includes(thread.assignedTo)
        ? [thread.assignedTo]
        : handlers;
    await this.outbox.add(tx, {
      type: alert.event,
      aggregateType: "support_thread",
      aggregateId: thread.id,
      notify: recipients.map((id) =>
        notify(
          id,
          alert.type,
          { name: memberName(member), subject: thread.subject },
          DEEP_LINKS.admin("support", thread.id),
        ),
      ),
    });
  }

  private broadcast(thread: SupportThread, message: SupportMessage): void {
    const payload = { threadId: thread.id, message: messageDto(message) };
    for (const event of ["support.message", "support.updated"] as const) {
      const body =
        event === "support.message" ? payload : { threadId: thread.id };
      this.realtime.emitToMember(thread.memberId, event, body);
      this.realtime.emitToRoom(SUPPORT_STAFF_ROOM, event, body);
    }
  }

  private updated(thread: Pick<SupportThread, "id" | "memberId">): void {
    this.realtime.emitToMember(thread.memberId, "support.updated", {
      threadId: thread.id,
    });
    this.realtime.emitToRoom(SUPPORT_STAFF_ROOM, "support.updated", {
      threadId: thread.id,
    });
  }

  /** Stored message for a retry with the same client id, also when two race. */
  private async once(
    sender: string,
    threadId: string,
    clientMsgId: string,
    write: () => Promise<SupportMessage>,
  ) {
    const same = async () => {
      const found = await this.sentBefore(sender, clientMsgId);
      if (found && found.threadId !== threadId)
        throw new DomainError("IDEMPOTENCY_MISMATCH");
      return found;
    };
    const repeated = await same();
    if (repeated) return messageDto(repeated);
    try {
      return messageDto(await write());
    } catch (error) {
      const winner = await same();
      if (winner) return messageDto(winner);
      throw error;
    }
  }

  /** Writing to a resolved conversation reopens it. */
  async send(user: AuthUser, id: string, input: SupportSendDto) {
    const thread = await this.own(user, id);
    return this.once(user.id, id, input.clientMsgId, async () => {
      const result = await runInTransaction(async (tx) => {
        const message = await this.insert(tx, id, user.id, false, input);
        const updated = await tx.supportThread.update({
          where: { id },
          data: {
            status: "OPEN",
            resolvedAt: null,
            unreadStaff: { increment: 1 },
            lastMessageAt: message.createdAt,
          },
        });
        await this.alertStaff(tx, thread, user.id, {
          type: "admin.support_message",
          event: "support.message",
        });
        return { message, updated };
      });
      this.broadcast(result.updated, result.message);
      return result.message;
    });
  }

  async messages(user: AuthUser, id: string, query: SupportMessagesQuery) {
    await this.own(user, id);
    return this.page(id, query);
  }

  private async page(threadId: string, query: SupportMessagesQuery) {
    const ascending = query.after !== undefined;
    const rows = await this.db.supportMessage.findMany({
      where: {
        threadId,
        ...(query.before === undefined
          ? {}
          : { id: { lt: BigInt(query.before) } }),
        ...(query.after === undefined
          ? {}
          : { id: { gt: BigInt(query.after) } }),
      },
      orderBy: { id: ascending ? "asc" : "desc" },
      take: query.limit,
    });
    return {
      items: (ascending ? rows : rows.reverse()).map(messageDto),
      hasMore: rows.length === query.limit,
    };
  }

  async markRead(user: AuthUser, id: string) {
    const thread = await this.own(user, id);
    await this.db.supportThread.update({
      where: { id },
      data: { unreadUser: 0 },
    });
    this.updated(thread);
    return { threadId: id, unread: 0 };
  }

  // ------------------------------------------------------------------ staff

  private async any(id: string) {
    const thread = await this.db.supportThread.findUnique({
      where: { id },
      include: { member: { select: MEMBER_SUMMARY } },
    });
    if (!thread) throw new DomainError("THREAD_NOT_FOUND");
    return thread;
  }

  async inbox(user: AuthUser, query: InboxQuery) {
    const after = decodeCursor<{ p: number; at: string; id: string }>(
      query.cursor,
    );
    const contains = query.q
      ? { contains: query.q, mode: "insensitive" as const }
      : null;
    const and: Prisma.SupportThreadWhereInput[] = [];
    if (contains)
      and.push({
        OR: [
          { subject: contains },
          { member: { firstName: contains } },
          { member: { talentProfile: { displayName: contains } } },
          { member: { companyProfile: { companyName: contains } } },
        ],
      });
    if (after) {
      const at = new Date(after.at);
      const priority = after.p === 1;
      and.push({
        OR: [
          ...(priority ? [{ priority: false }] : []),
          { priority, lastMessageAt: { lt: at } },
          { priority, lastMessageAt: at, id: { lt: after.id } },
        ],
      });
    }
    const [rows, waiting] = await Promise.all([
      this.db.supportThread.findMany({
        where: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.category ? { category: query.category } : {}),
          ...(query.priority ? { priority: query.priority === "true" } : {}),
          ...(query.assigned === "me" ? { assignedTo: user.id } : {}),
          ...(query.assigned === "none" ? { assignedTo: null } : {}),
          AND: and,
        },
        orderBy: [
          { priority: "desc" },
          { lastMessageAt: "desc" },
          { id: "desc" },
        ],
        take: query.limit + 1,
        include: { member: { select: MEMBER_SUMMARY } },
      }),
      this.db.supportThread.count({
        where: { status: { not: "RESOLVED" }, unreadStaff: { gt: 0 } },
      }),
    ]);
    const page = toPage(rows, query.limit, staffThreadDto, (row) => ({
      p: row.priority ? 1 : 0,
      at: row.lastMessageAt.toISOString(),
      id: row.id,
    }));
    return { ...page, unreadThreads: waiting };
  }

  /** Conversation with a member summary; every open is audited. */
  async staffView(actor: Actor, id: string, query: SupportMessagesQuery) {
    const thread = await this.any(id);
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "support.read",
        entityType: "support_thread",
        entityId: id,
      }),
    );
    const { member } = thread;
    return {
      thread: staffThreadDto(thread),
      member: {
        id: member.id,
        name: memberName(member),
        accountType: member.accountType,
        status: member.status,
        statusReason: member.statusReason,
        suspendedUntil: member.suspendedUntil,
        email: member.email,
        phone: member.phoneE164,
        createdAt: member.createdAt,
      },
      messages: await this.page(id, query),
    };
  }

  // Reserve the member UUID as the primary key of their one staff-initiated
  // thread. Ordinary support requests always get server-generated UUIDs.
  async team(user: AuthUser) {
    this.assertMember(user);
    const thread = await this.db.supportThread.findFirst({
      where: { id: user.id, memberId: user.id },
      include: { messages: { orderBy: { id: "desc" }, take: 1 } },
    });
    return {
      thread: thread
        ? {
            ...threadDto(thread),
            preview: thread.messages[0]
              ? decryptField(thread.messages[0].bodyEnc).slice(0, 160)
              : "",
          }
        : null,
    };
  }

  async teamHistory(actor: Actor, id: string, query: SupportMessagesQuery) {
    const thread = await this.db.supportThread.findFirst({
      where: { id, memberId: id },
      select: { id: true },
    });
    if (!thread) return { items: [], hasMore: false };
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "support.read",
        entityType: "support_thread",
        entityId: id,
      }),
    );
    return this.page(id, query);
  }

  async reply(actor: Actor, id: string, input: SupportSendDto, team = false) {
    const existing = team ? null : await this.any(id);
    return this.once(actor.user.id, id, input.clientMsgId, async () => {
      const result = await runInTransaction(async (tx) => {
        if (team) {
          const target = await tx.member.findFirst({
            where: {
              id,
              role: "member",
              status: { in: ["ACTIVE", "SUSPENDED"] },
            },
            select: { id: true },
          });
          if (!target) throw new DomainError("THREAD_NOT_FOUND");
        }
        const thread =
          existing ??
          (await tx.supportThread.upsert({
            where: { id },
            create: {
              id,
              memberId: id,
              category: "OTHER",
              subject: "Team Broadcasting",
            },
            update: { subject: "Team Broadcasting" },
          }));
        if (team && thread.memberId !== id)
          throw new DomainError("THREAD_NOT_FOUND");
        const message = await this.insert(tx, id, actor.user.id, true, input);
        const updated = await tx.supportThread.update({
          where: { id },
          data: {
            status: "WAITING_USER",
            resolvedAt: null,
            unreadUser: { increment: 1 },
            assignedTo: thread.assignedTo ?? actor.user.id,
            lastMessageAt: message.createdAt,
          },
        });
        await this.audit.write(tx, actor, {
          action: "support.reply",
          entityType: "support_thread",
          entityId: id,
        });
        await this.outbox.add(tx, {
          type: "support.message",
          aggregateType: "support_thread",
          aggregateId: id,
          notify: [
            notify(
              thread.memberId,
              "support.reply",
              { subject: thread.subject },
              DEEP_LINKS.support(id),
            ),
          ],
        });
        return { message, updated };
      });
      this.broadcast(result.updated, result.message);
      return result.message;
    });
  }

  private async change(
    actor: Actor,
    id: string,
    action: "assign" | "resolve" | "reopen",
    data: Prisma.SupportThreadUpdateInput,
  ) {
    await this.any(id);
    await runInTransaction(async (tx) => {
      await tx.supportThread.update({ where: { id }, data });
      await this.audit.write(tx, actor, {
        action: `support.${action}`,
        entityType: "support_thread",
        entityId: id,
      });
    });
    const thread = await this.any(id);
    this.updated(thread);
    return staffThreadDto(thread);
  }

  assign(actor: Actor, id: string) {
    return this.change(actor, id, "assign", { assignedTo: actor.user.id });
  }

  resolve(actor: Actor, id: string) {
    return this.change(actor, id, "resolve", {
      status: "RESOLVED",
      resolvedAt: new Date(),
      unreadStaff: 0,
    });
  }

  reopen(actor: Actor, id: string) {
    return this.change(actor, id, "reopen", {
      status: "OPEN",
      resolvedAt: null,
    });
  }

  async staffRead(id: string) {
    const thread = await this.any(id);
    await this.db.supportThread.update({
      where: { id },
      data: { unreadStaff: 0 },
    });
    this.updated(thread);
    return { threadId: id, unread: 0 };
  }

  // ------------------------------------------------------------------ lifecycle

  /** Account deletion: nothing the member wrote or received is kept. */
  async purge(tx: Tx, memberId: string): Promise<void> {
    await tx.supportThread.deleteMany({ where: { memberId } });
  }

  async exportMessages(memberId: string) {
    const rows = await this.db.supportMessage.findMany({
      where: { thread: { memberId } },
      orderBy: { id: "asc" },
      take: 10_000,
    });
    return rows.map(messageDto);
  }
}
