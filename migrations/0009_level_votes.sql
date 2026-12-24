-- What players say about how hard an official level is: totals, nothing about
-- who said it. `difficulty` is the level's own at that time: it can change.

CREATE TABLE level_votes (
  level_id TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  -- 'too-hard' or 'too-easy' (src/core/vote.ts).
  vote TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (level_id, difficulty, vote)
) WITHOUT ROWID;
