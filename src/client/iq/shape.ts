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

/**
 * The filling is four pieces of a puzzle in the colors of the logo, two in each
 * half. `seam`: the line between them, in the left half (the right one is
 * mirrored); all that is above it is the top piece.
 */
export const PIECES = [
  {
    top: "coral",
    bottom: "sun",
    seam: "M-9 88H46C50 88 49 91 47 93A10 10 0 1 0 61 93C59 91 58 88 62 88H109",
  },
  {
    top: "sky",
    bottom: "mint",
    seam: "M-9 88H46C50 88 49 85 47 83A10 10 0 1 1 61 83C59 85 58 88 62 88H109",
  },
] as const;

/** The top piece, down to its seam. */
export const above = (seam: string): string => `${seam}V-9H-9Z`;

/** What lights up beside the brain once the level is at its height. */
export const RAYS = [
  { at: 12, d: "M9 139L-3 147", color: "sun" },
  { at: 25, d: "M191 139L203 147", color: "mint" },
  { at: 40, d: "M-3 94H-17", color: "sun" },
  { at: 55, d: "M203 94H217", color: "mint" },
  { at: 70, d: "M14 38L2 30", color: "coral" },
  { at: 85, d: "M186 38L198 30", color: "sky" },
] as const;
