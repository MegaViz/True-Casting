/**
 * Shared field validation for the web app and the Expo app. Zero dependencies
 * on purpose: each app resolves its own node_modules, so this file must not
 * import anything. The API re-validates every request; these rules only give
 * early, plain-language feedback in forms.
 *
 * A form is a spec of fields. `required` drives both the check and the red
 * asterisk on the label, so the two can never disagree.
 */

/** Returns an error message, or undefined when the value passes. */
export type Rule = (value: string) => string | undefined;

export interface FieldSpec {
  /** Used in messages: "Email is required." */
  label: string;
  required?: boolean;
  rules?: readonly Rule[];
}

export type FormSpec<K extends string = string> = Record<K, FieldSpec>;
export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

/** First failing message for one field. Optional blank fields always pass. */
export function validateField(
  spec: FieldSpec,
  value: unknown,
): string | undefined {
  if (isBlank(value)) {
    return spec.required ? `${spec.label} is required.` : undefined;
  }
  if (typeof value === "boolean") {
    return spec.required && !value ? `${spec.label} is required.` : undefined;
  }
  const text = Array.isArray(value) ? value.join(",") : String(value);
  for (const rule of spec.rules ?? []) {
    const message = rule(text.trim());
    if (message) return message;
  }
  return undefined;
}

export function validateForm<K extends string>(
  spec: FormSpec<K>,
  values: Partial<Record<K, unknown>>,
): FieldErrors<K> {
  const errors: FieldErrors<K> = {};
  for (const key of Object.keys(spec) as K[]) {
    const message = validateField(spec[key], values[key]);
    if (message) errors[key] = message;
  }
  return errors;
}

// ---- Rules ----------------------------------------------------------------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const email =
  (message = "Please enter a valid email address."): Rule =>
  (v) =>
    v.length <= 254 && EMAIL.test(v) ? undefined : message;

/** Indian mobile: 10 digits starting 6-9, with or without +91 / 0. */
export const indianMobile =
  (message = "Enter a valid 10-digit mobile number, e.g. 98765 43210."): Rule =>
  (v) => {
    const digits = v
      .replace(/[\s()-]/g, "")
      .replace(/^(\+?91|0)(?=\d{10}$)/, "");
    return /^[6-9]\d{9}$/.test(digits) ? undefined : message;
  };

/** Same policy as the API (nestjs-backend/src/config/password.config.ts). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const password = (): Rule => (v) => {
  if (v.length < PASSWORD_MIN)
    return `Password must be at least ${PASSWORD_MIN} characters.`;
  if (v.length > PASSWORD_MAX)
    return `Password can be at most ${PASSWORD_MAX} characters.`;
  if (!/[A-Z]/.test(v)) return "Add at least one uppercase letter (A-Z).";
  if (!/\d/.test(v)) return "Add at least one number (0-9).";
  if (!/[^A-Za-z0-9]/.test(v))
    return "Add at least one symbol, such as ! or #.";
  return undefined;
};

/** Each password rule with whether it is met, for a live checklist. */
export function passwordChecks(v: string) {
  return [
    {
      label: `At least ${PASSWORD_MIN} characters`,
      met: v.length >= PASSWORD_MIN,
    },
    { label: "An uppercase letter", met: /[A-Z]/.test(v) },
    { label: "A number", met: /\d/.test(v) },
    { label: "A symbol", met: /[^A-Za-z0-9]/.test(v) },
  ];
}

export const matches =
  (other: () => string, message = "Passwords do not match."): Rule =>
  (v) =>
    v === other() ? undefined : message;

/** Letters (any script), spaces, and . ' - only. */
export const personName =
  (label = "Name", max = 80): Rule =>
  (v) => {
    if (v.length < 2) return `${label} must be at least 2 characters.`;
    if (v.length > max) return `${label} can be at most ${max} characters.`;
    return /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(v)
      ? undefined
      : `${label} can only contain letters, spaces, dots, apostrophes and hyphens.`;
  };

export const length =
  (label: string, { min, max }: { min?: number; max?: number }): Rule =>
  (v) => {
    if (min !== undefined && v.length < min)
      return `${label} must be at least ${min} characters.`;
    if (max !== undefined && v.length > max)
      return `${label} can be at most ${max} characters.`;
    return undefined;
  };

/** http(s) link on a real domain; bare "example.com" is accepted. */
export const url =
  (message = "Enter a valid link, e.g. https://example.com."): Rule =>
  (v) => {
    try {
      const parsed = new URL(
        /^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`,
      );
      const okProtocol =
        parsed.protocol === "https:" || parsed.protocol === "http:";
      return okProtocol && /^[^.\s]+(\.[^.\s]+)+$/.test(parsed.hostname)
        ? undefined
        : message;
    } catch {
      return message;
    }
  };

export const number =
  (
    label: string,
    {
      min,
      max,
      integer,
    }: { min?: number; max?: number; integer?: boolean } = {},
  ): Rule =>
  (v) => {
    const n = Number(v.replace(/,/g, ""));
    if (!Number.isFinite(n)) return `${label} must be a number.`;
    if (integer && !Number.isInteger(n))
      return `${label} must be a whole number.`;
    if (min !== undefined && n < min)
      return `${label} must be at least ${min}.`;
    if (max !== undefined && n > max) return `${label} can be at most ${max}.`;
    return undefined;
  };

/** ISO date (YYYY-MM-DD or a full timestamp). Bounds are inclusive, by day. */
export const date =
  (
    label: string,
    { notPast, notFuture }: { notPast?: boolean; notFuture?: boolean } = {},
  ): Rule =>
  (v) => {
    const parsed = new Date(v);
    if (Number.isNaN(parsed.getTime()))
      return `Enter a valid ${label.toLowerCase()}.`;
    const day = v.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (notPast && day < today) return `${label} cannot be in the past.`;
    if (notFuture && day > today) return `${label} cannot be in the future.`;
    return undefined;
  };

export const pattern =
  (regex: RegExp, message: string): Rule =>
  (v) =>
    regex.test(v) ? undefined : message;

// ---- Form state -------------------------------------------------------------

type SetState<S> = (next: S | ((prev: S) => S)) => void;
type UseState = <S>(initial: S) => [S, SetState<S>];

/**
 * Builds the form hook around the caller's React `useState`, so this package
 * stays import-free. Each app does it once:
 *   export const useFieldErrors = createUseFieldErrors(useState);
 *
 * Errors appear when a field is left (blur) or on submit, then update on every
 * keystroke and clear the moment the value is valid.
 */
export function createUseFieldErrors(useState: UseState) {
  return function useFieldErrors<K extends string>(
    spec: FormSpec<K>,
    // Keys come from the spec; values may carry extra fields.
    values: Partial<Record<NoInfer<K>, unknown>>,
  ) {
    const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({});
    const [server, setServer] = useState<
      Partial<Record<K, { message: string; value: unknown }>>
    >({});
    const keys = Object.keys(spec) as K[];
    const live = validateForm(spec, values);

    const errors: FieldErrors<K> = {};
    for (const key of keys) {
      // A server message holds until the user changes that field.
      const fromServer = server[key];
      const serverMessage =
        fromServer && fromServer.value === values[key]
          ? fromServer.message
          : undefined;
      const message = touched[key]
        ? (live[key] ?? serverMessage)
        : serverMessage;
      if (message) errors[key] = message;
    }

    const touch = (key: K) =>
      setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

    return {
      errors,
      isValid: Object.keys(live).length === 0,
      required: (key: K) => spec[key].required === true,
      touch,
      /** Props for a field component: `<Input {...form.field("email")} />`. */
      field: (key: K) => ({ error: errors[key], onBlur: () => touch(key) }),
      /** Call before submitting: reveals every error; true when it may be sent. */
      validate: () => {
        setTouched(
          Object.fromEntries(keys.map((k) => [k, true])) as Partial<
            Record<K, boolean>
          >,
        );
        return Object.keys(live).length === 0;
      },
      /**
       * Puts the API's VALIDATION_ERROR details on their fields ("body.email"
       * or "email" both match `email`). Returns true when any field matched,
       * so the caller can skip a duplicate toast.
       */
      setServerErrors: (fieldErrors: Record<string, string>) => {
        const next: Partial<Record<K, { message: string; value: unknown }>> =
          {};
        for (const [path, message] of Object.entries(fieldErrors)) {
          const key = keys.find((k) => path === k || path.endsWith(`.${k}`));
          if (key) next[key] = { message, value: values[key] };
        }
        setServer(next);
        return Object.keys(next).length > 0;
      },
      reset: () => {
        setTouched({});
        setServer({});
      },
    };
  };
}
