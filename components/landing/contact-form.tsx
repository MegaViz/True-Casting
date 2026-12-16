"use client";

/**
 * Contact form client module (§11.5):
 * Supports Name, Email, Role ("I am a"), Topic (prefilled via ?topic=), Message,
 * Privacy Policy consent checkbox, and posts to /api/v1/public/contact (emailed to support).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckCircle2, Send } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { project } from "@/config/project";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { showSuccessToast } from "@/lib/shared/toast/toast-api";
import type { ContactTopic } from "@/lib/api/types";
import { emailFieldError } from "@/lib/utils";

const ROLES = ["Talent", "Guardian", "Company", "Press", "Other"] as const;
const TOPICS = ["Help", "Partnership", "Pricing", "Safety", "Other"] as const;

type RoleOption = (typeof ROLES)[number];
type TopicOption = (typeof TOPICS)[number];

function mapQueryTopic(raw: string | null): TopicOption {
  switch (raw?.toLowerCase()) {
    case "help":
      return "Help";
    case "partnership":
      return "Partnership";
    case "pricing":
      return "Pricing";
    case "safety":
      return "Safety";
    default:
      return "Help";
  }
}

export function ContactForm() {
  const searchParams = useSearchParams();
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [role, setRole] = useState<RoleOption>("Talent");
  const [topic, setTopic] = useState<TopicOption>(() =>
    mapQueryTopic(searchParams.get("topic")),
  );
  const [message, setMessage] = useState("");
  const [messageTouched, setMessageTouched] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [sentToEmail, setSentToEmail] = useState("");
  const [submitState, setSubmitState] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [submitError, setSubmitError] = useState("");

  const nameError =
    (nameTouched || name.length > 0) && name.trim().length < 2
      ? "Enter your name (at least 2 characters)."
      : undefined;
  const emailError = emailFieldError(email, {
    required: emailTouched,
    label: "email address",
  });
  const messageError =
    (messageTouched || message.length > 0) && message.trim().length < 10
      ? `Write at least 10 characters (${10 - message.trim().length} more needed).`
      : undefined;

  useEffect(() => {
    const queryTopic = searchParams.get("topic");
    if (queryTopic) {
      setTopic(mapQueryTopic(queryTopic));
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    setEmailTouched(true);
    setMessageTouched(true);
    if (
      name.trim().length < 2 ||
      emailFieldError(email, { required: true, label: "email address" }) ||
      message.trim().length < 10
    ) {
      return;
    }
    if (!agreed) {
      setSubmitError("Please agree to the Privacy Policy before sending.");
      setSubmitState("error");
      return;
    }

    setSubmitState("submitting");
    setSubmitError("");

    try {
      // Backend topics: role + topic chosen here → the closest support queue.
      const apiTopic: ContactTopic =
        topic === "Safety"
          ? "SAFETY"
          : topic === "Pricing"
            ? "BILLING"
            : role === "Press"
              ? "PRESS"
              : role === "Company"
                ? "COMPANY"
                : role === "Talent" || role === "Guardian"
                  ? "TALENT"
                  : "GENERAL";
      const body = message.trim();
      if (body.length < 10) {
        throw new Error("Please write at least 10 characters.");
      }
      await api.post(
        "/public/contact",
        {
          name: name.trim(),
          email: email.trim(),
          topic: apiTopic,
          message: `[${topic} · ${role}]\n${body}`.slice(0, 4000),
        },
        { auth: false },
      );

      setSentToEmail(email.trim());
      setName("");
      setNameTouched(false);
      setEmail("");
      setEmailTouched(false);
      setMessage("");
      setMessageTouched(false);
      setAgreed(false);
      setSubmitState("success");
      showSuccessToast("Message sent");
    } catch (error) {
      setSubmitError(errorMessage(error, "Unable to send your message."));
      setSubmitState("error");
    }
  };

  return (
    <div className="rounded-[24px] border border-border bg-card p-6 sm:p-8 md:p-10">
      <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
        Send a message
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your message goes directly to the {project.name} team.
      </p>

      <form className="mt-7 space-y-5" noValidate onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="contact-name"
              className="text-sm font-medium text-foreground"
            >
              Name
            </label>
            <Input
              id="contact-name"
              name="name"
              value={name}
              error={nameError}
              onChange={(e) => {
                if (submitState !== "idle") setSubmitState("idle");
                setName(e.target.value);
              }}
              onBlur={() => setNameTouched(true)}
              placeholder="Your name"
              required
              maxLength={100}
              className="h-11 bg-background"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="contact-email"
              className="text-sm font-medium text-foreground"
            >
              Email
            </label>
            <Input
              id="contact-email"
              name="email"
              type="email"
              value={email}
              error={emailError}
              onChange={(e) => {
                if (submitState !== "idle") setSubmitState("idle");
                setEmail(e.target.value);
              }}
              onBlur={() => setEmailTouched(true)}
              placeholder="you@example.com"
              required
              maxLength={254}
              className="h-11 bg-background"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="contact-role"
              className="text-sm font-medium text-foreground"
            >
              I am a
            </label>
            <OptionSelect
              id="contact-role"
              value={role}
              onValueChange={(value) => setRole(value as RoleOption)}
              options={ROLES.map((item) => ({ value: item, label: item }))}
              className="h-11 bg-background text-sm"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="contact-topic"
              className="text-sm font-medium text-foreground"
            >
              Topic
            </label>
            <OptionSelect
              id="contact-topic"
              value={topic}
              onValueChange={(value) => setTopic(value as TopicOption)}
              options={TOPICS.map((item) => ({ value: item, label: item }))}
              className="h-11 bg-background text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="contact-message"
            className="text-sm font-medium text-foreground"
          >
            Message
          </label>
          <Textarea
            id="contact-message"
            name="message"
            value={message}
            onChange={(e) => {
              if (submitState !== "idle") setSubmitState("idle");
              setMessage(e.target.value);
            }}
            onBlur={() => setMessageTouched(true)}
            placeholder="Tell us how we can help..."
            required
            minLength={10}
            maxLength={5000}
            aria-invalid={Boolean(messageError) || undefined}
            className="min-h-[140px] resize-none bg-background"
          />
          {messageError && (
            <p
              role="alert"
              className="text-xs font-medium text-destructive animate-in fade-in-0 slide-in-from-top-1 duration-150"
            >
              {messageError}
            </p>
          )}
        </div>

        <div className="flex items-start gap-3">
          <Checkbox
            id="contact-consent"
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(Boolean(checked))}
            className="mt-0.5"
          />
          <label
            htmlFor="contact-consent"
            className="text-sm leading-snug text-muted-foreground"
          >
            I agree to the{" "}
            <Link
              href="/privacy"
              className="font-medium text-foreground underline underline-offset-4 hover:text-accent-text"
            >
              Privacy Policy
            </Link>
            .
          </label>
        </div>

        <Button
          type="submit"
          className="h-12 w-full rounded-full font-semibold"
          loading={submitState === "submitting"}
          loadingText="Sending..."
        >
          <Send className="h-4 w-4" />
          Send message
        </Button>

        <p
          aria-live="polite"
          className={`flex items-center justify-center gap-1.5 text-center text-xs ${
            submitState === "success"
              ? "text-emerald-600 dark:text-emerald-400"
              : submitState === "error"
                ? "text-destructive"
                : "text-muted-foreground"
          }`}
        >
          {submitState === "success" ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                Thanks, we&apos;ve got it. We&apos;ll reply to{" "}
                {sentToEmail || "you"} soon.
              </span>
            </>
          ) : submitState === "error" ? (
            <span>{submitError}</span>
          ) : null}
        </p>
      </form>
    </div>
  );
}
