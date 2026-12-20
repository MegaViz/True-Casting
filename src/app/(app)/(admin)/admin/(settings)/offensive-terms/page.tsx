"use client";

/**
 * Offensive terms (Admin + Support): add, test, CSV bulk import, and paginated
 * terms table with search/language/severity filters and right-aligned actions.
 */
import type { ColumnDef } from "@tanstack/react-table";
import { length } from "@truecasting/validation";
import { useId, useMemo, useState } from "react";
import { termMatches } from "@/app/(app)/(admin)/admin/(settings)/offensive-terms/utils/terms";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  AdminToolbar,
  DirtyActionBar,
} from "@/app/(app)/(admin)/admin/components/admin-ui";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Search, Trash2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { OffensiveTerm } from "@/lib/api/types";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import {
  type TermInput,
  useOffensiveTerms,
  useTermCrud,
} from "@/services/platform";

const LANGS = ["en", "te", "hi", "translit"] as const;
const MATCHES = ["WORD", "SUBSTRING", "REGEX"] as const;
const SEVERITIES = ["LOW", "HIGH"] as const;

function parseCsv(text: string): { rows: TermInput[]; errors: string[] } {
  const rows: TermInput[] = [];
  const errors: string[] = [];
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line, index) => {
      const [term, language = "en", match = "WORD", severity = "LOW"] = line
        .split(",")
        .map((part) => part.trim());
      if (index === 0 && term.toLowerCase() === "term") return;
      if (!term || term.length < 2 || term.length > 120)
        return errors.push(`Line ${index + 1}: term must be 2–120 characters`);
      if (!LANGS.includes(language as (typeof LANGS)[number]))
        return errors.push(`Line ${index + 1}: unknown language ${language}`);
      if (!MATCHES.includes(match.toUpperCase() as (typeof MATCHES)[number]))
        return errors.push(`Line ${index + 1}: unknown match ${match}`);
      if (
        !SEVERITIES.includes(
          severity.toUpperCase() as (typeof SEVERITIES)[number],
        )
      )
        return errors.push(`Line ${index + 1}: unknown severity ${severity}`);
      rows.push({
        term,
        language: language as TermInput["language"],
        match: match.toUpperCase() as TermInput["match"],
        severity: severity.toUpperCase() as TermInput["severity"],
        active: true,
      });
    });
  return { rows, errors };
}

function Terms() {
  const id = useId();
  const terms = useOffensiveTerms();
  const { save, remove } = useTermCrud();
  const [draft, setDraft] = useState<TermInput>({
    term: "",
    language: "en",
    match: "WORD",
    severity: "LOW",
    active: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [csv, setCsv] = useState("");
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<string[]>([]);
  const [sample, setSample] = useState("");
  const [filter, setFilter] = useState("");
  const [langFilter, setLangFilter] = useState("");
  const [sevFilter, setSevFilter] = useState("");

  const form = useFieldErrors(
    {
      term: {
        label: "Term",
        required: true,
        rules: [
          length("Term", { min: 2, max: 120 }),
          (v: string) => {
            if (draft.match !== "REGEX") return undefined;
            try {
              new RegExp(v);
              return undefined;
            } catch {
              return "This isn't a valid regular expression. Check brackets and special characters.";
            }
          },
        ],
      },
    },
    { term: draft.term },
  );

  const active = useMemo(
    () => (terms.data?.items ?? []).filter((t) => t.active),
    [terms.data],
  );
  const hits = useMemo(
    () => (sample.trim() ? active.filter((t) => termMatches(t, sample)) : []),
    [active, sample],
  );

  const filteredTerms = useMemo(() => {
    const items = terms.data?.items ?? [];
    const q = filter.trim().toLowerCase();
    return items.filter((t) => {
      if (q && !t.term.toLowerCase().includes(q)) return false;
      if (langFilter && t.language !== langFilter) return false;
      if (sevFilter && t.severity !== sevFilter) return false;
      return true;
    });
  }, [terms.data, filter, langFilter, sevFilter]);

  const columns = useMemo<ColumnDef<OffensiveTerm, unknown>[]>(
    () => [
      {
        accessorKey: "term",
        header: "Term",
        cell: ({ getValue }) => (
          <span className="font-mono text-sm font-medium">
            {getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "language",
        header: "Language",
        cell: ({ getValue }) => <Pill>{getValue() as string}</Pill>,
      },
      {
        accessorKey: "match",
        header: "Match type",
        cell: ({ getValue }) => (
          <Pill>{(getValue() as string).toLowerCase()}</Pill>
        ),
      },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ getValue }) => {
          const sev = getValue() as string;
          return (
            <Pill tone={sev === "HIGH" ? "danger" : "warning"}>
              {sev.toLowerCase()}
            </Pill>
          );
        },
      },
      {
        accessorKey: "active",
        header: "Status",
        cell: ({ getValue }) =>
          getValue() ? (
            <Pill tone="success">Active</Pill>
          ) : (
            <Pill>Inactive</Pill>
          ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              loading={remove.isPending}
              onClick={() => remove.mutate(row.original.id)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [remove],
  );

  const runImport = async () => {
    const { rows, errors } = parseCsv(csv);
    setImporting(true);
    const report = [...errors];
    let added = 0;
    for (const row of rows) {
      try {
        await save.mutateAsync(row);
        added += 1;
      } catch (e) {
        report.push(`${row.term}: ${errorMessage(e)}`);
      }
    }
    setImporting(false);
    setImportReport([`${added} of ${rows.length} terms imported.`, ...report]);
    if (added > 0 && errors.length === 0) setCsv("");
  };

  return (
    <div className="space-y-4">
      <PageTitle
        title="Offensive terms"
        description="Messages matching these terms are flagged for review (HIGH severity first)."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section title="Add a term">
          <form
            className="space-y-3"
            noValidate
            onSubmit={async (event) => {
              event.preventDefault();
              setError(null);
              if (!form.validate()) return;
              try {
                await save.mutateAsync({ ...draft, term: draft.term.trim() });
                showSuccessToast("Term saved");
                setDraft({ ...draft, term: "" });
                form.reset();
              } catch (e) {
                if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                  setError(errorMessage(e));
              }
            }}
          >
            <Field
              id={`${id}-term`}
              label="Term"
              required
              error={form.errors.term}
            >
              <Input
                id={`${id}-term`}
                maxLength={120}
                placeholder="Enter offensive word or regex"
                value={draft.term}
                onChange={(e) => setDraft({ ...draft, term: e.target.value })}
                onBlur={() => {
                  if (draft.term) form.touch("term");
                }}
              />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field id={`${id}-lang`} label="Language">
                <OptionSelect
                  id={`${id}-lang`}
                  value={draft.language}
                  onValueChange={(v) =>
                    setDraft({ ...draft, language: v as TermInput["language"] })
                  }
                  options={LANGS.map((l) => ({ value: l, label: l }))}
                />
              </Field>
              <Field id={`${id}-match`} label="Match">
                <OptionSelect
                  id={`${id}-match`}
                  value={draft.match}
                  onValueChange={(v) =>
                    setDraft({ ...draft, match: v as TermInput["match"] })
                  }
                  options={MATCHES.map((m) => ({
                    value: m,
                    label: m.toLowerCase(),
                  }))}
                />
              </Field>
              <Field id={`${id}-sev`} label="Severity">
                <OptionSelect
                  id={`${id}-sev`}
                  value={draft.severity}
                  onValueChange={(v) =>
                    setDraft({ ...draft, severity: v as TermInput["severity"] })
                  }
                  options={SEVERITIES.map((s) => ({
                    value: s,
                    label: s.toLowerCase(),
                  }))}
                />
              </Field>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DirtyActionBar
              dirty={Boolean(draft.term.trim())}
              submit
              saving={save.isPending}
              saveLabel="Add term"
              onCancel={() => {
                setDraft({
                  term: "",
                  language: "en",
                  match: "WORD",
                  severity: "LOW",
                  active: true,
                });
                setError(null);
                form.reset();
              }}
            />
          </form>
        </Section>

        <Section title="Test a message">
          <Textarea
            rows={4}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            placeholder="Type a sample message"
            aria-label="Sample message"
          />
          <p className="mt-2 text-sm" aria-live="polite">
            {!sample.trim()
              ? "Matches appear here."
              : hits.length === 0
                ? "No terms match. The message would not be flagged."
                : `Would be flagged (${hits.some((h) => h.severity === "HIGH") ? "high" : "low"} severity):`}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {hits.map((hit) => (
              <Pill
                key={hit.id}
                tone={hit.severity === "HIGH" ? "danger" : "warning"}
              >
                {hit.term}
              </Pill>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Contact details are masked separately and always.
          </p>
        </Section>
      </div>

      <Section
        title="Bulk import (CSV)"
        description="One term per line: term,language,match,severity. Language en|te|hi|translit; match WORD|SUBSTRING|REGEX; severity LOW|HIGH."
        actions={
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="CSV file"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setCsv(await file.text());
              }}
            />
            <span className="inline-flex h-control-sm items-center rounded-md border border-border-strong px-3 text-xs font-medium hover:bg-hover">
              Choose CSV file
            </span>
          </label>
        }
      >
        <div className="space-y-3">
          <Textarea
            rows={4}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder="badword,en,WORD,HIGH"
            aria-label="CSV lines"
            className="font-mono text-xs"
          />
          <DirtyActionBar
            dirty={Boolean(csv.trim())}
            saving={importing}
            saveLabel="Import terms"
            onSave={runImport}
            onCancel={() => {
              setCsv("");
              setImportReport([]);
            }}
          />
          {importReport.length > 0 && (
            <ul className="space-y-0.5 text-xs" aria-live="polite">
              {importReport.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      <div className="space-y-3">
        <AdminToolbar
          hasActiveFilters={Boolean(filter.trim() || langFilter || sevFilter)}
          onResetFilters={() => {
            setFilter("");
            setLangFilter("");
            setSevFilter("");
          }}
        >
          <Input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter terms"
            aria-label="Filter terms"
            icon={<Search className="h-4 w-4" aria-hidden />}
            wrapperClassName="w-full sm:w-64"
          />
          <OptionSelect
            value={langFilter}
            onValueChange={setLangFilter}
            options={[
              { value: "", label: "All languages" },
              ...LANGS.map((l) => ({ value: l, label: l })),
            ]}
            aria-label="Language"
            className="sm:w-40"
          />
          <OptionSelect
            value={sevFilter}
            onValueChange={setSevFilter}
            options={[
              { value: "", label: "All severities" },
              ...SEVERITIES.map((s) => ({
                value: s,
                label: s.toLowerCase(),
              })),
            ]}
            aria-label="Severity"
            className="sm:w-40"
          />
        </AdminToolbar>

        <DataTable
          caption="Offensive terms"
          columns={columns}
          data={filteredTerms}
          isLoading={terms.isLoading}
          error={terms.error}
          onRetry={() => terms.refetch()}
          paginate={{ defaultPageSize: 25 }}
          getRowId={(row) => row.id}
          empty={{
            title: "No terms match",
            description: "Add a term above or adjust your filters.",
            illustration: "records",
          }}
        />
      </div>
    </div>
  );
}

export default function OffensiveTermsPage() {
  return (
    <RequirePermission permission="offensive_terms.manage">
      <Terms />
    </RequirePermission>
  );
}
