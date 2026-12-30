import { resolveIndiaCities } from '@truecasting/shared/india-districts';
import { resolveIndiaLanguages } from '@truecasting/shared/india-languages';
import { isSocialPostUrl } from '@/lib/socialLinks';
import { websiteProblem } from '@/lib/website';

describe('onboarding parity helpers', () => {
  it('orders Hindi, Telugu, and Tamil first and falls back when catalog languages are empty', () => {
    expect(
      resolveIndiaLanguages([])
        .slice(0, 3)
        .map((l) => l.code)
    ).toEqual(['hi', 'te', 'ta']);
    expect(
      resolveIndiaLanguages([
        { code: 'en', label: 'English' },
        { code: 'te', label: 'Telugu' },
        { code: 'hi', label: 'Hindi' },
      ]).map((l) => l.code)
    ).toEqual(['hi', 'te', 'en']);
  });

  it('falls back to all-India cities when catalog cities are empty', () => {
    const cities = resolveIndiaCities([]);
    expect(cities.length).toBeGreaterThan(100);
    expect(cities.some((c) => c.stateCode === '36' && c.label === 'Hyderabad')).toBe(true);
  });

  it('validates social post URLs with exact web/API hosts', () => {
    expect(isSocialPostUrl('https://www.instagram.com/reel/abc')).toBe(true);
    expect(isSocialPostUrl('https://youtu.be/xyz')).toBe(true);
    expect(isSocialPostUrl('https://m.instagram.com/reel/abc')).toBe(false);
    expect(isSocialPostUrl('http://instagram.com/reel/abc')).toBe(false);
  });

  it('returns specific website or handle messages matching web', () => {
    expect(websiteProblem('@a')).toBe(
      'A handle has 2 to 50 letters, numbers, dots or underscores after @.'
    );
    expect(websiteProblem('not a site')).toBe('Enter a website (studio.in) or a handle (@studio).');
    expect(websiteProblem('studio.in')).toBeNull();
    expect(websiteProblem('@studio_1')).toBeNull();
  });
});
