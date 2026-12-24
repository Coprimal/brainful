// The brain of the result (Brain.tsx) and of the picture to share
// (picture.ts): SVG path data, 200 by 168.

/** The left half, up to the gap in the middle; the right one is its mirror. */
export const HALF =
  "M97 24C92 9 71 8 63 20 49 15 35 27 37 42 21 46 13 62 20 76 7 86 8 108 22 117 20 133 34 146 50 143 58 159 85 161 97 147Z";

/** The folds of the left half. */
export const FOLDS =
  "M97 50C87 50 80 44 80 34M37 42C46 39 55 44 56 53M20 76C29 67 43 69 47 79 50 88 44 96 35 95M97 84C83 86 70 80 69 69 69 61 75 57 81 60M50 143C45 132 52 121 63 123M97 116C85 111 73 117 73 129M60 103C67 95 79 96 84 104";

/** One wave after the other, 100 wide each, over all that is below them. */
export const WAVES =
  "M-100 0q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V200H-100Z";

/** How high the waves are: empty at 0, full at 100, crests and troughs too. */
export const waveAt = (level: number): number => 164 - 1.61 * level;

/** From the bottom to the top of the filling. */
export const FILL = [
  { at: 0, color: "sky" },
  { at: 0.55, color: "violet" },
  { at: 1, color: "plum" },
] as const;

/** What lights up beside the brain once the level is at its height. */
export const SPARKS = [
  { at: 12, x: 6, y: 138, r: 8, color: "sky" },
  { at: 28, x: 193, y: 124, r: 12, color: "mint" },
  { at: 45, x: -4, y: 92, r: 13, color: "sun" },
  { at: 60, x: 202, y: 72, r: 8, color: "sky" },
  { at: 75, x: 8, y: 38, r: 9, color: "plum" },
  { at: 90, x: 183, y: 22, r: 14, color: "sun" },
] as const;

/** A star with four points. */
export const star = (r: number): string =>
  `M0 ${-r}Q0 0 ${r} 0 0 0 0 ${r} 0 0 ${-r} 0 0 0 0 ${-r}Z`;
