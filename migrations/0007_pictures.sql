-- A player's own picture as their avatar, at most one each: a small square
-- JPEG made in the browser. players.avatar is then 'pic-' and its id.

CREATE TABLE pictures (
  player_id TEXT PRIMARY KEY,
  -- Random, and a new one for every picture: it is in a public address.
  id TEXT NOT NULL UNIQUE,
  data BLOB NOT NULL,
  at INTEGER NOT NULL
);

-- The admin's list, newest first.
CREATE INDEX pictures_at ON pictures (at);
