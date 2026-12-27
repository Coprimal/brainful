import { useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { Pieces } from "../../board/MazePieces";
import { WallBlocks } from "../../board/WallBlocks";
import { prefersStill } from "../../help/script";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import { KEY_AT, MAZE, PATH, TEXT } from "./guide-data";
import "./guide.css";

export { HELP_KEYS as keys } from "../../board/maze.ts";

// The "maze" guide: a made-up 5 x 3 maze drawn with the game's own Grid,
// walls, key and door. The hand traces the walk built and checked by the
// core rule (guide-data.ts): over the key, then through its door to the
// exit. Once the hand passes the key, the key fades and its door opens, as
// on the real board; both reset when the loop restarts. Reduced motion
// shows the solved still: key held, door open.

export default function MazeGuide({ locale }: GuideProps) {
  // Starts solved under reduced motion, so the still never fades in.
  const [n, setN] = useState(() => (prefersStill() ? PATH.length : 0));
  const cell = PATH[KEY_AT] ?? [0, 0];
  const key = MAZE.key[cell[1] * MAZE.w + cell[0]] ?? 0;
  const held = n > KEY_AT ? 1 << key : 0;
  return (
    <TraceDemo locale={locale} text={TEXT} cells={PATH} onReach={setN}>
      {(layer) => (
        <div class="mzg">
          <Grid w={MAZE.w} h={MAZE.h}>
            <WallBlocks board={MAZE} />
            <Pieces maze={MAZE} held={held} />
            {layer}
          </Grid>
        </div>
      )}
    </TraceDemo>
  );
}
