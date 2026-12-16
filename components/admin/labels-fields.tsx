"use client";

/** English / Telugu / Hindi label inputs shared by catalog, packs and plans. */
import { useId } from "react";
import { Field } from "@/components/shared/page-parts";
import { Input } from "@/components/ui/input";
import type { LocalizedLabels } from "@/lib/api/types";
import { useFieldErrors } from "@/lib/validation/use-field-errors";

export function LabelsFields({
  value,
  onChange,
  max = 120,
}: {
  value: LocalizedLabels;
  onChange: (value: LocalizedLabels) => void;
  max?: number;
}) {
  const id = useId();
  // Parents re-check on save; this shows the problem as soon as the field is left.
  const form = useFieldErrors(
    { en: { label: "English label", required: true } },
    { en: value.en },
  );
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field
        id={`${id}-en`}
        label="Label (English)"
        required
        error={form.errors.en}
      >
        <Input
          id={`${id}-en`}
          maxLength={max}
          value={value.en}
          onChange={(e) => onChange({ ...value, en: e.target.value })}
          onBlur={() => form.touch("en")}
        />
      </Field>
      <Field id={`${id}-te`} label="Telugu">
        <Input
          id={`${id}-te`}
          lang="te"
          maxLength={max}
          value={value.te ?? ""}
          onChange={(e) => onChange({ ...value, te: e.target.value })}
        />
      </Field>
      <Field id={`${id}-hi`} label="Hindi">
        <Input
          id={`${id}-hi`}
          lang="hi"
          maxLength={max}
          value={value.hi ?? ""}
          onChange={(e) => onChange({ ...value, hi: e.target.value })}
        />
      </Field>
    </div>
  );
}

/** Drops empty translations (the API falls back to English). */
export function cleanLabels(labels: LocalizedLabels): LocalizedLabels {
  return {
    en: labels.en.trim(),
    ...(labels.te?.trim() ? { te: labels.te.trim() } : {}),
    ...(labels.hi?.trim() ? { hi: labels.hi.trim() } : {}),
  };
}
