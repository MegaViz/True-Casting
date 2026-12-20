"use client";

/** Representative ID (MC-24): status and upload. It does not block any feature. */
import { useId, useState } from "react";
import { Field, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import type { MediaView } from "@/lib/api/types";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { docLabel } from "@/lib/verification";
import {
  useRepresentativeId,
  useSubmitRepresentativeId,
} from "@/services/company";

const TONE = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
} as const;
const LABEL = {
  PENDING: "In review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
} as const;

export function RepresentativeIdSection() {
  const id = useId();
  const current = useRepresentativeId();
  const submit = useSubmitRepresentativeId();
  const [docType, setDocType] = useState<"AADHAAR" | "PAN">("AADHAAR");
  const [last4, setLast4] = useState("");
  const [doc, setDoc] = useState<MediaView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      last4: {
        label: "Last 4 characters",
        required: true,
        rules: [
          (v: string) =>
            /^[A-Za-z0-9]{4}$/.test(v)
              ? undefined
              : "Enter exactly 4 letters or digits from the end of the ID number.",
        ],
      },
    },
    { last4 },
  );

  return (
    <Section
      title="Representative ID"
      description="An ID of the person who manages this account. Optional; it helps talent trust your posts."
    >
      <QueryState query={current}>
        {(row) => {
          const canSubmit = !row || row.status === "REJECTED";
          return (
            <div className="space-y-3">
              {row && (
                <div className="flex items-center justify-between rounded-md border border-border p-3 text-sm">
                  <span>{docLabel(row.docType, row.idLast4)}</span>
                  <Pill tone={TONE[row.status]}>{LABEL[row.status]}</Pill>
                </div>
              )}
              {row?.status === "REJECTED" && row.reason && (
                <p className="text-sm text-destructive">Reason: {row.reason}</p>
              )}
              {canSubmit && (
                <form
                  className="space-y-3"
                  noValidate
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setError(null);
                    if (!form.validate()) return;
                    if (!doc)
                      return setError(
                        "Upload a clear photo of the ID to continue.",
                      );
                    try {
                      await submit.mutateAsync({
                        docType,
                        idLast4: last4.toUpperCase(),
                        docMediaId: doc.id,
                      });
                      setDoc(null);
                      setLast4("");
                      form.reset();
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={`${id}-type`} label="Document" required>
                      <OptionSelect
                        id={`${id}-type`}
                        value={docType}
                        onValueChange={(v) =>
                          setDocType(v as "AADHAAR" | "PAN")
                        }
                        options={[
                          { value: "AADHAAR", label: "Aadhaar" },
                          { value: "PAN", label: "PAN" },
                        ]}
                      />
                    </Field>
                    <Field
                      id={`${id}-last4`}
                      label="Last 4 characters"
                      required
                      error={form.errors.last4}
                    >
                      <Input
                        id={`${id}-last4`}
                        maxLength={4}
                        value={last4}
                        onChange={(e) => setLast4(e.target.value.toUpperCase())}
                        onBlur={() => form.touch("last4")}
                      />
                    </Field>
                  </div>
                  {doc ? (
                    <p className="text-sm text-muted-foreground">
                      Document uploaded.
                    </p>
                  ) : (
                    <FileUpload
                      kind="KYC_DOC"
                      label="Upload a clear photo of the ID"
                      onUploaded={setDoc}
                    />
                  )}
                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={submit.isPending}
                    >
                      Submit for review
                    </Button>
                  </div>
                </form>
              )}
            </div>
          );
        }}
      </QueryState>
    </Section>
  );
}
