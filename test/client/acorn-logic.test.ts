import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  cutChain,
  follow,
  hang,
  moving,
  opacityOf,
} from "../../src/client/types/acorn/chain.ts";
import {
  DEMO,
  filmOf,
  playTo,
  rulesOf,
  TEXT,
  WRONG,
} from "../../src/client/types/acorn/guide-data.ts";
import {
  type AcornData,
  type Answer,
  act,
  advance,
  ask,
  type Board,
  back,
  choose,
  crossed,
  type Event,
  hitAt,
  isAwake,
  isHintFree,
  isOver,
  type News,
  newBoard,
  newPlay,
  type Play,
  restart,
  think,
  tick,
  undo,
  use,
} from "../../src/client/types/acorn/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/acorn.ts";
import { replay } from "../../src/core/types/acorn-sim.ts";

// Every toy once. After two cuts the acorn hangs in a bubble in the ring.
const TOYS: AcornData = {
  ropes: [
    [240, 60, 160],
    [140, 40, 80],
  ],
  rings: [[160, 260, 60]],
  bubbles: [[160, 320]],
  fans: [[220, "left"]],
  gems: [[240, 240]],
  basket: [220, 440],
  solution: [
    [0, "c1"],
    [164, "c0"],
    [380, "f0"],
    [57, "p"],
    [99, "c2"],
  ],
};
// One long rope in front of a fan.
const LONG: AcornData = {
  ropes: [[180, 20, 400]],
  rings: [],
  bubbles: [],
  fans: [[400, "left"]],
  gems: [],
  basket: [20, 20],
  solution: [[0, "c0"]],
};
// Three ropes, the first one slack.
const THREE: AcornData = {
  ropes: [
    [180, 60, 180],
    [60, 80, 180],
    [300, 80, 180],
  ],
  rings: [],
  bubbles: [],
  fans: [],
  gems: [],
  basket: [180, 440],
  solution: [[0, "c0"]],
};

// The second rope has to be cut while the acorn swings to the right.
const TIMED: AcornData = {
  ropes: [
    [280, 40, 197],
    [160, 20, 204],
  ],
  rings: [],
  bubbles: [],
  fans: [],
  gems: [[120, 240]],
  basket: [200, 440],
  solution: [
    [0, "c0"],
    [208, "c1"],
  ],
};

/** So many ticks, or all until it hangs still or the end. */
function run(play: Play, ticks = Number.POSITIVE_INFINITY): News[] {
  const news: News[] = [];
  for (let n = 0; n < ticks && play.state.out === "move"; n++)
    news.push(...tick(play));
  return news;
}

describe("acorn: a play", () => {
  it("gives moves that verify accepts after a fall and an undo", () => {
    const play = newPlay(TOYS);
    use(play, "c1");
    expect(run(play, 164)).toEqual(["caught"]);
    use(play, "c0");
    expect(run(play)).toEqual(["lifted", "rest"]);
    const { ticks } = play.state;
    // Out of the ring the bubble carries it away.
    expect(use(play, "c2")).toBe("done");
    expect(run(play)).toEqual(["lost"]);
    expect(use(play, "p")).toBe("refused");

    expect(back(play)).toBe(true);
    expect(play.state).toMatchObject({ out: "rest", held: true, ticks });
    expect(play.moves).toHaveLength(2);
    use(play, "f0");
    expect(run(play, 57)).toEqual(["open"]);
    use(play, "p");
    run(play, 99);
    use(play, "c2");
    expect(run(play)).toEqual(["solved"]);
    expect(
      verify({ data: TOYS } as unknown as Level, { moves: play.moves }),
    ).toEqual({ ok: true });
    expect(replay(TOYS, play.moves).state).toEqual(play.state);
  });

  it("goes back at the 31st action and at 20,000 ticks", () => {
    const hasty = newPlay(LONG);
    for (let n = 0; n < 30; n++) {
      expect(use(hasty, "f0")).toBe("done");
      run(hasty, 60);
    }
    expect(use(hasty, "f0")).toBe("over");
    expect(hasty).toEqual(newPlay(LONG));

    const slow = newPlay(LONG);
    let news: News[] = [];
    while (!news.includes("over")) {
      use(slow, "f0");
      news = run(slow);
    }
    expect(slow.state.out).toBe("rest");
    expect(slow.moves).toHaveLength(17);
    expect(replay(LONG, slow.moves).state).toEqual(slow.state);
  });

  it("chooses among the possible actions from left to right", () => {
    const play = newPlay(THREE);
    expect(choose(play, null, 1)).toBe("c1");
    expect(choose(play, "c1", 1)).toBe("c0");
    expect(choose(play, "c1", -1)).toBe("c2");
    use(play, "c0");
    // The one just cut keeps its place.
    expect(choose(play, "c0", 1)).toBe("c2");
    expect(choose(play, "c0", -1)).toBe("c1");
  });
});

describe("acorn: ropes", () => {
  it("cuts all three ropes that one stroke crosses, and undoes them as one", () => {
    const play = newPlay(THREE);
    const chains = hang(play.state);
    const hits = crossed(chains, [20, 120], [340, 120]);
    expect(hits.map((h) => h.action)).toEqual(["c0", "c1", "c2"]);
    for (const { action } of hits) expect(use(play, action)).toBe("done");
    expect(play.moves).toEqual([
      [0, "c0"],
      [0, "c1"],
      [0, "c2"],
    ]);
    expect(play.state.ropes).toEqual([null, null, null]);
    back(play);
    expect(play).toEqual(newPlay(THREE));
  });

  it("finds a slack rope where it hangs; its halves fall, fade and are gone", () => {
    const play = newPlay(THREE);
    const { x, y } = play.state;
    const chains = hang(play.state);
    // Its lowest point: below the acorn, where no straight rope is.
    const low = chains[0].points.reduce((a, b) => (b.y > a.y ? b : a));
    expect(low.y).toBeGreaterThan(y + 5);
    const hit = hitAt(play, chains, [x, y], [low.x, low.y + 5]);
    expect(hit?.action).toBe("c0");

    use(play, "c0");
    cutChain(chains, 0, hit?.at);
    expect(chains).toHaveLength(4);
    for (let n = 0; n < 79; n++) follow(chains, play.state, x, y);
    expect(opacityOf(chains[0])).toBeLessThan(0.05);
    expect(chains).toHaveLength(4);
    follow(chains, play.state, x, y);
    expect(chains.map((c) => c.slot)).toEqual([1, 2]);
    // The two that carry the acorn hang still: the loop may sleep.
    expect(moving(chains)).toBe(false);
  });
});

/** So many ticks of the board, or all until it sleeps or this happens. */
function go(b: Board, end: Event | number): Event[] {
  const all: Event[] = [];
  for (let n = 0; n !== end && isAwake(b); n++) {
    const news = advance(b);
    all.push(...news);
    if (news.some((one) => one === end)) break;
  }
  return all;
}

/** The answer of a hint, its search run to the end. */
function hint(b: Board): Answer {
  expect(ask(b)).toBe(true);
  return think(b, Number.POSITIVE_INFINITY) as Answer;
}

describe("acorn: the board", () => {
  it("shows a loss after 60 ticks; Play again and Undo keep its dots", () => {
    const b = newBoard(TIMED);
    act(b, { action: "c0" });
    go(b, 74);
    act(b, { action: "c1" });
    expect(go(b, "lost")).toEqual(["open", "lost"]);
    expect(b.play.moves).toHaveLength(2);
    expect(go(b, 59)).toEqual([]);
    expect(isOver(b)).toBe(false);
    expect(advance(b)).toEqual(["end"]);
    expect(isOver(b)).toBe(true);
    // It stays lost, and the loop can sleep.
    expect(go(b, 400)).toEqual([]);
    expect(isAwake(b)).toBe(false);
    const again = restart(b);
    expect(again.play).toEqual(newPlay(TIMED));
    expect(again.ghost).toBe(b.ghost);
    expect(undo(b)).toBe(true);
    expect(b.phase).toBe("play");
    expect(b.play).toEqual(newPlay(TIMED));
    // The dots of its way stand until the next action.
    expect(b.ghost.length).toBeGreaterThan(10);
    act(b, { action: "c0" });
    expect(b.ghost).toEqual([]);
  });

  it("wins with its hints, one of them for a moment in a swing", () => {
    const b = newBoard(TIMED);
    const marks: boolean[] = [];
    for (let answer = hint(b); answer.kind === "act"; answer = hint(b)) {
      const { action, at } = answer;
      marks.push(at !== null);
      go(b, at ? at.tick - b.play.state.ticks : "rest");
      expect(act(b, { action })).toBe("done");
    }
    expect(marks).toEqual([false, true]);
    expect(go(b, "solved")).toContain("solved");
    expect(verify({ data: TIMED } as Level, { moves: b.play.moves })).toEqual({
      ok: true,
    });
  });

  it("gives a hint free after a missed moment, not after an action", () => {
    const b = newBoard(TIMED);
    expect(isHintFree(b)).toBe(false);
    act(b, { action: "c0" });
    expect(isHintFree(b)).toBe(false);
    hint(b);
    expect(b.mark?.at).toBeTruthy();
    expect(go(b, "missed")).toContain("missed");
    expect(b.mark).toBeNull();
    expect(isHintFree(b)).toBe(true);
    // Too late: it falls beside the basket.
    go(b, "rest");
    act(b, { action: "c1" });
    expect(isHintFree(b)).toBe(false);
  });

  it("keeps the hint free when the missed moment ends in a loss", () => {
    // The bubble carries the acorn out of the board unless it is popped.
    const b = newBoard({
      ropes: [
        [300, 80, 242],
        [200, 60, 170],
        [80, 80, 100],
      ],
      rings: [],
      bubbles: [[280, 300]],
      fans: [],
      gems: [[180, 260]],
      basket: [300, 440],
      solution: [
        [0, "c2"],
        [1023, "c1"],
        [191, "p"],
        [584, "c0"],
      ],
    });
    act(b, { action: "c2" });
    go(b, "rest");
    act(b, { action: "c1" });
    hint(b);
    expect(b.mark?.at).toBeTruthy();
    go(b, "missed");
    go(b, "end");
    expect(undo(b)).toBe(true);
    expect(isHintFree(b)).toBe(true);
  });

  it("plays the stored solution to the end", () => {
    const b = newBoard(TOYS, TOYS.solution);
    expect(go(b, "solved").at(-1)).toBe("solved");
    expect(b.play.moves).toEqual(TOYS.solution);
  });
});

describe("acorn: guide", () => {
  it("cuts too early first, falls, and then wins", () => {
    const level = { data: DEMO } as Level;
    expect(verify(level, { moves: WRONG })).toMatchObject({ ok: false });
    expect(verify(level, { moves: DEMO.solution })).toEqual({ ok: true });

    // The hand is on each rope when it cuts it, or nothing would be cut.
    const film = filmOf();
    expect(film.cuts).toHaveLength(5);
    const [, wrong, again] = film.cuts;
    playTo(film, wrong.tick + 1);
    expect(film.board.play.moves).toEqual(WRONG);
    playTo(film, again.tick);
    expect(film.board.ghost.length).toBeGreaterThan(10);
    playTo(film, film.end);
    expect(film.board.phase).toBe("won");
    expect(film.board.play.moves).toEqual(DEMO.solution);
  });

  it("has short texts, and rules only for what the level has", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const { text } of rulesOf()) expect(checkText(text)).toEqual([]);
    expect(rulesOf().map((r) => r.of)).toEqual(rulesOf(TOYS).map((r) => r.of));
    expect(rulesOf(LONG).map((r) => r.of)).toEqual(["ropes", "fans"]);
  });
});
