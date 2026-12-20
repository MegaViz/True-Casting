import type { FlashListProps } from '@shopify/flash-list';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Fragment, isValidElement as mockIsValidElement } from 'react';
import { View } from 'react-native';

import type { TalentSearchFilters, TalentSearchResult } from '@/api/types';
import TalentSearch from '@/features/company/screens/TalentSearchScreen';

const mockFragment = Fragment;
const mockView = View;
let mockItems: TalentSearchResult[] = [];
const mockUseTalentSearch = jest.fn();

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/layout/CompanyTopBar', () => ({ CompanyTopBar: () => null }));
jest.mock('@/hooks/useDebounced', () => ({ useDebounced: (v: string) => v }));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({
    data,
    renderItem,
    ListEmptyComponent,
    ListHeaderComponent,
    keyExtractor,
  }: FlashListProps<TalentSearchResult>) => {
    const List = mockView;
    const Row = mockFragment;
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
      </List>
    );
  },
}));
jest.mock('@/api/account', () => ({
  ...jest.requireActual('@/api/account'),
  useCatalog: () => ({
    data: {
      categories: [
        { code: 'INFLUENCER', label: 'Influencer', kind: 'TALENT', track: 'CREATOR' },
        { code: 'ACTOR', label: 'Actor', kind: 'TALENT', track: 'CASTING' },
      ],
      languages: [{ code: 'en', label: 'English' }],
      niches: [{ code: 'FASHION', label: 'Fashion' }],
      interests: [],
      sceneComfortOptions: [],
      bodyTypes: [],
      cities: [{ id: 1, label: 'Mumbai' }],
      disclosures: [],
    },
  }),
}));
jest.mock('@/api/company', () => ({
  useShortlists: () => ({ data: { items: [] } }),
  useTalentSearch: (filters: TalentSearchFilters) => {
    mockUseTalentSearch(filters);
    return {
      items: mockItems,
      firstPage: { total: mockItems.length, totalCapped: false },
      isPending: false,
      isRefetching: false,
      error: null,
      data: { pages: [{ items: mockItems }] },
      loadMore: jest.fn(),
      refetch: jest.fn(),
    };
  },
}));

const creatorItem: TalentSearchResult = {
  id: 'talent-1',
  handle: 'ananya',
  displayName: 'Ananya Rao',
  stageName: null,
  gender: 'FEMALE',
  age: 24,
  cityId: 1,
  categoryCodes: ['INFLUENCER'],
  languageCodes: ['en'],
  followersTotal: 15000,
  primaryPlatform: 'INSTAGRAM',
  minRatePaise: 100000,
  dayRatePaise: null,
  kycVerified: true,
  profilePhoto: null,
  lastActiveAt: null,
  engagementRate: 4.5,
  nicheCodes: ['FASHION'],
  reelRatePaise: 250000,
  matchPercent: 92,
  shortlistIds: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockItems = [creatorItem];
});

it('renders talent cards, switches tracks, and navigates to profile on press', async () => {
  await render(<TalentSearch />);
  expect(screen.getByText('Ananya Rao')).toBeVisible();
  expect(mockUseTalentSearch).toHaveBeenLastCalledWith(
    expect.objectContaining({ categories: 'INFLUENCER' })
  );

  await fireEvent.press(screen.getByText('Ananya Rao'));
  expect(router.push).toHaveBeenCalledWith('/company/talent/talent-1');

  await fireEvent.press(screen.getByText('Cast'));
  expect(mockUseTalentSearch).toHaveBeenLastCalledWith(
    expect.objectContaining({ categories: 'ACTOR' })
  );
});

it('opens the filter sheet, applies verified-only filter, and renders empty state', async () => {
  mockItems = [];
  await render(<TalentSearch />);
  expect(screen.getByText('No talent matches')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Filter' }));
  await fireEvent.press(screen.getByText('Yes'));
  await fireEvent.press(screen.getByRole('button', { name: 'Apply filters' }));

  expect(mockUseTalentSearch).toHaveBeenLastCalledWith(
    expect.objectContaining({ kycApproved: 'true' })
  );
});
