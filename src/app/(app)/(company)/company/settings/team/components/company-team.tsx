"use client";

import { email as emailRule, personName } from "@truecasting/validation";
import { useState } from "react";
import { Field, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UserPlus, Users } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { ErrorPanel } from "@/components/ui/query-state";
import { FormSkeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useCompanyTeam, useTeamChanges } from "@/services/company";

export function CompanyTeam({ owner }: { owner: boolean }) {
  const team = useCompanyTeam();
  const { invite, revoke, remove } = useTeamChanges();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<{
    kind: "invite" | "member";
    id: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      name: { label: "Name", required: true, rules: [personName("Name", 120)] },
      email: { label: "Email", required: true, rules: [emailRule()] },
    },
    { name, email },
  );
  const busy = [invite, remove, revoke].some((mutation) => mutation.isPending);
  const data = team.data;

  const usedPct = data
    ? Math.min(
        100,
        Math.round(
          ((data.seatsUsed + data.invites.length) /
            Math.max(1, data.seatsAllowed)) *
            100,
        ),
      )
    : 0;

  return (
    <div
      className={cn(
        "grid items-start gap-4",
        owner && "xl:grid-cols-[minmax(0,1.35fr)_20rem]",
      )}
    >
      <Section
        title="Team members"
        description={
          data
            ? `${data.seatsUsed} of ${data.seatsAllowed} seats used`
            : undefined
        }
        actions={
          data && (
            <Pill>
              <Users className="mr-1 h-3 w-3" aria-hidden />
              {data.seatsUsed}/{data.seatsAllowed} seats
            </Pill>
          )
        }
      >
        {team.isLoading ? <FormSkeleton rows={3} /> : null}
        {team.error ? (
          <ErrorPanel error={team.error} onRetry={() => void team.refetch()} />
        ) : null}
        {data ? (
          <div className="space-y-4">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${usedPct}%` }}
              />
            </div>

            <ul className="divide-y divide-border/70">
              {data.members.map((member) => (
                <li
                  key={member.memberId}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-foreground">
                        {member.name || "Company admin"}
                      </p>
                      <Pill
                        tone={member.role === "OWNER" ? "brand" : "neutral"}
                      >
                        {member.role === "OWNER" ? "Admin" : "Member"}
                      </Pill>
                      {member.status === "SEAT_LOCKED" && (
                        <Pill tone="warning">Seat locked</Pill>
                      )}
                    </div>
                    {member.lastActiveAt && (
                      <p className="text-xs text-muted-foreground">
                        Active {formatDate(member.lastActiveAt)}
                      </p>
                    )}
                  </div>
                  {owner && member.role === "MEMBER" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        setPending({
                          kind: "member",
                          id: member.memberId,
                          name: member.name,
                        })
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>

            {owner && data.invites.length > 0 ? (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Pending invitations ({data.invites.length})
                </p>
                <ul className="divide-y divide-border/70">
                  {data.invites.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {row.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {row.email} · Expires {formatDate(row.expiresAt)}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setPending({
                            kind: "invite",
                            id: row.id,
                            name: row.name,
                          })
                        }
                      >
                        Revoke
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {error && !owner ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </Section>

      {owner ? (
        <Section
          title="Invite teammate"
          description="Teammates can review applicants, shortlist talent, and chat."
        >
          {team.isLoading ? (
            <FormSkeleton rows={2} />
          ) : data &&
            data.seatsUsed + data.invites.length < data.seatsAllowed ? (
            <form
              className="space-y-3"
              noValidate
              onSubmit={async (event) => {
                event.preventDefault();
                setError(null);
                if (!form.validate()) return;
                try {
                  await invite.mutateAsync({
                    email: email.trim(),
                    name: name.trim(),
                  });
                  setEmail("");
                  setName("");
                  form.reset();
                } catch (e) {
                  if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                    setError(errorMessage(e));
                }
              }}
            >
              <Field
                id="teammate-name"
                label="Name"
                required
                error={form.errors.name}
              >
                <Input
                  id="teammate-name"
                  required
                  autoComplete="off"
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => form.touch("name")}
                />
              </Field>
              <Field
                id="teammate-email"
                label="Work email"
                required
                error={form.errors.email}
              >
                <Input
                  id="teammate-email"
                  required
                  type="email"
                  value={email}
                  maxLength={254}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => form.touch("email")}
                />
              </Field>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                className="w-full"
                loading={invite.isPending}
                disabled={busy}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden />
                Send invitation
              </Button>
            </form>
          ) : data ? (
            <p className="text-sm text-muted-foreground">
              All {data.seatsAllowed} seats are in use or reserved by open
              invites.
            </p>
          ) : null}
        </Section>
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={
          pending?.kind === "member" ? "Remove teammate?" : "Revoke invitation?"
        }
        description={pending?.name}
        confirmLabel={pending?.kind === "member" ? "Remove" : "Revoke"}
        loading={busy}
        destructive
        onConfirm={async () => {
          if (!pending) return;
          setError(null);
          try {
            await (pending.kind === "member" ? remove : revoke).mutateAsync(
              pending.id,
            );
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setPending(null);
          }
        }}
      />
    </div>
  );
}
