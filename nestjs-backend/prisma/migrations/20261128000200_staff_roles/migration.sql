-- Admin team roles with per-section access (admin Figma: Roles & permissions).
CREATE TABLE "staff_roles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sections" TEXT[],
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "staff_roles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_roles_name_key" ON "staff_roles"("name");

ALTER TABLE "Member" ADD COLUMN "staff_role_id" UUID;
ALTER TABLE "admin_invites" ADD COLUMN "staff_role_id" UUID;

ALTER TABLE "Member" ADD CONSTRAINT "members_staff_role_id_fkey"
  FOREIGN KEY ("staff_role_id") REFERENCES "staff_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "admin_invites" ADD CONSTRAINT "admin_invites_staff_role_id_fkey"
  FOREIGN KEY ("staff_role_id") REFERENCES "staff_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Default roles from the Figma; Admin members hold the system Super Admin role.
INSERT INTO "staff_roles" ("id", "name", "description", "sections", "is_system", "updated_at") VALUES
  (gen_random_uuid(), 'Super Admin', 'All sections and permissions',
   ARRAY['dashboard','verifications','listings','reports','users','payments','pricing','analytics','team','settings'], true, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Trust & Safety Lead', 'Dashboard, Verifications, Listings, Reports, Users',
   ARRAY['dashboard','verifications','listings','reports','users','settings'], false, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Finance Manager', 'Dashboard, Payments, Analytics',
   ARRAY['dashboard','payments','analytics','settings'], false, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Support Moderator', 'Dashboard, Reports, Users',
   ARRAY['dashboard','reports','users','settings'], false, CURRENT_TIMESTAMP);

UPDATE "Member" SET "staff_role_id" = (SELECT "id" FROM "staff_roles" WHERE "name" = 'Super Admin')
  WHERE "role" = 'Admin';
UPDATE "Member" SET "staff_role_id" = (SELECT "id" FROM "staff_roles" WHERE "name" = 'Trust & Safety Lead')
  WHERE "role" = 'Support';
