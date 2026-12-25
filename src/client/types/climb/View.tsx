import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Dir } from "../../../core/iso.ts";
import {
  type Board,
  heightOf,
  isSolved,
  MAX_MOVES,
  parseBoard,
  step,
} from "../../../core/types/climb-sim.ts";
import { useCheer } from "../../board/Cheer";
import { DeadLine } from "../../board/DeadLine";
import { IsoBoard } from "../../board/IsoBoard";
import type { Bump } from "../../board/RoomPieces";
import { useReplay } from "../../board/replay";
import { adjacentDir } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  createHints,
  isDead,
  lastRisk,
  lastStep,
  reviewMoves,
  stateOf,
} from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "climb.board":
      "Step Up board. Arrow keys or W, A, S, D walk one step, climb or push; Backspace takes it back.",
    "climb.walk": "Walked. {at}",
    "climb.up": "Climbed up. {at}",
    "climb.down": "Went down. {at}",
    "climb.push": "Pushed a crate. {at}",
    "climb.at": "Row {row}, column {col}, height {z}.",
    "climb.back": "No way on from there, so the hint went back a little.",
    "climb.dead": "No way to finish from here. Undo or reset.",
  },
  vi: {
    "climb.board":
      "Bàn Leo bậc. Phím mũi tên hoặc W, A, S, D để đi, leo hoặc đẩy từng bước; Backspace để lùi lại.",
    "climb.walk": "Đã đi. {at}",
    "climb.up": "Đã leo lên. {at}",
    "climb.down": "Đã xuống. {at}",
    "climb.push": "Đã đẩy thùng. {at}",
    "climb.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "climb.back": "Từ chỗ đó hết đường đi, nên gợi ý đã lùi lại một chút.",
    "climb.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** One step of a hint, and of admin's solution, played back (ms). */
const HINT_MS = 200;
const SOLUTION_MS = 420;
/** By then the pieces have landed (ms): a dead end is told, or a win. */
const LAND_MS = 260;

export default function ClimbView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <ClimbBoard {...props} board={board} /> : null;
}

function ClimbBoard(props: ViewProps & { board: Board }) {
  const { board, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(board, props.submission) : "",
  );
  const now = useRef(moves);
  const [shake, setShake] = useState(false);
  const [isWon, setIsWon] = useState(false); // in this play, not one before
  const [bump, setBump] = useState<Bump | null>(null);
  // A play that ends out of reach of the flag; every longer play is lost too.
  // Undone, the push or way down before it is looked at again.
  const [deadFrom, setDeadFrom] = useState<string | null>(null);
  // `left`: how many of the last moves the picture still holds back.
  const [left, play] = useReplay(
    props.revealed ? SOLUTION_MS : HINT_MS,
    props.revealed ? moves.length : 0,
  );
  const cheer = useCheer(isWon && left === 0, LAND_MS);

  const show = (next: string) => {
    now.current = next;
    setMoves(next);
    setBump(null);
  };
  const solved = () => isSolved(board, stateOf(board, now.current));

  const go = (dir: Dir, isRepeat: boolean) => {
    if (review || solved()) return;
    play(0);
    const r = step(board, stateOf(board, now.current), dir);
    if ("state" in r && now.current.length < MAX_MOVES) {
      show(now.current + dir);
    } else if (!isRepeat) {
      // A held arrow leans once, not at every repeat.
      setBump((b) => ({ dir, n: (b?.n ?? 0) + 1 }));
    }
  };

  const undo = () => {
    if (review || now.current === "" || solved()) return;
    play(0);
    show(now.current.slice(0, -1));
  };

  // On the flag: submitted at once, while the picture may still walk there.
  useEffect(() => {
    if (review || !solved()) return;
    if (onSubmit({ moves }).ok) setIsWon(true);
    else setShake(true);
  }, [moves]); // eslint-disable-line

  // Review shows the end; admin's solution plays from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(board, props.submission);
    show(past);
    if (props.revealed) play(past.length);
  }, [review, board, props.submission, props.revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    show("");
    play(0);
    setShake(false);
    setIsWon(false);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  // The solution is found once, soon after the board shows, never in a click.
  const hints = useMemo(() => createHints(board), [board]);
  useEffect(() => {
    const timer = setTimeout(hints.prepare, 300);
    return () => clearTimeout(timer);
  }, [hints]);

  // Each Hint press goes on to the next push, or from the last one to the flag.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const from = now.current.length;
    const hint = hints.next(now.current);
    show(hint.moves);
    play(Math.max(0, hint.moves.length - from));
    if (hint.kind === "back") toast(t("climb.back"));
  }, [hintKey]); // eslint-disable-line

  // A push can end the game, and so can a way down: there may be none up.
  // Walking on does not call the look off.
  const risk = useMemo(() => lastRisk(board, moves), [board, moves]);
  useEffect(() => {
    if (review || risk === "" || solved()) return;
    const timer = setTimeout(() => {
      if (!isDead(board, stateOf(board, risk))) return;
      setDeadFrom((d) => (d !== null && risk.startsWith(d) ? d : risk));
    }, LAND_MS);
    return () => clearTimeout(timer);
  }, [board, review, risk]); // eslint-disable-line
  const dead = !review && deadFrom !== null && moves.startsWith(deadFrom);

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const state = useMemo(() => stateOf(board, shown), [board, shown]);
  const kind = lastStep(board, shown);
  const facing = (shown.at(-1) ?? "D") as Dir;

  return (
    <div
      class={shake ? "climb anim-shake" : "climb"}
      data-lost={dead ? "" : undefined}
      data-cheer={cheer}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <IsoBoard
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, state, facing, bump)}
        name={t("climb.board")}
        resetKey={resetKey}
        say={
          kind
            ? t(`climb.${kind}`, {
                at: t("climb.at", {
                  row: String(Math.floor(state.at / board.w) + 1),
                  col: String((state.at % board.w) + 1),
                  z: String(heightOf(board, state, state.at)),
                }),
              })
            : ""
        }
        review={review}
        isCheering={cheer === "now"}
        mark={under(board, state)}
        onStep={go}
        onTap={(id) => {
          const { at } = stateOf(board, now.current);
          const to = cellOf(stateOf(board, now.current), id);
          const dir = adjacentDir(board.w, board.h, at, to);
          if (dir) go(dir, false);
        }}
        onKey={(e) => {
          if (e.key !== "Backspace") return;
          e.preventDefault();
          undo();
        }}
      />
      <DeadLine text={dead ? t("climb.dead") : null} />
    </div>
  );
}
