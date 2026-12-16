-- One row per member, IST day and client: DAU/WAU/MAU, retention and platform mix.
CREATE TABLE member_activity_days (
  member_id uuid NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  day date NOT NULL,
  client "ClientKind" NOT NULL,
  PRIMARY KEY (member_id, day, client)
);
CREATE INDEX member_activity_days_day_idx ON member_activity_days (day);

-- Server errors and failed jobs, grouped by fingerprint (messages are scrubbed of personal data).
CREATE TABLE error_events (
  fingerprint varchar(64) PRIMARY KEY,
  source varchar(16) NOT NULL,
  location varchar(200) NOT NULL,
  name varchar(80) NOT NULL,
  code varchar(64),
  message varchar(300) NOT NULL,
  count integer NOT NULL DEFAULT 0,
  first_seen_at timestamptz(3) NOT NULL DEFAULT now(),
  last_seen_at timestamptz(3) NOT NULL DEFAULT now(),
  last_request_id varchar(64),
  resolved_at timestamptz(3),
  resolved_by uuid
);
CREATE INDEX error_events_last_seen_idx ON error_events (last_seen_at DESC, fingerprint DESC);
