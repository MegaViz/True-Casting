"use client";

import { length } from "@truecasting/validation";
/**
 * Billing details for GST invoices (name, optional GSTIN, state, address),
 * prefilled from the company profile, plus the checkout hand-off used by
 * every purchase (credit packs, plans, featured listings).
 */
import { useEffect, useId, useMemo, useState } from "react";
import { openRazorpay } from "@/app/(app)/(company)/company/components/razorpay-checkout";
import { Field } from "@/components/common/page-parts";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import type { BillingDetailsInput, Checkout } from "@/lib/api/types";
import { resolveIndiaCities } from "@truecasting/shared/india-districts";
import {
  GSTIN_MESSAGES,
  gstinProblem,
  normalizeGstin,
} from "@/lib/validation/identity";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useCatalog } from "@/services/catalog";
import { useCompany } from "@/services/company";

export interface BillingState {
  name: string;
  gstin: string;
  stateCode: string;
  line1: string;
  city: string;
  pincode: string;
}

export function useBillingState() {
  const company = useCompany();
  const [state, setState] = useState<BillingState>({
    name: "",
    gstin: "",
    stateCode: "",
    line1: "",
    city: "",
    pincode: "",
  });
  useEffect(() => {
    const c = company.data;
    if (!c) return;
    setState((current) =>
      current.name
        ? current
        : {
            name: c.companyName,
            gstin: c.gstin ?? "",
            stateCode: c.billingStateCode ?? "",
            line1: c.billingAddress?.line1 ?? "",
            city: c.billingAddress?.city ?? "",
            pincode: c.billingAddress?.pincode ?? "",
          },
    );
  }, [company.data]);
  return [state, setState] as const;
}

/** Returns the API payload, or an error message for the first problem. */
export function toBillingInput(
  state: BillingState,
): { value: BillingDetailsInput } | { error: string } {
  if (state.name.trim().length < 2) return { error: "Enter the billing name." };
  if (!/^\d{2}$/.test(state.stateCode))
    return { error: "Choose the billing state (needed for GST)." };
  const gstin = normalizeGstin(state.gstin);
  if (gstin) {
    const problem = gstinProblem(gstin);
    if (problem) return { error: GSTIN_MESSAGES[problem] };
  }
  const anyAddress = state.line1 || state.city || state.pincode;
  if (
    anyAddress &&
    !(state.line1 && state.city && /^\d{6}$/.test(state.pincode))
  )
    return {
      error: "Complete the address with a 6-digit PIN code, or leave it empty.",
    };
  return {
    value: {
      name: state.name.trim(),
      stateCode: state.stateCode,
      ...(gstin ? { gstin } : {}),
      ...(anyAddress
        ? {
            address: {
              line1: state.line1.trim(),
              city: state.city.trim(),
              pincode: state.pincode.trim(),
            },
          }
        : {}),
    },
  };
}

export function BillingDetailsFields({
  value,
  onChange,
}: {
  value: BillingState;
  onChange: (value: BillingState) => void;
}) {
  const id = useId();
  const catalog = useCatalog();
  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const city of resolveIndiaCities(catalog.data?.cities ?? []))
      if (!seen.has(city.stateCode)) seen.set(city.stateCode, city.state);
    return [...seen.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, label]) => ({ value: code, label }));
  }, [catalog.data]);
  const set = (patch: Partial<BillingState>) =>
    onChange({ ...value, ...patch });

  const normalizedGstin = normalizeGstin(value.gstin);
  const gstinErr = normalizedGstin
    ? (() => {
        const problem = gstinProblem(normalizedGstin);
        return problem ? GSTIN_MESSAGES[problem] : undefined;
      })()
    : undefined;
  const pincodeErr =
    value.pincode.trim().length > 0 && !/^\d{6}$/.test(value.pincode.trim())
      ? "Enter a 6-digit PIN code."
      : undefined;
  // An address is optional, but once started it needs all three parts.
  const anyAddress = Boolean(value.line1 || value.city || value.pincode);
  const form = useFieldErrors(
    {
      name: {
        label: "Billing name",
        required: true,
        rules: [length("Billing name", { min: 2, max: 120 })],
      },
      stateCode: { label: "State", required: true },
      line1: { label: "Address", required: anyAddress },
      city: { label: "City", required: anyAddress },
      pincode: { label: "PIN code", required: anyAddress },
    },
    value,
  );

  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">Billing details</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          id={`${id}-name`}
          label="Billing name"
          required
          error={form.errors.name}
        >
          <Input
            id={`${id}-name`}
            value={value.name}
            onChange={(e) => set({ name: e.target.value })}
            onBlur={() => form.touch("name")}
          />
        </Field>
        <Field
          id={`${id}-gstin`}
          label="GSTIN"
          error={gstinErr}
          hint="Optional. Add it to claim input tax credit."
        >
          <Input
            id={`${id}-gstin`}
            value={value.gstin}
            onChange={(e) => set({ gstin: e.target.value.toUpperCase() })}
          />
        </Field>
        <Field
          id={`${id}-state`}
          label="State"
          required
          error={form.errors.stateCode}
        >
          <Combobox
            id={`${id}-state`}
            value={value.stateCode}
            onValueChange={(stateCode) => {
              set({ stateCode });
              form.touch("stateCode");
            }}
            options={states}
            placeholder="Choose a state"
            searchPlaceholder="Search state…"
          />
        </Field>
        <Field
          id={`${id}-line1`}
          label="Address"
          required={anyAddress}
          error={form.errors.line1}
        >
          <Input
            id={`${id}-line1`}
            value={value.line1}
            onChange={(e) => set({ line1: e.target.value })}
            onBlur={() => form.touch("line1")}
          />
        </Field>
        <Field
          id={`${id}-city`}
          label="City"
          required={anyAddress}
          error={form.errors.city}
        >
          <Input
            id={`${id}-city`}
            value={value.city}
            onChange={(e) => set({ city: e.target.value })}
            onBlur={() => form.touch("city")}
          />
        </Field>
        <Field
          id={`${id}-pin`}
          label="PIN code"
          required={anyAddress}
          error={pincodeErr ?? form.errors.pincode}
        >
          <Input
            id={`${id}-pin`}
            inputMode="numeric"
            value={value.pincode}
            onChange={(e) => set({ pincode: e.target.value })}
            onBlur={() => form.touch("pincode")}
          />
        </Field>
      </div>
    </fieldset>
  );
}

/** Returns a checkout status message when the buyer needs to take another action. */
export async function openCheckout(checkout: Checkout | null) {
  const failure =
    "Checkout could not be completed. Check the payment status in Orders.";
  if (checkout?.provider === "razorpay") {
    const outcome = await openRazorpay(checkout);
    if (outcome === "dismissed")
      return "Checkout was closed. Check Orders for the payment status.";
    return outcome === "failed" ? failure : null;
  }
  const url = checkout?.checkoutUrl;
  if (typeof url !== "string" || !/^https?:\/\//.test(url)) return failure;
  let targetUrl = url;
  if (checkout?.provider === "fake") {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith("/api/v1/dev/fake-checkout")) {
        targetUrl = `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // Fall back to the full checkout URL if relative parsing fails.
    }
  }
  // With noopener, window.open returns null even when it opens; open the
  // tab first, then detach the opener ourselves so blockers can be detected.
  const tab = window.open(targetUrl, "_blank");
  if (!tab) return "Allow pop-ups to open the checkout window.";
  tab.opener = null;
  return null;
}
