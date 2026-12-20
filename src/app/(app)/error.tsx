"use client";

/** App-wide route error boundary: surfaces the digest ID with retry/home actions. */

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Home, RefreshCw } from "@/components/ui/icons";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  return (
    <main className="tc-stage flex min-h-screen items-center justify-center bg-background px-6 py-16 text-foreground sm:px-8 lg:px-12">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="order-2 space-y-6 text-center lg:order-1 lg:col-span-6 lg:text-left">
          <p className="inline-flex items-center gap-2.5 text-sm font-semibold text-accent-text">
            <span aria-hidden className="h-px w-4 bg-accent" />
            <span>Page error</span>
          </p>

          <div className="space-y-3">
            <h1 className="font-display text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
              We couldn&apos;t load this page.
            </h1>
            <p className="mx-auto max-w-md text-base leading-relaxed text-muted-foreground lg:mx-0">
              Something unexpected happened while opening this page. Please try
              again, or go back to the home page.
            </p>
          </div>

          {error.digest && (
            <p className="inline-flex items-center rounded-lg border border-border bg-surface-raised px-3 py-1.5 font-mono text-xs text-muted-foreground">
              Reference code: {error.digest}
            </p>
          )}

          <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row lg:justify-start">
            <Button
              onClick={reset}
              variant="outline"
              size="lg"
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
            <Button asChild size="lg" className="gap-2">
              <Link href="/">
                <Home className="h-4 w-4" />
                Go home
              </Link>
            </Button>
          </div>
        </div>

        <div className="order-1 mx-auto w-full max-w-[440px] lg:order-2 lg:col-span-6">
          <Image
            src="/images/empty-states/page-error.jpg"
            alt="A cinema film reel with a snapped film strip and an unplugged studio power cable."
            width={960}
            height={720}
            priority
            className="h-auto w-full object-contain mix-blend-multiply dark:mix-blend-normal dark:rounded-3xl"
          />
        </div>
      </div>
    </main>
  );
}
