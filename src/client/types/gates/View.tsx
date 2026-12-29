import { useEffect, useMemo, useState } from "preact/hooks";
import { type Maze, parseMaze } from "../../../core/types/maze-sim.ts";
import { DeadLine } from "../../board/DeadLine";
import { HeldKeys, MazeBoard, useMaze } from "../../board/MazeBoard";
import { lostFrom } from "../../board/maze.ts";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { gateAt } from "./logic.ts";
import { Clock, ClockMarks, ClockPieces } from "./Shapes.tsx";
import "./view.css";

// The gates view: the shared maze board with gates and hourglasses on it, the
// clock and the keys held under it, and a line once no way leads out any more.

addMessages({
  en: {
    "gates.board": "Timed Gates board.",
    "gates.clock": "Clock",
    "gates.clock.at": "The clock shows {n}",
    "gates.open": "Gate {label}: open",
    "gates.shut": "Gate {label}: shut",
    "gates.shuts": "Gate {label}: open, steps until it shuts: {n}",
    "gates.opens": "Gate {label}: shut, steps until it opens: {n}",
    "gates.glass": "Hourglass: sets the clock to {n}",
    "gates.dead": "No way to the exit from here. Undo or reset.",
  },
  vi: {
    "gates.board": "Bàn Cổng hẹn giờ.",
    "gates.clock": "Đồng hồ",
    "gates.clock.at": "Đồng hồ chỉ {n}",
    "gates.open": "Cổng {label}: đang mở",
    "gates.shut": "Cổng {label}: đang đóng",
    "gates.shuts": "Cổng {label}: đang mở, còn {n} bước nữa thì đóng",
    "gates.opens": "Cổng {label}: đang đóng, còn {n} bước nữa thì mở",
    "gates.glass": "Đồng hồ cát: chuyển đồng hồ thành {n}",
    "gates.dead": "Hết đường tới lối ra rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** Whether there is still a way out is looked for so long after a move (ms). */
const DEAD_MS = 300;

export default function GatesView(props: ViewProps) {
  const maze = useMemo(() => parseMaze(props.level.data), [props.level.data]);
  return maze ? <Board {...props} maze={maze} /> : null;
}

function Board(props: ViewProps & { maze: Maze }) {
  const { maze } = props;
  const t = useT();
  const play = useMaze(maze, props);
  const { moves, shown, isReview } = play;
  // The play after which no way leads out; every longer one is lost too.
  const [lost, setLost] = useState<string | null>(null);

  // Looked for once the player rests, never in a press.
  const isDead = !isReview && lost !== null && moves.startsWith(lost);
  useEffect(() => {
    if (isReview || isDead || moves === "") return;
    const timer = setTimeout(() => setLost(lostFrom(maze, moves)), DEAD_MS);
    return () => clearTimeout(timer);
  }, [maze, isReview, isDead, moves]);

  const gates = maze.until.flatMap(
    (_, i) => gateAt(maze, i, shown.clock) ?? [],
  );
  const glasses = maze.set.filter((n) => n >= 0);

  return (
    <MazeBoard
      play={play}
      name={t("gates.board")}
      pieces={
        <ClockPieces
          maze={maze}
          clock={shown.clock}
          turned={{ i: shown.at, n: moves.length }}
          bump={play.bumped}
        />
      }
      marks={<ClockMarks maze={maze} clock={shown.clock} />}
    >
      <div class="gates__under">
        <div class="gates__clock" dir="auto">
          <span aria-hidden="true">{t("gates.clock")}</span>
          <span class="sr-only" aria-live="polite">
            {t("gates.clock.at", { n: String(shown.clock) })}
          </span>
          <Clock n={shown.clock} />
        </div>
        <HeldKeys play={play} />
      </div>
      <ul class="sr-only">
        {gates.map(({ label, isOpen, left }, i) => (
          <li key={i}>
            {left === null
              ? t(isOpen ? "gates.open" : "gates.shut", { label })
              : t(isOpen ? "gates.shuts" : "gates.opens", {
                  label,
                  n: String(left),
                })}
          </li>
        ))}
        {glasses.map((n, i) => (
          <li key={`g${i}`}>{t("gates.glass", { n: String(n) })}</li>
        ))}
      </ul>
      <DeadLine text={isDead ? t("gates.dead") : null} />
    </MazeBoard>
  );
}
