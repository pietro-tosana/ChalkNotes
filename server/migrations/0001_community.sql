-- SPDX-License-Identifier: AGPL-3.0-only
-- The community, first version. Nothing here says who a climber is: a username, a public key and
-- what they chose to publish. No email, no IP address, no diary. Times are ms since 1970.

CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  -- SHA-256 of the recovery code (78 random bits): the code itself is never stored.
  recovery TEXT NOT NULL,
  moderator INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- One key per device: the private half never leaves it.
CREATE TABLE keys (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX keys_profile ON keys(profile_id);

CREATE TABLE betas (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  -- The beta itself, in the format of a shared link (src/features/io/betaLink.ts).
  payload TEXT NOT NULL,
  -- Read from the payload by the server, for the lists and the map.
  name TEXT NOT NULL,
  grade TEXT,
  style TEXT NOT NULL,
  area TEXT,
  sector TEXT,
  moves INTEGER NOT NULL,
  notes INTEGER NOT NULL,
  -- The crag: 'osm:node/123', 'openbeta:<uuid>' or 'pin:45.4570,7.3000'.
  place TEXT NOT NULL,
  place_name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  -- 0 public, 1 hidden by reports until a moderator looks, 2 removed by a moderator.
  hidden INTEGER NOT NULL DEFAULT 0,
  hidden_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX betas_recent ON betas(hidden, created_at);
CREATE INDEX betas_place ON betas(place, hidden);
CREATE INDEX betas_profile ON betas(profile_id);

CREATE TABLE thanks (
  beta_id TEXT NOT NULL REFERENCES betas(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (beta_id, profile_id)
);
CREATE INDEX thanks_profile ON thanks(profile_id);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  beta_id TEXT NOT NULL REFERENCES betas(id) ON DELETE CASCADE,
  -- A hash of a random device token and the beta: tells two reporters apart, names neither.
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL,
  text TEXT,
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  UNIQUE (beta_id, reporter)
);
CREATE INDEX reports_open ON reports(closed_at, beta_id);

-- Counters of the daily limits, dropped after two days.
CREATE TABLE limits (
  key TEXT NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (key, day)
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
