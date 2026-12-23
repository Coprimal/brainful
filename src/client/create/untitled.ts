// A new draft is named "Untitled 4": the player's word for a level without a
// title, and one more than the highest number their levels have with it.

/** 4 in "Untitled 4", 0 in "Untitled" and in no title; else undefined. */
export function untitledNumber(
  title: string,
  word: string,
): number | undefined {
  if (title === "" || title === word) return 0;
  if (!title.startsWith(`${word} `)) return undefined;
  const rest = title.slice(word.length + 1);
  return /^\d{1,6}$/.test(rest) ? Number(rest) : undefined;
}

export const nextUntitled = (titles: readonly string[], word: string) =>
  `${word} ${Math.max(0, ...titles.map((t) => untitledNumber(t, word) ?? 0)) + 1}`;
