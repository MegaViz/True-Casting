import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { MyInvitation } from '@/features/applications/services/invitations';
import { Invitations } from '@/features/applications/components/Invitations';

const mockMutate = jest.fn();

const invite: MyInvitation = {
  id: 'inv-1',
  status: 'PENDING',
  message: 'Please join our campaign',
  expiresAt: '2099-01-01T00:00:00Z',
  threadId: null,
  listing: {
    id: 'listing-1',
    title: 'Summer Film',
    company: {
      id: 'company-1',
      name: 'Studio North',
      verified: true,
      categoryCode: 'PRODUCTION',
      cityId: 1,
      logoUrl: null,
    },
  },
};

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/applications/services/invitations', () => ({
  useMyInvitations: () => ({
    items: [invite],
    data: { items: [invite] },
    dataUpdatedAt: Date.parse('2026-12-02T00:00:00Z'),
    isPending: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
  }),
  useInvitationAction: () => ({
    mutate: mockMutate,
    isPending: false,
  }),
}));

describe('Invitations', () => {
  beforeEach(() => {
    mockMutate.mockReset();
  });

  it('requires Alert confirmation before declining an invitation (B_057)', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    await render(<Invitations />);

    await fireEvent.press(screen.getByText('Decline'));
    expect(mockMutate).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledTimes(1);

    const buttons = alertSpy.mock.calls[0]?.[2];
    const cancel = buttons?.find((b) => b.style === 'cancel');
    const confirm = buttons?.find((b) => b.style === 'destructive');
    cancel?.onPress?.();
    expect(mockMutate).not.toHaveBeenCalled();

    confirm?.onPress?.();
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate).toHaveBeenCalledWith('decline', expect.any(Object));
    alertSpy.mockRestore();
  });
});
