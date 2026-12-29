import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useMemo, useRef } from "preact/hooks";
import {
  type Box,
  type Dir,
  type Point,
  pickBox,
  project,
  screenDir,
  TILTS,
  turnedView,
  type View,
  viewSize,
} from "../../core/iso.ts";
import { addMessages, useT } from "../i18n";
import { setPrefs, usePrefs } from "../store/prefs.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Cheer } from "./Cheer";
import { tick } from "./haptic";
import { Drawing, hiddenOf, type Scene, useBoxes } from "./IsoPicture";
import { useIsoPointer } from "./isoInput";
import type { Clock } from "./isoTurn";
import { markKeys } from "./keys";
import { BOARD_MAX, fitWidth } from "./size";
import { DELTA, dirOfKey } from "./steps";
import "./board.css";
import "./iso.css";

// A board of boxes seen from a corner: it orders and shades them, turns by
// quarters, leans to be seen from higher or lower, and tells taps, steps and
// keys to the type that shows it.

addMessages({
  en: {
    "iso.left": "Turn left (Q)",
    "iso.right": "Turn right (E)",
    "iso.up": "Turn up (R)",
    "iso.down": "Turn down (F)",
    "iso.leftTip": "Turn left (Q, or drag)",
    "iso.rightTip": "Turn right (E, or drag)",
    "iso.upTip": "Turn up (R, or drag)",
    "iso.downTip": "Turn down (F, or drag)",
    "iso.step": "Go ({key})",
    "iso.stepTip": "Go this way ({key})",
    "iso.drag": "Drag with the mouse to turn the board",
    "iso.ways": "Ways",
    "iso.hideWays": "Hide the ways",
    "iso.showWays": "Show the ways",
    "iso.air": "Wind",
    "iso.hideAir": "Hide the wind",
    "iso.showAir": "Show the wind",
    "iso.both": "Wind and ways",
    "iso.hideBoth": "Hide the wind and the ways",
    "iso.showBoth": "Show the wind and the ways",
    "iso.board": "{name} Q, E, R and F turn the board.",
  },
  vi: {
    "iso.left": "Xoay trái (Q)",
    "iso.right": "Xoay phải (E)",
    "iso.up": "Xoay lên (R)",
    "iso.down": "Xoay xuống (F)",
    "iso.leftTip": "Xoay trái (Q hoặc kéo chuột)",
    "iso.rightTip": "Xoay phải (E hoặc kéo chuột)",
    "iso.upTip": "Xoay lên (R hoặc kéo chuột)",
    "iso.downTip": "Xoay xuống (F hoặc kéo chuột)",
    "iso.step": "Đi ({key})",
    "iso.stepTip": "Đi hướng này ({key})",
    "iso.drag": "Kéo chuột để xoay bàn",
    "iso.ways": "Đường đi",
    "iso.hideWays": "Ẩn đường đi",
    "iso.showWays": "Hiện đường đi",
    "iso.air": "Gió",
    "iso.hideAir": "Ẩn gió",
    "iso.showAir": "Hiện gió",
    "iso.both": "Gió và đường đi",
    "iso.hideBoth": "Ẩn gió và đường đi",
    "iso.showBoth": "Hiện gió và đường đi",
    "iso.board": "{name} Phím Q, E, R và F để xoay bàn.",
  },
});

/** What a type does with a press it took: `by` in board units. */
export type Grab = {
  onMove: (by: Point) => void;
  onDrop: () => void;
  onCancel: () => void;
  onTap: () => void;
};

type Props = Scene & {
  /** The board's label for screen readers, with its own keys (not Q, E, R, F). */
  name: string;
  /** What changed, for screen readers. */
  say?: string;
  /** The heights the camera may rest at, from the lowest, when not TILTS. */
  tilts?: readonly number[];
  /** How far one turn of the view goes, in degrees, when not a quarter. */
  viewStep?: number;
  /** Changes on a reset: the board turns back to how it stood at the start. */
  resetKey?: number;
  /** Only turning is left. */
  review?: boolean;
  onTap?: (id: string) => void;
  /** Shift and a click, the right button, or a finger held still. */
  onBack?: (id: string) => void;
  /**
   * For a type that draws its own things with `over`: takes a press on one of
   * them, at a point of the drawing, or leaves it to turn the board.
   */
  onGrab?: (at: Point, view: View) => Grab | null;
  /** An arrow, W, A, S, D (`isRepeat`: held down) or a swipe, on the grid. */
  onStep?: (dir: Dir, isRepeat: boolean, isShift?: boolean) => void;
  /**
   * The steps move a mark that Enter acts on. A finger has no use for it: it
   * only taps, and scrolls the page.
   */
  hasCursor?: boolean;
  /**
   * Four buttons for a mouse, each a step like its arrow key: for a type where
   * a tap on a cell can't always tell which way. A finger swipes.
   */
  hasArrows?: boolean;
  /** Any other key. */
  onKey?: (e: KeyboardEvent) => void;
  /** The board turns on by so many turns: see `Clock.turn`. */
  onTurn?: (by: number) => void;
  /** Drawn behind and in front of the boxes, at every angle of a turn. */
  back?: (view: View) => ComponentChildren;
  over?: (view: View) => ComponentChildren;
  /** In the top left corner, over the board. */
  corner?: ComponentChildren;
  /**
   * What a switch in the top right corner hides, on every board: the ways of
   * things, such as a ball, the air that blows, or both (`hideWays` and
   * `hideAir` in the preferences, for the type to heed).
   */
  hides?: Hides;
  /** Fireworks: somebody has just got there. */
  isCheering?: boolean;
  /** Between the turn buttons; beside the board on a wide screen. */
  children?: ComponentChildren;
};

/** The buttons that turn a 3D board, under it: a pair on each side. */
function TurnButtons({
  turn,
  lean,
  tiltGoal,
  tilts,
  children,
}: Pick<Clock, "turn" | "lean" | "tiltGoal"> & {
  tilts: readonly number[];
  children?: ComponentChildren;
}) {
  const t = useT();
  return (
    <div class="iso__turn">
      <div class="iso__pair">
        <Button
          variant="icon"
          class="btn--secondary"
          icon="turnLeft"
          label={t("iso.left")}
          data-tip={t("iso.leftTip")}
          onClick={() => turn(1)}
        />
        <Button
          variant="icon"
          class="btn--secondary"
          icon="turnUp"
          label={t("iso.up")}
          data-tip={t("iso.upTip")}
          aria-disabled={tiltGoal === tilts[0]}
          onClick={() => lean(-1)}
        />
      </div>
      {children}
      <div class="iso__pair">
        <Button
          variant="icon"
          class="btn--secondary"
          icon="turnDown"
          label={t("iso.down")}
          data-tip={t("iso.downTip")}
          aria-disabled={tiltGoal === tilts[tilts.length - 1]}
          onClick={() => lean(1)}
        />
        <Button
          variant="icon"
          class="btn--secondary"
          icon="turnRight"
          label={t("iso.right")}
          data-tip={t("iso.rightTip")}
          onClick={() => turn(-1)}
        />
      </div>
    </div>
  );
}

const ARROWS = ["L", "U", "D", "R"] as const;
/** What the step buttons say: the key that does the same. */
const KEY_OF = { L: "←", U: "↑", D: "↓", R: "→" } as const;

/** The steps as buttons, each arrow as the step is seen on the board. */
function StepButtons(props: { view: View; onStep: (dir: Dir) => void }) {
  const { view, onStep } = props;
  const t = useT();
  const o = project(view, 0, 0, 0);
  return (
    <div class="iso__steps">
      {ARROWS.map((arrow) => {
        const dir = screenDir(view, ...DELTA[arrow]);
        if (!dir) return null;
        const p = project(view, ...DELTA[dir], 0);
        const angle = (Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI;
        const key = { key: KEY_OF[arrow] };
        return (
          <span key={arrow} style={{ "--way": `${Math.round(angle)}deg` }}>
            <Button
              variant="icon"
              class="btn--secondary"
              icon="way"
              label={t("iso.step", key)}
              data-tip={t("iso.stepTip", key)}
              onClick={() => onStep(dir)}
            />
          </span>
        );
      })}
    </div>
  );
}

const HIDES = {
  ways: {
    prefs: ["hideWays"],
    icon: "ways",
    hide: "iso.hideWays",
    show: "iso.showWays",
  },
  air: {
    prefs: ["hideAir"],
    icon: "air",
    hide: "iso.hideAir",
    show: "iso.showAir",
  },
  both: {
    prefs: ["hideAir", "hideWays"],
    icon: "air",
    hide: "iso.hideBoth",
    show: "iso.showBoth",
  },
} as const;
type Hides = keyof typeof HIDES;

/** Shows or hides what a type draws to help; `onDone`: after a click. */
function HideSwitch({ what, onDone }: { what: Hides; onDone: () => void }) {
  const t = useT();
  const { prefs, icon, hide, show } = HIDES[what];
  const now = usePrefs();
  // Of two that differ, set in rooms with one of them, the shown one counts.
  const isHidden = prefs.every((pref) => now[pref]);
  return (
    <button
      type="button"
      class="iso__ways"
      role="switch"
      aria-checked={!isHidden}
      aria-label={t(`iso.${what}`)}
      data-tip={t(isHidden ? show : hide)}
      // A press there is not one on the board behind it.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        setPrefs(Object.fromEntries(prefs.map((pref) => [pref, !isHidden])));
        // `detail`: 0 from the keyboard, which stays on the button.
        if (e.detail > 0) onDone();
      }}
    >
      <Icon name={icon} size={18} />
      <span class="iso__ways-track" />
    </button>
  );
}

/** Degrees for each px of a drag: half the board's width is a quarter turn. */
const pull = (el: Element | null) => 180 / (el?.clientWidth || BOARD_MAX);

/** What the pointer needs to turn a board; to the left moves its front there. */
const dragTurn = (
  rootRef: RefObject<Element>,
  clock: Clock,
  onTurn?: (by: number) => void,
) => ({
  onDrag: (dx: number, dy: number) => {
    const by = pull(rootRef.current);
    // Half as fast: a drag sideways is never quite level.
    clock.drag(-dx * by, (dy * by) / 2);
  },
  onDrop: () => {
    const by = clock.drop();
    if (by) onTurn?.(by);
  },
});

/** The least width of a board that follows the room, in px. */
const STAGE_FLOOR = 240;

export function IsoBoard(props: Props) {
  const { w, h, top, items, review, mark, tilts = TILTS } = props;
  const t = useT();
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // Takes the pointer for the board, so that a drag may start on the sign too.
  const stageRef = useRef<HTMLDivElement>(null) as RefObject<HTMLDivElement>;
  const [clock, boxes, turns] = useBoxes(items, tilts, props.viewStep);
  const view: View = { w, h, top, angle: clock.angle, tilt: clock.tilt };
  const size = viewSize(view, BOARD_MAX);

  const goal = { ...view, angle: clock.goal, tilt: clock.tiltGoal };
  const turn = (by: 1 | -1) => {
    if (clock.isHeld()) return;
    clock.turn(by);
    props.onTurn?.(by);
  };
  const lean = (by: 1 | -1) => {
    if (!clock.isHeld()) clock.lean(by);
  };
  const hidden = useMemo(
    () => hiddenOf(goal, items),
    [items, goal.angle, goal.tilt, w, h, top],
  );
  const { resetKey } = props;
  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    const by = clock.home();
    if (by) props.onTurn?.(by);
  }, [resetKey]); // eslint-disable-line
  /** A client point in the drawing, and how many of its units a px is. */
  const place = (x: number, y: number) => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return null;
    const scale = size.width / r.width;
    return {
      p: { x: size.x + (x - r.left) * scale, y: size.y + (y - r.top) * scale },
      scale,
    };
  };
  const pick = (x: number, y: number) => {
    const at = place(x, y);
    if (!at) return null;
    const solid = items.flatMap((item, i) => (item.ghost ? [] : [i]));
    const hit = pickBox(
      view,
      solid.map((i) => boxes[i] as Box),
      at.p,
      solid.map((i) => turns[i]),
    );
    return (hit && items[solid[hit.box] ?? -1]?.id) ?? null;
  };
  const { onTap, onBack, onStep, onGrab, hasCursor } = props;
  useIsoPointer(stageRef, {
    enabled: !review,
    view: goal,
    pick,
    grab:
      onGrab &&
      ((x, y, kind) => {
        const at = place(x, y);
        const held = at && onGrab(at.p, view);
        if (!held) return null;
        const by = (dx: number, dy: number) => ({
          x: dx * at.scale,
          y: dy * at.scale,
        });
        return {
          ...held,
          onMove: (dx, dy) => held.onMove(by(dx, dy)),
          onTap: () => {
            tick(kind);
            held.onTap();
          },
        };
      }),
    ...dragTurn(rootRef, clock, props.onTurn),
    onTap:
      onTap &&
      ((id, kind) => {
        tick(kind);
        onTap(id);
      }),
    onBack:
      onBack &&
      ((id, kind) => {
        tick(kind);
        onBack(id);
      }),
    onSwipe:
      onStep && !hasCursor
        ? (dir, kind) => {
            tick(kind);
            onStep(dir, false);
          }
        : undefined,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    markKeys(rootRef.current, e.key);
    const key = e.key.toLowerCase();
    if (key === "q" || key === "e") {
      e.preventDefault();
      if (!e.repeat) turn(key === "q" ? 1 : -1);
      return;
    }
    if (key === "r" || key === "f") {
      e.preventDefault();
      if (!e.repeat) lean(key === "f" ? 1 : -1);
      return;
    }
    if (review) return;
    const arrow = onStep && dirOfKey(e.key);
    if (!arrow) {
      props.onKey?.(e);
      return;
    }
    e.preventDefault();
    // So that Enter and Space go to the board as well from now on.
    if (hasCursor) rootRef.current?.focus({ preventScroll: true });
    const dir = screenDir(goal, ...DELTA[arrow]);
    if (dir) onStep(dir, e.repeat, e.shiftKey);
  };

  return (
    <div
      class="iso"
      data-side={props.children ? "" : undefined}
      style={{
        "--iso-w": fitWidth(
          Math.round(size.px),
          STAGE_FLOOR,
          size.width / size.height,
        ),
      }}
    >
      <div ref={stageRef} class="iso__stage" data-fit="">
        <svg
          ref={rootRef}
          class="bf-grid iso__board"
          viewBox={`${size.x} ${size.y} ${size.width} ${size.height}`}
          role="application"
          aria-label={t("iso.board", { name: props.name })}
          tabindex={0}
          data-state={review ? "review" : "play"}
          data-taps={props.onTap ? "" : undefined}
          data-cursor={hasCursor ? "" : undefined}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
        >
          {props.back?.(view)}
          <Drawing
            view={view}
            items={items}
            boxes={boxes}
            turns={turns}
            mark={mark}
          />
          {items.map(({ id, box, deco }, i) => {
            const { x0, y0, z0 } = boxes[i] ?? box;
            return (
              hidden.includes(id) && (
                <g key={id} class="iso__hidden">
                  {deco?.(
                    (x, y, z) =>
                      project(
                        turnedView(view, turns[i]),
                        x0 + x,
                        y0 + y,
                        z0 + z,
                      ),
                    0,
                  )}
                </g>
              )
            );
          })}
          {props.over?.(view)}
        </svg>
        {props.corner && <div class="iso__corner">{props.corner}</div>}
        <div class="iso__tools">
          {props.hides && (
            <HideSwitch
              what={props.hides}
              onDone={() => rootRef.current?.focus({ preventScroll: true })}
            />
          )}
          <span class="iso__drag" data-tip={t("iso.drag")} aria-hidden="true">
            <Icon name="mouseDrag" size={34} />
          </span>
        </div>
        {props.isCheering && <Cheer />}
      </div>
      <TurnButtons
        turn={turn}
        lean={lean}
        tiltGoal={clock.tiltGoal}
        tilts={tilts}
      >
        {props.hasArrows && onStep && !review && (
          <StepButtons view={goal} onStep={(dir) => onStep(dir, false)} />
        )}
        {props.children}
      </TurnButtons>
      <p class="sr-only" aria-live="polite">
        {props.say}
      </p>
    </div>
  );
}
