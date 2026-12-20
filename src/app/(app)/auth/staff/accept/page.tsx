"use client";

/**
 * Staff invitation acceptance: the emailed link carries `?token=`. The new
 * staff member sets a name and password, gets a session, and continues to
 * two-factor enrolment.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Field } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { MFA_SETUP } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { authRequests } from "@/services/auth";

const schema = z
  .object({
    firstName: z.string().trim().min(1, "Enter your first name").max(100),
    lastName: z.string().trim().max(100),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128)
      .regex(/[A-Z]/, "Add an uppercase letter")
      .regex(/\d/, "Add a number")
      .regex(/[^A-Za-z0-9]/, "Add a symbol"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

type Values = z.infer<typeof schema>;

function AcceptInvite() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const { applySession } = useAuth();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: { firstName: "", lastName: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const session = await authRequests.acceptInvite({
        token,
        password: values.password,
        firstName: values.firstName,
        lastName: values.lastName,
      });
      applySession(session);
      router.replace(MFA_SETUP as Route);
    } catch (e) {
      if (isApiError(e) && e.code === "VALIDATION_ERROR") {
        for (const [field, message] of Object.entries(e.fieldErrors)) {
          if (field in values)
            form.setError(field as keyof Values, { message });
        }
      }
      setError(errorMessage(e));
    }
  });

  if (token.length < 20) {
    return (
      <AuthLayout showHomeLink={false}>
        <div className="mx-auto max-w-sm">
          <AuthHeader
            title="Invitation link is incomplete"
            subtitle="Open the link from your invitation email again, or ask a Super Admin for a new invite."
          />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout showHomeLink={false}>
      <form
        className="mx-auto w-full max-w-sm space-y-4"
        noValidate
        onSubmit={onSubmit}
      >
        <AuthHeader
          eyebrow="Admin panel"
          title="Join the team"
          subtitle="Set your name and password. Two-factor setup comes next."
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            id={`${id}-first`}
            label="First name"
            error={errors.firstName?.message}
            required
          >
            <Input
              id={`${id}-first`}
              autoComplete="given-name"
              {...form.register("firstName")}
            />
          </Field>
          <Field
            id={`${id}-last`}
            label="Last name"
            error={errors.lastName?.message}
          >
            <Input
              id={`${id}-last`}
              autoComplete="family-name"
              {...form.register("lastName")}
            />
          </Field>
        </div>
        <Field
          id={`${id}-password`}
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters with an uppercase letter, a number and a symbol."
          required
        >
          <Input
            id={`${id}-password`}
            type="password"
            autoComplete="new-password"
            {...form.register("password")}
          />
        </Field>
        <Field
          id={`${id}-confirm`}
          label="Confirm password"
          error={errors.confirm?.message}
          required
        >
          <Input
            id={`${id}-confirm`}
            type="password"
            autoComplete="new-password"
            {...form.register("confirm")}
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" loading={isSubmitting}>
          <Check className="h-4 w-4" aria-hidden /> Accept invitation
        </Button>
      </form>
    </AuthLayout>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense>
      <AcceptInvite />
    </Suspense>
  );
}
