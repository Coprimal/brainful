import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type End,
  type Hop,
  isFree,
  parseYard,
  type Run,
  type Yard,
} from "../../../core/types/bounce-sim.ts";
import { useCheer } from "../../board/Cheer";
import { IsoBoard } from "../../board/IsoBoard";
import { GemPlaces } from "../../board/RoomPieces";
import { target } from "../../board/steps.ts";
import { prefersStill } from "../../help/script.ts";
import { addMessages, useT } from "../../i18n";
import { usePrefs } from "../../store/prefs.ts";
import { Button } from "../../ui/Button";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import { type Leap, leapOf, lengthOf, momentOf, pointAt } from "./flight.ts";
import {
  drawnHops,
  nextHint,
  reviewSetup,
  runOf,
  type Setup,
  springsOf,
  stillTrue,
  submissionOf,
  tapped,
  without,
} from "./logic.ts";
import { Aim, cellOf, itemsOf, SpringSign, topOf, Way } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "bounce.board":
      "Bounce board. Arrow keys choose a cell, Space places a spring or turns it, Backspace takes it away, Enter lets the ball go.",
    "bounce.go": "Let go",
    "bounce.halt": "Stop",
    "bounce.left": "Springs left: {n} of {all}",
    "bounce.gems": "Gems touched: {n} of {all}",
    "bounce.at": "Row {row}, column {col}, height {z}.",
    "bounce.U": "Spring to the back.",
    "bounce.R": "Spring to the right.",
    "bounce.D": "Spring to the front.",
    "bounce.L": "Spring to the left.",
    "bounce.taken": "No spring fits here.",
    "bounce.onGem": "A spring can stand on a gem's cell too.",
    "bounce.stop": "The ball ran out of bounce.",
    "bounce.wall": "The next block is too high for the ball.",
    "bounce.off": "The ball fell off the board.",
    "bounce.short": "In the basket, but a gem is still left.",
    "bounce.loop": "The ball would go round like this for ever.",
  },
  vi: {
    "bounce.board":
      "Bàn Bóng nảy. Phím mũi tên để chọn ô, Space để đặt hoặc xoay lò xo, Backspace để bỏ, Enter để thả bóng.",
    "bounce.go": "Thả bóng",
    "bounce.halt": "Dừng",
    "bounce.left": "Còn {n} trên {all} lò xo",
    "bounce.gems": "Đã chạm {n} trên {all} viên ngọc",
    "bounce.at": "Hàng {row}, cột {col}, cao {z}.",
    "bounce.U": "Lò xo hướng ra sau.",
    "bounce.R": "Lò xo hướng sang phải.",
    "bounce.D": "Lò xo hướng ra trước.",
    "bounce.L": "Lò xo hướng sang trái.",
    "bounce.taken": "Không đặt lò xo ở đây được.",
    "bounce.onGem": "Ô có ngọc cũng đặt được lò xo.",
    "bounce.stop": "Bóng hết đà nảy rồi.",
    "bounce.wall": "Khối kế tiếp quá cao, bóng không qua được.",
    "bounce.off": "Bóng rơi khỏi bàn rồi.",
    "bounce.short": "Vào giỏ rồi nhưng vẫn còn sót ngọc.",
    "bounce.loop": "Bóng sẽ cứ nảy vòng như vậy mãi.",
  },
});

/** After a miss the ball lies there for a moment before it goes back. */
const REST_MS = 900;
/** The rest between two runs of the shown solution. */
const AGAIN_MS = 1600;

/** A ball in the air: its springs, its whole run, how long it has been flying. */
type Flight = { setup: Setup; run: Run; leaps: Leap[]; ms: number };
/** What is drawn of a run that is over: `end` while all of it still holds. */
type Drawn = { hops: Hop[]; end: End | null };

const NOTHING: Drawn = { hops: [], end: null };

export default function BounceView(props: ViewProps) {
  const yard = useMemo(() => parseYard(props.level.data), [props.level.data]);
  return yard ? <BounceBoard {...props} yard={yard} /> : null;
}

function BounceBoard(props: ViewProps & { yard: Yard }) {
  const { yard, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey, onHintIdle, paused } = props;
  const { w, h, start, gems } = yard;
  const t = useT();
  const review = mode === "review";
  const [setup, setSetup] = useState<Setup>(() =>
    review ? reviewSetup(yard, submission) : [],
  );
  const now = useRef(setup);
  const history = useRef<Setup[]>([]);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [drawn, setDrawn] = useState<Drawn>(NOTHING);
  // The cell the keys are on, or a hint has just set; `isShown`: marked.
  const [cursor, setCursor] = useState({ cell: start, isShown: false });
  const [isIn, setIsIn] = useState(false);
  const cheer = useCheer(isIn, 0);
  const { hideWays } = usePrefs();

  const show = (next: Setup) => {
    now.current = next;
    setSetup(next);
    setFlight(null);
    // The way drawn before still holds up to the first change.
    const run = runOf(yard, next);
    const flown = flight && hopsSoFar;
    setDrawn((d) => {
      const hops = stillTrue(flown ?? d.hops, run);
      const isAll = hops.length === run.hops.length && run.end === d.end;
      return { hops, end: isAll ? d.end : null };
    });
  };

  /** A change of the springs, as one step to undo. */
  const place = (next: Setup) => {
    if (review || isIn || next === now.current) return;
    history.current.push(now.current);
    show(next);
  };

  // ---- the run ----

  const land = (of: Setup, run: Run) => {
    // The springs have changed in the moment since: it was another try.
    if (of !== now.current) return;
    setDrawn({ hops: run.hops, end: run.end });
    if (run.end !== "in" || review) return;
    setIsIn(true);
    onSubmit(submissionOf(yard, of));
  };
  const letGo = () => {
    if (isIn) return;
    const run = runOf(yard, now.current);
    setCursor((c) => ({ ...c, isShown: false }));
    if (prefersStill()) {
      land(now.current, run);
      return;
    }
    const springs = springsOf(now.current);
    setDrawn(NOTHING);
    setFlight({
      setup: now.current,
      run,
      leaps: run.hops.map((hop) => leapOf(yard, springs, hop)),
      ms: 0,
    });
  };
  const goOrHalt = () => {
    if (review) return;
    if (flight && !isResting) {
      // What it has shown so far stays.
      setDrawn({ hops: flight.run.hops.slice(0, moment?.i ?? 0), end: null });
      setFlight(null);
    } else letGo();
  };

  const isFlying = flight !== null;
  useEffect(() => {
    // Behind a dialog nobody would see it: it hangs in the air until then.
    if (!isFlying || paused) return;
    let before = performance.now();
    let id = requestAnimationFrame(function frame(at) {
      // After a hidden tab it goes on, it does not catch up.
      const by = Math.min(64, Math.max(0, at - before));
      before = at;
      setFlight((f) => f && { ...f, ms: f.ms + by });
      id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [isFlying, paused]);

  const moment = flight && momentOf(flight.leaps, flight.ms);
  const isResting = moment?.isOver ?? false;
  const isRested =
    flight !== null &&
    flight.ms >
      lengthOf(flight.leaps) +
        (review ? AGAIN_MS : flight.run.end === "in" ? 0 : REST_MS);
  useEffect(() => {
    if (flight && isResting) land(flight.setup, flight.run);
  }, [isResting]); // eslint-disable-line
  useEffect(() => {
    if (!isRested) return;
    if (review && revealed) letGo();
    else setFlight(null);
  }, [isRested]); // eslint-disable-line

  // Review shows the ball in the basket and its way; admin's solution runs,
  // over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewSetup(yard, submission);
    now.current = past;
    setSetup(past);
    setFlight(null);
    const run = runOf(yard, past);
    setDrawn({ hops: run.hops, end: run.end });
    if (revealed) letGo();
  }, [review, yard, submission, revealed]); // eslint-disable-line

  // ---- the shell's buttons ----

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    history.current = [];
    setIsIn(false);
    show([]);
    setDrawn(NOTHING);
    setCursor({ cell: start, isShown: false });
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    const before = review || isIn ? undefined : history.current.pop();
    if (before) show(before);
  }, [undoKey]); // eslint-disable-line

  // Each Hint press sets one spring; once all are right it lets the ball go.
  const works = useMemo(() => runOf(yard, setup).end === "in", [yard, setup]);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || isIn) return;
    const hint = nextHint(yard, now.current);
    if (hint) {
      place(hint.setup);
      setCursor({ cell: hint.cell, isShown: true });
    } else if (!flight) letGo();
  }, [hintKey]); // eslint-disable-line
  useEffect(
    () => onHintIdle(!review && works && isFlying),
    [works, isFlying, review],
  ); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [setup, review, onCanUndo]);

  // ---- input ----

  const tap = (cell: number, isShown: boolean) => {
    if (review || isIn || cell < 0) return;
    setCursor({ cell, isShown });
    if (isFree(yard, cell)) place(tapped(yard, now.current, cell));
    else toast(t("bounce.taken"));
  };

  // ---- the picture ----

  const hopsSoFar =
    flight && moment
      ? flight.run.hops.slice(0, moment.isOver ? undefined : moment.i)
      : drawnHops(drawn.hops, runOf(yard, setup));
  const isShownIn = review && !flight;
  const isDone = isShownIn || isIn || (isResting && flight?.run.end === "in");
  const touched = flight || isDone ? hopsSoFar.map(({ to }) => to) : [];
  const taken = gems.filter((gem) => touched.includes(gem));
  const leap = flight && moment ? flight.leaps[moment.i] : undefined;
  const isBasket = isDone || (isResting && flight?.run.end === "short");
  const ball = leap && moment ? pointAt(leap, moment.t) : undefined;
  const end = flight ? (isResting ? flight.run.end : null) : drawn.end;
  const left = yard.springs - setup.length;
  const spring = setup.find((s) => s.cell === cursor.cell);

  return (
    <div class="bounce">
      <IsoBoard
        w={w}
        h={h}
        top={topOf(yard)}
        items={itemsOf(yard, setup, { ball: isBasket ? null : ball, taken })}
        name={t("bounce.board")}
        resetKey={resetKey}
        say={[
          t("bounce.at", {
            row: String(Math.floor(cursor.cell / w) + 1),
            col: String((cursor.cell % w) + 1),
            z: String(yard.ground[cursor.cell]),
          }),
          spring ? t(`bounce.${spring.dir}`) : "",
          t("bounce.left", { n: String(left), all: String(yard.springs) }),
        ].join(" ")}
        review={review}
        mark={cursor.isShown && !review ? `cell ${cursor.cell}` : undefined}
        corner={
          gems.length > 0 && (
            <GemPlaces
              taken={taken.length}
              total={gems.length}
              label={t("bounce.gems", {
                n: String(taken.length),
                all: String(gems.length),
              })}
            />
          )
        }
        over={(view) =>
          hideWays ? (
            !flight && !isIn && !review && <Aim yard={yard} view={view} />
          ) : (
            <Way
              yard={yard}
              setup={setup}
              hops={hopsSoFar}
              end={end}
              view={view}
            />
          )
        }
        hides="ways"
        isCheering={cheer === "now"}
        hasCursor
        onTap={(id) => {
          if (id === "start") letGo();
          else tap(id === "basket" ? yard.flag : cellOf(id), false);
        }}
        onBack={(id) => place(without(now.current, cellOf(id)))}
        onStep={(dir) =>
          setCursor((c) => {
            const to = target(w, h, c.cell, dir);
            return {
              cell: c.isShown && to >= 0 ? to : c.cell,
              isShown: true,
            };
          })
        }
        onKey={(e) => {
          if (e.key === "Enter") {
            if (!e.repeat) goOrHalt();
          } else if (e.key === " ") tap(cursor.cell, true);
          else if (e.key === "Backspace" || e.key === "Delete")
            place(without(now.current, cursor.cell));
          else return;
          e.preventDefault();
        }}
      />
      {!review && (
        <div class="bounce__controls">
          <span
            class="bounce__stock"
            role="img"
            aria-label={t("bounce.left", {
              n: String(left),
              all: String(yard.springs),
            })}
          >
            {Array.from({ length: yard.springs }, (_, i) => (
              <SpringSign key={i} isLeft={i < left} />
            ))}
          </span>
          <Button
            icon={flight && !isResting ? "stop" : "play"}
            disabled={isIn}
            onClick={goOrHalt}
          >
            {t(flight && !isResting ? "bounce.halt" : "bounce.go")}
          </Button>
        </div>
      )}
      <p class="bounce__end" role="status">
        {end && end !== "in" && <span key={end}>{t(`bounce.${end}`)}</span>}
        {!end && !review && gems.length > 0 && (
          <span key="gem" class="is-tip">
            {t("bounce.onGem")}
          </span>
        )}
      </p>
    </div>
  );
}
