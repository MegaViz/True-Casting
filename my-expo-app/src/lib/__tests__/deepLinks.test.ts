import { routeForDeepLink, slugFromAppLink } from '@/lib/deepLinks';

const APP = '11111111-1111-4111-8111-111111111111';
const LISTING = '22222222-2222-4222-8222-222222222222';
const THREAD = '33333333-3333-4333-8333-333333333333';

describe('deep links', () => {
  it('routes API links by role', () => {
    expect(routeForDeepLink(`truecasting://applications/${APP}`, 'TALENT')).toBe(
      `/application/${APP}`
    );
    expect(routeForDeepLink(`truecasting://applications/${APP}`, 'COMPANY')).toBe(
      `/company/application/${APP}`
    );
    expect(routeForDeepLink(`truecasting://listings/${LISTING}`, 'TALENT')).toBe(
      `/listing/${LISTING}`
    );
    expect(routeForDeepLink(`truecasting://chat/${THREAD}`, 'COMPANY')).toBe(`/chat/${THREAD}`);
    expect(routeForDeepLink('truecasting://credits', 'COMPANY')).toBe('/company/wallet');
    expect(routeForDeepLink('truecasting://company/verification', 'COMPANY')).toBe(
      '/onboarding/company/verification'
    );
    expect(routeForDeepLink(null, 'TALENT')).toBe('/notifications');
    expect(routeForDeepLink('https://evil.example', 'TALENT')).toBe('/notifications');
  });

  it('falls back to the list routes for malformed ids', () => {
    expect(routeForDeepLink('truecasting://chat/../../x', 'TALENT')).toBe('/chats');
    expect(routeForDeepLink('truecasting://chat/abc?x=1', 'COMPANY')).toBe('/company/chats');
    expect(routeForDeepLink('truecasting://applications/..', 'TALENT')).toBe('/applications');
    expect(routeForDeepLink('truecasting://listings/%2e%2e', 'COMPANY')).toBe('/company/listings');
    expect(routeForDeepLink('truecasting://listings/not-a-uuid', 'TALENT')).toBe('/home');
  });

  it('reads the slug only from the configured domain', () => {
    expect(slugFromAppLink('https://truecasting.in/l/festive-glow-ab12', 'truecasting.in')).toBe(
      'festive-glow-ab12'
    );
    expect(slugFromAppLink('https://other.in/l/x', 'truecasting.in')).toBeNull();
  });
});
