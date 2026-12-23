-- An avatar for every player, such as 'fox-3' (src/core/avatar.ts).
-- From here on `hidden` means anonymous: the player keeps their rank on the
-- leaderboards, without their name and avatar.

ALTER TABLE players ADD COLUMN avatar TEXT NOT NULL DEFAULT '';

-- The players there already are get a random one each. The mask keeps random()
-- from being negative: abs() fails on the smallest integer, and abs(x % 34)
-- gives 0 half as often as the others.
UPDATE players SET avatar = json_extract(
  '["fox","cat","dog","bear","panda","rabbit","koala","tiger","lion","monkey",
    "frog","pig","cow","mouse","penguin","owl","chicken","duck","elephant",
    "hippo","sheep","deer","raccoon","hedgehog","giraffe","zebra","rhino",
    "crocodile","walrus","sloth","parrot","bat","beaver","octopus"]',
  '$[' || ((random() & 0xffffffff) % 34) || ']'
) || '-' || ((random() & 0xffffffff) % 6 + 1);
