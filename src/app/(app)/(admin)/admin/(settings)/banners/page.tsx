"use client";

/**
 * Banners (Admin): image, placement, audience, locales, schedule and order,
 * with placement filter, pagination, and right-aligned actions.
 */
import type { ColumnDef } from "@tanstack/react-table";
import { length, url } from "@truecasting/validation";
import { useId, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import {
  Field,
  PageHeaderActions,
  PageTitle,
} from "@/components/common/page-parts";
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
import { FileUpload } from "@/components/ui/file-upload";
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { RequiredMark } from "@/components/ui/label";
import { MediaPreview } from "@/components/ui/media-viewer";
import { MultiSelect } from "@/components/ui/multi-select";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type {
  BannerInput,
  BannerPlacement,
  BannerRow,
  Locale,
  MediaView,
} from "@/lib/api/types";
import { formatDateTime, humanize } from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { viewDocument } from "@/services/admin";
import { useBannerCrud, useBanners } from "@/services/platform";

const PLACEMENTS: BannerPlacement[] = [
  "TALENT_HOME",
  "COMPANY_HOME",
  "COLLAB_FEED",
  "CASTING_FEED",
  "WEB_LANDING",
];

const toLocalInput = (iso: string) => {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
const fromLocalInput = (value: string) => new Date(value).toISOString();

function blank(): BannerInput {
  const start = new Date();
  const end = new Date(start.getTime() + 14 * 86_400_000);
  return {
    title: "",
    imageMediaId: "",
    deepLink: null,
    placement: "COLLAB_FEED",
    audience: "ALL",
    locales: [],
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    sort: 0,
    active: true,
  };
}

function BannerPreview({ mediaId }: { mediaId: string }) {
  const [media, setMedia] = useState<MediaView | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!mediaId) return null;
  if (media)
    return (
      <MediaPreview
        media={media}
        className="max-h-40 w-full"
        alt="Banner preview"
      />
    );
  return (
    <div className="flex items-center gap-2 text-sm">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          viewDocument(mediaId)
            .then(setMedia)
            .catch((e: unknown) => setError(errorMessage(e)))
        }
      >
        Show image
      </Button>
      {error && <span className="text-destructive">{error}</span>}
    </div>
  );
}

function Banners() {
  const id = useId();
  const banners = useBanners();
  const { save, remove } = useBannerCrud();
  const [placementFilter, setPlacementFilter] = useState<string>("");
  const [editing, setEditing] = useState<{
    id?: string;
    body: BannerInput;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<BannerRow | null>(null);
  const httpsLink = url(
    "Enter a link starting with https:// or truecasting://.",
  );
  const form = useFieldErrors(
    {
      title: {
        label: "Title",
        required: true,
        rules: [length("Title", { min: 2, max: 120 })],
      },
      endsAt: {
        label: "End",
        required: true,
        rules: [
          (v: string) =>
            editing && v <= editing.body.startsAt
              ? "The end must be after the start."
              : undefined,
        ],
      },
      deepLink: {
        label: "Deep link",
        rules: [
          (v: string) =>
            v.startsWith("truecasting://") ? undefined : httpsLink(v),
        ],
      },
    },
    {
      title: editing?.body.title ?? "",
      endsAt: editing?.body.endsAt ?? "",
      deepLink: editing?.body.deepLink ?? "",
    },
  );

  const visibleItems = useMemo(() => {
    const items = banners.data?.items ?? [];
    return items
      .filter((b) => !placementFilter || b.placement === placementFilter)
      .sort(
        (a, b) => a.placement.localeCompare(b.placement) || a.sort - b.sort,
      );
  }, [banners.data, placementFilter]);

  const bodyOf = (row: BannerRow): BannerInput => ({
    title: row.title,
    imageMediaId: row.imageMediaId,
    deepLink: row.deepLink,
    placement: row.placement,
    audience: row.audience,
    locales: row.locales,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    sort: row.sort,
    active: row.active,
  });

  const move = async (banner: BannerRow, direction: -1 | 1) => {
    const siblings = (banners.data?.items ?? [])
      .filter((b) => b.placement === banner.placement)
      .sort((a, b) => a.sort - b.sort);
    const index = siblings.findIndex((b) => b.id === banner.id);
    if (index < 0) return;
    const other = siblings[index + direction];
    if (!other) return;
    const a = banner.sort === other.sort ? index + direction : other.sort;
    const b = banner.sort === other.sort ? index : banner.sort;
    await save.mutateAsync({
      id: banner.id,
      body: { ...bodyOf(banner), sort: a },
    });
    await save.mutateAsync({
      id: other.id,
      body: { ...bodyOf(other), sort: b },
    });
  };

  const set = (patch: Partial<BannerInput>) =>
    setEditing((current) =>
      current ? { ...current, body: { ...current.body, ...patch } } : current,
    );

  const newBannerButton = (
    <Button
      size="sm"
      onClick={() => {
        setError(null);
        setEditing({ body: blank() });
      }}
    >
      <Plus className="h-3.5 w-3.5" aria-hidden />
      New banner
    </Button>
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: move/bodyOf only read banners.data (listed) and the stable mutateAsync
  const columns = useMemo<ColumnDef<BannerRow, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Banner",
        cell: ({ row }) => (
          <div className="min-w-48">
            <p className="font-medium text-foreground">{row.original.title}</p>
            <p className="text-xs text-muted-foreground">
              {humanize(row.original.audience)} ·{" "}
              {row.original.locales.length
                ? row.original.locales.join(", ")
                : "all languages"}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "placement",
        header: "Placement",
        cell: ({ getValue }) => <Pill>{humanize(getValue() as string)}</Pill>,
      },
      {
        id: "schedule",
        header: "Schedule",
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {formatDateTime(row.original.startsAt)} –{" "}
            {formatDateTime(row.original.endsAt)}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const banner = row.original;
          const live =
            banner.active &&
            Date.parse(banner.startsAt) <= Date.now() &&
            Date.parse(banner.endsAt) > Date.now();
          return (
            <Pill tone={live ? "success" : "neutral"}>
              {live ? "Live" : banner.active ? "Scheduled" : "Inactive"}
            </Pill>
          );
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const banner = row.original;
          const siblings = (banners.data?.items ?? [])
            .filter((b) => b.placement === banner.placement)
            .sort((a, b) => a.sort - b.sort);
          const idx = siblings.findIndex((b) => b.id === banner.id);
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Move up"
                disabled={idx <= 0 || save.isPending}
                onClick={() => move(banner, -1)}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Move down"
                disabled={
                  idx < 0 || idx === siblings.length - 1 || save.isPending
                }
                onClick={() => move(banner, 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setError(null);
                  setEditing({ id: banner.id, body: bodyOf(banner) });
                }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDeleting(banner)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Delete
              </Button>
            </div>
          );
        },
      },
    ],
    [banners.data, save.isPending],
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{newBannerButton}</PageHeaderActions>
      <PageTitle
        title="Banners"
        description="Shown within their schedule. The mobile app displays the Collab feed and Casting feed placements today; the others are stored but not rendered."
        actions={
          <div className="flex justify-end lg:hidden">{newBannerButton}</div>
        }
      />

      <AdminToolbar
        hasActiveFilters={Boolean(placementFilter)}
        onResetFilters={() => setPlacementFilter("")}
      >
        <OptionSelect
          value={placementFilter}
          onValueChange={setPlacementFilter}
          options={[
            { value: "", label: "All placements" },
            ...PLACEMENTS.map((p) => ({ value: p, label: humanize(p) })),
          ]}
          aria-label="Filter by placement"
          className="sm:w-56"
        />
      </AdminToolbar>

      <DataTable
        caption="Banners"
        columns={columns}
        data={visibleItems}
        isLoading={banners.isLoading}
        error={banners.error}
        onRetry={() => banners.refetch()}
        paginate={{ defaultPageSize: 10 }}
        getRowId={(row) => row.id}
        empty={{ title: "No banners yet", illustration: "records" }}
      />

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Edit banner" : "New banner"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3 px-2">
              <Field
                id={`${id}-title`}
                label="Title"
                required
                error={form.errors.title}
              >
                <Input
                  id={`${id}-title`}
                  maxLength={120}
                  value={editing.body.title}
                  onChange={(e) => set({ title: e.target.value })}
                  onBlur={() => form.touch("title")}
                />
              </Field>
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Image
                  <RequiredMark />
                </p>
                <BannerPreview
                  key={editing.body.imageMediaId}
                  mediaId={editing.body.imageMediaId}
                />
                <FileUpload
                  kind="BANNER"
                  label={
                    editing.body.imageMediaId ? "Replace image" : "Upload image"
                  }
                  onUploaded={(media) => set({ imageMediaId: media.id })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`${id}-placement`} label="Placement">
                  <OptionSelect
                    id={`${id}-placement`}
                    value={editing.body.placement}
                    onValueChange={(v) =>
                      set({ placement: v as BannerPlacement })
                    }
                    options={PLACEMENTS.map((p) => ({
                      value: p,
                      label: humanize(p),
                    }))}
                  />
                </Field>
                <Field id={`${id}-audience`} label="Audience">
                  <OptionSelect
                    id={`${id}-audience`}
                    value={editing.body.audience}
                    onValueChange={(v) =>
                      set({ audience: v as BannerInput["audience"] })
                    }
                    options={[
                      { value: "ALL", label: "Everyone" },
                      { value: "TALENT", label: "Talent" },
                      { value: "COMPANY", label: "Companies" },
                    ]}
                  />
                </Field>
                <Field id={`${id}-start`} label="Starts" required>
                  <Input
                    id={`${id}-start`}
                    type="datetime-local"
                    value={toLocalInput(editing.body.startsAt)}
                    onChange={(e) =>
                      e.target.value &&
                      set({ startsAt: fromLocalInput(e.target.value) })
                    }
                  />
                </Field>
                <Field
                  id={`${id}-end`}
                  label="Ends"
                  required
                  error={form.errors.endsAt}
                >
                  <Input
                    id={`${id}-end`}
                    type="datetime-local"
                    value={toLocalInput(editing.body.endsAt)}
                    onChange={(e) =>
                      e.target.value &&
                      set({ endsAt: fromLocalInput(e.target.value) })
                    }
                    onBlur={() => form.touch("endsAt")}
                  />
                </Field>
                <Field
                  id={`${id}-link`}
                  label="Deep link"
                  hint="Optional, e.g. truecasting://listings/<id> or a https URL."
                  error={form.errors.deepLink}
                >
                  <Input
                    id={`${id}-link`}
                    maxLength={300}
                    value={editing.body.deepLink ?? ""}
                    onChange={(e) => set({ deepLink: e.target.value || null })}
                    onBlur={() => form.touch("deepLink")}
                  />
                </Field>
                <Field id={`${id}-sort`} label="Order">
                  <Input
                    id={`${id}-sort`}
                    type="number"
                    min={0}
                    max={1000}
                    value={editing.body.sort}
                    onChange={(e) => set({ sort: Number(e.target.value) || 0 })}
                  />
                </Field>
              </div>
              <Field
                id={`${id}-locales`}
                label="Languages"
                hint="None selected shows the banner in every language."
              >
                <MultiSelect<Locale>
                  id={`${id}-locales`}
                  aria-label="Languages"
                  options={[
                    { value: "en", label: "English" },
                    { value: "te", label: "Telugu" },
                    { value: "hi", label: "Hindi" },
                  ]}
                  value={editing.body.locales}
                  onChange={(locales) => set({ locales })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={editing.body.active}
                  onCheckedChange={(active) => set({ active })}
                />{" "}
                Active
              </label>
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
                  const body = editing.body;
                  setError(null);
                  if (!form.validate()) return;
                  if (!body.imageMediaId)
                    return setError("Upload a banner image before saving.");
                  try {
                    await save.mutateAsync({
                      id: editing.id,
                      body: { ...body, title: body.title.trim() },
                    });
                    setEditing(null);
                    form.reset();
                  } catch (e) {
                    if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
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
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title}”?`}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}

export default function BannersPage() {
  return (
    <RequirePermission permission="banners.manage">
      <Banners />
    </RequirePermission>
  );
}
