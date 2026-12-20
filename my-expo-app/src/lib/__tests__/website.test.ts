import { normalizeWebsite, validWebsite } from '@/lib/website';

it('preserves a social handle and normalizes a bare domain', () => {
  expect(normalizeWebsite(' @studio.one ')).toBe('@studio.one');
  expect(normalizeWebsite('studio.in')).toBe('https://studio.in');
  for (const value of ['', '@film_1', 'studio.in', 'https://studio.in/about']) {
    expect(validWebsite(value)).toBe(true);
  }
  for (const value of ['@a', '@studio one', '@studio/x']) {
    expect(validWebsite(value)).toBe(false);
  }
});
