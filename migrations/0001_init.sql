-- Players and how they sign in. Only the provider and its user id are kept:
-- no email, no name, no picture. Times are epoch milliseconds.

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  -- 1: not shown on any leaderboard.
  hidden INTEGER NOT NULL DEFAULT 0,
  theme TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE oauth_identities (
  provider TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, provider_user_id)
);

-- id_hash: SHA-256 of the cookie's token; the token itself is never stored.
CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_expires_at ON sessions (expires_at);
