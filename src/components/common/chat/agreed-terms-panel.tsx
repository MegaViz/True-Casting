"use client";

import { length } from "@truecasting/validation";
/**
 * Agreed terms for a conversation: the latest version with the talent's
 * confirmation state, earlier versions, and a form to propose a new
 * version (which supersedes the previous one).
 */
import { useId, useState } from "react";
import { Field } from "@/components/common/page-parts";
import { AgreedTermsSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { formatDate, formatPaise, rupeesToPaise } from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import {
  useAgreedTerms,
  useConfirmTerms,
  useProposeTerms,
} from "@/services/chat";

export function AgreedTermsPanel({
  threadId,
  canPropose,
  viewer = "COMPANY",
}: {
  threadId: string;
  canPropose: boolean;
  /** Companies propose terms; talent confirm them. */
  viewer?: "COMPANY" | "TALENT";
}) {
  const id = useId();
  const terms = useAgreedTerms(threadId);
  const propose = useProposeTerms(threadId);
  const confirm = useConfirmTerms(threadId);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [deliverables, setDeliverables] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      amountPaise: {
        label: "Amount",
        required: true,
        rules: [
          (v: string) =>
            rupeesToPaise(v) === null
              ? "Enter the amount in rupees, e.g. 25000."
              : undefined,
        ],
      },
      deliverables: {
        label: "Deliverables",
        required: true,
        rules: [length("Deliverables", { min: 3, max: 2000 })],
      },
      endDate: {
        label: "End date",
        rules: [
          (v: string) =>
            startDate && v < startDate
              ? "The end date must be on or after the start date."
              : undefined,
        ],
      },
      notes: { label: "Notes", rules: [length("Notes", { max: 2000 })] },
    },
    { amountPaise: amount, deliverables, endDate, notes },
  );
  const items = terms.data?.items ?? [];
  const [latest, ...older] = items;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-foreground">
          Agreed terms
        </h3>
        {latest && <StatusBadge status={latest.status} />}
      </div>
      {terms.isLoading ? (
        <AgreedTermsSkeleton />
      ) : latest ? (
        <div className="space-y-2 rounded-xl border border-border bg-card p-3.5 text-sm">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Version {latest.version}</span>
            {(latest.startDate || latest.endDate) && (
              <span>
                {formatDate(latest.startDate)} – {formatDate(latest.endDate)}
              </span>
            )}
          </div>
          <p className="font-display text-xl font-bold tabular-nums text-foreground">
            {formatPaise(latest.amountPaise)}
          </p>
          <p className="whitespace-pre-line text-xs leading-relaxed text-foreground">
            {latest.deliverables}
          </p>
          {latest.notes && (
            <p className="rounded-md bg-surface-raised/60 px-2.5 py-1.5 text-xs text-muted-foreground">
              {latest.notes}
            </p>
          )}
          <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
            {latest.confirmedAt
              ? `Confirmed on ${formatDate(latest.confirmedAt)}`
              : viewer === "TALENT"
                ? "Confirm these terms if they match what you agreed in chat."
                : "Waiting for the talent to confirm"}
          </p>
          {viewer === "TALENT" && latest.status === "PROPOSED" && (
            <Button
              size="sm"
              className="w-full"
              loading={confirm.isPending}
              onClick={() => confirm.mutate(latest.id)}
            >
              Confirm terms
            </Button>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
          {viewer === "TALENT"
            ? "The company records agreed terms here once you agree in chat."
            : "Put the amount, deliverables and dates in writing once you agree."}
        </p>
      )}
      {older.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            Earlier versions ({older.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {older.map((item) => (
              <li key={item.id}>
                v{item.version}: {formatPaise(item.amountPaise)} ·{" "}
                {item.status.toLowerCase()}
              </li>
            ))}
          </ul>
        </details>
      )}
      {canPropose && !open && (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {latest ? "Propose new version" : "Propose terms"}
        </Button>
      )}
      {open && (
        <form
          className="space-y-2"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            if (!form.validate()) return;
            const amountPaise = rupeesToPaise(amount);
            if (amountPaise === null) return;
            try {
              await propose.mutateAsync({
                amountPaise,
                deliverables: deliverables.trim(),
                ...(startDate ? { startDate } : {}),
                ...(endDate ? { endDate } : {}),
                ...(notes.trim() ? { notes: notes.trim() } : {}),
              });
              setOpen(false);
              setAmount("");
              setDeliverables("");
              setNotes("");
              form.reset();
            } catch (e) {
              if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                setError(errorMessage(e));
            }
          }}
        >
          <Field
            id={`${id}-amount`}
            label="Amount (₹)"
            required
            error={form.errors.amountPaise}
          >
            <Input
              id={`${id}-amount`}
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onBlur={() => form.touch("amountPaise")}
            />
          </Field>
          <Field
            id={`${id}-deliv`}
            label="Deliverables"
            required
            error={form.errors.deliverables}
          >
            <Textarea
              id={`${id}-deliv`}
              rows={3}
              maxLength={2000}
              value={deliverables}
              onChange={(e) => setDeliverables(e.target.value)}
              onBlur={() => form.touch("deliverables")}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field id={`${id}-start`} label="Start">
              <DatePicker
                id={`${id}-start`}
                value={startDate}
                max={endDate || undefined}
                placeholder="Start date"
                onChange={setStartDate}
              />
            </Field>
            <Field id={`${id}-end`} label="End" error={form.errors.endDate}>
              <DatePicker
                id={`${id}-end`}
                value={endDate}
                min={startDate || undefined}
                placeholder="End date"
                onChange={(value) => {
                  setEndDate(value);
                  form.touch("endDate");
                }}
              />
            </Field>
          </div>
          <Field id={`${id}-notes`} label="Notes" error={form.errors.notes}>
            <Textarea
              id={`${id}-notes`}
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => form.touch("notes")}
            />
          </Field>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={propose.isPending}>
              Send to talent
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
