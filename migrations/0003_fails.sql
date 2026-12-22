-- Levels a player has lost: a wrong solution, or out of time. Once per player
-- and level, whatever came before or after; only for each type's stats.
CREATE TABLE fails (
  player_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (player_id, level_id)
);
