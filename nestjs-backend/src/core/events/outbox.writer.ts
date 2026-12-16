/**
 * Transactional outbox: side effects (notifications, emails, counters, socket
 * pushes, scheduled checks) are written in the same transaction as the
 * business change and relayed to queues by the worker (OutboxRelay).
 */
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { Tx } from "../prisma/prisma.service";
import type { DomainEventType, NotificationIntent } from "./domain-events";

export interface OutboxEventInput {
  type: DomainEventType;
  aggregateType: string;
  aggregateId: string;
  payload?: Record<string, unknown>;
  /** Members to notify; each becomes a `notify.dispatch` job. */
  notify?: NotificationIntent[];
}

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    ),
  ) as Prisma.InputJsonValue;

@Injectable()
export class OutboxWriter {
  async add(tx: Tx, event: OutboxEventInput): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        eventType: event.type,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: toJson({
          ...(event.payload ?? {}),
          notify: event.notify ?? [],
        }),
      },
    });
  }

  async addMany(tx: Tx, events: OutboxEventInput[]): Promise<void> {
    for (const event of events) await this.add(tx, event);
  }
}
