import { ERROR_CODES, type ErrorCode } from "./codes";

/**
 * A business-rule failure with a stable code from the catalogue. The HTTP
 * status and default message come from `ERROR_CODES`; `details` is returned
 * to the client verbatim (never put secrets or PII in it).
 */
export class DomainError extends Error {
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(
    readonly code: ErrorCode,
    details?: Record<string, unknown>,
    message?: string,
  ) {
    const [status, defaultMessage] = ERROR_CODES[code];
    super(message ?? defaultMessage);
    this.name = "DomainError";
    this.statusCode = status;
    this.details = details;
  }
}

export const notFound = (code: ErrorCode = "NOT_FOUND") =>
  new DomainError(code);
