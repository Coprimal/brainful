import type { RefObject, TargetedPointerEvent } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Drop as InkDrop,
  type Paper,
  problemOf,
} from "../../../core/types/ink-sim.ts";
import { plainOrder } from "../../../core/types/ink-solve.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { boardPoint, type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize, CELL_FLOOR, fitWidth, GRID_PAD } from "../../board/size";
import { prefersStill } from "../../help/script.ts";
import { addMessages, type Translate, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  change,
  chosenAfter,
  dropsOf,
  type Game,
  inkOf,
  nextHint,
  nextOpen,
  paperOf,
  placed,
  reviewSetup,
  type Setup,
  startOf,
  submissionOf,
  undo,
  whyNot,
  without,
} from "./logic.ts";
import { Drop, DropSign, Reach, Scene } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "ink.board":
      "Days Ago board. Arrow keys choose a cell. Space places the chosen drop there or takes a drop back. A digit chooses a drop by its days. Backspace undoes.",
    "ink.cell": "Row {row}, column {col}",
    "ink.on.wall": "wall",
    "ink.on.clean": "clean paper",
    "ink.on.spill": "clean paper, but your ink runs there",
    "ink.on.pale": "today's ink, no drop reaches it yet",
    "ink.on.covered": "today's ink, a drop reaches it",
    "ink.drop": "drop that fell {when}",
    "ink.day.0": "Today",
    "ink.day.1": "1 day ago",
    "ink.day.n": "{n} days ago",
    "ink.far.1": "1 cell",
    "ink.far.n": "{n} cells",
    "ink.drops": "Drops to place",
    "ink.pick.chosen": "Drop that fell {when}, chosen",
    "ink.pick.open": "Drop that fell {when}, not placed yet",
    "ink.pick.used":
      "Drop that fell {when}, placed in row {row}, column {col}. Press to take it back.",
    "ink.days": "Day shown",
    "ink.pull": "Pull to see earlier days",
    "ink.say.place":
      "This drop fell {when}: its ink went {far} each way. Tap the cell where it fell.",
    "ink.say.spill":
      "Ink runs onto clean paper, so that drop is in the wrong cell.",
    "ink.say.pale":
      "No drop reaches the ink that is still pale, so a drop is in the wrong cell.",
    "ink.say.past": "This is how your drops looked {when}.",
    "ink.no.wall": "A drop can't fall on a wall.",
    "ink.no.taken": "There is a drop in that cell already.",
    "ink.no.left": "All drops are placed. Tap one to take it back.",
    "ink.hint.move":
      "A drop was in the wrong cell. The hint moved it to the right one.",
    "ink.hint.take": "A drop was in the wrong cell. The hint took it back.",
  },
  vi: {
    "ink.board":
      "Bàn Mấy ngày trước. Phím mũi tên để chọn ô. Phím cách để đặt giọt đang chọn vào ô hoặc lấy lại một giọt. Phím số để chọn giọt theo số ngày. Backspace để hoàn tác.",
    "ink.cell": "Hàng {row}, cột {col}",
    "ink.on.wall": "tường",
    "ink.on.clean": "giấy sạch",
    "ink.on.spill": "giấy sạch nhưng bị mực loang tới",
    "ink.on.pale": "vệt mực hôm nay, chưa giọt nào loang tới",
    "ink.on.covered": "vệt mực hôm nay, đã có giọt loang tới",
    "ink.drop": "giọt rơi cách đây {n} ngày",
    "ink.day.0": "Hôm nay",
    "ink.day.1": "1 ngày trước",
    "ink.day.n": "{n} ngày trước",
    "ink.far.1": "1 ô",
    "ink.far.n": "{n} ô",
    "ink.drops": "Các giọt mực cần đặt",
    "ink.pick.chosen": "Giọt rơi cách đây {n} ngày, đang chọn",
    "ink.pick.open": "Giọt rơi cách đây {n} ngày, chưa đặt",
    "ink.pick.used":
      "Giọt rơi cách đây {n} ngày, đã đặt ở hàng {row}, cột {col}. Bấm để lấy lại.",
    "ink.days": "Ngày đang xem",
    "ink.pull": "Kéo để xem những ngày trước",
    "ink.say.place":
      "Giọt này rơi cách đây {n} ngày nên mực loang xa {n} ô. Hãy chạm vào ô nó đã rơi xuống.",
    "ink.say.spill": "Mực loang ra giấy sạch, vậy giọt đó đang ở sai ô.",
    "ink.say.pale":
      "Phần mực còn nhạt chưa có giọt nào loang tới, vậy có giọt đang ở sai ô.",
    "ink.say.past": "Cách đây {n} ngày, các giọt bạn đặt trông như thế này.",
    "ink.no.wall": "Giọt mực không rơi lên tường được.",
    "ink.no.taken": "Ô đó đã có một giọt rồi.",
    "ink.no.left": "Bạn đã đặt hết các giọt. Chạm vào một giọt để lấy lại.",
    "ink.hint.move": "Có một giọt ở sai ô. Gợi ý đã chuyển nó sang ô đúng.",
    "ink.hint.take": "Có một giọt ở sai ô. Gợi ý đã lấy nó ra.",
  },
});

/** One day, when the days play by themselves (ms). */
const DAY_MS = 550;
/** How long a solved board rests before its days play (ms). */
const REST_MS = 700;
/** A press that moves less than this (in cells) is a tap. */
const TAP = 0.18;
/** A finger would hide the drop it drags: it hangs over it by up to this. */
const LIFT = 0.8;

/** `n` days ago, for a sentence: the words, and the number alone. */
const ago = (t: Translate, n: number) => ({
  when: t(n > 1 ? "ink.day.n" : `ink.day.${n}`, { n: String(n) }),
  n: String(n),
  far: t(n > 1 ? "ink.far.n" : "ink.far.1", { n: String(n) }),
});

/** A press on drop `k`; `hold`: from the pointer to the middle of the drop. */
type Press = { k: number; from: Point; hold: Point; isOnLine: boolean };
/** A drop in the air, its middle in cell units. */
type Drag = { k: number; x: number; y: number };

export default function InkView(props: ViewProps) {
  const paper = useMemo(() => paperOf(props.level.data), [props.level.data]);
  return paper ? <InkBoard {...props} paper={paper} /> : null;
}

function InkBoard(props: ViewProps & { paper: Paper }) {
  const { paper, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey, paused } = props;
  const { w, h, cells, ages } = paper;
  const oldest = ages[0] as number;
  const t = useT();
  const review = mode === "review";
  const [game, setGame] = useState<Game>(() =>
    review
      ? { setup: reviewSetup(paper, submission), past: [] }
      : startOf(paper),
  );
  const gameRef = useRef(game);
  const [chosen, setChosen] = useState(review ? -1 : 0);
  const [shake, setShake] = useState(false);
  // How many days before today the picture shows: as the slider stands, or
  // while the days play by themselves.
  const [pulled, setPulled] = useState(0);
  const [playing, play] = useReplay(DAY_MS, revealed ? oldest : 0);
  const shownAgo = playing || pulled;
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const { setup } = game;
  const isOver = () =>
    review ||
    problemOf(paper, dropsOf(paper, gameRef.current.setup)) === undefined;

  const show = (next: Game) => {
    const before = gameRef.current.setup;
    gameRef.current = next;
    setGame(next);
    setChosen((k) => chosenAfter(paper, before, next.setup, k));
    setPulled(0);
  };
  /** One step to undo; handed in as soon as all drops fit. */
  const go = (to: Setup) => {
    const next = change(gameRef.current, to);
    if (next === gameRef.current || isOver()) return;
    show(next);
    if (isOver() && !onSubmit(submissionOf(paper, to)).ok) setShake(true);
  };
  const undoOne = () => {
    if (!isOver()) show(undo(gameRef.current));
  };
  const dropPress = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };

  // A toast that still stands is not shown twice.
  const said = useRef({ text: "", at: 0 });
  const say = (text: string) => {
    const now = performance.now();
    if (text === said.current.text && now - said.current.at < 3000) return;
    said.current = { text, at: now };
    toast(text);
  };

  /** Drop `k` falls on `cell`, or a toast says why it can't. */
  const place = (k: number, cell: number) => {
    const now = gameRef.current.setup;
    const why = whyNot(paper, now, k, cell);
    if (why) say(t(`ink.no.${why}`));
    else go(placed(paper, now, k, cell));
  };
  const tapCell = (cell: number) => {
    if (isOver()) return;
    const now = gameRef.current.setup;
    const there = now.indexOf(cell);
    if (there >= 0) go(without(now, there));
    else if (chosen >= 0) place(chosen, cell);
    else say(t("ink.no.left"));
  };
  /** On the line of days: chooses a drop; one that is placed comes back. */
  const pick = (k: number) => {
    if (isOver()) return;
    const now = gameRef.current.setup;
    if (now[k] === null) setChosen(k);
    else go(without(now, k));
  };

  // ---- the shell ----

  // Solved or shown: the solution lies there; admin's plays its days over and
  // over.
  useEffect(() => {
    if (!review) return;
    dropPress();
    show({ setup: reviewSetup(paper, submission), past: [] });
    if (revealed) play(oldest);
  }, [review, paper, submission, revealed]); // eslint-disable-line

  // The player's own drops play their days once.
  const isPlayed = useRef(false);
  useEffect(() => {
    if (!review) isPlayed.current = false;
    if (!review || revealed || paused || isPlayed.current || prefersStill())
      return;
    const timer = setTimeout(() => {
      // Not into the slider when that was quicker.
      if (!isPlayed.current) play(oldest);
      isPlayed.current = true;
    }, REST_MS);
    return () => clearTimeout(timer);
  }, [review, revealed, paused]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    dropPress();
    show(startOf(paper));
    setChosen(0);
    play(0);
    setShake(false);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undoOne();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press sets one drop right. The solution is looked for once.
  const order = useRef<readonly InkDrop[] | undefined>(undefined);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (isOver()) return;
    order.current ??= plainOrder(paper)?.drops ?? [];
    const hint = nextHint(paper, gameRef.current.setup, order.current);
    if (!hint) return;
    dropPress();
    go(hint.setup);
    if (hint.kind !== "place") toast(t(`ink.hint.${hint.kind}`));
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && game.past.length > 0);
  }, [game, review, onCanUndo]);

  // ---- dragging ----

  const cellAt = ({ x, y }: Point) =>
    x >= 0 && y >= 0 && x < w && y < h ? Math.floor(y) * w + Math.floor(x) : -1;

  const track = (p: Point, kind: string) => {
    const now = press.current;
    if (!now || isOver()) return;
    const { k, from, hold } = now;
    const far = Math.hypot(p.x - from.x, p.y - from.y);
    const before = dragRef.current;
    if (!before && far < TAP) return;
    // It rises as the finger goes, so a finger that only slips stays put.
    const lift = kind === "mouse" ? 0 : Math.min(LIFT, far);
    const next = { k, x: p.x + hold.x, y: p.y + hold.y - lift };
    dragRef.current = next;
    setDrag(next);
    if (!before && setup[k] === null) setChosen(k);
    if (before && cellAt(before) !== cellAt(next)) tick(kind);
  };
  /** Lets go of a drop: true when one was in the air. */
  const release = () => {
    const held = dragRef.current;
    const isOnLine = press.current?.isOnLine;
    dropPress();
    if (!held) return false;
    const cell = cellAt(held);
    if (cell >= 0) place(held.k, cell);
    // Off the paper: back to the line of days.
    else if (!isOnLine) go(without(gameRef.current.setup, held.k));
    return true;
  };

  const focusCell = (x: number, y: number) =>
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });

  // A tap is a press and a release on the same cell.
  const tapped = useRef(-1);
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c, _kind, p) => {
      // The arrows go on from here.
      focusCell(c.x, c.y);
      const cell = c.y * w + c.x;
      tapped.current = cell;
      const k = gameRef.current.setup.indexOf(cell);
      const hold = { x: c.x + 0.5 - p.x, y: c.y + 0.5 - p.y };
      press.current = k < 0 ? null : { k, from: p, hold, isOnLine: false };
    },
    onEnter: (_c, kind, p) => {
      if (!press.current) tapped.current = -1;
      track(p, kind);
    },
    onTrack: (p, kind) => {
      // Off the paper there is no cell to enter, and it is no tap either.
      if (!press.current && cellAt(p) !== tapped.current) tapped.current = -1;
      track(p, kind);
    },
    onUp: () => {
      const cell = tapped.current;
      if (!release() && cell >= 0) tapCell(cell);
    },
  });

  /** The same drag, from a drop on the line of days onto the paper. */
  const wasDragged = useRef(false);
  const pointOf = (e: PointerEvent) => {
    const rect = rootRef.current?.getBoundingClientRect();
    return rect && boardPoint(rect, { x: e.clientX, y: e.clientY }, w, h);
  };
  const dragFromLine = (k: number) => ({
    onPointerDown: (e: TargetedPointerEvent<HTMLButtonElement>) => {
      wasDragged.current = false;
      const from = pointOf(e);
      if (!from || !e.isPrimary || e.button !== 0 || isOver()) return;
      press.current = { k, from, hold: { x: 0, y: 0 }, isOnLine: true };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current?.isOnLine && pointOf(e);
      if (p) track(p, e.pointerType);
    },
    onPointerUp: () => {
      wasDragged.current = release();
    },
    onPointerCancel: dropPress,
    onClick: (e: MouseEvent) => {
      const isByKey = e.detail === 0;
      if (!isByKey) {
        // Space now places the drop, it does not press this button again.
        const root = rootRef.current;
        root?.removeAttribute("data-kbd");
        focusCell(keys.focus.x, keys.focus.y);
        if (wasDragged.current) return;
      }
      pick(k);
    },
  });

  // ---- keys ----

  const { covered, spill, missing } = useMemo(
    () => inkOf(paper, setup),
    [paper, setup],
  );
  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const cell = y * w + x;
      const k = setup.indexOf(cell);
      const on =
        cells[cell] === "#"
          ? "wall"
          : cells[cell] === "o"
            ? covered.has(cell)
              ? "covered"
              : "pale"
            : covered.has(cell)
              ? "spill"
              : "clean";
      return [
        t("ink.cell", { row: String(y + 1), col: String(x + 1) }),
        t(`ink.on.${on}`),
        ...(k < 0 ? [] : [t("ink.drop", ago(t, ages[k] as number))]),
      ].join(", ");
    },
    onActivate: (c) => tapCell(c.y * w + c.x),
    onUndo: undoOne,
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    const age = Number(e.key);
    if (ages.includes(age)) {
      const k = nextOpen(paper, setup, chosen + 1, age);
      if (k >= 0) setChosen(k);
      e.preventDefault();
    } else keys.onKeyDown(e);
  };

  // ---- the picture ----

  const shownSetup = drag ? without(setup, drag.k) : setup;
  const target = drag ? cellAt(drag) : -1;
  const isFree = drag !== null && !whyNot(paper, setup, drag.k, target);

  /** What to do now, or what does not fit yet. */
  const words = () => {
    if (review) return "";
    if (pulled > 0) return t("ink.say.past", ago(t, pulled));
    if (spill.length > 0) return t("ink.say.spill");
    if (chosen >= 0) {
      const age = ages[chosen] as number;
      // In the room of the largest, so that they compare and nothing moves.
      const side = 2 * oldest + 1;
      const from = age - oldest;
      return (
        <>
          <svg
            class="ink-view__reach"
            viewBox={`${from} ${from} ${side} ${side}`}
            aria-hidden="true"
          >
            <Reach age={age} />
          </svg>
          <span>{t("ink.say.place", ago(t, age))}</span>
        </>
      );
    }
    return missing.length > 0 ? t("ink.say.pale") : "";
  };

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  // As wide as its Grid at any time, also when that follows the room
  const boardW = fitWidth(
    Math.round((w + 2 * GRID_PAD) * cell),
    CELL_FLOOR * w,
    (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD),
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "ink-view anim-shake" : "ink-view"}
      data-review={review ? "" : undefined}
      style={{ "--ink-board-w": boardW, "--ink-slots": oldest + 1 }}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div class="ink-view__board">
        <Grid
          w={w}
          h={h}
          label={t("ink.board")}
          rootRef={rootRef}
          cellProps={
            review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
          }
          over={
            <>
              {/* The Grid's own mark lies under the ink */}
              <CellMark class="ink-mark" {...keys.focus} />
              {isFree && (
                <CellMark
                  class="ink-target"
                  x={target % w}
                  y={Math.floor(target / w)}
                />
              )}
              {drag && (
                <g transform={`translate(${drag.x} ${drag.y}) scale(1.15)`}>
                  <Drop age={ages[drag.k] as number} />
                </g>
              )}
            </>
          }
        >
          <Scene paper={paper} setup={shownSetup} ago={shownAgo} />
        </Grid>
      </div>
      <p class="ink-view__say" dir="auto" role="status">
        {words()}
      </p>
      <div class="ink-days" style={{ "--ink-slot": `${100 / (oldest + 1)}%` }}>
        {/* biome-ignore lint/a11y/useSemanticElements: no form, only a name for the buttons */}
        <div class="ink-days__drops" role="group" aria-label={t("ink.drops")}>
          {Array.from({ length: oldest }, (_, i) => (
            <div key={i} class="ink-days__day">
              {ages.flatMap((age, k) => {
                if (age !== oldest - i) return [];
                const cell = setup[k] ?? null;
                const is =
                  cell !== null || drag?.k === k
                    ? "used"
                    : k === chosen
                      ? "chosen"
                      : "open";
                return (
                  <button
                    key={k}
                    type="button"
                    class={`ink-pick is-${is}`}
                    disabled={review}
                    aria-label={t(`ink.pick.${is}`, {
                      ...ago(t, age),
                      row: String(Math.floor((cell ?? 0) / w) + 1),
                      col: String(((cell ?? 0) % w) + 1),
                    })}
                    {...dragFromLine(k)}
                  >
                    <DropSign
                      age={age}
                      kind={is === "used" ? "used" : undefined}
                    />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <Days
          oldest={oldest}
          ago={shownAgo}
          back={playing > 0 ? 0 : shownAgo}
          isOff={revealed}
          onPull={(to) => {
            // After the win: the days need not play by themselves too.
            if (review) isPlayed.current = true;
            play(0);
            setPulled(to);
          }}
        />
      </div>
    </div>
  );
}

const CellMark = (props: { class: string; x: number; y: number }) => (
  <rect
    class={props.class}
    x={props.x + 0.06}
    y={props.y + 0.06}
    width={0.88}
    height={0.88}
    rx={0.14}
  />
);

/**
 * The days from the oldest drop to today, and a knob on the day the picture
 * shows. It may be pulled anywhere, and never changes the answer.
 */
function Days({
  oldest,
  ago: shown,
  back,
  isOff,
  onPull,
}: {
  oldest: number;
  ago: number;
  /** Where a press that was none goes back to: today, when the days play. */
  back: number;
  isOff: boolean;
  onPull(ago: number): void;
}) {
  const t = useT();
  // Where the pointer holds the knob, in days from the first one.
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? oldest - shown;
  const pull = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const day = ((e.clientX - left) / width) * (oldest + 1) - 0.5;
    const to = Math.min(oldest, Math.max(0, day));
    setHeld(to);
    onPull(oldest - Math.round(to));
  };
  const letGo = () => setHeld(null);
  const before = useRef(back);
  return (
    <div
      class="ink-line"
      role="slider"
      tabIndex={isOff ? -1 : 0}
      aria-label={t("ink.days")}
      aria-disabled={isOff}
      aria-valuemin={0}
      aria-valuemax={oldest}
      aria-valuenow={oldest - shown}
      aria-valuetext={ago(t, shown).when}
      data-held={held === null ? undefined : ""}
      onPointerDown={(e) => {
        if (isOff || !e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        before.current = back;
        pull(e);
      }}
      onPointerMove={(e) => {
        if (held !== null) pull(e);
      }}
      onPointerUp={letGo}
      onPointerCancel={() => {
        // The finger scrolled the page: it did not mean the knob.
        if (held !== null) onPull(before.current);
        letGo();
      }}
      onKeyDown={(e) => {
        if (isOff || e.altKey || e.ctrlKey || e.metaKey) return;
        const to = {
          ArrowLeft: shown + 1,
          ArrowDown: shown + 1,
          ArrowRight: shown - 1,
          ArrowUp: shown - 1,
          Home: oldest,
          End: 0,
        }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        onPull(Math.min(oldest, Math.max(0, to)));
      }}
    >
      <span class="ink-line__rail">
        <span
          class="ink-line__run"
          style={{ transform: `scaleX(${at / oldest})` }}
        />
      </span>
      <span
        class="ink-line__at"
        style={{ transform: `translateX(${100 * at}%)` }}
      >
        <span
          class="ink-line__knob"
          data-tip={isOff ? undefined : t("ink.pull")}
          style={{ "--ink-part": at / oldest }}
        />
      </span>
      {Array.from({ length: oldest + 1 }, (_, i) => (
        <span
          key={i}
          class={
            i === oldest - shown ? "ink-line__day is-shown" : "ink-line__day"
          }
        >
          {ago(t, oldest - i).when}
        </span>
      ))}
    </div>
  );
}
