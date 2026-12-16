/**
 * Root layout of the auth and signed-in surfaces (talent, company, admin): request-time rendering for the CSP nonce.
 */
import "@/app/globals.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { RootProviders } from "@/components/providers/root-providers";
import {
  fontClassNames,
  metadata as rootMetadata,
  viewport as rootViewport,
} from "@/lib/root-layout";

export const metadata: Metadata = {
  ...rootMetadata,
  robots: { index: false, follow: false },
};
export const viewport = rootViewport;

// Signed-in surfaces render per request so the per-request CSP nonce from proxy.ts reaches every script.
export const dynamic = "force-dynamic";

function adminHostLiteral(): string {
  const raw = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (!raw) return "null";
  try {
    return JSON.stringify(new URL(raw).host.toLowerCase());
  } catch {
    return "null";
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const bootScript = `(function(){try{var p=location.pathname||'/',h=location.host.toLowerCase(),a=${adminHostLiteral()},st=(a&&h===a)||/^\\/(?:admin|auth\\/staff|super-?admin)(?:\\/|$)/.test(p),sc=st?'staff':'member';if(!st&&!/^\\/(?:home|company|settings)(?:\\/|$)/.test(p))return;if(st&&/^\\/auth\\/staff(?:\\/|$)/.test(p))return;var ak=st?'tc_session_absent_staff':'tc_session_absent';if(localStorage.getItem(ak)==='1')return;var lk='tc-auth-refresh:'+sc,go=function(){return fetch('/api/auth/refresh',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Session-Scope':sc},body:'{}'}).then(function(r){return r.json().catch(function(){return null}).then(function(b){return{ok:r.ok,status:r.status,body:b}})})},pr=navigator.locks&&navigator.locks.request?navigator.locks.request(lk,{mode:'exclusive'},go):go();pr.catch(function(){});window.__tcBootRefresh={scope:sc,promise:pr}}catch(e){}})();`;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-surface="app"
      data-scroll-behavior="smooth"
      className={fontClassNames}
    >
      <body className="font-sans antialiased">
        <Script id="tc-boot-refresh" strategy="beforeInteractive" nonce={nonce}>
          {bootScript}
        </Script>
        <RootProviders nonce={nonce}>{children}</RootProviders>
      </body>
    </html>
  );
}
