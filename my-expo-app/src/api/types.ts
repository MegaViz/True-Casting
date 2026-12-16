/**
 * Response and request shapes of the True Casting API (`nestjs-backend/`).
 * Shared with the web client (`lib/api/types.ts`); the OpenAPI document only
 * declares request schemas, so responses are written from the service DTO
 * builders. Money is integer paise; timestamps are ISO 8601 strings.
 */
// ─── Shared ──────────────────────────────────────────────────────────────────

export type Locale = 'en' | 'te' | 'hi';
export type StaffRole = 'Admin' | 'Support';
export type MemberRole = StaffRole | 'Manager' | 'member';
export type AccountType = 'TALENT' | 'COMPANY' | 'STAFF';
export type MemberStatus = 'ACTIVE' | 'SUSPENDED' | 'BLOCKED' | 'PENDING_DELETION' | 'DELETED';
export type OnboardingStep =
  | 'ROLE'
  | 'BASIC_DETAILS'
  | 'CATEGORIES'
  | 'INTERESTS'
  | 'CREATOR'
  | 'CASTING'
  | 'RATES'
  | 'KYC'
  | 'COMPANY_PROFILE'
  | 'WORK_EMAIL'
  | 'VERIFICATION'
  | 'DONE';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type SocialPlatform = 'INSTAGRAM' | 'YOUTUBE' | 'FACEBOOK';

/** Keyset page: pass `nextCursor` back as `?cursor=`; `null` on the last page. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Items<T> {
  items: T[];
}

// ─── Auth and account ────────────────────────────────────────────────────────

export interface PublicMember {
  id: string;
  username: string;
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  name: string;
  role: MemberRole;
  accountType: AccountType | null;
  status: MemberStatus;
  statusReason: string | null;
  onboardingStep: OnboardingStep;
  locale: Locale;
  isActive: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  mfaEnabled: boolean;
  mfaMethod?: MfaMethod | null;
  createdAt: string;
  updatedAt: string;
}

export type MfaMethod = 'EMAIL' | 'TOTP';

export interface SessionPayload {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  /** Mobile clients only. */
  refreshToken?: string;
  user: PublicMember;
  isNewMember?: boolean;
  onboardingStep?: OnboardingStep;
  mfaEnrolmentRequired?: boolean;
}

/** A sign-in that needs its second factor. It is never a session: never store it as one. */
export interface MfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  expiresIn: number;
  method: MfaMethod;
  /** Masked address the code was sent to (EMAIL). */
  emailHint?: string;
  resendAfter?: number;
}

/** Phone, Google and password sign-in end in a session or a 2FA challenge. */
export type SignInResult = SessionPayload | MfaChallenge;

export function isMfaChallenge(result: SignInResult): result is MfaChallenge {
  return 'mfaRequired' in result && result.mfaRequired === true;
}

export interface SecurityOverview {
  method: MfaMethod | null;
  emailMasked: string | null;
  recoveryCodesLeft: number;
  allowedMethods: MfaMethod[];
  required: boolean;
  enrolmentRequired: boolean;
  canEnrol: boolean;
  reauthFactors: { primary: 'password' | 'sms' | 'google'; second: MfaMethod | null };
  reauthFresh: boolean;
  lockedUntil: string | null;
  hasPassword: boolean;
}

export interface OtpRequestResult {
  resendAfter: number;
  expiresIn: number;
}

export interface FeatureFlags {
  phoneLogin: boolean;
  purchases: boolean;
  featuredListings: boolean;
  emailNotifications: boolean;
  maintenance: boolean;
  memberMfa?: boolean;
  chatReceipts?: boolean;
  chatPresence?: boolean;
  /** End-to-end encrypted chat (ADR 0008); off by default. */
  e2eeChat?: boolean;
}

export interface OnboardingStatus {
  step: OnboardingStep;
  completedSteps: OnboardingStep[];
  missing: { step: OnboardingStep; fields: string[]; optional?: boolean }[];
}

export interface MeResponse {
  user: PublicMember;
  profile:
    | { type: 'TALENT'; id: string; isMinor: boolean }
    | { type: 'COMPANY'; id: string; verified: boolean }
    | null;
  onboarding: OnboardingStatus;
  featureFlags: FeatureFlags;
  companyRole?: 'OWNER' | 'MEMBER' | null;
  /** Chat read receipts and "online" shared with the other side (off by default for minors). */
  chatActivityVisible?: boolean;
  companySeatLocked?: boolean;
  deletionFactor?: 'PHONE' | 'PASSWORD' | 'REAUTH' | 'GOOGLE';
  deletion: { requestedAt: string; scheduledFor: string } | null;
}

export interface DeviceSession {
  family: string;
  clientKind: 'WEB' | 'MOBILE' | 'ADMIN';
  deviceId: string | null;
  appVersion: string | null;
  userAgent: string | null;
  ip: string | null;
  signedInAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
}

export type NotificationCategory =
  | 'APPLICATION_STATUS'
  | 'MESSAGES'
  | 'MATCHES'
  | 'VERIFICATION'
  | 'BILLING'
  | 'MARKETING'
  | 'ACCOUNT';
export type NotificationChannel = 'PUSH' | 'WHATSAPP' | 'EMAIL';

export interface NotificationPreference {
  channel: NotificationChannel;
  category: NotificationCategory;
  enabled: boolean;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  params: Record<string, string | number | boolean | null>;
  deepLink: string | null;
  read: boolean;
  createdAt: string;
}

// ─── Public / catalog ────────────────────────────────────────────────────────

export interface CatalogOption {
  code: string;
  label: string;
}

export interface Catalog {
  categories: (CatalogOption & {
    kind: 'TALENT' | 'COMPANY';
    track: 'CREATOR' | 'CASTING' | 'BOTH' | null;
  })[];
  interests: CatalogOption[];
  niches: CatalogOption[];
  languages: CatalogOption[];
  cities: { id: number; label: string; state: string; stateCode: string }[];
  sceneComfortOptions: CatalogOption[];
  bodyTypes: CatalogOption[];
  disclosures: { code: string; version: number; text: string }[];
}

export interface MediaLimit {
  mimeTypes: string[];
  maxBytes: number;
  maxDurationSeconds: number | null;
}

export interface AppConfig {
  minVersion: { android: string | null; ios: string | null };
  maintenance: boolean;
  maintenanceMessage: string | null;
  featureFlags: FeatureFlags;
  mediaLimits: Partial<Record<MediaKind, MediaLimit>>;
  support: {
    email: string;
    grievanceOfficer: { name?: string; email: string } | null;
  };
  links: { website: string };
}

export interface PriceWithGst {
  pricePaise: number;
  gstPaise: number;
  totalPaise: number;
}

export interface PricingCatalog {
  currency: 'INR';
  gstRateBps: number;
  purchasesEnabled: boolean;
  creditPacks: ({
    id: string;
    code: string;
    label: string;
    credits: number;
    isPopular?: boolean;
  } & PriceWithGst)[];
  plans: ({
    id: string;
    code: string;
    label: string;
    interval: PlanInterval;
    creditsPerPeriod: number;
    featuredListingsPerPeriod: number;
    perks: Record<string, string | number | boolean> | null;
  } & PriceWithGst)[];
  featuredListing: { perDay: PriceWithGst; maxDays: number };
  promotions?: ({
    code: string;
    kind: 'FEATURED' | 'BOOST';
    label: string;
    days: number;
  } & PriceWithGst)[];
  unlockCost: number;
  outreachCostLow?: number;
  outreachCostHigh?: number;
  outreachFollowerThreshold?: number;
  refundWindowHours: number;
}

export interface PublicListing {
  slug: string;
  type: ListingType;
  title: string;
  description: string;
  categoryCodes: string[];
  languageCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  compensationType: CompensationType | null;
  applyBy: string | null;
  roles: {
    title: string;
    gender: Gender | null;
    ageMin: number | null;
    ageMax: number | null;
  }[];
  company: { handle: string; name: string; verified: boolean; logoUrl: string | null };
  publishedAt: string | null;
}

// ─── Media ───────────────────────────────────────────────────────────────────

export type MediaKind =
  | 'PROFILE_PHOTO'
  | 'CASTING_PHOTO'
  | 'SAMPLE_REEL'
  | 'SHOWREEL'
  | 'AUDITION'
  | 'KYC_DOC'
  | 'SELFIE'
  | 'VERIFICATION_DOC'
  | 'LOGO'
  | 'BANNER'
  | 'LISTING_REF';
export type MediaStatus =
  'PENDING_UPLOAD' | 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';

export interface MediaView {
  id: string;
  kind: MediaKind;
  status: MediaStatus;
  mime: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  url: string | null;
  expiresAt: string | null;
  variants: Record<string, string>;
  posterUrl: string | null;
}

export type UploadInstruction =
  | { method: 'PUT'; url: string; headers: Record<string, string> }
  | {
      method: 'MULTIPART';
      uploadId: string;
      partSize: number;
      parts: { partNumber: number; url: string }[];
    };

export interface UploadInit {
  mediaId: string;
  expiresAt: string;
  upload: UploadInstruction;
}

// ─── Company ─────────────────────────────────────────────────────────────────

export type CompanyVerificationStatus = 'NOT_SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED';

export interface BillingAddress {
  line1: string;
  line2?: string;
  city: string;
  pincode: string;
}

export interface CompanyProfile {
  id: string;
  /** Public handle: the profile lives at /c/handle. */
  handle: string;
  /** Null when the handle can be changed now (30 days after the last change). */
  nextHandleChangeAt: string | null;
  companyName: string;
  representativeName: string | null;
  designation: string | null;
  workEmail: string | null;
  workEmailVerified: boolean;
  workEmailIsFreemail: boolean;
  categoryCode: string | null;
  cityId: number | null;
  website: string | null;
  logo: MediaView | null;
  about: string | null;
  hiringTypes: string[];
  hiringCityIds: number[];
  budgetRange: string | null;
  languageCodes: string[];
  verifiedFirst: boolean;
  gstin: string | null;
  billingStateCode: string | null;
  billingAddress: BillingAddress | null;
  verificationStatus: CompanyVerificationStatus;
  verified: boolean;
  verifiedAt: string | null;
  version: number;
  onboarding: OnboardingStatus;
}

export interface CompanyProfileInput {
  companyName: string;
  representativeName: string;
  designation?: string | null;
  workEmail: string;
  categoryCode: string;
  cityId: number;
  website?: string | null;
  logoMediaId?: string | null;
  about?: string | null;
  hiringTypes?: string[];
  hiringCityIds?: number[];
  budgetRange?: string | null;
  languageCodes?: string[];
  verifiedFirst?: boolean;
  billingStateCode?: string | null;
  billingAddress?: BillingAddress | null;
}

export interface CompanyVerificationState {
  status: CompanyVerificationStatus;
  verifiedAt: string | null;
  latest: {
    id: string;
    status: CompanyVerificationStatus;
    gstin: string | null;
    reason: string | null;
    submittedAt: string;
    reviewedAt: string | null;
  } | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  verified: boolean;
  categoryCode: string | null;
  cityId: number | null;
  logoUrl: string | null;
  /** "Verified Client" pill: the company's plan includes it. */
  clientBadge?: boolean;
}

export type ProjectType = 'FEATURE_FILM' | 'WEB_SERIES' | 'AD_TVC' | 'MUSIC_VIDEO';

export const PROJECT_TYPES: { value: ProjectType; label: string }[] = [
  { value: 'FEATURE_FILM', label: 'Feature Film' },
  { value: 'WEB_SERIES', label: 'Web Series' },
  { value: 'AD_TVC', label: 'Ad / TVC' },
  { value: 'MUSIC_VIDEO', label: 'Music Video' },
];

// ─── Listings ────────────────────────────────────────────────────────────────

export type ListingType = 'COLLAB' | 'CASTING';
export type ListingStatus =
  'DRAFT' | 'UNDER_REVIEW' | 'LIVE' | 'CLOSED' | 'COMPLETED' | 'REJECTED' | 'REMOVED';
export type CompensationType = 'PAID' | 'BARTER' | 'AFFILIATE' | 'REIMBURSEMENT' | 'UNPAID';
export type DeliverableKind =
  | 'IG_REEL'
  | 'IG_STORY'
  | 'IG_POST'
  | 'YT_VIDEO'
  | 'YT_SHORT'
  | 'FB_POST'
  | 'FB_REEL'
  | 'USAGE_ADDON'
  | 'LIVE'
  | 'EVENT'
  | 'OTHER';

export interface Deliverable {
  kind: DeliverableKind;
  count: number;
  notes?: string;
}

export interface ListingRole {
  id: string;
  title: string;
  gender: Gender | null;
  ageMin: number | null;
  ageMax: number | null;
  isChildRole: boolean;
  description: string | null;
  payPaise: number | null;
  payUnit: 'DAY' | 'PROJECT' | null;
  openings: number;
  auditionRequired: boolean;
  auditionInstructions: string | null;
}

/** Existing roles keep their id so their applicants stay. */
export type ListingRoleInput = Omit<ListingRole, 'id'> & { id?: string };

export interface Listing {
  id: string;
  type: ListingType;
  status: ListingStatus;
  slug: string;
  title: string;
  description: string;
  categoryCodes: string[];
  languageCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  platforms: SocialPlatform[];
  compensation: {
    type: CompensationType | null;
    budgetMinPaise: number | null;
    budgetMaxPaise: number | null;
    barterDetails: string | null;
    barterValuePaise: number | null;
    affiliateTerms: string | null;
    reimbursementCapPaise: number | null;
    currency: 'INR';
  };
  deliverables: Deliverable[];
  requirements: {
    genderPref: Gender[];
    ageMin: number | null;
    ageMax: number | null;
    followerMin: number | null;
    followerMax: number | null;
    nicheCodes: string[];
  };
  applyBy: string | null;
  acceptingApplications: boolean;
  shoot: { start: string | null; end: string | null; location: string | null };
  disclosures: {
    adDisclosureRequired: boolean;
    sceneCodes: string[];
    contentDisclosure: string | null;
    adText: string | null;
  };
  projectType: ProjectType | null;
  hasChildRoles: boolean;
  roles: ListingRole[];
  referenceMedia: MediaView[];
  featured: { isFeatured: boolean; until: string | null };
  boosted: { isBoosted: boolean; until: string | null };
  company: CompanySummary;
  publishedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  rejectReason?: string | null;
  submittedAt?: string | null;
  /** Owner and admin views: it has been live before (an edit is in review). */
  previouslyPublished?: boolean;
  /** Owner view: promotion chosen while drafting. */
  promotionChoice?: string | null;
  /** Feed for talent: rule-based match. */
  matchPercent?: number | null;
}

export interface ListingPreview extends Listing {
  problems: Record<string, string>;
}

export interface ListingSummary {
  id: string;
  type: ListingType;
  status: ListingStatus;
  title: string;
  applyBy: string | null;
  applicationsCount: number;
  /** Applied and not yet opened by the company. */
  newApplicantsCount: number;
  publishedAt: string | null;
  rejectReason: string | null;
  previouslyPublished?: boolean;
  updatedAt: string;
  version: number;
}

export interface ListingPatch {
  version: number;
  title?: string;
  description?: string;
  categoryCodes?: string[];
  languageCodes?: string[];
  cityIds?: number[];
  isRemote?: boolean;
  platforms?: SocialPlatform[];
  compensationType?: CompensationType | null;
  budgetMinPaise?: number | null;
  budgetMaxPaise?: number | null;
  barterDetails?: string | null;
  barterValuePaise?: number | null;
  affiliateTerms?: string | null;
  reimbursementCapPaise?: number | null;
  deliverables?: Deliverable[];
  genderPref?: Gender[];
  ageMin?: number | null;
  ageMax?: number | null;
  followerMin?: number | null;
  followerMax?: number | null;
  projectType?: ProjectType | null;
  adDisclosureText?: string | null;
  promotionCode?: string | null;
  nicheCodes?: string[];
  applyBy?: string | null;
  shootStart?: string | null;
  shootEnd?: string | null;
  locationText?: string | null;
  sceneDisclosureCodes?: string[];
  sceneDisclosureConfirmed?: boolean;
  contentDisclosure?: string | null;
  referenceMediaIds?: string[];
}

// ─── Applications ────────────────────────────────────────────────────────────

export type ApplicationStatus = 'APPLIED' | 'SHORTLISTED' | 'SELECTED' | 'DECLINED' | 'WITHDRAWN';

export interface Negotiation {
  id: string;
  requestedPaise: number;
  reason: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  respondedAt: string | null;
  createdAt: string;
}

export interface ApplicationBase {
  id: string;
  listingId: string;
  roleId: string | null;
  status: ApplicationStatus;
  quotePaise: number | null;
  agreedPaise: number | null;
  pitch: string | null;
  currency: 'INR';
  shortlistedAt: string | null;
  selectedAt: string | null;
  declinedAt: string | null;
  withdrawnAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Applicant extends ApplicationBase {
  talent: {
    id: string;
    displayName: string;
    stageName: string | null;
    kycVerified: boolean;
    followersTotal: number;
    cityId: number | null;
    categoryCodes: string[];
    engagementRate: number | null;
    profilePhoto: MediaView | null;
  };
  hasAudition: boolean;
  pendingNegotiationPaise: number | null;
  matchPercent: number | null;
}

export interface ApplicantsPage extends Page<Applicant> {
  /** Counts ignore filters. */
  counts: Record<ApplicationStatus, number>;
  reviewed: number;
}

export interface ProfileSnapshot {
  displayName?: string;
  stageName?: string | null;
  gender?: Gender | null;
  age?: number | null;
  cityId?: number | null;
  languageCodes?: string[];
  categoryCodes?: string[];
  followersTotal?: number;
  primaryPlatform?: SocialPlatform | null;
  heightCm?: number | null;
  screenAgeMin?: number | null;
  screenAgeMax?: number | null;
  kycStatus?: string;
  isMinor?: boolean;
}

export interface ApplicationDetail extends ApplicationBase {
  talentId: string;
  talentMemberId: string | null;
  profileSnapshot: ProfileSnapshot | null;
  profile: TalentProfile | null;
  audition: {
    id: string;
    status: AuditionStatus;
    mediaId: string;
    firstViewedAt: string | null;
  } | null;
  negotiations: Negotiation[];
  declineReason: string | null;
}

export interface ApplicationEvent {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  actorKind: 'TALENT' | 'COMPANY' | 'ADMIN' | 'SYSTEM';
  note: string | null;
  createdAt: string;
}

// ─── Talent ──────────────────────────────────────────────────────────────────

export interface TalentMediaItem {
  position: number;
  media: MediaView | null;
}

export interface TalentProfile {
  id: string;
  /** Public handle: the profile lives at /@handle. */
  handle: string;
  displayName: string;
  stageName: string | null;
  gender: Gender | null;
  age: number | null;
  cityId: number | null;
  bio: string | null;
  languageCodes: string[];
  categoryCodes: string[];
  interestCodes: string[];
  profilePhoto: MediaView | null;
  followersTotal: number;
  primaryPlatform: SocialPlatform | null;
  minRatePaise: number | null;
  dayRatePaise: number | null;
  currency: 'INR';
  creator: {
    nicheCodes: string[];
    rateCard: RateCardEntry[];
    sampleReelUrls: string[];
    /** Same order as the URLs; "" when untitled. */
    sampleReelTitles: string[];
    rateCardUpdatedAt: string | null;
    audienceNotes: string | null;
  } | null;
  social: {
    platform: SocialPlatform;
    /** Null for a company that has not unlocked this talent. */
    handle: string | null;
    profileUrl: string | null;
    followers: number;
    avgViews: number | null;
    engagementRate: number | null;
    badge: 'verified' | 'self_reported';
  }[];
  casting: {
    heightCm: number | null;
    bodyType: string | null;
    screenAgeMin: number | null;
    screenAgeMax: number | null;
    sceneComfortCodes: string[];
    skills: string[];
    dayRatePaise: number | null;
    showreelUrl: string | null;
  } | null;
  links: TalentLink[];
  media: {
    castingPhotos: TalentMediaItem[];
    sampleReels: TalentMediaItem[];
    showreel: TalentMediaItem[];
    portfolio: TalentMediaItem[];
  };
  kycVerified: boolean;
  lastActiveAt: string | null;
  /** Company view only. */
  socialLocked?: boolean;
  matchPercent?: number | null;
  responseMinutes?: number | null;
}

export type TalentLinkKind = 'PORTFOLIO' | 'PAST_BRAND';

export interface TalentLink {
  id: string;
  kind: TalentLinkKind;
  label: string;
  /** Null for a company that has not unlocked this talent. */
  url: string | null;
  type: 'PDF' | 'SHOWREEL' | 'PORTFOLIO';
}

export interface TalentSearchResult {
  id: string;
  handle: string;
  displayName: string;
  stageName: string | null;
  gender: Gender | null;
  age: number | null;
  cityId: number | null;
  categoryCodes: string[];
  languageCodes: string[];
  followersTotal: number;
  primaryPlatform: SocialPlatform | null;
  minRatePaise: number | null;
  dayRatePaise: number | null;
  kycVerified: boolean;
  profilePhoto: MediaView | null;
  lastActiveAt: string | null;
  engagementRate: number | null;
  nicheCodes: string[];
  reelRatePaise: number | null;
  matchPercent: number | null;
  shortlistIds: string[];
}

/** `totalCapped`: the API stopped counting, so the total is a minimum. */
export interface TalentSearchPage extends Page<TalentSearchResult> {
  total: number;
  totalCapped: boolean;
}

export interface TalentSearchFilters {
  categories?: string;
  city?: number;
  languages?: string;
  gender?: Gender;
  ageMin?: number;
  ageMax?: number;
  heightMin?: number;
  heightMax?: number;
  bodyType?: string;
  screenAge?: number;
  platform?: SocialPlatform;
  followersMin?: number;
  followersMax?: number;
  niche?: string;
  rateMin?: number;
  rateMax?: number;
  kycApproved?: 'true' | 'false';
  hasShowreel?: 'true' | 'false';
  engagementMin?: number;
  willingToTravel?: 'true';
  verifiedStats?: 'true';
  screenAgeMin?: number;
  screenAgeMax?: number;
  q?: string;
  sort?: 'relevance' | 'followers' | 'recent';
}

export interface ShortlistSummary {
  id: string;
  name: string;
  itemsCount: number;
  updatedAt: string;
  preview: { talentId: string; name: string; photo: MediaView | null }[];
}

export interface ShortlistDetail {
  id: string;
  name: string;
  items: {
    talentId: string;
    note: string | null;
    listingId: string | null;
    addedAt: string;
    profile: TalentProfile | null;
  }[];
}

// ─── Chat ────────────────────────────────────────────────────────────────────

export type ThreadStatus = 'OPEN' | 'CLOSED' | 'BLOCKED';

export interface ChatThread {
  id: string;
  listing: { id: string; title: string; type: ListingType } | null;
  company: CompanySummary;
  /** `photo`: company side only. */
  talent: { id: string; displayName: string; photo?: MediaView | null };
  role: 'COMPANY' | 'TALENT';
  status: ThreadStatus;
  canSend: boolean;
  contactsRevealed: boolean;
  unlockedAt: string | null;
  refund?: {
    status: 'PENDING' | 'NOT_DUE' | 'REFUNDED';
    dueAt: string | null;
  };
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: number;
  /** The other side's receipt pointers; null when receipts are off. `lastReadMessageId` null when hidden. */
  peerReceipt?: ChatReceipt | null;
  /** NONE or MLS (end-to-end encrypted text since `encryptedSince`). */
  encryption?: 'NONE' | 'MLS';
  e2eeEpoch?: string;
  encryptedSince?: string | null;
}

export interface ChatReceipt {
  lastDeliveredMessageId: string;
  lastReadMessageId: string | null;
}

export type ReceiptState = 'sent' | 'delivered' | 'read';

export interface ChatMessage {
  id: string;
  threadId: string;
  senderMemberId: string | null;
  kind: 'TEXT' | 'SYSTEM' | 'AGREED_TERMS' | 'POST_LINK';
  text: string;
  masked: boolean;
  removed: boolean;
  meta: Record<string, unknown> | null;
  clientMsgId: string | null;
  createdAt: string;
  /** End-to-end encrypted: `text` is empty; clients decrypt `ciphertext` (base64). */
  encrypted?: boolean;
  ciphertext?: string;
  epoch?: string | null;
  senderDeviceId?: string | null;
}

export interface AgreedTerms {
  id: string;
  threadId: string;
  version: number;
  status: 'PROPOSED' | 'CONFIRMED' | 'SUPERSEDED';
  amountPaise: number;
  currency: 'INR';
  deliverables: string;
  startDate: string | null;
  endDate: string | null;
  dueDates: { label: string; date: string }[] | null;
  notes: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface AgreedTermsInput {
  amountPaise: number;
  deliverables: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
}

// ─── Credits and billing ─────────────────────────────────────────────────────

export type LedgerReason =
  | 'SIGNUP_GRANT'
  | 'PURCHASE'
  | 'PLAN_GRANT'
  | 'UNLOCK'
  | 'NO_REPLY_REFUND'
  | 'ADMIN_GRANT'
  | 'ADMIN_DEBIT'
  | 'EXPIRY'
  | 'CHARGEBACK';

export interface Wallet {
  balance: number;
  lifetimePurchased: number;
  lifetimeSpent: number;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  delta: number;
  balanceAfter: number;
  reason: LedgerReason;
  refType: string | null;
  refId: string | null;
  note: string | null;
  createdAt: string;
  subject?: {
    talentName: string | null;
    listingTitle: string | null;
    amountPaise: number | null;
    description: string | null;
  } | null;
}

export type PlanInterval = 'MONTH' | 'QUARTER' | 'YEAR';

// ─── Reports and blocks ──────────────────────────────────────────────────────

export type ReportReason =
  | 'SPAM'
  | 'HARASSMENT'
  | 'ABUSIVE_LANGUAGE'
  | 'FAKE_PROFILE'
  | 'SCAM'
  | 'NUDITY_SEXUAL'
  | 'MINOR_SAFETY'
  | 'CONTACT_SHARING'
  | 'PAYMENT_DISPUTE'
  | 'OTHER';
export type ReportTargetType = 'MEMBER' | 'LISTING' | 'MESSAGE' | 'THREAD' | 'TALENT' | 'COMPANY';
export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
export type ReportSource = 'CHAT' | 'PROFILE' | 'LISTING' | 'AUTO_FLAG';

export interface Report {
  id: string;
  source: ReportSource;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  priority: number;
  status: ReportStatus;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporterMemberId?: string;
  targetMemberId?: string | null;
  assignedTo?: string | null;
  resolutionNote?: string | null;
}

// ─── Mobile additions (talent side, written from the backend DTO builders) ───

export interface RateCardEntry {
  deliverable: DeliverableKind;
  pricePaise: number;
  /** At most 60 characters, masked. */
  note?: string;
}

export type ProfileVisibility = 'VISIBLE' | 'HIDDEN' | 'HIDDEN_PENDING_CONSENT';
export type KycStatus = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** `GET /talent/me` (owner view). */
export interface OwnTalentProfile extends TalentProfile {
  /** Null when the handle can be changed now (30 days after the last change). */
  nextHandleChangeAt: string | null;
  dob: string | null;
  kycStatus: KycStatus;
  visibility: ProfileVisibility;
  isMinor: boolean;
  guardian: { name: string; relationship: 'PARENT' | 'LEGAL_GUARDIAN' | null } | null;
  guardianConsent: { status: ReviewStatus; reason: string | null } | null;
  ratesNote: string | null;
  openToOpportunities: boolean;
  socialConnect: SocialPlatform[];
  completeness: number;
  version: number;
  onboarding: OnboardingStatus;
}

export interface RateSuggestions {
  followerTier: 'NANO' | 'MICRO' | 'MID' | 'MACRO' | 'MEGA';
  currency: 'INR';
  suggestions: {
    categoryCode: string;
    minPaise: number;
    maxPaise: number;
    scope: 'national' | 'city';
  }[];
}

export type KycDocType = 'AADHAAR' | 'PAN' | 'PASSPORT' | 'BIRTH_CERTIFICATE' | 'SCHOOL_ID';

export interface KycSubmission {
  id: string;
  subject: 'SELF' | 'GUARDIAN' | 'CHILD';
  docType: KycDocType;
  /** Null for a birth certificate or school ID. */
  idLast4: string | null;
  status: ReviewStatus;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface DisclosureText {
  code: string;
  version: number;
  text: string;
}

/** `GET /listings/:id` for talent. */
export interface ListingDetail extends Listing {
  disclosureTexts: {
    ad: DisclosureText | null;
    scene: DisclosureText | null;
    guardianNotice: DisclosureText | null;
  };
  myApplication: {
    id: string;
    roleId: string | null;
    status: ApplicationStatus;
    createdAt: string;
  }[];
}

export type AuditionStatus = 'UPLOADING' | 'UPLOADED' | 'FAILED' | 'SUBMITTED' | 'VIEWED';

/** `GET /applications/mine` item. */
export interface MyApplication extends ApplicationBase {
  listing: {
    title: string;
    type: ListingType;
    status: ListingStatus;
    companyName: string;
    shootStart?: string | null;
    shootEnd?: string | null;
  };
  negotiation: { status: Negotiation['status']; requestedPaise: number } | null;
  auditionStatus: AuditionStatus | null;
}

/** `GET /applications/:id` for the talent owner. */
export interface TalentApplicationDetail extends ApplicationBase {
  declineReason: string | null;
  listing: {
    id: string;
    title: string;
    type: ListingType;
    company: CompanySummary;
    status: ListingStatus;
  };
  audition: {
    id: string;
    status: AuditionStatus;
    mediaId: string;
    firstViewedAt: string | null;
  } | null;
  negotiations: Negotiation[];
}

export type BannerPlacement =
  'TALENT_HOME' | 'COMPANY_HOME' | 'COLLAB_FEED' | 'CASTING_FEED' | 'WEB_LANDING';

export interface Banner {
  id: string;
  title: string;
  deepLink: string | null;
  image: MediaView | null;
  endsAt: string;
}

// ─── Public profiles (/@handle, /c/handle) ──────────────────────────────────

export type HandleCheck =
  | { handle: string; available: true }
  | {
      handle: string;
      available: false;
      reason: 'HANDLE_INVALID' | 'HANDLE_RESERVED' | 'HANDLE_TAKEN' | 'HANDLE_OFFENSIVE';
      suggestions: string[];
    };

export interface PublicTalent {
  id: string;
  handle: string;
  displayName: string;
  stageName: string | null;
  profilePhoto: MediaView | null;
  cityId: number | null;
  bio: string | null;
  languageCodes: string[];
  categoryCodes: string[];
  nicheCodes: string[];
  followerTier: string | null;
  kycVerified: boolean;
  media: {
    castingPhotos: { position: number; media: MediaView | null }[];
    showreel: { position: number; media: MediaView | null }[];
    portfolio: { position: number; media: MediaView | null }[];
  };
}

export interface PublicCompany {
  handle: string;
  name: string;
  logoUrl: string | null;
  verified: boolean;
  categoryCode: string | null;
  cityId: number | null;
  website: string | null;
  about: string | null;
  listings: { slug: string; title: string; type: ListingType; publishedAt: string | null }[];
}

export type PublicProfile =
  | { status: 'moved'; type: 'talent' | 'company'; handle: string }
  | { status: 'live'; type: 'talent'; handle: string; talent: PublicTalent }
  | { status: 'live'; type: 'company'; handle: string; company: PublicCompany };
