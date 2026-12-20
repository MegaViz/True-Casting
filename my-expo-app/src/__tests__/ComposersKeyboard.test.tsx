import type { FlashListProps } from '@shopify/flash-list';
import { render, screen } from '@testing-library/react-native';
import { Fragment } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import type { SupportThread } from '@/api/support';
import type { ChatThread } from '@/api/types';
import ChatScreen from '@/features/chat/screens/ChatThreadScreen';
import SupportThreadScreen from '@/features/support/screens/SupportThreadScreen';

const mockFragment = Fragment;
const mockView = View;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ threadId: 'thread-1', id: 'support-1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem }: FlashListProps<unknown>) => {
    const List = mockView;
    const Row = mockFragment;
    return (
      <List>
        {(data ?? []).map((item, index) => (
          <Row key={index}>{renderItem?.({ item, index, target: 'Cell' })}</Row>
        ))}
      </List>
    );
  },
}));
jest.mock('@/auth/session', () => ({
  useSession: (selector: (s: { user: { id: string } }) => unknown) =>
    selector({ user: { id: 'member-1' } }),
}));
jest.mock('@/api/account', () => ({
  useBlockMember: () => ({ mutate: jest.fn(), isPending: false }),
  useCreateReport: () => ({ mutate: jest.fn(), isPending: false }),
}));
jest.mock('@/realtime/socket', () => ({
  joinThread: jest.fn(),
  leaveThread: jest.fn(),
  useRealtime: (
    selector: (s: {
      typing: Record<string, boolean>;
      peerOnline: Record<string, boolean>;
    }) => unknown
  ) => selector({ typing: {}, peerOnline: {} }),
}));
jest.mock('@/features/chat/hooks/useDecrypted', () => ({
  useDecrypted: () => new Map<string, string>(),
}));
jest.mock('@/features/chat/hooks/useChatThread', () => ({
  useChatThread: () => ({
    draft: '',
    rows: [],
    send: jest.fn(),
    onType: jest.fn(),
    retry: jest.fn(),
  }),
}));

const chatThread: ChatThread = {
  id: 'thread-1',
  listing: { id: 'listing-1', title: 'Casting Call', type: 'CASTING' },
  company: {
    id: 'comp-1',
    name: 'Studio',
    logoUrl: null,
    verified: true,
    categoryCode: null,
    cityId: null,
  },
  talent: { id: 'tal-1', displayName: 'Talent', photo: null },
  role: 'TALENT',
  status: 'OPEN',
  canSend: true,
  contactsRevealed: false,
  unlockedAt: '2026-12-07T00:00:00Z',
  lastMessageAt: '2026-12-07T00:00:00Z',
  lastMessagePreview: 'Hi',
  unread: 0,
  encryption: 'NONE',
};

const supportThread: SupportThread = {
  id: 'support-1',
  category: 'TECHNICAL',
  subject: 'Help',
  status: 'OPEN',
  unread: 0,
  lastMessageAt: '2026-12-07T00:00:00Z',
  resolvedAt: null,
  createdAt: '2026-12-07T00:00:00Z',
};

jest.mock('@/api/chat', () => ({
  ...jest.requireActual('@/api/chat'),
  flattenMessages: () => [],
  upsertMessage: jest.fn(),
  useAgreedTerms: () => ({ data: undefined }),
  useConfirmTerms: () => ({ mutate: jest.fn(), isPending: false }),
  useMarkRead: () => ({ mutate: jest.fn() }),
  useMessages: () => ({ data: undefined, isPending: false, hasNextPage: false }),
  useProposeTerms: () => ({ mutate: jest.fn(), isPending: false }),
  useSharePostLink: () => ({ mutate: jest.fn(), isPending: false }),
  useThread: () => ({ data: chatThread, isPending: false, error: null, refetch: jest.fn() }),
}));

jest.mock('@/api/support', () => ({
  SUPPORT_STATUS_LABEL: {
    OPEN: 'Waiting for our team',
    WAITING_USER: 'Replied',
    RESOLVED: 'Resolved',
  },
  useSupportThread: () => ({
    data: supportThread,
    isPending: false,
    error: null,
    refetch: jest.fn(),
  }),
  useSupportMessages: () => ({
    messages: [],
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
  }),
  useSendSupportMessage: () => ({ mutateAsync: jest.fn() }),
  useMarkSupportRead: () => ({ mutate: jest.fn() }),
}));

describe('composer KeyboardAvoidingView behavior', () => {
  const originalOs = Platform.OS;
  const captured: { behavior?: string; keyboardVerticalOffset?: number }[] = [];
  const origRender = KeyboardAvoidingView.prototype.render;
  let renderSpy: jest.SpyInstance;

  beforeEach(() => {
    captured.length = 0;
    renderSpy = jest.spyOn(KeyboardAvoidingView.prototype, 'render').mockImplementation(function (
      this: KeyboardAvoidingView
    ) {
      captured.push({
        behavior: this.props.behavior,
        keyboardVerticalOffset: this.props.keyboardVerticalOffset,
      });
      return origRender.call(this);
    });
  });

  afterEach(() => {
    renderSpy.mockRestore();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOs });
  });

  it('uses height behavior with zero vertical offset on Android chat and support screens', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    await render(<ChatScreen />);
    expect(captured.at(-1)).toEqual({ behavior: 'height', keyboardVerticalOffset: 0 });
    expect(screen.getByTestId('chat-composer')).toBeTruthy();

    captured.length = 0;
    await render(<SupportThreadScreen />);
    expect(captured.at(-1)).toEqual({ behavior: 'height', keyboardVerticalOffset: undefined });
    expect(screen.getByTestId('support-composer')).toBeTruthy();
  });

  it('keeps padding behavior on iOS chat and support screens', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    await render(<ChatScreen />);
    expect(captured.at(-1)).toEqual({ behavior: 'padding', keyboardVerticalOffset: 84 });

    captured.length = 0;
    await render(<SupportThreadScreen />);
    expect(captured.at(-1)).toEqual({ behavior: 'padding', keyboardVerticalOffset: undefined });
  });
});
