import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { markKeys } from "../../board/keys";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { GRID_PAD } from "../../board/size";
import { dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  BLOCK_H,
  BLOCK_W,
  blockAt,
  blocksOf,
  blockUnder,
  downOf,
  dropAt,
  EQUALS_X,
  fits,
  headY,
  homeOf,
  isFull,
  isRight,
  labelOf,
  nextHint,
  numberOf,
  PLACES,
  type Play,
  type PyramidData,
  placeAt,
  products,
  put,
  reviewPlay,
  rowUnder,
  rowY,
  type Spot,
  spotOf,
  startOf,
  step,
  submissionOf,
  TARGET_X,
  take,
  totalOf,
  VALUE_X,
  W,
} from "./logic.ts";
import { Block, Frame, Place, Product, Target } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "pyramid.board":
      "Number Pyramid board. Arrow keys go through the blocks, Enter puts one in the framed row or sends it back, a number key chooses the row; Backspace undoes.",
    "pyramid.target": "Target",
    "pyramid.now": "Now",
    "pyramid.row": "Row {i}: target {n}, now {v}.",
    "pyramid.none": "empty",
    "pyramid.chosen": "Row {i} is chosen.",
    "pyramid.home": "Block {b}, in the pyramid.",
    "pyramid.in": "Block {b}, in row {i}.",
    "pyramid.first": "A row begins with a + block.",
    "pyramid.full": "The row is full. Tap a block in it to send it back.",
    "pyramid.back":
      "The targets can't all be made around that block, so the hint sent it back.",
  },
  vi: {
    "pyramid.board":
      "Bàn Tháp số. Phím mũi tên để chuyển giữa các khối, Enter để đặt khối vào hàng có khung hoặc trả về, phím số để chọn hàng; Backspace để hoàn tác.",
    "pyramid.target": "Đích",
    "pyramid.now": "Đang có",
    "pyramid.row": "Hàng {i}: đích {n}, đang có {v}.",
    "pyramid.none": "trống",
    "pyramid.chosen": "Đang chọn hàng {i}.",
    "pyramid.home": "Khối {b}, ở trong tháp.",
    "pyramid.in": "Khối {b}, ở hàng {i}.",
    "pyramid.first": "Mỗi hàng bắt đầu bằng một khối dấu +.",
    "pyramid.full": "Hàng đã đầy. Chạm vào một khối trong hàng để trả về.",
    "pyramid.back":
      "Để khối đó ở đấy thì không ghép được hết các đích, nên gợi ý đã trả nó về.",
  },
});

/** px per unit at most: small blocks, with room to tap between them. */
const UNIT = 46;
/** One block of admin's solution (ms). */
const SOLUTION_MS = 700;
/** A press that moves less than this (in units) is a tap. */
const TAP = 0.18;
/** How far over a finger a block hangs. */
const LIFT = 0.9;

type Press = { k: number; from: Point; moved: boolean; hold: Point };
/** A block in the air: its middle, and the place it would land on. */
type Drag = { k: number; over: Spot | null } & Point;

const sameSpot = (a: Spot | null, b: Spot | null) =>
  a?.row === b?.row && a?.place === b?.place;

export default function PyramidView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as PyramidData;
  const blocks = useMemo(() => blocksOf(d), [d]);
  const t = useT();
  const review = mode === "review";
  const [play, setPlay] = useState<Play>(() =>
    review ? reviewPlay(d, props.submission) : startOf(d),
  );
  const playRef = useRef(play);
  /** The boards before each step, for undo. */
  const [past, setPast] = useState<readonly Play[]>([]);
  const pastRef = useRef(past);
  // The block the keys are on.
  const [cursor, setCursor] = useState(-1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // The block that moved last is drawn over the others while it glides.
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
  const drop = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };

  /** Shows a step that Undo takes back; hands the board in once every row
   * gives its target. */
  const apply = (next: Play, k: number) => {
    setTop(k);
    if (next === playRef.current) return;
    remember([...pastRef.current, playRef.current]);
    show(next);
    const done = submissionOf(d, next);
    if (done && onSubmit(done).ok) setSolved(true);
  };
  /** A tap on a block: into the framed row, or back to the pyramid. */
  const toggle = (k: number) => {
    const now = playRef.current;
    const next = spotOf(now, k) ? put(d, now, k, null) : take(d, now, k);
    if (typeof next === "string") toast(t(`pyramid.${next}`));
    else apply(next, k);
  };
  const choose = (row: number) => {
    if (row >= 0 && row < d.targets.length && !over())
      show({ ...playRef.current, active: row });
  };
  const undo = () => {
    const last = pastRef.current.at(-1);
    if (over() || !last) return;
    drop();
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows the finished rows with no input; admin's solution brings the
  // blocks one by one, over and over.
  useEffect(() => {
    if (!review) return;
    drop();
    setCursor(-1);
    setHinted(-1);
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
    setCursor(-1);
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

  // Each Hint press puts one block in a row, or takes one out of the way.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (over()) return;
    drop();
    const hint = nextHint(d, playRef.current);
    if (!hint) return;
    apply(hint.play, hint.k);
    if (hint.kind === "place") setHinted(hint.k);
    else toast(t("pyramid.back"));
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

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
    if (!before) setTop(now.k);
    else if (!sameSpot(before.over, next.over)) tick(kind);
  };

  useBoardPointer(rootRef, {
    cols: W,
    rows: downOf(d),
    enabled: !review,
    onDown: (_c, kind, p) => {
      if (over()) return;
      setCursor(-1);
      const k = blockUnder(d, playRef.current, p);
      const at = blockAt(d, playRef.current, k);
      // A finger would hide the block, so it hangs over the finger.
      const hold =
        kind === "mouse"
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
        const { k, over: spot } = held;
        if (spot && !fits(blocks[k], spot.place)) toast(t("pyramid.first"));
        apply(put(d, playRef.current, k, spot), k);
      } else if (!now.moved) {
        if (now.k >= 0) toggle(now.k);
        else choose(rowUnder(d, now.from));
      }
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(boardRef.current, e.key);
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
    const dir = dirOfKey(e.key.startsWith("Arrow") ? e.key : "");
    if (dir) {
      used();
      setCursor(step(d, cursor, dir));
    } else if (/^[1-3]$/.test(e.key)) {
      used();
      choose(Number(e.key) - 1);
    } else if ((e.key === "Enter" || e.key === " ") && cursor >= 0) {
      used();
      if (!e.repeat) toggle(cursor);
    }
  };

  // What the picture shows: a block in the air is in no row, and admin's
  // solution holds back the ones still to come.
  let shown = play;
  if (drag) shown = put(d, play, drag.k, null);
  for (const k of play.order.slice(play.order.length - left))
    shown = put(d, shown, k, null);
  const framed = drag ? (drag.over?.row ?? play.active) : play.active;
  // The one that moved last is drawn over the others.
  const drawn = [...d.blocks.keys()].sort(
    (a, b) => Number(a === top) - Number(b === top),
  );
  const [bw, bh] = [W + 2 * GRID_PAD, downOf(d) + 2 * GRID_PAD];
  const shift = (p: Point) => ({ transform: `translate(${p.x}px, ${p.y}px)` });
  const valueOfRow = (r: number) => totalOf(blocks, shown.rows[r] ?? []);
  const at = cursor >= 0 ? blockAt(d, play, cursor) : null;
  const cursorRow = cursor >= 0 ? spotOf(play, cursor)?.row : undefined;

  return (
    <div
      class="pyramid"
      style={{ "--pyramid-w": `${Math.round(bw * UNIT)}px` }}
    >
      <div
        ref={boardRef}
        class="pyramid__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("pyramid.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          ref={rootRef}
          class="bf-grid pyramid__svg"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
          style={{ aspectRatio: `${bw} / ${bh}` }}
          data-state={review ? "review" : drag ? "drag" : "play"}
          aria-hidden="true"
        >
          {d.blocks.map((_, k) => (
            <g key={k} style={shift(homeOf(k))}>
              <Place />
            </g>
          ))}
          <text class="pyramid__head" x={TARGET_X} y={headY(d)}>
            {t("pyramid.target")}
          </text>
          <text class="pyramid__head" x={VALUE_X} y={headY(d)}>
            {t("pyramid.now")}
          </text>
          {d.targets.map((n, r) => {
            const row = shown.rows[r] ?? [];
            const value = valueOfRow(r);
            const right = isRight(d, shown, r);
            const y = rowY(d, r);
            return (
              <g
                key={r}
                class={`pyramid__row${right ? " is-right" : isFull(row) ? " is-off" : ""}`}
              >
                <g transform={`translate(${TARGET_X} ${y})`}>
                  <Target n={n} />
                </g>
                {row.map((_, place) => {
                  const spot = { row: r, place };
                  const { x } = placeAt(d, spot);
                  return (
                    <g key={place} transform={`translate(${x} ${y})`}>
                      <Place />
                      {drag &&
                        sameSpot(drag.over, spot) &&
                        fits(blocks[drag.k], place) && (
                          <rect
                            class="pyramid__aim"
                            x={-BLOCK_W / 2}
                            y={-BLOCK_H / 2}
                            width={BLOCK_W}
                            height={BLOCK_H}
                            rx={0.16}
                          />
                        )}
                    </g>
                  );
                })}
                <text class="pyramid-sum" x={EQUALS_X} y={y + 0.16}>
                  =
                </text>
                {value !== null && (
                  <text
                    class="pyramid-sum pyramid__value"
                    x={VALUE_X}
                    y={y + 0.16}
                  >
                    {numberOf(value)}
                  </text>
                )}
                {products(d, row).map(([from, to]) => (
                  <Product
                    key={from}
                    from={placeAt(d, { row: r, place: from }).x}
                    to={placeAt(d, { row: r, place: to }).x}
                    y={y}
                  />
                ))}
              </g>
            );
          })}
          {!review && !solved && d.targets.length > 1 && (
            <g
              class="pyramid__frame"
              style={shift(placeAt(d, { row: framed, place: 0 }))}
            >
              <Frame places={PLACES} />
            </g>
          )}
          {drawn.map((k) => {
            const block = blocks[k];
            if (!block) return null;
            const air = drag?.k === k;
            let cls = "pyramid__block";
            if (air) cls += " is-air";
            if (k === hinted) cls += " is-hinted";
            if (solved && spotOf(play, k)) cls += " is-solved";
            const wave = play.rows.flat().indexOf(k);
            return (
              <g
                key={k}
                class={cls}
                style={{
                  ...shift(air ? drag : blockAt(d, shown, k)),
                  "--i": String(wave),
                }}
              >
                <Block block={block} />
              </g>
            );
          })}
          {at && !drag && !review && (
            <rect
              class="pyramid__cursor"
              x={at.x - BLOCK_W / 2 - 0.02}
              y={at.y - BLOCK_H / 2 - 0.02}
              width={BLOCK_W + 0.04}
              height={BLOCK_H + 0.04}
              rx={0.18}
            />
          )}
        </svg>
      </div>
      <span class="sr-only" aria-live="polite">
        {blocks[cursor] && !drag && !review
          ? `${t(cursorRow === undefined ? "pyramid.home" : "pyramid.in", {
              b: labelOf(blocks[cursor]),
              i: String((cursorRow ?? 0) + 1),
            })} `
          : ""}
        {d.targets.length > 1 && !drag && !review && !solved
          ? `${t("pyramid.chosen", { i: String(play.active + 1) })} `
          : ""}
        {props.revealed || drag
          ? ""
          : d.targets
              .map((n, r) => {
                const value = valueOfRow(r);
                return t("pyramid.row", {
                  i: String(r + 1),
                  n: String(n),
                  v: value === null ? t("pyramid.none") : numberOf(value),
                });
              })
              .join(" ")}
      </span>
    </div>
  );
}
