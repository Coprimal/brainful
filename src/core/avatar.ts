// Avatars: an animal head on a background colour, stored as one text such as
// "fox-3". An id is never removed later, only redrawn; an empty or unknown
// value shows the mask.

export const ANIMALS = [
  "fox",
  "cat",
  "dog",
  "bear",
  "panda",
  "rabbit",
  "koala",
  "tiger",
  "lion",
  "monkey",
  "frog",
  "pig",
  "cow",
  "mouse",
  "penguin",
  "owl",
  "chicken",
  "duck",
  "elephant",
  "hippo",
  "sheep",
  "deer",
  "raccoon",
  "hedgehog",
  "giraffe",
  "zebra",
  "rhino",
  "crocodile",
  "walrus",
  "sloth",
  "parrot",
  "bat",
  "beaver",
  "octopus",
] as const;
export type Animal = (typeof ANIMALS)[number];

export const COLORS = [1, 2, 3, 4, 5, 6] as const;
export type Color = (typeof COLORS)[number];

/** The two parts of an avatar id, or null when it is not one. */
export function readAvatar(
  text: string,
): { animal: Animal; color: Color } | null {
  const animal = ANIMALS.find((a) => text.startsWith(`${a}-`));
  const color = COLORS.find((c) => text === `${animal}-${c}`);
  return animal && color ? { animal, color } : null;
}

export const isAvatar = (text: string): boolean => readAvatar(text) !== null;

export function randomAvatar(): string {
  const [a = 0, c = 0] = crypto.getRandomValues(new Uint32Array(2));
  return `${ANIMALS[a % ANIMALS.length]}-${COLORS[c % COLORS.length]}`;
}
