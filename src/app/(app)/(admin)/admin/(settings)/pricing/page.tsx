"use client";

/**
 * Pricing & plans (Admin): credit packs, plans, promotions, and dirty-gated
 * pricing settings + monthly revenue target with right-aligned Save/Cancel.
 */
import {
  type ReactNode,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import {
  cleanLabels,
  LabelsFields,
} from "@/app/(app)/(admin)/admin/(settings)/components/labels-fields";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { DirtyActionBar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { PricingListSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ban,
  Crown,
  Megaphone,
  Package,
  Pencil,
  Plus,
  Save,
  Settings as SettingsIcon,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { FormSkeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { TabBar } from "@/components/ui/tab-bar";
import { Textarea } from "@/components/ui/textarea";
import { useUrlState } from "@/hooks/use-url-state";
import { errorMessage } from "@/lib/api/errors";
import type {
  CreditPackRow,
  PlanRow,
  PricingSettings,
  PromotionProductRow,
} from "@/lib/api/types";
import {
  formatDate,
  formatPaise,
  humanize,
  paiseToRupees,
  rupeesToPaise,
  toDateInput,
} from "@/lib/format";
import {
  type PackInput,
  type PlanInput,
  useCreditPacks,
  usePackCrud,
  usePlanCrud,
  usePlans,
  usePricingSettings,
  usePromotionProducts,
  useRevenueTarget,
  useSavePricingSettings,
  useSavePromotionProduct,
  useSaveRevenueTarget,
} from "@/services/admin";

const CODE = /^[A-Z0-9_]{2,48}$/;

function EditorDialog({
  open,
  title,
  onOpenChange,
  onSave,
  saving,
  error,
  children,
}: {
  open: boolean;
  title: string;
  onOpenChange: (open: boolean) => void;
  onSave: () => void;
  saving: boolean;
  error: string | null;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 px-2">
          {children}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" aria-hidden />
              Cancel
            </Button>
            <Button loading={saving} onClick={onSave}>
              <Save className="h-4 w-4" aria-hidden />
              Save changes
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Packs() {
  const id = useId();
  const packs = useCreditPacks();
  const { save, remove } = usePackCrud();
  const [editing, setEditing] = useState<{
    id?: string;
    body: PackInput;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState<CreditPackRow | null>(null);

  const open = (row?: CreditPackRow) => {
    setError(null);
    setEditing(
      row
        ? {
            id: row.id,
            body: {
              code: row.code,
              labels: row.labels,
              credits: row.credits,
              pricePaise: row.pricePaise,
              active: row.active,
              sort: row.sort,
              validFrom: row.validFrom,
              validTo: row.validTo,
              isPopular: row.isPopular,
            },
          }
        : {
            body: {
              isPopular: false,
              code: "",
              labels: { en: "" },
              credits: 10,
              pricePaise: 0,
              active: true,
              sort: 0,
              validFrom: null,
              validTo: null,
            },
          },
    );
  };
  const set = (patch: Partial<PackInput>) =>
    setEditing((current) =>
      current ? { ...current, body: { ...current.body, ...patch } } : current,
    );

  return (
    <Section
      title="Credit packs"
      actions={
        <Button size="sm" onClick={() => open()}>
          <Plus className="h-4 w-4" aria-hidden />
          New pack
        </Button>
      }
    >
      <QueryState
        query={packs}
        skeleton={<PricingListSkeleton />}
        isEmpty={(d) => d.items.length === 0}
        empty={{ title: "No credit packs", illustration: "payments" }}
      >
        {(data) => (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 text-sm">
            {data.items.map((pack) => (
              <li
                key={pack.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-raised/30 p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">
                      {pack.labels.en}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {pack.code}
                      </span>
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {pack.isPopular && <Pill tone="info">Popular</Pill>}
                      <Pill tone={pack.active ? "success" : "neutral"}>
                        {pack.active ? "Active" : "Inactive"}
                      </Pill>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {pack.credits} credits · {formatPaise(pack.pricePaise)} +
                    GST
                    {(pack.validFrom || pack.validTo) &&
                      ` · ${formatDate(pack.validFrom)} – ${formatDate(pack.validTo)}`}
                  </p>
                </div>
                <div className="flex items-center justify-end gap-1 border-t border-border/60 pt-2">
                  <Button size="sm" variant="ghost" onClick={() => open(pack)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Edit
                  </Button>
                  {pack.active && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeactivating(pack)}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden />
                      Deactivate
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <EditorDialog
        open={editing !== null}
        title={editing?.id ? "Edit credit pack" : "New credit pack"}
        onOpenChange={(o) => !o && setEditing(null)}
        saving={save.isPending}
        error={error}
        onSave={async () => {
          if (!editing) return;
          const body = {
            ...editing.body,
            code: editing.body.code.trim().toUpperCase(),
            labels: cleanLabels(editing.body.labels),
          };
          if (!CODE.test(body.code))
            return setError("Code: 2–48 capital letters, digits or _.");
          if (!body.labels.en) return setError("Add an English label.");
          if (body.validFrom && body.validTo && body.validFrom > body.validTo)
            return setError("Valid-to must be after valid-from.");
          try {
            await save.mutateAsync({ id: editing.id, body });
            setEditing(null);
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      >
        {editing && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                id={`${id}-code`}
                label="Code"
                error={
                  editing.body.code.length > 0 &&
                  !CODE.test(editing.body.code.trim().toUpperCase())
                    ? "2–48 capital letters, digits or _."
                    : undefined
                }
                required
              >
                <Input
                  id={`${id}-code`}
                  value={editing.body.code}
                  onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                />
              </Field>
              <Field id={`${id}-credits`} label="Credits" required>
                <Input
                  id={`${id}-credits`}
                  type="number"
                  min={1}
                  value={editing.body.credits}
                  onChange={(e) =>
                    set({ credits: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </Field>
              <Field id={`${id}-price`} label="Price before GST (₹)" required>
                <Input
                  id={`${id}-price`}
                  type="number"
                  min={0}
                  value={paiseToRupees(editing.body.pricePaise)}
                  onChange={(e) =>
                    set({ pricePaise: rupeesToPaise(e.target.value) ?? 0 })
                  }
                />
              </Field>
            </div>
            <LabelsFields
              value={editing.body.labels}
              onChange={(labels) => set({ labels })}
            />
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={editing.body.isPopular ?? false}
                onCheckedChange={(isPopular) => set({ isPopular })}
              />{" "}
              Show the POPULAR tag
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id={`${id}-from`} label="Valid from">
                <DatePicker
                  id={`${id}-from`}
                  value={toDateInput(editing.body.validFrom)}
                  max={toDateInput(editing.body.validTo) || undefined}
                  placeholder="Start date"
                  onChange={(nextDate) =>
                    set({
                      validFrom: nextDate
                        ? new Date(`${nextDate}T00:00:00+05:30`).toISOString()
                        : null,
                    })
                  }
                />
              </Field>
              <Field id={`${id}-to`} label="Valid to">
                <DatePicker
                  id={`${id}-to`}
                  value={toDateInput(editing.body.validTo)}
                  min={toDateInput(editing.body.validFrom) || undefined}
                  placeholder="End date"
                  onChange={(nextDate) =>
                    set({
                      validTo: nextDate
                        ? new Date(`${nextDate}T23:59:59+05:30`).toISOString()
                        : null,
                    })
                  }
                />
              </Field>
              <Field id={`${id}-sort`} label="Sort">
                <Input
                  id={`${id}-sort`}
                  type="number"
                  min={0}
                  value={editing.body.sort}
                  onChange={(e) => set({ sort: Number(e.target.value) || 0 })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={editing.body.active}
                onCheckedChange={(active) => set({ active })}
              />{" "}
              Active
            </label>
          </>
        )}
      </EditorDialog>
      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.labels.en}?`}
        description="It disappears from the catalog. Past orders keep their details."
        confirmLabel="Deactivate"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (deactivating) await remove.mutateAsync(deactivating.id);
          setDeactivating(null);
        }}
      />
    </Section>
  );
}

const PERK_SWITCHES = [
  { key: "exports", label: "Applicant and shortlist exports" },
  { key: "verifiedClientBadge", label: "Verified client badge" },
  { key: "prioritySupport", label: "Priority support" },
];

function Plans() {
  const id = useId();
  const plans = usePlans();
  const { save, remove } = usePlanCrud();
  const [editing, setEditing] = useState<{
    id?: string;
    body: PlanInput;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState<PlanRow | null>(null);

  const open = (row?: PlanRow) => {
    setError(null);
    setEditing(
      row
        ? {
            id: row.id,
            body: {
              code: row.code,
              labels: row.labels,
              pricePaise: row.pricePaise,
              interval: row.interval,
              creditsPerPeriod: row.creditsPerPeriod,
              featuredListingsPerPeriod: row.featuredListingsPerPeriod,
              perks: row.perks ?? {},
              active: row.active,
              sort: row.sort,
            },
          }
        : {
            body: {
              code: "",
              labels: { en: "" },
              pricePaise: 0,
              interval: "MONTH",
              creditsPerPeriod: 10,
              featuredListingsPerPeriod: 0,
              perks: {},
              active: true,
              sort: 0,
            },
          },
    );
  };
  const set = (patch: Partial<PlanInput>) =>
    setEditing((current) =>
      current ? { ...current, body: { ...current.body, ...patch } } : current,
    );
  // Unknown perk keys are kept as they are.
  const setPerk = (key: string, value: string | number | boolean) =>
    set({ perks: { ...editing?.body.perks, [key]: value } });

  return (
    <Section
      title="Plans"
      actions={
        <Button size="sm" onClick={() => open()}>
          <Plus className="h-4 w-4" aria-hidden />
          New plan
        </Button>
      }
    >
      <QueryState
        query={plans}
        skeleton={<PricingListSkeleton />}
        isEmpty={(d) => d.items.length === 0}
        empty={{ title: "No plans", illustration: "payments" }}
      >
        {(data) => (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 text-sm">
            {data.items.map((plan) => (
              <li
                key={plan.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-raised/30 p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">
                      {plan.labels.en}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {plan.code}
                      </span>
                    </p>
                    <Pill tone={plan.active ? "success" : "neutral"}>
                      {plan.active ? "Active" : "Inactive"}
                    </Pill>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatPaise(plan.pricePaise)} + GST per{" "}
                    {humanize(plan.interval).toLowerCase()} ·{" "}
                    {plan.creditsPerPeriod} credits ·{" "}
                    {plan.featuredListingsPerPeriod} featured
                  </p>
                </div>
                <div className="flex items-center justify-end gap-1 border-t border-border/60 pt-2">
                  <Button size="sm" variant="ghost" onClick={() => open(plan)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Edit
                  </Button>
                  {plan.active && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeactivating(plan)}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden />
                      Deactivate
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <EditorDialog
        open={editing !== null}
        title={editing?.id ? "Edit plan" : "New plan"}
        onOpenChange={(o) => !o && setEditing(null)}
        saving={save.isPending}
        error={error}
        onSave={async () => {
          if (!editing) return;
          const body = {
            ...editing.body,
            code: editing.body.code.trim().toUpperCase(),
            labels: cleanLabels(editing.body.labels),
          };
          if (!CODE.test(body.code))
            return setError("Code: 2–48 capital letters, digits or _.");
          if (!body.labels.en) return setError("Add an English label.");
          try {
            await save.mutateAsync({ id: editing.id, body });
            setEditing(null);
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      >
        {editing && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                id={`${id}-code`}
                label="Code"
                error={
                  editing.body.code.length > 0 &&
                  !CODE.test(editing.body.code.trim().toUpperCase())
                    ? "2–48 capital letters, digits or _."
                    : undefined
                }
                required
              >
                <Input
                  id={`${id}-code`}
                  value={editing.body.code}
                  onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                />
              </Field>
              <Field id={`${id}-price`} label="Price before GST (₹)" required>
                <Input
                  id={`${id}-price`}
                  type="number"
                  min={0}
                  value={paiseToRupees(editing.body.pricePaise)}
                  onChange={(e) =>
                    set({ pricePaise: rupeesToPaise(e.target.value) ?? 0 })
                  }
                />
              </Field>
              <Field id={`${id}-interval`} label="Billing interval">
                <OptionSelect
                  id={`${id}-interval`}
                  value={editing.body.interval}
                  onValueChange={(v) =>
                    set({ interval: v as PlanInput["interval"] })
                  }
                  options={[
                    { value: "MONTH", label: "Monthly" },
                    { value: "QUARTER", label: "Quarterly" },
                    { value: "YEAR", label: "Yearly" },
                  ]}
                />
              </Field>
              <Field id={`${id}-credits`} label="Credits per period">
                <Input
                  id={`${id}-credits`}
                  type="number"
                  min={0}
                  value={editing.body.creditsPerPeriod}
                  onChange={(e) =>
                    set({
                      creditsPerPeriod: Math.max(
                        0,
                        Number(e.target.value) || 0,
                      ),
                    })
                  }
                />
              </Field>
              <Field id={`${id}-featured`} label="Featured listings per period">
                <Input
                  id={`${id}-featured`}
                  type="number"
                  min={0}
                  value={editing.body.featuredListingsPerPeriod}
                  onChange={(e) =>
                    set({
                      featuredListingsPerPeriod: Math.max(
                        0,
                        Number(e.target.value) || 0,
                      ),
                    })
                  }
                />
              </Field>
              <Field id={`${id}-sort`} label="Sort">
                <Input
                  id={`${id}-sort`}
                  type="number"
                  min={0}
                  value={editing.body.sort}
                  onChange={(e) => set({ sort: Number(e.target.value) || 0 })}
                />
              </Field>
            </div>
            <Field
              id={`${id}-features`}
              label="Features"
              hint="One per line, as companies see them."
            >
              <Textarea
                id={`${id}-features`}
                rows={5}
                value={String(editing.body.perks?.features ?? "")}
                onChange={(e) => setPerk("features", e.target.value)}
              />
            </Field>
            <Field id={`${id}-seats`} label="Team seats">
              <Input
                id={`${id}-seats`}
                type="number"
                min={1}
                value={Number(editing.body.perks?.seats ?? 1)}
                onChange={(e) =>
                  setPerk("seats", Math.max(1, Number(e.target.value) || 1))
                }
              />
            </Field>
            {PERK_SWITCHES.map((perk) => (
              <label key={perk.key} className="flex items-center gap-2 text-sm">
                <Switch
                  checked={editing.body.perks?.[perk.key] === true}
                  onCheckedChange={(on) => setPerk(perk.key, on)}
                />{" "}
                {perk.label}
              </label>
            ))}
            <LabelsFields
              value={editing.body.labels}
              onChange={(labels) => set({ labels })}
            />
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={editing.body.active}
                onCheckedChange={(active) => set({ active })}
              />{" "}
              Active
            </label>
          </>
        )}
      </EditorDialog>
      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.labels.en}?`}
        description="New subscriptions stop; existing ones run until they end."
        confirmLabel="Deactivate"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (deactivating) await remove.mutateAsync(deactivating.id);
          setDeactivating(null);
        }}
      />
    </Section>
  );
}

const SETTINGS: {
  key: keyof PricingSettings;
  api: string;
  label: string;
  unit?: "rupees" | "percent";
}[] = [
  {
    key: "unlockCost",
    api: "unlock_cost",
    label: "Credits per applicant unlock",
  },
  {
    key: "outreachCostLow",
    api: "outreach_cost_low",
    label: "Credits per direct outreach (up to the threshold)",
  },
  {
    key: "outreachCostHigh",
    api: "outreach_cost_high",
    label: "Credits per direct outreach (above the threshold)",
  },
  {
    key: "outreachFollowerThreshold",
    api: "outreach_follower_threshold",
    label: "Direct outreach follower threshold",
  },
  {
    key: "refundWindowHours",
    api: "refund_window_hours",
    label: "No-reply refund window (hours)",
  },
  {
    key: "signupFreeCredits",
    api: "signup_free_credits",
    label: "Free credits after verification",
  },
  {
    key: "gstRateBps",
    api: "gst_rate_bps",
    label: "GST rate (%)",
    unit: "percent",
  },
  {
    key: "sellerStateCode",
    api: "seller_state_code",
    label: "Seller GST state code",
  },
];

function toDraftMap(data: PricingSettings): Record<string, string> {
  return Object.fromEntries(
    SETTINGS.map((s) => {
      const value = data[s.key];
      if (s.unit === "rupees") return [s.key, paiseToRupees(value as number)];
      if (s.unit === "percent") return [s.key, String((value as number) / 100)];
      return [s.key, String(value)];
    }),
  );
}

function Settings() {
  const id = useId();
  const settings = usePricingSettings();
  const save = useSavePricingSettings();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);

  const initialDraft = useMemo(
    () => (settings.data ? toDraftMap(settings.data) : {}),
    [settings.data],
  );

  useEffect(() => {
    if (settings.data) setDraft(toDraftMap(settings.data));
  }, [settings.data]);

  const isDirty = useMemo(
    () =>
      Boolean(settings.data) &&
      SETTINGS.some(
        (s) => (draft[s.key] ?? "") !== (initialDraft[s.key] ?? ""),
      ),
    [settings.data, draft, initialDraft],
  );

  const payload = (): Record<string, number | string> | null => {
    const out: Record<string, number | string> = {};
    for (const s of SETTINGS) {
      const raw = draft[s.key] ?? "";
      if (s.key === "sellerStateCode") {
        if (!/^\d{2}$/.test(raw)) return null;
        out[s.api] = raw;
        continue;
      }
      const number = Number(raw);
      if (raw === "" || !Number.isFinite(number) || number < 0) return null;
      out[s.api] =
        s.unit === "rupees"
          ? (rupeesToPaise(number) ?? 0)
          : s.unit === "percent"
            ? Math.round(number * 100)
            : Math.round(number);
    }
    return out;
  };
  const valid = payload() !== null;

  return (
    <Section
      title="Pricing settings"
      description="Changes apply immediately to new unlocks and orders."
    >
      <QueryState query={settings} skeleton={<FormSkeleton rows={4} />}>
        {() => (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid) setConfirm(true);
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SETTINGS.map((s) => {
                const raw = draft[s.key] ?? "";
                const fieldErr =
                  s.key === "sellerStateCode"
                    ? raw.length > 0 && !/^\d{2}$/.test(raw)
                      ? "Enter a 2-digit GST state code (e.g. 36)."
                      : undefined
                    : raw.length > 0 &&
                        (!Number.isFinite(Number(raw)) || Number(raw) < 0)
                      ? "Enter a non-negative number."
                      : undefined;
                return (
                  <Field
                    key={s.key}
                    id={`${id}-${s.key}`}
                    label={s.label}
                    error={fieldErr}
                  >
                    <Input
                      id={`${id}-${s.key}`}
                      type={s.key === "sellerStateCode" ? "text" : "number"}
                      min={0}
                      step={s.unit ? "0.01" : "1"}
                      value={raw}
                      onChange={(e) =>
                        setDraft((current) => ({
                          ...current,
                          [s.key]: e.target.value,
                        }))
                      }
                    />
                  </Field>
                );
              })}
            </div>
            {!valid && (
              <p className="text-xs text-destructive">
                Every value must be a non-negative number; the state code has
                two digits.
              </p>
            )}
            <DirtyActionBar
              dirty={isDirty}
              submit
              disabled={!valid}
              onCancel={() => setDraft(initialDraft)}
            />
          </form>
        )}
      </QueryState>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Save pricing settings?"
        description="This changes what companies pay from now on. The change is audited."
        confirmLabel="Save changes"
        loading={save.isPending}
        onConfirm={async () => {
          const body = payload();
          if (body) await save.mutateAsync(body);
          setConfirm(false);
        }}
      />
    </Section>
  );
}

/** Fixed promotion products (Featured, Top of search): price, days, active. */
function Promotions() {
  const id = useId();
  const products = usePromotionProducts();
  const save = useSavePromotionProduct();
  const [editing, setEditing] = useState<PromotionProductRow | null>(null);
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const open = (row: PromotionProductRow) => {
    setError(null);
    setEditing(row);
    setPrice(paiseToRupees(row.pricePaise));
  };
  const pricePaise = rupeesToPaise(Number(price));
  const valid =
    editing !== null &&
    pricePaise !== null &&
    pricePaise >= 0 &&
    editing.days >= 1 &&
    editing.days <= 90 &&
    editing.labels.en.trim().length > 0;

  return (
    <Section
      title="Promotions"
      description="What companies pay to feature a post or put it at the top of search. Prices are before GST."
    >
      <QueryState query={products} skeleton={<PricingListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No promotion products.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.items.map((product) => (
                <li
                  key={product.code}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">
                        {product.labels.en}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          {product.code}
                        </span>
                      </p>
                      <Pill tone={product.active ? "success" : "neutral"}>
                        {product.active ? "Active" : "Inactive"}
                      </Pill>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {product.kind === "FEATURED"
                        ? "Featured"
                        : "Top of search"}{" "}
                      · {product.days} days · {formatPaise(product.pricePaise)}{" "}
                      + GST
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => open(product)}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Edit
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
      <EditorDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={`Edit ${editing?.labels.en ?? "promotion"}`}
        error={error}
        saving={save.isPending}
        onSave={async () => {
          if (!editing || pricePaise === null) return;
          if (!valid) {
            setError("Enter a name, a price and 1 to 90 days.");
            return;
          }
          setError(null);
          try {
            await save.mutateAsync({ ...editing, pricePaise });
            setEditing(null);
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      >
        {editing && (
          <>
            <LabelsFields
              value={editing.labels}
              onChange={(labels) => setEditing({ ...editing, labels })}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`${id}-price`} label="Price (₹, before GST)">
                <Input
                  id={`${id}-price`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
              <Field id={`${id}-days`} label="Days">
                <Input
                  id={`${id}-days`}
                  type="number"
                  min={1}
                  max={90}
                  value={editing.days}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      days: Number(e.target.value) || 0,
                    })
                  }
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={editing.active}
                onCheckedChange={(active) => setEditing({ ...editing, active })}
              />{" "}
              Active
            </label>
          </>
        )}
      </EditorDialog>
    </Section>
  );
}

/** Monthly revenue target shown on the dashboard chart. */
function RevenueTarget() {
  const id = useId();
  const target = useRevenueTarget();
  const save = useSaveRevenueTarget();
  const savedValue = target.data?.revenueTargetPaise
    ? paiseToRupees(target.data.revenueTargetPaise)
    : "";
  const [value, setValue] = useState(savedValue);

  useEffect(() => {
    setValue(savedValue);
  }, [savedValue]);

  const paise = value.trim() === "" ? null : rupeesToPaise(Number(value));
  const invalid = value.trim() !== "" && (paise === null || paise < 100);
  const isDirty = target.data !== undefined && value !== savedValue;

  return (
    <Section
      title="Monthly revenue target"
      description="Shown as a target line on the dashboard. Leave empty to hide it."
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalid) save.mutate(paise);
        }}
      >
        <Field
          id={`${id}-target`}
          label="Target (₹)"
          error={invalid ? "Enter at least ₹1, or leave it empty." : undefined}
        >
          <Input
            id={`${id}-target`}
            type="number"
            min={1}
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            wrapperClassName="w-full sm:w-64"
          />
        </Field>
        <DirtyActionBar
          dirty={isDirty}
          submit
          saving={save.isPending}
          disabled={invalid}
          onCancel={() => setValue(savedValue)}
        />
      </form>
    </Section>
  );
}

function Pricing() {
  const [params, setParams] = useUrlState(["tab"] as const);
  const tab = (params.tab || "packs") as
    | "packs"
    | "plans"
    | "promotions"
    | "settings";
  return (
    <div className="space-y-4">
      <PageTitle
        title="Pricing & plans"
        description="Manage credit packs, subscription plans and global billing settings."
      />
      <TabBar
        label="Pricing section"
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        items={[
          {
            value: "packs",
            label: "Credit packs",
            icon: <Package className="h-4 w-4" aria-hidden />,
          },
          {
            value: "plans",
            label: "Plans",
            icon: <Crown className="h-4 w-4" aria-hidden />,
          },
          {
            value: "promotions",
            label: "Promotions",
            icon: <Megaphone className="h-4 w-4" aria-hidden />,
          },
          {
            value: "settings",
            label: "Settings",
            icon: <SettingsIcon className="h-4 w-4" aria-hidden />,
          },
        ]}
      />
      {tab === "packs" && <Packs />}
      {tab === "plans" && <Plans />}
      {tab === "promotions" && <Promotions />}
      {tab === "settings" && (
        <div className="space-y-4">
          <Settings />
          <RevenueTarget />
        </div>
      )}
    </div>
  );
}

export default function PricingPage() {
  return (
    <RequirePermission permission="pricing.manage">
      <Suspense>
        <Pricing />
      </Suspense>
    </RequirePermission>
  );
}
