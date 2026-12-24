-- Visit statistics: totals of a UTC day ("YYYY-MM-DD"), never a row per visit
-- and nothing about who came. What is counted: src/worker/visits.ts.

-- One total per value of each `name`: 'referrer', 'browser', 'device',
-- 'country' or 'player'. 'writes' (value '') is the day's budget of writes.
CREATE TABLE visit_counts (
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, name, value)
) WITHOUT ROWID;

CREATE TABLE play_counts (
  day TEXT NOT NULL,
  type TEXT NOT NULL,
  starts INTEGER NOT NULL,
  solves INTEGER NOT NULL,
  seconds INTEGER NOT NULL,
  PRIMARY KEY (day, type)
) WITHOUT ROWID;
