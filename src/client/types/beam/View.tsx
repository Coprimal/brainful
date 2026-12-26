import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Board,
  isSolved,
  litOf,
  parseBoard,
  type Setting,
  startOf,
  trace,
  turned,
} from "../../../core/types/beam-sim.ts";
import { IsoBoard } from "../../board/IsoBoard";
import { addMessages, useT } from "../../i18n";
import { usePrefs } from "../../store/prefs.ts";
import type { ViewProps } from "../registry";
import { nextHint, pillarFrom, reviewTurns, withTurn } from "./logic.ts";
import {
  Covered,
  floorOf,
  itemsOf,
  pillarOf,
  roomOf,
  topOf,
} from "./Shapes.tsx";
import { useSpins } from "./spin.ts";
import "./view.css";

addMessages({
  en: {
    "beam.board":
      "Light Beam board. Arrow keys choose a pillar, Enter turns it.",
    "beam.at": "Pillar in row {row}, column {col}.",
    "beam.lit": "Crystals lit: {lit} of {all}.",
  },
  vi: {
    "beam.board": "Bàn Tia sáng. Phím mũi tên để chọn cột, Enter để xoay cột.",
    "beam.at": "Cột ở hàng {row}, cột {col} của bàn.",
    "beam.lit": "Pha lê đã sáng: {lit} trên {all}.",
  },
});

export default function BeamView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <BeamBoard {...props} board={board} /> : null;
}

function BeamBoard(props: ViewProps & { board: Board }) {
  const { board, mode, submission, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const t = useT();
  const review = mode === "review";
  const reviewed = () => reviewTurns(board, submission) ?? startOf(board);
  const [setting, setSetting] = useState<Setting>(() =>
    review ? reviewed() : startOf(board),
  );
  const now = useRef(setting);
  const history = useRef<Setting[]>([]);
  // The pillar the keys are on, or a hint has just turned; `isShown`: marked.
  const [cursor, setCursor] = useState({ pillar: 0, isShown: false });
  const [shake, setShake] = useState(false);
  const spins = useSpins(setting);
  const { hideWays } = usePrefs();

  const show = (next: Setting) => {
    now.current = next;
    setSetting(next);
  };
  const isDone = () => isSolved(board, now.current);

  /** Shows a new setting, as one step to undo. */
  const play = (next: Setting, pillar: number, isShown: boolean) => {
    if (review || isDone()) return;
    setCursor({ pillar, isShown });
    history.current.push(now.current);
    show(next);
    if (isDone() && !onSubmit({ turns: next }).ok) setShake(true);
  };
  const tap = (pillar: number, isShown: boolean) => {
    if (pillar >= 0) play(turned(now.current, pillar), pillar, isShown);
  };

  useEffect(() => {
    if (review) show(reviewed());
  }, [review, board, submission]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    history.current = [];
    show(startOf(board));
    setCursor({ pillar: 0, isShown: false });
    setShake(false);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    const before = review || isDone() ? undefined : history.current.pop();
    if (before) show(before);
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    const hint = nextHint(board, now.current);
    if (hint)
      play(withTurn(now.current, hint.pillar, hint.q), hint.pillar, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [setting, review, onCanUndo]);

  const lit = litOf(board, trace(board, setting));
  const at = board.pillars[cursor.pillar];

  return (
    <div
      class={shake ? "beam anim-shake" : "beam"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <IsoBoard
        w={roomOf(board.n)}
        h={roomOf(board.n)}
        top={topOf()}
        items={itemsOf(board, setting, { spins, isDark: hideWays })}
        name={t("beam.board")}
        resetKey={resetKey}
        say={[
          t("beam.at", {
            row: String((at?.y ?? 0) + 1),
            col: String((at?.x ?? 0) + 1),
          }),
          t("beam.lit", {
            lit: String(lit.filter(Boolean).length),
            all: String(lit.length),
          }),
        ].join(" ")}
        review={review}
        mark={cursor.isShown && !review ? floorOf(cursor.pillar) : undefined}
        over={(view) =>
          !hideWays && <Covered board={board} setting={setting} view={view} />
        }
        hides="ways"
        hasCursor
        onTap={(id) => tap(pillarOf(id), false)}
        onStep={(dir) =>
          setCursor((c) => ({
            pillar: c.isShown ? pillarFrom(board, c.pillar, dir) : c.pillar,
            isShown: true,
          }))
        }
        onKey={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          tap(cursor.pillar, true);
        }}
      />
    </div>
  );
}
