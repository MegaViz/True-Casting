/** Query keys per domain. The first segment decides cache persistence (queryClient.ts). */
export const keys = {
  me: ['me'] as const,
  sessions: ['me', 'sessions'] as const,
  security: ['me', 'security'] as const,
  notificationPreferences: ['me', 'notification-preferences'] as const,
  blocks: ['me', 'blocks'] as const,
  appConfig: ['app-config'] as const,
  authConfig: ['auth-config'] as const,
  catalog: (locale: string) => ['catalog', locale] as const,

  talentMe: ['talent-me'] as const,
  rateSuggestions: ['talent-me', 'rate-suggestions'] as const,
  kyc: ['kyc'] as const,

  feed: (type: 'COLLAB' | 'CASTING', filters: object) => ['feed', type, filters] as const,
  banners: (placement: string) => ['banners', placement] as const,

  listings: {
    all: ['listings'] as const,
    detail: (id: string) => ['listings', 'detail', id] as const,
    preview: (id: string) => ['listings', 'preview', id] as const,
    mine: (filters: object) => ['listings', 'mine', filters] as const,
    applicants: (id: string, filters: object) => ['listings', 'applicants', id, filters] as const,
  },

  applications: {
    all: ['applications'] as const,
    mine: (status?: string) => ['applications', 'mine', status ?? 'all'] as const,
    detail: (id: string) => ['applications', 'detail', id] as const,
    timeline: (id: string) => ['applications', 'timeline', id] as const,
  },

  chat: {
    threads: ['chat', 'threads'] as const,
    thread: (id: string) => ['chat', 'thread', id] as const,
    messages: (id: string) => ['chat', 'messages', id] as const,
    terms: (id: string) => ['chat', 'terms', id] as const,
  },

  notifications: {
    all: ['notifications'] as const,
    list: ['notifications', 'list'] as const,
    unread: ['notifications', 'unread'] as const,
  },

  company: ['company-me'] as const,
  companyVerification: ['company-me', 'verification'] as const,

  talent: {
    search: (filters: object) => ['talent', 'search', filters] as const,
    profile: (id: string) => ['talent', 'profile', id] as const,
  },
  shortlists: {
    all: ['shortlists'] as const,
    detail: (id: string) => ['shortlists', id] as const,
  },

  wallet: ['wallet'] as const,
  ledger: ['wallet', 'ledger'] as const,
  orders: ['wallet', 'orders'] as const,
  billingCatalog: ['wallet', 'catalog'] as const,
};
