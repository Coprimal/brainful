import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { useBoardPointer } from "../../board/pointer";
import { BOARD_MAX, boardSize, GRID_PAD } from "../../board/size";
import { dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../registry";
import {
  across,
  along,
  clean,
  codeAt,
  colorOf,
  commandOf,
  emptyOf,
  type Film,
  filmOf,
  marked,
  nextHint,
  type Point,
  type Program,
  panelOf,
  type RobotData,
  reviewProgram,
  type Spot,
  sameSpot,
  slotAt,
  startFrame,
  swap,
  TILE,
  toolAt,
  toolsOf,
  use,
  works,
} from "./logic.ts";
import {
  Code,
  Floor,
  Put,
  RobotAt,
  RowNumber,
  Stars,
  Tool,
} from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "robot.board":
      "Robot board. F, L and R write forward and turns, digits run a row, C sets a color; arrow keys choose a slot, Backspace empties it, Enter runs or stops, S goes one step.",
    "robot.run": "Run",
    "robot.stop": "Stop",
    "robot.step": "Step",
    "robot.slot": "Row {row}, slot {slot}: {code}",
    "robot.empty": "empty",
    "robot.F": "forward",
    "robot.L": "turn left",
    "robot.R": "turn right",
    "robot.call": "run row {n}",
    "robot.r": "on red",
    "robot.g": "on green",
    "robot.b": "on blue",
    "robot.crashed": "The robot fell off the floor.",
    "robot.stopped": "The program is over, but a star is left.",
    "robot.endless": "The robot would go on like this for ever.",
  },
  vi: {
    "robot.board":
      "Bàn Robot. F, L, R để viết lệnh đi thẳng, rẽ trái, rẽ phải; phím số để chạy một hàng, C để đặt màu; mũi tên để chọn ô, Backspace để xoá, Enter để chạy hoặc dừng, S để chạy từng bước.",
    "robot.run": "Chạy",
    "robot.stop": "Dừng",
    "robot.step": "Từng bước",
    "robot.slot": "Hàng {row}, ô {slot}: {code}",
    "robot.empty": "trống",
    "robot.F": "đi thẳng",
    "robot.L": "rẽ trái",
    "robot.R": "rẽ phải",
    "robot.call": "chạy hàng {n}",
    "robot.r": "trên ô đỏ",
    "robot.g": "trên ô xanh lá",
    "robot.b": "trên ô xanh dương",
    "robot.crashed": "Robot rơi khỏi sàn rồi.",
    "robot.stopped": "Hết lệnh rồi mà vẫn còn sao.",
    "robot.endless": "Robot sẽ cứ lặp lại như vậy mãi.",
  },
});

/** One slot of the panel (px), and the most the map may take of the height. */
const UNIT = 44;
const MAP_MAX_H = 300;
/** A press that moves less than this (in units) is a tap; a finger wobbles. */
const TAP = { mouse: 0.18, touch: 0.36 };
/** How far over a finger a command hangs. */
const LIFT = 0.95;
/** The rest between two runs of the shown solution, and after the last star. */
const AGAIN_MS = 1600;
const DONE_MS = 260;
/** The shown solution stands at the start for a moment. */
const FIRST_MS = 600;

/** A tool or a slot under a press; `code` hangs on the pointer once it moves. */
type Press = { tool?: string; from?: Spot; code: string; at: Point };
type Drag = { from?: Spot; code: string; over: Spot | null } & Point;
/** A run on the board: the picture shown now, and whether it goes on. */
type Show = Film & { i: number; playing: boolean };

export default function RobotView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as RobotData;
  const t = useT();
  const review = mode === "review";
  const panel = useMemo(() => panelOf(d), [d]);
  const tools = useMemo(() => toolsOf(d), [d]);
  const [program, setProgram] = useState<Program>(() =>
    review ? reviewProgram(d, props.submission) : emptyOf(d),
  );
  const programRef = useRef(program);
  const [past, setPast] = useState<readonly Program[]>([]);
  const pastRef = useRef(past);
  const [sel, setSel] = useState<Spot>({ row: 0, slot: 0 });
  const selRef = useRef(sel);
  const [show, setShow] = useState<Show | null>(null);
  const showRef = useRef(show);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const [hinted, setHinted] = useState<Spot | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const project = (next: Show | null) => {
    showRef.current = next;
    setShow(next);
  };
  const select = (at: Spot) => {
    selRef.current = at;
    setSel(at);
  };
  const drop = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };
  const remember = (next: readonly Program[]) => {
    pastRef.current = next;
    setPast(next);
  };
  const put = (next: Program) => {
    programRef.current = next;
    setProgram(next);
    setHinted(null);
  };
  /** A change that Undo takes back; it ends a run, as its program is gone. */
  const edit = (next: Program) => {
    if (review) return;
    project(null);
    if (next === programRef.current) return;
    remember([...pastRef.current, programRef.current]);
    put(next);
  };
  const last = (s: Show) => s.frames.length - 1;

  // ---- Running ----

  const ready = clean(program)[0]?.some((c) => c !== "") ?? false;
  /** From the start; the first command is read at once. */
  const start = (playing: boolean) => {
    if (!clean(programRef.current)[0]?.some((c) => c !== "")) return;
    drop();
    project({ ...filmOf(d, programRef.current), i: 1, playing });
  };
  const runOrStop = () => {
    const now = showRef.current;
    if (review) return;
    if (now?.playing && now.i < last(now)) project(null);
    else if (now && !now.playing && now.i < last(now))
      project({ ...now, i: now.i + 1, playing: true });
    else start(true);
  };
  const stepOnce = () => {
    const now = showRef.current;
    if (review) return;
    if (now && now.i < last(now))
      project({ ...now, i: now.i + 1, playing: false });
    else start(false);
  };

  // Each picture stands for its time. The program is handed in when the robot
  // has reached the last star, not before.
  useEffect(() => {
    if (!show) return;
    const end = show.i === last(show);
    if (review && !(props.revealed && show.playing)) return;
    if (end && !review && show.outcome !== "solved") return;
    if (!end && !show.playing) return;
    const ms = show.frames[show.i]?.ms ?? 0;
    const timer = setTimeout(
      () => {
        if (!end) project({ ...show, i: show.i + 1 });
        else if (review) project({ ...show, i: 0 });
        else onSubmit({ program: clean(programRef.current) });
      },
      end ? ms + (review ? AGAIN_MS : DONE_MS) : show.i === 0 ? FIRST_MS : ms,
    );
    return () => clearTimeout(timer);
  }, [show, review, props.revealed]);

  // Review shows the program with the robot at its goal; admin's solution
  // runs, over and over.
  useEffect(() => {
    if (!review) return;
    drop();
    const p = reviewProgram(d, props.submission);
    put(p);
    const film = filmOf(d, p);
    project({
      ...film,
      i: props.revealed ? 0 : film.frames.length - 1,
      playing: props.revealed,
    });
  }, [review, d, props.submission, props.revealed]);

  // ---- The shell's buttons ----

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    project(null);
    put(emptyOf(d));
    remember([]);
    select({ row: 0, slot: 0 });
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    const before = pastRef.current.at(-1);
    if (review || !before) return;
    drop();
    project(null);
    remember(pastRef.current.slice(0, -1));
    // The slot that changes back is on, so writing goes on from there.
    const now = programRef.current;
    const row = before.findIndex((r, i) => r.join() !== now[i]?.join());
    const slot = before[row]?.findIndex((c, i) => c !== now[row]?.[i]) ?? -1;
    if (slot >= 0) select({ row, slot });
    put(before);
  }, [undoKey]);

  // Each Hint press writes one command; a program that works is run.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    drop();
    const hint = nextHint(d, programRef.current);
    if (hint) {
      edit(hint.program);
      select(along(d, hint.at, 1));
      setHinted(hint.at);
    }
    if (works(d, programRef.current) && !showRef.current?.playing) start(true);
  }, [hintKey]);
  const idle = useMemo(() => works(d, program), [d, program]);
  useEffect(() => props.onHintIdle(!review && idle), [idle, review]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  // ---- Editing ----

  /** A tool on the selected slot; after a command the next slot is on. */
  const apply = (tool: string, at = selRef.current) => {
    edit(use(programRef.current, at, tool));
    select(commandOf(tool) ? along(d, at, 1) : at);
  };

  const track = (p: Point, kind: string) => {
    const now = press.current;
    if (!now || review) return;
    const held = dragRef.current;
    const tap = kind === "mouse" ? TAP.mouse : TAP.touch;
    if (!held && Math.hypot(p.x - now.at.x, p.y - now.at.y) < tap) return;
    if (!now.code && now.tool === undefined) return;
    // A finger would hide the command, so it hangs over the finger.
    const at = { x: p.x, y: p.y - (kind === "mouse" ? 0 : LIFT) };
    const over = slotAt(d, panel, at) ?? slotAt(d, panel, p);
    if (held && !sameSpot(held.over, over)) tick(kind);
    const next = { from: now.from, code: now.code, ...at, over };
    dragRef.current = next;
    setDrag(next);
  };

  useBoardPointer(panelRef, {
    cols: panel.w,
    rows: panel.h,
    enabled: !review,
    onDown: (_c, _kind, p) => {
      const tool = toolAt(panel, p);
      const from = slotAt(d, panel, p);
      if (tool !== null) press.current = { tool, code: tool, at: p };
      else if (from)
        press.current = { from, code: codeAt(programRef.current, from), at: p };
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: () => {
      const now = press.current;
      const held = dragRef.current;
      drop();
      if (!now || review) return;
      if (!held) {
        if (now.tool !== undefined) apply(now.tool);
        else if (now.from) {
          project(null);
          select(now.from);
        }
      } else if (now.tool !== undefined) {
        if (held.over) apply(now.tool, held.over);
      } else if (now.from) {
        // Out of the slots, a command is taken away.
        if (held.over) edit(swap(programRef.current, now.from, held.over));
        else edit(use(programRef.current, now.from, ""));
        select(held.over ?? now.from);
      }
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const at = selRef.current;
    const dir = dirOfKey(e.key.startsWith("Arrow") ? e.key : "");
    let act: (() => void) | undefined;
    if (dir)
      act = () => {
        project(null);
        if (dir === "L" || dir === "R")
          select(along(d, at, dir === "R" ? 1 : -1));
        else select(across(d, at, dir === "D" ? 1 : -1));
      };
    else if (tools.commands.includes(key)) act = () => apply(key);
    else if (key === "C" && tools.colors.length > 0)
      act = () => {
        // Through the colors, then none.
        const now = colorOf(codeAt(programRef.current, at));
        const next = tools.colors[now ? tools.colors.indexOf(now) + 1 : 0];
        apply(next ?? (now as string));
      };
    else if (key === "Backspace" || key === "Delete")
      act = () => {
        // On an empty slot it goes back, as when typing.
        const empty = codeAt(programRef.current, at) === "";
        apply("", empty && key === "Backspace" ? along(d, at, -1) : at);
      };
    else if (key === "Enter" || key === " ")
      act = () => {
        if (!e.repeat) runOrStop();
      };
    else if (key === "S") act = stepOnce;
    if (!act) return;
    e.preventDefault();
    // Enter belongs to whatever has the focus, so the board takes it.
    boardRef.current?.focus({ preventScroll: true });
    if (!press.current) act();
  };

  // ---- The picture ----

  const w = d.rows[0]?.length ?? 1;
  const h = d.rows.length;
  const cell = Math.min(boardSize(w, h, BOARD_MAX).cell, MAP_MAX_H / h);
  const [mw, mh] = [w + 2 * GRID_PAD, h + 2 * GRID_PAD];
  const down = review ? panel.rowsH : panel.h;
  const [pw, ph] = [panel.w + 2 * GRID_PAD, down + 2 * GRID_PAD];
  const unit = Math.min(UNIT, BOARD_MAX / pw);
  const frame = show?.frames[show.i] ?? startFrame(d);
  const ended = show && show.i === last(show) ? show.outcome : null;
  /** A solved board at rest points at no command. */
  const reading = !!show?.i && (!review || props.revealed);
  const running = !!show?.playing && !ended;
  const say = (code: string) => {
    const command = commandOf(code);
    const color = colorOf(code);
    if (!command) return t(color ? `robot.${color}` : "robot.empty");
    const does = /\d/.test(command)
      ? t("robot.call", { n: command })
      : t(`robot.${command as "F" | "L" | "R"}`);
    return color ? `${does}, ${t(`robot.${color}`)}` : does;
  };

  return (
    <div class="robot">
      <div
        ref={boardRef}
        class="robot__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("robot.board")}
        onKeyDown={onKeyDown}
      >
        <svg
          class="bf-grid robot__map"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${mw} ${mh}`}
          style={{
            width: `${Math.round(mw * cell)}px`,
            aspectRatio: `${mw} / ${mh}`,
            // From the start again, it hurries.
            "--robot-ms": frame.ms ? `${Math.round(frame.ms)}ms` : undefined,
          }}
          aria-hidden="true"
        >
          <Floor rows={d.rows} marks={marked(d)} />
          <Stars rows={d.rows} taken={frame.taken} />
          <RobotAt at={frame} fell={ended === "crashed"} />
        </svg>
        <p class="robot__end" role="status">
          {ended && ended !== "solved" && <span>{t(`robot.${ended}`)}</span>}
        </p>
        <svg
          ref={panelRef}
          class="bf-grid robot__panel"
          viewBox={`${-GRID_PAD} ${-GRID_PAD} ${pw} ${ph}`}
          style={{
            width: `${Math.round(pw * unit)}px`,
            aspectRatio: `${pw} / ${ph}`,
          }}
          data-state={review ? "review" : drag ? "drag" : "play"}
          aria-hidden="true"
        >
          {panel.rows.map((r, row) => (
            <g key={row}>
              <rect
                class="robot__strip"
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={0.24}
              />
              <Put {...r.badge}>
                <RowNumber n={`${row + 1}`} />
              </Put>
              {(program[row] ?? []).map((code, slot) => {
                const at = { row, slot };
                let cls = "robot__slot";
                if (!code) cls += " is-empty";
                if (reading && sameSpot(frame.at, at)) {
                  cls += frame.skipped ? " is-skipped" : " is-now";
                  if (ended === "crashed") cls += " is-bad";
                } else if (!show && !review) {
                  if (sameSpot(drag ? drag.over : sel, at)) cls += " is-on";
                  if (sameSpot(hinted, at)) cls += " is-hinted";
                }
                if (drag && sameSpot(drag.from, at)) cls += " is-away";
                return (
                  <Put key={slot} {...panel.slot(at)} class={cls}>
                    <Code code={code} />
                    <rect
                      class="robot__ring"
                      x={-TILE / 2}
                      y={-TILE / 2}
                      width={TILE}
                      height={TILE}
                      rx={0.18}
                    />
                  </Put>
                );
              })}
            </g>
          ))}
          {!review &&
            panel.tools.map(({ tool, x, y }) => (
              <Put key={tool} x={x} y={y}>
                <g class="robot__tool">
                  <Tool tool={tool} />
                </g>
              </Put>
            ))}
          {drag && (
            <Put x={drag.x} y={drag.y} class="robot__held">
              <Tool tool={drag.code} />
            </Put>
          )}
        </svg>
      </div>
      {!review && (
        <div class="robot__controls">
          <Button
            icon={running ? "stop" : "play"}
            disabled={!ready}
            onClick={runOrStop}
          >
            {t(running ? "robot.stop" : "robot.run")}
          </Button>
          <Button
            variant="secondary"
            icon="step"
            disabled={!ready}
            onClick={stepOnce}
          >
            {t("robot.step")}
          </Button>
        </div>
      )}
      <span class="sr-only" aria-live="polite">
        {!show &&
          !review &&
          t("robot.slot", {
            row: String(sel.row + 1),
            slot: String(sel.slot + 1),
            code: say(codeAt(program, sel)),
          })}
      </span>
    </div>
  );
}
