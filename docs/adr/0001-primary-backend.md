# 0001 Backend implementation

Status: Accepted (revised 27 Nov 2026)

## Context
The backend once existed in three variants: Express, NestJS + Fastify and NestJS + Express. Keeping several multiplies every security review and every feature.

## Decision
True Casting keeps **one** API: `nestjs-backend/` (NestJS 12 + Fastify, Prisma 7, PostgreSQL). The Express and NestJS + Express variants are removed. The PRD's backend line ("Node.js, Express or NestJS") is satisfied by NestJS, whose module structure suits the number of product domains (listings, applications, chat, credits, verification, moderation).

## Consequences
Every contract change is made once, in `nestjs-backend/`, and documented in `docs/API.md`. The React Native app and the web consume the same API.
