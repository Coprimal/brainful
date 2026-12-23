-- Levels made by players, from the first draft to a published level. Nothing
-- here ever pays stars: plays of these levels stay out of solves and ledger.

CREATE TABLE creations (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  -- The editor's own document (JSON). The server never looks into it.
  doc TEXT NOT NULL,
  -- The level as it is played, checked by the server. Empty until published.
  data TEXT,
  solution TEXT,
  difficulty TEXT,
  data_hash TEXT,
  -- 'draft', 'published', 'withdrawn' by its author or 'removed' by the admin.
  status TEXT NOT NULL DEFAULT 'draft',
  removed_reason TEXT,
  -- Goes up with every save, so an older tab cannot overwrite a newer one.
  rev INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER
);

-- None on updated_at: every autosave would write it too.
CREATE INDEX creations_player ON creations (player_id);

CREATE INDEX creations_published ON creations (type, published_at)
  WHERE status = 'published';

-- Finds the same board published before.
CREATE INDEX creations_data_hash ON creations (type, data_hash)
  WHERE data_hash IS NOT NULL;

-- A player on a published level: the clock, then the first solve.
CREATE TABLE creation_plays (
  creation_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  -- Empty: solved without a stored start, so with no time.
  started_at INTEGER,
  solved_at INTEGER,
  duration_ms INTEGER,
  submission TEXT,
  PRIMARY KEY (creation_id, player_id)
);

-- One report per player and level, open until the admin has dealt with it.
CREATE TABLE creation_reports (
  creation_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  at INTEGER NOT NULL,
  resolved_at INTEGER,
  PRIMARY KEY (creation_id, player_id)
);
