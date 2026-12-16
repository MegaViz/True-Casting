/**
 * Plain-language defaults for every Zod issue, installed once at startup.
 * Messages a schema sets itself still win (Zod's precedence); this only
 * replaces Zod's technical defaults such as "Too small: expected string to
 * have >=3 characters", which reach users through VALIDATION_ERROR details.
 */
import { z } from "zod";

/** "displayName" / "display_name" → "Display name"; array indexes skipped. */
export function fieldLabel(path: readonly PropertyKey[] | undefined): string {
  const key = [...(path ?? [])]
    .reverse()
    .find((part) => typeof part === "string") as string | undefined;
  if (!key) return "This field";
  const words = key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Issue = z.core.$ZodRawIssue;

const FORMAT_MESSAGES: Record<string, string> = {
  email: "Please enter a valid email address.",
  url: "Enter a valid link, e.g. https://example.com.",
  uuid: "is not a valid ID.",
  date: "Enter a valid date (YYYY-MM-DD).",
  datetime: "Enter a valid date and time.",
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat switch over Zod's issue codes
export function friendlyZodMessage(issue: Issue): string {
  const label = fieldLabel(issue.path);
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === null
        ? `${label} is required.`
        : `${label} has the wrong format.`;
    case "too_small": {
      const min = Number(issue.minimum);
      if (issue.origin === "string")
        return min <= 1
          ? `${label} is required.`
          : `${label} must be at least ${min} characters.`;
      if (issue.origin === "array" || issue.origin === "set")
        return `Choose at least ${min} for ${label.toLowerCase()}.`;
      return `${label} must be at least ${min}.`;
    }
    case "too_big": {
      const max = Number(issue.maximum);
      if (issue.origin === "string")
        return `${label} can be at most ${max} characters.`;
      if (issue.origin === "array" || issue.origin === "set")
        return `Choose at most ${max} for ${label.toLowerCase()}.`;
      return `${label} can be at most ${max}.`;
    }
    case "invalid_format": {
      const known = FORMAT_MESSAGES[issue.format];
      if (!known) return `${label} is not in a valid format.`;
      return known.startsWith("is ") ? `${label} ${known}` : known;
    }
    case "invalid_value":
      return `Choose one of the available options for ${label.toLowerCase()}.`;
    case "not_multiple_of":
      return `${label} must be a multiple of ${String(issue.divisor)}.`;
    case "unrecognized_keys":
      return `This request has fields we don't accept: ${issue.keys.join(", ")}.`;
    default:
      return `${label} is not valid.`;
  }
}

let installed = false;

export function installZodMessages(): void {
  if (installed) return;
  installed = true;
  z.config({ customError: friendlyZodMessage });
}
