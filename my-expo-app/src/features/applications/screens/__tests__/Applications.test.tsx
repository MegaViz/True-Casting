import type { FlashListProps } from '@shopify/flash-list';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Fragment, isValidElement as mockIsValidElement } from 'react';
import { Button, View } from 'react-native';

import type { MyApplication } from '@/api/types';
import Applications from '@/features/applications/screens/ApplicationsScreen';

const mockButton = Button;
const mockFragment = Fragment;
const mockView = View;
const mockLoadMore = jest.fn();
let mockItems: MyApplication[] = [];

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@/features/applications/components/Invitations', () => ({ Invitations: () => null }));
jest.mock('@/api/talent', () => ({
  useMyApplications: () => ({ items: mockItems, loadMore: mockLoadMore }),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({
    data,
    renderItem,
    ListEmptyComponent,
    ListHeaderComponent,
    onEndReached,
    keyExtractor,
  }: FlashListProps<MyApplication>) => {
    const List = mockView;
    const Row = mockFragment;
    const ScrollToEnd = mockButton;
    return (
      <List>
        {mockIsValidElement(ListHeaderComponent) ? ListHeaderComponent : null}
        {data?.length
          ? data.map((item, index) => (
              <Row key={keyExtractor?.(item, index)}>
                {renderItem?.({ item, index, target: 'Cell' })}
              </Row>
            ))
          : mockIsValidElement(ListEmptyComponent)
            ? ListEmptyComponent
            : null}
        <ScrollToEnd title="Scroll to end" onPress={onEndReached ?? undefined} />
      </List>
    );
  },
}));

const item: MyApplication = {
  id: 'application-1',
  listingId: 'listing-1',
  roleId: null,
  status: 'APPLIED',
  quotePaise: null,
  agreedPaise: null,
  pitch: null,
  currency: 'INR',
  shortlistedAt: null,
  selectedAt: null,
  declinedAt: null,
  withdrawnAt: null,
  completedAt: null,
  createdAt: '2026-12-07T00:00:00Z',
  updatedAt: '2026-12-07T00:00:00Z',
  negotiation: null,
  auditionStatus: null,
  listing: { title: 'Casting lead', companyName: 'Test Company', type: 'CASTING', status: 'LIVE' },
};

it('virtualizes active and history rows and requests the next page when reaching the end', async () => {
  mockItems = [item];
  const tree = await render(<Applications />);
  expect(screen.getByText('Casting lead')).toBeVisible();
  expect(screen.getByText('Active')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Scroll to end' }));
  expect(mockLoadMore).toHaveBeenCalledTimes(1);
  mockItems = [
    item,
    {
      ...item,
      id: 'application-2',
      status: 'DECLINED',
      listing: { ...item.listing, title: 'Previous opportunity' },
    },
  ];
  await tree.rerender(<Applications />);
  expect(screen.getByText('History')).toBeVisible();
  expect(screen.getByText('Previous opportunity')).toBeVisible();
});

it('shows the empty state before an application exists', async () => {
  mockItems = [];
  await render(<Applications />);
  expect(screen.getByText('No applications yet')).toBeVisible();
});
