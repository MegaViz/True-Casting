import { appConfig, me, session } from '@/api/__fixtures__/mobileContracts';
import {
  appConfigSchema,
  meSchema,
  parseContract,
  sessionSchema,
  signInSchema,
} from '@/api/schemas';

it('accepts the session, me and app-config responses', () => {
  expect(parseContract(sessionSchema, session(1))).toEqual(session(1));
  expect(parseContract(meSchema, me)).toEqual(me);
  expect(parseContract(appConfigSchema, appConfig)).toEqual(appConfig);
});

it('preserves additive fields at the top level and inside nested objects', () => {
  const extended = {
    ...appConfig,
    revision: 12,
    links: { ...appConfig.links, appStoreId: '123' },
    mediaLimits: { ...appConfig.mediaLimits, FUTURE_KIND: { modes: ['new'] } },
  };
  expect(parseContract(appConfigSchema, extended)).toEqual(extended);
  expect(parseContract(meSchema, { ...me, user: { ...me.user, newFlag: true } }).user.newFlag).toBe(
    true
  );
});

it('returns a contract mismatch without disclosing payload contents when required fields are missing', () => {
  for (const parse of [
    () => parseContract(sessionSchema, { ...session(1), accessToken: undefined }),
    () => parseContract(meSchema, { ...me, onboarding: undefined }),
    () => parseContract(appConfigSchema, { ...appConfig, minVersion: { ios: null } }),
  ]) {
    expect(parse).toThrow(
      expect.objectContaining({ code: 'CONTRACT_MISMATCH', details: undefined })
    );
  }
});

it('validates MFA before it reaches session handling', () => {
  const challenge = { mfaRequired: true, mfaToken: 'opaque', expiresIn: 60, method: 'TOTP' };
  expect(parseContract(signInSchema, challenge)).toEqual(challenge);
  expect(() => parseContract(signInSchema, { ...session(1), mfaRequired: true })).toThrow();
});
