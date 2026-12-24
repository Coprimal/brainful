-- How an official level does with players who have not solved it before: plays
-- started and solved, and what they said when asked after the solve. Totals,
-- nothing about who. Apart from level_votes: those players chose to complain,
-- these were asked. `difficulty` is the level's own at that time.

CREATE TABLE level_counts (
  level_id TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  starts INTEGER NOT NULL DEFAULT 0,
  solves INTEGER NOT NULL DEFAULT 0,
  too_easy INTEGER NOT NULL DEFAULT 0,
  about_right INTEGER NOT NULL DEFAULT 0,
  too_hard INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (level_id, difficulty)
) WITHOUT ROWID;
