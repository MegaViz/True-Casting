"use client";

/**
 * Web sign-up (Figma "Create account"), the same flow and rules as the mobile
 * app: choose a role, then set up access with the mobile number and a
 * one-time code (companies also give their name and official work email).
 * Talent continue to profile setup (/home/onboarding); companies continue
 * here with company details and business proof. Every account is approved by
 * an admin after the document review.
 */
import type { CountryCode } from "libphonenumber-js";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { MfaChallenge as MfaChallengeStep } from "@/app/(app)/auth/components/mfa-challenge";
import { PhoneInput } from "@/app/(app)/auth/components/phone-input";
import { validatePhone } from "@/app/(app)/auth/utils/phone";
import {
  consentVersions,
  DEV_OTP_CODE,
  normalizePhone,
} from "@/app/(app)/auth/utils/phone-otp";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { GoogleButton } from "@/components/common/auth/google-button";
import { OnboardingLayout } from "@/components/common/auth/onboarding-layout";
import { OtpInput } from "@/components/common/auth/otp-input";
import {
  BusinessProofStep,
  CompanyDetailsStep,
} from "@/components/common/onboarding/company-setup-steps";
import {
  CompanyPreferencesStep,
  CompanyWorkStep,
} from "@/components/common/onboarding/company-work-steps";
import { Field } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowRight,
  Briefcase,
  Check,
  ShieldCheck,
  Sparkles,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormSkeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import type { RegisterDraftSave } from "@/hooks/use-draft-save";
import {
  errorMessage,
  hasCode,
  isApiError,
  retryAfterOf,
} from "@/lib/api/errors";
import type { AccountType, MfaChallenge, PublicMember } from "@/lib/api/types";
import {
  companyNeedsOnboarding,
  homeFor,
  isStaffMember,
} from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { getDeviceId } from "@/lib/bff-api-client";
import { cn, emailFieldError, isValidEmail } from "@/lib/utils";
import { authRequests, isMfaChallenge } from "@/services/auth";
import { useCompany } from "@/services/company";

type Stage =
  | "role"
  | "access"
  | "company"
  | "work"
  | "preferences"
  | "verification";
type WizardStage = "company" | "work" | "preferences" | "verification";

const COMPANY_STEPS = [
  { id: "access", label: "Your access" },
  { id: "company", label: "Company details" },
  { id: "work", label: "Your work" },
  { id: "preferences", label: "Preferences" },
  { id: "verification", label: "Business verification" },
] as const;

const WIZARD_STEPS = [
  { id: "company", label: "Company details" },
  { id: "work", label: "Your work" },
  { id: "preferences", label: "Preferences" },
  { id: "verification", label: "Business verification" },
] as const;

const ROLES: {
  id: string;
  type: AccountType;
  title: string;
  body: string;
  note: string;
  icon: typeof Sparkles;
  tint: string;
}[] = [
  {
    id: "TALENT",
    type: "TALENT",
    title: "Influencer or casting talent",
    body: "Creators, actors, models, anchors, dancers, voice artists and performers.",
    note: "Creator & casting profile",
    icon: Sparkles,
    tint: "bg-brand/10 text-brand",
  },
  {
    id: "COMPANY",
    type: "COMPANY",
    title: "Company or agency",
    body: "Brands, casting directors, production houses and talent agencies.",
    note: "Post, shortlist & hire",
    icon: Briefcase,
    tint: "bg-accent/10 text-accent-text",
  },
];

function TrustNote() {
  return (
    <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
      <Check className="h-3.5 w-3.5" aria-hidden />
      <span>
        Your information is encrypted and used only for account verification.
      </span>
    </div>
  );
}

function RoleChoice({ onChoose }: { onChoose: (type: AccountType) => void }) {
  return (
    <>
      <AuthHeader
        eyebrow="Create account"
        title="How will you use True Casting?"
        subtitle="Select your role. Admin access is provisioned separately."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {ROLES.map((role) => (
          <button
            key={role.id}
            type="button"
            onClick={() => onChoose(role.type)}
            className="group flex h-full flex-col rounded-2xl border border-border/90 bg-card p-5 sm:p-6 text-left transition-colors duration-150 hover:border-brand/60 hover:bg-surface-raised/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl",
                role.tint,
              )}
            >
              <role.icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
              {role.title}
            </span>
            <span className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">
              {role.body}
            </span>
            <span className="mt-5 flex items-center justify-between gap-2 border-t border-border/60 pt-3.5 text-sm font-medium text-brand">
              <span>{role.note}</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                aria-hidden
              />
            </span>
          </button>
        ))}
      </div>
      <p className="mt-6 text-center text-xs font-medium tracking-wide text-muted-foreground">
        12K+ talent · 1,800+ brands · Verified profiles
      </p>
    </>
  );
}

/** First problem with the access form, in the order the fields appear. */
function accessProblem(form: {
  company: boolean;
  name: string;
  email: string;
  country: CountryCode;
  phone: string;
  codeSent: boolean;
  code: string;
  agreed: boolean;
}): string | null {
  if (form.company && form.name.trim().length < 2) return "Enter your name.";
  if (form.company && !isValidEmail(form.email.trim()))
    return "Enter a valid official work email.";
  if (!form.company && form.email.trim() && !isValidEmail(form.email.trim()))
    return "Enter a valid email address.";
  const phoneProblem = validatePhone(form.phone, form.country);
  if (phoneProblem) return phoneProblem;
  if (!form.codeSent) return "Send the code to your mobile number first.";
  if (!/^\d{6}$/.test(form.code)) return "Enter all 6 digits to continue.";
  if (!form.agreed)
    return "Please accept the Terms & Conditions and Privacy Policy.";
  return null;
}

function AccessStep({
  accountType,
  onBack,
  onVerified,
}: {
  accountType: AccountType;
  onBack: () => void;
  onVerified: (
    access: { representativeName: string; workEmail: string },
    member: PublicMember,
  ) => void;
}) {
  const id = useId();
  const { applySession } = useAuth();
  // A known number or Google account signs in here; 2FA then asks for the second step.
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const company = accountType === "COMPANY";
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [country, setCountry] = useState<CountryCode>("IN");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Google replaces only the phone step: terms first, and companies still give name and work email.
  const googleReady =
    agreed &&
    (!company ||
      (name.trim().length >= 2 && !emailFieldError(email, { required: true })));
  const nameError =
    company && (nameTouched || name.length > 0) && name.trim().length < 2
      ? "Enter your full name (at least 2 characters)."
      : undefined;
  const emailError = company
    ? emailFieldError(email, {
        required: emailTouched,
        label: "official work email",
      })
    : email.trim()
      ? emailFieldError(email, { label: "email address" })
      : undefined;

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async () => {
    setError(null);
    setNotice(null);
    setAlreadyRegistered(false);
    setPhoneError(null);
    setEmailTouched(true);
    if (company && !isValidEmail(email.trim())) {
      return;
    }
    if (!company && email.trim() && !isValidEmail(email.trim())) {
      return;
    }
    const problem = validatePhone(phone, country);
    if (problem) return setPhoneError(problem);
    setSending(true);
    try {
      const result = await authRequests.requestOtp(
        normalizePhone(phone, country),
        getDeviceId(),
      );
      setNotice(
        codeSent
          ? "A new code was sent to your mobile number."
          : "Code sent to your mobile number.",
      );
      setCodeSent(true);
      setCode("");
      setResendIn(result.resendAfter || 30);
      if (DEV_OTP_CODE) setCode(DEV_OTP_CODE);
    } catch (e) {
      if (hasCode(e, "RATE_LIMITED") && isApiError(e)) {
        const wait = retryAfterOf(e);
        setError(
          wait > 60
            ? `Too many codes were requested. Try again in ${Math.ceil(wait / 60)} minutes.`
            : `A code was just sent. You can request another in ${wait || 30} seconds.`,
        );
        // Keep the button locked for the real wait so a retry never looks ignored.
        setResendIn(wait || 30);
      } else setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const verify = async () => {
    setPhoneError(null);
    setAlreadyRegistered(false);
    const problem = accessProblem({
      company,
      name,
      email,
      country,
      phone,
      codeSent,
      code,
      agreed,
    });
    setError(problem);
    if (problem) return;
    setVerifying(true);
    try {
      const result = await authRequests.verifyOtp({
        phone: normalizePhone(phone, country),
        code,
        deviceId: getDeviceId(),
        accountType,
        intent: "SIGNUP",
        name: name.trim() || undefined,
        workEmail: company ? email.trim().toLowerCase() : undefined,
        consents: await consentVersions(),
      });
      if (isMfaChallenge(result)) {
        setChallenge(result);
        setVerifying(false);
        return;
      }
      const member = applySession(result);
      onVerified(
        {
          representativeName: name.trim(),
          workEmail: email.trim().toLowerCase(),
        },
        member,
      );
    } catch (e) {
      if (hasCode(e, "ALREADY_REGISTERED", "ACCOUNT_TYPE_MISMATCH")) {
        setAlreadyRegistered(true);
        setError(
          hasCode(e, "ACCOUNT_TYPE_MISMATCH")
            ? "This number is already registered with the other account type."
            : "This mobile number is already registered.",
        );
      } else {
        setError(errorMessage(e));
      }
      setVerifying(false);
    }
  };

  if (challenge)
    return (
      <MfaChallengeStep
        challenge={challenge}
        onCancel={() => setChallenge(null)}
        onVerified={(member) =>
          onVerified(
            {
              representativeName: name.trim(),
              workEmail: email.trim().toLowerCase(),
            },
            member,
          )
        }
      />
    );

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void verify();
      }}
    >
      <Field
        id={`${id}-name`}
        label={company ? "Name" : "Full name"}
        error={nameError}
        required={company}
      >
        <Input
          id={`${id}-name`}
          autoComplete="name"
          placeholder={company ? "Enter your name" : "Your full name"}
          maxLength={120}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onBlur={() => setNameTouched(true)}
        />
      </Field>
      <Field
        id={`${id}-email`}
        label={company ? "Official work email" : "Email address"}
        error={emailError}
        required={company}
      >
        <Input
          id={`${id}-email`}
          type="email"
          autoComplete="email"
          placeholder={company ? "you@company.com" : "you@example.com"}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          onBlur={() => setEmailTouched(true)}
        />
      </Field>
      <Field id={`${id}-phone`} label="Mobile number" required>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <PhoneInput
              id={`${id}-phone`}
              country={country}
              onCountryChange={(nextCountry) => {
                if (nextCountry === country) return;
                setCountry(nextCountry);
                setPhoneError(null);
                setError(null);
                setAlreadyRegistered(false);
                setCodeSent(false);
                setNotice(null);
                setCode("");
                setResendIn(0);
              }}
              value={phone}
              onChange={(digits) => {
                setError(null);
                setAlreadyRegistered(false);
                if (digits !== phone) {
                  setPhone(digits);
                  setCodeSent(false);
                  setNotice(null);
                  setCode("");
                  setResendIn(0);
                }
                if (digits.length === 0) {
                  setPhoneError(null);
                } else if (
                  (country === "IN" && digits.length >= 10) ||
                  (country !== "IN" && digits.length >= 7)
                ) {
                  setPhoneError(validatePhone(digits, country));
                } else {
                  setPhoneError(null);
                }
              }}
              onBlur={() => {
                if (phone.length > 0) {
                  setPhoneError(validatePhone(phone, country));
                }
              }}
              error={phoneError}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            loading={sending}
            disabled={resendIn > 0}
            onClick={() => void sendCode()}
            className="shrink-0"
          >
            {resendIn > 0
              ? `${codeSent ? "Resend in" : "Wait"} ${resendIn >= 90 ? `${Math.ceil(resendIn / 60)} min` : `${resendIn}s`}`
              : codeSent
                ? "Resend code"
                : "Send code"}
          </Button>
        </div>
      </Field>
      {notice && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {codeSent && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">
            OTP verification
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          </p>
          <OtpInput
            value={code}
            onChange={(nextCode) => {
              setCode(nextCode);
              setError(null);
            }}
          />
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            Never share this code. True Casting will never call to ask for it.
          </p>
        </div>
      )}
      <div className="flex items-start gap-2">
        <Checkbox
          id={`${id}-terms`}
          checked={agreed}
          onCheckedChange={(v) => {
            setAgreed(v === true);
            setError(null);
          }}
        />
        <Label htmlFor={`${id}-terms`} className="text-sm font-normal" required>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="underline">
            Privacy Policy
          </Link>
          .
        </Label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
          {alreadyRegistered && (
            <>
              {" "}
              <Link
                href="/auth/sign-in"
                className="font-semibold underline underline-offset-2"
              >
                Sign in instead
              </Link>
              .
            </>
          )}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" size="lg" loading={verifying}>
          Continue <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      <GoogleButton
        text="signup_with"
        disabled={!googleReady}
        disabledReason={
          !agreed
            ? "Accept the terms first."
            : company
              ? "Enter your name and work email first."
              : undefined
        }
        onCredential={async (idToken) => {
          setError(null);
          setVerifying(true);
          try {
            const result = await authRequests.google({
              idToken,
              deviceId: getDeviceId(),
              accountType,
              name: name.trim() || undefined,
              workEmail: company ? email.trim().toLowerCase() : undefined,
              consents: await consentVersions(),
            });
            if (isMfaChallenge(result)) {
              setChallenge(result);
              setVerifying(false);
              return;
            }
            const member = applySession(result);
            onVerified(
              {
                representativeName: name.trim(),
                workEmail: email.trim().toLowerCase(),
              },
              member,
            );
          } catch (e) {
            setError(errorMessage(e));
            setVerifying(false);
          }
        }}
      />
    </form>
  );
}

function CompanySetup({
  stage,
  access,
  onStage,
  onDone,
  registerSaveDraft,
}: {
  stage: WizardStage;
  access?: { representativeName: string; workEmail: string };
  onStage: (stage: WizardStage) => void;
  onDone: () => void;
  registerSaveDraft: RegisterDraftSave;
}) {
  const company = useCompany();
  if (!company.data) return <FormSkeleton rows={4} />;
  if (stage === "company")
    return (
      <CompanyDetailsStep
        company={company.data}
        initialDetails={access}
        onSaved={() => onStage("work")}
        registerSaveDraft={registerSaveDraft}
      />
    );
  if (stage === "work")
    return (
      <CompanyWorkStep
        company={company.data}
        onSaved={() => onStage("preferences")}
        registerSaveDraft={registerSaveDraft}
      />
    );
  if (stage === "preferences")
    return (
      <CompanyPreferencesStep
        company={company.data}
        onSaved={() => onStage("verification")}
        registerSaveDraft={registerSaveDraft}
      />
    );
  return (
    <BusinessProofStep
      onBack={() => onStage("preferences")}
      onDone={onDone}
      registerSaveDraft={registerSaveDraft}
    />
  );
}

const HEADERS: Record<
  Exclude<Stage, "role">,
  { title: string; subtitle: string }
> = {
  access: {
    title: "Let's set up your access",
    subtitle: "Mobile OTP creates one secure account for the app and the web.",
  },
  company: {
    title: "Tell us about your company",
    subtitle:
      "Use official details so talent can see who is behind each opportunity.",
  },
  work: {
    title: "Your work",
    subtitle:
      "Tell talent who you are and what kind of creative work you produce.",
  },
  preferences: {
    title: "Preferences",
    subtitle: "Tell us where and how you like to hire.",
  },
  verification: {
    title: "Verify your business",
    subtitle:
      "Verification protects talent and gives your opportunities a trusted-company badge.",
  },
};

function SignUpFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedRole = params.get("role")?.toLowerCase();
  const initialAccountType: AccountType | null =
    requestedRole === "company"
      ? "COMPANY"
      : requestedRole === "talent"
        ? "TALENT"
        : null;
  const { user, loading } = useAuth();
  const [stage, setStage] = useState<Stage>(
    initialAccountType ? "access" : "role",
  );
  const [accountType, setAccountType] = useState<AccountType | null>(
    initialAccountType,
  );
  const [access, setAccess] = useState<{
    representativeName: string;
    workEmail: string;
  }>();
  const [savingLater, setSavingLater] = useState(false);
  const saveDraftRef = useRef<(() => Promise<void>) | null>(null);
  const registerSaveDraft = useCallback((fn: (() => Promise<void>) | null) => {
    saveDraftRef.current = fn;
  }, []);

  // Already signed in (e.g. reopened the page): continue where the account is.
  // Staff sessions never forward: the admin panel is a separate sign-in.
  useEffect(() => {
    if (
      loading ||
      !user ||
      isStaffMember(user) ||
      (stage !== "role" && stage !== "access")
    )
      return;
    router.replace(homeFor(user) as Route);
  }, [loading, user, stage, router]);

  const isCompany = accountType === "COMPANY";
  const stepIndex = COMPANY_STEPS.findIndex((s) => s.id === stage);

  // Only the access step uses the split-screen shell; later steps are the setup wizard.
  if (stage !== "role" && stage !== "access")
    return (
      <OnboardingLayout
        steps={COMPANY_STEPS}
        current={stage}
        headerAction={
          <Button
            variant="ghost"
            size="sm"
            loading={savingLater}
            onClick={async () => {
              setSavingLater(true);
              try {
                await saveDraftRef.current?.();
              } finally {
                router.replace("/company" as Route);
              }
            }}
          >
            Save &amp; finish later
          </Button>
        }
        onBack={() =>
          setStage(
            WIZARD_STEPS[WIZARD_STEPS.findIndex((s) => s.id === stage) - 1]
              ?.id ?? "access",
          )
        }
      >
        <div className="space-y-5">
          <AuthHeader
            eyebrow="Set up your workspace"
            title={HEADERS[stage].title}
            subtitle={HEADERS[stage].subtitle}
          />
          <CompanySetup
            stage={stage}
            access={access}
            onStage={setStage}
            onDone={() => router.replace("/company" as Route)}
            registerSaveDraft={registerSaveDraft}
          />
        </div>
      </OnboardingLayout>
    );

  return (
    <AuthLayout
      showSignInLink={stage === "role" || stage === "access"}
      wide={stage === "role"}
    >
      <div className="mx-auto w-full">
        {stage === "role" ? (
          <RoleChoice
            onChoose={(type) => {
              setAccountType(type);
              setStage("access");
            }}
          />
        ) : (
          <>
            {isCompany && (
              <div className="mb-6">
                <Stepper steps={COMPANY_STEPS} current={stage} />
              </div>
            )}
            <AuthHeader
              eyebrow={
                isCompany
                  ? `Step ${stepIndex + 1} of ${COMPANY_STEPS.length}`
                  : "Influencer or casting talent"
              }
              title={HEADERS[stage].title}
              subtitle={HEADERS[stage].subtitle}
            />
            {stage === "access" && accountType && (
              <AccessStep
                accountType={accountType}
                onBack={() => setStage("role")}
                onVerified={(value, member) => {
                  setAccess(value);
                  // Talent continue to profile setup; a returning account
                  // that already finished goes to its home.
                  if (!isCompany || !companyNeedsOnboarding(member)) {
                    router.replace(homeFor(member) as Route);
                    return;
                  }
                  setStage("company");
                }}
              />
            )}
          </>
        )}
        <TrustNote />
      </div>
    </AuthLayout>
  );
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpFlow />
    </Suspense>
  );
}
