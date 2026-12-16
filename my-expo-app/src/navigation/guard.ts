/**
 * Route guard: decides where a member belongs from the session, `/me`
 * (account type, onboarding step, deletion) and app config. Pure so it can be
 * unit tested; the root layout applies the result with router.replace.
 */
import type { Href } from 'expo-router';
import type { AppConfig, MeResponse, OnboardingStep } from '@/api/types';

export type Area =
  | 'public'
  | 'system'
  | 'onboarding-talent'
  | 'onboarding-company'
  | 'talent'
  | 'company'
  | 'shared'
  | 'link';

const TALENT_STEP_ROUTE: Partial<Record<OnboardingStep, Href>> = {
  BASIC_DETAILS: '/onboarding/talent/basic',
  CATEGORIES: '/onboarding/talent/roles',
  INTERESTS: '/onboarding/talent/open-to',
  CREATOR: '/onboarding/talent/creator',
  CASTING: '/onboarding/talent/casting',
  RATES: '/onboarding/talent/rates',
  KYC: '/onboarding/talent/kyc',
};

const COMPANY_STEP_ROUTE: Partial<Record<OnboardingStep, Href>> = {
  COMPANY_PROFILE: '/onboarding/company/profile',
  WORK_EMAIL: '/onboarding/company/verification',
  VERIFICATION: '/onboarding/company/verification',
};

export const TALENT_HOME = '/home';
export const COMPANY_HOME = '/company/dashboard';

/** Which area a route (expo-router segments) belongs to. */
export function areaOf(segments: string[]): Area {
  const [first, second] = segments;
  if (!first) return 'public';
  if (first === '(public)') return 'public';
  if (first === '(system)') return 'system';
  if (first === 'l' || first === 'u' || first === 'c') return 'link';
  if (first === 'onboarding')
    return second === 'company' ? 'onboarding-company' : 'onboarding-talent';
  if (first === '(talent)' || first === 'listing' || first === 'apply' || first === 'application')
    return 'talent';
  if (first === 'company') return 'company';
  return 'shared';
}

/** Semantic version compare: is `current` below `minimum`? */
export function isBelow(current: string, minimum: string | null | undefined): boolean {
  if (!minimum) return false;
  const a = current.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const b = minimum.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

export interface GuardInput {
  area: Area;
  path: string;
  status: 'loading' | 'signedOut' | 'signedIn';
  me: MeResponse | undefined;
  config: AppConfig | undefined;
  platform: 'ios' | 'android' | string;
  appVersion: string;
}

/** Returns the route to replace with, or null to stay. */
export function guardRedirect(input: GuardInput): Href | null {
  const { area, path, status, me, config } = input;

  if (config) {
    const min = input.platform === 'ios' ? config.minVersion.ios : config.minVersion.android;
    if (isBelow(input.appVersion, min)) return path === '/force-update' ? null : '/force-update';
    if (config.maintenance) return path === '/maintenance' ? null : '/maintenance';
  }
  if (status === 'signedIn' && me?.companySeatLocked && !me.deletion) {
    return path === '/company-seat-locked' ||
      path === '/notifications' ||
      path.startsWith('/support') ||
      path === '/settings/sessions' ||
      path === '/settings/security'
      ? null
      : '/company-seat-locked';
  }
  if (area === 'system') {
    // Leave the system screen once the condition is gone.
    if (path === '/deletion-scheduled' && me?.deletion) return null;
    if (status === 'signedOut') return '/welcome';
    if (status === 'signedIn' && me) return homeFor(me);
    return null;
  }
  if (status === 'loading') return null;

  if (status === 'signedOut') {
    if (area === 'public' || area === 'link') return path === '/' ? '/welcome' : null;
    return '/welcome';
  }

  if (!me) return null;
  if (me.deletion) return '/deletion-scheduled';

  const type = me.user.accountType;
  const step = me.onboarding.step;

  if (type === 'TALENT') {
    if (step !== 'DONE') {
      if (area === 'onboarding-talent') return null;
      return TALENT_STEP_ROUTE[step] ?? TALENT_STEP_ROUTE.BASIC_DETAILS ?? null;
    }
    if (area === 'public' || area === 'company' || area === 'onboarding-company')
      return TALENT_HOME;
    return null;
  }

  if (type === 'COMPANY') {
    if (
      me.companyRole === 'MEMBER' &&
      (path === '/company/wallet' || area === 'onboarding-company')
    )
      return COMPANY_HOME;
    // Business proof is required: the workspace opens once it is submitted.
    if (step !== 'DONE') {
      if (area === 'onboarding-company') return null;
      return COMPANY_STEP_ROUTE[step] ?? COMPANY_STEP_ROUTE.COMPANY_PROFILE ?? null;
    }
    if (area === 'public' || area === 'talent' || area === 'onboarding-talent') return COMPANY_HOME;
    return null;
  }

  // Staff accounts use the admin web panel only.
  return path === '/unsupported' ? null : '/unsupported';
}

export function homeFor(me: MeResponse): Href {
  return me.user.accountType === 'COMPANY' ? COMPANY_HOME : TALENT_HOME;
}

export { TALENT_STEP_ROUTE, COMPANY_STEP_ROUTE };
