import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { cellsOf } from "../../../core/pieces.ts";
import { boardOf } from "../../../core/types/mirror-sim.ts";
import { complete } from "../../../core/types/mirror-solve.ts";
import { tick } from "../../board/haptic";
import { Outline, Piece, TurnSign } from "../../board/Pieces.tsx";
import {
  type At,
  coverOf,
  edgePath,
  fitOver,
  fits,
  layoutOf,
  lying,
  nearestFit,
  type Play,
  pieceOf,
  put,
  SMALL,
  sizeOf,
  startOf,
} from "../../board/pieces.ts";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import {
  BOARD_MAX,
  CELL_FLOOR,
  CELL_MAX,
  fitWidth,
  GRID_PAD,
} from "../../board/size";
import { DELTA, dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import { Lines } from "./Lines.tsx";
import {
  drawnLines,
  type MirrorData,
  nextHint,
  reviewPlay,
  spun,
  stateOf,
  turnOn,
} from "./logic.ts";
import "./view.css";

addMessages({
  en: {
    "mirror.board":
      "Symmetry board. A digit picks a piece, R turns it, arrow keys move it, Enter puts it down, Delete takes it off; Backspace undoes.",
    "mirror.count": "{n} of {total} pieces in place",
    "mirror.wait": "All pieces in place, no mirror line yet",
    "mirror.solved": "The shape has a mirror line",
    "mirror.at": "Piece {k}, row {row}, column {col}",
    "mirror.fits": "fits",
    "mirror.not": "does not fit",
    "mirror.apart": "Almost: every piece has to touch the others along a side.",
    "mirror.back":
      "With that piece there, no mirror line is possible, so the hint took it off.",
    "mirror.other": "The hint took a piece off to try another way.",
  },
  vi: {
    "mirror.board":
      "Bàn Đối xứng. Phím số để chọn mảnh, R để xoay, mũi tên để di chuyển, Enter để đặt, Delete để lấy ra; Backspace để hoàn tác.",
    "mirror.count": "Đã đặt {n} trên {total} mảnh",
    "mirror.wait": "Đã đặt đủ các mảnh, chưa có trục đối xứng",
    "mirror.solved": "Hình đã có trục đối xứng",
    "mirror.at": "Mảnh {k}, hàng {row}, cột {col}",
    "mirror.fits": "vừa",
    "mirror.not": "không vừa",
    "mirror.apart": "Gần được rồi: các mảnh phải chạm nhau theo cạnh.",
    "mirror.back":
      "Để mảnh đó ở đấy thì không thể có trục đối xứng, nên gợi ý đã lấy nó ra.",
    "mirror.other": "Gợi ý đã lấy một mảnh ra để thử cách khác.",
  },
});

/** One piece of admin's solution (ms). */
const SOLUTION_MS = 650;
/** A press that moves less than this (in cells) is a tap. */
const TAP = 0.18;
/** A finger holds a piece by this much under its lower edge, in cells. */
const LIFT = 0.75;

type Press = { k: number; from: Point; moved: boolean; hold: Point };
/** A piece in the air: its middle, in the picture's units. */
type Drag = { k: number; x: number; y: number };

export default function MirrorView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as MirrorData;
  // The board and its pieces, for the shared piece code.
  const set = useMemo(() => boardOf(d), [d]);
  const t = useT();
  const review = mode === "review";
  const [play, setPlay] = useState<Play>(() =>
    review ? reviewPlay(d, props.submission) : startOf(set),
  );
  const playRef = useRef(play);
  /** The boards before each step, for undo. */
  const [past, setPast] = useState<readonly Play[]>([]);
  const pastRef = useRef(past);
  const [picked, setPicked] = useState(-1);
  // The place the keyboard holds the picked piece at.
  const [cursor, setCursor] = useState<At | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // The piece last held is drawn over the others, also while it glides home.
  const [top, setTop] = useState(-1);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const [hinted, setHinted] = useState(-1);
  const boardRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const press = useRef<Press | null>(null);
  const [left, replay] = useReplay(
    SOLUTION_MS,
    props.revealed ? play.order.length : 0,
  );

  const layout = useMemo(() => layoutOf(set), [set]);
  const [w, h] = sizeOf(set.rows);
  const all = d.pieces.length;
  // A full board is not the end here: the pieces may still be moved.
  const over = () => review || stateOf(d, playRef.current).is === "solved";

  const show = (next: Play) => {
    playRef.current = next;
    setPlay(next);
    setHinted(-1);
  };
  const remember = (next: readonly Play[]) => {
    pastRef.current = next;
    setPast(next);
  };
  const pick = (k: number) => {
    setPicked(k);
    setCursor(null);
    if (k >= 0) setTop(k);
  };
  const drop = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };

  /** Shows a step that Undo takes back; hands the board in once it has a
   * mirror line. Until then nothing is wrong: the player is still trying. */
  const step = (next: Play) => {
    remember([...pastRef.current, playRef.current]);
    show(next);
    const now = stateOf(d, next);
    if (now.is === "apart") toast(t("mirror.apart"));
    if (now.is !== "solved") return;
    if (onSubmit(now.submission).ok) setSolved(true);
    else setShake(true);
  };
  const place = (k: number, at: At) => {
    const was = playRef.current.items[k]?.at;
    if (was?.x !== at.x || was.y !== at.y) step(put(playRef.current, k, at));
    pick(-1);
    setTop(k);
  };
  /** Turns piece `k`; one that the keyboard holds at `from` turns there. */
  const rotate = (k: number, from?: At): At | null => {
    const now = playRef.current;
    const on = now.items[k]?.at;
    const next = turnOn(set, on && from ? put(now, k, from) : now, k);
    // In the tray a turn is no step of its own.
    if (on) step(next);
    else show(next);
    return next.items[k]?.at ?? null;
  };
  const undo = () => {
    const last = pastRef.current.at(-1);
    if (over() || !last) return;
    drop();
    pick(-1);
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows the full board with no input; admin's solution brings the
  // pieces in one by one, over and over.
  useEffect(() => {
    if (!review) return;
    drop();
    pick(-1);
    setHinted(-1);
    // A board just solved stays as it is: its turns, and the order placed.
    const mine = stateOf(d, playRef.current);
    if (
      !props.revealed &&
      mine.is === "solved" &&
      JSON.stringify(mine.submission) === JSON.stringify(props.submission)
    )
      return;
    const full = reviewPlay(d, props.submission);
    show(full);
    if (props.revealed) replay(full.order.length);
  }, [review, d, props.submission, props.revealed]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    pick(-1);
    replay(0);
    show(startOf(set));
    remember([]);
    setShake(false);
    setSolved(false);
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]);

  // Each Hint press puts one piece down, or takes off one that is in the way.
  const known = useMemo(() => {
    let full: ReturnType<typeof complete> | undefined;
    return () => {
      full ??= complete(d, []);
      return Array.isArray(full) ? full : null;
    };
  }, [d]);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (over()) return;
    drop();
    pick(-1);
    const hint = nextHint(d, playRef.current, known);
    if (!hint) return;
    step(hint.play);
    setTop(hint.k);
    if (hint.kind === "place") setHinted(hint.k);
    else toast(t(`mirror.${hint.kind}`));
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  /** The outline cell under a point of the picture; may be off the outline. */
  const cellAt = (p: Point) =>
    [Math.floor(p.x - layout.left), Math.floor(p.y)] as const;
  /** Where piece `k` lies: the middle of its box, and how large. */
  const spotOf = (k: number, at: At | null | undefined, turns: number) => {
    const slot = layout.slots[k] ?? { x: 0, y: 0 };
    if (!at) return { ...slot, size: SMALL };
    const [bw, bh] = sizeOf(lying(set, k, turns));
    return { x: layout.left + at.x + bw / 2, y: at.y + bh / 2, size: 1 };
  };
  /** The box corner, in outline cells, of a piece whose middle is at `p`. */
  const cornerOf = ({ k, x, y }: Drag): At => {
    const [bw, bh] = sizeOf(lying(set, k, play.items[k]?.turns ?? 0));
    return { x: x - bw / 2 - layout.left, y: y - bh / 2 };
  };

  const off = ({ x, y }: Point) =>
    x < layout.left || x > layout.left + w || y < 0 || y > h;

  /** The piece under a press, on the board or in its slot; else -1. */
  const pieceAt = (p: Point): number => {
    const [x, y] = cellAt(p);
    const on = coverOf(set, playRef.current).get(`${x},${y}`);
    if (on !== undefined) return on;
    // A hole or a notch of the picked piece belongs to it too.
    const { at, turns = 0 } = playRef.current.items[picked] ?? {};
    if (at) {
      const [bw, bh] = sizeOf(lying(set, picked, turns));
      if (x >= at.x && y >= at.y && x < at.x + bw && y < at.y + bh)
        return picked;
    }
    const half = layout.slot / 2;
    return layout.slots.findIndex(
      (s, k) =>
        !playRef.current.items[k]?.at &&
        Math.abs(p.x - s.x) <= half &&
        Math.abs(p.y - s.y) <= half,
    );
  };

  const track = (p: Point, kind: string) => {
    const now = press.current;
    if (!now || over()) return;
    now.moved ||= Math.hypot(p.x - now.from.x, p.y - now.from.y) >= TAP;
    if (!now.moved) return;
    const { k, hold } = now;
    const before = dragRef.current;
    const next = { k, x: p.x + hold.x, y: p.y + hold.y };
    dragRef.current = next;
    setDrag(next);
    if (!before) {
      pick(k);
      return;
    }
    const spot = (o: Drag) => nearestFit(set, playRef.current, k, cornerOf(o));
    const to = spot(next);
    const was = spot(before);
    if (to && (to.x !== was?.x || to.y !== was?.y)) tick(kind);
  };

  useBoardPointer(rootRef, {
    cols: layout.across,
    rows: layout.down,
    enabled: !review,
    onDown: (_c, kind, p) => {
      if (over()) return;
      const k = pieceAt(p);
      if (k >= 0) {
        const { turns = 0, at } = playRef.current.items[k] ?? {};
        const s = spotOf(k, at, turns);
        const [, bh] = sizeOf(lying(set, k, turns));
        // A finger would hide the piece, so it hangs over the finger; the
        // mouse keeps hold of the very cell it took.
        const hold =
          kind === "mouse"
            ? { x: (s.x - p.x) / s.size, y: (s.y - p.y) / s.size }
            : { x: 0, y: -bh / 2 - LIFT };
        press.current = { k, from: p, moved: false, hold };
        return;
      }
      const cell = cellAt(p);
      const bare = set.rows[cell[1]]?.[cell[0]] === "#";
      if (picked < 0) return;
      if (!bare) return pick(-1);
      const at = fitOver(set, playRef.current, picked, cell);
      if (at) place(picked, at);
      else setShake(true);
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: () => {
      const now = press.current;
      const held = dragRef.current;
      drop();
      if (!now || over()) return;
      const { k } = now;
      if (!held) {
        if (picked === k) rotate(k);
        else pick(k);
        return;
      }
      const at = nearestFit(set, playRef.current, k, cornerOf(held));
      const was = playRef.current.items[k]?.at;
      if (at) place(k, at);
      // Let go off the outline (the piece, or the finger under it): back to
      // the tray. Over it: back where it was.
      else if (was && (off(held) || off({ x: held.x, y: held.y - now.hold.y })))
        step(put(playRef.current, k, null));
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const used = () => {
      e.preventDefault();
      // Enter belongs to whatever has the focus, so the board takes it.
      boardRef.current?.focus({ preventScroll: true });
    };
    if (e.key === "Backspace") {
      used();
      undo();
      return;
    }
    if (over() || press.current) return;
    const k = Number(e.key) - 1;
    const item = playRef.current.items[picked];
    const size = sizeOf(lying(set, picked, item?.turns ?? 0));
    const inside = (at: At, [bw, bh]: [number, number]): At => ({
      x: Math.min(Math.max(at.x, 0), w - bw),
      y: Math.min(Math.max(at.y, 0), h - bh),
    });
    const middle = ([bw, bh]: [number, number]): At => ({
      x: Math.floor((w - bw) / 2),
      y: Math.floor((h - bh) / 2),
    });
    if (e.key !== " " && Number.isInteger(k) && k >= 0 && k < all) {
      used();
      pick(k);
      const now = playRef.current.items[k];
      setCursor(now?.at ?? middle(sizeOf(lying(set, k, now?.turns ?? 0))));
      return;
    }
    if (picked < 0 || !item) return;
    const at = cursor ?? item.at ?? middle(size);
    const dir = dirOfKey(e.key.startsWith("Arrow") ? e.key : "");
    if (dir) {
      used();
      const [dx, dy] = DELTA[dir];
      setCursor(inside({ x: at.x + dx, y: at.y + dy }, size));
    } else if (e.key.toLowerCase() === "r") {
      used();
      if (e.repeat) return;
      const now = rotate(picked, at);
      if (over()) return pick(-1);
      setCursor(now ?? inside(spun(at, size), [size[1], size[0]]));
    } else if (e.key === "Enter" || e.key === " ") {
      used();
      if (e.repeat) return;
      if (fits(set, playRef.current, picked, at)) place(picked, at);
      else setShake(true);
    } else if (e.key === "Delete") {
      used();
      if (item.at) step(put(playRef.current, picked, null));
      pick(-1);
    } else if (e.key === "Escape") {
      pick(-1);
    }
  };

  const waiting = new Set(play.order.slice(play.order.length - left));
  // The solution's lines wait for its last piece.
  const lines =
    (solved || review) && left === 0 && !drag ? drawnLines(d, play) : [];
  const held = drag
    ? nearestFit(set, play, drag.k, cornerOf(drag))
    : cursor && fits(set, play, picked, cursor)
      ? cursor
      : null;
  const heldBy = drag?.k ?? picked;
  const ghost = held && lying(set, heldBy, play.items[heldBy]?.turns ?? 0);
  const n = play.order.length - left;
  const down = review && !props.revealed ? h : layout.down;
  const unit = Math.min(CELL_MAX, BOARD_MAX / layout.across);
  // The piece in the air last, so that it is drawn over the others.
  const drawn = [...d.pieces.keys()].sort(
    (a, b) => Number(a === top) - Number(b === top),
  );
  const [bw, bh] = [layout.across + 2 * GRID_PAD, down + 2 * GRID_PAD];
  // Of the picture with its tray, also once that is gone: no jump at the solve
  const boardW = fitWidth(
    Math.round(bw * unit),
    CELL_FLOOR * bw,
    bw / (layout.down + 2 * GRID_PAD),
  );

  return (
    <div
      class={shake ? "mirror anim-shake" : "mirror"}
      style={{ "--mirror-board-w": boardW }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        ref={boardRef}
        class="mirror__board"
        data-fit=""
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("mirror.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          ref={rootRef}
          class="bf-grid mirror__svg"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
          style={{ aspectRatio: `${bw} / ${bh}` }}
          data-state={review ? "review" : drag ? "drag" : "play"}
          aria-hidden="true"
        >
          {down > h && (
            <rect
              class="mirror__tray"
              y={layout.tray.y}
              width={layout.across}
              height={layout.tray.h}
              rx={0.2}
            />
          )}
          <g transform={`translate(${layout.left} 0)`}>
            <Outline rows={set.rows} />
            {ghost && held && (
              <path
                class="mirror__ghost"
                transform={`translate(${held.x} ${held.y})`}
                d={edgePath(cellsOf(ghost), 0.045, 0.13)}
              />
            )}
          </g>
          {!review &&
            layout.slots.map((s, k) => (
              <text
                key={k}
                class="mirror__key"
                x={s.x - layout.slot / 2 + 0.17}
                y={s.y - layout.slot / 2 + 0.33}
              >
                {k + 1}
              </text>
            ))}
          {drawn.map((k) => {
            const item = play.items[k];
            const air = drag?.k === k;
            // Still to come in the solution: as the level gives it.
            const waits = waiting.has(k);
            const turns = waits ? 0 : (item?.turns ?? 0);
            const at = waits ? null : (k === picked && cursor) || item?.at;
            const s = air ? { ...drag, size: 1 } : spotOf(k, at, turns);
            let cls = "mirror__piece";
            if (air) cls += " is-air";
            if (k === picked) cls += " is-picked";
            if (k === picked && cursor && !held) cls += " is-bad";
            if (k === hinted) cls += " is-hinted";
            if (solved) cls += " is-solved";
            return (
              <g
                key={k}
                class={cls}
                style={{
                  transform: `translate(${s.x}px, ${s.y}px)`,
                  "--i": String(play.order.indexOf(k)),
                }}
              >
                <g class="mirror__pop">
                  <g
                    class="mirror__turned"
                    style={{
                      transform: `rotate(${turns * 90}deg) scale(${s.size})`,
                    }}
                  >
                    <Piece rows={pieceOf(set, k)} k={k} />
                  </g>
                </g>
              </g>
            );
          })}
          <g transform={`translate(${layout.left} 0)`}>
            <Lines lines={lines} />
          </g>
          {picked >= 0 && !drag && !cursor && (
            <PickedMark
              at={spotOf(
                picked,
                play.items[picked]?.at,
                play.items[picked]?.turns ?? 0,
              )}
              size={sizeOf(lying(set, picked, play.items[picked]?.turns ?? 0))}
            />
          )}
        </svg>
      </div>
      <span class="sr-only" aria-live="polite">
        {cursor && picked >= 0
          ? `${t("mirror.at", { k: String(picked + 1), row: String(cursor.y + 1), col: String(cursor.x + 1) })}, ${t(held ? "mirror.fits" : "mirror.not")}`
          : props.revealed
            ? ""
            : lines.length > 0
              ? t("mirror.solved")
              : n === all
                ? t("mirror.wait")
                : t("mirror.count", { n: String(n), total: String(all) })}
      </span>
    </div>
  );
}

/** The turn sign at the corner of the picked piece. */
function PickedMark({
  at,
  size: [w, h],
}: {
  at: At & { size: number };
  size: [number, number];
}) {
  const x = at.x + (w / 2) * at.size;
  const y = at.y - (h / 2) * at.size;
  return (
    <g transform={`translate(${x} ${Math.max(y, 0.16)})`}>
      <g class="mirror__sign">
        <TurnSign />
      </g>
    </g>
  );
}
