"use client";

import { useState } from "react";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { Button } from "@/components/ui/button";
import { Plus } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { errorMessage } from "@/lib/api/errors";
import type { SocialPlatform, TalentLink } from "@/lib/api/types";
import { linkProblem } from "@/lib/profile-links";
import {
  buildSocialUrl,
  EXTRA_SOCIAL_OPTIONS,
  type ExtendedSocialPlatform,
} from "@/lib/social-links";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useTalentLinks } from "@/services/talent-me";

const PORTFOLIO_LINK_LIMIT = 10;

type ExtraPlatform = Exclude<ExtendedSocialPlatform, SocialPlatform>;

/**
 * Compact inline adder for additional social profiles (X/Twitter, LinkedIn,
 * TikTok, Threads, Snapchat, Pinterest, Twitch, Spotify, GitHub, Behance, etc.).
 * Persists via PORTFOLIO links with a canonical platform label.
 */
export function ExtraSocialAdder({
  links,
  onAdded,
}: {
  links: TalentLink[];
  onAdded?: () => void;
}) {
  const { add } = useTalentLinks();
  const [platform, setPlatform] = useState<ExtraPlatform>("LINKEDIN");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selected =
    EXTRA_SOCIAL_OPTIONS.find((o) => o.value === platform) ??
    EXTRA_SOCIAL_OPTIONS[0];
  const full =
    links.filter((l) => l.kind === "PORTFOLIO").length >= PORTFOLIO_LINK_LIMIT;
  const form = useFieldErrors(
    {
      value: {
        label: `${selected.label} handle or link`,
        required: true,
        rules: [
          (v: string) => linkProblem(buildSocialUrl(platform, v)) ?? undefined,
        ],
      },
    },
    { value },
  );

  if (full) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Maximum of {PORTFOLIO_LINK_LIMIT} social &amp; portfolio links reached.
      </p>
    );
  }

  return (
    <form
      className="space-y-1.5"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        const url = buildSocialUrl(platform, value);
        setError(null);
        if (!form.validate()) return;
        try {
          await add.mutateAsync({
            kind: "PORTFOLIO",
            url,
            label: selected.label,
          });
          setValue("");
          form.reset();
          onAdded?.();
        } catch (e) {
          setError(errorMessage(e));
        }
      }}
    >
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1.5 sm:w-44">
          <SocialPlatformIcon platform={platform} className="h-8 w-8" />
          <div className="min-w-0 flex-1">
            <OptionSelect
              aria-label="Social platform"
              value={platform}
              onValueChange={(v) => {
                setPlatform(v as ExtraPlatform);
                setError(null);
              }}
              options={EXTRA_SOCIAL_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
            />
          </div>
        </div>
        <Input
          aria-label={`${selected.label} handle or link`}
          placeholder={selected.placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => form.touch("value")}
          aria-required
          error={form.errors.value}
          className="flex-1"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={add.isPending || !value.trim()}
          className="shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {add.isPending ? "Adding…" : "Add link"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
