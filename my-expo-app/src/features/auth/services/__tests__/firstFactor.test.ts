import type { MfaChallenge, SessionPayload } from '@/api/types';
import { completeSignIn } from '@/auth/session';
import { finishFirstFactor } from '@/features/auth/services/firstFactor';
import { useAuthFlow } from '@/features/auth/flow';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('@/auth/session', () => ({ completeSignIn: jest.fn() }));

const challenge: MfaChallenge = {
  mfaRequired: true,
  mfaToken: 'x'.repeat(40),
  expiresIn: 600,
  method: 'EMAIL',
  emailHint: 'v••••@g••••.com',
  resendAfter: 30,
};

const session = {
  accessToken: 'access',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshToken: 'refresh',
  user: { id: 'm1' },
} as unknown as SessionPayload;

describe('finishFirstFactor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthFlow.getState().reset();
  });

  it('never stores a 2FA challenge as a session: it goes to the code screen, in memory', async () => {
    await expect(finishFirstFactor(challenge)).resolves.toBe('challenge');
    expect(completeSignIn).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/two-factor');
    expect(useAuthFlow.getState().challenge).toEqual(challenge);
  });

  it('stores a real session', async () => {
    await expect(finishFirstFactor(session)).resolves.toBe('session');
    expect(completeSignIn).toHaveBeenCalledWith(session);
    expect(mockPush).not.toHaveBeenCalled();
    expect(useAuthFlow.getState().challenge).toBeNull();
  });

  it('a reset of the flow drops the challenge', async () => {
    await finishFirstFactor(challenge);
    useAuthFlow.getState().reset();
    expect(useAuthFlow.getState().challenge).toBeNull();
  });
});
