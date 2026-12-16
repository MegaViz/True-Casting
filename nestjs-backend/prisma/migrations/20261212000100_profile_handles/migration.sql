-- Public profile handles: /@handle (talent) and /c/handle (company).
-- One namespace (profile_handles) holds current and retired handles; rows are
-- never deleted, so old links keep redirecting and a handle is never reissued.

ALTER TABLE "talent_profiles" ADD COLUMN "handle" CITEXT,
ADD COLUMN "handle_changed_at" TIMESTAMPTZ(3);

ALTER TABLE "company_profiles" ADD COLUMN "handle" CITEXT,
ADD COLUMN "handle_changed_at" TIMESTAMPTZ(3);

CREATE TABLE "profile_handles" (
    "handle" CITEXT NOT NULL,
    "talent_id" UUID,
    "company_id" UUID,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retired_at" TIMESTAMPTZ(3),

    CONSTRAINT "profile_handles_pkey" PRIMARY KEY ("handle"),
    -- A tombstone (both NULL) keeps the handle reserved after its profile is gone.
    CONSTRAINT "profile_handles_one_owner_chk" CHECK (num_nonnulls("talent_id", "company_id") <= 1),
    CONSTRAINT "profile_handles_format_chk" CHECK ("handle" ~ '^[a-z0-9]([a-z0-9._]{1,28})[a-z0-9]$')
);

-- Backfill existing profiles, oldest first so the earliest account keeps the plain name.
-- Mirrors handleBase()/RESERVED_HANDLES in src/core/text/handle.ts.
DO $$
DECLARE
  r RECORD;
  base TEXT;
  candidate TEXT;
  n INT;
  reserved TEXT[] := ARRAY['about','account','admin','administrator','api','app','apps','auth','billing','blog','brand','brand_collabs','c','careers','casting','casting_calls','chat','community_guidelines','company','companies','contact','cookies','dashboard','download','email','faq','features','guardians','help','home','l','legal','listing','listings','login','logout','manifest','me','member','moderator','news','notifications','null','official','onboarding','press','pricing','privacy','profile','register','robots','root','safety','security','settings','signin','sign_in','signup','sign_up','sitemap','staff','static','status','support','system','talent','team','terms','true_casting','truecasting','u','undefined','verified','wallet','well_known','www'];
BEGIN
  FOR r IN
    SELECT 'talent' AS kind, id, COALESCE(NULLIF(stage_name, ''), NULLIF(display_name, ''), '') AS name, created_at FROM talent_profiles
    UNION ALL
    SELECT 'company', id, company_name, created_at FROM company_profiles
    ORDER BY created_at, id
  LOOP
    base := trim(BOTH '_' FROM left(regexp_replace(lower(r.name), '[^a-z0-9]+', '_', 'g'), 26));
    IF length(base) < 3 OR base = ANY (reserved) OR base LIKE 'deleted\_%'
       OR replace(base, '_', '') ~ '(truecasting|official|verified)' THEN
      base := r.kind;
    END IF;
    candidate := base;
    n := 1;
    WHILE candidate = ANY (reserved) OR EXISTS (SELECT 1 FROM profile_handles WHERE handle = candidate) LOOP
      n := n + 1;
      candidate := base || n;
    END LOOP;
    IF r.kind = 'talent' THEN
      INSERT INTO profile_handles (handle, talent_id) VALUES (candidate, r.id);
      UPDATE talent_profiles SET handle = candidate WHERE id = r.id;
    ELSE
      INSERT INTO profile_handles (handle, company_id) VALUES (candidate, r.id);
      UPDATE company_profiles SET handle = candidate WHERE id = r.id;
    END IF;
  END LOOP;
END $$;

ALTER TABLE "talent_profiles" ALTER COLUMN "handle" SET NOT NULL;
ALTER TABLE "company_profiles" ALTER COLUMN "handle" SET NOT NULL;

CREATE INDEX "profile_handles_talent_id_idx" ON "profile_handles"("talent_id");
CREATE INDEX "profile_handles_company_id_idx" ON "profile_handles"("company_id");
CREATE UNIQUE INDEX "talent_profiles_handle_key" ON "talent_profiles"("handle");
CREATE UNIQUE INDEX "company_profiles_handle_key" ON "company_profiles"("handle");
-- One current handle per owner.
CREATE UNIQUE INDEX "profile_handles_current_talent" ON "profile_handles"("talent_id") WHERE "is_current";
CREATE UNIQUE INDEX "profile_handles_current_company" ON "profile_handles"("company_id") WHERE "is_current";

ALTER TABLE "profile_handles" ADD CONSTRAINT "profile_handles_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profile_handles" ADD CONSTRAINT "profile_handles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "company_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
