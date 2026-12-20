import {
  ageFromDob,
  compactCount,
  formatNumber,
  paiseToInput,
  rupees,
  rupeeRange,
  toPaise,
} from '@/lib/format';

describe('formatters', () => {
  it('uses Indian digit grouping and rupees from paise', () => {
    expect(formatNumber(1234567)).toBe('12,34,567');
    expect(rupees(2_800_000)).toBe('₹28,000');
    expect(rupees(null)).toBe('—');
  });

  it('formats compact amounts and ranges', () => {
    expect(rupeeRange(2_000_000, 3_500_000)).toBe('₹20K–₹35K');
    expect(rupeeRange(15_000_000, null)).toBe('₹1.5L');
    expect(compactCount(128_000)).toBe('128K');
    expect(compactCount(1_200_000)).toBe('1.2M');
  });

  it('parses typed rupees to paise and back', () => {
    expect(toPaise('₹32,000')).toBe(3_200_000);
    expect(toPaise('')).toBeNull();
    expect(paiseToInput(3_200_000)).toBe('32,000');
  });

  it('computes age in IST calendar days', () => {
    const now = new Date('2026-05-14T00:30:00+05:30');
    expect(ageFromDob('1999-05-14', now)).toBe(27);
    expect(ageFromDob('1999-05-15', now)).toBe(26);
  });
});
