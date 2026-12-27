import { useMemo } from "preact/hooks";
import { type Maze, parseMaze } from "../../../core/types/maze-sim.ts";
import { HeldKeys, MazeBoard, useMaze } from "../../board/MazeBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";

// The maze view: the shared board, with the keys held under it.

addMessages({
  en: { "maze.name": "Maze board." },
  vi: { "maze.name": "Bàn Mê cung." },
});

export default function MazeView(props: ViewProps) {
  const maze = useMemo(() => parseMaze(props.level.data), [props.level.data]);
  return maze ? <Board {...props} maze={maze} /> : null;
}

function Board(props: ViewProps & { maze: Maze }) {
  const t = useT();
  const play = useMaze(props.maze, props);
  return (
    <MazeBoard play={play} name={t("maze.name")}>
      <HeldKeys play={play} />
    </MazeBoard>
  );
}
