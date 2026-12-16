# ADR 0007 — Company teams

## Decision

`company_profiles.member_id` identifies the owner. `company_members` grants workspace access and assigns the `OWNER` or `MEMBER` role. The migration creates one owner membership for every existing company. A member belongs to one company, and the owner role cannot be transferred through the API.

Owners manage billing, verification, the company profile, and the team. Active members work on the same posts, applications, shortlists, and conversations. The company owns those records and the wallet. The ledger and chat thread preserve the member who performed each unlock. Each teammate has an independent chat read state.

Team mutations take a lock on the company row. Unexpired invitations reserve seats. An invitation contains a single-use, seven-day credential whose hash is stored in `company_invites`. The email outbox encrypts the link for delivery. Acceptance verifies a new phone number and records consent in the same transaction that creates the membership. Removal revokes HTTP sessions and disconnects sockets immediately.

Plan changes allocate available seats to the oldest members first. A locked seat keeps the member's data and their access to support and account controls. The workspace also locks when the owner's account is inactive. A block between a talent and any active teammate applies across the workspace.
