-- The levels made by programs; the hand-made ones are files in levels/. Written
-- only by src/core/level-rows.ts.

-- A level waits in the reserve while `added` is NULL. Its release sets `added`
-- to that UTC day, and from then on the row never changes.
CREATE TABLE levels (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  -- From 101 on, in the order of release within the type.
  no INTEGER NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  effort REAL NOT NULL,
  guess REAL NOT NULL,
  time_limit INTEGER,
  added TEXT,
  -- A hash of the board's normal form: the same board never comes twice.
  key TEXT NOT NULL,
  -- JSON with `prompt` if any, `credit` and `data`.
  level TEXT NOT NULL,
  UNIQUE (type, no),
  UNIQUE (type, key)
) WITHOUT ROWID;

-- A type's published levels as one JSON array without the boards, so that a
-- list is one row to read. `reserve` counts the levels still waiting. `rev` is
-- the version at which the list last changed, and the row with the type ''
-- holds the version of the whole catalogue there. `noticed` is the UTC day of
-- the last notice to the owner about the type.
CREATE TABLE level_lists (
  type TEXT PRIMARY KEY,
  rev INTEGER NOT NULL,
  list TEXT NOT NULL,
  reserve INTEGER NOT NULL,
  noticed TEXT
) WITHOUT ROWID;
INSERT INTO level_lists VALUES ('', 0, '[]', 0, NULL);

-- Past picks and solves rest on the published levels, so those are frozen. The
-- lookups are for UPDATE OR REPLACE: moving a reserve row onto a published one
-- would delete that one without the trigger below. A reserve row never finds
-- itself, because its own `added` is still NULL here.
CREATE TRIGGER levels_frozen_update
BEFORE UPDATE ON levels
WHEN OLD.added IS NOT NULL OR EXISTS (
  SELECT 1 FROM levels WHERE id = NEW.id AND added IS NOT NULL
) OR EXISTS (
  SELECT 1 FROM levels
  WHERE type = NEW.type AND no = NEW.no AND added IS NOT NULL
) OR EXISTS (
  SELECT 1 FROM levels
  WHERE type = NEW.type AND key = NEW.key AND added IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'a published level never changes');
END;

CREATE TRIGGER levels_frozen_delete
BEFORE DELETE ON levels
WHEN OLD.added IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'a published level never changes');
END;

-- INSERT OR REPLACE deletes the old row without the trigger above. Three
-- lookups instead of one with OR: each has its own index.
CREATE TRIGGER levels_frozen_insert
BEFORE INSERT ON levels
WHEN EXISTS (
  SELECT 1 FROM levels WHERE id = NEW.id AND added IS NOT NULL
) OR EXISTS (
  SELECT 1 FROM levels
  WHERE type = NEW.type AND no = NEW.no AND added IS NOT NULL
) OR EXISTS (
  SELECT 1 FROM levels
  WHERE type = NEW.type AND key = NEW.key AND added IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'a published level never changes');
END;
