import type { AppConfig, MeResponse, OnboardingStep } from '@/api/types';
import { areaOf, guardRedirect, isBelow } from '@/navigation/guard';

function me(accountType: 'TALENT' | 'COMPANY', step: OnboardingStep, deletion = false): MeResponse {
  return {
    user: { accountType } as MeResponse['user'],
    profile: null,
    onboarding: { step, completedSteps: [], missing: [] },
    featureFlags: {} as MeResponse['featureFlags'],
    deletion: deletion ? { requestedAt: '2026-11-01', scheduledFor: '2026-11-08' } : null,
  };
}

const config = (over: Partial<AppConfig> = {}) =>
  ({ minVersion: { android: null, ios: null }, maintenance: false, ...over }) as AppConfig;

const base = { platform: 'android', appVersion: '1.0.0', config: config() } as const;

describe('route guard: two-factor settings', () => {
  it('lets a seat-locked member open the security screen like the other settings screens', () => {
    const locked = { ...me('COMPANY', 'DONE'), companySeatLocked: true };
    const input = { ...base, area: 'shared', status: 'signedIn', me: locked } as const;
    expect(guardRedirect({ ...input, path: '/settings/security' })).toBeNull();
    expect(guardRedirect({ ...input, path: '/settings/sessions' })).toBeNull();
    expect(guardRedirect({ ...input, path: '/settings' })).toBe('/company-seat-locked');
  });

  it('keeps the two-factor step in the public area', () => {
    expect(areaOf(['(public)', 'two-factor'])).toBe('public');
    expect(areaOf(['(public)', 'email-sign-in'])).toBe('public');
    expect(areaOf(['(public)', 'forgot-password'])).toBe('public');
  });
});

describe('route guard', () => {
  it('maps segments to areas', () => {
    expect(areaOf([])).toBe('public');
    expect(areaOf(['(talent)', 'home'])).toBe('talent');
    expect(areaOf(['company', '(tabs)', 'dashboard'])).toBe('company');
    expect(areaOf(['onboarding', 'company', 'profile'])).toBe('onboarding-company');
    expect(areaOf(['listing', '[id]'])).toBe('talent');
    expect(areaOf(['chat', '[threadId]'])).toBe('shared');
    expect(areaOf(['u', '[handle]'])).toBe('link');
    expect(areaOf(['c', '[handle]'])).toBe('link');
  });

  it('compares versions numerically', () => {
    expect(isBelow('1.0.0', '1.0.1')).toBe(true);
    expect(isBelow('1.10.0', '1.9.9')).toBe(false);
    expect(isBelow('1.0.0', null)).toBe(false);
  });

  it('sends signed-out members to welcome but allows app links', () => {
    expect(
      guardRedirect({ ...base, area: 'talent', path: '/home', status: 'signedOut', me: undefined })
    ).toBe('/welcome');
    expect(
      guardRedirect({ ...base, area: 'link', path: '/l/abc', status: 'signedOut', me: undefined })
    ).toBeNull();
  });

  it('routes talent through onboarding and keeps them out of company screens', () => {
    expect(
      guardRedirect({
        ...base,
        area: 'talent',
        path: '/home',
        status: 'signedIn',
        me: me('TALENT', 'CASTING'),
      })
    ).toBe('/onboarding/talent/casting');
    expect(
      guardRedirect({
        ...base,
        area: 'company',
        path: '/company/dashboard',
        status: 'signedIn',
        me: me('TALENT', 'DONE'),
      })
    ).toBe('/home');
    // KYC is optional: a finished talent may stay on the KYC step.
    expect(
      guardRedirect({
        ...base,
        area: 'onboarding-talent',
        path: '/onboarding/talent/kyc',
        status: 'signedIn',
        me: me('TALENT', 'DONE'),
      })
    ).toBeNull();
  });

  it('routes companies through profile and business proof before the workspace', () => {
    expect(
      guardRedirect({
        ...base,
        area: 'company',
        path: '/company/dashboard',
        status: 'signedIn',
        me: me('COMPANY', 'COMPANY_PROFILE'),
      })
    ).toBe('/onboarding/company/profile');
    expect(
      guardRedirect({
        ...base,
        area: 'company',
        path: '/company/dashboard',
        status: 'signedIn',
        me: me('COMPANY', 'WORK_EMAIL'),
      })
    ).toBe('/onboarding/company/verification');
    expect(
      guardRedirect({
        ...base,
        area: 'company',
        path: '/company/dashboard',
        status: 'signedIn',
        me: me('COMPANY', 'VERIFICATION'),
      })
    ).toBe('/onboarding/company/verification');
    expect(
      guardRedirect({
        ...base,
        area: 'talent',
        path: '/home',
        status: 'signedIn',
        me: me('COMPANY', 'DONE'),
      })
    ).toBe('/company/dashboard');
  });

  it('applies maintenance, forced update and pending deletion', () => {
    expect(
      guardRedirect({
        ...base,
        config: config({ maintenance: true }),
        area: 'talent',
        path: '/home',
        status: 'signedIn',
        me: me('TALENT', 'DONE'),
      })
    ).toBe('/maintenance');
    expect(
      guardRedirect({
        ...base,
        config: config({ minVersion: { android: '2.0.0', ios: null } }),
        area: 'public',
        path: '/welcome',
        status: 'signedOut',
        me: undefined,
      })
    ).toBe('/force-update');
    expect(
      guardRedirect({
        ...base,
        area: 'talent',
        path: '/home',
        status: 'signedIn',
        me: me('TALENT', 'DONE', true),
      })
    ).toBe('/deletion-scheduled');
  });
});
