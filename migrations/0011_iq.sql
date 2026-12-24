-- The weekly IQ test (src/worker/iq.ts). All times are epoch milliseconds.
-- Nothing of a test is in solves, fails or ledger.

-- One row per test. Not unique per week: the local site has no weekly limit.
CREATE TABLE iq_tests (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  -- The Monday ("YYYY-MM-DD") of the first Start; until then, of the opening.
  week TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  -- The first Start: the test stays open for 24 hours from then.
  started_at INTEGER,
  -- The result, all NULL until the test is finished. The score is worked out
  -- from theta when it is read; model is the MODEL of src/core/iq.ts it is by.
  finished_at INTEGER,
  theta REAL,
  se REAL,
  model INTEGER
);

CREATE INDEX iq_tests_player ON iq_tests (player_id, week);

-- The puzzles handed out so far, n from 1. type, label and difficulty are
-- those of the level at that time: the level may change or go.
CREATE TABLE iq_puzzles (
  test_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  level_id TEXT NOT NULL,
  type TEXT NOT NULL,
  label TEXT NOT NULL,
  difficulty REAL NOT NULL,
  -- Which variant of the level it is. Never leaves the server.
  seed TEXT NOT NULL,
  limit_s INTEGER NOT NULL,
  issued_at INTEGER NOT NULL,
  -- NULL while only its ready card was shown.
  started_at INTEGER,
  -- 0 not solved to 3 solved fast (src/core/iq.ts), NULL while open.
  outcome INTEGER,
  duration_ms INTEGER,
  PRIMARY KEY (test_id, n)
) WITHOUT ROWID;
