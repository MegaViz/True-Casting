/**
 * Integration adapter contracts (docs/plans/PHASE_1_BACKEND.md §1.3).
 * Business code injects these tokens and never imports an adapter directly;
 * AdaptersModule picks the implementation from the environment.
 */
export const OTP_SENDER = Symbol("OTP_SENDER");
export const PUSH_SENDER = Symbol("PUSH_SENDER");
export const WHATSAPP_SENDER = Symbol("WHATSAPP_SENDER");
export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");
export const KYC_VERIFIER = Symbol("KYC_VERIFIER");
export const IDENTITY_VALIDATOR = Symbol("IDENTITY_VALIDATOR");
export const SOCIAL_STATS_PROVIDER = Symbol("SOCIAL_STATS_PROVIDER");
export const CAPTCHA_VERIFIER = Symbol("CAPTCHA_VERIFIER");

export const GOOGLE_VERIFIER = Symbol("GOOGLE_VERIFIER");
export const SOCIAL_CONNECTORS = Symbol("SOCIAL_CONNECTORS");

export interface GoogleProfile {
  subject: string;
  /** Verified by Google. */
  email: string;
  firstName: string;
  lastName: string;
}

export interface GoogleVerifier {
  readonly enabled: boolean;
  /** Public id the web and mobile sign-in SDKs are configured with. */
  readonly webClientId: string | null;
  /** Null for every invalid token, without a reason. */
  verify(idToken: string): Promise<GoogleProfile | null>;
}

export interface SocialTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
}

export interface SocialStats {
  externalId: string;
  handle: string;
  profileUrl: string | null;
  followers: number;
  avgViews: number | null;
  engagementRate: number | null;
}

export interface SocialConnector {
  authorizeUrl(
    state: string,
    codeChallenge: string,
    redirectUri: string,
  ): string;
  exchange(
    code: string,
    codeVerifier: string,
    redirectUri: string,
  ): Promise<SocialTokens>;
  fetchStats(tokens: SocialTokens): Promise<SocialStats>;
  refresh(tokens: SocialTokens): Promise<SocialTokens>;
  revoke(tokens: SocialTokens): Promise<void>;
}

/** The member withdrew access at the platform. */
export class SocialRevokedError extends Error {}

export type SocialConnectors = Partial<
  Record<"INSTAGRAM" | "YOUTUBE" | "FACEBOOK", SocialConnector>
>;

export interface OtpSender {
  readonly provider: string;
  send(
    phoneE164: string,
    code: string,
    locale: string,
  ): Promise<{ providerMessageId?: string }>;
}

export interface OutboundMessage {
  title: string;
  body: string;
  deepLink?: string;
}

export interface DeliveryResult {
  status: "SENT" | "SKIPPED" | "FAILED";
  providerMessageId?: string;
  error?: string;
}

export interface PushSender {
  readonly provider: string;
  send(
    devices: PushDevice[],
    message: OutboundMessage,
  ): Promise<DeliveryResult & { invalidTokens: string[] }>;
}

export interface PushDevice {
  token: string;
  platform: "ANDROID" | "IOS";
}

export interface WhatsAppSender {
  readonly provider: string;
  send(
    phoneE164: string,
    template: string,
    locale: string,
    params: Record<string, unknown>,
  ): Promise<DeliveryResult>;
}

export interface CheckoutOrder {
  orderId: string;
  amountPaise: bigint;
  description: string;
}

export interface CheckoutSession {
  providerOrderId: string;
  /** Opaque payload the client needs (checkout URL, gateway keys, ...). */
  checkout: Record<string, unknown>;
}

export type PlanBillingInterval = "MONTH" | "QUARTER" | "YEAR";

interface PaymentEventBase {
  eventId: string;
  raw: Record<string, unknown>;
}

export type PaymentEvent = PaymentEventBase &
  (
    | {
        kind: "payment";
        type: "payment.captured" | "payment.failed";
        providerOrderId: string | null;
        providerPaymentId: string;
        amountPaise: bigint;
        method?: string;
      }
    | {
        kind: "refund";
        type: "refund.processed";
        providerOrderId: string | null;
        providerPaymentId: string;
        amountPaise: bigint;
      }
    | {
        kind: "subscription";
        type:
          | "subscription.charged"
          | "subscription.pending"
          | "subscription.halted"
          | "subscription.ended";
        providerSubscriptionId: string;
        providerPaymentId: string | null;
        amountPaise: bigint | null;
      }
    /** Anything the business does not act on; stored and acknowledged. */
    | { kind: "ignored"; type: string }
  );

export type OrderPaymentState =
  | {
      status: "PAID";
      providerPaymentId: string;
      amountPaise: bigint;
      method?: string;
    }
  | { status: "FAILED" | "PENDING" };

export interface PaymentProvider {
  readonly provider: string;
  /** False for the `disabled` adapter: purchases are switched off. */
  readonly enabled: boolean;
  createOrder(order: CheckoutOrder): Promise<CheckoutSession>;
  /** Creates the provider-side plan for a GST-inclusive amount. */
  ensurePlan(input: {
    code: string;
    label: string;
    amountPaise: bigint;
    interval: PlanBillingInterval;
  }): Promise<{ providerPlanId: string }>;
  createSubscription(input: {
    subscriptionId: string;
    providerPlanId: string;
    interval: PlanBillingInterval;
  }): Promise<{
    providerSubscriptionId: string;
    checkout: Record<string, unknown>;
  }>;
  cancelSubscription(
    providerSubscriptionId: string,
    atPeriodEnd: boolean,
  ): Promise<void>;
  /** Verifies the signature over the exact raw request body. */
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean;
  parseEvent(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): PaymentEvent;
  refund(
    providerPaymentId: string,
    amountPaise: bigint,
  ): Promise<{ providerRefundId: string }>;
  /** Provider-side state of an order, for reconciliation (null when unknown). */
  fetchOrderPayment(providerOrderId: string): Promise<OrderPaymentState | null>;
}

export interface KycCheckInput {
  submissionId: string;
  docType: "AADHAAR" | "PAN" | "PASSPORT" | "BIRTH_CERTIFICATE" | "SCHOOL_ID";
  subject: "SELF" | "GUARDIAN" | "CHILD";
}

export interface KycVerifier {
  readonly provider: string;
  /** Manual adapter: always routes to the admin review queue. */
  submit(input: KycCheckInput): Promise<{
    status: "MANUAL_REVIEW" | "APPROVED" | "REJECTED";
    providerRef?: string;
  }>;
}

export interface IdentityFormatValidator {
  isValidGstin(gstin: string): boolean;
  isValidPan(pan: string): boolean;
  isValidAadhaar(aadhaar: string): boolean;
  isValidPassport(passport: string): boolean;
  /** Two-digit state code embedded in a valid GSTIN. */
  gstinStateCode(gstin: string): string;
}

export interface SocialStatsProvider {
  readonly provider: string;
  /** Badge shown with the stats: "self_reported" for manual entries. */
  readonly badge: "self_reported" | "verified";
}

export interface CaptchaVerifier {
  readonly provider: string;
  verify(token: string | undefined, ip: string | undefined): Promise<boolean>;
}
