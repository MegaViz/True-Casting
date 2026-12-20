import { profileLinkPath, profileWebUrl } from '@/features/profiles/handleLink';

describe('profile app links', () => {
  test('maps /@handle to the profile screen', () => {
    expect(profileLinkPath('https://truecasting.in/@Vijay')).toBe('/u/vijay');
    expect(profileLinkPath('https://truecasting.in/%40vijay_k/')).toBe('/u/vijay_k');
    expect(profileLinkPath('/@ananya.rao')).toBe('/u/ananya.rao');
  });

  test('leaves other paths alone', () => {
    expect(profileLinkPath('https://truecasting.in/l/festive-shoot')).toBe(
      'https://truecasting.in/l/festive-shoot'
    );
    expect(profileLinkPath('/c/lens_studio')).toBe('/c/lens_studio');
    expect(profileLinkPath('/@a')).toBe('/@a');
  });

  test('builds share URLs', () => {
    expect(profileWebUrl('https://truecasting.in/', 'talent', 'vijay')).toBe(
      'https://truecasting.in/@vijay'
    );
    expect(profileWebUrl('https://truecasting.in', 'company', 'lens')).toBe(
      'https://truecasting.in/c/lens'
    );
  });
});
