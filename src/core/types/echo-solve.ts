import { beside, DIRS } from "../room.ts";
import {
  cellAt,
  isDoor,
  isOpen,
  isWon,
  MAX_TICKS,
  type Place,
  type Play,
  startOf,
  tickOf,
} from "./echo-sim.ts";

// The one search of Past Self: the solution, a dead end and a hint are all the
// question how a play can still be won. All selves move at once, so a position
// is the cell of every self that is still free to choose: the current one once
// its walk so far is over, and all later ones from tick 0 on.
//
// Only the last self has to reach the flag: it could do whatever an earlier
// one did, as it sees every plate the earlier one saw. So this finds a way
// whenever there is one.

/** One step costs more than all ticks of a way together. */
const STEP = 1 << 15;

/** The letter that goes from a cell to itself or to one beside it. */
const letterOf = (place: Place, from: number, to: number): string =>
  DIRS.find((d) => beside(place, from, d) === to) ?? "W";

/**
 * The letters to append to `play` so that it wins, with the fewest ticks of the
 * last self; "" when it has won, null when it is lost for certain. Of the
 * shortest ways it takes one with the fewest steps, made as early as they can
 * be: nobody walks up and down, and a wait stands only where one has to wait.
 */
export function solve(
  place: Place,
  play: Play = startOf(place),
): string | null {
  const { past } = play;
  const count = place.selves - past.length;
  if (count === 1 && isWon(place, play)) return "";
  const now = tickOf(play);
  const size = place.cells.length;
  // Until then somebody repeats a walk, so a position belongs to its tick.
  const fixed = Math.max(now, ...past.map((walk) => walk.length - 1));
  // While the first self is the current one, its cell is given until `fixed`.
  const most =
    fixed * size ** Math.min(count, place.selves - 1) + size ** count;
  /** A position: each free self's cell, as the digits of a number. */
  const code = new Int32Array(most);
  const from = new Int32Array(most);
  const cost = new Int32Array(most);
  /** The entry of a position reached last. */
  const entry = new Int32Array(size ** count).fill(-1);

  const near = place.cells.map((_, cell) =>
    DIRS.map((d) => beside(place, cell, d)).filter(
      (to) => to >= 0 && place.cells[to] !== "#",
    ),
  );
  const doors = place.cells.map((_, cell) => isDoor(place, cell));
  const digits = (position: number): number[] => {
    const cells = new Array<number>(count);
    for (let i = count - 1, rest = position; i >= 0; i--) {
      cells[i] = rest % size;
      rest = Math.floor(rest / size);
    }
    return cells;
  };

  let end = 1;
  code[0] = digits(0).reduce((sum) => sum * size + place.start, 0);
  entry[code[0]] = 0;
  /** The first entry of the ticks in which nothing is fixed any more. */
  let settled = 0;
  for (let tick = 0, first = 0; first < end; tick++) {
    const next = end;
    if (tick <= fixed) settled = first;
    // The last self is on the flag. While it is the current one, its walk so
    // far counts only at its end.
    if (count > 1 || tick >= now) {
      let best = -1;
      for (let n = first; n < next; n++) {
        if ((code[n] as number) % size !== place.flag) continue;
        if (best < 0 || (cost[n] as number) < (cost[best] as number)) best = n;
      }
      if (best >= 0) return spell(best);
    }
    if (tick === MAX_TICKS) return null;

    const isLayered = tick < fixed;
    const pastCells = past.map((walk) => cellAt(walk, tick));
    for (let n = first; n < next; n++) {
      const cells = digits(code[n] as number);
      const seen = [...pastCells];
      const ways = cells.map((cell, i) => {
        seen.push(cell);
        if (i === 0 && tick < now) return [cellAt(play.walk, tick + 1)];
        const open = (near[cell] as number[]).filter(
          (to) => !doors[to] || isOpen(place, seen, to),
        );
        return [cell, ...open];
      });
      const go = (i: number, position: number, sum: number) => {
        const way = ways[i];
        if (way) {
          for (const to of way)
            go(
              i + 1,
              position * size + to,
              to === cells[i] ? sum : sum + STEP + tick,
            );
          return;
        }
        const old = entry[position] as number;
        if (old >= next) {
          // Reached twice in this tick: the cheaper way stays.
          if (sum >= (cost[old] as number)) return;
          cost[old] = sum;
          from[old] = n;
          return;
        }
        if (!isLayered && old >= settled) return;
        code[end] = position;
        from[end] = n;
        cost[end] = sum;
        entry[position] = end++;
      };
      go(0, 0, cost[n] as number);
    }
    first = next;
  }
  return null;

  function spell(last: number): string {
    const ticks: number[][] = [];
    for (let n = last; ; n = from[n] as number) {
      ticks.unshift(digits(code[n] as number));
      if (n === 0) break;
    }
    const walks = Array.from({ length: count }, (_, i) => {
      let moves = "";
      for (let t = i === 0 ? now + 1 : 1; t < ticks.length; t++)
        moves += letterOf(
          place,
          ticks[t - 1]?.[i] as number,
          ticks[t]?.[i] as number,
        );
      // It stands there anyway.
      return moves.replace(/W+$/, "");
    });
    return walks.join("B");
  }
}
