import type { Board, PictureData, State } from "../../../core/picture.ts";
import { boardOf, lineOf } from "../../../core/types/shift-sim.ts";

// The pure part of the shift board that its turns do not cover
// (board/turns.ts). A turn is `on` a line: `r0`, `c2`. No DOM, no i18n.

export type { Board, PictureData, State };
export { boardOf, lineOf };

export const isRow = (line: string) => line[0] === "r";
