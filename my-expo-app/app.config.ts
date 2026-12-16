import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * One app, three build profiles (docs/plans/PHASE_3_MOBILE.md §17).
 * APP_ENV is set per EAS build profile (eas.json); URLs can be overridden with
 * EXPO_PUBLIC_* variables (for example a LAN IP for the local API). Nothing
 * secret is bundled.
 */
type AppEnv = 'development' | 'preview' | 'production';

const APP_ENV = (process.env.APP_ENV ?? 'development') as AppEnv;

const ENV: Record<
  AppEnv,
  { apiUrl: string; appLinkDomain: string | null; idSuffix: string; name: string }
> = {
  development: {
    apiUrl: 'http://localhost:5003',
    appLinkDomain: null,
    idSuffix: '.dev',
    name: 'True Casting (Dev)',
  },
  preview: {
    apiUrl: 'https://api-staging.truecasting.in',
    appLinkDomain: 'staging.truecasting.in',
    idSuffix: '.staging',
    name: 'True Casting (Staging)',
  },
  production: {
    apiUrl: 'https://api.truecasting.in',
    appLinkDomain: 'truecasting.in',
    idSuffix: '',
    name: 'True Casting',
  },
};

const env = ENV[APP_ENV];
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? env.apiUrl;
// A production binary must never talk cleartext, whatever the override says.
if (APP_ENV === 'production' && !apiUrl.startsWith('https://'))
  throw new Error('Production builds must use an https API URL');
const appLinkDomain = process.env.EXPO_PUBLIC_APP_LINK_DOMAIN ?? env.appLinkDomain;
const bundleId = `in.truecasting.app${env.idSuffix}`;
const googleIosClient = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: env.name,
  slug: 'true-casting',
  scheme: 'truecasting',
  // 1.1.0 understands two-factor challenges: it is the minimum version before `memberMfa` is switched on (D7).
  version: '1.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: false,
    associatedDomains: appLinkDomain ? [`applinks:${appLinkDomain}`] : [],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
        },
      ],
    },
  },
  android: {
    package: bundleId,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    // The encrypted MMKV cache and Keystore key must not travel in cloud or device-to-device backups.
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#FFFFFF',
    },
    blockedPermissions: [
      'android.permission.RECORD_AUDIO_BACKGROUND',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    intentFilters: appLinkDomain
      ? [
          {
            action: 'VIEW',
            autoVerify: true,
            data: [
              { scheme: 'https', host: appLinkDomain, pathPrefix: '/l/' },
              { scheme: 'https', host: appLinkDomain, pathPrefix: '/c/' },
              // Talent profiles: /@handle.
              { scheme: 'https', host: appLinkDomain, pathPrefix: '/@' },
            ],
            category: ['BROWSABLE', 'DEFAULT'],
          },
        ]
      : [],
  },
  web: { favicon: './assets/favicon.png', bundler: 'metro' },
  experiments: { tsconfigPaths: true, typedRoutes: true, reactCompiler: true },
  plugins: [
    'expo-router',
    ['expo-status-bar', { style: 'dark' }],
    ...(googleIosClient
      ? [
          [
            '@react-native-google-signin/google-signin',
            {
              iosUrlScheme: googleIosClient.split('.').reverse().join('.'),
            },
          ] as [string, { iosUrlScheme: string }],
        ]
      : []),
    [
      'expo-font',
      {
        fonts: [
          './node_modules/@expo-google-fonts/bricolage-grotesque/500Medium/BricolageGrotesque_500Medium.ttf',
          './node_modules/@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf',
          './node_modules/@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf',
          './node_modules/@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf',
          './node_modules/@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf',
          './node_modules/@expo-google-fonts/plus-jakarta-sans/400Regular_Italic/PlusJakartaSans_400Regular_Italic.ttf',
          './node_modules/@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf',
          './node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf',
          './node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf',
        ],
      },
    ],
    'expo-localization',
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: true, // R8 code shrinking
          enableShrinkResourcesInReleaseBuilds: true, // needs minify
          enablePngCrunchInReleaseBuilds: true,
          enableBundleCompression: false, // uncompressed Hermes bytecode is memory-mapped: faster start
          buildArchs: ['arm64-v8a', 'armeabi-v7a'], // no x86 in device builds
          useLegacyPackaging: false,
          // extraProguardRules: '-keep class <lib>.** { *; }', // only if R8 breaks a library
        },
      },
    ],
    'expo-secure-store',
    'expo-web-browser',
    ['expo-splash-screen', { image: './assets/splash.png', backgroundColor: '#FBF8F4' }],
    [
      'expo-image-picker',
      {
        photosPermission:
          'True Casting needs your photos to add profile pictures, casting photos and documents.',
        cameraPermission:
          'True Casting needs the camera to take a selfie for ID verification and record auditions.',
        microphonePermission: 'True Casting needs the microphone to record audition videos.',
      },
    ],
    ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
    [
      'expo-notifications',
      {
        icon: './assets/adaptive-icon.png',
        color: '#D7263D',
        enableBackgroundRemoteNotifications: false,
      },
    ],
  ],
  extra: {
    appEnv: APP_ENV,
    apiUrl,
    appLinkDomain,
    iosAppStoreId: process.env.EXPO_PUBLIC_IOS_APP_STORE_ID ?? null,
    pushEnabled: process.env.EXPO_PUBLIC_PUSH_ENABLED === 'true',
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
});
