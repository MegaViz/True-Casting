import type { AppConfig, MeResponse, PublicMember } from '@/api/types';

export const member: PublicMember = {
  id: 'member-1',
  username: 'member-one',
  email: null,
  phone: null,
  firstName: 'Test',
  lastName: 'Member',
  name: 'Test Member',
  role: 'member',
  accountType: 'TALENT',
  status: 'ACTIVE',
  statusReason: null,
  onboardingStep: 'DONE',
  locale: 'en',
  isActive: true,
  emailVerified: false,
  phoneVerified: true,
  mfaEnabled: false,
  mfaMethod: null,
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

export const appConfig: AppConfig = {
  minVersion: { android: null, ios: null },
  maintenance: false,
  maintenanceMessage: null,
  featureFlags: {
    phoneLogin: true,
    purchases: false,
    featuredListings: false,
    emailNotifications: true,
    maintenance: false,
  },
  mediaLimits: {
    PROFILE_PHOTO: { mimeTypes: ['image/jpeg'], maxBytes: 100, maxDurationSeconds: null },
  },
  support: { email: 'support@example.test', grievanceOfficer: null },
  links: { website: 'https://example.test' },
};

export const me: MeResponse = {
  user: member,
  profile: { id: 'talent-1', type: 'TALENT', isMinor: false },
  onboarding: { step: 'DONE', completedSteps: ['DONE'], missing: [] },
  featureFlags: appConfig.featureFlags,
  deletion: null,
};

export const session = (n: number) => ({
  accessToken: `access-${n}`,
  tokenType: 'Bearer' as const,
  expiresIn: 900,
  refreshToken: `refresh-${n}`,
  user: member,
});
