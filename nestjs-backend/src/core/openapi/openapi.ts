/**
 * OpenAPI 3.1 document assembled from the running route table: every
 * controller route with its zod request schemas (z.toJSONSchema), auth,
 * roles, rate-limit policies and idempotency requirement. Served at
 * /api/v1/openapi.json outside production; `npm run openapi:generate`
 * writes openapi.json for CI artifacts and client generation.
 */
import type { Type } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import type { DiscoveryService, Reflector } from "@nestjs/core";
import type { ZodType } from "zod";
import { z } from "zod";
import {
  ACCOUNT_TYPE_KEY,
  PERMISSION_KEY,
} from "../../common/decorators/access.decorators";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { RATE_LIMIT_KEY } from "../../common/decorators/rate-limit.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import {
  API_BODY_KEY,
  API_DOC_KEY,
  API_QUERY_KEY,
  type ApiDocOptions,
  IDEMPOTENT_KEY,
} from "../../common/decorators/validation.decorators";
import { project } from "../../config/project";

const METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "patch",
  "options",
  "head",
  "all",
];

const toOpenApiPath = (path: string) =>
  `/${path}`
    .replace(/\/+/g, "/")
    .replace(/:([A-Za-z0-9_]+)/g, "{$1}")
    .replace(/\/$/, "") || "/";

function jsonSchema(
  schema: ZodType | undefined,
): Record<string, unknown> | undefined {
  if (!schema) return undefined;
  try {
    return z.toJSONSchema(schema, {
      io: "input",
      unrepresentable: "any",
    }) as Record<string, unknown>;
  } catch {
    return { type: "object" };
  }
}

function queryParameters(schema: ZodType | undefined) {
  const json = jsonSchema(schema) as
    | { properties?: Record<string, unknown>; required?: string[] }
    | undefined;
  return Object.entries(json?.properties ?? {}).map(([name, value]) => ({
    name,
    in: "query",
    required: json?.required?.includes(name) ?? false,
    schema: value,
  }));
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one walk over the route table; splitting it scatters the document shape
export function buildOpenApiDocument(
  discovery: DiscoveryService,
  reflector: Reflector,
) {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const wrapper of discovery.getControllers()) {
    const controller = wrapper.metatype as Type | undefined;
    if (!controller?.prototype) continue;
    const base = Reflect.getMetadata(PATH_METADATA, controller) as
      | string
      | string[]
      | undefined;
    // Controllers mounted on aliases (api/auth + api/v1/auth) are documented once, preferring /api/v1.
    const all = Array.isArray(base) ? base : [base ?? ""];
    const bases = [all.find((b) => b.startsWith("api/v1")) ?? all[0] ?? ""];
    for (const key of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = controller.prototype[key];
      if (key === "constructor" || typeof handler !== "function") continue;
      const methodIndex = Reflect.getMetadata(METHOD_METADATA, handler) as
        | number
        | undefined;
      if (methodIndex === undefined) continue;
      const routePath = Reflect.getMetadata(PATH_METADATA, handler) as
        | string
        | string[];
      const targets = [handler, controller];
      const doc = reflector.getAllAndOverride<ApiDocOptions>(
        API_DOC_KEY,
        targets,
      );
      const isPublic = reflector.getAllAndOverride<boolean>(
        IS_PUBLIC_KEY,
        targets,
      );
      const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, targets);
      const accountType = reflector.getAllAndOverride<string>(
        ACCOUNT_TYPE_KEY,
        targets,
      );
      const permission = reflector.getAllAndOverride<string>(
        PERMISSION_KEY,
        targets,
      );
      const rateLimits = reflector.getAllAndOverride<string[]>(
        RATE_LIMIT_KEY,
        targets,
      );
      const idempotent = reflector.get<boolean>(IDEMPOTENT_KEY, handler);
      const body = Reflect.getMetadata(
        API_BODY_KEY,
        controller.prototype,
        key,
      ) as ZodType | undefined;
      const query = Reflect.getMetadata(
        API_QUERY_KEY,
        controller.prototype,
        key,
      ) as ZodType | undefined;

      for (const prefix of bases) {
        for (const sub of Array.isArray(routePath)
          ? routePath.slice(0, 1)
          : [routePath]) {
          const path = toOpenApiPath(`${prefix}/${sub ?? ""}`);
          const method = METHODS[methodIndex] ?? "get";
          const pathParams = [...path.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(
            (m) => ({
              name: m[1],
              in: "path",
              required: true,
              schema: { type: "string" },
            }),
          );
          paths[path] ??= {};
          paths[path][method] = {
            operationId: `${controller.name}.${key}`,
            summary: doc?.summary ?? key,
            tags: doc?.tags ?? [controller.name.replace(/Controller$/, "")],
            security: isPublic ? [] : [{ bearerAuth: [] }],
            parameters: [
              ...pathParams,
              ...queryParameters(query),
              ...(idempotent
                ? [
                    {
                      name: "Idempotency-Key",
                      in: "header",
                      required: true,
                      schema: { type: "string", format: "uuid" },
                    },
                  ]
                : []),
            ],
            ...(body
              ? {
                  requestBody: {
                    required: true,
                    content: {
                      "application/json": { schema: jsonSchema(body) },
                    },
                  },
                }
              : {}),
            responses: {
              "200": {
                description: "Success envelope",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/SuccessEnvelope" },
                  },
                },
              },
              default: {
                description: "Error envelope",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/ErrorEnvelope" },
                  },
                },
              },
            },
            "x-access": {
              ...(roles ? { roles } : {}),
              ...(accountType ? { accountType } : {}),
              ...(permission ? { permission } : {}),
              ...(rateLimits ? { rateLimits } : {}),
            },
          };
        }
      }
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: `${project.name} API`,
      version: "1.0.0",
      description: "Generated from the route table and zod schemas.",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
      schemas: {
        SuccessEnvelope: {
          type: "object",
          properties: {
            success: { const: true },
            data: {},
            message: { type: "string" },
          },
          required: ["success"],
        },
        ErrorEnvelope: {
          type: "object",
          properties: {
            success: { const: false },
            error: {
              type: "object",
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                requestId: { type: "string" },
                timestamp: { type: "string" },
                details: { type: "object" },
              },
              required: ["code", "message"],
            },
          },
          required: ["success", "error"],
        },
      },
    },
    paths: Object.fromEntries(
      Object.entries(paths).sort(([a], [b]) => a.localeCompare(b)),
    ),
  };
}
