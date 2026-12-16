CREATE TYPE "CompanyMemberRole" AS ENUM ('OWNER', 'MEMBER');
CREATE TYPE "CompanyMemberStatus" AS ENUM ('ACTIVE', 'SEAT_LOCKED', 'REMOVED');

CREATE TABLE company_members (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  member_id uuid NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  role "CompanyMemberRole" NOT NULL,
  status "CompanyMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX company_members_member_id_key ON company_members (member_id);
CREATE INDEX company_members_company_id_status_idx ON company_members (company_id, status);
CREATE UNIQUE INDEX company_members_one_owner ON company_members (company_id) WHERE role = 'OWNER';

CREATE TABLE company_invites (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  email citext NOT NULL,
  name varchar(120) NOT NULL,
  token_hash varchar(64) NOT NULL,
  invited_by uuid NOT NULL,
  expires_at timestamptz(3) NOT NULL,
  accepted_at timestamptz(3),
  revoked_at timestamptz(3),
  created_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX company_invites_token_hash_key ON company_invites (token_hash);
CREATE INDEX company_invites_company_id_expires_at_idx ON company_invites (company_id, expires_at);
CREATE UNIQUE INDEX company_invites_one_open ON company_invites (company_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

INSERT INTO company_members (id, company_id, member_id, role)
SELECT gen_random_uuid(), id, member_id, 'OWNER' FROM company_profiles;

CREATE INDEX chat_threads_workspace_inbox_idx ON chat_threads (company_id, updated_at DESC, id DESC);

ALTER TABLE listings ADD COLUMN submitted_by_member_id uuid;
UPDATE listings AS l SET submitted_by_member_id = cp.member_id
FROM company_profiles AS cp WHERE l.company_id = cp.id AND l.submitted_at IS NOT NULL;
