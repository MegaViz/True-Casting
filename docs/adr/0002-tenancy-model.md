# 0002 Tenancy model

Status: Accepted

## Context
The schema has no organization or tenant model. Every `Member` belongs to the single deployment, and the first member to register becomes its `Admin`.

## Decision
True Casting is single-tenant: one marketplace. Product models relate to `Member` and rely on the global guards and `@Roles()` for access control; marketplace ownership (a company's listings, a talent's applications) is checked in each service.

## Consequences
Multi-tenancy is a deliberate follow-up: add an `organizationId` discriminator to every tenant-owned table, carry the tenant in the access-token claims, scope every query and cache key to it, and consider Postgres row-level security as defence in depth.
