#!/usr/bin/env node
/**
 * Builds the Postman v2.1 collection + environment from the API's OpenAPI document,
 * so the collection never drifts from the route table.
 *
 *   cd nestjs-backend && npm run openapi:generate -- ../docs/postman/openapi.json
 *   node docs/postman/generate-collection.mjs docs/postman/openapi.json
 *
 * Folders follow the NestJS module that owns each controller (admin routes are grouped
 * under "Admin" with one sub-folder per module).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const openapiPath = path.resolve(process.argv[2] ?? path.join(here, "openapi.json"));
const doc = JSON.parse(fs.readFileSync(openapiPath, "utf8"));

// ── controller class → module folder, handler → @HttpCode status ────────────
const moduleOf = {};
const httpCodeOf = {};
const STATUS = { OK: 200, CREATED: 201, ACCEPTED: 202, NO_CONTENT: 204 };
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) {
      const src = fs.readFileSync(p, "utf8");
      if (!src.includes("@Controller(")) continue;
      const classes = [...src.matchAll(/export class (\w+Controller)/g)];
      classes.forEach((m, i) => {
        moduleOf[m[1]] = path.relative(path.join(repo, "nestjs-backend/src"), p).split(path.sep)[1];
        const body = src.slice(m.index, classes[i + 1]?.index ?? src.length);
        let from = 0;
        for (const h of body.matchAll(/\n {2}(?:async\s+)?(\w+)\s*\(/g)) {
          const code = body.slice(from, h.index).match(/@HttpCode\(\s*(?:HttpStatus\.(\w+)|(\d+))/);
          if (code) httpCodeOf[`${m[1]}.${h[1]}`] = code[2] ? Number(code[2]) : STATUS[code[1]];
          from = h.index + h[0].length;
        }
      });
    }
  }
};
walk(path.join(repo, "nestjs-backend/src"));

const FOLDER_NAMES = {
  auth: "Auth", accounts: "Accounts", admin: "Admin", applications: "Applications",
  billing: "Billing", catalog: "Catalog", chat: "Chat", company: "Company", content: "Content",
  credits: "Credits", e2ee: "E2EE Keys", feed: "Feed", health: "Health & Docs",
  openapi: "Health & Docs", invitations: "Invitations", listings: "Listings", media: "Media",
  notifications: "Notifications", safety: "Safety", support: "Support", talent: "Talent",
  "talent-search": "Talent Search", verification: "Verification",
};
const FOLDER_ORDER = ["Auth", "Accounts", "Talent", "Company", "Listings", "Applications",
  "Talent Search", "Invitations", "Chat", "E2EE Keys", "Billing", "Credits", "Media",
  "Notifications", "Feed", "Verification", "Safety", "Support", "Catalog", "Content",
  "Admin", "Health & Docs"];
const FOLDER_DESC = {
  Auth: "Sign-in (email/password, phone OTP, Google), 2FA, re-auth, sessions. Successful sign-in requests save `access_token`, `refresh_token` and `mfa_token` automatically.",
  Admin: "Staff-only routes (`Admin`, `Support`). Each request lists its required role and section permission. Sign in with **Auth › Sign in** using the staff credentials first.",
  "Health & Docs": "Liveness, readiness, Prometheus metrics and the OpenAPI document.",
};

// ── helpers ─────────────────────────────────────────────────────────────────
const UUID = "0193b6f0-0000-7000-8000-000000000001";
const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").toLowerCase();
const sentence = (s) => { const w = words(s).trim(); return w.charAt(0).toUpperCase() + w.slice(1); };
const singular = (s) => s.replace(/ies$/, "y").replace(/(ss|us)$/, "$1").replace(/s$/, "");
const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/-/g, "_").toLowerCase();
const pathVarName = (segments, i) => {
  const raw = segments[i].slice(1, -1);
  if (raw !== "id") return snake(raw);
  const prev = segments.slice(0, i).reverse().find((s) => !s.startsWith("{") && !["api", "v1", "admin", "me"].includes(s));
  return `${snake(singular(prev ?? "resource"))}_id`;
};

/** Realistic sample value from a JSON schema (+ property-name heuristics). */
function sample(schema, key = "", root = schema, depth = 0) {
  if (!schema || depth > 6) return null;
  if (schema.$ref) return sample(root.$defs?.[schema.$ref.split("/").pop()], key, root, depth + 1);
  if (schema.const !== undefined) return schema.const;
  if (schema.examples?.length) return schema.examples[0];
  if (schema.default !== undefined) return schema.default;
  if (schema.enum) return schema.enum[0];
  const alt = schema.anyOf ?? schema.oneOf;
  if (alt) return sample(alt.find((s) => s.type !== "null") ?? alt[0], key, root, depth + 1);
  if (schema.allOf) return sample(Object.assign({}, ...schema.allOf), key, root, depth + 1);
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== "null") : schema.type;
  const k = key.toLowerCase();

  if (type === "object" || schema.properties) {
    const out = {};
    const props = { ...(schema.properties ?? {}) };
    const req = new Set(schema.required ?? []);
    // Mutually exclusive alternatives: keep the common one.
    if (props.code && props.recoveryCode && !req.has("recoveryCode")) delete props.recoveryCode;
    if (props.password && !req.has("smsCode")) delete props.smsCode;
    if (props.password && !req.has("googleIdToken")) delete props.googleIdToken;
    if (props.identifier) { delete props.email; delete props.usernameOrEmail; }
    for (const [name, s] of Object.entries(props)) {
      if (!req.has(name) && depth > 1) continue;
      out[name] = sample(s, name, root, depth + 1);
    }
    return out;
  }
  if (type === "array") {
    const n = Math.max(1, schema.minItems ?? 1);
    return Array.from({ length: Math.min(n, 3) }, () => sample(schema.items ?? { type: "string" }, singular(key), root, depth + 1));
  }
  if (type === "boolean") return !/^(is)?(deleted|disabled|blocked|suspended)/.test(k);
  if (type === "integer" || type === "number") {
    if (/paise$/.test(k)) return 49900;
    if (k === "limit") return 20;
    if (/age$/.test(k)) return 24;
    if (/height/.test(k)) return 168;
    if (/year/.test(k)) return 2026;
    if (k === "version") return 1;
    const min = schema.minimum ?? (schema.exclusiveMinimum !== undefined ? schema.exclusiveMinimum + 1 : 1);
    return Math.min(Math.max(min, 1), schema.maximum ?? Number.MAX_SAFE_INTEGER);
  }
  return sampleString(schema, key, k);
}

function sampleString(schema, key, k) {
  const fit = (v) => {
    let s = String(v);
    if (schema.minLength && s.length < schema.minLength) s = s.padEnd(schema.minLength, "x");
    if (schema.maxLength && s.length > schema.maxLength) s = s.slice(0, schema.maxLength);
    return s;
  };
  switch (schema.format) {
    case "email": return "riya.sharma@example.com";
    case "uuid": return /id$/.test(k) && k !== "id" ? `{{${snake(key)}}}` : UUID;
    case "date": return k.includes("birth") || k === "dob" ? "2001-05-14" : "2026-12-15";
    case "date-time": return "2026-12-15T10:30:00.000Z";
    case "uri": case "url": return "https://example.com/portfolio";
  }
  if (k === "refreshtoken") return "{{refresh_token}}";
  if (k === "mfatoken") return "{{mfa_token}}";
  if (k === "phone" || k.endsWith("phone")) return "{{member_phone}}";
  if (k === "code" || k === "otp" || k === "smscode") return "{{otp_code}}";
  if (k === "recoverycode") return "ABCD2EFGH3JKLM4N";
  if (k.includes("password")) return "{{password}}";
  if (k.includes("email")) return "riya.sharma@example.com";
  if (k === "identifier" || k === "usernameoremail") return "{{admin_email}}";
  if (k.includes("idtoken")) return "<google-id-token>";
  if (k === "token") return "<token-from-email-link>";
  if (k === "deviceid") return "postman-device-01";
  if (k === "username") return "riya_sharma";
  if (k === "firstname") return "Riya";
  if (k === "lastname") return "Sharma";
  if (/(full|display|legal)name$/.test(k) || k === "name") return fit("Riya Sharma");
  if (k.includes("company") && k.includes("name")) return "Lotus Pictures";
  if (k === "title") return fit("Lead actor for a Telugu web series");
  if (/(description|bio|about|body|message|text|content|note|notes|reason|details|comment)$/.test(k))
    return fit("Shooting in Hyderabad for 10 days in December. Fluent Telugu required.");
  if (k === "city") return "Hyderabad";
  if (k === "state") return "Telangana";
  if (k === "country") return "IN";
  if (k.includes("pincode") || k.includes("postal")) return "500081";
  if (k === "gstin") return "36AABCU9603R1ZM";
  if (k === "pan") return "ABCPS1234F";
  if (k === "locale" || k === "language") return "en";
  if (k === "cursor") return "";
  if (k === "q" || k === "query" || k === "search") return fit("actor");
  if (k.endsWith("url") || k === "website") return "https://example.com/portfolio";
  if (k.includes("instagram")) return "riya.sharma";
  if (k.endsWith("id")) return `{{${snake(key)}}}`;
  if (k.includes("color")) return "#F2A93B";
  if (schema.pattern && /^\^\\d\{(\d+)\}\$$/.test(schema.pattern)) return "1".repeat(Number(schema.pattern.match(/\d+/)[0]));
  return fit(words(key) || "string");
}

const ACRONYMS = /(otp|mfa|totp|kyc|url|id|ids|pdf|e2ee|gstin|api|csv|sms)/gi;
/** Short, consistent request name: the summary's first clause, else the handler plus its resource. */
const NAME_OVERRIDES = {
  "AuthController.signIn": "Sign in",
  "AuthController.otpRequest": "Request OTP",
  "AuthController.otpVerify": "Verify OTP",
  "AuthController.mfaVerify": "Verify MFA",
  "AuthController.mfaEmailSend": "Send MFA email code",
  "AuthController.refresh": "Refresh access token",
  "AuthController.signOut": "Sign out",
  "AuthController.revokeAll": "Sign out everywhere",
  "AuthController.googleSignIn": "Sign in with Google",
  "AuthController.me": "Get current member",
  "HealthController.live": "Liveness probe",
  "HealthController.health": "Readiness probe",
  "OpenApiController.document": "OpenAPI document",
};
/** Short, consistent request name: an override, the summary's first clause, or verb + resource. */
function requestName(op, method, handler, segments) {
  let name = NAME_OVERRIDES[op.operationId];
  if (!name && op.summary && op.summary !== handler) {
    name = op.summary.replace(/\s*\([^)]*\)/g, "").split(/;|\s—\s|:\s|, then /)[0].trim().replace(/\.$/, "");
    if (name.length > 64) name = `${name.slice(0, 61).replace(/\s+\S*$/, "")}…`;
  }
  if (!name) {
    const action = words(handler);
    const statics = segments
      .map((s, i) => [s, i])
      .filter(([s]) => !s.startsWith("{") && !["api", "v1", "admin", "me"].includes(s) && words(s) !== action);
    const [seg, i] = statics[statics.length - 1] ?? ["", 0];
    const one = segments.slice(i + 1).some((s) => s.startsWith("{"));
    const res = one ? (seg === "team" ? "team member" : singular(words(seg))) : words(seg);
    const stem = (w) => singular(w.replace(/s$/, ""));
    const overlaps = res.split(" ").some((w) => action.split(" ").some((x) => stem(x) === stem(w)));
    if (handler === "mine") name = `My ${res}`;
    else if (handler === "list" && res) name = `List ${res}`;
    else if (["get", "detail", "view", "document", "index", "live"].includes(handler) && res && method === "get") name = `Get ${res}`;
    else if (method === "get") name = !res ? `Get ${action}` : overlaps ? `Get ${res.length >= action.length ? res : action}` : `Get ${res} ${action}`;
    else if (!action.includes(" ") && res && !overlaps) name = `${action} ${res}`;
    else name = action;
    name = sentence(name);
  }
  return name.replace(ACRONYMS, (m) => m.toUpperCase());
}

const envelope = (data) => JSON.stringify({ success: true, data }, null, 2);
const errorBody = (code, message, details) =>
  JSON.stringify({ success: false, error: { code, message, requestId: "req_01JDXR4N2V8Q", timestamp: "2026-11-29T10:30:00.000Z", ...(details ? { details } : {}) } }, null, 2);

const SESSION = {
  accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMTkzYjZmMCJ9.c2lnbmF0dXJl",
  tokenType: "Bearer", expiresIn: 900, refreshToken: "rt_7f3c9a1e5b2d4c6f8a0b1c2d3e4f5a6b",
  user: { id: UUID, username: "riya_sharma", role: "member", accountType: "TALENT", status: "ACTIVE", onboardingStep: "BASIC", locale: "en" },
  isNewMember: false,
};
// Routes that can return a session ({ accessToken, refreshToken }) or a 2FA challenge ({ mfaToken }).
const SESSION_PATH = /\/auth\/(sign-in|otp\/verify|mfa\/verify|refresh|google|company-invites\/accept|staff\/accept-invite)$/;
const ASSERT_SESSION_PATH = /\/auth\/(sign-in|otp\/verify|mfa\/verify|refresh|google)$/;
// Environment values win over collection variables in Postman, so set both.
const SETTER = "const save = (k, v) => { pm.collectionVariables.set(k, v); if (pm.environment.name) pm.environment.set(k, v); };";
const SAVE_TOKENS = [
  "// Saves the session tokens (X-Client: mobile returns the refresh token in the body).",
  SETTER,
  "const body = pm.response.json();",
  "const data = body && body.data ? body.data : {};",
  "if (data.accessToken) save('access_token', data.accessToken);",
  "if (data.refreshToken) save('refresh_token', data.refreshToken);",
  "if (data.mfaToken) save('mfa_token', data.mfaToken);",
];
const ASSERT_SESSION = "pm.test('Session or 2FA challenge returned', () => pm.expect(data.accessToken || data.mfaToken).to.be.a('string'));";
const CLEAR_TOKENS = [
  SETTER,
  "if (pm.response.code < 300) {",
  "  save('access_token', '');",
  "  save('refresh_token', '');",
  "}",
];
const ERROR_OVERRIDES = {
  "AuthController.signIn": [401, "INVALID_CREDENTIALS", "Invalid credentials"],
  "AuthController.otpVerify": [401, "OTP_INVALID", "The code is incorrect or has expired"],
  "AuthController.mfaVerify": [401, "MFA_CODE_INVALID", "The authentication code is incorrect"],
  "AuthController.refresh": [401, "REFRESH_REUSED", "Your session has ended. Please sign in again."],
};

// ── build items ─────────────────────────────────────────────────────────────
const folders = new Map(); // name -> { items, sub: Map }
const pathVars = new Set();
const pendingIdCapture = []; // [item, idVar]: kept only when a request uses that path variable
// Defaults for enum-style path parameters (values from the controllers' zod param schemas).
const PATH_DEFAULTS = { kind: "categories", view: "engagement", queue: "email", platform: "INSTAGRAM",
  slot: "CASTING_PHOTO", position: "0", type: "companies", outcome: "pay", code: "FEATURED_7D" };
const v1Auth = new Set(Object.keys(doc.paths).filter((p) => p.startsWith("/api/v1/auth/")).map((p) => p.slice(7)));

for (const [apiPath, ops] of Object.entries(doc.paths)) {
  if (apiPath.startsWith("/api/auth/") && v1Auth.has(apiPath.slice(4))) continue; // legacy alias
  for (const [method, op] of Object.entries(ops)) {
    const [controller, handler] = op.operationId.split(".");
    const mod = moduleOf[controller] ?? "health";
    const access = op["x-access"] ?? {};
    const isPublic = !op.security?.length;
    const segments = apiPath.split("/").filter(Boolean);
    const variables = [];
    const urlPath = segments.map((s, i) => {
      if (!s.startsWith("{")) return s;
      const name = pathVarName(segments, i);
      pathVars.add(name);
      variables.push({ key: s.slice(1, -1), value: `{{${name}}}`, description: `\`${name}\` environment variable` });
      return `:${s.slice(1, -1)}`;
    });

    const query = (op.parameters ?? []).filter((p) => p.in === "query").map((p) => ({
      key: p.name, value: String(sample(p.schema, p.name) ?? ""), disabled: !p.required,
      description: `${p.required ? "Required" : "Optional"}${p.schema?.enum ? `. One of: ${p.schema.enum.join(", ")}` : ""}`,
    }));
    const header = [];
    const idempotent = (op.parameters ?? []).some((p) => p.in === "header" && p.name === "Idempotency-Key");
    if (idempotent) header.push({ key: "Idempotency-Key", value: "{{$guid}}", description: "Required. A retry with the same key replays the first response for 24 h." });
    const bodySchema = op.requestBody?.content?.["application/json"]?.schema;
    const body = bodySchema ? sample(bodySchema, "", bodySchema) : undefined;
    if (bodySchema) header.push({ key: "Content-Type", value: "application/json" });

    const name = requestName(op, method, handler, segments);
    const descLines = [`\`${op.operationId}\``, "", op.summary && op.summary !== handler ? op.summary : sentence(handler)];
    const accessLine = isPublic ? "Public (no token)" : [access.roles ? `Roles: ${access.roles.join(", ")}` : "Any signed-in member",
      access.accountType ? `account type: ${[].concat(access.accountType).join(", ")}` : null, access.permission ? `permission: \`${access.permission}\`` : null].filter(Boolean).join(" · ");
    descLines.push("", `**Access:** ${accessLine}`);
    if (access.rateLimits?.length) descLines.push(`**Rate limits:** ${access.rateLimits.join(", ")}`);
    if (idempotent) descLines.push("**Idempotent:** send a fresh `Idempotency-Key` (auto-filled with `{{$guid}}`).");

    const url = { raw: `{{base_url}}/${urlPath.join("/")}${query.length ? `?${query.filter((q) => !q.disabled).map((q) => `${q.key}=${q.value}`).join("&")}` : ""}`,
      host: ["{{base_url}}"], path: urlPath, ...(query.length ? { query } : {}), ...(variables.length ? { variable: variables } : {}) };
    const request = { method: method.toUpperCase(), header, url, description: descLines.join("\n"),
      ...(isPublic ? { auth: { type: "noauth" } } : {}),
      ...(body !== undefined ? { body: { mode: "raw", raw: JSON.stringify(body, null, 2), options: { raw: { language: "json" } } } } : {}) };

    // Example responses
    const isList = query.some((q) => q.key === "cursor");
    const isSession = SESSION_PATH.test(apiPath);
    const successData = isSession ? SESSION
      : isList ? { items: [{ id: UUID }], nextCursor: null }
      : method === "delete" ? { deleted: true }
      : { id: UUID };
    const status = httpCodeOf[op.operationId] ?? (method === "post" ? 201 : 200);
    const resHeaders = [{ key: "Content-Type", value: "application/json; charset=utf-8" }];
    const example = (title, code, bodyText) => ({ name: title, originalRequest: { method: request.method, header, url, ...(request.body ? { body: request.body } : {}) },
      status: { 200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 422: "Unprocessable Entity", 429: "Too Many Requests" }[code], code, _postman_previewlanguage: "json", header: resHeaders, body: bodyText });
    const response = [example("Success", status, status === 204 ? "" : envelope(successData))];
    const override = ERROR_OVERRIDES[op.operationId];
    if (override) response.push(example(override[1], override[0], errorBody(override[1], override[2])));
    else if (bodySchema || query.some((q) => !q.disabled)) {
      const field = (bodySchema?.required ?? [])[0] ?? query.find((q) => !q.disabled)?.key ?? "value";
      response.push(example("Validation error", 422, errorBody("VALIDATION_ERROR", "Some details need fixing. Check the highlighted fields and try again.", { [field]: "This field is required." })));
    } else if (variables.length) response.push(example("Not found", 404, errorBody("NOT_FOUND", "We couldn't find that. It may have been removed, or the link may be wrong.")));
    if (!isPublic) {
      if (access.roles) response.push(example("Forbidden", 403, errorBody("FORBIDDEN", "You don't have permission to do this. Ask an admin if you think you should.")));
      else if (access.accountType) response.push(example("Wrong account type", 403, errorBody("ACCOUNT_TYPE_REQUIRED", "This action is not available for your account type")));
      response.push(example("Not signed in", 401, errorBody("AUTH_REQUIRED", "Please sign in to continue.")));
    } else if (access.rateLimits?.length) response.push(example("Rate limited", 429, errorBody("RATE_LIMITED", "You're going a bit fast. Wait a moment and try again.")));

    // Scripts: token capture, id capture on create
    const exec = [];
    if (isSession) exec.push(...SAVE_TOKENS, ...(ASSERT_SESSION_PATH.test(apiPath) ? [ASSERT_SESSION] : []));
    if (/sign-?out|revoke-all/i.test(apiPath)) exec.push(...CLEAR_TOKENS);
    const last = segments[segments.length - 1];
    const idVar = `${snake(singular(last))}_id`;
    const item = { name, request, response, ...(exec.length ? { event: [{ listen: "test", script: { type: "text/javascript", exec } }] } : {}) };
    if (method === "post" && !last.startsWith("{") && status === 201 && !isSession) pendingIdCapture.push([item, idVar]);

    const isAdmin = segments[2] === "admin" || controller.endsWith("AdminController");
    const top = isAdmin ? "Admin" : FOLDER_NAMES[mod] ?? sentence(mod);
    if (!folders.has(top)) folders.set(top, { items: [], sub: new Map() });
    const f = folders.get(top);
    if (isAdmin) {
      const subName = mod === "admin" ? sentence(segments[3] ?? "General") : FOLDER_NAMES[mod] ?? sentence(mod);
      if (!f.sub.has(subName)) f.sub.set(subName, []);
      f.sub.get(subName).push(item);
    } else f.items.push(item);
  }
}

const dedupe = (items) => {
  const seen = new Map();
  for (const i of items) seen.set(i.name, (seen.get(i.name) ?? 0) + 1);
  for (const i of items) if (seen.get(i.name) > 1) i.name = `${i.name} (${i.request.method} /${i.request.url.path.slice(2).join("/")})`;
  return items;
};
for (const [it, idVar] of pendingIdCapture) {
  if (!pathVars.has(idVar)) continue;
  const lines = [SETTER, "const created = pm.response.json();",
    `if (created && created.data && created.data.id) save('${idVar}', created.data.id);`];
  if (it.event) it.event[0].script.exec.push(...lines.filter((l) => !it.event[0].script.exec.includes(l)));
  else it.event = [{ listen: "test", script: { type: "text/javascript", exec: lines } }];
}

// Sign-in first inside Auth, then alphabetical by name; admin sub-folders alphabetical.
const AUTH_FIRST = ["Sign in", "Request OTP", "Verify OTP", "Verify MFA", "Send MFA email code", "Refresh access token", "Get current member", "Sign out"];
const rank = (n) => { const i = AUTH_FIRST.indexOf(n); return i < 0 ? 99 : i; };
const byName = (a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
const item = [...folders.entries()]
  .sort(([a], [b]) => (FOLDER_ORDER.indexOf(a) + 1 || 99) - (FOLDER_ORDER.indexOf(b) + 1 || 99))
  .map(([name, f]) => (dedupe(f.items), [...f.sub.values()].forEach(dedupe), {
    name,
    ...(FOLDER_DESC[name] ? { description: FOLDER_DESC[name] } : {}),
    item: [...f.items.sort(byName), ...[...f.sub.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([n, items]) => ({ name: n, item: items.sort(byName) }))],
  }));

const count = (items) => items.reduce((n, i) => n + (i.item ? count(i.item) : 1), 0);
const collection = {
  info: {
    name: "True Casting API",
    _postman_id: "5f0c2a7e-6c1b-4d8e-9a3f-2b7d1e4c8a90",
    description: [
      "Every endpoint of the True Casting API (NestJS + Fastify), generated from the route table and zod schemas.",
      "",
      "**Setup**",
      "1. Import `True-Casting.postman_environment.json` and select it.",
      "2. Set `base_url` (default `http://localhost:5003`) and the credential variables.",
      "3. Run **Auth › Sign in** (staff and web companies: email or username + password) or **Auth › Request OTP → Verify OTP** (talent and company phone sign-in). The access and refresh tokens are saved automatically; every other request uses `{{access_token}}`.",
      "4. If sign-in returns `mfaRequired`, run **Auth › Verify MFA** with the authenticator code; `mfa_token` is already filled.",
      "",
      "**Conventions**",
      "- Requests send `X-Client: mobile`, so the refresh token comes back in the body and no cookies (and no CSRF origin check) are involved.",
      "- Success: `{ success: true, data }`. Error: `{ success: false, error: { code, message, requestId, timestamp, details? } }`. Switch on `error.code`.",
      "- Lists are cursor-paginated: `?limit=` and `?cursor=` from the previous page's `nextCursor`.",
      "- Idempotent routes auto-send `Idempotency-Key: {{$guid}}`.",
      "- Example responses show the envelope and key fields only; the full contract is `docs/API.md` and `GET /api/v1/openapi.json`.",
      "",
      `Requests: ${0}`,
    ].join("\n"),
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  auth: { type: "bearer", bearer: [{ key: "token", value: "{{access_token}}", type: "string" }] },
  event: [
    { listen: "prerequest", script: { type: "text/javascript", exec: [
      "// Mobile client: refresh token in the body, no cookies, no CSRF origin check.",
      "pm.request.headers.upsert({ key: 'X-Client', value: 'mobile' });",
      "pm.request.headers.upsert({ key: 'X-App-Version', value: pm.variables.get('app_version') || '1.1.0' });",
      "pm.request.headers.upsert({ key: 'Accept-Language', value: pm.variables.get('locale') || 'en' });",
      "pm.request.headers.upsert({ key: 'X-Request-Id', value: pm.variables.replaceIn('{{$guid}}') });",
    ] } },
    { listen: "test", script: { type: "text/javascript", exec: [
      "pm.test('No server error', () => pm.expect(pm.response.code).to.be.below(500));",
      "if ((pm.response.headers.get('Content-Type') || '').includes('application/json')) {",
      "  pm.test('Response uses the API envelope', () => pm.expect(pm.response.json()).to.have.property('success'));",
      "}",
    ] } },
  ],
  variable: [
    { key: "access_token", value: "" },
    { key: "refresh_token", value: "" },
    { key: "mfa_token", value: "" },
  ],
  item,
};
collection.info.description = collection.info.description.replace("Requests: 0", `Requests: ${count(item)}`);

const env = {
  id: "8c1e7d2a-3b4f-4a6e-9d0c-1f2e3a4b5c6d",
  name: "True Casting – Local",
  values: [
    { key: "base_url", value: "http://localhost:5003", type: "default", enabled: true },
    { key: "access_token", value: "", type: "secret", enabled: true },
    { key: "refresh_token", value: "", type: "secret", enabled: true },
    { key: "mfa_token", value: "", type: "secret", enabled: true },
    { key: "admin_email", value: "admin@example.com", type: "default", enabled: true },
    { key: "password", value: "", type: "secret", enabled: true },
    { key: "member_phone", value: "+919876543210", type: "default", enabled: true },
    { key: "otp_code", value: "123456", type: "default", enabled: true },
    { key: "locale", value: "en", type: "default", enabled: true },
    { key: "app_version", value: "1.1.0", type: "default", enabled: true },
    ...[...pathVars].sort().map((key) => ({ key, value: PATH_DEFAULTS[key] ?? "", type: "default", enabled: true })),
  ],
  _postman_variable_scope: "environment",
};

fs.writeFileSync(path.join(here, "True-Casting.postman_collection.json"), `${JSON.stringify(collection, null, 2)}\n`);
fs.writeFileSync(path.join(here, "True-Casting.postman_environment.json"), `${JSON.stringify(env, null, 2)}\n`);
console.log(`Wrote ${count(item)} requests in ${item.length} folders; ${env.values.length} environment variables.`);
