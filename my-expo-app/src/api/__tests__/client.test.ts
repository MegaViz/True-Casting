import { tokens } from '@/auth/tokens';
import { session } from '@/api/__fixtures__/mobileContracts';
import { api, refreshSession, registerSessionHandlers } from '@/api/client';
import { ApiError } from '@/api/errors';

function json(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response);
}

describe('api client', () => {
  const fetchMock = jest.fn();
  const ended: string[] = [];

  beforeAll(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    registerSessionHandlers({ onSession: () => {}, onSessionEnd: (code) => ended.push(code) });
  });

  beforeEach(async () => {
    fetchMock.mockReset();
    ended.length = 0;
    await tokens.clear();
  });

  it('unwraps the envelope and sends the mobile headers', async () => {
    tokens.setAccess('access-0', 900);
    fetchMock.mockImplementation(() => json(200, { success: true, data: { ok: 1 } }));
    await expect(api.get<{ ok: number }>('/me')).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/api/v1/me');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Client']).toBe('mobile');
    expect(headers.Authorization).toBe('Bearer access-0');
    expect(headers['X-App-Version']).toBe('1.0.0');
  });

  it('maps an error body to ApiError with its code', async () => {
    tokens.setAccess('access-0', 900);
    fetchMock.mockImplementation(() =>
      json(409, {
        success: false,
        error: { code: 'ALREADY_APPLIED', message: 'You have already applied' },
      })
    );
    await expect(api.post('/applications', {})).rejects.toMatchObject({
      code: 'ALREADY_APPLIED',
      status: 409,
    });
  });

  it('runs one refresh for parallel 401s and retries each request', async () => {
    await tokens.setRefresh('refresh-0');
    tokens.setAccess('stale', 900);
    let refreshCalls = 0;
    fetchMock.mockImplementation((url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return json(200, { success: true, data: session(1) });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer access-1'
        ? json(200, { success: true, data: { url } })
        : json(401, { success: false, error: { code: 'AUTH_REQUIRED' } });
    });

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(results).toHaveLength(3);
    expect(refreshCalls).toBe(1);
    expect(await tokens.getRefresh()).toBe('refresh-1');
  });

  it('does not refresh and resend on a wrong second-factor code (T1)', async () => {
    await tokens.setRefresh('refresh-0');
    tokens.setAccess('access-0', 900);
    let refreshCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return json(200, { success: true, data: session(1) });
      }
      return json(401, { success: false, error: { code: 'MFA_CODE_INVALID' } });
    });
    await expect(api.post('/auth/reauth', { code: '000000' })).rejects.toMatchObject({
      code: 'MFA_CODE_INVALID',
    });
    // One submission only: a second one would count as another wrong guess.
    expect(refreshCalls).toBe(0);
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/reauth'))
    ).toHaveLength(1);
  });

  it('ends the session when the refresh token was reused', async () => {
    await tokens.setRefresh('refresh-0');
    fetchMock.mockImplementation(() =>
      json(401, { success: false, error: { code: 'REFRESH_REUSED' } })
    );
    await expect(refreshSession()).resolves.toBeNull();
    expect(ended).toEqual(['REFRESH_REUSED']);
    expect(await tokens.getRefresh()).toBeNull();
  });

  it('rejects an invalid refresh response without installing its tokens', async () => {
    await tokens.setRefresh('refresh-0');
    fetchMock.mockImplementation(() =>
      json(200, { success: true, data: { ...session(1), user: {} } })
    );
    await expect(refreshSession()).rejects.toMatchObject({ code: 'CONTRACT_MISMATCH' });
    expect(tokens.getAccess()).toBeNull();
    expect(await tokens.getRefresh()).toBe('refresh-0');
  });

  it('reports network failures as NETWORK_ERROR', async () => {
    tokens.setAccess('access-0', 900);
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('Network request failed')));
    const error = await api.get('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('NETWORK_ERROR');
  });
});
