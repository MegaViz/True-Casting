/**
 * Response and request shapes of the True Casting API (`nestjs-backend/`).
 *
 * The OpenAPI document only declares request schemas, so the response types
 * below are written from the service DTO builders (`*.service.ts` → `dto()`,
 * `toPage(...)` mappers). Keep them in sync when a backend DTO changes.
 * Money is integer paise; timestamps are ISO 8601 strings.
 */

// ─── Shared ──────────────────────────────────────────────────────────────────

export type Locale = "en" | "te" | "hi";
export type StaffRole = "Admin" | "Support";
export type MemberRole = StaffRole | "Manager" | "member";
export type AccountType = "TALENT" | "COMPANY" | "STAFF";
export type MemberStatus =
  | "ACTIVE"
  | "SUSPENDED"
  | "BLOCKED"
  | "PENDING_DELETION"
  | "DELETED";
export type OnboardingStep =
  | "ROLE"
  | "BASIC_DETAILS"
  | "CATEGORIES"
  | "INTERESTS"
  | "CREATOR"
  | "CASTING"
  | "RATES"
  | "KYC"
  | "COMPANY_PROFILE"
  | "WORK_EMAIL"
  | "VERIFICATION"
  | "DONE";
export type Gender = "MALE" | "FEMALE" | "OTHER";
export type SocialPlatform = "INSTAGRAM" | "YOUTUBE" | "FACEBOOK";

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

export type MfaMethod = "EMAIL" | "TOTP";

export interface SessionPayload {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: PublicMember;
  isNewMember?: boolean;
  onboardingStep?: OnboardingStep;
  mfaEnrolmentRequired?: boolean;
}

export interface MfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  expiresIn: number;
  method: MfaMethod;
  /** Masked address the code was sent to (EMAIL). */
  emailHint?: string;
  /** Seconds until another email can be requested (EMAIL). */
  resendAfter?: number;
}

/** What /auth/security says about the signed-in member. */
export interface SecurityOverview {
  method: MfaMethod | null;
  emailMasked: string | null;
  recoveryCodesLeft: number;
  allowedMethods: MfaMethod[];
  required: boolean;
  enrolmentRequired: boolean;
  canEnrol: boolean;
  reauthFactors: {
    primary: "password" | "sms" | "google";
    second: MfaMethod | null;
  };
  reauthFresh: boolean;
  lockedUntil: string | null;
  hasPassword: boolean;
}

export interface SecurityPolicy {
  superAdminMfaRequired: boolean;
  /** The environment already forces 2FA for all staff; the panel can only tighten it. */
  envForced: boolean;
}

export interface AuthEventRow {
  id: string;
  type: string;
  memberId: string | null;
  role: string | null;
  clientKind: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
}

export type SignInResult = SessionPayload | MfaChallenge;

/** Phone and Google sign-in end like a password sign-in: a session, or a 2FA challenge. */
export type FirstFactorResult = SignInResult;

export interface OtpRequestResult {
  resendAfter: number;
  expiresIn: number;
}

export interface TotpSetup {
  secret: string;
  otpauthUri: string;
}

export interface FeatureFlags {
  phoneLogin: boolean;
  googleLogin: boolean;
  purchases: boolean;
  featuredListings: boolean;
  emailNotifications: boolean;
  maintenance: boolean;
  memberMfa: boolean;
  chatReceipts: boolean;
  chatPresence: boolean;
  e2eeChat: boolean;
}

export interface OnboardingStatus {
  step: OnboardingStep;
  completedSteps: OnboardingStep[];
  missing: { step: OnboardingStep; fields: string[]; optional?: boolean }[];
}

export interface MeResponse {
  user: PublicMember;
  profile:
    | { type: "TALENT"; id: string; isMinor: boolean }
    | { type: "COMPANY"; id: string; verified: boolean }
    | null;
  onboarding: OnboardingStatus;
  featureFlags: FeatureFlags;
  companyRole?: "OWNER" | "MEMBER" | null;
  companySeatLocked?: boolean;
  /** Chat read receipts and "online" shared with the other side (off by default for minors). */
  chatActivityVisible?: boolean;
  deletionFactor?: "PHONE" | "PASSWORD" | "REAUTH" | "GOOGLE";
  deletion: { requestedAt: string; scheduledFor: string } | null;
}

export interface DeviceSession {
  family: string;
  clientKind: "WEB" | "MOBILE" | "ADMIN";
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
  | "APPLICATION_STATUS"
  | "MESSAGES"
  | "MATCHES"
  | "VERIFICATION"
  | "BILLING"
  | "MARKETING"
  | "ACCOUNT"
  | "STAFF_VERIFICATION"
  | "STAFF_LISTING"
  | "STAFF_REPORT"
  | "STAFF_PAYMENT"
  | "STAFF_SUMMARY";
export type NotificationChannel = "PUSH" | "WHATSAPP" | "EMAIL";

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
    kind: "TALENT" | "COMPANY";
    track: "CREATOR" | "CASTING" | "BOTH" | null;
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
  currency: "INR";
  gstRateBps: number;
  purchasesEnabled: boolean;
  featuredListingsEnabled?: boolean;
  signupFreeCredits?: number;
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
    kind: "FEATURED" | "BOOST";
    label: string;
    days: number;
  } & PriceWithGst)[];
  unlockCost: number;
  outreachCostLow?: number;
  outreachCostHigh?: number;
  outreachFollowerThreshold?: number;
  refundWindowHours: number;
}

export type ContactTopic =
  | "GENERAL"
  | "TALENT"
  | "COMPANY"
  | "SAFETY"
  | "BILLING"
  | "PRESS"
  | "GRIEVANCE";

export interface PublicListing {
  id: string;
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
  company: {
    handle: string;
    name: string;
    verified: boolean;
    logoUrl: string | null;
  };
  publishedAt: string | null;
}

// ─── Public profiles (/@handle, /c/handle) ──────────────────────────────────

export type HandleCheck =
  | { handle: string; available: true }
  | {
      handle: string;
      available: false;
      reason:
        | "HANDLE_INVALID"
        | "HANDLE_RESERVED"
        | "HANDLE_TAKEN"
        | "HANDLE_OFFENSIVE";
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
  primaryPlatform: SocialPlatform | null;
  media: {
    castingPhotos: { position: number; media: MediaView | null }[];
    showreel: { position: number; media: MediaView | null }[];
    portfolio: { position: number; media: MediaView | null }[];
  };
  kycVerified: boolean;
}

export interface PublicCompany {
  handle: string;
  name: string;
  logoUrl: string | null;
  verified: boolean;
  clientBadge: boolean;
  categoryCode: string | null;
  cityId: number | null;
  website: string | null;
  about: string | null;
  listings: {
    slug: string;
    title: string;
    type: ListingType;
    publishedAt: string | null;
  }[];
}

export type PublicProfile =
  | { status: "moved"; type: "talent" | "company"; handle: string }
  | { status: "live"; type: "talent"; handle: string; talent: PublicTalent }
  | { status: "live"; type: "company"; handle: string; company: PublicCompany };

// ─── Media ───────────────────────────────────────────────────────────────────

export type MediaKind =
  | "PROFILE_PHOTO"
  | "CASTING_PHOTO"
  | "SAMPLE_REEL"
  | "SHOWREEL"
  | "AUDITION"
  | "KYC_DOC"
  | "SELFIE"
  | "VERIFICATION_DOC"
  | "LOGO"
  | "BANNER"
  | "LISTING_REF";
export type MediaStatus =
  | "PENDING_UPLOAD"
  | "UPLOADED"
  | "PROCESSING"
  | "READY"
  | "FAILED"
  | "DELETED";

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
  | { method: "PUT"; url: string; headers: Record<string, string> }
  | {
      method: "MULTIPART";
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

export type CompanyVerificationStatus =
  | "NOT_SUBMITTED"
  | "UNDER_REVIEW"
  | "VERIFIED"
  | "REJECTED";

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

export type ProjectType =
  | "FEATURE_FILM"
  | "WEB_SERIES"
  | "AD_TVC"
  | "MUSIC_VIDEO";

export const PROJECT_TYPES: { value: ProjectType; label: string }[] = [
  { value: "FEATURE_FILM", label: "Feature Film" },
  { value: "WEB_SERIES", label: "Web Series" },
  { value: "AD_TVC", label: "Ad / TVC" },
  { value: "MUSIC_VIDEO", label: "Music Video" },
];

// ─── Listings ────────────────────────────────────────────────────────────────

export type ListingType = "COLLAB" | "CASTING";
export type ListingStatus =
  | "DRAFT"
  | "UNDER_REVIEW"
  | "LIVE"
  | "CLOSED"
  | "COMPLETED"
  | "REJECTED"
  | "REMOVED";
export type CompensationType =
  | "PAID"
  | "BARTER"
  | "AFFILIATE"
  | "REIMBURSEMENT"
  | "UNPAID";
export type DeliverableKind =
  | "IG_REEL"
  | "IG_STORY"
  | "IG_POST"
  | "YT_VIDEO"
  | "YT_SHORT"
  | "FB_POST"
  | "FB_REEL"
  | "USAGE_ADDON"
  | "LIVE"
  | "EVENT"
  | "OTHER";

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
  payUnit: "DAY" | "PROJECT" | null;
  openings: number;
  auditionRequired: boolean;
  auditionInstructions: string | null;
}

/** A role sent to PUT /listings/:id/roles; existing roles keep their id so applicants stay. */
export type ListingRoleInput = Omit<ListingRole, "id"> & { id?: string };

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
    currency: "INR";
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
    /** The company's own #ad text (collabs). */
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
  /** Owner view: promotion chosen while drafting, applied after approval. */
  promotionChoice?: string | null;
  /** Feed and detail for talent: rule-based match. */
  matchPercent?: number | null;
  /** Feed and detail for talent: bookmarked by viewer. */
  isSaved?: boolean;
  /** Owner view: cumulative listing detail views. */
  views?: number;
}

export interface ListingPreview extends Listing {
  problems: Record<string, string>;
}

export interface ListingSummary {
  id: string;
  type: ListingType;
  status: ListingStatus;
  title: string;
  categoryCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  compensationType: CompensationType | null;
  budgetMinPaise: number | null;
  budgetMaxPaise: number | null;
  barterValuePaise: number | null;
  reimbursementCapPaise: number | null;
  applyBy: string | null;
  applicationsCount: number;
  /** Applied and not yet opened by the company. */
  newApplicantsCount: number;
  shortlistedCount: number;
  selectedCount: number;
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

export type ApplicationStatus =
  | "APPLIED"
  | "SHORTLISTED"
  | "SELECTED"
  | "DECLINED"
  | "WITHDRAWN";

export interface Negotiation {
  id: string;
  requestedPaise: number;
  reason: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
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
  currency: "INR";
  shortlistedAt: string | null;
  selectedAt: string | null;
  declinedAt: string | null;
  withdrawnAt: string | null;
  completedAt: string | null;
  reviewedAt?: string | null;
  availableFrom?: string | null;
  availableTo?: string | null;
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
    /** Primary platform, else the first account with a figure. */
    engagementRate: number | null;
    profilePhoto: MediaView | null;
  };
  hasAudition: boolean;
  /** Open negotiation request, if any. */
  pendingNegotiationPaise: number | null;
  matchPercent: number | null;
}

export interface ApplicantsPage extends Page<Applicant> {
  /** Counts ignore filters. */
  counts: Record<ApplicationStatus, number>;
  /** Applicants the company has opened at least once. */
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
    status: string;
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
  actorKind: "TALENT" | "COMPANY" | "ADMIN" | "SYSTEM";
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
  currency: "INR";
  creator: {
    nicheCodes: string[];
    rateCard: RateCardEntry[];
    sampleReelUrls: string[];
    /** Same order as the URLs; "" when untitled. */
    sampleReelTitles: string[];
    /** Last time the saved rate card changed; null hides the line. */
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
    badge: "verified" | "self_reported";
  }[];
  casting: {
    heightCm: number | null;
    bodyType: string | null;
    screenAgeMin: number | null;
    screenAgeMax: number | null;
    sceneComfortCodes: string[];
    skills: string[];
    dayRatePaise: number | null;
    baseCityId?: number | null;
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
  /** Company view only: handles and link URLs are hidden until unlocked. */
  socialLocked?: boolean;
  /** Company view only: rule-based match with the company's post. */
  matchPercent?: number | null;
  /** Company view only: median minutes to a first reply. */
  responseMinutes?: number | null;
}

export type TalentLinkKind = "PORTFOLIO" | "PAST_BRAND";

export interface TalentLink {
  id: string;
  kind: TalentLinkKind;
  label: string;
  /** Null for a company that has not unlocked this talent. */
  url: string | null;
  type: "PDF" | "SHOWREEL" | "PORTFOLIO";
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
  /** Instagram reel price from the rate card. */
  reelRatePaise: number | null;
  matchPercent: number | null;
  /** The company's shortlists that hold this talent. */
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
  kycApproved?: "true" | "false";
  hasShowreel?: "true" | "false";
  engagementMin?: number;
  willingToTravel?: "true";
  verifiedStats?: "true";
  /** Screen-age range; overlaps the talent's range. */
  screenAgeMin?: number;
  screenAgeMax?: number;
  listingId?: string;
  q?: string;
  sort?: "relevance" | "followers" | "recent";
}

export interface ShortlistSummary {
  id: string;
  name: string;
  itemsCount: number;
  updatedAt: string;
  /** Three newest visible talent. */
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

export type ThreadStatus = "OPEN" | "CLOSED" | "BLOCKED";

export interface ChatThread {
  id: string;
  listing: { id: string; title: string; type: ListingType } | null;
  company: CompanySummary;
  /** `photo`: company side only. */
  talent: { id: string; displayName: string; photo?: MediaView | null };
  role: "COMPANY" | "TALENT";
  status: ThreadStatus;
  canSend: boolean;
  contactsRevealed: boolean;
  unlockedAt: string | null;
  refund?: {
    status: "PENDING" | "NOT_DUE" | "REFUNDED";
    dueAt: string | null;
  };
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: number;
  /** The other side's receipt pointers; null when receipts are off. `lastReadMessageId` is null when hidden. */
  peerReceipt: ChatReceipt | null;
  /** NONE or MLS (end-to-end encrypted text since `encryptedSince`). */
  encryption?: "NONE" | "MLS";
  e2eeEpoch?: string;
  encryptedSince?: string | null;
}

export interface ChatReceipt {
  lastDeliveredMessageId: string;
  lastReadMessageId: string | null;
}

/** Receipt state of one of my messages, from the other side's pointers. */
export type ReceiptState = "sent" | "delivered" | "read";

export interface ChatMessage {
  id: string;
  threadId: string;
  senderMemberId: string | null;
  kind: "TEXT" | "SYSTEM" | "AGREED_TERMS" | "POST_LINK";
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
  status: "PROPOSED" | "CONFIRMED" | "SUPERSEDED";
  amountPaise: number;
  currency: "INR";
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
  | "SIGNUP_GRANT"
  | "PURCHASE"
  | "PLAN_GRANT"
  | "UNLOCK"
  | "NO_REPLY_REFUND"
  | "ADMIN_GRANT"
  | "ADMIN_DEBIT"
  | "EXPIRY"
  | "CHARGEBACK";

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
  subject?: LedgerSubject | null;
}

export type OrderKind =
  | "CREDIT_PACK"
  | "FEATURED_LISTING"
  | "PLAN_PERIOD"
  | "PROMOTION";
export type OrderStatus = "CREATED" | "PAID" | "FAILED" | "REFUNDED";
export type PlanInterval = "MONTH" | "QUARTER" | "YEAR";

export interface BillingDetailsInput {
  name: string;
  gstin?: string;
  stateCode: string;
  address?: { line1: string; city: string; pincode: string };
}

export interface Order {
  id: string;
  kind: OrderKind;
  itemRef: string;
  quantity: number;
  status: OrderStatus;
  currency: "INR";
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  channel: string;
  provider: string;
  billing: (BillingDetailsInput & { description?: string }) | null;
  fulfilledAt: string | null;
  createdAt: string;
  invoice?: { id: string; invoiceNumber: string; ready?: boolean } | null;
  companyId?: string;
}

export interface AdminOrder extends Order {
  companyId: string;
  companyName: string;
  invoice: { id: string; invoiceNumber: string } | null;
}

export interface AdminBillingSummary {
  packs: { totalPaise: number; count: number };
  subscriptions: { totalPaise: number; count: number; activePlans: number };
  promotions: { totalPaise: number; count: number };
}

/** Talent and post of an unlock, or amount and description of an order. */
export interface LedgerSubject {
  talentName: string | null;
  listingTitle: string | null;
  amountPaise: number | null;
  description: string | null;
}

export interface AdminLedgerEntry extends LedgerEntry {
  companyId: string;
  companyName: string;
}

export interface Checkout {
  checkoutUrl?: string;
  [key: string]: unknown;
}

export interface OrderCreated {
  order: Order;
  checkout: Checkout | null;
}

// ─── Reports and blocks ──────────────────────────────────────────────────────

export type ReportReason =
  | "SPAM"
  | "HARASSMENT"
  | "ABUSIVE_LANGUAGE"
  | "FAKE_PROFILE"
  | "SCAM"
  | "NUDITY_SEXUAL"
  | "MINOR_SAFETY"
  | "CONTACT_SHARING"
  | "PAYMENT_DISPUTE"
  | "OTHER";
export type ReportTargetType =
  | "MEMBER"
  | "LISTING"
  | "MESSAGE"
  | "THREAD"
  | "TALENT"
  | "COMPANY";
export type ReportStatus = "OPEN" | "IN_REVIEW" | "RESOLVED";
export type ReportSource = "CHAT" | "PROFILE" | "LISTING" | "AUTO_FLAG";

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
  /** List rows only. */
  reporterName?: string | null;
  targetName?: string | null;
  /** "Vikram → Sana", "Campaign: …", "Profile: …". */
  targetLabel?: string;
  /** Masked text, at most 80 characters. */
  excerpt?: string;
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export type Permission =
  | "dashboard.read"
  | "verifications.review"
  | "documents.view"
  | "listings.moderate"
  | "listings.feature"
  | "reports.resolve"
  | "reports.context.read"
  | "users.read"
  | "users.moderate"
  | "payments.manage"
  | "pricing.manage"
  | "offensive_terms.manage"
  | "analytics.read"
  | "team.manage"
  | "support.manage"
  | "banners.manage"
  | "catalog.manage"
  | "app_config.manage"
  | "audit.read"
  | "queues.read"
  | "queues.manage";

/** Admin panel sections a staff role can open (Roles & permissions). */
export type AdminSection =
  | "dashboard"
  | "verifications"
  | "listings"
  | "reports"
  | "users"
  | "payments"
  | "pricing"
  | "analytics"
  | "team"
  | "support"
  | "settings";

export interface StaffPermissions {
  role: MemberRole;
  roleName: string | null;
  mfaEnabled: boolean;
  permissions: Permission[];
  sections: AdminSection[];
}

export interface StaffRoleRow {
  id: string;
  name: string;
  description: string;
  sections: AdminSection[];
  isSystem: boolean;
  members: number;
}

export interface AdminDashboard {
  totals: {
    talent: number;
    companies: number;
    verifiedCompanies: number;
    activeCampaigns: number;
    suspendedAccounts: number;
    revenueThisMonthPaise: number;
  };
  latestSignups: {
    id: string;
    accountType: "TALENT" | "COMPANY" | null;
    name: string;
    minor: boolean;
    cityId: number | null;
    createdAt: string;
  }[];
  pendingVerifications: { companies: number; kyc: number; minors: number };
  listingsUnderReview: number;
  openReportsByPriority: Record<string, number>;
  openReportsBySource?: { autoFlag: number; user: number };
  flaggedMessages: number;
  slaBreaches: number;
  today: {
    talentSignups: number;
    companySignups: number;
    listings: number;
    applications: number;
    unlocks: number;
  };
  /** This month to date against the same days of last month. */
  trends: {
    talent: { current: number; previous: number };
    companies: { current: number; previous: number };
    revenuePaise: { current: number; previous: number };
    campaignsThisWeek: number;
  };
  urgent: {
    verificationsDueSoon: number;
    highPriorityReports: number;
    suspensionsEndingSoon: number;
  };
  revenueTargetPaise: number | null;
  generatedAt: string;
}

export type VerificationType =
  | "companies"
  | "kyc"
  | "minors"
  | "representatives";

export interface CompanyVerificationQueueItem {
  id: string;
  companyId: string;
  companyName: string;
  categoryCode: string | null;
  documentsCount: number;
  gstin: string | null;
  status: CompanyVerificationStatus;
  submittedAt: string;
  ageHours: number;
}

export type KycDocType =
  | "AADHAAR"
  | "PAN"
  | "PASSPORT"
  | "BIRTH_CERTIFICATE"
  | "SCHOOL_ID";

export interface KycQueueItem {
  id: string;
  subject: "SELF" | "GUARDIAN" | "CHILD";
  docType: KycDocType;
  idLast4: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  memberId: string;
  name: string;
  categoryCodes: string[];
  documentsCount: number;
  hasSelfie: boolean;
}

export interface MinorQueueItem {
  talentId: string;
  childName: string;
  age: number | null;
  guardianName: string;
  relationship: "PARENT" | "LEGAL_GUARDIAN";
  status: "PENDING" | "APPROVED" | "REJECTED";
  consentedAt: string;
  documentsCount: number;
  documentsRequired: number;
}

export interface RepresentativeQueueItem {
  id: string;
  companyId: string;
  companyName: string;
  representativeName: string | null;
  docType: "AADHAAR" | "PAN";
  idLast4: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedAt: string;
  documentsCount: number;
}

export type VerificationQueueItem =
  | CompanyVerificationQueueItem
  | KycQueueItem
  | MinorQueueItem
  | RepresentativeQueueItem;

export interface VerificationDocument extends MediaView {
  fileName: string | null;
  sizeBytes: number | null;
  /** The upload finished processing and can be opened. */
  readable: boolean;
}

export interface VerificationDetail {
  record: Record<string, unknown>;
  documents: VerificationDocument[];
}

export interface AdminListingRow {
  id: string;
  type: ListingType;
  status: ListingStatus;
  title: string;
  companyId: string;
  companyName: string;
  companyVerified: boolean;
  submittedAt: string | null;
  hasChildRoles: boolean;
  updatedAt: string;
}

export interface ModerationContextMessage extends ChatMessage {
  original: string | null;
  moderation: "CLEAN" | "FLAGGED" | "REVIEWED" | "REMOVED";
  anchor: boolean;
}

export interface AdminReportDetail {
  report: Report;
  reporter: {
    id: string;
    role: MemberRole;
    accountType: AccountType | null;
    name: string;
  } | null;
  member: {
    id: string;
    role: MemberRole;
    accountType: AccountType | null;
    status: MemberStatus;
    statusReason: string | null;
    firstName: string;
    username: string;
    name?: string;
    createdAt: string;
  } | null;
  listing: Listing | null;
  context: { threadId: string; messages: ModerationContextMessage[] } | null;
  priorReports: number;
}

export type ReportAction =
  | "DISMISS"
  | "WARN"
  | "SUSPEND"
  | "BLOCK"
  | "REMOVE_LISTING"
  | "REMOVE_MESSAGE";

export interface AdminUserRow {
  id: string;
  role: MemberRole;
  accountType: AccountType | null;
  companyRole?: "OWNER" | "MEMBER" | null;
  status: MemberStatus;
  name: string;
  email: string | null;
  phone: string | null;
  talent: {
    id: string;
    displayName: string;
    isMinor: boolean;
    kycStatus: string;
    cityId: number | null;
    categoryCodes: string[];
    /** "ID", "Stats", "Guardian". */
    badges: string[];
    applicationsCount: number;
  } | null;
  company: {
    id: string;
    companyName: string;
    verificationStatus: CompanyVerificationStatus;
    cityId: number | null;
    categoryCode: string | null;
    campaignsCount: number;
    credits: number;
    planLabel: string | null;
  } | null;
  statusReason: string | null;
  statusChangedAt: string | null;
  suspendedUntil: string | null;
  /** Name of the staff member who changed the status. */
  actionedBy: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface AdminUserDetail {
  member: Record<string, unknown> & {
    id: string;
    companyMembership?: {
      role: "OWNER" | "MEMBER";
      status: "ACTIVE" | "SEAT_LOCKED" | "REMOVED";
      company: { id: string; companyName: string };
    } | null;
    role: MemberRole;
    accountType: AccountType | null;
    status: MemberStatus;
    statusReason: string | null;
    username: string;
    email: string | null;
    phoneE164: string | null;
    firstName: string;
    lastName: string;
    createdAt: string;
    talentProfile: (Record<string, unknown> & { id: string }) | null;
    companyProfile:
      | (Record<string, unknown> & {
          id: string;
          companyName: string;
          verificationStatus: CompanyVerificationStatus;
          wallet: { balance: number } | null;
        })
      | null;
  };
  sessions: {
    family: string;
    clientKind: string;
    deviceId: string | null;
    appVersion: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    ipAddress: string | null;
  }[];
  applications: {
    id: string;
    listingId: string;
    status: ApplicationStatus;
    createdAt: string;
  }[];
  listings: {
    id: string;
    title: string;
    type: ListingType;
    status: ListingStatus;
    updatedAt: string;
  }[];
  threads: {
    id: string;
    listingId: string;
    status: ThreadStatus;
    refundStatus: string;
    lastMessageAt: string | null;
  }[];
  reportsAgainst: (Report & Record<string, unknown>)[];
  reportsFiled: number;
  ledger: (Record<string, unknown> & {
    id: string;
    delta: number;
    reason: LedgerReason;
    createdAt: string;
  })[];
  moderationHistory: {
    id: string;
    action: string;
    reason: string | null;
    createdAt: string;
  }[];
  talentDetail: OwnTalentProfile | null;
  companyDetail: {
    categoryCode: string | null;
    cityId: number | null;
    planLabel: string | null;
    listingsCount: number;
  } | null;
}

export interface AdminPayment {
  id: string;
  orderId: string;
  providerPaymentId: string | null;
  method: string | null;
  status: "CREATED" | "CAPTURED" | "FAILED" | "REFUNDED";
  amountPaise: number;
  capturedAt: string | null;
}

export interface CreditPackRow {
  id: string;
  code: string;
  labels: LocalizedLabels;
  credits: number;
  pricePaise: number;
  active: boolean;
  sort: number;
  validFrom: string | null;
  validTo: string | null;
  isPopular: boolean;
}

export interface PromotionProductRow {
  code: string;
  kind: "FEATURED" | "BOOST";
  labels: LocalizedLabels;
  days: number;
  pricePaise: number;
  active: boolean;
  sort: number;
}

export interface PlanRow {
  id: string;
  code: string;
  labels: LocalizedLabels;
  pricePaise: number;
  interval: PlanInterval;
  creditsPerPeriod: number;
  featuredListingsPerPeriod: number;
  perks: Record<string, string | number | boolean> | null;
  active: boolean;
  sort: number;
}

export interface PricingSettings {
  unlockCost: number;
  /** Direct outreach up to and including the threshold. */
  outreachCostLow: number;
  /** Direct outreach above the threshold. */
  outreachCostHigh: number;
  outreachFollowerThreshold: number;
  refundWindowHours: number;
  signupFreeCredits: number;
  featuredPricePaisePerDay: number;
  gstRateBps: number;
  sellerStateCode: string;
  maxFeaturedDays: number;
}

export interface LocalizedLabels {
  en: string;
  te?: string;
  hi?: string;
}

export interface OffensiveTerm {
  id: string;
  term: string;
  language: "en" | "te" | "hi" | "translit";
  match: "WORD" | "SUBSTRING" | "REGEX";
  severity: "LOW" | "HIGH";
  active: boolean;
  createdAt: string;
}

export type BannerPlacement =
  | "TALENT_HOME"
  | "COMPANY_HOME"
  | "COLLAB_FEED"
  | "CASTING_FEED"
  | "WEB_LANDING";

export interface BannerRow {
  id: string;
  title: string;
  imageMediaId: string;
  deepLink: string | null;
  placement: BannerPlacement;
  audience: "ALL" | "TALENT" | "COMPANY";
  locales: Locale[];
  startsAt: string;
  endsAt: string;
  sort: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BannerInput = Omit<BannerRow, "id" | "createdAt" | "updatedAt">;

export type CatalogKind =
  | "categories"
  | "interests"
  | "niches"
  | "languages"
  | "cities"
  | "scene-comfort"
  | "body-types";

export interface CatalogRow {
  id?: number;
  code?: string;
  labels: LocalizedLabels;
  sort: number;
  active: boolean;
  kind?: "TALENT" | "COMPANY";
  track?: "CREATOR" | "CASTING" | "BOTH" | null;
  state?: string;
  stateCode?: string;
}

export interface RateBenchmark {
  id: string;
  categoryCode: string;
  followerTier: "NANO" | "MICRO" | "MID" | "MACRO" | "MEGA";
  cityId: number | null;
  minPaise: number;
  maxPaise: number;
}

export interface AdminAppConfig {
  min_version_android?: string | null;
  min_version_ios?: string | null;
  maintenance_message?: string | null;
  grievance_officer?: { name?: string; email: string } | null;
  feature_flags?: Partial<FeatureFlags>;
}

export interface AuditLogRow {
  id: string;
  actorMemberId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface QueueStat {
  name: string;
  counts: {
    waiting: number;
    active: number;
    delayed: number;
    failed: number;
    completed: number;
  };
}

export interface FailedJob {
  id: string;
  name: string;
  attemptsMade: number;
  failedReason: string | null;
  finishedOn: string | null;
}

export interface AnalyticsSeries {
  metric: string;
  series: { day: string; dimension: string | null; value: number }[];
}

export interface StaffMember {
  id: string;
  email: string | null;
  username: string;
  firstName: string;
  lastName: string;
  role: MemberRole;
  staffRole: { id: string; name: string; sections: AdminSection[] } | null;
  status: MemberStatus;
  mfaEnabledAt: string | null;
  /** Absent on accounts enrolled before methods existed: they use the authenticator. */
  mfaMethod?: MfaMethod | null;
  mfaLockedUntil?: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  role: StaffRole;
  staffRole: { id: string; name: string } | null;
  expiresAt: string;
  createdAt: string;
}

// ─── Talent app (shared with the mobile app) ─────────────────────────────────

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

export type AuditionStatus =
  | "UPLOADING"
  | "UPLOADED"
  | "FAILED"
  | "SUBMITTED"
  | "VIEWED";

export interface RateSuggestions {
  followerTier: "NANO" | "MICRO" | "MID" | "MACRO" | "MEGA";
  currency: "INR";
  suggestions: {
    categoryCode: string;
    minPaise: number;
    maxPaise: number;
    scope: "national" | "city";
  }[];
}

export interface RateCardEntry {
  deliverable: DeliverableKind;
  pricePaise: number;
  /** At most 60 characters, masked. */
  note?: string;
}

export interface OwnTalentProfile extends TalentProfile {
  /** Null when the handle can be changed now (30 days after the last change). */
  nextHandleChangeAt: string | null;
  dob: string | null;
  kycStatus: KycStatus;
  visibility: ProfileVisibility;
  isMinor: boolean;
  guardian: {
    name: string;
    relationship: "PARENT" | "LEGAL_GUARDIAN" | null;
  } | null;
  guardianConsent: { status: ReviewStatus; reason: string | null } | null;
  ratesNote: string | null;
  openToOpportunities: boolean;
  /** Platforms this member can connect instead of typing numbers. */
  socialConnect: SocialPlatform[];
  completeness: number;
  version: number;
  onboarding: OnboardingStatus;
}

export type KycStatus = "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";

export type ProfileVisibility = "VISIBLE" | "HIDDEN" | "HIDDEN_PENDING_CONSENT";

export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface MyApplication extends ApplicationBase {
  listing: {
    title: string;
    type: ListingType;
    status: ListingStatus;
    companyName: string;
  };
  negotiation: { status: Negotiation["status"]; requestedPaise: number } | null;
  auditionStatus: AuditionStatus | null;
}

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

export interface DisclosureText {
  code: string;
  version: number;
  text: string;
}

export interface KycSubmission {
  id: string;
  subject: "SELF" | "GUARDIAN" | "CHILD";
  docType: KycDocType;
  /** Null for a birth certificate or school ID. */
  idLast4: string | null;
  status: ReviewStatus;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface TalentStats {
  profileViews7d: number;
  profileViewsPrev7d: number;
  profileViewsTotal: number;
}

export interface FeedSummary {
  newMatches: number;
  topMatchPercent: number | null;
}
