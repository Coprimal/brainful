import type { Spin } from "../board/LayerSolid";

// The script of a demo in which a hand pulls layers round (LayerDemo.tsx). No DOM.

/** One picture: the hand is on a sticker, and may pull it round. */
export type LayerFrame = {
  s: string;
  /** The sticker under the hand. */
  hand: number;
  /** Turned in this frame, from rest: degrees. */
  pull?: Spin;
  /** The last turn led nowhere. */
  isWrong?: boolean;
  solved?: boolean;
  ms: number;
};

/** How long a layer is pulled round (ms); its frame lasts a little longer. */
export const PULL_MS = 750;
