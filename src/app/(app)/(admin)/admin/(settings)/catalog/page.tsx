"use client";

/**
 * Catalog (Admin): reference lists with en/te/hi labels, paginated tables,
 * disclosure texts, and rate benchmarks with dirty-gated right-aligned actions.
 */
import type { ColumnDef } from "@tanstack/react-table";
import { number, pattern } from "@truecasting/validation";
import { Suspense, useId, useMemo, useState } from "react";
import {
  cleanLabels,
  LabelsFields,
} from "@/app/(app)/(admin)/admin/(settings)/components/labels-fields";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  AdminToolbar,
  DirtyActionBar,
} from "@/app/(app)/(admin)/admin/components/admin-ui";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ban,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { TabBar } from "@/components/ui/tab-bar";
import { Textarea } from "@/components/ui/textarea";
import { useUrlState } from "@/hooks/use-url-state";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type {
  CatalogKind,
  CatalogRow,
  LocalizedLabels,
  RateBenchmark,
} from "@/lib/api/types";
import { formatPaise, rupeesToPaise } from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useCatalog } from "@/services/catalog";
import {
  type CatalogItemInput,
  useAdminCatalog,
  useBenchmarkCrud,
  useCatalogCrud,
  usePublishDisclosure,
  useRateBenchmarks,
} from "@/services/platform";

const KINDS: { value: CatalogKind; label: string }[] = [
  { value: "categories", label: "Categories" },
  { value: "interests", label: "Interests" },
  { value: "niches", label: "Niches" },
  { value: "languages", label: "Languages" },
  { value: "cities", label: "Cities" },
  { value: "scene-comfort", label: "Scene comfort" },
  { value: "body-types", label: "Body types" },
];

const rowKey = (row: CatalogRow): string | number => row.id ?? row.code ?? "";

function CatalogList({ kind }: { kind: CatalogKind }) {
  const id = useId();
  const list = useAdminCatalog(kind);
  const { save, deactivate } = useCatalogCrud(kind);
  const [editing, setEditing] = useState<{
    id?: string | number;
    body: CatalogItemInput;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CatalogRow | null>(null);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">(
    "",
  );

  const cityForm = useFieldErrors(
    {
      state: { label: "State", required: true },
      stateCode: {
        label: "GST state code",
        required: true,
        rules: [
          pattern(/^\d{2}$/, "Enter the two-digit GST state code, e.g. 36."),
        ],
      },
    },
    {
      state: editing?.body.state ?? "",
      stateCode: editing?.body.stateCode ?? "",
    },
  );

  const open = (row?: CatalogRow) => {
    setError(null);
    setEditing({
      id: row ? rowKey(row) : undefined,
      body: {
        code: row?.code,
        labels: row?.labels ?? { en: "" },
        sort: row?.sort ?? 0,
        active: row?.active ?? true,
        ...(kind === "categories"
          ? { kind: row?.kind ?? "TALENT", track: row?.track ?? "BOTH" }
          : {}),
        ...(kind === "cities"
          ? { state: row?.state ?? "", stateCode: row?.stateCode ?? "" }
          : {}),
      } as CatalogItemInput,
    });
  };
  const set = (patch: Partial<CatalogItemInput>) =>
    setEditing((current) =>
      current ? { ...current, body: { ...current.body, ...patch } } : current,
    );

  const filtered = useMemo(() => {
    const items = list.data?.items ?? [];
    const q = filter.trim().toLowerCase();
    return items.filter((row) => {
      if (statusFilter === "active" && !row.active) return false;
      if (statusFilter === "inactive" && row.active) return false;
      if (!q) return true;
      return (
        row.labels.en.toLowerCase().includes(q) ||
        String(row.code ?? "")
          .toLowerCase()
          .includes(q) ||
        (row.state ?? "").toLowerCase().includes(q)
      );
    });
  }, [list.data, filter, statusFilter]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: open only reads kind (listed) and state setters
  const columns = useMemo<ColumnDef<CatalogRow, unknown>[]>(
    () => [
      {
        id: "label",
        header: "Name",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-foreground">
              {row.original.labels.en}
            </p>
            {row.original.code && (
              <p className="font-mono text-[11px] text-muted-foreground">
                {row.original.code}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "translations",
        header: "Translations",
        cell: ({ row }) => {
          const text = [row.original.labels.te, row.original.labels.hi]
            .filter(Boolean)
            .join(" · ");
          return (
            <span className="text-xs text-muted-foreground">
              {text || "No translations"}
            </span>
          );
        },
      },
      ...(kind === "categories"
        ? [
            {
              id: "meta",
              header: "Audience & Track",
              cell: ({ row }) => (
                <span className="text-xs text-muted-foreground">
                  {row.original.kind} / {row.original.track}
                </span>
              ),
            } satisfies ColumnDef<CatalogRow, unknown>,
          ]
        : kind === "cities"
          ? [
              {
                id: "meta",
                header: "State & GST",
                cell: ({ row }) => (
                  <span className="text-xs text-muted-foreground">
                    {row.original.state} ({row.original.stateCode})
                  </span>
                ),
              } satisfies ColumnDef<CatalogRow, unknown>,
            ]
          : []),
      {
        accessorKey: "sort",
        header: "Sort",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground">
            {getValue() as number}
          </span>
        ),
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
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => open(row.original)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit
            </Button>
            {row.original.active && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setRemoving(row.original)}
              >
                <Ban className="h-3.5 w-3.5" aria-hidden />
                Deactivate
              </Button>
            )}
          </div>
        ),
      },
    ],
    [kind],
  );

  return (
    <div className="space-y-4">
      <AdminToolbar
        hasActiveFilters={Boolean(filter.trim() || statusFilter)}
        onResetFilters={() => {
          setFilter("");
          setStatusFilter("");
        }}
        actions={
          <Button size="sm" onClick={() => open()}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add {KINDS.find((k) => k.value === kind)?.label.toLowerCase()}
          </Button>
        }
      >
        <Input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search name or code"
          aria-label="Filter items"
          icon={<Search className="h-4 w-4" aria-hidden />}
          wrapperClassName="w-full sm:w-72"
        />
        <OptionSelect
          value={statusFilter}
          onValueChange={(v) =>
            setStatusFilter(v as "" | "active" | "inactive")
          }
          options={[
            { value: "", label: "All statuses" },
            { value: "active", label: "Active only" },
            { value: "inactive", label: "Inactive only" },
          ]}
          aria-label="Status"
          className="sm:w-40"
        />
      </AdminToolbar>

      <DataTable
        caption={KINDS.find((k) => k.value === kind)?.label}
        columns={columns}
        data={filtered}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => list.refetch()}
        paginate={{ defaultPageSize: 10 }}
        getRowId={(row) => String(rowKey(row))}
        empty={{
          title: "No items",
          description: "No catalog items match your filter.",
          illustration: "records",
        }}
      />

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing?.id !== undefined ? "Edit item" : "New item"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3 px-2">
              {kind !== "cities" && (
                <Field
                  id={`${id}-code`}
                  label="Code"
                  hint="Stable identifier used by the apps (letters, digits, _)."
                >
                  <Input
                    id={`${id}-code`}
                    value={editing.body.code ?? ""}
                    disabled={editing.id !== undefined}
                    onChange={(e) =>
                      set({
                        code:
                          kind === "languages"
                            ? e.target.value.toLowerCase()
                            : e.target.value.toUpperCase(),
                      })
                    }
                  />
                </Field>
              )}
              <LabelsFields
                value={editing.body.labels}
                onChange={(labels: LocalizedLabels) => set({ labels })}
              />
              {kind === "categories" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id={`${id}-kind`} label="For">
                    <OptionSelect
                      id={`${id}-kind`}
                      value={editing.body.kind ?? "TALENT"}
                      onValueChange={(v) =>
                        set({ kind: v as "TALENT" | "COMPANY" })
                      }
                      options={[
                        { value: "TALENT", label: "Talent" },
                        { value: "COMPANY", label: "Companies" },
                      ]}
                    />
                  </Field>
                  <Field id={`${id}-track`} label="Track">
                    <OptionSelect
                      id={`${id}-track`}
                      value={editing.body.track ?? "BOTH"}
                      onValueChange={(v) =>
                        set({ track: v as "CREATOR" | "CASTING" | "BOTH" })
                      }
                      options={[
                        { value: "CREATOR", label: "Creator" },
                        { value: "CASTING", label: "Casting" },
                        { value: "BOTH", label: "Both" },
                      ]}
                    />
                  </Field>
                </div>
              )}
              {kind === "cities" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={`${id}-state`}
                    label="State"
                    required
                    error={cityForm.errors.state}
                  >
                    <Input
                      id={`${id}-state`}
                      value={editing.body.state ?? ""}
                      onChange={(e) => set({ state: e.target.value })}
                      onBlur={() => cityForm.touch("state")}
                    />
                  </Field>
                  <Field
                    id={`${id}-sc`}
                    label="GST state code"
                    required
                    error={cityForm.errors.stateCode}
                  >
                    <Input
                      id={`${id}-sc`}
                      inputMode="numeric"
                      maxLength={2}
                      value={editing.body.stateCode ?? ""}
                      onChange={(e) => set({ stateCode: e.target.value })}
                      onBlur={() => cityForm.touch("stateCode")}
                    />
                  </Field>
                </div>
              )}
              <div className="flex items-center gap-4">
                <Field id={`${id}-sort`} label="Sort" className="w-32">
                  <Input
                    id={`${id}-sort`}
                    type="number"
                    min={0}
                    value={editing.body.sort}
                    onChange={(e) => set({ sort: Number(e.target.value) || 0 })}
                  />
                </Field>
                <label className="mt-5 flex items-center gap-2 text-sm">
                  <Switch
                    checked={editing.body.active}
                    onCheckedChange={(active) => set({ active })}
                  />{" "}
                  Active
                </label>
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                <X className="h-4 w-4" aria-hidden />
                Cancel
              </Button>
              <Button
                loading={save.isPending}
                onClick={async () => {
                  if (!editing) return;
                  const body = {
                    ...editing.body,
                    labels: cleanLabels(editing.body.labels),
                  };
                  setError(null);
                  if (!body.labels.en)
                    return setError("Add an English label before saving.");
                  if (kind === "cities" && !cityForm.validate()) return;
                  if (!body.code) delete body.code;
                  try {
                    await save.mutateAsync({ id: editing.id, body });
                    setEditing(null);
                    cityForm.reset();
                  } catch (e) {
                    if (
                      !(
                        isApiError(e) && cityForm.setServerErrors(e.fieldErrors)
                      )
                    )
                      setError(errorMessage(e));
                  }
                }}
              >
                <Save className="h-4 w-4" aria-hidden />
                Save changes
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Deactivate “${removing?.labels.en}”?`}
        description="It is hidden from new selections; existing profiles and listings keep it."
        confirmLabel="Deactivate"
        loading={deactivate.isPending}
        onConfirm={async () => {
          if (removing) await deactivate.mutateAsync(rowKey(removing));
          setRemoving(null);
        }}
      />
    </div>
  );
}

function Disclosures() {
  const id = useId();
  const catalog = useCatalog();
  const publish = usePublishDisclosure();
  const [code, setCode] = useState("");
  const [body, setBody] = useState<LocalizedLabels>({ en: "" });
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      code: {
        label: "Code",
        required: true,
        rules: [
          pattern(
            /^[A-Z0-9_]{2,48}$/,
            "Use 2–48 capital letters, digits or underscores, e.g. ASCI_AD.",
          ),
        ],
      },
      en: { label: "English text", required: true },
    },
    { code: code.trim().toUpperCase(), en: body.en },
  );

  const isDirty = Boolean(
    code.trim() || body.en.trim() || body.te?.trim() || body.hi?.trim(),
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Section
        title="Published disclosures"
        description="Members accept specific versions, so published texts are immutable."
      >
        <ul className="divide-y divide-border text-sm">
          {(catalog.data?.disclosures ?? []).map((d) => (
            <li key={d.code} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium">
                    {d.code}
                  </span>
                  <Pill>v{d.version}</Pill>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCode(d.code);
                    setBody({ en: d.text });
                    form.reset();
                  }}
                >
                  New version
                </Button>
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {d.text}
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Publish new version"
        description="Draft a new disclosure version to publish."
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            const normalized = code.trim().toUpperCase();
            if (!form.validate()) return;
            try {
              await publish.mutateAsync({
                code: normalized,
                body: cleanLabels(body),
              });
              setCode("");
              setBody({ en: "" });
              form.reset();
              catalog.refetch();
            } catch (e) {
              if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                setError(errorMessage(e));
            }
          }}
        >
          <Field
            id={`${id}-code`}
            label="Code"
            required
            error={form.errors.code}
          >
            <Input
              id={`${id}-code`}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onBlur={() => form.touch("code")}
              placeholder="ASCI_AD"
            />
          </Field>
          {(["en", "te", "hi"] as const).map((lang) => (
            <Field
              key={lang}
              id={`${id}-${lang}`}
              label={
                lang === "en" ? "English" : lang === "te" ? "Telugu" : "Hindi"
              }
              required={lang === "en"}
              error={lang === "en" ? form.errors.en : undefined}
            >
              <Textarea
                id={`${id}-${lang}`}
                lang={lang}
                rows={3}
                maxLength={10_000}
                value={body[lang] ?? ""}
                onChange={(e) =>
                  setBody((current) => ({ ...current, [lang]: e.target.value }))
                }
                onBlur={lang === "en" ? () => form.touch("en") : undefined}
              />
            </Field>
          ))}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DirtyActionBar
            dirty={isDirty}
            submit
            saving={publish.isPending}
            saveLabel="Publish version"
            onCancel={() => {
              setCode("");
              setBody({ en: "" });
              setError(null);
              form.reset();
            }}
          />
        </form>
      </Section>
    </div>
  );
}

const TIERS: RateBenchmark["followerTier"][] = [
  "NANO",
  "MICRO",
  "MID",
  "MACRO",
  "MEGA",
];

function Benchmarks() {
  const id = useId();
  const benchmarks = useRateBenchmarks();
  const catalog = useCatalog();
  const { save, remove } = useBenchmarkCrud();
  const [draft, setDraft] = useState({
    categoryCode: "",
    followerTier: "MICRO" as RateBenchmark["followerTier"],
    min: "",
    max: "",
  });
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      categoryCode: { label: "Category", required: true },
      min: {
        label: "Minimum",
        required: true,
        rules: [number("Minimum", { min: 0 })],
      },
      max: {
        label: "Maximum",
        required: true,
        rules: [
          number("Maximum", { min: 0 }),
          (v: string) =>
            draft.min !== "" && Number(v) < Number(draft.min)
              ? "Must be the same as or higher than the minimum."
              : undefined,
        ],
      },
    },
    draft,
  );

  const isDirty = Boolean(draft.categoryCode || draft.min || draft.max);

  const columns = useMemo<ColumnDef<RateBenchmark, unknown>[]>(
    () => [
      {
        accessorKey: "categoryCode",
        header: "Category",
        cell: ({ getValue }) => (
          <span className="font-mono text-xs font-medium">
            {getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "followerTier",
        header: "Follower tier",
        cell: ({ getValue }) => <Pill>{getValue() as string}</Pill>,
      },
      {
        id: "city",
        header: "City",
        cell: ({ row }) =>
          row.original.cityId !== null ? `City #${row.original.cityId}` : "All",
      },
      {
        id: "range",
        header: "Rate range",
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            {formatPaise(row.original.minPaise)} –{" "}
            {formatPaise(row.original.maxPaise)}
          </span>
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

  return (
    <div className="space-y-4">
      <Section
        title="Add or update benchmark"
        description="Suggested rate ranges shown to talent by category and follower tier."
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            if (!form.validate()) return;
            const minPaise = rupeesToPaise(draft.min) ?? 0;
            const maxPaise = rupeesToPaise(draft.max) ?? 0;
            try {
              await save.mutateAsync({
                categoryCode: draft.categoryCode,
                followerTier: draft.followerTier,
                cityId: null,
                minPaise,
                maxPaise,
              });
              setDraft({ ...draft, categoryCode: "", min: "", max: "" });
              form.reset();
            } catch (e) {
              if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                setError(errorMessage(e));
            }
          }}
        >
          <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              id={`${id}-cat`}
              label="Category"
              required
              error={form.errors.categoryCode}
            >
              <OptionSelect
                id={`${id}-cat`}
                value={draft.categoryCode}
                onValueChange={(categoryCode) => {
                  setDraft({ ...draft, categoryCode });
                  form.touch("categoryCode");
                }}
                options={(catalog.data?.categories ?? [])
                  .filter((c) => c.kind === "TALENT")
                  .map((c) => ({ value: c.code, label: c.label }))}
                placeholder="Choose"
              />
            </Field>
            <Field id={`${id}-tier`} label="Follower tier" required>
              <OptionSelect
                id={`${id}-tier`}
                value={draft.followerTier}
                onValueChange={(v) =>
                  setDraft({
                    ...draft,
                    followerTier: v as RateBenchmark["followerTier"],
                  })
                }
                options={TIERS.map((t) => ({ value: t, label: t }))}
              />
            </Field>
            <Field
              id={`${id}-min`}
              label="Min (₹)"
              required
              error={form.errors.min}
            >
              <Input
                id={`${id}-min`}
                type="number"
                min={0}
                value={draft.min}
                onChange={(e) => setDraft({ ...draft, min: e.target.value })}
                onBlur={() => form.touch("min")}
              />
            </Field>
            <Field
              id={`${id}-max`}
              label="Max (₹)"
              required
              error={form.errors.max}
            >
              <Input
                id={`${id}-max`}
                type="number"
                min={0}
                value={draft.max}
                onChange={(e) => setDraft({ ...draft, max: e.target.value })}
                onBlur={() => form.touch("max")}
              />
            </Field>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DirtyActionBar
            dirty={isDirty}
            submit
            saving={save.isPending}
            onCancel={() => {
              setDraft({
                categoryCode: "",
                followerTier: "MICRO",
                min: "",
                max: "",
              });
              setError(null);
              form.reset();
            }}
          />
        </form>
      </Section>

      <DataTable
        caption="Rate benchmarks"
        columns={columns}
        data={benchmarks.data?.items ?? []}
        isLoading={benchmarks.isLoading}
        error={benchmarks.error}
        onRetry={() => benchmarks.refetch()}
        paginate={{ defaultPageSize: 10 }}
        getRowId={(row) => row.id}
        empty={{ title: "No benchmarks yet", illustration: "records" }}
      />
    </div>
  );
}

function CatalogAdmin() {
  const [params, setParams] = useUrlState(["tab"] as const);
  const tab = params.tab || "categories";
  return (
    <div className="space-y-4">
      <PageTitle
        title="Catalog"
        description="Reference data used by profiles, listings and search. Changes reach the apps within minutes."
      />
      <TabBar
        label="Catalog section"
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        items={[
          ...KINDS,
          { value: "disclosures", label: "Disclosures" },
          { value: "benchmarks", label: "Rate benchmarks" },
        ]}
      />
      {tab === "disclosures" ? (
        <Disclosures />
      ) : tab === "benchmarks" ? (
        <Benchmarks />
      ) : (
        <CatalogList key={tab} kind={tab as CatalogKind} />
      )}
    </div>
  );
}

export default function CatalogPage() {
  return (
    <RequirePermission permission="catalog.manage">
      <Suspense>
        <CatalogAdmin />
      </Suspense>
    </RequirePermission>
  );
}
