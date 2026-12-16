---
last_updated: 2026-11-29
status: stable
---

## Purpose

Give multiple people separate accounts in a single company workspace with shared workflow records and a shared wallet.

## User Flow

The owner opens Team from company settings, invites a teammate by email, and can revoke an invite or remove a teammate. The invite expires after seven days. The recipient verifies a new phone and accepts the terms on the web, then signs into the same workspace on web or mobile. Active members can post, review applications, shortlist, invite talent, unlock conversations and chat. The owner manages the profile, verification, team and billing. A seat-locked teammate can open support and manage their own session.

## API Endpoints Touched

`GET /company/team`, `GET /company/activity`, `POST /company/team/invites`, `DELETE /company/team/invites/:id`, `DELETE /company/team/:memberId`, `GET /auth/company-invites/:token`, `POST /auth/company-invites/accept`, and `GET /me`.

## DB Models/Tables Touched

`CompanyProfile`, `CompanyMember`, `CompanyInvite`, `Member`, `RefreshToken`, `ChatThread`, `ChatReadState`, `ApplicationEvent`, `Listing`, `AuditLog`, and `OutboxEvent`.

## Plan/Tier Gating Logic

Pay as you go includes the owner seat. Active members and open invites use the plan's seats. A company row lock protects concurrent invites and redemptions. A downgrade seat-locks newer members first. When seats return, the oldest locked members regain access first. The owner's account status also gates their teammates' access.

## Related File Paths

`nestjs-backend/src/modules/company/company-team.*`, `company-directory.service.ts`, `nestjs-backend/src/modules/auth/company-invites.controller.ts`, `docs/adr/0007-company-teams.md`, `components/company/company-team.tsx`, `app/(app)/auth/company/accept/page.tsx`, and `my-expo-app/app/company/team.tsx`.

## Known Issues / Edge Cases

Team acceptance depends on production SMS delivery. Removed members remain associated with their company for audit history and can use account and support routes after signing in again. Removing the teammate keeps company threads. The original unlock actor remains in chat and ledger records. Ownership transfer is out of scope.
