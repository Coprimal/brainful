-- A fourth difficulty, 'superhard': never with a time limit. SQLite cannot
-- change a CHECK in place, so the table is made again and its rows copied.
CREATE TABLE levels_new (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  -- From 101 on, in the order of release within the type.
  no INTEGER NOT NULL,
  difficulty TEXT NOT NULL
    CHECK (difficulty IN ('easy', 'medium', 'hard', 'superhard')),
  effort REAL NOT NULL,
  guess REAL NOT NULL,
  time_limit INTEGER,
  added TEXT,
  -- A hash of the board's normal form: the same board never comes twice.
  key TEXT NOT NULL,
  -- JSON with `prompt` if any, `credit` and `data`.
  level TEXT NOT NULL,
  UNIQUE (type, no),
  UNIQUE (type, key),
  CHECK (difficulty <> 'superhard' OR time_limit IS NULL)
) WITHOUT ROWID;

INSERT INTO levels_new
  (id, type, no, difficulty, effort, guess, time_limit, added, key, level)
SELECT id, type, no, difficulty, effort, guess, time_limit, added, key, level
FROM levels;

DROP TABLE levels;
ALTER TABLE levels_new RENAME TO levels;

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
