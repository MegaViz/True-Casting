"use client";

import { useQuery } from "@tanstack/react-query";
/**
 * "Continue with Google" through Google Identity Services. The ID token goes
 * to POST /auth/google; it is held in memory only. Hidden when the API has
 * Google sign-in switched off or no web client id.
 */
import { useEffect, useRef, useState } from "react";
import { authRequests } from "@/services/auth";

interface GoogleIdApi {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    ux_mode?: "popup";
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (
    element: HTMLElement,
    options: Record<string, string | number>,
  ) => void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdApi } };
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";
let loading: Promise<GoogleIdApi> | null = null;

/** Loads the Google script once per page. */
function loadGoogle(): Promise<GoogleIdApi> {
  if (window.google?.accounts?.id)
    return Promise.resolve(window.google.accounts.id);
  loading ??= new Promise<GoogleIdApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () =>
      window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject(new Error("Google sign-in did not load"));
    script.onerror = () => {
      loading = null;
      reject(new Error("Google sign-in did not load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function useGoogleConfig() {
  return useQuery({
    queryKey: ["auth", "config"],
    queryFn: () => authRequests.config(),
    staleTime: 5 * 60_000,
  });
}

export function GoogleButton({
  onCredential,
  disabled,
  disabledReason,
  text = "continue_with",
}: {
  onCredential: (idToken: string) => void;
  /** The button shows but does nothing (for example, terms not accepted yet). */
  disabled?: boolean;
  disabledReason?: string;
  text?: "continue_with" | "signup_with" | "signin_with";
}) {
  const config = useGoogleConfig();
  const target = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [failed, setFailed] = useState(false);
  const clientId = config.data?.googleLogin
    ? config.data.googleWebClientId
    : null;

  useEffect(() => {
    if (!clientId || !target.current) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        if (cancelled || !target.current) return;
        google.initialize({
          client_id: clientId,
          ux_mode: "popup",
          callback: ({ credential }) => {
            if (credential) callback.current(credential);
          },
        });
        google.renderButton(target.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text,
          width: Math.min(400, target.current.clientWidth || 320),
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [clientId, text]);

  if (!clientId) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        OR
        <span className="h-px flex-1 bg-border" />
      </div>
      {failed ? (
        <p className="text-center text-sm text-muted-foreground">
          Google sign-in could not load. Use your phone number instead.
        </p>
      ) : (
        <div
          className="relative"
          aria-disabled={disabled || undefined}
          title={disabled ? disabledReason : undefined}
        >
          <div
            ref={target}
            className={disabled ? "pointer-events-none opacity-50" : undefined}
          />
          {disabled && disabledReason && (
            <p className="mt-1 text-center text-xs text-muted-foreground">
              {disabledReason}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
