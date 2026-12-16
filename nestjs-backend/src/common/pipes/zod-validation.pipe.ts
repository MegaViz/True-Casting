import { Injectable, type PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";
import { DomainError } from "../../core/errors/domain-error";

/**
 * Validates a request value against a Zod schema and returns the parsed value.
 * Failures surface as the canonical 422 VALIDATION_ERROR envelope.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      errors[issue.path.join(".") || "value"] ??= issue.message;
    }
    throw new DomainError("VALIDATION_ERROR", errors);
  }
}
