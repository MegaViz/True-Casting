/**
 * Chat delivery receipts (docs/REALTIME.md): at most one `delivered` emit per
 * thread per second, carrying the highest message id seen. The server keeps
 * the pointer monotonic, so a lost or repeated emit is harmless.
 */
import type { ChatReceipt, ReceiptState } from "@/lib/api/types";
import { emitWithAck } from "@/lib/realtime/socket";

const COALESCE_MS = 1_000;
const pending = new Map<string, number>();
const sent = new Map<string, number>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function flush(threadId: string) {
  timers.delete(threadId);
  const id = pending.get(threadId);
  pending.delete(threadId);
  if (!id || id <= (sent.get(threadId) ?? 0)) return;
  sent.set(threadId, id);
  void emitWithAck("delivered", { threadId, lastDeliveredMessageId: id });
}

export const receipts = {
  delivered(threadId: string, messageId: string | number) {
    const id = Number(messageId);
    if (!Number.isFinite(id) || id <= 0) return;
    if (id > (pending.get(threadId) ?? 0)) pending.set(threadId, id);
    if (!timers.has(threadId))
      timers.set(
        threadId,
        setTimeout(() => flush(threadId), COALESCE_MS),
      );
  },
  reset() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    pending.clear();
    sent.clear();
  },
};

/** Tick state of one of my messages against the other side's pointers. */
export function receiptState(
  messageId: string,
  peer: ChatReceipt | null | undefined,
): ReceiptState | null {
  if (!peer) return null;
  const id = BigInt(messageId);
  if (peer.lastReadMessageId !== null && id <= BigInt(peer.lastReadMessageId))
    return "read";
  if (id <= BigInt(peer.lastDeliveredMessageId)) return "delivered";
  return "sent";
}
