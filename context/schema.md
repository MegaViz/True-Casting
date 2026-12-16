---
last_updated: 2026-12-09
status: stable
---
# Database schema

Source: `nestjs-backend/prisma/schema.prisma` (Prisma 7, PostgreSQL 16, 21 migration folders under `prisma/migrations/`). IDs are UUIDv7 unless noted; tables are snake_case via `@@map` (Prisma model names below). Partial/GIN/trigram indexes, CHECKs and triggers live in raw-SQL migrations, so `prisma migrate diff` must stay empty. `20261216000100_repair_schema_drift` idempotently re-creates `outbox_events.attempts`/`last_error` and the `credit_ledger_system_once` partial unique index for databases that drifted (QA 08-Dec-2026: B_021, B_027, B_029). **Regenerate this file whenever the schema changes.** Money is integer paise; credits are integers.

## Enums (selected)

`MemberRole` Admin|Manager|Support|member · `AccountType` TALENT|COMPANY · `MemberStatus` ACTIVE|SUSPENDED|BLOCKED|PENDING_DELETION|DELETED · `OnboardingStep` ROLE→BASIC_DETAILS→CATEGORIES→INTERESTS→CREATOR→CASTING→RATES→KYC→COMPANY_PROFILE→WORK_EMAIL→VERIFICATION→DONE · `Locale` en|te|hi · `ClientKind` WEB|MOBILE|ADMIN · `ListingType` COLLAB|CASTING · `ListingStatus` DRAFT|UNDER_REVIEW|LIVE|CLOSED|COMPLETED|REJECTED|REMOVED · `CompensationType` PAID|BARTER|AFFILIATE|REIMBURSEMENT|UNPAID · `ApplicationStatus` APPLIED|SHORTLISTED|SELECTED|DECLINED|WITHDRAWN · `OrderKind` CREDIT_PACK|FEATURED_LISTING|PLAN_PERIOD · `OrderStatus` CREATED|PAID|FAILED|REFUNDED · `LedgerReason` SIGNUP_GRANT|PURCHASE|PLAN_GRANT|UNLOCK|NO_REPLY_REFUND|ADMIN_GRANT|ADMIN_DEBIT|EXPIRY|CHARGEBACK · `MediaBucket` PUBLIC_MEDIA|PRIVATE_DOCS|PRIVATE_MEDIA · `MediaStatus` PENDING_UPLOAD|UPLOADED|PROCESSING|READY|FAILED|DELETED · `ThreadStatus` OPEN|CLOSED|BLOCKED · `ReportStatus` OPEN|IN_REVIEW|RESOLVED.

## Identity and accounts → [auth-and-sessions](features/auth-and-sessions.md), [accounts-and-onboarding](features/accounts-and-onboarding.md)

| Model (table) | Key fields / relations |
| --- | --- |
| `Member` (members) | `username` unique, `email` citext unique?, `phoneE164` unique?, `passwordHash?`, `role`, `staffRoleId?`, `accountType?`, `status` + reason/changedBy/`suspendedUntil`, `onboardingStep`, `locale`, `sessionVersion`, lockout (`failedAttempts`,`lockUntil`), MFA (`mfaMethod` EMAIL|TOTP, `mfaTotpSecretEnc`,`mfaEnabledAt`,`mfaLastTimeStep`, legacy `mfaRecoveryHashes`, `authVersion`, `mfaFailedCount`,`mfaLockLevel`,`mfaLockedUntil`), `isActive` (kept in sync by trigger), `lastSeenAt`, `deletedAt`. 1:1 to `TalentProfile` or `CompanyProfile`. |
| `RefreshToken` (sessions) | `tokenHash` unique, `family`, `expiresAt`, `revokedAt`, `replacedBy`, `clientKind`, `deviceId`, `appVersion`, `lastUsedAt`. |
| `PasswordResetToken`, `EmailVerificationToken` | hashed token, `expiresAt`, `usedAt`. |
| `Device` (devices) | per-member `deviceId` (unique together), `platform` ANDROID|IOS|WEB, `pushToken?` unique, `locale`, `revokedAt`. |
| `MemberConsent` (member_consents) | PK (member, `kind`, `version`): TERMS, PRIVACY, WHATSAPP_OPT_IN, MARKETING, GUARDIAN_CONSENT; `grantedAt`, `revokedAt`, ip, UA. |
| `AccountDeletionRequest` | PK `memberId`; `scheduledFor`, `cancelledAt`, `completedAt`. |
| `StaffRole` (staff_roles) | `name` unique, `sections[]`, `isSystem`. Members point here for custom staff roles. |
| `AdminInvite` (admin_invites) | `email`, `role`, `staffRoleId?`, `tokenHash`, `invitedBy`, `expiresAt`, `acceptedAt`, `revokedAt`. |
| `MemberIdentity` (member_identities) | Unique provider and subject, linked member, verified email and timestamps. Google identities are separate from refresh sessions. |

## Platform plumbing → [realtime-and-jobs](features/realtime-and-jobs.md), [catalog-and-config](features/catalog-and-config.md)

| Model | Purpose |
| --- | --- |
| `OutboxEvent` (outbox_events) | Transactional outbox: `aggregateType/Id`, `eventType`, `payload`, `publishedAt`, `attempts` (defaults to 0), `lastError` (nullable). Unpublished rows park after five failed attempts. |
| `AppConfig` (app_config) | key/value JSON runtime config + feature flags (maintenance etc.). |
| `IdempotencyKey` (idempotency_keys) | key, member, route, request hash, stored response, `expiresAt`. |
| `DailyMetric` (daily_metrics) | PK (day, metric, dimension); value; feeds admin analytics. |
| `MemberActivityDay` (member_activity_days) | PK (member, IST day, `ClientKind`); written by `SessionService.touch`; DAU/WAU/MAU and retention. Kept 400 days, deleted with the account. |
| `ErrorEvent` (error_events) | Server errors and failed jobs by `fingerprint`; scrubbed message, count, first/last seen, request id, resolved. Unseen entries expire after 90 days, except open parked-outbox incidents. |
| `AuditLog` (audit_logs) | Append-only: actor, `action`, entity, `before/after` JSON, reason, ip, UA, requestId. |

## Catalog / reference data → [catalog-and-config](features/catalog-and-config.md)

`Category` (code PK, `kind` TALENT|COMPANY, `track`), `Interest`, `Niche`, `Language`, `City` (int id, state, lat/lng), `SceneComfortOption`, `BodyType`, all with `labels` JSON `{en,te,hi}`, `sort`, `active`; `DisclosureText` (PK code+version, `body` JSON; ad/scene/guardian texts); `RateBenchmark` (category × follower tier × city → min/max paise); `PricingSetting` (key/value: `unlock_cost`, `refund_window_hours`, `signup_free_credits`, `featured_price_paise_per_day`, `gst_rate_bps`, `max_featured_days`, ...); `Banner` (image media, `placement` TALENT_HOME|COMPANY_HOME|COLLAB_FEED|CASTING_FEED|WEB_LANDING, `audience`, `locales[]`, schedule window).

## Media → [media-uploads](features/media-uploads.md)

`MediaAsset` (media_assets): `ownerMemberId`, `bucket`, `objectKey` unique, `kind` (PROFILE_PHOTO, CASTING_PHOTO, SAMPLE_REEL, SHOWREEL, AUDITION, KYC_DOC, SELFIE, VERIFICATION_DOC, LOGO, BANNER, LISTING_REF, INVOICE_PDF, DATA_EXPORT), `mime`, `sizeBytes`, dimensions/duration, `sha256`, `status`, multipart state, `variants` JSON, `failureReason`.

## Talent → [talent-profile](features/talent-profile.md), [verification-and-kyc](features/verification-and-kyc.md)

| Model | Key fields |
| --- | --- |
| `TalentProfile` (talent_profiles) | `memberId` unique, `handle` citext unique (public `/@handle`) + `handleChangedAt`, `displayName`, `stageName`, `gender`, `dob`, `cityId`, `bio`, `languageCodes[]`, `categoryCodes[]`, `interestCodes[]`, `profilePhotoMediaId`, `isMinor`, `visibility` (VISIBLE/HIDDEN_PENDING_CONSENT/HIDDEN_BY_ADMIN/HIDDEN_BY_USER), `kycStatus`, `followersTotal`, `primaryPlatform`, `minRatePaise`, `dayRatePaise`, `completeness`, guardian name/relationship, `version` (optimistic). Trigram GIN index on names. |
| `TalentCreatorDetails` | `nicheCodes[]`, `rateCard` JSON, `audienceNotes`, `sampleReelUrls[]`. |
| `SocialAccount` | unique (talent, platform INSTAGRAM|YOUTUBE|FACEBOOK); handle, followers, avgViews, engagementRate, `connection` OAUTH|MANUAL, encrypted tokens, sync status. |
| `TalentCastingDetails` | height, body type, screen age min/max, scene-comfort codes + confirmed flag, skills, day rate. |
| `TalentMedia` | PK (talent, media); `slot` CASTING_PHOTO|SAMPLE_REEL|SHOWREEL|PORTFOLIO, `position` (unique per slot). |
| `GuardianConsent` | `talentId` PK; guardian + child KYC ids, relationship proof media, consent text version, `status` PENDING|APPROVED|REJECTED. |
| `KycSubmission` (kyc_submissions) | `subject` SELF|GUARDIAN|CHILD, `docType` AADHAAR|PAN, `idLast4`, `idHash`, doc/selfie media ids, provider (`manual`), `status`, reviewer, `documentsPurgedAt` (retention job). |

Figma gap migrations add `TalentProfileLink`, open-to-opportunities, optional showreel URL and sample reel titles, rate-card update time, and verified OAuth stats. `KycSubmission.docType` also supports `BIRTH_CERTIFICATE`, `SCHOOL_ID` (for children with nullable `idLast4` and `idHash`), and `PASSPORT`. Dashboard PDF gap migration `20261214000100_dashboard_pdf_gaps` adds `SavedListing` (`saved_listings`), `ProfileViewDay` (`profile_view_days`), `TalentCastingDetails.baseCityId`, and `Application.availableFrom` / `Application.availableTo`.

## Company → [company-profile](features/company-profile.md), [verification-and-kyc](features/verification-and-kyc.md)

`CompanyProfile` (company_profiles): `memberId` unique, `handle` citext unique (public `/c/handle`) + `handleChangedAt`, `companyName`, representative, designation, `workEmail` (+ verified/freemail flags), `categoryCode`, `cityId`, website, logo media, about, `gstin`, billing state/address JSON, `verificationStatus` NOT_SUBMITTED|UNDER_REVIEW|VERIFIED|REJECTED, `signupCreditsGrantedAt`, `applicantDigestAt`, `version`. `ProfileHandle` (profile_handles): one namespace for talent and company handles. `handle` citext PK, `talentId?`/`companyId?` (ON DELETE SET NULL, CHECK at most one), `isCurrent`, `createdAt`, `retiredAt`; partial unique index = one current handle per owner. Rows are never deleted: retired handles redirect to the current one and are never reissued (migration `20261212000100_profile_handles`, which also backfilled handles). `CompanyVerification`: GSTIN, `documentMediaIds[]`, `status`, reviewer, `slaAlertedAt`, `documentsPurgedAt`.

- `CompanyMember` stores `companyId`, unique `memberId`, `role` (`OWNER`, `MEMBER`) and `status` (`ACTIVE`, `SEAT_LOCKED`, `REMOVED`). The migration backfills owners and a partial unique index enforces one owner per company.
- `CompanyInvite` stores the invitation hash, email, expiry, acceptance, and revocation. A partial unique index allows one open record per company and email. The invitation email outbox holds the link encrypted until delivery and retention cleanup.
- `CompanyRepresentativeId` stores optional representative ID review and private media references.

## Credits and billing → [credits-and-billing](features/credits-and-billing.md)

`Wallet` (PK `companyId`; `balance`, lifetime purchased/spent, `version`), `CreditLedger` (append-only; `delta`, `balanceAfter`, `reason`, ref type/id, actor, note), `CreditPack` (code, labels, credits, `pricePaise`, validity window), `Plan` (code, `audience`, `pricePaise`, `interval` MONTH|QUARTER|YEAR, `creditsPerPeriod`, `featuredListingsPerPeriod`), `Subscription` (status CREATED|ACTIVE|PAST_DUE|CANCELLED|EXPIRED, period, `cancelAtPeriodEnd`, `featuredRemaining`), `Order` (kind, itemRef, taxable/CGST/SGST/IGST/total paise, channel, status, provider, `idempotencyKey` unique, `billingSnapshot`), `Payment` (providerPaymentId unique, status, raw), `PaymentWebhookEvent` (eventId unique), `Invoice` (gap-free `invoiceNumber`, FY, GSTINs, place of supply, line items, PDF media), `InvoiceSequence` (PK series+FY), `CreditNote`.

## Listings and applications → [listings](features/listings.md), [applications-and-negotiation](features/applications-and-negotiation.md)

`Listing` (type, status, title, description, unique `slug`, category/language/city arrays, `isRemote`, platforms, compensation + budget/barter/affiliate/reimbursement fields, `deliverables` JSON, gender/age/follower/niche filters, `applyBy`, shoot dates, scene/content disclosure, `hasChildRoles`, `isFeatured`/`featuredUntil`, `rejectReason`, lifecycle timestamps, `acceptingApplications`, `version`), `ListingRole` (title, gender, age range, `isChildRole`, pay + `PayUnit` DAY|PROJECT, openings, audition flags/instructions), `ListingMedia`, `Application` (listing, role?, talent, company, `status`, `quotePaise`, `pitch`, `agreedPaise`, `profileSnapshot` JSON, ad/scene disclosure acceptance, `guardianNoticeAckAt`, audition video, stage timestamps, `declineReason`, `completedAt`), `ApplicationEvent` (append-only timeline, `ActorKind`), `Negotiation` (requested paise, reason, status PENDING|ACCEPTED|DECLINED; one pending per application), `AuditionVideo` (status UPLOADING|UPLOADED|FAILED|SUBMITTED|VIEWED, attempts, first viewed).

## Talent search → [feed-and-search](features/feed-and-search.md)

Listing gap migrations add project type, maximum followers, company ad disclosure, submission actor, promotion selection and expiry, and `ListingViewDay`. Applications record `reviewedAt`. `Invitation` tracks account-scoped offers, expiration, and the thread opened when the talent accepts. `PromotionProduct` stores fixed paid placements.

`Shortlist` (unique company+name), `ShortlistItem` (PK shortlist+talent, note, optional listing).

## Chat → [chat](features/chat.md)

`ChatThread` (unique company+talent+listing; both member ids, `unlockLedgerId`, `unlockedAt`, `refundDueAt`, `refundStatus` PENDING|NOT_DUE|REFUNDED, first company/talent message times, `contactsRevealedAt`, `status`, last message cache, `maskHitsTotal`, `contactFlaggedAt`, `encryption` NONE|MLS, `e2eeGroupId`, `e2eeEpoch`, `e2eeEnabledAt`), `ChatMessage` (bigint id, `kind` TEXT|SYSTEM|AGREED_TERMS|POST_LINK, `bodyMasked`, `bodyOriginalEnc`, `maskHits`, `moderation` CLEAN|FLAGGED|REVIEWED|REMOVED, `clientMsgId` unique per sender; encrypted rows: `ciphertext` bytes, `epoch`, `senderDeviceId`, empty `bodyMasked`), `ChatReadState` (PK thread+member; `lastReadMessageId`, `lastDeliveredMessageId` (monotonic), `unreadCount`, muted/archived), `AgreedTerms` (versioned; amount, deliverables, dates, `status` PROPOSED|CONFIRMED|SUPERSEDED), `OffensiveTerm` (term+language unique; `match` WORD|SUBSTRING|REGEX; `severity`). E2EE (ADR 0008): `E2eeDevice` (member + client `deviceId` unique, `platform`, public `credential`, `sessionFamily`, `revokedAt`), `E2eeKeyPackage` (one-time, `claimedAt`), `E2eeHandshake` (per target device: WELCOME|COMMIT, `epoch`, `payload`, `ackedAt`), `E2eeBackup` (member PK, passphrase-encrypted `blob`).

## Notifications → [notifications](features/notifications.md)

`Notification` (member, `type`, `params` JSON, `deepLink`, `dedupeKey` unique, `readAt`), `NotificationPreference` (PK member+channel PUSH|WHATSAPP|EMAIL+category), `NotificationDelivery` (unique notification+channel SOCKET|PUSH|WHATSAPP|EMAIL; status, attempts, cost).

## Safety → [safety-and-moderation](features/safety-and-moderation.md)

`SupportThread` and `SupportMessage` store platform support and account appeals, with per-side unread state, assignment, and resolution. Staff alerts have preferences and scheduled summary state in the platform configuration.

`Report` (source, target type MEMBER|LISTING|MESSAGE|THREAD + id, reason, details, `evidenceEnc` (reporter-decrypted E2EE messages, field-encrypted), `priority`, `status`, `assignedTo`, `resolution`, note), `Block` (PK blocker+blocked), `ModerationAction` (DISMISS|WARN|SUSPEND|BLOCK|REACTIVATE|REMOVE_LISTING|REMOVE_MESSAGE; actor, target, reason, expiry).

## Auth security (migration `20261210000100_auth_security`, only adds)
- `MfaMethod` enum (`EMAIL`, `TOTP`). `Member`: `mfa_method`, `auth_version` (raised by every 2FA or email change; kills challenges, setups and codes in flight), `mfa_failed_count`, `mfa_lock_level`, `mfa_locked_until`; CHECK `mfa_failed_count >= 0 AND mfa_lock_level BETWEEN 0 AND 3`. Existing authenticator accounts are backfilled to `TOTP`; read the method with `mfaMethodOf` because old code sets none.
- `MfaRecoveryCode` (`mfa_recovery_codes`): one row per code, `code_hash` unique (`hmac(memberId|code, "mfa-recovery")`), `used_at`. Cascades with the member.
- `AuthEvent` (`auth_events`): `type`, `member_id` (no foreign key), `identifier_hash`, `role`, `client_kind`, `ip`, `user_agent`, `request_id`, `detail`, `created_at` (BRIN). A trigger refuses UPDATE and DELETE of rows newer than 180 days; `auth.purge` deletes older rows in batches.
- `AppConfig` key `security_policy` (`superAdminMfaRequired`), separate from `feature_flags`.

Member also has `chatActivityVisible` (nullable; null = default, off for minors). Migrations `20261211000100_chat_receipts` and `20261211000200_chat_e2ee` are additive.
