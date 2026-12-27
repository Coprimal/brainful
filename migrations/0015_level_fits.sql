-- The living difficulty: how hard each level is, as its starts and solves
-- tell. Worked out for all types at once, at most once an hour. `fit` is one
-- type's levels as JSON. The row with the type '' is the clock: its `at` (ms)
-- is when the last fit began.

CREATE TABLE level_fits (
  type TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  fit TEXT NOT NULL
) WITHOUT ROWID;
INSERT INTO level_fits VALUES ('', 0, '');

-- A level takes only so many reports a day: `day_n` are those of `day` (UTC).
ALTER TABLE level_counts ADD COLUMN day TEXT NOT NULL DEFAULT '';
ALTER TABLE level_counts ADD COLUMN day_n INTEGER NOT NULL DEFAULT 0;
