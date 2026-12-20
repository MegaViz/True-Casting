"use client";

/**
 * Email unsubscribe confirmation: the footer link in notification emails lands
 * here with ?token=…; nothing changes until the person confirms (link
 * scanners prefetch GETs). Mail apps use the one-click header instead.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Button } from "@/components/ui/button";
import { Loader2 } from "@/components/ui/icons";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";

type Status = "checking" | "ready" | "working" | "done" | "error";

const CATEGORY_LABELS: Record<string, string> = {
  APPLICATION_STATUS: "application updates",
  MESSAGES: "messages",
  MATCHES: "matching opportunities",
  VERIFICATION: "verification updates",
  BILLING: "billing updates",
  MARKETING: "news and offers",
  ACCOUNT: "account updates",
};

export default function UnsubscribePage() {
  const token = useSearchParams().get("token");
  const [status, setStatus] = useState<Status>(token ? "checking" : "error");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState(
    token ? "" : "This link is missing its token. Use the link in your email.",
  );
  const query = token ? `?token=${encodeURIComponent(token)}` : "";

  useEffect(() => {
    if (!token) return;
    api
      .get<{ category: string }>(`/email/unsubscribe${query}`, { auth: false })
      .then((data) => {
        setCategory(data.category);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        setMessage(errorMessage(error, "This unsubscribe link is not valid."));
        setStatus("error");
      });
  }, [token, query]);

  const confirm = () => {
    setStatus("working");
    api
      .post(`/email/unsubscribe${query}`, {}, { auth: false })
      .then(() => setStatus("done"))
      .catch((error: unknown) => {
        setMessage(errorMessage(error, "We could not update your settings."));
        setStatus("error");
      });
  };

  const label = CATEGORY_LABELS[category] ?? "these notifications";

  return (
    <AuthLayout enableTopGradient>
      {(status === "checking" || status === "working") && (
        <div className="flex flex-col items-center gap-4 py-6">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}
      {status === "ready" && (
        <div className="space-y-6">
          <AuthHeader
            title="Stop these emails?"
            subtitle={`You will no longer get emails about ${label}. In-app notifications stay on, and security emails are always sent.`}
          />
          <Button
            type="button"
            size="lg"
            className="w-full rounded-md font-semibold"
            onClick={confirm}
          >
            Unsubscribe
          </Button>
        </div>
      )}
      {status === "done" && (
        <div className="space-y-6">
          <AuthHeader
            title="You are unsubscribed"
            subtitle={`We will not email you about ${label}. You can turn it back on in your notification settings.`}
          />
          <Link href="/auth/sign-in" className="block w-full">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full rounded-md font-semibold"
            >
              Sign in to manage settings
            </Button>
          </Link>
        </div>
      )}
      {status === "error" && (
        <AuthHeader title="Link not valid" subtitle={message} />
      )}
    </AuthLayout>
  );
}
