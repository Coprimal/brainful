import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

/** Layout rounds to 1/64 px: less than this is no change, in px. */
const NOISE = 0.1;

const heightOf = (el: Element) => el.getBoundingClientRect().height;

/**
 * The boards that follow the room, as rows: how many, and how tall together.
 * Those side by side are one row, as tall as its tallest.
 */
function boardRows(area: Element) {
  const boxes = [...area.querySelectorAll("[data-fit]")]
    .map((el) => el.getBoundingClientRect())
    .filter(({ height }) => height > 0)
    .sort((a, b) => a.top - b.top);
  let n = 0;
  let total = 0;
  let end = Number.NEGATIVE_INFINITY; // of the row so far
  let tallest = 0;
  for (const { top, bottom, height } of boxes) {
    if (top > end - 1) {
      n++;
      total += height;
      tallest = height;
      end = bottom;
      continue;
    }
    total += Math.max(0, height - tallest);
    tallest = Math.max(tallest, height);
    end = Math.max(end, bottom);
  }
  return { n, total };
}

/**
 * What an unsolved level has under its play area, down to the end of the
 * toolbar. A solve takes the buttons and the time's row away: they count all
 * the same, or the board would grow at that moment.
 */
function below(shell: Element, sellsTime: boolean): number {
  const actions = shell.querySelector(".shell__actions");
  if (!actions) return 0;
  const gap = Number.parseFloat(getComputedStyle(shell).rowGap) || 0;
  const css = getComputedStyle(actions);
  const token = (name: string) =>
    Number.parseFloat(css.getPropertyValue(name)) || 0;
  const tools = Math.max(heightOf(actions), token("--control-h"));
  const extend = shell.querySelector(".shell__extend");
  if (!extend && !sellsTime) return gap + tools;
  const row = extend ? heightOf(extend) : token("--control-h-sm");
  return gap + tools + gap + row;
}

type Options = {
  /** An unsolved level has a row for that, also when this one opens solved. */
  sellsTime?: boolean;
  /** Solved, or its solution shows: what a view adds then moves no board. */
  isDone?: boolean;
};

/** Measures `area` until stopped; returns how to stop. */
function follow(area: HTMLElement, options: { current: Options }): () => void {
  const shell = area.closest(".shell");
  if (!shell) return () => {};
  const root = document.documentElement;
  const written = new Map<string, number>();
  let width = -1;
  /** The heights that the rest was last measured with. */
  let seen: { height: number; total: number } | undefined;
  /** Whether that was in play: a play never takes over a solved level's rest. */
  let isOfPlay = false;
  /** The viewport's height that `data-cut` was last judged for. */
  let judged = -1;

  const write = (name: string, value: number) => {
    const last = written.get(name);
    if (last !== undefined && Math.abs(last - value) <= NOISE) return;
    written.set(name, value);
    area.style.setProperty(name, `${value}${name === "--fit-n" ? "" : "px"}`);
  };
  /** Without a rest there is no `--fit-h`: the boards are as wide as they like. */
  const startAgain = () => {
    seen = undefined;
    written.delete("--fit-rest");
    area.style.removeProperty("--fit-rest");
  };

  /** Marks a play area that the cap, just written, leaves under the toolbar. */
  const judge = () => {
    const actions = shell.querySelector(".shell__actions");
    if (!actions || getComputedStyle(actions).position !== "fixed") return;
    // With the fallback font it could be marked for nothing, and stay so
    if (document.fonts.status === "loading") {
      void document.fonts.ready.then(() => isLive && measure());
      return;
    }
    judged = root.clientHeight;
    const { bottom, height } = area.getBoundingClientRect();
    // Text wraps under the narrower board: the next measure has a larger rest.
    const rest = written.get("--fit-rest") ?? 0;
    const isHeld = seen && Math.abs(seen.height - height) <= NOISE;
    if (!isHeld && height - boardRows(area).total > rest + NOISE) return;
    const end = bottom - root.getBoundingClientRect().top;
    if (end > judged - heightOf(actions) + 1) area.dataset.cut = "";
  };

  const measure = () => {
    const { sellsTime = false, isDone = false } = options.current;
    // Not `innerWidth`, which a pinch changes in Safari
    if (root.clientWidth !== width) {
      width = root.clientWidth;
      delete area.dataset.cut;
      startAgain();
    }
    if (seen && !isDone && !isOfPlay) startAgain();
    const { top, height } = area.getBoundingClientRect();
    const { n, total } = boardRows(area);
    write("--stage-top", top - root.getBoundingClientRect().top);
    write("--fit-below", below(shell, sellsTime));
    // Solved, the boards stay as they are: what is new makes the page longer.
    if (isDone && seen) return;
    write("--fit-n", Math.max(1, n));
    // The rest of a play area whose board is still to come says nothing.
    if (n === 0) return startAgain();
    // Lower boards in an area as tall as before: what stands beside them holds
    // it. Counted as rest, that would make them lower at every measure. (The
    // first time the area does get lower, down to what holds it: that step
    // counts, for text that wraps under a narrower board looks the same.)
    const isHeld =
      seen &&
      Math.abs(seen.height - height) <= NOISE &&
      seen.total - total > NOISE;
    if (isHeld) return;
    seen = { height, total };
    isOfPlay = !isDone;
    const rest = written.get("--fit-rest");
    write("--fit-rest", Math.max(rest ?? 0, height - total));
    const isNew = written.get("--fit-rest") !== rest;
    if (isNew || root.clientHeight !== judged) judge();
  };

  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(area);
  observer.observe(shell);
  addEventListener("resize", measure);
  let isLive = true;
  void document.fonts.ready.then(() => {
    if (!isLive) return;
    // It was measured with the fallback font. Solved meanwhile: the next play
    // starts again, for nothing moves now.
    if (options.current.isDone && isOfPlay) isOfPlay = false;
    else {
      startAgain();
      measure();
    }
  });
  return () => {
    isLive = false;
    observer.disconnect();
    removeEventListener("resize", measure);
    delete area.dataset.cut;
  };
}

/**
 * Measures the room that a play area (`.shell__board`) has for its boards, the
 * elements with `data-fit`, and writes it there; shell.css makes `--fit-h` of
 * it, the height of one row of boards:
 * - `--stage-top`: its offset from the top of the document
 * - `--fit-n`: the rows of boards, at least 1
 * - `--fit-rest`: its height without them. In play it only grows, and with
 *   `isDone` it stays, so nothing moves when the level is solved, until the key
 *   or the viewport's width changes
 * - `--fit-below`: what stands under it, where the toolbar is in the flow
 * - `data-cut`: on a phone, it ends under the toolbar all the same. It stays
 *   until the key or the viewport's width changes: shell.css makes the boards
 *   narrower by it, and they could fit then
 */
export function useFit(
  boardRef: RefObject<HTMLElement | null>,
  key: string | number,
  options: Options = {},
) {
  const latest = useRef(options);
  latest.current = options;
  const now = useRef<{ area: HTMLElement; key: unknown; stop(): void }>(null);
  // At every render: a play area may come later than its shell, or come back.
  useLayoutEffect(() => {
    const area = boardRef.current;
    const last = now.current;
    if (last ? last.area === area && last.key === key : !area) return;
    last?.stop();
    now.current = area && { area, key, stop: follow(area, latest) };
  });
  useLayoutEffect(() => () => now.current?.stop(), []);
}
