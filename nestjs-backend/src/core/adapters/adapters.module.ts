/**
 * Selects integration adapters from the environment. Unsafe choices are
 * refused in production by env.validation.ts before this module loads.
 */
import { Global, Module } from "@nestjs/common";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import { createGoogleVerifier } from "../../integrations/google-identity";
import { createLocalIdentityValidator } from "../../integrations/identity-local";
import {
  createManualKycVerifier,
  createManualSocialStats,
} from "../../integrations/kyc-manual";
import {
  createNoopCaptchaVerifier,
  createNoopPushSender,
  createNoopWhatsAppSender,
} from "../../integrations/noop-channels";
import { createConsoleOtpSender } from "../../integrations/otp-console";
import { createDisabledPayments } from "../../integrations/payments-disabled";
import { createFakePayments } from "../../integrations/payments-fake";
import { createRazorpay } from "../../integrations/payments-razorpay";
import { createPushSender } from "../../integrations/push-fcm-apns";
import { createMetaConnector } from "../../integrations/social-meta";
import { createYouTubeConnector } from "../../integrations/social-youtube";
import { createB2Storage } from "../../integrations/storage-b2";
import { createMemoryStorage } from "../../integrations/storage-memory";
import { createCloudWhatsApp } from "../../integrations/whatsapp-cloud";
import {
  STORAGE_ADAPTER,
  type StorageAdapter,
} from "../storage/storage.interface";
import {
  CAPTCHA_VERIFIER,
  GOOGLE_VERIFIER,
  IDENTITY_VALIDATOR,
  KYC_VERIFIER,
  OTP_SENDER,
  PAYMENT_PROVIDER,
  PUSH_SENDER,
  SOCIAL_CONNECTORS,
  SOCIAL_STATS_PROVIDER,
  type SocialConnectors,
  WHATSAPP_SENDER,
} from "./adapters";

function socialConnectors(): SocialConnectors {
  if (envConfig.SOCIAL_PROVIDER !== "oauth") return {};
  const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } = envConfig;
  const { META_APP_ID, META_APP_SECRET, META_GRAPH_VERSION } = envConfig;
  const meta = (platform: "INSTAGRAM" | "FACEBOOK") =>
    META_APP_ID && META_APP_SECRET
      ? createMetaConnector({
          platform,
          appId: META_APP_ID,
          appSecret: META_APP_SECRET,
          version: META_GRAPH_VERSION,
        })
      : undefined;
  return {
    YOUTUBE:
      YOUTUBE_CLIENT_ID && YOUTUBE_CLIENT_SECRET
        ? createYouTubeConnector({
            clientId: YOUTUBE_CLIENT_ID,
            clientSecret: YOUTUBE_CLIENT_SECRET,
          })
        : undefined,
    INSTAGRAM: meta("INSTAGRAM"),
    FACEBOOK: meta("FACEBOOK"),
  };
}

function storageAdapter(): StorageAdapter {
  if (envConfig.STORAGE_PROVIDER === "memory") return createMemoryStorage();
  const { B2_ENDPOINT, B2_REGION, B2_KEY_ID, B2_APPLICATION_KEY } = envConfig;
  if (!B2_ENDPOINT || !B2_REGION || !B2_KEY_ID || !B2_APPLICATION_KEY) {
    throw new Error(
      "STORAGE_PROVIDER=b2 needs B2_ENDPOINT, B2_REGION, B2_KEY_ID and B2_APPLICATION_KEY",
    );
  }
  return createB2Storage({
    endpoint: B2_ENDPOINT,
    region: B2_REGION,
    keyId: B2_KEY_ID,
    applicationKey: B2_APPLICATION_KEY,
  });
}

function pushAdapter() {
  if (envConfig.PUSH_PROVIDER !== "fcm") return createNoopPushSender();
  const {
    FCM_PROJECT_ID,
    FCM_CLIENT_EMAIL,
    FCM_PRIVATE_KEY,
    APNS_KEY_ID,
    APNS_TEAM_ID,
    APNS_PRIVATE_KEY,
    APNS_BUNDLE_ID,
    APNS_PRODUCTION,
  } = envConfig;
  const ios =
    APNS_KEY_ID && APNS_TEAM_ID && APNS_PRIVATE_KEY && APNS_BUNDLE_ID
      ? {
          keyId: APNS_KEY_ID,
          teamId: APNS_TEAM_ID,
          key: APNS_PRIVATE_KEY,
          bundleId: APNS_BUNDLE_ID,
          production: APNS_PRODUCTION,
        }
      : undefined;
  return createPushSender(
    {
      project: FCM_PROJECT_ID as string,
      email: FCM_CLIENT_EMAIL as string,
      key: FCM_PRIVATE_KEY as string,
    },
    ios,
  );
}

@Global()
@Module({
  providers: [
    { provide: STORAGE_ADAPTER, useFactory: storageAdapter },
    { provide: OTP_SENDER, useFactory: createConsoleOtpSender },
    { provide: PUSH_SENDER, useFactory: pushAdapter },
    {
      provide: WHATSAPP_SENDER,
      useFactory: () =>
        envConfig.WHATSAPP_PROVIDER === "cloud"
          ? createCloudWhatsApp({
              phoneNumberId: envConfig.WHATSAPP_PHONE_NUMBER_ID as string,
              accessToken: envConfig.WHATSAPP_ACCESS_TOKEN as string,
              version: envConfig.META_GRAPH_VERSION,
            })
          : createNoopWhatsAppSender(),
    },
    { provide: CAPTCHA_VERIFIER, useFactory: createNoopCaptchaVerifier },
    { provide: KYC_VERIFIER, useFactory: createManualKycVerifier },
    { provide: SOCIAL_STATS_PROVIDER, useFactory: createManualSocialStats },
    { provide: IDENTITY_VALIDATOR, useFactory: createLocalIdentityValidator },
    {
      provide: GOOGLE_VERIFIER,
      useFactory: () => createGoogleVerifier(envConfig.GOOGLE_CLIENT_IDS),
    },
    { provide: SOCIAL_CONNECTORS, useFactory: socialConnectors },
    {
      provide: PAYMENT_PROVIDER,
      useFactory: () => {
        if (envConfig.PAYMENTS_PROVIDER === "razorpay")
          return createRazorpay({
            keyId: envConfig.RAZORPAY_KEY_ID as string,
            keySecret: envConfig.RAZORPAY_KEY_SECRET as string,
            webhookSecret: envConfig.RAZORPAY_WEBHOOK_SECRET as string,
          });
        return envConfig.PAYMENTS_PROVIDER === "fake"
          ? createFakePayments({
              secret: envConfig.PAYMENTS_WEBHOOK_SECRET,
              publicBaseUrl: envConfig.BACKEND_URL ?? project.url,
            })
          : createDisabledPayments();
      },
    },
  ],
  exports: [
    STORAGE_ADAPTER,
    OTP_SENDER,
    PUSH_SENDER,
    WHATSAPP_SENDER,
    CAPTCHA_VERIFIER,
    KYC_VERIFIER,
    SOCIAL_STATS_PROVIDER,
    IDENTITY_VALIDATOR,
    PAYMENT_PROVIDER,
    GOOGLE_VERIFIER,
    SOCIAL_CONNECTORS,
  ],
})
export class AdaptersModule {}
