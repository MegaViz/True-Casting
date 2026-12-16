import { member, session } from '@/api/__fixtures__/mobileContracts';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import { bootstrapSession, onSignOut, signOut, useSession } from '@/auth/session';
import { tokens } from '@/auth/tokens';
import { prefs } from '@/lib/storage';

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

const fetchMock = jest.fn();

beforeEach(async () => {
  await tokens.clear();
  prefs.remove('session.user');
  queryClient.clear();
  useSession.setState({ status: 'loading', user: null, endedMessage: null, offline: false });
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

afterEach(async () => {
  await signOut();
});

it('starts signed out without making a request when no refresh token is present', async () => {
  await bootstrapSession();
  expect(useSession.getState().status).toBe('signedOut');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('opens from cache immediately and applies the refreshed member in the background', async () => {
  await tokens.setRefresh('refresh-0');
  prefs.setJson('session.user', member);
  let respond!: (response: Response) => void;
  const refreshed = { ...member, name: 'Updated Member' };
  fetchMock.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      respond = resolve;
    })
  );
  const updated = new Promise<void>((resolve) => {
    const stop = useSession.subscribe(({ user }) => {
      if (user?.name === refreshed.name) {
        stop();
        resolve();
      }
    });
  });
  await bootstrapSession();
  expect(useSession.getState()).toMatchObject({ status: 'signedIn', user: member, offline: false });
  respond(reply(200, { success: true, data: { ...session(1), user: refreshed } }));
  await updated;
  expect(await tokens.getRefresh()).toBe('refresh-1');
});

it('keeps the cached member available during an offline refresh', async () => {
  await tokens.setRefresh('refresh-0');
  prefs.setJson('session.user', member);
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  const offline = new Promise<void>((resolve) => {
    const stop = useSession.subscribe((state) => {
      if (state.offline) {
        stop();
        resolve();
      }
    });
  });
  await bootstrapSession();
  await offline;
  expect(useSession.getState()).toMatchObject({ status: 'signedIn', user: member, offline: true });
});

it('clears a cached session after the API rejects its refresh token', async () => {
  await tokens.setRefresh('refresh-0');
  prefs.setJson('session.user', member);
  fetchMock.mockResolvedValueOnce(
    reply(401, { success: false, error: { code: 'REFRESH_REUSED' } })
  );
  const signedOut = new Promise<void>((resolve) => {
    const stop = useSession.subscribe((state) => {
      if (state.status === 'signedOut') {
        stop();
        resolve();
      }
    });
  });
  await bootstrapSession();
  await signedOut;
  expect(useSession.getState()).toMatchObject({ user: null, offline: false });
  expect(await tokens.getRefresh()).toBeNull();
  expect(prefs.getJson('session.user')).toBeNull();
});

it('wipes member state and runs teardown even if remote sign-out fails', async () => {
  await tokens.setRefresh('refresh-0');
  tokens.setAccess('access-0', 900);
  prefs.setJson('session.user', member);
  queryClient.setQueryData(keys.me, member);
  const handler = jest.fn();
  const stop = onSignOut(handler);
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  await signOut();
  stop();
  expect(handler).toHaveBeenCalledTimes(1);
  expect(await tokens.getRefresh()).toBeNull();
  expect(tokens.getAccess()).toBeNull();
  expect(queryClient.getQueryData(keys.me)).toBeUndefined();
  expect(prefs.getJson('session.user')).toBeNull();
});
