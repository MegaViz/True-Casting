/**
 * Query-key factory. Every cache entry is keyed here so invalidation after a
 * mutation or a realtime event names the same keys the queries use.
 */
import type { Query } from "@/lib/api/client";

export const keys = {
  me: ["me"] as const,
  onboarding: ["me", "onboarding"] as const,
  sessions: ["me", "sessions"] as const,
  notificationPreferences: ["me", "notification-preferences"] as const,
  consents: ["me", "consents"] as const,

  catalog: (locale: string) => ["public", "catalog", locale] as const,
  appConfig: ["public", "app-config"] as const,

  talentMe: ["talent", "me"] as const,
  talentStats: ["talent", "me", "stats"] as const,
  rateSuggestions: ["talent", "me", "rate-suggestions"] as const,
  kyc: ["kyc"] as const,
  feedSummary: ["feed", "summary"] as const,
  feedSaved: ["feed", "saved"] as const,
  feed: (type: "ALL" | "COLLAB" | "CASTING", filters: Query) =>
    ["feed", type, filters] as const,
  banners: (placement: string) => ["banners", placement] as const,

  company: ["company", "me"] as const,
  companyVerification: ["company", "verification"] as const,

  listings: {
    all: ["listings"] as const,
    mine: (filters: Query) => ["listings", "mine", filters] as const,
    detail: (id: string) => ["listings", "detail", id] as const,
    preview: (id: string) => ["listings", "preview", id] as const,
    applicants: (id: string, filters: Query) =>
      ["listings", "applicants", id, filters] as const,
  },

  applications: {
    all: ["applications"] as const,
    mine: (status?: string) =>
      ["applications", "mine", status ?? "all"] as const,
    detail: (id: string) => ["applications", id] as const,
    timeline: (id: string) => ["applications", id, "timeline"] as const,
  },

  talent: {
    search: (filters: Query) => ["talent", "search", filters] as const,
    profile: (id: string) => ["talent", "profile", id] as const,
  },

  shortlists: {
    all: ["shortlists"] as const,
    detail: (id: string) => ["shortlists", id] as const,
  },

  chat: {
    threads: ["chat", "threads"] as const,
    thread: (id: string) => ["chat", "thread", id] as const,
    messages: (id: string) => ["chat", "messages", id] as const,
    terms: (id: string) => ["chat", "terms", id] as const,
  },

  notifications: {
    all: ["notifications"] as const,
    list: ["notifications", "list"] as const,
    unread: ["notifications", "unread"] as const,
  },

  credits: {
    wallet: ["credits", "wallet"] as const,
    ledger: ["credits", "ledger"] as const,
  },

  billing: {
    catalog: ["billing", "catalog"] as const,
    orders: ["billing", "orders"] as const,
    order: (id: string) => ["billing", "orders", id] as const,
  },

  blocks: ["blocks"] as const,
  reports: ["reports", "mine"] as const,
  media: (id: string) => ["media", id] as const,

  admin: {
    permissions: ["admin", "permissions"] as const,
    dashboard: ["admin", "dashboard"] as const,
    verifications: (type: string, filters: Query) =>
      ["admin", "verifications", type, filters] as const,
    verification: (type: string, id: string) =>
      ["admin", "verifications", type, "detail", id] as const,
    listings: (filters: Query) => ["admin", "listings", filters] as const,
    listing: (id: string) => ["admin", "listings", "detail", id] as const,
    reports: (filters: Query) => ["admin", "reports", filters] as const,
    report: (id: string) => ["admin", "reports", "detail", id] as const,
    users: (filters: Query) => ["admin", "users", filters] as const,
    user: (id: string) => ["admin", "users", "detail", id] as const,
    orders: (filters: Query) => ["admin", "orders", filters] as const,
    payments: ["admin", "payments"] as const,
    ledger: ["admin", "ledger"] as const,
    packs: ["admin", "packs"] as const,
    plans: ["admin", "plans"] as const,
    pricing: ["admin", "pricing"] as const,
    analytics: (metric: string, from: string, to: string) =>
      ["admin", "analytics", metric, from, to] as const,
    team: ["admin", "team"] as const,
    roles: ["admin", "roles"] as const,
  },
};
