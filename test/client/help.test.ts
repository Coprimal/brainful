import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkScript,
  type DemoBeat,
  LOOP_PAUSE,
  runScript,
} from "../../src/client/help/script.ts";
import {
  markSeen,
  resetSeenHere,
  SEEN_KEY,
  shouldAutoOpen,
} from "../../src/client/help/seen.ts";

const memory = (initial?: string) => {
  let value = initial;
  return {
    getItem: () => value ?? null,
    setItem: (_: string, v: string) => {
      value = v;
    },
    get value() {
      return value;
    },
  };
};

const beat = (ms: number, en = "Go"): DemoBeat => ({
  ms,
  caption: { en, vi: en },
});

afterEach(() => {
  resetSeenHere();
  vi.useRealTimers();
});

describe("seen set", () => {
  it("auto-opens once, then never", () => {
    const s = memory();
    expect(shouldAutoOpen("trail", s)).toBe(true);
    markSeen("trail", s);
    expect(JSON.parse(s.value ?? "")).toEqual(["trail"]);
    resetSeenHere();
    expect(shouldAutoOpen("trail", s)).toBe(false);
    expect(shouldAutoOpen("maze", s)).toBe(true);
    expect(SEEN_KEY).toBe("brainful.help.seen.v1");
  });

  it("survives junk and blocked storage", () => {
    expect(shouldAutoOpen("trail", memory("{nope"))).toBe(true);
    expect(shouldAutoOpen("trail", memory('{"a":1}'))).toBe(true);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(shouldAutoOpen("trail", blocked)).toBe(false);
    expect(() => markSeen("trail", blocked)).not.toThrow();
  });
});

describe("runScript", () => {
  it("loops through the beats and stops on cleanup", () => {
    vi.useFakeTimers();
    const seen: string[] = [];
    const stop = runScript(
      [beat(100), beat(200)],
      { still: false },
      (i, loop) => seen.push(`${i}:${loop}`),
    );
    vi.advanceTimersByTime(100);
    vi.advanceTimersByTime(200 + LOOP_PAUSE);
    expect(seen).toEqual(["0:0", "1:0", "0:1"]);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows only the last beat, with no timers, when still", () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    runScript([beat(100), beat(200)], { still: true }, (i) => seen.push(i));
    expect(seen).toEqual([1]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("checkScript", () => {
  it("accepts a short script and flags long captions and a third caption", () => {
    expect(checkScript([beat(100, "Connect"), beat(100, "Fill")])).toEqual([]);
    expect(
      checkScript([beat(100, "a b c d e f g h")]).some((p) =>
        p.includes("words"),
      ),
    ).toBe(true);
    expect(checkScript([beat(1, "a"), beat(1, "b"), beat(1, "c")])).toContain(
      "more than 2 captions",
    );
  });
});
