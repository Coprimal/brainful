// The chess knight as path data, in a 100 x 100 box, shared by the board and
// the eager art tile (so nothing heavy may be imported here).

export const HEAD =
  "M31 77C30 62 45 57 47 45C42 50 35 49 31 53C27 57.5 20.5 57 17.5 52.5C15 48.5 16.5 44.5 19.5 41L30.5 27.5C31.5 21.5 35 17.5 39 15.5L40.5 8.5C41 6.5 43 6.3 44.3 7.6L51 14.5C69 17 79 34 77.5 56C77 64 75.5 71 74 77Z";
export const FOOT =
  "M28 79.5H77A4 4 0 0 1 81 83.5V87A4 4 0 0 1 77 91H28A4 4 0 0 1 24 87V83.5A4 4 0 0 1 28 79.5Z";
export const MANE = "M58 24C67 31 70 44 68 58";
export const EYE = { cx: 40, cy: 30, r: 3.4 } as const;
