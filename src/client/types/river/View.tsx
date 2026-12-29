import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { CELL_FLOOR, CELL_MAX, fitWidth, GRID_PAD } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  arrowAt,
  board,
  boatAt,
  go,
  isAcross,
  type Kind,
  layoutOf,
  leftBehind,
  nextHint,
  type Play,
  type Point,
  picturesOf,
  placeOf,
  type RiverData,
  reviewPlay,
  type Scene,
  scenesOf,
  seatX,
  startOf,
  submissionOf,
  targetAt,
  turnOf,
} from "./logic.ts";
import { Arrow, Hull, Land, Seats, WHO_BOX, Who } from "./Shapes.tsx";
import { useWide } from "./wide.ts";
import "./view.css";

addMessages({
  en: {
    "river.board":
      "River board. A digit gets someone in or out of the boat, the arrow keys row it over; Backspace undoes.",
    "river.pairs": "Keep apart:",
    "river.near": "The boat is at the near bank.",
    "river.far": "The boat is at the far bank.",
    "river.aboard": "In the boat: {who}.",
    "river.across": "Across: {who}.",
    "river.nobody": "nobody",
    "river.unsafe": "The {a} and the {b} can't be left without a rower.",
    "river.no-rower": "Nobody in the boat can row.",
    "river.full": "The boat is full.",
    "river.not-here": "The boat is at the other bank.",
    "river.too-long": "Too many trips. Undo or start over.",
    "river.man": "man",
    "river.woman": "woman",
    "river.child": "child",
    "river.wolf": "wolf",
    "river.dog": "dog",
    "river.cat": "cat",
    "river.goat": "goat",
    "river.cabbage": "cabbage",
  },
  vi: {
    "river.board":
      "Bàn Qua sông. Phím số để lên hoặc xuống thuyền, phím mũi tên để chèo sang; Backspace để hoàn tác.",
    "river.pairs": "Không để riêng:",
    "river.near": "Thuyền ở bờ bên này.",
    "river.far": "Thuyền ở bờ bên kia.",
    "river.aboard": "Trên thuyền: {who}.",
    "river.across": "Đã sang: {who}.",
    "river.nobody": "không có ai",
    "river.unsafe": "Không thể để {a} và {b} ở lại khi vắng người chèo.",
    "river.no-rower": "Trên thuyền không có ai biết chèo.",
    "river.full": "Thuyền đã đầy.",
    "river.not-here": "Thuyền đang ở bờ bên kia.",
    "river.too-long": "Quá nhiều chuyến rồi. Hãy hoàn tác hoặc làm lại.",
    "river.man": "chú",
    "river.woman": "cô",
    "river.child": "em bé",
    "river.wolf": "sói",
    "river.dog": "chó",
    "river.cat": "mèo",
    "river.goat": "dê",
    "river.cabbage": "bắp cải",
  },
});

/** One picture of a trip, and of admin's solution (ms). */
const TRIP_MS = 420;
const SOLUTION_MS = 620;

/** A step that was refused: who shakes, and whether they are a pair that
 * can't stay. `id` tells two in a row apart. */
type Refused = { id: number; who: readonly Kind[]; pair: boolean };

export default function RiverView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as RiverData;
  const t = useT();
  const review = mode === "review";
  const layout = layoutOf(d, useWide());
  const [play, setPlay] = useState<Play>(() =>
    review ? reviewPlay(d, props.submission) : startOf(d),
  );
  const playRef = useRef(play);
  /** The boards before each step, for undo. */
  const [past, setPast] = useState<readonly Play[]>([]);
  const pastRef = useRef(past);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [solved, setSolved] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  /** The pictures on the way to the board as it is, held back one by one. */
  const [way, setWay] = useState<readonly Scene[]>([]);
  const [left, replay] = useReplay(
    props.revealed ? SOLUTION_MS : TRIP_MS,
    props.revealed ? way.length : 0,
  );

  /** The picture on screen. */
  const scene = way[way.length - left] ?? play;

  const over = () => review || isAcross(d, playRef.current);

  const show = (next: Play) => {
    playRef.current = next;
    setPlay(next);
    setRefused(null);
  };
  const remember = (next: readonly Play[]) => {
    pastRef.current = next;
    setPast(next);
  };
  const lead = (next: readonly Scene[]) => {
    setWay(next);
    replay(next.length);
  };
  const refuse = (who: readonly Kind[], pair = false) =>
    setRefused((last) => ({ id: (last?.id ?? 0) + 1, who, pair }));

  /** Shows a step that Undo takes back, after the pictures of its trip; hands
   * the trips in once everyone is across. */
  const step = (next: Play) => {
    const now = playRef.current;
    const trip = next.trips[now.trips.length];
    remember([...pastRef.current, now]);
    show(next);
    // The last picture is the board as it is now.
    lead(trip ? picturesOf(d, now, trip).slice(0, -1) : []);
    const done = submissionOf(d, next);
    if (done && onSubmit(done).ok) setSolved(true);
  };
  /** While a hint still shows the boat on the other side, input only skips to
   * the board as it is. */
  const behind = () => {
    if (scene.at.boat === play.at.boat) return false;
    replay(0);
    return true;
  };
  const press = (k: Kind) => {
    if (over() || behind()) return;
    const next = board(d, playRef.current, k);
    if (typeof next !== "string") return step(next);
    replay(0);
    refuse([k]);
    toast(t(`river.${next}`));
  };
  const row = () => {
    if (over() || behind()) return;
    const now = playRef.current;
    const next = go(d, now);
    if (typeof next !== "string") return step(next);
    replay(0);
    const pair = next === "unsafe" ? leftBehind(d, now) : null;
    if (pair) {
      refuse(pair, true);
      const [a, b] = pair;
      toast(t("river.unsafe", { a: t(`river.${a}`), b: t(`river.${b}`) }));
    } else if (next === "too-long") toast(t("river.too-long"));
    else {
      // Nobody in the boat can row (or it is empty): the ones who can, shake.
      refuse(d.rowers);
      toast(t("river.no-rower"));
    }
  };
  const undo = () => {
    const last = pastRef.current.at(-1);
    if (over() || !last) return;
    replay(0);
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows everyone across with no input; admin's solution rows all the
  // trips, over and over.
  useEffect(() => {
    if (!review) return;
    // A board just solved goes on with its last trip.
    const mine = submissionOf(d, playRef.current);
    if (
      !props.revealed &&
      JSON.stringify(mine) === JSON.stringify(props.submission)
    )
      return;
    const full = reviewPlay(d, props.submission);
    show(full);
    lead(props.revealed ? scenesOf(d, full.trips).slice(0, -1) : []);
  }, [review, d, props.submission, props.revealed]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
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

  // Each Hint press makes the next trip of a shortest way from here.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (over()) return;
    const next = nextHint(d, playRef.current);
    if (next) step(next);
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  useBoardPointer(rootRef, {
    cols: layout.w,
    rows: layout.h,
    enabled: !review,
    onDown: (_c, _kind, p) => {
      const target = targetAt(layout, playRef.current, p);
      if (target === "go") row();
      else if (target) press(target);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const used = () => {
      e.preventDefault();
      // Enter belongs to whatever has the focus, so the board takes it.
      boardRef.current?.focus({ preventScroll: true });
    };
    const who = d.who[Number(e.key) - 1];
    if (e.key === "Backspace") {
      used();
      undo();
    } else if (who) {
      used();
      if (!e.repeat) press(who);
    } else if (e.key === "Enter" || e.key === " ") {
      used();
      if (!e.repeat) row();
    } else if (e.key.startsWith("Arrow")) {
      used();
      // Right and up are ahead, left and down the way back, in both layouts.
      const ahead = e.key === "ArrowRight" || e.key === "ArrowUp";
      if (!e.repeat && ahead === !playRef.current.at.boat) row();
    }
  };

  const [bw, bh] = [layout.w + 2 * GRID_PAD, layout.h + 2 * GRID_PAD];
  // A finger takes someone by a seat's width, the narrowest target here.
  const seat = seatX(d, 1) - seatX(d, 0);
  const boardW = fitWidth(
    Math.round(bw * (CELL_MAX + 8)),
    Math.ceil((CELL_FLOOR / seat) * bw),
    bw / bh,
  );
  const shift = (p: Point) => ({ transform: `translate(${p.x}px, ${p.y}px)` });
  const boat = shift(boatAt(layout, scene.at.boat));
  // Two animations that look the same, so that the next one starts afresh.
  const again = refused ? ` is-again-${refused.id % 2}` : "";
  const nudge = refused?.pair ? `river__nudge${again}` : "river__nudge";
  const names = (list: readonly Kind[]) =>
    list.map((k) => t(`river.${k}`)).join(", ") || t("river.nobody");
  // How far the boat sets out before it turns back.
  const out = scene.at.boat ? -0.45 : 0.45;
  const ready = scene.aboard.some((k) => d.rowers.includes(k));

  return (
    <div
      class="river"
      style={{
        "--river-w": boardW,
        "--river-out": layout.wide ? `${out}px, 0px` : `0px, ${-out}px`,
      }}
    >
      <div
        ref={boardRef}
        class="river__board"
        data-fit=""
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("river.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          ref={rootRef}
          class="bf-grid river__svg"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${bw} ${bh}`}
          style={{ aspectRatio: `${bw} / ${bh}` }}
          data-state={review ? "review" : "play"}
          aria-hidden="true"
        >
          <Land l={layout} />
          {!over() && (
            <g
              class={ready ? "river__go is-ready" : "river__go"}
              style={shift(arrowAt(layout, scene.at.boat))}
            >
              <g
                class="river__turn"
                style={{
                  transform: `rotate(${turnOf(layout, scene.at.boat)}deg)`,
                }}
              >
                <Arrow />
              </g>
            </g>
          )}
          <g class="river__glide" style={boat}>
            <g class={nudge}>
              <Seats d={d} taken={scene.aboard.length} />
            </g>
          </g>
          {d.who.map((k, i) => {
            const aboard = scene.aboard.includes(k);
            const hit = refused?.who.includes(k) ?? false;
            let cls = "river__who";
            // The pair that can't stay is all that counts on its bank.
            if (refused?.pair) {
              if (hit) cls += " is-broken";
              else if (!aboard) cls += " is-aside";
            }
            if (solved) cls += " is-solved";
            const inner = aboard ? nudge : hit ? `river__shake${again}` : "";
            return (
              <g
                key={k}
                class={`river__glide ${cls}`}
                style={{
                  ...shift(placeOf(layout, scene, k)),
                  "--i": String(i),
                }}
              >
                <g class={inner}>
                  <circle class="river__ring" r={0.46} />
                  <g class="river__pop">
                    <Who kind={k} rower={d.rowers.includes(k)} />
                  </g>
                  {!review && !aboard && (
                    <text class="river__key" x={-0.42} y={-0.26}>
                      {i + 1}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
          <g class="river__glide" style={boat}>
            <g class={nudge}>
              <Hull d={d} />
            </g>
          </g>
        </svg>
      </div>
      {d.unsafe.length > 0 && (
        <div class="river__pairs" dir="auto">
          <span>{t("river.pairs")}</span>
          <ul>
            {d.unsafe.map((pair) => (
              <li
                key={pair.join()}
                class={
                  refused?.pair && pair.every((k) => refused.who.includes(k))
                    ? "river__pair is-broken"
                    : "river__pair"
                }
              >
                {pair.map((k) => (
                  <svg key={k} viewBox={WHO_BOX} aria-hidden="true">
                    <Who kind={k} />
                  </svg>
                ))}
                <span class="sr-only">{names(pair)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <span class="sr-only" aria-live="polite">
        {props.revealed
          ? ""
          : [
              t(play.at.boat ? "river.far" : "river.near"),
              t("river.aboard", { who: names(play.aboard) }),
              t("river.across", {
                who: names(d.who.filter((_, i) => play.at.far & (1 << i))),
              }),
            ].join(" ")}
      </span>
    </div>
  );
}
