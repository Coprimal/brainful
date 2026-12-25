import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { AcornData, Place } from "../../../core/types/acorn-sim.ts";
import { HEIGHT, WIDTH } from "../../../core/types/acorn-sim.ts";
import { tick as buzz } from "../../board/haptic";
import { markKeys } from "../../board/keys";
import { prefersStill } from "../../help/script.ts";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../registry";
import {
  type Answer,
  act,
  advance,
  ask,
  type Board,
  choose,
  crossed,
  type Event,
  type Hit,
  hitAt,
  isAwake,
  isHintFree,
  isOpen,
  isOver,
  type Move,
  movesOf,
  newBoard,
  orderOf,
  restart,
  SPEED,
  solvedBoard,
  think,
  undo,
} from "./logic.ts";
import { mark, nodesOf, paint, Scene } from "./Shapes.tsx";

// The "acorn" board: a press on a rope cuts it at once, at any moment, and the
// same stroke goes on cutting. logic.ts knows all that happens in a tick; here
// is the loop that gives it its ticks and draws, the pointer, the keys and the
// words. Nothing is rendered per frame, only when there is something to say.

addMessages({
  en: {
    "acorn.board":
      "Acorn Drop board. Left and right choose a rope, the bubble or a fan. Space or Enter cuts, pops or blows at that very moment. Backspace goes back to where the acorn last hung still.",
    "acorn.rope": "Rope {n}",
    "acorn.fan": "Fan {n}",
    "acorn.bubble": "Bubble",
    "acorn.cut": "Rope cut.",
    "acorn.popped": "Bubble popped.",
    "acorn.blows": "The fan blows.",
    "acorn.caught": "A ring caught the acorn.",
    "acorn.lifted": "A bubble lifts the acorn.",
    "acorn.gem": "Gem taken.",
    "acorn.open": "Last gem taken. The basket is open.",
    "acorn.gone": "The acorn is gone",
    "acorn.lost": "Undo goes back only to where it last hung still.",
    "acorn.back": "Back to where the acorn last hung still.",
    "acorn.over":
      "A play can't get any longer, so it went back. Undo some more, or reset.",
    "acorn.looks": "Looking for a way...",
    "acorn.wait": "Just wait: the acorn is on its way into the basket.",
    "acorn.now": "Now {do}.",
    "acorn.still": "Wait until the acorn hangs still, then {do}.",
    "acorn.at":
      "When the acorn comes to the small circle, the way the arrow points, {do}.",
    "acorn.do.c": "cut the marked rope",
    "acorn.do.p": "pop the bubble",
    "acorn.do.f": "start the marked fan",
    "acorn.missed": "That moment has passed. The next hint is free.",
    "acorn.noway":
      "There was no way on, so the hint went back to where there still is one.",
  },
  vi: {
    "acorn.board":
      "Bàn Thả hạt dẻ. Phím trái và phải để chọn dây, bong bóng hoặc quạt. Phím cách hoặc Enter để cắt, làm vỡ hoặc thổi ngay lúc đó. Backspace để quay về lúc hạt dẻ đứng yên gần nhất.",
    "acorn.rope": "Dây {n}",
    "acorn.fan": "Quạt {n}",
    "acorn.bubble": "Bong bóng",
    "acorn.cut": "Đã cắt dây.",
    "acorn.popped": "Bong bóng đã vỡ.",
    "acorn.blows": "Quạt đang thổi.",
    "acorn.caught": "Hạt dẻ đã được một chiếc vòng giữ lại.",
    "acorn.lifted": "Bong bóng đang nâng hạt dẻ lên.",
    "acorn.gem": "Đã lấy một viên ngọc.",
    "acorn.open": "Đã lấy hết ngọc. Giỏ mở rồi.",
    "acorn.gone": "Mất hạt dẻ rồi",
    "acorn.lost": "Hoàn tác thì chỉ quay về lúc nó đứng yên gần nhất.",
    "acorn.back": "Đã quay về lúc hạt dẻ đứng yên gần nhất.",
    "acorn.over":
      "Một lượt chơi chỉ dài đến thế, nên bàn đã lùi lại. Hãy hoàn tác thêm hoặc làm lại.",
    "acorn.looks": "Đang tìm cách...",
    "acorn.wait": "Cứ đợi thôi: hạt dẻ đang trên đường vào giỏ.",
    "acorn.now": "Bây giờ hãy {do}.",
    "acorn.still": "Đợi hạt dẻ đứng yên rồi {do}.",
    "acorn.at": "Khi hạt dẻ tới vòng tròn nhỏ theo chiều mũi tên thì {do}.",
    "acorn.do.c": "cắt dây được đánh dấu",
    "acorn.do.p": "chạm vỡ bong bóng",
    "acorn.do.f": "bật chiếc quạt được đánh dấu",
    "acorn.missed": "Lỡ mất lúc đó rồi. Lần gợi ý tiếp theo miễn phí.",
    "acorn.noway":
      "Từ đó không còn cách vào giỏ, nên gợi ý đã quay về lúc vẫn còn cách.",
  },
});

/** Most of a frame that counts (ms): after a long one it goes on, no jump. */
const FRAME = 50;
/** Most of a frame that the search for a hint takes (ms). */
const SEARCH = 8;

/** A message, and what goes into it: a number, or what to do. */
type Words = { key: string; n?: number; does?: string };
/** `line` stands under the board; `heard` is for screen readers. */
type Said = { line: Words | null; heard: Words | null; n: number };
const SILENT: Said = { line: null, heard: null, n: 0 };

const DONE: Record<string, string> = {
  c: "acorn.cut",
  p: "acorn.popped",
  f: "acorn.blows",
};

/** What the hint says. */
function wordsOf(answer: Answer, b: Board): Words {
  if (answer.kind === "wait") return { key: "acorn.wait" };
  if (answer.kind === "back") return { key: "acorn.noway" };
  const does = `acorn.do.${answer.action[0]}`;
  if (answer.at) return { key: "acorn.at", does };
  const isNow = b.play.state.out === "rest";
  return { key: isNow ? "acorn.now" : "acorn.still", does };
}

type Tell = {
  /** `line`: left out, the one under the board stays; null: it goes. */
  say(heard: Words | null, line?: Words | null): void;
  solved(moves: readonly Move[]): void;
  restarted(): void;
  /** After all that can change them: whether Undo is on, a hint free, and the
   * loss shown. */
  can(undo: boolean, freeHint: boolean, over: boolean): void;
};

/** Everything of one mounted board that is not rendered. */
function run(svg: SVGSVGElement, d: AcornData, tell: Tell) {
  const nodes = nodesOf(svg);
  const off = new AbortController();
  const { signal } = off;
  let b = newBoard(d);
  let chosen: string | null = null;
  let paused = false;
  /** The frame asked for; 0: the loop sleeps. */
  let raf = 0;
  let last = 0;
  /** The part of a tick that is not played yet. */
  let rest = 0;
  let lessMotion = prefersStill();

  // ---- The loop ----

  const isStopped = () => paused || document.hidden || signal.aborted;
  const wake = () => {
    if (raf || isStopped()) return;
    last = performance.now();
    lessMotion = prefersStill();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  // `raf` stays set while it runs, so nothing in it asks for a second one.
  function frame(now: number) {
    const ms = Math.min(FRAME, Math.max(0, now - last));
    last = now;
    if (b.search) {
      // The board's time stands still.
      const answer = think(b, SEARCH);
      if (answer) {
        const words = wordsOf(answer, b);
        tell.say(words, words);
        if (answer.kind === "back") strokes.clear();
        changed();
      }
    } else
      for (rest += ms * SPEED; rest >= 1; rest--) {
        const news = advance(b);
        if (news.length > 0) hear(news);
      }
    if (b.film) mark(nodes, b, null);
    paint(nodes, b, rest, chosen, lessMotion);
    if (hover) point(hover);
    raf = isAwake(b) && !isStopped() ? requestAnimationFrame(frame) : 0;
  }

  /** After an event: the nodes that it changes, and the shell's buttons. */
  const changed = () => {
    mark(nodes, b, chosen);
    // A board that starts under an open dialog gets no frame to be drawn in.
    if (!raf) paint(nodes, b, rest, chosen, lessMotion);
    const canUndo = isOpen(b) && b.play.rests.length > 0;
    tell.can(canUndo, isHintFree(b), isOver(b));
    wake();
  };
  function hear(news: readonly Event[]) {
    if (b.film) return;
    for (const one of news) {
      const words = { key: `acorn.${one}` };
      if (one === "over" || one === "lost") strokes.clear();
      if (one === "solved") {
        tell.say(null, null);
        tell.solved([...b.play.moves]);
      } else if (one === "lost") tell.say(null, null);
      // From the first rest Undo and Play again are the same.
      else if (one === "end") {
        if (b.play.rests.length > 1) tell.say(null, { key: "acorn.lost" });
      } else if (one === "over" || one === "missed") tell.say(words, words);
      else if (one !== "rest") tell.say(words);
    }
    changed();
  }
  const show = (next: Board) => {
    b = next;
    chosen = null;
    strokes.clear();
    tell.say(null, null);
    changed();
  };

  const again = () => {
    show(restart(b));
    tell.restarted();
  };

  // ---- Actions ----

  const use = (hits: readonly Hit[], kind = "") => {
    if (b.film || paused) return;
    for (const hit of hits) {
      const result = act(b, hit);
      if (result === "refused") continue;
      const isOver = result === "over";
      const words = { key: isOver ? "acorn.over" : DONE[hit.action[0]] };
      tell.say(words, isOver ? words : null);
      buzz(kind);
      changed();
      if (!isOver) continue;
      strokes.clear();
      return;
    }
  };
  const goBack = () => {
    if (paused || !undo(b)) return;
    strokes.clear();
    tell.say({ key: "acorn.back" }, null);
    changed();
  };

  // ---- Pointer: a press, and the stroke that goes on from it ----

  /** The last place of each finger that is down. */
  const strokes = new Map<number, Place>();
  /** The mouse, when no button is down. */
  let hover: Place | null = null;
  let box: DOMRect | null = null;
  const forget = () => {
    box = null;
  };
  const placeOf = (e: PointerEvent): Place => {
    box ??= svg.getBoundingClientRect();
    return [
      ((e.clientX - box.left) * WIDTH) / (box.width || 1),
      ((e.clientY - box.top) * HEIGHT) / (box.height || 1),
    ];
  };
  const hitOf = (p: Place) =>
    b.film ? null : hitAt(b.play, b.chains, [b.acorn.x, b.acorn.y], p);
  /** Shows what a press would hit there. */
  const point = (p: Place | null) => {
    const action = p && hitOf(p)?.action;
    svg.toggleAttribute("data-hit", !!action);
    nodes.ropes.forEach((node, i) => {
      node.classList.toggle("is-over", action === `c${i / 2}`);
    });
  };
  const leave = () => {
    hover = null;
    point(null);
  };

  const listen = <K extends keyof SVGSVGElementEventMap>(
    type: K,
    on: (e: SVGSVGElementEventMap[K]) => void,
  ) => svg.addEventListener(type, on, { signal });
  listen("pointerdown", (e) => {
    if (e.button !== 0 || paused || !isOpen(b)) return;
    if (strokes.size === 0) forget();
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // A pointer dispatched by a script has no capture.
    }
    const p = placeOf(e);
    leave();
    const hit = hitOf(p);
    // Not from the bubble or a fan: a finger that slides a little as it pops
    // the bubble would cut the rope that ends there.
    if (!hit || hit.action[0] === "c") strokes.set(e.pointerId, p);
    if (hit) use([hit], e.pointerType);
  });
  listen("pointermove", (e) => {
    if (!strokes.has(e.pointerId)) {
      if (e.pointerType !== "mouse" || e.buttons !== 0) return;
      hover = placeOf(e);
      point(hover);
      return;
    }
    // Every place since the last event: a fast stroke is not a straight line.
    const all = e.getCoalescedEvents?.() ?? [];
    for (const one of all.length > 0 ? all : [e]) {
      const from = strokes.get(e.pointerId);
      if (!from) return;
      const to = placeOf(one);
      strokes.set(e.pointerId, to);
      use(crossed(b.chains, from, to), e.pointerType);
    }
  });
  const lift = (e: PointerEvent) => strokes.delete(e.pointerId);
  listen("pointerup", lift);
  listen("pointercancel", lift);
  listen("lostpointercapture", lift);
  listen("pointerenter", forget);
  listen("pointerleave", leave);
  addEventListener("resize", forget, { signal });
  addEventListener("scroll", forget, { signal, capture: true, passive: true });

  // What is hidden for good comes back without a jump (view.css).
  listen("transitionend", ({ target }) => {
    if (target instanceof Element && target.matches(".acorn-fx.is-gone"))
      target.classList.add("is-away");
  });
  document.addEventListener(
    "visibilitychange",
    () => (document.hidden ? stop() : wake()),
    { signal },
  );

  changed();
  return {
    undo: goBack,
    again,
    reset: () => show(newBoard(d)),
    /** The solved board, or with `film` the way there, over and over. A win
     * just played is left to land. */
    review(moves: readonly Move[], film: boolean) {
      if (film) show(newBoard(d, moves));
      else if (b.phase !== "won" || b.film) show(solvedBoard(d, moves));
    },
    hint() {
      if (!isOpen(b)) return;
      if (ask(b)) tell.say(null, { key: "acorn.looks" });
      changed();
    },
    /** The next possible action to the right or the left; null: none now. */
    choose(by: 1 | -1) {
      const next = choose(b.play, chosen, by);
      if (!isOpen(b) || !next) return;
      chosen = next;
      const number = orderOf(d)
        .filter((a) => a[0] === next[0])
        .indexOf(next);
      const key = { c: "rope", f: "fan", p: "bubble" }[next[0]];
      tell.say({ key: `acorn.${key}`, n: number + 1 });
      mark(nodes, b, chosen);
      wake();
    },
    act() {
      if (isOver(b)) again();
      else if (chosen) use([{ action: chosen }]);
      else this.choose(1);
    },
    pause(on: boolean) {
      paused = on;
      if (on) {
        strokes.clear();
        stop();
      } else wake();
    },
    end() {
      off.abort();
      stop();
    },
  };
}

export default function AcornView(props: ViewProps) {
  const { level, mode, submission, revealed, paused } = props;
  const { resetKey, undoKey, hintKey } = props;
  const d = level.data as AcornData;
  const t = useT();
  const review = mode === "review";
  const [said, setSaid] = useState(SILENT);
  const [over, setOver] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const board = useRef<ReturnType<typeof run> | null>(null);
  const latest = useRef(props);
  latest.current = props;

  // Before the paint, all of them: the frame of a click already shows it.
  useLayoutEffect(() => {
    if (!svgRef.current) return;
    const made = run(svgRef.current, d, {
      say: (heard, line) =>
        setSaid((s) => ({
          line: line === undefined ? s.line : line,
          heard,
          n: s.n + 1,
        })),
      solved: (moves) => latest.current.onSubmit({ moves }),
      restarted: () => latest.current.onRestart(),
      can: (undo, freeHint, isLost) => {
        setOver(isLost);
        latest.current.onCanUndo(undo);
        latest.current.onHintIdle(freeHint);
      },
    });
    board.current = made;
    return () => made.end();
  }, [d]);

  useLayoutEffect(() => {
    if (review) board.current?.review(movesOf(submission), revealed);
  }, [review, d, submission, revealed]);

  useLayoutEffect(() => board.current?.pause(paused), [paused, d]);

  const lastReset = useRef(resetKey);
  useLayoutEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    board.current?.reset();
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useLayoutEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    board.current?.undo();
  }, [undoKey]);

  const lastHint = useRef(hintKey);
  useLayoutEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    board.current?.hint();
  }, [hintKey]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(boardRef.current, e.key);
    const now = board.current;
    const does = {
      ArrowLeft: () => now?.choose(-1),
      ArrowRight: () => now?.choose(1),
      Backspace: () => now?.undo(),
      " ": () => !e.repeat && now?.act(),
      Enter: () => !e.repeat && now?.act(),
    }[e.key];
    if (!does) return;
    e.preventDefault();
    // Space belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    does();
  };

  /** The button goes, so the board takes the focus. */
  const playAgain = () => {
    board.current?.again();
    boardRef.current?.focus({ preventScroll: true });
  };

  const words = (w: Words) =>
    t(w.key, {
      n: String(w.n ?? ""),
      do: w.does ? t(w.does) : "",
    });
  // Once: from here on its nodes belong to the loop.
  const scene = useMemo(() => <Scene d={d} />, [d]);

  return (
    <div class="acorn">
      <div class="acorn__stage">
        <div
          ref={boardRef}
          class="acorn__board"
          tabIndex={review ? undefined : 0}
          role="application"
          aria-label={t("acorn.board")}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
        >
          <svg
            ref={svgRef}
            class="bf-grid acorn-scene acorn__svg"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            aria-hidden="true"
          >
            {scene}
          </svg>
        </div>
        {over && (
          <div class="acorn__over">
            <section class="card acorn__card anim-pop" role="alert">
              <h2 class="card__title">{t("acorn.gone")}</h2>
              <Button icon="reset" onClick={playAgain}>
                {t("level.playAgain")}
              </Button>
            </section>
          </div>
        )}
      </div>
      <p class="acorn__line" aria-hidden="true">
        {said.line && <span key={said.line.key}>{words(said.line)}</span>}
      </p>
      <span class="sr-only" aria-live="polite">
        {said.heard && <span key={said.n}>{words(said.heard)}</span>}
      </span>
    </div>
  );
}
