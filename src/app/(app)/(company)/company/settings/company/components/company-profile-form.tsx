"use client";

/**
 * Company profile form (Settings → Company). Saves with PUT /company/me.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Field } from "@/components/common/page-parts";
import { StateCityFields } from "@/components/common/state-city-fields";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { FileUpload } from "@/components/ui/file-upload";
import { Save } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { OptionSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/errors";
import type { CompanyProfile, MediaView } from "@/lib/api/types";
import { resolveIndiaCities } from "@truecasting/shared/india-districts";
import { normalizeWebsite, websiteProblem } from "@/lib/website";
import { useCatalog } from "@/services/catalog";
import { useUpdateCompany } from "@/services/company";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

const schema = z.object({
  companyName: z.string().trim().min(2, "Enter the company name").max(120),
  representativeName: z.string().trim().min(2, "Enter your name").max(120),
  designation: optionalText(80),
  workEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email")),
  categoryCode: z.string().min(1, "Choose a category"),
  cityId: z.string().min(1, "Choose a city"),
  website: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !websiteProblem(v),
      "Enter a website (studio.in) or a handle (@studio).",
    )
    .optional(),
  about: optionalText(2000),
  billingStateCode: z
    .string()
    .regex(/^\d{2}$/)
    .optional()
    .or(z.literal("")),
  line1: optionalText(200),
  line2: optionalText(200),
  billingCity: optionalText(100),
  pincode: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{6}$/.test(v), "Enter a 6-digit PIN code")
    .optional(),
});

type Values = z.infer<typeof schema>;

function toValues(company: CompanyProfile | undefined): Values {
  return {
    companyName: company?.companyName ?? "",
    representativeName: company?.representativeName ?? "",
    designation: company?.designation ?? "",
    workEmail: company?.workEmail ?? "",
    categoryCode: company?.categoryCode ?? "",
    cityId: company?.cityId ? String(company.cityId) : "",
    website: company?.website ?? "",
    about: company?.about ?? "",
    billingStateCode: company?.billingStateCode ?? "",
    line1: company?.billingAddress?.line1 ?? "",
    line2: company?.billingAddress?.line2 ?? "",
    billingCity: company?.billingAddress?.city ?? "",
    pincode: company?.billingAddress?.pincode ?? "",
  };
}

export function CompanyProfileForm({
  company,
}: {
  company: CompanyProfile | undefined;
}) {
  const id = useId();
  const catalog = useCatalog();
  const update = useUpdateCompany();
  const [logo, setLogo] = useState<MediaView | null>(company?.logo ?? null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: toValues(company),
  });
  const { errors } = form.formState;

  useEffect(() => {
    form.reset(toValues(company));
    setLogo(company?.logo ?? null);
  }, [company, form]);

  const categories = useMemo(
    () =>
      (catalog.data?.categories ?? [])
        .filter((c) => c.kind === "COMPANY")
        .map((c) => ({ value: c.code, label: c.label })),
    [catalog.data],
  );
  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const city of resolveIndiaCities(catalog.data?.cities ?? []))
      if (!seen.has(city.stateCode)) seen.set(city.stateCode, city.state);
    return [...seen.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label: `${label} (${value})` }));
  }, [catalog.data]);

  const onSubmit = form.handleSubmit(async (values) => {
    const hasAddress = values.line1 && values.billingCity && values.pincode;
    try {
      await update.mutateAsync({
        companyName: values.companyName,
        representativeName: values.representativeName,
        designation: values.designation || null,
        workEmail: values.workEmail,
        categoryCode: values.categoryCode,
        cityId: Number(values.cityId),
        website: normalizeWebsite(values.website ?? "") || null,
        logoMediaId: logo?.id ?? null,
        about: values.about || null,
        billingStateCode: values.billingStateCode || null,
        billingAddress: hasAddress
          ? {
              line1: values.line1 as string,
              ...(values.line2 ? { line2: values.line2 } : {}),
              city: values.billingCity as string,
              pincode: values.pincode as string,
            }
          : null,
      });
    } catch (error) {
      if (isApiError(error)) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          const key = field.startsWith("billingAddress.")
            ? field
                .replace("billingAddress.", "")
                .replace("city", "billingCity")
            : field;
          if (key in values) form.setError(key as keyof Values, { message });
        }
      }
    }
  });

  return (
    <form className="space-y-4" noValidate onSubmit={onSubmit}>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id={`${id}-name`}
              label="Company name"
              error={errors.companyName?.message}
              required
            >
              <Input
                id={`${id}-name`}
                autoComplete="organization"
                {...form.register("companyName")}
              />
            </Field>
            <Field
              id={`${id}-category`}
              label="Category"
              error={errors.categoryCode?.message}
              required
            >
              <Controller
                control={form.control}
                name="categoryCode"
                render={({ field }) => (
                  <OptionSelect
                    id={`${id}-category`}
                    value={field.value}
                    onValueChange={field.onChange}
                    options={categories}
                    placeholder={
                      catalog.isLoading ? "Loading…" : "Choose a category"
                    }
                    invalid={!!errors.categoryCode}
                  />
                )}
              />
            </Field>
            <Field
              id={`${id}-rep`}
              label="Your name"
              error={errors.representativeName?.message}
              required
            >
              <Input
                id={`${id}-rep`}
                autoComplete="name"
                {...form.register("representativeName")}
              />
            </Field>
            <Field
              id={`${id}-designation`}
              label="Designation"
              error={errors.designation?.message}
            >
              <Input
                id={`${id}-designation`}
                autoComplete="organization-title"
                {...form.register("designation")}
              />
            </Field>
            <Field
              id={`${id}-email`}
              label="Work email"
              error={errors.workEmail?.message}
              required
            >
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                {...form.register("workEmail")}
              />
            </Field>
            <Controller
              control={form.control}
              name="cityId"
              render={({ field }) => (
                <StateCityFields
                  id={id}
                  cities={catalog.data?.cities ?? []}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.cityId?.message}
                />
              )}
            />
            <Field
              id={`${id}-website`}
              label="Website"
              error={errors.website?.message}
              className="sm:col-span-2"
            >
              <Input
                id={`${id}-website`}
                inputMode="url"
                placeholder="studio.in or @studio"
                {...form.register("website")}
              />
            </Field>
          </div>

          <Field
            id={`${id}-about`}
            label="About the company"
            error={errors.about?.message}
          >
            <Textarea
              id={`${id}-about`}
              rows={3}
              maxLength={2000}
              {...form.register("about")}
            />
          </Field>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Logo</p>
            {logo?.url && (
              <div className="flex items-center gap-3">
                <MediaPreview
                  media={logo}
                  variant="w320"
                  className="h-14 w-14"
                  alt="Company logo"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLogo(null)}
                >
                  Remove
                </Button>
              </div>
            )}
            <FileUpload
              kind="LOGO"
              label="Upload a logo"
              onUploaded={setLogo}
            />
          </div>

          <fieldset className="space-y-3 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-medium">
              Billing details (for GST invoices)
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                id={`${id}-state`}
                label="Billing state"
                hint="Defaults to the state of your city."
                error={errors.billingStateCode?.message}
              >
                <Controller
                  control={form.control}
                  name="billingStateCode"
                  render={({ field }) => (
                    <Combobox
                      id={`${id}-state`}
                      value={field.value ?? ""}
                      onValueChange={field.onChange}
                      options={[
                        { value: "", label: "Same as city" },
                        ...states,
                      ]}
                      searchPlaceholder="Search state…"
                    />
                  )}
                />
              </Field>
              <Field
                id={`${id}-line1`}
                label="Address line 1"
                error={errors.line1?.message}
              >
                <Input
                  id={`${id}-line1`}
                  autoComplete="address-line1"
                  {...form.register("line1")}
                />
              </Field>
              <Field
                id={`${id}-line2`}
                label="Address line 2"
                error={errors.line2?.message}
              >
                <Input
                  id={`${id}-line2`}
                  autoComplete="address-line2"
                  {...form.register("line2")}
                />
              </Field>
              <Field
                id={`${id}-bcity`}
                label="City"
                error={errors.billingCity?.message}
              >
                <Input
                  id={`${id}-bcity`}
                  autoComplete="address-level2"
                  {...form.register("billingCity")}
                />
              </Field>
              <Field
                id={`${id}-pin`}
                label="PIN code"
                error={errors.pincode?.message}
              >
                <Input
                  id={`${id}-pin`}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  {...form.register("pincode")}
                />
              </Field>
            </div>
          </fieldset>
        </div>
      </div>

      <div className="flex justify-end border-t border-border/70 pt-3">
        <Button type="submit" loading={update.isPending}>
          <Save className="h-4 w-4" aria-hidden />
          Save
        </Button>
      </div>
    </form>
  );
}
