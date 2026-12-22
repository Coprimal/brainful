import "./board.css";

// Whole wall cells drawn as one shape, for the boards that are a map of walls
// and floor (cell units).

export type Blocks = { w: number; h: number; walls: readonly boolean[] };

/** Corner rounding of the walls, where two open sides meet. */
const WALL_R = 0.18;

/**
 * The walls as one path (one shape, so adjacent blocks never show a seam):
 * a square per wall cell, its corner rounded only where both cells beside
 * that corner are open. Off the map counts as wall, so blocks meet the
 * board's border square.
 */
export function wallPath(board: Blocks): string {
  const { w, h, walls } = board;
  const wall = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h || (walls[y * w + x] ?? false);
  const r = (a: boolean, b: boolean) => (a || b ? 0 : WALL_R);
  let d = "";
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!wall(x, y)) continue;
      const up = wall(x, y - 1);
      const down = wall(x, y + 1);
      const left = wall(x - 1, y);
      const right = wall(x + 1, y);
      const tl = r(up, left);
      const tr = r(up, right);
      const br = r(down, right);
      const bl = r(down, left);
      const arc = (k: number, ex: number, ey: number) =>
        k ? `A${k} ${k} 0 0 1 ${ex} ${ey}` : "";
      d +=
        `M${x + tl} ${y}H${x + 1 - tr}${arc(tr, x + 1, y + tr)}` +
        `V${y + 1 - br}${arc(br, x + 1 - br, y + 1)}` +
        `H${x + bl}${arc(bl, x, y + 1 - bl)}` +
        `V${y + tl}${arc(tl, x + tl, y)}Z`;
    }
  return d;
}

export function WallBlocks({ board }: { board: Blocks }) {
  return <path class="bf-blocks" d={wallPath(board)} />;
}
