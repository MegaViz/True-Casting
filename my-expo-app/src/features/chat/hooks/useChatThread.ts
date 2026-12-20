import { useCallback, useMemo, useRef, useState } from 'react';

import { sendMessageRest, upsertMessage, type MessagesData } from '@/api/chat';
import { newId } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import type { ChatMessage, ChatThread } from '@/api/types';
import { sendOverSocket, sendTyping } from '@/realtime/socket';
import { toast } from '@/store/toast';
import type { LocalState } from '@/features/chat/components/MessageBubble';

interface Pending {
  clientMsgId: string;
  text: string;
  createdAt: string;
  state: LocalState;
}

export function useChatThread(
  thread: Pick<ChatThread, 'id' | 'encryption'>,
  list: ChatMessage[],
  memberId?: string
) {
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const lastTyping = useRef(0);
  const inFlight = useRef(new Set<string>());
  const encrypted = thread.encryption === 'MLS';

  const deliver = useCallback(
    async (item: Pending) => {
      if (inFlight.current.has(item.clientMsgId)) return;
      inFlight.current.add(item.clientMsgId);
      setPending((p) =>
        p.map((x) => (x.clientMsgId === item.clientMsgId ? { ...x, state: 'sending' } : x))
      );
      try {
        const sendOnce = async (retry: boolean) => {
          if (!encrypted)
            return (
              (await sendOverSocket(thread.id, item.clientMsgId, item.text)) ??
              (await sendMessageRest(thread.id, { clientMsgId: item.clientMsgId, text: item.text }))
            );
          const { mobileE2ee } = await import('@/e2ee/mobile');
          if (retry) await mobileE2ee().sync();
          const sealed = await mobileE2ee().encrypt(thread.id, item.text, item.clientMsgId);
          return (
            (await sendOverSocket(thread.id, item.clientMsgId, sealed)) ??
            (await sendMessageRest(thread.id, { clientMsgId: item.clientMsgId, ...sealed }))
          );
        };
        const message = await sendOnce(false).catch((error: Error & { code?: string }) => {
          // Keys changed while sending: sync once and seal again.
          if (encrypted && error.code === 'E2EE_EPOCH_CONFLICT') return sendOnce(true);
          throw error;
        });
        queryClient.setQueryData<MessagesData>(keys.chat.messages(thread.id), (data) =>
          upsertMessage(data, message)
        );
        void queryClient.invalidateQueries({ queryKey: keys.chat.threads });
        setPending((p) => p.filter((x) => x.clientMsgId !== item.clientMsgId));
      } catch (error) {
        setPending((p) =>
          p.map((x) => (x.clientMsgId === item.clientMsgId ? { ...x, state: 'failed' } : x))
        );
        toast.error(errorMessage(error));
      } finally {
        inFlight.current.delete(item.clientMsgId);
      }
    },
    [thread.id, encrypted]
  );

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const item: Pending = {
      clientMsgId: newId(),
      text,
      createdAt: new Date().toISOString(),
      state: 'sending',
    };
    setPending((p) => [...p, item]);
    setDraft('');
    void deliver(item);
  };

  const onType = (text: string) => {
    setDraft(text);
    if (Date.now() - lastTyping.current > 3000) {
      lastTyping.current = Date.now();
      sendTyping(thread.id);
    }
  };

  type Row = { key: string; message: ChatMessage; local?: Pending };
  const rows: Row[] = useMemo(() => {
    const server = list.map((m) => ({ key: m.id, message: m }));
    const serverIds = new Set(list.map((m) => m.clientMsgId));
    const local = pending
      .filter((p) => !serverIds.has(p.clientMsgId))
      .map((p) => ({
        key: p.clientMsgId,
        local: p,
        message: {
          id: p.clientMsgId,
          threadId: thread.id,
          senderMemberId: memberId ?? null,
          kind: 'TEXT' as const,
          text: p.text,
          masked: false,
          removed: false,
          meta: null,
          clientMsgId: p.clientMsgId,
          createdAt: p.createdAt,
        },
      }));
    return [...server, ...local].reverse();
  }, [list, memberId, pending, thread.id]);

  return { draft, rows, send, onType, retry: deliver };
}
