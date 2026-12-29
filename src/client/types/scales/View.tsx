import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { complete } from "../../../core/types/scales-solve.ts";
import { tick } from "../../board/haptic";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import {
  BOARD_MAX,
  CELL_FLOOR,
  CELL_MAX,
  fitWidth,
  GRID_PAD,
} from "../../board/size";
import { dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  BEAM_Y,
  downOf,
  dropAt,
  HALF,
  nextHint,
  type Pan as PanSide,
  type Play,
  pictureOf,
  put,
  reviewPlay,
  SCALE_H,
  type ScalesData,
  type Spot,
  sameSpot,
  slotOf,
  spotAt,
  startOf,
  submissionOf,
  trayOf,
  W,
} from "./logic.ts";
import { Beam, Pan, Stand, Weight } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "scales.board":
      "Weights board. A letter picks a weight, arrow keys choose a pan, Enter puts it there, Delete takes it off; Backspace undoes.",
    "scales.sums": "Scale {i}: {l} on the left, {r} on the right.",
    "scales.at": "Weight {n}: scale {i}, {pan} pan.",
    "scales.L": "left",
    "scales.R": "right",
    "scales.back":
      "The rest could not be balanced around that weight, so the hint took it off.",
    "scales.other": "The hint took a weight off to try another way.",
  },
  vi: {
    "scales.board":
      "Bàn Quả cân. Phím chữ để chọn quả, mũi tên để chọn đĩa, Enter để đặt, Delete để lấy ra; Backspace để hoàn tác.",
    "scales.sums": "Cân {i}: bên trái {l}, bên phải {r}.",
    "scales.at": "Quả {n}: cân {i}, đĩa {pan}.",
    "scales.L": "trái",
    "scales.R": "phải",
    "scales.back":
      "Để quả đó ở đấy thì không thể cân bằng phần còn lại, nên gợi ý đã lấy nó ra.",
    "scales.other": "Gợi ý đã lấy một quả ra để thử cách khác.",
  },
});

/** One weight of admin's solution (ms). */
const SOLUTION_MS = 750;
/** A press that moves less than this (in units) is a tap. */
const TAP = 0.18;
/** How far over a finger a weight hangs. */
const LIFT = 1.05;
const LETTERS = "ABCDEFGH";

type Press = { k: number; from: Point; moved: boolean; hold: Point };
/** A weight in the air: its middle. */
/** `over`: the pan it would land on; null = the tray. */
type Drag = { k: number; over: Spot | null } & Point;

export default function ScalesView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as ScalesData;
  const t = useT();
  const review = mode === "review";
  const [play, setPlay] = useState<Play>(() =>
    review ? reviewPlay(d, props.submission) : startOf(d),
  );
  const playRef = useRef(play);
  /** The boards before each step, for undo. */
  const [past, setPast] = useState<readonly Play[]>([]);
  const pastRef = useRef(past);
  const [picked, setPicked] = useState(-1);
  // The pan the keyboard points at.
  const [cursor, setCursor] = useState<Spot | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // The weight last held is drawn over the others, also while it glides home.
  const [top, setTop] = useState(-1);
  const [solved, setSolved] = useState(false);
  const [hinted, setHinted] = useState(-1);
  const boardRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const press = useRef<Press | null>(null);
  const [left, replay] = useReplay(
    SOLUTION_MS,
    props.revealed ? play.order.length : 0,
  );

  const tray = trayOf(d);
  const over = () => review || submissionOf(d, playRef.current) !== null;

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

  /** Shows a step that Undo takes back; hands the board in once it is level. */
  const step = (next: Play) => {
    remember([...pastRef.current, playRef.current]);
    show(next);
    const done = submissionOf(d, next);
    if (done && onSubmit(done).ok) setSolved(true);
  };
  const move = (k: number, spot: Spot | null) => {
    if (!sameSpot(playRef.current.place[k], spot))
      step(put(playRef.current, k, spot));
    pick(-1);
    setTop(k);
  };
  const undo = () => {
    const last = pastRef.current.at(-1);
    if (over() || !last) return;
    drop();
    pick(-1);
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows the level scales with no input; admin's solution brings the
  // weights on one by one, over and over.
  useEffect(() => {
    if (!review) return;
    drop();
    pick(-1);
    setHinted(-1);
    // A board just solved keeps its weights in the order they were placed.
    const mine = submissionOf(d, playRef.current);
    if (
      !props.revealed &&
      JSON.stringify(mine) === JSON.stringify(props.submission)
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
    show(startOf(d));
    remember([]);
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

  // Each Hint press puts one weight on a pan, or takes off one in the way.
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
    else toast(t(`scales.${hint.kind}`));
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  /** The loose weight under a press, or -1. */
  const weightAt = (p: Point): number =>
    pictureOf(d, playRef.current).pool.findIndex(
      (o) =>
        Math.abs(p.x - o.x) <= o.size / 2 + 0.03 &&
        Math.abs(p.y - o.y) <= o.size / 2 + 0.03,
    );

  const track = (p: Point, kind: string) => {
    const now = press.current;
    if (!now || over()) return;
    now.moved ||= Math.hypot(p.x - now.from.x, p.y - now.from.y) >= TAP;
    if (!now.moved || now.k < 0) return;
    const before = dragRef.current;
    const at = { x: p.x + now.hold.x, y: p.y + now.hold.y };
    const next = { k: now.k, ...at, over: dropAt(d, at, p) };
    dragRef.current = next;
    setDrag(next);
    if (!before) pick(now.k);
    else if (!sameSpot(before.over, next.over)) tick(kind);
  };

  useBoardPointer(rootRef, {
    cols: W,
    rows: downOf(d),
    enabled: !review,
    onDown: (_c, kind, p) => {
      if (over()) return;
      const k = weightAt(p);
      const at = pictureOf(d, playRef.current).pool[k];
      // A finger would hide the weight, so it hangs over the finger.
      const hold =
        kind === "mouse" && at
          ? { x: at.x - p.x, y: at.y - p.y }
          : { x: 0, y: -LIFT };
      press.current = { k, from: p, moved: false, hold };
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: () => {
      const now = press.current;
      const held = dragRef.current;
      drop();
      if (!now || over()) return;
      if (held) {
        move(held.k, held.over);
        return;
      }
      if (now.moved) return;
      const spot = spotAt(d, now.from);
      // With a weight picked, a tap anywhere over a pan puts it there, also
      // on top of the weights that lie on it.
      if (picked >= 0 && spot && now.k !== picked) move(picked, spot);
      else if (now.k >= 0) pick(now.k === picked ? -1 : now.k);
      else if (picked >= 0 && now.from.y >= tray.y) move(picked, null);
      else pick(-1);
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
    const k = e.key.length === 1 ? LETTERS.indexOf(e.key.toUpperCase()) : -1;
    if (k >= 0 && k < d.pool.length) {
      used();
      pick(k);
      setCursor(playRef.current.place[k] ?? { scale: 0, pan: "L" });
      return;
    }
    if (picked < 0) return;
    const at = cursor ??
      playRef.current.place[picked] ?? { scale: 0, pan: "L" as PanSide };
    const dir = dirOfKey(e.key.startsWith("Arrow") ? e.key : "");
    if (dir) {
      used();
      const last = d.scales.length - 1;
      if (dir === "L" || dir === "R") setCursor({ ...at, pan: dir });
      else {
        const scale = at.scale + (dir === "U" ? -1 : 1);
        setCursor({ ...at, scale: Math.min(Math.max(scale, 0), last) });
      }
    } else if (e.key === "Enter" || e.key === " ") {
      used();
      if (!e.repeat) move(picked, at);
    } else if (e.key === "Delete") {
      used();
      move(picked, null);
    } else if (e.key === "Escape") {
      pick(-1);
    }
  };

  // What the picture shows: a weight in the air is on no pan, and admin's
  // solution holds back the ones still to come.
  let shown = play;
  if (drag) shown = put(play, drag.k, null);
  for (const k of play.order.slice(play.order.length - left))
    shown = put(shown, k, null);
  const pic = pictureOf(d, shown);
  const aim = drag ? drag.over : cursor;
  // The one in the air last, so that it is drawn over the others.
  const drawn = [...d.pool.keys()].sort(
    (a, b) => Number(a === top) - Number(b === top),
  );
  const down = review && !props.revealed ? tray.y : downOf(d);
  const [bw, bh] = [W + 2 * GRID_PAD, down + 2 * GRID_PAD];
  const unit = Math.min(CELL_MAX, BOARD_MAX / W);
  // Of the picture with its tray, also once that is gone: no jump at the solve.
  // The least is for a weight in the tray; on a full pan they are smaller.
  const boardW = fitWidth(
    Math.round(bw * unit),
    Math.ceil((CELL_FLOOR / slotOf(d, 0).size) * bw),
    bw / (downOf(d) + 2 * GRID_PAD),
  );
  const shift = (p: Point) => ({ transform: `translate(${p.x}px, ${p.y}px)` });

  return (
    <div class="scales" style={{ "--scales-w": boardW }}>
      <div
        ref={boardRef}
        class="scales__board"
        data-fit=""
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("scales.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          ref={rootRef}
          class="bf-grid scales__svg"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
          style={{ aspectRatio: `${bw} / ${bh}` }}
          data-state={review ? "review" : drag ? "drag" : "play"}
          aria-hidden="true"
        >
          {pic.scales.map((s, i) => (
            <g key={i} class={s.level ? "scales__one is-level" : "scales__one"}>
              {(["L", "R"] as const).map((pan) => (
                <rect
                  key={pan}
                  class={
                    sameSpot(aim, { scale: i, pan })
                      ? "scales__aim is-on"
                      : "scales__aim"
                  }
                  x={s[pan].x - HALF - 0.05}
                  y={i * SCALE_H + 0.06}
                  width={2 * HALF + 0.1}
                  height={SCALE_H - 0.18}
                  rx={0.2}
                />
              ))}
              <g transform={`translate(0 ${i * SCALE_H})`}>
                <Stand />
              </g>
              {(["L", "R"] as const).map((pan, j) => (
                <g key={pan} class="scales__move" style={shift(s[pan])}>
                  <Pan total={s.sums[j]} />
                </g>
              ))}
              <g transform={`translate(${W / 2} ${i * SCALE_H + BEAM_Y})`}>
                <g
                  class="scales__move"
                  style={{ transform: `rotate(${s.lean}deg)` }}
                >
                  <Beam />
                </g>
              </g>
            </g>
          ))}
          {down > tray.y && (
            <rect
              class="scales__tray"
              y={tray.y}
              width={W}
              height={tray.h}
              rx={0.2}
            />
          )}
          {!review &&
            d.pool.map((_, k) => {
              const slot = slotOf(d, k);
              return (
                <text
                  key={k}
                  class="scales__key"
                  x={slot.x - 0.41}
                  y={slot.y - 0.28}
                >
                  {LETTERS[k]}
                </text>
              );
            })}
          {pic.fixed.map(({ n, at }, i) => (
            <g key={i} class="scales__move" style={shift(at)}>
              <g
                class="scales__move"
                style={{ transform: `scale(${at.size})` }}
              >
                <Weight n={n} fixed />
              </g>
            </g>
          ))}
          {drawn.map((k) => {
            const air = drag?.k === k;
            const at = pic.pool[k] ?? slotOf(d, k);
            const size = air ? 1 : at.size;
            let cls = "scales__weight scales__move";
            if (air) cls += " is-air";
            if (k === picked) cls += " is-picked";
            if (k === hinted) cls += " is-hinted";
            if (solved) cls += " is-solved";
            return (
              <g
                key={k}
                class={cls}
                style={{
                  ...shift(air ? drag : at),
                  "--i": String(play.order.indexOf(k)),
                }}
              >
                <g class="scales__pop">
                  <g
                    class="scales__move"
                    style={{ transform: `scale(${size})` }}
                  >
                    <Weight n={d.pool[k] ?? 0} />
                  </g>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      <span class="sr-only" aria-live="polite">
        {cursor && picked >= 0
          ? t("scales.at", {
              n: String(d.pool[picked]),
              i: String(cursor.scale + 1),
              pan: t(`scales.${cursor.pan}`),
            })
          : props.revealed || drag
            ? ""
            : pic.scales
                .map(({ sums: [l, r] }, i) =>
                  t("scales.sums", {
                    i: String(i + 1),
                    l: String(l),
                    r: String(r),
                  }),
                )
                .join(" ")}
      </span>
    </div>
  );
}
