/**
 * Plaintext for encrypted chat messages on this install (id → text, or null
 * when it cannot be read here), and the start of a thread's encryption once
 * the server allows it (contacts revealed, flag on: Q-X1 c).
 */
import { useEffect, useMemo, useState } from 'react';

import { useMe } from '@/api/account';
import type { ChatMessage, ChatThread } from '@/api/types';

let e2eePromise: Promise<typeof import('@/e2ee/mobile')> | null = null;
const loadMobileE2ee = () => (e2eePromise ??= import('@/e2ee/mobile'));

export function useDecrypted(
  thread: ChatThread | undefined,
  messages: ChatMessage[]
): Map<string, string | null> {
  const me = useMe();
  const memberId = me.data?.user?.id;
  const enabled = Boolean(me.data?.featureFlags?.e2eeChat && memberId);
  const [texts, setTexts] = useState(() => new Map<string, string | null>());
  const pending = useMemo(
    () => messages.filter((m) => m.encrypted && !texts.has(m.id)),
    [messages, texts]
  );

  useEffect(() => {
    if (
      !enabled ||
      !memberId ||
      !thread ||
      thread.encryption !== 'NONE' ||
      !thread.contactsRevealed ||
      thread.status !== 'OPEN'
    )
      return;
    void loadMobileE2ee().then(({ ensureMobileE2ee, mobileE2ee }) =>
      ensureMobileE2ee(memberId).then((ok) =>
        ok
          ? mobileE2ee()
              .startThread(thread.id)
              .catch(() => false)
          : false
      )
    );
  }, [enabled, memberId, thread]);

  useEffect(() => {
    if (!enabled || !memberId || pending.length === 0) return;
    let cancelled = false;
    void loadMobileE2ee().then(({ ensureMobileE2ee, mobileE2ee }) =>
      ensureMobileE2ee(memberId).then(async (ok) => {
        const next = new Map<string, string | null>();
        for (const message of pending)
          next.set(
            message.id,
            ok
              ? await mobileE2ee()
                  .decrypt(message)
                  .catch(() => null)
              : null
          );
        if (!cancelled) setTexts((current) => new Map([...current, ...next]));
      })
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, memberId, pending]);

  return texts;
}
