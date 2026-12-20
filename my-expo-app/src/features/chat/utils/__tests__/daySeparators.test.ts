import { dayLabel, dayStarts } from '@/features/chat/utils/daySeparators';

const now = new Date('2026-07-04T06:00:00Z');

describe('day separators', () => {
  it('labels days in IST', () => {
    // 19:00 UTC on the 3rd is already the 4th in India.
    expect(dayLabel('2026-07-03T19:00:00Z', now)).toBe('Today');
    expect(dayLabel('2026-07-03T10:00:00Z', now)).toBe('Yesterday');
    expect(dayLabel('2026-06-30T10:00:00Z', now)).toBe('30 Jun 2026');
  });

  it('marks the oldest message of each day in a newest-first list', () => {
    const rows = [
      { key: 'd', createdAt: '2026-07-04T05:00:00Z' },
      { key: 'c', createdAt: '2026-07-03T19:00:00Z' },
      { key: 'b', createdAt: '2026-07-03T10:00:00Z' },
      { key: 'a', createdAt: '2026-07-03T09:00:00Z' },
    ];
    expect([...dayStarts(rows)]).toEqual(['c', 'a']);
    expect([...dayStarts([])]).toEqual([]);
  });
});
