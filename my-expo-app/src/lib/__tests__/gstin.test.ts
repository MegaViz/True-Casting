import { gstinProblem, normalizeGstin } from '@/lib/gstin';

describe('gstin', () => {
  it('normalizes spaces, hyphens and case', () => {
    expect(normalizeGstin('27aapfu-0939f 1zv')).toBe('27AAPFU0939F1ZV');
  });

  it('accepts a valid GSTIN and names each problem', () => {
    expect(gstinProblem('27AAPFU0939F1ZV')).toBeNull();
    expect(gstinProblem('27AAPFU0939F1Z')).toMatch(/15 characters/);
    expect(gstinProblem('27AAPFU0939F1XV')).toMatch(/look like/);
    expect(gstinProblem('99AAPFU0939F1ZV')).toMatch(/state code/);
    expect(gstinProblem('27AAPFU0939F1ZA')).toMatch(/does not match/);
  });
});
