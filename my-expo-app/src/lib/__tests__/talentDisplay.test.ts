import { daysSince, followerRange, responseLabel, socialProfileUrl } from '@/lib/talentDisplay';

describe('talent display helpers', () => {
  it('builds a profile link from a handle', () => {
    expect(socialProfileUrl('INSTAGRAM', '@sana', null)).toBe('https://www.instagram.com/sana');
    expect(socialProfileUrl('YOUTUBE', 'sana', null)).toBe('https://www.youtube.com/@sana');
  });
  it('buckets reply times', () => {
    expect(responseLabel(null)).toBeNull();
    expect(responseLabel(150)).toBe('< 3h');
    expect(responseLabel(2000)).toBe('2 days');
  });
  it('counts days since a change', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(daysSince('2026-11-23T10:00:00Z', now)).toBe(6);
    expect(daysSince(null, now)).toBeNull();
  });
  it('formats follower ranges', () => {
    expect(followerRange(50_000, 250_000)).toBe('50K–250K');
    expect(followerRange(null, null)).toBeNull();
  });
});
