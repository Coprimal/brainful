import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Dot,
  lineBetween,
  usedBy,
  waysOn,
} from "../../../core/types/stroke-sim.ts";
import { tick } from "../../board/haptic";
import { markKeys } from "../../board/keys";
import { mixStyle } from "../../board/pathStyle.ts";
import { useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { BOARD_MAX } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  boxOf,
  doneDots,
  dotAt,
  follow,
  isArrow,
  isSolved,
  isStuck,
  nextHint,
  PAD,
  pick,
  reviewWalk,
  type StrokeData,
  tailTo,
  tap,
  type Walk,
} from "./logic.ts";
import { Frame, frameOf, Line, Spot } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "stroke.board":
      "One Stroke board. Arrow keys pick a dot, Enter starts there or draws the line to it, Backspace takes the last line back.",
    "stroke.dot": "Dot {n}, lines left: {left}",
    "stroke.here": "you are here",
    "stroke.next": "a line leads here",
    "stroke.count": "{n} of {total} lines drawn",
    "stroke.stuck": "No way on from here. Undo or reset.",
    "stroke.back":
      "The rest can't be finished from there, so the hint went back.",
    "stroke.start":
      "The figure can't be finished from that start, so the hint moved it.",
  },
  vi: {
    "stroke.board":
      "Bàn Một nét. Phím mũi tên để chọn chấm, Enter để bắt đầu ở đó hoặc vẽ đường tới đó, Backspace để bỏ đường vừa vẽ.",
    "stroke.dot": "Chấm {n}, số đường còn lại: {left}",
    "stroke.here": "bạn đang ở đây",
    "stroke.next": "có đường tới đây",
    "stroke.count": "Đã vẽ {n} trên {total} đường",
    "stroke.stuck": "Hết đường đi tiếp rồi. Hãy hoàn tác hoặc làm lại.",
    "stroke.back":
      "Từ đó không vẽ hết phần còn lại được, nên gợi ý đã lùi lại.",
    "stroke.start":
      "Bắt đầu từ chấm đó thì không vẽ hết được, nên gợi ý đã đổi điểm đầu.",
  },
});

/** One line of admin's solution, played back (ms). */
const SOLUTION_MS = 420;
/** A small figure is not drawn larger than this (px per unit). */
const UNIT_MAX = 64;

/** `from`: the finger so far; `held`: the pen was at the dot already. */
type Press = { from: Dot; held: boolean };

export default function StrokeView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as StrokeData;
  const t = useT();
  const review = mode === "review";
  const [walk, setWalk] = useState<Walk>(() =>
    review ? reviewWalk(d, props.submission) : [],
  );
  const walkRef = useRef(walk);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const [dragging, setDragging] = useState(false);
  // The dot the keyboard is on.
  const [focus, setFocus] = useState(0);
  // The last line is new and draws itself in; one from a drag is there already.
  const fresh = useRef(false);
  // How long the walk was when a hint drew its last line.
  const [hinted, setHinted] = useState(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const tail = useRef<SVGLineElement>(null);
  const press = useRef<Press | null>(null);
  const [left, play] = useReplay(
    SOLUTION_MS,
    props.revealed ? walk.length - 1 : 0,
  );

  const show = (next: Walk) => {
    walkRef.current = next;
    setWalk(next);
    setHinted(0);
    const at = next[next.length - 1];
    if (at === undefined) return;
    setFocus(at);
    const root = rootRef.current;
    if (root?.contains(document.activeElement))
      root.querySelector<SVGElement>(`[data-dot="${at}"]`)?.focus();
  };
  const drop = () => {
    press.current = null;
    setDragging(false);
    tail.current?.removeAttribute("data-on");
  };
  const over = () => review || isSolved(d, walkRef.current);

  /** Shows the walk, and hands it in once every line is drawn. */
  const apply = (next: Walk, drag = false) => {
    if (next === walkRef.current) return;
    fresh.current = !drag && next.length > walkRef.current.length;
    show(next);
    if (!isSolved(d, next)) return;
    drop();
    if (onSubmit({ walk: next }).ok) setSolved(true);
    else setShake(true);
  };
  const undo = () => {
    if (!over()) apply(walkRef.current.slice(0, -1));
  };

  // Review shows the drawn figure with no input; admin's solution draws it
  // line by line, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewWalk(d, props.submission);
    show(past);
    if (props.revealed) play(Math.max(0, past.length - 1));
  }, [review, d, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    play(0);
    show([]);
    setShake(false);
    setSolved(false);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (over()) return;
    drop();
    const hint = nextHint(d, walkRef.current);
    apply(hint.walk);
    if (hint.kind !== "line") toast(t(`stroke.${hint.kind}`));
    if (hint.kind !== "back") setHinted(hint.walk.length);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && walk.length > 0);
  }, [walk, review, onCanUndo]);

  const stuck = !review && isStuck(d, walk);

  const { x, y, w, h } = boxOf(d);
  /** A pointer's place on the board, in the figure's units. */
  const placed = (p: Dot): Dot => ({ x: p.x + x, y: p.y + y });

  const track = (at: Dot, kind: string) => {
    const now = press.current;
    if (!now) return;
    const p = placed(at);
    const before = walkRef.current;
    const next = follow(d, before, now.from, p);
    now.from = p;
    if (next !== before) {
      now.held = false;
      tick(kind);
      apply(next, true);
    }
    // Solved: the press is over.
    if (!press.current) return;
    const el = tail.current;
    const from = d.dots[next[next.length - 1] ?? -1];
    const to = tailTo(d, next, p);
    if (!el || !from || !to) {
      el?.removeAttribute("data-on");
      return;
    }
    el.setAttribute("x1", String(from.x));
    el.setAttribute("y1", String(from.y));
    el.setAttribute("x2", String(to.x));
    el.setAttribute("y2", String(to.y));
    el.setAttribute("data-on", "");
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    pad: PAD,
    enabled: !review,
    onDown: (_c, _kind, at) => {
      if (over()) return;
      const from = placed(at);
      const dot = dotAt(d, from);
      if (dot < 0) return;
      const before = walkRef.current;
      const held = before[before.length - 1] === dot;
      const next = tap(d, before, dot);
      // Only a press on the pen's place can go on as a drag.
      if (next[next.length - 1] === dot) {
        press.current = { from, held };
        setDragging(true);
      }
      apply(next);
      // The keys go on from here.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-dot="${dot}"]`)
        ?.focus({ preventScroll: true });
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: (still) => {
      const now = press.current;
      drop();
      // A tap on the start, with nothing drawn yet, takes it back.
      if (still && now?.held && walkRef.current.length === 1) apply([]);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(rootRef.current, e.key);
    if (isArrow(e.key)) {
      e.preventDefault();
      if (over()) return;
      const to = pick(d, walkRef.current, focus, e.key);
      setFocus(to);
      rootRef.current?.querySelector<SVGElement>(`[data-dot="${to}"]`)?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!over() && !e.repeat) apply(tap(d, walkRef.current, focus));
    } else if (e.key === "Backspace") {
      e.preventDefault();
      undo();
    }
  };

  const shown = walk.slice(0, Math.max(0, walk.length - left));
  const used = useMemo(() => usedBy(d, shown), [d, shown.length, walk]);
  const done = doneDots(d, used);
  const ways = review ? [] : waysOn(d, walk);
  const at = shown[shown.length - 1];
  const head = at === undefined ? undefined : d.dots[at];
  const start = d.dots[shown[0] ?? -1];
  const total = d.lines.length;
  const count = Math.max(0, shown.length - 1);
  const frame = frameOf(d);
  const unit = Math.min(
    UNIT_MAX,
    BOARD_MAX / Math.max(frame.across, frame.down),
  );
  const aimed =
    at !== undefined && ways.includes(focus) ? lineBetween(d, at, focus) : -1;
  const drawn = (i: number) => {
    const p = d.dots[shown[i] ?? 0] as Dot;
    const q = d.dots[shown[i + 1] ?? 0] as Dot;
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };

  return (
    <div
      class={shake ? "stroke anim-shake" : "stroke"}
      style={{ "--stroke-board-w": `${Math.round(frame.across * unit)}px` }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <svg
        ref={rootRef}
        class="bf-grid stroke-board"
        viewBox={`${frame.x} ${frame.y} ${frame.across} ${frame.down}`}
        role="application"
        aria-label={t("stroke.board")}
        data-state={review ? "review" : "play"}
        onKeyDown={review ? undefined : onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        <Frame d={d} />
        {d.lines.map((_, i) => (
          <Line
            key={i}
            d={d}
            line={i}
            class={stuck && !used[i] ? "stroke-line is-left" : "stroke-line"}
          />
        ))}
        {aimed >= 0 && <Line d={d} line={aimed} class="stroke__aimed" />}
        <g class="bf-path-layer stroke__walk">
          {Array.from({ length: count }, (_, i) => (
            <line
              key={i}
              class={
                i === count - 1 && (review ? props.revealed : fresh.current)
                  ? "bf-path anim-draw"
                  : "bf-path"
              }
              style={mixStyle(i, total - 1)}
              pathLength={1}
              {...drawn(i)}
            />
          ))}
          <line
            ref={tail}
            class="bf-path stroke__tail"
            style={mixStyle(count, total - 1)}
          />
        </g>
        {hinted > 1 && hinted === walk.length && (
          <line
            key={`hint${hintKey}`}
            class="stroke__hint"
            {...drawn(hinted - 2)}
          />
        )}
        {d.dots.map((p, i) => (
          <g
            key={i}
            class={done[i] ? "stroke-dot is-done" : "stroke-dot"}
            {...(review
              ? {}
              : {
                  role: "button",
                  tabindex: focus === i ? 0 : -1,
                  "data-dot": i,
                  "aria-label": [
                    t("stroke.dot", {
                      n: String(i + 1),
                      left: String(
                        d.lines.filter((l, k) => l.includes(i) && !used[k])
                          .length,
                      ),
                    }),
                    ...(at === i ? [t("stroke.here")] : []),
                    ...(ways.includes(i) ? [t("stroke.next")] : []),
                  ].join(", "),
                  onFocus: () => setFocus(i),
                })}
          >
            <circle class="stroke-dot__hit" cx={p.x} cy={p.y} r={0.5} />
            <circle class="stroke-dot__ring" cx={p.x} cy={p.y} r={0.34} />
            <Spot at={p} />
          </g>
        ))}
        {review && start && (
          <circle class="stroke__start" cx={start.x} cy={start.y} r={0.24} />
        )}
        {solved && (
          <polyline
            class="bf-path-sheen"
            points={walk
              .map((i) => `${d.dots[i]?.x},${d.dots[i]?.y}`)
              .join(" ")}
            pathLength={100}
            stroke-dasharray="10 110"
            style={{ "--sheen-from": "10", "--sheen-to": "-100" }}
          />
        )}
        {head && (
          <g
            class={stuck ? "bf-path-layer is-stuck" : "bf-path-layer"}
            transform={`translate(${head.x} ${head.y})`}
          >
            <g class="stroke__head" style={mixStyle(count, total)}>
              {!review && (
                <circle
                  class={dragging ? "bf-path-halo is-live" : "bf-path-halo"}
                  r={0.38}
                />
              )}
              <circle class="bf-path-dot" r={0.19} />
            </g>
          </g>
        )}
      </svg>
      {!review && (
        <p class="stroke__note" role="status">
          {stuck && <span>{t("stroke.stuck")}</span>}
        </p>
      )}
      <span class="sr-only" aria-live="polite">
        {t("stroke.count", { n: String(count), total: String(total) })}
      </span>
    </div>
  );
}
