import { act, renderHook } from '@testing-library/react-native';

import { sendMessageRest, type MessagesData } from '@/api/chat';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import type { ChatMessage } from '@/api/types';
import { useChatThread } from '@/features/chat/hooks/useChatThread';
import { sendOverSocket, sendTyping } from '@/realtime/socket';
import { toast } from '@/store/toast';

jest.mock('@/api/chat', () => ({
  ...jest.requireActual('@/api/chat'),
  sendMessageRest: jest.fn(),
}));
jest.mock('@/realtime/socket', () => ({ sendOverSocket: jest.fn(), sendTyping: jest.fn() }));
jest.mock('@/store/toast', () => ({ toast: { error: jest.fn() } }));

afterEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
});

it('falls back to REST, displays a failed message and retries using the same client ID', async () => {
  jest.mocked(sendOverSocket).mockResolvedValue(null);
  jest.mocked(sendMessageRest).mockRejectedValueOnce(new Error('Offline'));
  const { result } = await renderHook(() =>
    useChatThread({ id: 'thread-1', encryption: 'NONE' }, [], 'member-1')
  );
  await act(() => result.current.onType('  Hello  '));
  expect(sendTyping).toHaveBeenCalledWith('thread-1');
  await act(() => result.current.send());
  expect(result.current.draft).toBe('');
  const pending = result.current.rows[0]?.local;
  expect(pending).toMatchObject({ state: 'failed', text: 'Hello' });
  expect(toast.error).toHaveBeenCalledTimes(1);
  if (!pending) throw new Error('Expected the failed message to stay visible');
  const delivered: ChatMessage = { ...result.current.rows[0]!.message, id: '42' };
  jest.mocked(sendMessageRest).mockResolvedValueOnce(delivered);
  await act(() => result.current.retry(pending));
  expect(sendMessageRest).toHaveBeenLastCalledWith('thread-1', {
    clientMsgId: pending.clientMsgId,
    text: 'Hello',
  });
  expect(
    queryClient.getQueryData<MessagesData>(keys.chat.messages('thread-1'))?.pages[0]?.items
  ).toEqual([delivered]);
  expect(result.current.rows).toEqual([]);
});

it('ignores blank drafts', async () => {
  const { result } = await renderHook(() =>
    useChatThread({ id: 'thread-1', encryption: 'NONE' }, [])
  );
  await act(() => result.current.onType('  '));
  await act(() => result.current.send());
  expect(sendOverSocket).not.toHaveBeenCalled();
  expect(result.current.rows).toEqual([]);
});
