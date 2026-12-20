import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { signOut } from '@/auth/session';
import { SignOutSheet } from '@/components/common/SignOutSheet';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

jest.mock('@/auth/session', () => ({
  signOut: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('SignOutSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the confirmation prompt and cancels without signing out', async () => {
    const onClose = jest.fn();
    await render(<SignOutSheet visible onClose={onClose} />);

    expect(screen.getAllByText('Sign Out').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(
        "Are you sure you want to sign out? You'll need to sign in again to access your account."
      )
    ).toBeTruthy();

    await fireEvent.press(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('signs out and closes when confirmed', async () => {
    const onClose = jest.fn();
    await render(<SignOutSheet visible onClose={onClose} />);

    const signOutButton = screen.getByRole('button', { name: 'Sign Out' });
    await fireEvent.press(signOutButton);

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
