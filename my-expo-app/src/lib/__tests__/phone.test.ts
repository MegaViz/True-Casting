import {
  formatNationalPhone,
  sanitizeNationalDigits,
  toE164Phone,
  validatePhone,
} from '@/lib/phone';

describe('phone helpers', () => {
  it('formats Indian numbers in 5+5 groups', () => {
    expect(formatNationalPhone('9876543210', 'IN')).toBe('98765 43210');
  });

  it('rejects Indian numbers starting with 1-5 and accepts 6-9', () => {
    expect(validatePhone('4876543210', 'IN')).toBe(
      'Indian mobile numbers must start with 6, 7, 8, or 9.'
    );
    expect(validatePhone('9876543210', 'IN')).toBeNull();
    expect(toE164Phone('9876543210', 'IN')).toBe('+919876543210');
  });

  it('strips pasted formatting and validates international numbers', () => {
    expect(sanitizeNationalDigits('+91 98765-43210', 'IN').digits).toBe('9876543210');
    expect(validatePhone('2025550173', 'US')).toBeNull();
    expect(toE164Phone('2025550173', 'US')).toBe('+12025550173');
  });
});
