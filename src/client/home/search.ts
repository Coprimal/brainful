// Fuzzy search over short names. Pure (no DOM).

/** Lower case without accents: "Đổi chỗ" is found by "doi cho". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * Fewest typos to the start of `word`: a letter wrong, missing or extra, or two
 * side by side swapped.
 */
function typos(query: string, word: string): number {
  let before: number[] = [];
  let row = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let q = 1; q <= query.length; q++) {
    const next = [q];
    for (let w = 1; w <= word.length; w++) {
      next[w] = Math.min(
        row[w] + 1,
        next[w - 1] + 1,
        row[w - 1] + (query[q - 1] === word[w - 1] ? 0 : 1),
      );
      if (query[q - 1] === word[w - 2] && query[q - 2] === word[w - 1]) {
        next[w] = Math.min(next[w], before[w - 2] + 1);
      }
    }
    before = row;
    row = next;
  }
  return Math.min(...row);
}

/** The letters of `query` in order, not all side by side, from `text`'s first. */
function scattered(query: string, text: string): boolean {
  if (query[0] !== text[0]) return false;
  let at = 0;
  for (const letter of query) {
    at = text.indexOf(letter, at) + 1;
    if (at === 0) return false;
  }
  return true;
}

/** Ranks up to this one hold the query as typed; the others are guesses. */
const EXACT = 2;

/** How well a folded name matches, 0 is best; undefined when it does not. */
function rank(query: string, name: string): number | undefined {
  if (name.startsWith(query)) return 0;
  if (name.includes(` ${query}`)) return 1;
  if (name.includes(query)) return 2;
  // From each word on, without the spaces: "hanoi" finds "Tháp Hà Nội"
  const words = name.split(" ");
  const tails = words.map((_, i) => words.slice(i).join(""));
  const letters = query.replaceAll(" ", "");
  if (tails.some((tail) => tail.startsWith(letters))) return 2;
  if (letters.length >= 2 && tails.some((tail) => scattered(letters, tail))) {
    return 3;
  }
  const allowed = letters.length >= 8 ? 2 : letters.length >= 4 ? 1 : 0;
  if (allowed && tails.some((tail) => typos(letters, tail) <= allowed)) {
    return 4;
  }
  return undefined;
}

/**
 * The items whose name is like `query`, the best match first, else in the order
 * given; all of them without a query. Guesses only when no name holds it.
 */
export function searchNames<T>(
  items: readonly T[],
  query: string,
  nameOf: (item: T) => string,
): readonly T[] {
  const folded = fold(query);
  if (!folded) return items;
  const found = items
    .flatMap((item) => {
      const at = rank(folded, fold(nameOf(item)));
      return at === undefined ? [] : [{ item, at }];
    })
    .sort((a, b) => a.at - b.at);
  const exact = found.filter(({ at }) => at <= EXACT);
  return (exact.length > 0 ? exact : found).map(({ item }) => item);
}
