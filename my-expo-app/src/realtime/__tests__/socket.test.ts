import { AppState, type AppStateStatus } from 'react-native';
import { io } from 'socket.io-client';

import { fetchMessagesAfter, type MessagesData, type MessagesPage } from '@/api/chat';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import type { ChatMessage } from '@/api/types';
import { tokens } from '@/auth/tokens';
import { joinThread, startRealtime, stopRealtime, useRealtime } from '@/realtime/socket';

jest.mock('socket.io-client', () => ({ io: jest.fn() }));
jest.mock('@/auth/session', () => ({ onSignOut: jest.fn(), endSessionLocally: jest.fn() }));
jest.mock('@/api/chat', () => ({
  ...jest.requireActual('@/api/chat'),
  fetchMessagesAfter: jest.fn(),
}));

function message(id: number): ChatMessage {
  return {
    id: String(id),
    threadId: 'thread-1',
    senderMemberId: 'member-1',
    kind: 'TEXT',
    text: 'Hello',
    masked: false,
    removed: false,
    meta: null,
    clientMsgId: null,
    createdAt: '2026-12-07T00:00:00Z',
  };
}

function setup() {
  const handlers = new Map<string, (payload?: unknown) => void>();
  const remove = jest.fn();
  let onAppState!: (state: AppStateStatus) => void;
  const connection = {
    connected: false,
    connect: jest.fn(() => {
      connection.connected = true;
      handlers.get('connect')?.();
    }),
    disconnect: jest.fn(() => {
      connection.connected = false;
      handlers.get('disconnect')?.();
    }),
    on: jest.fn((event: string, handler: (payload?: unknown) => void) =>
      handlers.set(event, handler)
    ),
    emit: jest.fn(),
    emitWithAck: jest.fn(async () => ({ ok: true, peers: [] })),
    timeout: jest.fn(function <T>(this: T) {
      return this;
    }),
    removeAllListeners: jest.fn(() => handlers.clear()),
  };
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    onAppState = listener;
    return { remove };
  });
  jest.mocked(io).mockReturnValue(connection as unknown as ReturnType<typeof io>);
  tokens.setAccess('access-0', 900);
  startRealtime();
  return {
    connection,
    remove,
    fire: (event: string, payload: unknown) => handlers.get(event)?.(payload),
    state: (state: AppStateStatus) => onAppState(state),
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});

afterEach(async () => {
  stopRealtime();
  queryClient.clear();
  await tokens.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('authenticates, waits for the background grace period, then rejoins and resyncs', async () => {
  const { connection, state } = setup();
  expect(io).toHaveBeenCalledWith(
    'https://api.test/chat',
    expect.objectContaining({ auth: { token: 'access-0' } })
  );
  connection.connect();
  expect(useRealtime.getState().connected).toBe(true);
  joinThread('thread-1');
  const key = keys.chat.messages('thread-1');
  queryClient.setQueryData<MessagesData>(key, {
    pages: [{ items: [message(1)], hasMore: false }],
    pageParams: [undefined],
  });
  jest.mocked(fetchMessagesAfter).mockResolvedValueOnce({ items: [message(2)], hasMore: false });
  state('background');
  await jest.advanceTimersByTimeAsync(29_999);
  expect(connection.disconnect).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(useRealtime.getState().connected).toBe(false);
  state('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(connection.emitWithAck).toHaveBeenCalledWith('thread.join', { threadId: 'thread-1' });
  expect(fetchMessagesAfter).toHaveBeenCalledWith('thread-1', 1);
  expect(queryClient.getQueryData<MessagesData>(key)?.pages[0]?.items.map(({ id }) => id)).toEqual([
    '1',
    '2',
  ]);
});

it('cancels deferred invalidation and typing work when the session stops', async () => {
  const { connection, fire, remove, state } = setup();
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const tokenCleanup = jest.fn();
  jest.spyOn(tokens, 'onAccessChange').mockReturnValueOnce(tokenCleanup);
  startRealtime();
  fire('typing', { threadId: 'thread-1' });
  fire('support.message', {});
  state('background');
  expect(useRealtime.getState().typing).toEqual({ 'thread-1': true });
  stopRealtime();
  const listener = jest.fn();
  const unlisten = useRealtime.subscribe(listener);
  await jest.advanceTimersByTimeAsync(35_000);
  unlisten();
  expect(remove).toHaveBeenCalled();
  expect(tokenCleanup).toHaveBeenCalledTimes(1);
  expect(connection.removeAllListeners).toHaveBeenCalled();
  expect(connection.disconnect).toHaveBeenCalledTimes(1);
  expect(invalidate).not.toHaveBeenCalled();
  expect(listener).not.toHaveBeenCalled();
  expect(useRealtime.getState()).toMatchObject({ connected: false, typing: {}, peerOnline: {} });
});

it('discards a resync response that returns after teardown', async () => {
  const { connection } = setup();
  const key = keys.chat.messages('thread-1');
  queryClient.setQueryData<MessagesData>(key, {
    pages: [{ items: [message(1)], hasMore: false }],
    pageParams: [undefined],
  });
  let respond!: (page: MessagesPage) => void;
  jest.mocked(fetchMessagesAfter).mockReturnValueOnce(
    new Promise((resolve) => {
      respond = resolve;
    })
  );
  joinThread('thread-1');
  connection.connect();
  await jest.advanceTimersByTimeAsync(0);
  stopRealtime();
  queryClient.clear();
  respond({ items: [message(2)], hasMore: false });
  await jest.advanceTimersByTimeAsync(0);
  expect(queryClient.getQueryData(key)).toBeUndefined();
});
