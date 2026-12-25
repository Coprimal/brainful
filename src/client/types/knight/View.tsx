import type { RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { tick } from "../../board/haptic";
import { markKeys } from "../../board/keys";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  boardOf,
  isArrow,
  isSolved,
  isStuck,
  jump,
  type KnightData,
  nextHint,
  pairsOf,
  reviewWalk,
  spot,
  squareAt,
  turn,
  type Walk,
  waysOn,
} from "./logic.ts";
import {
  Been,
  Count,
  Dot,
  Holes,
  Knight,
  PAD,
  Square,
  viewOf,
} from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "knight.board":
      "Knight's Tour board. Arrow keys go through the squares the knight can jump to, Enter jumps, Backspace takes the last jump back.",
    "knight.square": "Row {row}, column {col}",
    "knight.here": "the knight is here",
    "knight.way": "the knight can jump here",
    "knight.been": "number {n} of the tour",
    "knight.empty": "not visited yet",
    "knight.left": "{n} squares left",
    "knight.leftOne": "1 square left",
    "knight.done": "Every square is visited",
    "knight.stuck": "No jump left from here. Undo or reset.",
    "knight.back":
      "The rest can't be reached from there, so the hint went back.",
  },
  vi: {
    "knight.board":
      "Bàn Mã đi tuần. Phím mũi tên để chuyển giữa các ô quân mã nhảy tới được, Enter để nhảy, Backspace để lùi lại một bước.",
    "knight.square": "Hàng {row}, cột {col}",
    "knight.here": "quân mã đang ở đây",
    "knight.way": "quân mã nhảy tới được",
    "knight.been": "ô thứ {n} đã đi",
    "knight.empty": "chưa đi qua",
    "knight.left": "Còn {n} ô",
    "knight.leftOne": "Còn 1 ô",
    "knight.done": "Đã đi qua mọi ô",
    "knight.stuck": "Hết nước đi rồi. Hãy hoàn tác hoặc làm lại.",
    "knight.back":
      "Từ đó không đi hết các ô còn lại được, nên gợi ý đã lùi lại.",
  },
});

/** One jump of admin's solution, played back (ms). */
const SOLUTION_MS = 520;

export default function KnightView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const b = useMemo(() => boardOf(level.data as KnightData), [level.data]);
  const t = useT();
  const review = mode === "review";
  const [walk, setWalk] = useState<Walk>(() =>
    review ? reviewWalk(b, props.submission) : [b.start],
  );
  const walkRef = useRef(walk);
  const [solved, setSolved] = useState(false);
  const [shake, setShake] = useState(false);
  // The square the keys are on, or -1: then it is the knight's.
  const [picked, setPicked] = useState(-1);
  // How long the walk was when a hint made its last jump.
  const [hinted, setHinted] = useState(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const piece = useRef<SVGGElement>(null);
  // Where the finger took hold of the knight, from the corner of its cell.
  const grip = useRef<Point | null>(null);
  const [held, setHeld] = useState(false);
  // The marked square the knight is held over, or -1.
  const over = useRef(-1);
  const [overSquare, setOverSquare] = useState(-1);
  const [left, play] = useReplay(
    SOLUTION_MS,
    props.revealed ? walk.length - 1 : 0,
  );

  const shown = walk.slice(0, Math.max(1, walk.length - left));
  const at = shown[shown.length - 1] ?? b.start;
  const ways = review ? [] : waysOn(b, walk);

  const focus = (i: number) =>
    rootRef.current
      ?.querySelector<SVGElement>(`[data-square="${i}"]`)
      ?.focus({ preventScroll: true });
  const show = (next: Walk) => {
    walkRef.current = next;
    setWalk(next);
    setHinted(0);
    setPicked(-1);
    if (rootRef.current?.contains(document.activeElement))
      focus(next[next.length - 1] ?? b.start);
  };
  const aim = (i: number) => {
    over.current = i;
    setOverSquare(i);
  };
  const place = (p: Point) => {
    if (piece.current)
      piece.current.style.transform = `translate(${p.x}px, ${p.y}px)`;
  };
  // Not held: on its square, gliding there from wherever it was.
  useLayoutEffect(() => {
    if (!held) place(spot(b, at));
  }, [b, at, held]);

  const drop = () => {
    grip.current = null;
    setHeld(false);
    aim(-1);
  };
  const ended = () => review || isSolved(b, walkRef.current);

  /** Shows the walk, and hands it in once no square is left. */
  const apply = (next: Walk) => {
    if (next === walkRef.current) return;
    show(next);
    if (!isSolved(b, next)) return;
    drop();
    if (onSubmit({ walk: pairsOf(b, next) }).ok) setSolved(true);
    else setShake(true);
  };
  const undo = () => {
    if (!ended() && walkRef.current.length > 1)
      apply(walkRef.current.slice(0, -1));
  };

  // Review shows the tour with no input; admin's solution walks it, over and
  // over.
  useEffect(() => {
    if (!review) return;
    const past = reviewWalk(b, props.submission);
    drop();
    show(past);
    if (props.revealed) play(past.length - 1);
  }, [review, b, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    play(0);
    show([b.start]);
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
    if (ended()) return;
    drop();
    const hint = nextHint(b, walkRef.current);
    apply(hint.walk);
    if (hint.kind === "back") toast(t("knight.back"));
    else setHinted(hint.walk.length);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && walk.length > 1);
  }, [walk, review, solved, onCanUndo]);

  /** The held knight follows the finger; the marked square under it lights. */
  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    place({ x: p.x - g.x, y: p.y - g.y });
    const i = squareAt(b, Math.floor(p.x), Math.floor(p.y));
    aim(waysOn(b, walkRef.current).includes(i) ? i : -1);
  };

  useBoardPointer(rootRef, {
    cols: b.w,
    rows: b.h,
    enabled: !review,
    onDown: (c, kind, p) => {
      if (ended()) return;
      const i = squareAt(b, c.x, c.y);
      if (i >= 0 && i === walkRef.current[walkRef.current.length - 1]) {
        grip.current = { x: p.x - c.x, y: p.y - c.y };
        setHeld(true);
        return;
      }
      const next = jump(b, walkRef.current, i);
      if (next === walkRef.current) return;
      tick(kind);
      apply(next);
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: () => {
      const to = over.current;
      drop();
      if (to >= 0) apply(jump(b, walkRef.current, to));
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(rootRef.current, e.key);
    if (isArrow(e.key)) {
      e.preventDefault();
      if (ended()) return;
      const to = turn(waysOn(b, walkRef.current), picked, e.key);
      setPicked(to);
      focus(to < 0 ? at : to);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!ended() && !e.repeat) apply(jump(b, walkRef.current, picked));
    } else if (e.key === "Backspace") {
      e.preventDefault();
      drop();
      undo();
    }
  };

  const stuck = !review && isStuck(b, walk);
  const rest = b.size - shown.length;
  let text = t("knight.left", { n: String(rest) });
  if (rest === 1) text = t("knight.leftOne");
  if (rest === 0) text = t("knight.done");
  if (stuck) text = t("knight.stuck");

  const label = (i: number, step: number) => {
    const { x, y } = spot(b, i);
    const parts = [
      t("knight.square", { row: String(y + 1), col: String(x + 1) }),
    ];
    if (i === at) parts.push(t("knight.here"));
    else if (step >= 0) parts.push(t("knight.been", { n: String(step + 1) }));
    else parts.push(t(ways.includes(i) ? "knight.way" : "knight.empty"));
    return parts.join(", ");
  };

  return (
    <div
      class={shake ? "knight anim-shake" : "knight"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <svg
        ref={rootRef}
        class="bf-grid knight-board"
        viewBox={viewOf(b)}
        style={{
          maxWidth: `${Math.round((b.w + 2 * PAD) * boardSize(b.w, b.h, Number.POSITIVE_INFINITY).cell)}px`,
        }}
        role="application"
        aria-label={t("knight.board")}
        data-state={review ? "review" : "play"}
        data-stuck={stuck ? "" : undefined}
        data-solved={solved ? "" : undefined}
        onKeyDown={review ? undefined : onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        <Holes b={b} />
        {b.open.map((open, i) => {
          if (!open) return null;
          const step = shown.indexOf(i);
          const way = ways.includes(i);
          const { x, y } = spot(b, i);
          const cls = [
            "knight-cell",
            way && "is-way",
            i === overSquare && "is-over",
            i === at && "is-here",
            step < 0 && "is-left",
          ];
          return (
            <g
              key={i}
              class={cls.filter(Boolean).join(" ")}
              style={{ "--i": String(Math.max(0, step)) }}
              {...(review
                ? {}
                : {
                    role: "button",
                    tabindex: i === (picked < 0 ? at : picked) ? 0 : -1,
                    "data-square": i,
                    "aria-label": label(i, step),
                    onFocus: () => setPicked(i),
                  })}
            >
              <Square b={b} i={i} />
              {step >= 0 && <Been b={b} i={i} step={step} />}
              {step >= 0 && i !== at && <Count b={b} i={i} step={step} />}
              {way && <Dot b={b} i={i} />}
              <rect
                class="knight-cell__ring"
                x={x + 0.05}
                y={y + 0.05}
                width={0.9}
                height={0.9}
                rx={0.12}
              />
            </g>
          );
        })}
        {hinted > 1 && hinted === walk.length && (
          <rect
            key={hintKey}
            class="knight-hint"
            x={spot(b, at).x + 0.05}
            y={spot(b, at).y + 0.05}
            width={0.9}
            height={0.9}
            rx={0.12}
          />
        )}
        <g ref={piece} class={held ? "knight-at is-held" : "knight-at"}>
          <g class="knight-lift">
            <Knight />
          </g>
        </g>
      </svg>
      <p class="knight__note" data-stuck={stuck ? "" : undefined} role="status">
        {text}
      </p>
    </div>
  );
}
