import { fireEvent, render, screen } from '@testing-library/react-native';

import { castingRole, listing } from '@/api/__fixtures__/listing';
import type { ListingDetail } from '@/api/types';
import ApplyScreen from '@/features/applications/screens/ApplyScreen';

const mockApply = jest.fn();
let mockListing: ListingDetail;

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ listingId: 'listing-1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@/api/talent', () => ({
  useListingDetail: () => ({ data: mockListing }),
  useTalentMe: () => ({}),
  useApply: () => ({ mutate: mockApply }),
}));
jest.mock('@/components/ui/VideoPlayer', () => ({ VideoPlayer: () => null }));
jest.mock('@/upload/pickers', () => ({ pickVideo: jest.fn() }));
jest.mock('@/upload/useUpload', () => ({ useUpload: () => ({ state: { status: 'idle' } }) }));

beforeEach(() => {
  mockApply.mockClear();
  mockListing = {
    ...listing,
    roles: [castingRole],
    disclosureTexts: { ad: null, scene: null, guardianNotice: null },
    myApplication: [],
  };
});

it('submits the selected role, quote and trimmed pitch with an idempotency key', async () => {
  await render(<ApplyScreen />);
  await fireEvent.changeText(screen.getByLabelText('Pitch'), '  Available for filming  ');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit application' }));
  expect(mockApply).toHaveBeenCalledWith(
    expect.objectContaining({
      listingId: 'listing-1',
      roleId: 'role-1',
      quotePaise: 150000,
      pitch: 'Available for filming',
      idempotencyKey: expect.any(String),
    }),
    expect.any(Object)
  );
});

it('requires the audition when the role calls for one', async () => {
  mockListing.roles = [{ ...castingRole, auditionRequired: true }];
  await render(<ApplyScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Submit application' }));
  expect(screen.getByText('This role needs an audition video.')).toBeVisible();
  expect(mockApply).not.toHaveBeenCalled();
});
