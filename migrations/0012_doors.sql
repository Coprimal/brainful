-- The doors (src/core/doors.ts). An opened door is a row of solves, as the
-- level `door-<n>`: only an index of those rows, for their leaderboard.

CREATE INDEX solves_doors ON solves (player_id, solved_at)
  WHERE level_id GLOB 'door-*';
