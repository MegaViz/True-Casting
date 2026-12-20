/**
 * Error-message extraction for the API's `{ success, error }` envelope and the
 * many shapes axios/fetch/network failures arrive in. Feeds global toasts and
 * form error displays.
 */

import {
  codeForStatus,
  errorMessage,
  isApiError,
  messageForCode,
} from "@/lib/api/errors";

export const DEFAULT_API_ERROR_MESSAGE = "That didn't work. Please try again.";
const NETWORK_CONNECTION_ERROR_MESSAGE = messageForCode("NETWORK_ERROR") ?? "";

type UnknownRecord = Record<string, unknown>;

const asRecord = (value: unknown): UnknownRecord | undefined =>
  value && typeof value === "object" ? (value as UnknownRecord) : undefined;

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;

/**
 * Extract field-level validation messages from the standard API error envelope.
 *
 * The backend returns validation failures as
 * `{ error: { code: "VALIDATION_ERROR", details: { "body.title": "…" } } }`.
 */
const extractValidationErrors = (error: unknown): Record<string, string> => {
  const errorRecord = asRecord(error);
  const response = asRecord(errorRecord?.response);
  const responseData = asRecord(response?.data);
  const nestedError = asRecord(responseData?.error);
  const details =
    asRecord(nestedError?.details) ??
    asRecord(responseData?.errorDetails) ??
    asRecord(responseData?.details) ??
    asRecord(errorRecord?.details);

  if (!details) return {};

  return Object.fromEntries(
    Object.entries(details).flatMap(([field, message]) => {
      const normalizedMessage = asString(message);
      return normalizedMessage ? [[field, normalizedMessage]] : [];
    }),
  );
};

/**
 * Pulls a human-readable message out of a response body in any of the
 * envelope shapes the API (or a proxy layer) may produce.
 */
export const extractErrorMessageFromResponseData = (
  responseData: unknown,
): string | undefined => {
  const data = asRecord(responseData);
  if (!data) return undefined;

  const directMessage = asString(data.message);
  if (directMessage) return directMessage;

  const errorValue = data.error;
  const stringError = asString(errorValue);
  if (stringError) return stringError;

  const errorObject = asRecord(errorValue);
  if (!errorObject) return undefined;

  return (
    asString(errorObject.message) ||
    asString(errorObject.error) ||
    asString(errorObject.title)
  );
};

/**
 * Deep resolver used by global error toasts: walks the axios error object,
 * validation details, and response envelope; falls back to status-derived
 * defaults before giving up on `fallback`.
 */
export const extractApiErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_API_ERROR_MESSAGE,
): string => {
  // ApiErrors (every request through lib/api/client) use the central copy.
  if (isApiError(error)) return errorMessage(error, fallback);
  const errorRecord = asRecord(error);
  if (!errorRecord) {
    return asString(error) || fallback;
  }

  // A field-level validation message is more actionable than the envelope's
  // generic "Validation failed" message and is used by global error toasts.
  const validationMessage = Object.values(extractValidationErrors(error))[0];
  if (validationMessage) return validationMessage;

  // 1. Try to find message in appError or direct response data
  const appErrorMessage = extractErrorMessageFromResponseData(
    errorRecord.appError,
  );
  if (appErrorMessage) return appErrorMessage;

  const response = asRecord(errorRecord.response);
  const responseData = response?.data;
  const responseDataMessage = extractErrorMessageFromResponseData(responseData);
  if (responseDataMessage) return responseDataMessage;

  // 2. Check for details or other common fields
  const detailsMessage = extractErrorMessageFromResponseData(
    errorRecord.details,
  );
  if (detailsMessage) return detailsMessage;

  // 3. Handle specific error codes or messages
  const code = asString(errorRecord.code);
  const message = asString(errorRecord.message) || asString(errorRecord.error);

  // If we have a message but it's the generic Axios one, we should try to find something better
  const isGenericAxiosMessage = message?.includes(
    "Request failed with status code",
  );

  if (
    code === "ERR_NETWORK" ||
    code === "NETWORK_ERROR" ||
    message?.includes("Network Error") ||
    message?.includes("Failed to fetch")
  ) {
    return NETWORK_CONNECTION_ERROR_MESSAGE;
  }

  if (code === "ECONNABORTED" || message?.toLowerCase().includes("timeout")) {
    return messageForCode("TIMEOUT") ?? fallback;
  }

  // 4. Status-aware messages (only if we didn't find a specific backend message)
  const status =
    (response?.status as number | undefined) ||
    (errorRecord.status as number | undefined);
  if (status && (isGenericAxiosMessage || !message || status >= 500)) {
    return messageForCode(codeForStatus(status)) ?? fallback;
  }

  // If it's a generic axios message and we have a status, we already returned a better default above or will return fallback
  if (isGenericAxiosMessage) {
    return fallback;
  }

  return error instanceof Error
    ? errorMessage(error, fallback)
    : message || fallback;
};
