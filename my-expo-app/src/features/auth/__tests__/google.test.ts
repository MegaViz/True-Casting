import { freshGoogleToken } from '@/features/auth/google';

it('keeps the in-memory credential for less than four minutes', () => {
  const pending = { token: 'credential', at: 100 };
  expect(freshGoogleToken(pending, 240_099)).toBe('credential');
  expect(freshGoogleToken(pending, 240_100)).toBeNull();
  expect(freshGoogleToken(null, 100)).toBeNull();
});
