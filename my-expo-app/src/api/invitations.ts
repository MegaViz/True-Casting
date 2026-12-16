import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, seg } from './client';
import { useCursorList } from './hooks';
import { keys } from './keys';
import type { CompanySummary, Page } from './types';

export interface MyInvitation {
  id: string;
  message: string | null;
  expiresAt: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED';
  threadId: string | null;
  listing: { id: string; title: string; company: CompanySummary } | null;
}

const mine = ['invitations', 'mine'] as const;

export function useMyInvitations() {
  return useCursorList<MyInvitation>(mine, (cursor) =>
    api.get<Page<MyInvitation>>('/invitations/mine', { query: { cursor, limit: 20 } })
  );
}

export function useInvitationAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: 'accept' | 'decline') =>
      api.post<MyInvitation>(`/invitations/${seg(id)}/${action}`),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: mine }),
        client.invalidateQueries({ queryKey: keys.chat.threads }),
      ]),
  });
}
