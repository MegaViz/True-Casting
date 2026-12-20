import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, usePreventRemove } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Button, Text, View } from 'react-native';

import { castingRole, listing } from '@/api/__fixtures__/listing';
import { ListingEditor } from '@/features/company/components/listing-editor/ListingEditor';

const mockPatch = jest.fn();
const mockRoles = jest.fn();
const mockSubmit = jest.fn();
const mockButton = Button;
const mockText = Text;
const mockView = View;

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: jest.fn() },
  usePreventRemove: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@/api/account', () => ({
  ...jest.requireActual('@/api/account'),
  useCatalog: () => ({}),
  useMe: () => ({}),
  useAppConfig: () => ({}),
}));
jest.mock('@/api/company', () => ({
  useOwnListing: () => ({}),
  usePatchListing: () => ({ mutateAsync: mockPatch }),
  usePutRoles: () => ({ mutateAsync: mockRoles }),
  useListingAction: () => ({ mutate: mockSubmit }),
  useBillingCatalog: () => ({}),
  useListingPreview: () => ({ data: { problems: {} } }),
}));
jest.mock('@/auth/session', () => ({ useSession: () => 'signedIn' }));
jest.mock('@/components/common/ListingBody', () => ({ ListingBody: () => null }));
jest.mock('@/features/company/components/RoleSheet', () => ({ RoleSheet: () => null }));
jest.mock('@/components/layout/OnboardingLayout', () => ({
  OnboardingLayout: ({
    children,
    title,
    ctaLabel,
    onContinue,
    onBack,
  }: {
    children: ReactNode;
    title: string;
    ctaLabel: string;
    onContinue: () => void;
    onBack?: () => void;
  }) => {
    const Layout = mockView;
    const Heading = mockText;
    const Action = mockButton;
    return (
      <Layout>
        <Heading>{title}</Heading>
        {children}
        <Action title={ctaLabel} onPress={onContinue} />
        {onBack ? <Action title="Back" onPress={onBack} /> : null}
      </Layout>
    );
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockPatch.mockResolvedValue(listing);
  mockRoles.mockResolvedValue(listing);
});

afterEach(() => jest.restoreAllMocks());

it('validates, saves each casting step with its version and preserves existing role IDs', async () => {
  await render(<ListingEditor listing={listing} />);
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Few');
  await fireEvent.press(screen.getByRole('button', { name: 'Save and continue' }));
  expect(screen.getByText('Enter a listing title of at least 5 characters.')).toBeVisible();
  expect(mockPatch).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Title'), 'A corrected title');
  await fireEvent.press(screen.getByRole('button', { name: 'Save and continue' }));
  expect(mockPatch).toHaveBeenCalledWith(
    expect.objectContaining({ version: 1, title: 'A corrected title' })
  );
  expect(screen.getByText('Lead performer')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Save and continue' }));
  expect(mockRoles).toHaveBeenCalledWith({ version: 1, roles: [castingRole] });
  expect(screen.getByText('Budget and publish')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Save and continue' }));
  expect(screen.getByText('Preview')).toBeVisible();
  mockSubmit.mockImplementationOnce((_, options: { onSuccess: () => void }) => options.onSuccess());
  await fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  expect(router.replace).toHaveBeenCalledWith('/company/listing/listing-1/submitted');
});

it('keeps a dirty step on cancel and repeats the original navigation on discard', async () => {
  await render(<ListingEditor listing={listing} />);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const repeat = jest.fn();
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Unsaved change');
  expect(usePreventRemove).toHaveBeenLastCalledWith(true, expect.any(Function));
  const callback = jest.mocked(usePreventRemove).mock.lastCall?.[1];
  const event = { repeat, data: { action: { type: 'GO_BACK' } } };
  await act(() => callback?.(event));
  expect(alert).toHaveBeenCalledWith(
    'Discard unsaved changes?',
    expect.any(String),
    expect.any(Array),
    expect.any(Object)
  );
  await act(() => alert.mock.lastCall?.[2]?.[0]?.onPress?.());
  expect(screen.getByDisplayValue('Unsaved change')).toBeVisible();
  expect(repeat).not.toHaveBeenCalled();
  await act(() => callback?.(event));
  await act(() => alert.mock.lastCall?.[2]?.[1]?.onPress?.());
  await waitFor(() => expect(repeat).toHaveBeenCalledTimes(1));
  expect(screen.getByDisplayValue(listing.title)).toBeVisible();
});
