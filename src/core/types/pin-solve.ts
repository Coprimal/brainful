import {
  type Board,
  boardOf,
  type PinData,
  pull,
  type State,
} from "./pin-sim.ts";

// Every order of pulls, for the solution, the hints and the level checks. Ten
// pins make a few thousand states at most, so it always ends and needs no
// budget.

export type Fate = {
  state: State;
  /** Whether it is won or can still be won. */
  win: boolean;
  /** The first pull of the shortest way to win; null when won or lost. */
  next: number | null;
  /** The pulls of that way; Infinity when there is none. */
  pulls: number;
  /** The share of random orders of pulls that win from here. */
  luck: number;
};
/** The fate of every state that can be reached from the start, by `keyOf`. */
export type Study = Map<string, Fate>;

export const keyOf = (s: State): string =>
  `${s.pins.map(Number).join("")} ${s.rooms.join()} ${s.gems} ${s.out}`;

/** The pins still in. */
const pinsIn = (s: State) =>
  [...s.pins.keys()].filter((pin) => s.out === "play" && s.pins[pin]);

export function study(d: PinData): Study {
  const b = boardOf(d);
  const all: Study = new Map();
  const visit = (state: State): Fate => {
    const key = keyOf(state);
    const known = all.get(key);
    if (known) return known;
    const win = state.out === "solved";
    const fate: Fate = {
      state,
      win,
      next: null,
      pulls: win ? 0 : Infinity,
      luck: win ? 1 : 0,
    };
    const choices = pinsIn(state);
    for (const pin of choices) {
      const then = visit(after(b, state, pin).state);
      fate.luck += then.luck / choices.length;
      if (then.pulls + 1 < fate.pulls) {
        fate.win = true;
        fate.next = pin;
        fate.pulls = then.pulls + 1;
      }
    }
    all.set(key, fate);
    return fate;
  };
  visit(b.start);
  return all;
}

/** A pull of a pin that is in. */
function after(b: Board, s: State, pin: number) {
  const next = pull(b, s, pin);
  if (!next) throw new Error(`pin ${pin} is not in`);
  return next;
}

const fateOf = (all: Study, s: State): Fate => {
  const fate = all.get(keyOf(s));
  if (!fate) throw new Error("not a state of this level");
  return fate;
};

/** The fewest pulls that win, or null. */
export function shortest(d: PinData): number[] | null {
  const b = boardOf(d);
  const all = study(d);
  const pulls: number[] = [];
  let fate = fateOf(all, b.start);
  if (!fate.win) return null;
  while (fate.next !== null) {
    pulls.push(fate.next);
    fate = fateOf(all, after(b, fate.state, fate.next).state);
  }
  return pulls;
}

/**
 * Whether seeing one fall ahead is enough: who never makes a pull that loses
 * at once always wins, as no state without a loss is a dead end. Every easy
 * level is like this.
 */
export const direct = (d: PinData): boolean =>
  [...study(d).values()].every((f) => f.win || f.state.out !== "play");

const NAMES: Record<string, string> = { w: "water", f: "fire" };

/** What makes a level unclear, the first thing found; null when it is fine. */
export function flaw(d: PinData): string | null {
  const b = boardOf(d);
  const all = study(d);
  const { win, luck } = fateOf(all, b.start);
  // `solution` tells that.
  if (!win) return null;

  for (const { col, row } of b.rooms) {
    const name = NAMES[d.things[row][col]];
    if (!name) continue;
    const things = d.things.map((line, y) =>
      y === row ? `${line.slice(0, col)}.${line.slice(col + 1)}` : line,
    );
    const without = fateOf(
      study({ ...d, things }),
      boardOf({ ...d, things }).start,
    );
    if (Math.abs(without.luck - luck) < 1e-9)
      return `the ${name} at ${col},${row} changes nothing`;
  }

  for (const { state } of all.values())
    for (const pin of pinsIn(state)) {
      const { state: then, steps } = after(b, state, pin);
      if (!fateOf(all, then).win) continue;
      for (const { from } of steps) {
        const isOpen = b.pins.every((p, i) => p.room !== from || !then.pins[i]);
        const ways = b.pins.filter((p) => p.room === from).length;
        const { col, row } = b.rooms[from];
        if (isOpen && ways > 1)
          return `something can fall into the room at ${col},${row} with both ways open, and still win`;
      }
    }
  return null;
}
