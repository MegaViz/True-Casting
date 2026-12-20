/**
 * Global 404 page (§11.8) for every unmatched URL; there is no shared root
 * layout, so it renders its own document. Plain markup and the CSS tokens only
 * (no marketing shell, framer-motion or GSAP).
 */
import "@/app/globals.css";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "@/components/ui/icons";
import { fontClassNames } from "@/lib/root-layout";

const BUTTON =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default function GlobalNotFound() {
  return (
    <html lang="en" className={fontClassNames} data-surface="public">
      <body className="font-sans antialiased">
        <main className="tc-stage flex min-h-dvh items-center bg-background py-28 text-foreground md:py-36">
          <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-12 px-6 sm:px-8 lg:grid-cols-12 lg:px-12">
            <div className="space-y-6 lg:col-span-6">
              <p className="inline-flex items-center gap-2.5 text-sm font-semibold text-accent-text">
                <span aria-hidden className="h-px w-4 bg-accent" />
                <span>Page not found</span>
              </p>
              <h1 className="font-display text-balance text-[clamp(2.375rem,4vw+0.75rem,4rem)] font-bold leading-[1.06] tracking-[-0.03em]">
                We couldn&apos;t find the page you&apos;re looking for.
              </h1>
              <p className="max-w-md text-lg leading-[1.55] text-muted-foreground">
                The link may be broken, or the page may have been moved or
                removed.
              </p>
              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                <Link
                  href="/"
                  className={`${BUTTON} bg-accent text-accent-ink hover:bg-accent-hover`}
                >
                  Back to home
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/faq"
                  className={`${BUTTON} border border-border-strong bg-surface/80 text-foreground hover:bg-surface-2`}
                >
                  Browse FAQ
                </Link>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[460px] lg:col-span-6">
              <Image
                src="/images/landing/not-found/01-empty-spotlight.webp"
                alt="An empty spotlight beam on a studio stage next to a resting clapperboard."
                width={960}
                height={720}
                priority
                className="h-auto w-full object-contain mix-blend-multiply"
              />
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
