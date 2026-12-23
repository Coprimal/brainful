// Nicknames: the public name on leaderboards. The worker stores only what
// `cleanNickname` returns; the profile page checks the same before it sends one.

export const NICKNAME_MAX = 24; // code points

// Control, bidi, zero-width and other invisible characters: they could reorder
// or hide a name on a leaderboard. The emoji variation selector is fine.
const HIDDEN =
  /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\u2800]|(?!\ufe0f)\p{Default_Ignorable_Code_Point}/u;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** Trimmed, or null when it is over `max` code points, blank or hides some. */
export function cleanText(input: string, max: number): string | null {
  const s = input.trim();
  if ([...s].length > max) return null;
  return VISIBLE.test(s) && !HIDDEN.test(s) ? s : null;
}

/** The nickname the worker would store (trimmed), or null when it refuses it. */
export const cleanNickname = (input: string): string | null =>
  cleanText(input, NICKNAME_MAX);

// Two words and 3 digits, e.g. "Astro Panda 042" (at most 19 characters).
// Words that read the same in English and Vietnamese, ASCII only.
const FIRST = [
  "Astro",
  "Retro",
  "Turbo",
  "Super",
  "Mega",
  "Nano",
  "Neon",
  "Zen",
  "Jazz",
  "Disco",
  "Sonic",
  "Mocha",
  "Mochi",
  "Matcha",
  "Boba",
  "Taco",
];
const SECOND = [
  "Panda",
  "Koala",
  "Gecko",
  "Lemur",
  "Otter",
  "Penguin",
  "Robot",
  "Ninja",
  "Comet",
  "Pixel",
  "Rocket",
  "Piano",
  "Radio",
  "Domino",
  "Sumo",
  "Yeti",
];

export function randomNickname(): string {
  const [a = 0, b = 0, n = 0] = crypto.getRandomValues(new Uint32Array(3));
  const digits = String(n % 1000).padStart(3, "0");
  return `${FIRST[a % FIRST.length]} ${SECOND[b % SECOND.length]} ${digits}`;
}
