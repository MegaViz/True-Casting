# Rollback runbook

1. Redeploy the previous application version. If later migrations are already applied and the previous version checks Prisma status at boot, build the previous application code with the current migration history. See [the deploy runbook](deploy.md).
2. Never roll the schema back; ship a forward-fix migration instead. Destructive migrations follow expand, migrate, contract so the previous app version keeps working against the new schema.
3. Verify `GET /readyz` returns 200 and that sign-in, refresh and sign-out work.
4. Record the incident and the fix in `docs/`.
