import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  cellsAt,
  isWon,
  type Place,
  type Play,
  parsePlace,
  step,
  tickOf,
} from "../../../core/types/echo-sim.ts";
import { DeadLine } from "../../board/DeadLine";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useReplay } from "../../board/replay";
import { CELL_FLOOR, fitWidth, GRID_PAD } from "../../board/size";
import { type Dir, dirOfKey, target } from "../../board/steps";
import { type StepResult, useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  createHints,
  facingOf,
  letterOfTap,
  playOf,
  reviewMoves,
  selfOf,
  spanOf,
  stripsOf,
} from "./logic.ts";
import { keyClass, type Refused, Scene } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "echo.board":
      "Past Self: reach the flag. In each new round you begin at the start again, and copies of you repeat the rounds before. Arrow keys or W, A, S, D walk one step; Space waits; B starts the next round; Backspace takes a move back.",
    "echo.self": "Round {n} of {all}",
    "echo.tick": "Tick",
    "echo.wait": "Wait",
    "echo.back": "Start round {n}",
    "echo.last": "Last round",
    "echo.new":
      "Round {n}. You are back at the start, and copies of you repeat the rounds before.",
    "echo.no.door": "Door {door} is shut: nobody is on plate {plate}.",
    "echo.no.ticks": "That was the last tick: a round has {n}.",
    "echo.hint.back": "No way on from there, so the hint went back a little.",
    "echo.hint.way": "In round {n} you have to go another way from here.",
    "echo.hint.more":
      "That was too soon for a new round: in round {n} you have to go on from here.",
    "echo.dead": "No way to finish from here. Undo or reset.",
  },
  vi: {
    "echo.board":
      "Bản sao của bạn: hãy tới lá cờ. Mỗi lượt mới, bạn lại bắt đầu từ ô xuất phát, còn các bản sao đi lại y hệt những lượt trước. Phím mũi tên hoặc W, A, S, D để đi từng bước; phím cách để đợi; B để sang lượt sau; Backspace để lùi lại.",
    "echo.self": "Lượt {n} trên {all}",
    "echo.tick": "Nhịp",
    "echo.wait": "Đợi",
    "echo.back": "Sang lượt {n}",
    "echo.last": "Lượt cuối",
    "echo.new":
      "Lượt {n}. Bạn về ô xuất phát, còn các bản sao đi lại những lượt trước.",
    "echo.no.door": "Cửa {door} đang đóng: không có ai trên nút {plate}.",
    "echo.no.ticks": "Hết nhịp rồi: mỗi lượt chỉ có {n} nhịp.",
    "echo.hint.back": "Từ chỗ đó hết đường đi, nên gợi ý đã lùi lại một chút.",
    "echo.hint.way": "Từ đây, ở lượt {n} bạn phải đi đường khác.",
    "echo.hint.more":
      "Sang lượt mới như vậy là sớm quá: ở lượt {n} bạn còn phải đi tiếp từ đây.",
    "echo.dead": "Hết đường rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** One tick of a hint, and of a play that is shown again (ms). */
const HINT_MS = 180;
const REVIEW_MS = 380;
/** The same before and after going back to the start of time. */
const BACK_MS = 900;
/** How long a play just won rests before it is shown again (ms). */
const REST_MS = 1600;
/** A dead end is looked for so long after a move (ms). */
const DEAD_MS = 300;
/** How long the self a hint went back to is marked (ms). */
const MARK_MS = 2000;
/** The least time between two ticks while Space is held (ms). */
const HELD_MS = 120;
/** The widest a cell gets (px): three selves have to find room on one. */
const CELL_MAX = 56;

export default function EchoView(props: ViewProps) {
  const place = useMemo(() => parsePlace(props.level.data), [props.level.data]);
  return place ? <EchoBoard {...props} place={place} /> : null;
}

function EchoBoard(props: ViewProps & { place: Place }) {
  const { place, mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey, paused } = props;
  const { w, h } = place;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(place, submission) : "",
  );
  const movesRef = useRef(moves);
  const playRef = useRef<Play>(playOf(place, moves));
  const [shake, setShake] = useState(false);
  const [refused, setRefused] = useState<Refused | null>(null);
  const count = useRef(0);
  const [isMarked, setMarked] = useState(false);
  // The play after which nothing wins; every longer one is lost too.
  const [lostFrom, setLostFrom] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // `left`: how many of the last moves the picture still holds back.
  const [isResting, setResting] = useState(false);
  const [left, replay] = useReplay(
    !review ? HINT_MS : isResting ? BACK_MS : REVIEW_MS,
    revealed ? moves.length : 0,
  );
  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const isBack = shown.endsWith("B");
  useEffect(() => {
    setResting(left > 0 && (isBack || moves[shown.length] === "B"));
  }, [left, moves]); // eslint-disable-line

  const show = (next: string) => {
    // A drag that held the walker does not go on with another self.
    if (selfOf(next) !== selfOf(movesRef.current)) dropGesture();
    movesRef.current = next;
    playRef.current = playOf(place, next);
    setMoves(next);
    setMarked(false);
  };
  const solved = () => isWon(place, playRef.current);

  /** One letter of the play; why not, when it is refused. */
  const apply = (letter: string) => {
    replay(0);
    const r = step(place, playRef.current, letter);
    if ("reason" in r) return r.reason;
    show(movesRef.current + letter);
    return null;
  };

  // A toast that still stands is not shown twice.
  const said = useRef({ text: "", at: 0 });
  const say = (text: string) => {
    const now = performance.now();
    if (text === said.current.text && now - said.current.at < 3000) return;
    said.current = { text, at: now };
    toast(text);
  };
  const sayTicks = () =>
    say(t("echo.no.ticks", { n: String(tickOf(playRef.current)) }));

  const walk = (dir: Dir, aside = false): StepResult => {
    if (review || solved()) return "no";
    if (!apply(dir)) return "moved";
    // A drag's second choice is only a way round.
    return aside ? "no" : "bump";
  };

  /** Shows a refused step, and says why where that can't be seen. */
  const bump = (dir: Dir, kind: string) => {
    const play = playRef.current;
    const cell = target(w, h, cellsAt(play).at(-1) as number, dir);
    setRefused({ n: ++count.current, self: play.past.length, dir, cell });
    tick(kind);
    const r = step(place, play, dir);
    if (!("reason" in r)) return;
    if (r.reason === "ticks") sayTicks();
    if (r.reason !== "door") return;
    const door = place.cells[cell] as string;
    say(t("echo.no.door", { door, plate: door.toLowerCase() }));
  };

  const wait = () => {
    if (!review && !solved() && apply("W") === "ticks") sayTicks();
  };

  // At the start of time there is nothing to go back from; so a second press
  // by mistake does not use up a self.
  const canGoBack = (play: Play) =>
    !review && play.past.length + 1 < place.selves && tickOf(play) > 0;
  const goBack = () => {
    if (canGoBack(playRef.current) && !solved()) apply("B");
  };

  const undo = () => {
    if (review || movesRef.current === "" || solved()) return;
    replay(0);
    show(movesRef.current.slice(0, -1));
  };

  // Won: submitted at once, while the picture may still walk there.
  useEffect(() => {
    if (review || !solved()) return;
    if (!onSubmit({ moves }).ok) setShake(true);
  }, [moves]); // eslint-disable-line

  // Admin's solution plays from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(place, submission);
    show(past);
    if (revealed) replay(past.length);
  }, [review, place, submission, revealed]); // eslint-disable-line

  // The player's own play is shown again once, after a rest at its end.
  const isShownAgain = useRef(false);
  useEffect(() => {
    if (!review) isShownAgain.current = false;
    if (!review || revealed || paused || left > 0 || isShownAgain.current)
      return;
    const timer = setTimeout(() => {
      isShownAgain.current = true;
      replay(movesRef.current.length);
    }, REST_MS);
    return () => clearTimeout(timer);
  }, [review, revealed, left, paused]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    show("");
    replay(0);
    setShake(false);
    dropGesture();
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  // The solution is found once, soon after the board shows, never in a click.
  const hints = useMemo(() => createHints(place), [place]);
  useEffect(() => {
    const timer = setTimeout(hints.prepare, 300);
    return () => clearTimeout(timer);
  }, [hints]);

  // Each Hint press goes on to the next plate, back to the start of time, or to
  // the flag.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const from = movesRef.current.length;
    const hint = hints.next(movesRef.current);
    show(hint.moves);
    replay(Math.max(0, hint.moves.length - from));
    if (hint.kind === "on") return;
    toast(t(`echo.hint.${hint.kind}`, { n: String(selfOf(hint.moves)) }));
    if (hint.kind !== "back") setMarked(true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    if (!isMarked) return;
    const timer = setTimeout(() => setMarked(false), MARK_MS);
    return () => clearTimeout(timer);
  }, [isMarked]);

  // Looked for once the player rests, never in a press.
  const dead = !review && lostFrom !== null && moves.startsWith(lostFrom);
  useEffect(() => {
    if (review || dead || moves === "" || solved()) return;
    const timer = setTimeout(() => setLostFrom(hints.lostFrom(moves)), DEAD_MS);
    return () => clearTimeout(timer);
  }, [review, dead, moves, hints]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  const dropGesture = useWalk(rootRef, {
    w,
    h,
    enabled: !review,
    at: () => cellsAt(playRef.current).at(-1) as number,
    done: solved,
    step: walk,
    bump,
    tap: (cell) => {
      const dir = letterOfTap(place, playRef.current, cell);
      if (dir && walk(dir) === "bump") bump(dir, "");
    },
  });

  const lastWait = useRef(0);
  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = dirOfKey(e.key);
    const isB = e.key.toLowerCase() === "b";
    if (!dir && !isB && e.key !== " " && e.key !== "Backspace") return;
    e.preventDefault();
    if (dir) {
      // A held arrow into a wall bumps once, not at every repeat.
      if (walk(dir) === "bump" && !e.repeat) bump(dir, "");
    } else if (e.key === "Backspace") undo();
    else if (isB) {
      if (!e.repeat) goBack();
    } else {
      const now = performance.now();
      if (e.repeat && now - lastWait.current < HELD_MS) return;
      lastWait.current = now;
      wait();
    }
  };

  // The shell hands the board every key pressed elsewhere but Space, which
  // belongs to a focused button. With no focus at all it waits.
  const latestKey = useRef(onKeyDown);
  latestKey.current = onKeyDown;
  useEffect(() => {
    if (review || paused) return;
    const onSpace = (e: KeyboardEvent) => {
      if (e.key === " " && !e.defaultPrevented && e.target === document.body)
        latestKey.current(e);
    };
    window.addEventListener("keydown", onSpace);
    return () => window.removeEventListener("keydown", onSpace);
  }, [review, paused]);

  /** A clicked button gives the focus to the board, so Space waits there and
   * never presses that button again. */
  const focusBoard = () => boardRef.current?.focus({ preventScroll: true });

  const play = useMemo(() => playOf(place, shown), [place, shown]);
  const now = play.past.length;
  const self = String(now + 1);
  // As wide as its Grid at any time, also when that follows the room
  const boardW = fitWidth(
    Math.round((w + 2 * GRID_PAD) * CELL_MAX),
    CELL_FLOOR * w,
    (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD),
  );

  return (
    <div
      class={shake ? "echo anim-shake" : "echo"}
      data-back={isBack ? "" : undefined}
      style={{ "--echo-board-w": boardW }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <p class="echo__state" dir="auto">
        <span class="echo__self">
          {t("echo.self", { n: self, all: String(place.selves) })}
        </span>
        <span class="echo__clock" aria-hidden="true">
          <Icon name="clock" size={14} />
          {t("echo.tick")}
          <span class="echo__tick" style={{ "--echo-tick": tickOf(play) }} />
        </span>
      </p>
      <div
        ref={boardRef}
        class="echo__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("echo.board")}
        onKeyDown={onKeyDown}
      >
        <Grid w={w} h={h} cellMax={CELL_MAX} rootRef={rootRef}>
          <Scene
            place={place}
            play={play}
            dir={facingOf(shown)}
            refused={refused}
            isMarked={isMarked}
          />
        </Grid>
      </div>
      <Strips place={place} play={play} isMarked={isMarked} />
      <div class="echo__buttons">
        <Button
          variant="secondary"
          disabled={review}
          onClick={(e) => {
            wait();
            // Pressed by a key it keeps the focus, for the next press.
            if (e.detail > 0) focusBoard();
          }}
        >
          {t("echo.wait")}
        </Button>
        <Button
          variant="secondary"
          disabled={!canGoBack(playRef.current)}
          onClick={() => {
            goBack();
            focusBoard();
          }}
        >
          {now + 1 < place.selves
            ? t("echo.back", { n: String(now + 2) })
            : t("echo.last")}
        </Button>
      </div>
      <DeadLine text={dead ? t("echo.dead") : null} />
      <span class="sr-only" aria-live="polite">
        {/* A new one per move, so the same words are said again */}
        {!review && isBack && (
          <span key={shown.length}>{t("echo.new", { n: self })}</span>
        )}
      </span>
    </div>
  );
}

/**
 * The clock of every self from left to right: the ticks it has walked, on which
 * plate it stood when, and one mark for now over all of them. A tick is as wide
 * for each, so what stands one above the other is at the same time.
 */
function Strips({
  place,
  play,
  isMarked,
}: {
  place: Place;
  play: Play;
  isMarked: boolean;
}) {
  const strips = stripsOf(place, play);
  const slots = spanOf(play) + 1;
  const now = play.past.length;
  const part = (n: number) => `${(100 * n) / slots}%`;
  return (
    <div
      class="echo-strips"
      style={{ "--echo-slot": part(1) }}
      aria-hidden="true"
    >
      {Array.from({ length: place.selves }, (_, k) => {
        const strip = strips[k];
        const when = k === now ? " is-now" : k > now ? " is-later" : "";
        return (
          <div key={k} class={`echo-strip${when}`}>
            <span
              class={
                k === now && isMarked
                  ? "echo-strip__no is-marked"
                  : "echo-strip__no"
              }
            >
              {k + 1}
            </span>
            <span class="echo-strip__track">
              {strip && (
                <span
                  class="echo-strip__walk"
                  style={{ width: part(strip.end + 1) }}
                />
              )}
              {strip?.stands.map(({ plate, from, to }) => (
                <span key={from} class={`echo-stand ${keyClass(plate)}`}>
                  <span
                    class={
                      to === null ? "echo-stand__bar is-on" : "echo-stand__bar"
                    }
                    style={{
                      left: part(from),
                      width: part((to ?? slots - 1) - from + 1),
                      "--echo-done": `${(100 * (strip.end - from + 1)) / (slots - from)}%`,
                    }}
                  />
                  <span
                    class="echo-stand__letter"
                    style={{ left: part(from), width: part(1) }}
                  >
                    {plate}
                  </span>
                </span>
              ))}
            </span>
          </div>
        );
      })}
      <span class="echo-strips__now">
        <span style={{ transform: `translateX(${100 * tickOf(play)}%)` }} />
      </span>
    </div>
  );
}
