/**
 * Zod-validated parameters that also register their schema for OpenAPI:
 *   @ZBody(schema) body: T, @ZQuery(schema) query: T, @ZParam("id", uuid) id
 * plus @ApiDoc({ summary }) and @Idempotent().
 */
import {
  applyDecorators,
  Body,
  Param,
  Query,
  SetMetadata,
} from "@nestjs/common";
import type { ZodType } from "zod";
import { ZodValidationPipe } from "../pipes/zod-validation.pipe";

export const API_BODY_KEY = "openapi:body";
export const API_QUERY_KEY = "openapi:query";
export const API_DOC_KEY = "openapi:doc";
export const IDEMPOTENT_KEY = "idempotent";

type ParamDecorator = (
  target: object,
  key: string | symbol | undefined,
  index: number,
) => void;

export function ZBody(schema: ZodType): ParamDecorator {
  return (target, key, index) => {
    if (key) Reflect.defineMetadata(API_BODY_KEY, schema, target, key);
    Body(new ZodValidationPipe(schema))(target, key, index);
  };
}

export function ZQuery(schema: ZodType): ParamDecorator {
  return (target, key, index) => {
    if (key) Reflect.defineMetadata(API_QUERY_KEY, schema, target, key);
    Query(new ZodValidationPipe(schema))(target, key, index);
  };
}

export function ZParam(name: string, schema: ZodType): ParamDecorator {
  return Param(name, new ZodValidationPipe(schema));
}

export interface ApiDocOptions {
  summary: string;
  tags?: string[];
}

export const ApiDoc = (options: ApiDocOptions) =>
  applyDecorators(SetMetadata(API_DOC_KEY, options));

/** Requires an `Idempotency-Key` (UUID) and replays the stored response for 24 h. */
export const Idempotent = () => SetMetadata(IDEMPOTENT_KEY, true);
