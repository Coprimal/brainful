import type { ComponentChildren, JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Point } from "../../core/iso.ts";
import { LayerSolid, type Skin, type Spin } from "../board/LayerSolid";
import {
  type Look,
  onScreen,
  type Shape,
  spun,
  type Vec,
} from "../board/layerShape.ts";
import { Arrow, Hand, Stage, useFrame } from "./IsoDemo";
import { type LayerFrame, PULL_MS } from "./layerFrames.ts";
import { prefersStill } from "./script.ts";
import "./layer-demo.css";

// What the guides of the solids with turning layers share: a picture of one,
// and the demo in which a hand pulls its layers.

const turned = (shape: Shape, p: Vec, { grip, by }: Spin): Vec => {
  const axis = shape.grips[grip]?.axis;
  return axis ? spun(p, axis, by) : p;
};

/** Room round the drawing, in board units. */
const MARGIN = 6;

/** The part of the drawing that holds the solid, and its layers as they turn. */
function boxOf(shape: Shape, look: Look, spins: readonly Spin[]) {
  const all = shape.sides
    .flatMap((side) => side.points)
    .flatMap((p) => [
      onScreen(look, p),
      ...spins.flatMap((spin) =>
        [0.25, 0.5, 0.75].map((f) =>
          onScreen(look, turned(shape, p, { ...spin, by: spin.by * f })),
        ),
      ),
    ]);
  const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
  const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  return {
    x,
    y,
    w: Math.max(...xs) + MARGIN - x,
    h: Math.max(...ys) + MARGIN - y,
  };
}

const roundOf = ({ x, y }: Point, r: number) => ({
  x: x - r,
  y: y - r,
  w: 2 * r,
  h: 2 * r,
});

/** A solid as a picture `width` px wide; `spins`: the turns it needs room for. */
export function LayerPicture(props: {
  shape: Shape;
  skin: Skin;
  s: string;
  look: Look;
  width: number;
  spin?: Spin | null;
  spins?: readonly Spin[];
  marked?: number | null;
  /** Only so many units round the marked sticker, to see it large. */
  near?: number;
  /** Drawn over it, in its own units; `scale`: how many of them a px is. */
  over?: (look: Look, scale: number) => ComponentChildren;
}): JSX.Element {
  const { shape, skin, s, look, width, spin, marked, over } = props;
  const at = shape.stickers[marked ?? -1]?.center;
  const box =
    props.near && at
      ? roundOf(onScreen(look, at), props.near)
      : boxOf(shape, look, props.spins ?? (spin ? [spin] : []));
  return (
    <svg
      class="layerg-picture"
      data-near={props.near ? "" : undefined}
      viewBox={[box.x, box.y, box.w, box.h].map((v) => v.toFixed(1)).join(" ")}
      width={width}
      height={Math.round((width * box.h) / box.w)}
      aria-hidden="true"
    >
      <LayerSolid
        shape={shape}
        skin={skin}
        s={s}
        look={look}
        spin={spin ?? null}
        marked={marked ?? null}
      />
      {over?.(look, box.w / width)}
    </svg>
  );
}

/** On a small picture: the way a finger drags, from one point to another.
 * `isLight`: thinner, where there is less room beside it. */
export const PullArrow = (props: {
  look: Look;
  a: Vec;
  b: Vec;
  isLight?: boolean;
}) => (
  <g class={props.isLight ? "layerg-pull is-light" : "layerg-pull"}>
    <Arrow
      a={onScreen(props.look, props.a)}
      b={onScreen(props.look, props.b)}
      size={props.isLight ? 1.6 : 2.2}
    />
  </g>
);

const easeInOut = (f: number) =>
  f < 0.5 ? 4 * f ** 3 : 1 - (2 - 2 * f) ** 3 / 2;

/** From 0 to 1 from the start of frame `i` on. */
function useWay(i: number, isOn: boolean): number {
  const [at, setAt] = useState({ i, f: 0 });
  useEffect(() => {
    if (!isOn || prefersStill()) return;
    const start = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const f = Math.min(1, Math.max(0, now - start) / PULL_MS);
      setAt({ i, f });
      if (f < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [i, isOn]);
  return at.i === i ? easeInOut(at.f) : 0;
}

export function LayerDemo(props: {
  shape: Shape;
  skin: Skin;
  look: Look;
  frames: readonly LayerFrame[];
  width: number;
}): JSX.Element | null {
  const { shape, skin, look, frames, width } = props;
  const i = useFrame(frames);
  const frame = frames[i];
  const way = useWay(i, frame?.pull !== undefined);
  if (!frame) return null;
  const { pull } = frame;
  const spin = pull ? { ...pull, by: pull.by * way } : null;
  const at = shape.stickers[frame.hand]?.center ?? [0, 0, 0];
  const p: Point = onScreen(look, spin ? turned(shape, at, spin) : at);
  return (
    <Stage solved={frame.solved}>
      <div class={frame.isWrong ? "anim-shake" : undefined}>
        <LayerPicture
          shape={shape}
          skin={skin}
          s={frame.s}
          look={look}
          width={width}
          spin={spin}
          spins={frames.flatMap((f) => f.pull ?? [])}
          over={(_, scale) => (
            <g transform={`scale(${scale.toFixed(2)})`}>
              <Hand
                p={{ x: p.x / scale, y: p.y / scale }}
                // While it pulls it is where the layer is, with no way of its own.
                isBack={i === 0 || spin !== null}
              />
            </g>
          )}
        />
      </div>
    </Stage>
  );
}
