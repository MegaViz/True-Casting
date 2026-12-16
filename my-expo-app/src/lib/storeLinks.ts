export function appStoreUrl(
  platform: string,
  applicationId: string | null,
  iosAppStoreId: string | null
): string | null {
  if (platform === 'android' && applicationId) {
    return `market://details?id=${encodeURIComponent(applicationId)}`;
  }
  if (platform === 'ios' && iosAppStoreId && /^[1-9]\d*$/.test(iosAppStoreId)) {
    return `itms-apps://apps.apple.com/app/id${iosAppStoreId}`;
  }
  return null;
}
