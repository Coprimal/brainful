-- An account's game. Stars are only ever the sum of `ledger`; hints taken and
-- things bought are read from it too, never stored twice.

-- The one open play of a player on a level: a new start replaces it, a solve
-- deletes it.
CREATE TABLE attempts (
  player_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  -- Timed levels only.
  deadline INTEGER,
  extensions INTEGER NOT NULL DEFAULT 0,
  -- Opened from the archive: the past day it was the puzzle of.
  daily_day TEXT,
  PRIMARY KEY (player_id, level_id)
);

-- The first solve of each level.
CREATE TABLE solves (
  player_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  solved_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  hinted INTEGER NOT NULL,
  submission TEXT NOT NULL,
  PRIMARY KEY (player_id, level_id)
);

-- Every level solved on a day, repeats included. imported: only the guest
-- progress of a sign-in says so.
CREATE TABLE day_solves (
  player_id TEXT NOT NULL,
  day TEXT NOT NULL,
  level_id TEXT NOT NULL,
  imported INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day, level_id)
);

-- The first time of the day on its Puzzle of the Day, from live plays only.
CREATE TABLE daily_times (
  day TEXT NOT NULL,
  player_id TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  PRIMARY KEY (day, player_id)
);

-- src/core/economy/ledger.ts. imported: never on the weekly board.
CREATE TABLE ledger (
  player_id TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  level_id TEXT,
  day TEXT NOT NULL,
  at INTEGER NOT NULL,
  imported INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, id)
);

CREATE INDEX ledger_live_earns ON ledger (day)
  WHERE kind = 'earn' AND imported = 0;

CREATE TABLE favorites (
  player_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (player_id, level_id)
);

ALTER TABLE players ADD COLUMN shares INTEGER NOT NULL DEFAULT 0;
