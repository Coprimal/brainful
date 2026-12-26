import { PIECE } from "../iq/shape.ts";

// How each door looks: a color, a sign and a frame, each going round on its
// own. No two lengths share a factor, so the first 7 × 11 × 4 = 308 doors all
// differ; keep it so when one gets longer.

/** Each has a `-600` token. No red: it would warn. */
const COLORS = [
  "sky",
  "sun",
  "violet",
  "mint",
  "plum",
  "teal",
  "lime",
] as const;

/** SVG path data, 100 by 100. */
const SIGNS = [
  PIECE,
  // star
  "M50 4L63 36L97 38L71 60L80 94L50 75L20 94L29 60L3 38L37 36Z",
  // leaf
  "M92 8C94 56 78 92 44 92C22 92 8 78 8 58C8 26 40 8 92 8Z",
  // moon
  "M62 6A46 46 0 1 0 94 66A38 38 0 1 1 62 6Z",
  // drop
  "M50 2C66 26 82 42 82 62A32 32 0 0 1 18 62C18 42 34 26 50 2Z",
  // crown
  "M8 24L30 44L50 12L70 44L92 24L84 84H16Z",
  // heart
  "M50 92C20 72 6 56 6 34C6 18 17 8 30 8C39 8 46 13 50 21C54 13 61 8 70 8C83 8 94 18 94 34C94 56 80 72 50 92Z",
  // clover
  "M28 28A22 22 0 1 1 72 28A22 22 0 1 1 72 72A22 22 0 1 1 28 72A22 22 0 1 1 28 28Z",
  // bolt
  "M62 2L14 56H44L36 98L86 40H54Z",
  // cloud
  "M28 82A22 22 0 0 1 24 39A28 28 0 0 1 77 36A23 23 0 0 1 74 82Z",
  // gem
  "M26 12H74L96 40L50 94L4 40Z",
] as const;

/** The outside of the frame and the leaf in it, in DoorArt's 120 by 172. */
const FRAMES = [
  // round corners
  {
    frame: "M8 160V16A10 10 0 0 1 18 6H102A10 10 0 0 1 112 16V160Z",
    leaf: "M17 160V18A3 3 0 0 1 20 15H100A3 3 0 0 1 103 18V160Z",
  },
  // arch
  {
    frame: "M8 160V58A52 52 0 0 1 112 58V160Z",
    leaf: "M17 160V58A43 43 0 0 1 103 58V160Z",
  },
  // cut corners
  {
    frame: "M8 160V30L32 6H88L112 30V160Z",
    leaf: "M17 160V34L36 15H84L103 34V160Z",
  },
  // low arch
  {
    frame: "M8 160V26C30 -1 90 -1 112 26V160Z",
    leaf: "M17 160V30C36 10 84 10 103 30V160Z",
  },
] as const;

const at = <T>(list: readonly T[], no: number): T =>
  list[(no - 1) % list.length] as T;

export const doorLook = (no: number) => ({
  color: at(COLORS, no),
  sign: at(SIGNS, no),
  ...at(FRAMES, no),
});

/** The door's colors, for the parts that doors.css paints. */
export const doorColors = (no: number) => {
  const { color } = doorLook(no);
  return { "--door": `var(--${color})`, "--door-dark": `var(--${color}-600)` };
};
