import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type CheckResult,
  openChecker,
} from "../../src/client/create/evaluate.ts";
import {
  evaluate,
  type Question,
} from "../../src/client/create/evaluate.worker.ts";
import type { LevelType } from "../../src/core/registry.ts";

// The worker file says "ready" as soon as it is loaded; Node has no such call.
vi.hoisted(() => vi.stubGlobal("postMessage", () => {}));

describe("evaluate", () => {
  const rating = {
    difficulty: "easy",
    score: 1,
    reason: { en: "", vi: "" },
  } as const;
  const fine = { status: "fine", rating };
  const several = (second: unknown) => ({ status: "several", second });
  const unknown = { status: "unknown" };
  const unsolvable = { status: "unsolvable" };

  /** A type whose hooks give these answers, and the hooks that were asked. */
  function fake(answers: {
    solution?: unknown;
    another?: ReturnType<NonNullable<LevelType["another"]>>;
    unique?: ReturnType<NonNullable<LevelType["unique"]>>;
    unrated?: true;
  }) {
    const asked: unknown[][] = [];
    const { solution = null, another, unique, unrated } = answers;
    const type: LevelType = {
      schema: z.literal("data"),
      verify: () => ({ ok: true }),
      allowsTimeLimit: false,
      solution: (...args) => {
        asked.push(["solution", ...args]);
        return solution;
      },
      rate: (...args) => {
        asked.push(["rate", ...args]);
        return unrated ? "unrated" : rating;
      },
      ...(another && {
        another: (...args) => {
          asked.push(["another", ...args]);
          return another;
        },
      }),
      ...(unique && {
        unique: (...args) => {
          asked.push(["unique", ...args]);
          return unique;
        },
      }),
    };
    return { type, asked };
  }

  it("asks in order, and passes no budget", () => {
    const { type, asked } = fake({
      solution: "found",
      another: "unique",
      unique: "unique",
    });
    expect(evaluate(type, "data")).toEqual(fine);
    expect(asked).toEqual([
      ["solution", "data"],
      ["another", "data", "found"],
      ["rate", "data"],
    ]);
    asked.length = 0;
    expect(evaluate(type, "data", "drawn")).toEqual(fine);
    expect(asked).toEqual([
      ["another", "data", "drawn"],
      ["rate", "data"],
    ]);
  });

  it("asks nothing about data that is no level", () => {
    const { type, asked } = fake({ solution: "found" });
    expect(evaluate(type, "broken", "drawn")).toEqual(unsolvable);
    expect(asked).toEqual([]);
  });

  it.each([
    [{ solution: 1, another: { submission: 2 } }, several(2)],
    [{ solution: 1, another: "unknown", unique: "unique" }, unknown],
    // No `another`: `unique` has no second solution to show.
    [{ solution: 1, unique: "unique" }, fine],
    [{ solution: 1, unique: "multiple" }, several(null)],
    [{ solution: 1, unique: "unknown" }, unknown],
    [{ solution: 1, unique: "none" }, unsolvable],
    // No solution found: only `unique` knows whether there is none.
    [{ another: "unique", unique: "none" }, unsolvable],
    [{ another: "unique", unique: "unknown" }, unknown],
    [{ another: "unique" }, unknown],
    [{}, unknown],
    // Neither hook: any solution is as good as another.
    [{ solution: 1 }, fine],
    [{ solution: 1, unrated: true }, unknown],
  ] as const)("%o is %o", (answers, result) => {
    expect(evaluate(fake(answers).type, "data")).toEqual(result);
  });
});

describe("openChecker", () => {
  class FakeWorker {
    onmessage?: (e: { data: unknown }) => void;
    onerror?: () => void;
    asked: Question[] = [];
    ended = false;
    postMessage(question: Question) {
      this.asked.push(question);
    }
    terminate() {
      this.ended = true;
    }
    say(data: unknown) {
      this.onmessage?.({ data });
    }
  }
  const one: Question = { type: "any", data: 1 };
  const two: Question = { type: "any", data: 2 };
  const none = { status: "unsolvable" };
  const several = { status: "several", second: null };

  function setup() {
    const workers: FakeWorker[] = [];
    const results: CheckResult[] = [];
    const checker = openChecker(
      (result) => results.push(result),
      () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker as unknown as Worker;
      },
    );
    const worker = (n: number) => workers[n] as FakeWorker;
    /** The first check, up to a worker that is busy with it. */
    const start = () => {
      checker.check(one);
      vi.advanceTimersByTime(400);
      worker(0).say("ready");
    };
    return { checker, workers, worker, results, start };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts 400 ms after the last edit", () => {
    const { checker, workers, worker, results } = setup();
    checker.check(one);
    vi.advanceTimersByTime(399);
    checker.check(two);
    vi.advanceTimersByTime(399);
    expect(workers).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(worker(0).asked).toEqual([]);
    worker(0).say("ready");
    expect(worker(0).asked).toEqual([two]);
    worker(0).say(none);
    vi.advanceTimersByTime(60_000);
    expect(results).toEqual([none]);
  });

  it("asks an idle worker again", () => {
    const { checker, workers, worker, results, start } = setup();
    start();
    worker(0).say(none);
    checker.check(two);
    vi.advanceTimersByTime(400);
    worker(0).say(several);
    expect(workers).toHaveLength(1);
    expect(worker(0).asked).toEqual([one, two]);
    expect(results).toEqual([none, several]);
  });

  it("ends a busy worker at the next edit and drops its answer", () => {
    const { checker, worker, results, start } = setup();
    start();
    checker.check(two);
    expect(worker(0).ended).toBe(true);
    worker(0).say(none);
    vi.advanceTimersByTime(400);
    worker(0).say(none);
    worker(0).onerror?.();
    worker(1).say("ready");
    worker(1).say(several);
    expect(worker(1).asked).toEqual([two]);
    expect(results).toEqual([several]);
  });

  it("keeps a worker that is still loading", () => {
    const { checker, workers, worker } = setup();
    checker.check(one);
    vi.advanceTimersByTime(400);
    checker.check(two);
    worker(0).say("ready");
    expect(worker(0).asked).toEqual([]);
    vi.advanceTimersByTime(400);
    expect(workers).toHaveLength(1);
    expect(worker(0).asked).toEqual([two]);
  });

  it("gives up 10 s after the question, not after the download began", () => {
    const { checker, worker, results } = setup();
    checker.check(one);
    vi.advanceTimersByTime(400 + 29_999);
    worker(0).say("ready");
    vi.advanceTimersByTime(9_999);
    expect(results).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(results).toEqual([{ status: "unknown" }]);
    expect(worker(0).ended).toBe(true);
  });

  it("fails when the worker crashes or never loads, then tries again", () => {
    const { checker, worker, results, start } = setup();
    const failed = { status: "failed" };
    start();
    worker(0).onerror?.();
    expect(results).toEqual([failed]);
    checker.check(one);
    vi.advanceTimersByTime(400 + 30_000);
    expect(results).toEqual([failed, failed]);
    expect(worker(1).ended).toBe(true);
    // A crash between an edit and its check: the check still runs.
    checker.check(one);
    vi.advanceTimersByTime(400);
    checker.check(two);
    worker(2).onerror?.();
    vi.advanceTimersByTime(400);
    worker(3).say("ready");
    worker(3).say(none);
    expect(results).toEqual([failed, failed, none]);
  });

  it("stops for good, whatever it was doing", () => {
    const waiting = setup();
    waiting.checker.check(one);
    waiting.checker.stop();
    const busy = setup();
    busy.start();
    busy.checker.stop();
    busy.worker(0).say(none);
    vi.advanceTimersByTime(60_000);
    expect(waiting.workers).toHaveLength(0);
    expect(busy.worker(0).ended).toBe(true);
    expect([...waiting.results, ...busy.results]).toEqual([]);
  });
});
