import type { FlashListProps } from '@shopify/flash-list';
import { render, screen } from '@testing-library/react-native';
import { Fragment } from 'react';
import { View } from 'react-native';

import type { ChatThread } from '@/api/types';
import { House, MessageSquareMore } from '@/components/icons';
import { TabBar } from '@/components/layout/TabBar';
import { ChatList } from '@/features/chat/components/ChatList';

const mockFragment = Fragment;
const mockView = View;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem, ListHeaderComponent }: FlashListProps<ChatThread>) => {
    const List = mockView;
    const Row = mockFragment;
    return (
      <List>
        {ListHeaderComponent as React.ReactNode}
        {(data ?? []).map((item, index) => (
          <Row key={item.id}>{renderItem?.({ item, index, target: 'Cell' })}</Row>
        ))}
      </List>
    );
  },
}));
jest.mock('@/components/layout/CompanyTopBar', () => ({ CompanyTopBar: () => null }));
jest.mock('@/components/common/UnlockChat', () => ({ UnlockSheet: () => null }));
jest.mock('@/api/company', () => ({ useBillingCatalog: () => ({ data: undefined }) }));
jest.mock('@/api/talent', () => ({ useMyApplications: () => ({ items: [] }) }));

const threadFixture: ChatThread = {
  id: 'thread-1',
  listing: { id: 'l1', title: 'Brand Reel', type: 'COLLAB' },
  company: {
    id: 'c1',
    name: 'Acme Studio',
    logoUrl: null,
    verified: true,
    categoryCode: null,
    cityId: null,
  },
  talent: { id: 't1', displayName: 'Ananya', photo: null },
  role: 'TALENT',
  status: 'OPEN',
  canSend: true,
  contactsRevealed: false,
  unlockedAt: '2026-12-07T00:00:00Z',
  lastMessageAt: '2026-12-07T00:00:00Z',
  lastMessagePreview: 'Hello there',
  unread: 3,
};

jest.mock('@/api/chat', () => ({
  useThreads: () => ({
    items: [threadFixture],
    loadMore: jest.fn(),
    isFetchingNextPage: false,
    hasNextPage: false,
    isRefetching: false,
    refetch: jest.fn(),
    isPending: false,
    error: null,
    data: { pages: [{ items: [threadFixture] }] },
  }),
  useChatLeads: () => ({ data: [], refetch: jest.fn() }),
}));

it('caps font scale on fixed-height TabBar label and badge chrome', async () => {
  const props = {
    state: {
      index: 0,
      routes: [
        { key: 'home-1', name: 'home' },
        { key: 'chats-1', name: 'chats' },
      ],
    },
    navigateToTab: jest.fn(),
  } as unknown as Omit<Parameters<typeof TabBar>[0], 'tabs'>;

  await render(
    <TabBar
      {...props}
      tabs={{
        home: { label: 'Home', icon: House },
        chats: { label: 'Chats', icon: MessageSquareMore, badge: 12 },
      }}
    />
  );

  expect(screen.getByText('Home').props.maxFontSizeMultiplier).toBe(1.2);
  expect(screen.getByText('9+').props.maxFontSizeMultiplier).toBe(1.15);
});

it('caps font scale on fixed-size ChatList unread and hero count badges', async () => {
  await render(<ChatList role="TALENT" />);
  expect(screen.getByText('1').props.maxFontSizeMultiplier).toBe(1.15);
  expect(screen.getByText('3').props.maxFontSizeMultiplier).toBe(1.15);
});
