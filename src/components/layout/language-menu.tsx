"use client";

/** Header language switch: saves the account language (server texts follow it). */
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, Globe } from "@/components/ui/icons";
import type { Locale } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { useUpdateMe } from "@/services/account";

const LANGUAGES: { code: Locale; label: string }[] = [
  { code: "en", label: "English" },
  { code: "te", label: "తెలుగు" },
  { code: "hi", label: "हिन्दी" },
];

export function LanguageMenu() {
  const { user } = useAuth();
  const update = useUpdateMe();
  const current = user?.locale ?? "en";
  const label = LANGUAGES.find((l) => l.code === current)?.label ?? "English";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          loading={update.isPending}
          aria-label={`Language: ${label}`}
        >
          <Globe className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGUAGES.map((language) => (
          <DropdownMenuItem
            key={language.code}
            lang={language.code}
            onSelect={() => {
              if (language.code !== current)
                update.mutate({ locale: language.code });
            }}
          >
            <span className="flex-1">{language.label}</span>
            {language.code === current && (
              <>
                <Check className="h-4 w-4" aria-hidden />
                <span className="sr-only">(selected)</span>
              </>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
