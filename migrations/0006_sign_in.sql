-- Passkeys, more than one way to sign in to an account, and how long ago a
-- session began.

-- id: the credential id in base64url, as the browser sends it. counter: how
-- often the passkey was used, by its own count; many always say 0.
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  -- COSE, as the authenticator gave it.
  public_key BLOB NOT NULL,
  counter INTEGER NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  -- How a browser reaches it ("internal", "usb"), as a JSON array. Only said
  -- when it is added.
  transports TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX passkeys_player ON passkeys (player_id);

-- What a passkey has to sign next. A row is deleted when it is used, and
-- lives a few minutes at most, so the table stays too small for an index.
CREATE TABLE passkey_challenges (
  challenge TEXT PRIMARY KEY,
  -- 'add' or 'sign-in': never good for the other one.
  purpose TEXT NOT NULL,
  -- The only player it works for. Empty: whoever signs in.
  player_id TEXT,
  expires_at INTEGER NOT NULL
);

-- When the player last proved who they are; renewing a session leaves it. The
-- sessions there already are count as long ago.
ALTER TABLE sessions ADD COLUMN signed_in_at INTEGER NOT NULL DEFAULT 0;

-- One account of each provider per player.
CREATE UNIQUE INDEX oauth_identities_player
  ON oauth_identities (player_id, provider);
