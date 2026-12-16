import { appStoreUrl } from '@/lib/storeLinks';

it.each(['in.truecasting.app', 'in.truecasting.app.staging', 'in.truecasting.app.dev'])(
  'uses the running Android application ID %s',
  (id) => expect(appStoreUrl('android', id, null)).toBe(`market://details?id=${id}`)
);

it('uses a configured numeric App Store ID on iOS', () => {
  expect(appStoreUrl('ios', null, '123456')).toBe('itms-apps://apps.apple.com/app/id123456');
});

it.each(['ios', 'android', 'web'])(
  'uses the download page when no %s store is configured',
  (os) => {
    expect(appStoreUrl(os, null, null)).toBeNull();
  }
);

it('rejects a non-numeric App Store ID', () => {
  expect(appStoreUrl('ios', null, 'true-casting')).toBeNull();
});
