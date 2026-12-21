import type { ComponentChildren } from "preact";
import { useContext, useEffect, useRef, useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { type DemoText, prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import {
  type Band,
  handAt,
  type Pt,
  runTap,
  type TapFrame,
} from "../../help/tap";
import type { Locale } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  BANDS,
  FIRST_TARGET,
  givenBlocks,
  KINDS,
  type Kind,
  piecesOf,
  RULE_TEXT,
  STRIPS,
  type Strip,
  TAPS,
  TEXT,
  targetsOf,
} from "./guide-data";
import { BlockShape, ClueDisc } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "blocks" guide: the three rules as a short list, each next to a tiny
// board drawn with the game's own Grid, numbers and tints. One row at a time
// lights up and the hand plays it as the game does: it presses a cell, drags
// (an outline grows after it) and lets go to put a block down, or taps. A
// block that breaks the row's rule shows red until the hand replaces or
// removes it. Then the check.
//
// The motion runs on the tap demo's clock (help/tap.ts): a drag is two
// targets, its start and its end, and the hand stays down between them. The
// frames toggle classes and write transforms, never through a render:
//   data-tap="id"     a target (its centre);
//   data-after="i"    on (.is-on) once target i has landed ...
//   data-until="j"    ... until target j lands (none: until the fade);
//   data-live="i"     the outline of the drag that starts at target i, from
//                     cell data-a to cell data-b, growing as the hand moves;
//   data-band="i"     band i: .is-on while lit, .is-done after its flash.
// Reduced motion: every target landed, the hand on the last one, the check.

/** The glove's scale while it is down. */
const DOWN = 0.9;

/** The glove's scale in frame f: down from a drag's start until its end. */
function gloveScale(f: TapFrame, kinds: readonly Kind[]): number {
  const kind = kinds[f.to];
  const landed = f.taps > f.to;
  if (f.phase === "glide") return kind === "end" ? DOWN : 1;
  if (f.phase === "rest") return kind === "start" ? DOWN : 1;
  if (f.phase !== "press") return 1;
  if ((kind === "start" && landed) || (kind === "end" && !landed)) return DOWN;
  return 1 - 0.1 * f.press;
}

const cellOf = (s: string | null): Pt => {
  const [x, y] = (s ?? "0,0").split(",").map(Number);
  return [x ?? 0, y ?? 0];
};

function DragDemo({
  locale,
  text,
  taps,
  kinds,
  bands,
  children,
}: {
  locale: Locale;
  text: DemoText;
  taps: readonly string[];
  kinds: readonly Kind[];
  bands: readonly Band[];
  children: ComponentChildren;
}) {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const stage = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const glove = useRef<HTMLSpanElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const check = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const st = stage.current;
    const h = hand.current;
    const gl = glove.current;
    const rp = ripple.current;
    const ok = check.current;
    if (!st || !h || !gl || !rp || !ok) return;
    const num = (el: Element, attr: string) => {
      const v = el.getAttribute(attr);
      return v === null ? undefined : Number(v);
    };
    const shown = [...st.querySelectorAll<Element>("[data-after]")].map(
      (el) => [el, num(el, "data-after") ?? 0, num(el, "data-until")] as const,
    );
    const lives = [...st.querySelectorAll<SVGElement>("[data-live]")].map(
      (el) =>
        [
          el,
          num(el, "data-live") ?? 0,
          cellOf(el.getAttribute("data-a")),
          cellOf(el.getAttribute("data-b")),
        ] as const,
    );
    const lit = [...st.querySelectorAll<Element>("[data-band]")].map(
      (el) => [el, num(el, "data-band") ?? 0] as const,
    );
    const targets = taps.map((id) =>
      st.querySelector<Element>(`[data-tap="${id}"]`),
    );

    // Target centres in stage pixels, as fractions of the stage's box, so a
    // transform on the dialog (its opening scale) does not skew them.
    let pts: Pt[] = [];
    let start: Pt = [0, 0];
    const measure = () => {
      const box = st.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const sx = st.clientWidth / box.width;
      const sy = st.clientHeight / box.height;
      pts = targets.map((el): Pt => {
        const r = el?.getBoundingClientRect();
        if (!r) return [0, 0];
        return [
          (r.left + r.width / 2 - box.left) * sx,
          (r.top + r.height / 2 - box.top) * sy,
        ];
      });
      start = [st.clientWidth * 0.82, st.clientHeight * 0.96];
      const anchor = st
        .querySelector("[data-check-at]")
        ?.getBoundingClientRect();
      if (anchor) {
        ok.style.inset = "auto";
        ok.style.left = `${(anchor.left - box.left) * sx}px`;
        ok.style.top = `${(anchor.top - box.top) * sy}px`;
        ok.style.width = `${anchor.width * sx}px`;
        ok.style.height = `${anchor.height * sy}px`;
      }
    };

    let last: TapFrame | null = null;
    const place = () => {
      const f = last;
      if (!f) return;
      const [x, y] = handAt(start, pts, f);
      h.style.transform = `translate(${x}px, ${y}px)`;
      gl.style.transform = `scale(${gloveScale(f, kinds)})`;
      const i = f.taps - 1;
      const at = pts[i];
      if (f.ripple >= 0 && at && kinds[i] === "tap") {
        rp.style.transform = `translate(${at[0]}px, ${at[1]}px) scale(${0.9 + 0.8 * f.ripple})`;
        rp.style.opacity = String(0.5 * (1 - f.ripple));
      } else rp.style.opacity = "0";
    };

    measure();
    const ro =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            measure();
            place();
          });
    ro?.observe(st);

    const stop = runTap(
      taps.length,
      {
        still: calm,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      },
      (f) => {
        last = f;
        place();
        h.style.opacity = String(f.opacity);
        const fading = f.phase === "fade";
        for (const [el, from, until] of shown)
          el.classList.toggle(
            "is-on",
            !fading &&
              f.taps > from &&
              (until === undefined || f.taps <= until),
          );
        // A drag's outline: from its start cell to the cell the hand is
        // gliding over, while the hand is down.
        for (const [el, s, [ax, ay], [bx, by]] of lives) {
          const on = !fading && f.taps === s + 1;
          el.classList.toggle("is-on", on);
          if (!on) continue;
          const k = f.to === s + 1 ? f.k : 0;
          const fx = ax + (bx - ax) * k;
          const fy = ay + (by - ay) * k;
          el.style.transform = `translate(${Math.min(ax, fx)}px, ${Math.min(ay, fy)}px) scale(${Math.abs(fx - ax) + 1}, ${Math.abs(fy - ay) + 1})`;
        }
        for (const [el, i] of lit) {
          const b = f.bands[i];
          el.classList.toggle("is-on", b === "on" || b === "done");
          el.classList.toggle("is-done", b === "done" || b === "after");
        }
        targets.forEach((el, i) => {
          el?.classList.toggle(
            "is-pressed",
            kinds[i] === "tap" &&
              f.phase === "press" &&
              f.to === i &&
              f.press > 0.3,
          );
        });
        const done = f.phase === "hold" || fading;
        ok.style.opacity = done ? String(f.opacity) : "0";
        ok.classList.toggle("is-on", done);
      },
      bands,
    );
    return () => {
      stop();
      ro?.disconnect();
    };
  }, [replay, taps, kinds, bands, calm]);

  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <div class="demo-stage" ref={stage} aria-hidden="true" inert>
        {children}
        <div class="demo-layer">
          <span ref={check} class="demo-check">
            <span class="demo-check__badge">
              <Icon name="check" size={22} />
            </span>
          </span>
          <span ref={ripple} class="demo-ripple" />
          <span ref={hand} class="demo-hand">
            <span ref={glove} class="demo-tap-glove">
              <Glove />
            </span>
          </span>
        </div>
      </div>
      <p class="demo-text">{text[locale]}</p>
    </div>
  );
}

function Board({ strip, k }: { strip: Strip; k: number }) {
  const first = FIRST_TARGET[k] ?? 0;
  const targets = targetsOf(strip, k);
  const renderCell = (x: number, y: number) => {
    const clue = strip.clues.find((c) => c.x === x && c.y === y);
    return clue ? <ClueDisc n={clue.n} /> : null;
  };
  return (
    <div class="blkg-board" style={`--w:${strip.w}`}>
      <Grid w={strip.w} h={strip.h} renderCell={renderCell}>
        {givenBlocks(strip).map((b) => (
          <BlockShape key={`g${b.x},${b.y}`} {...b} />
        ))}
        {piecesOf(strip).map((p) => (
          <g
            key={`p${p.after}`}
            class="blkg-piece"
            data-after={String(first + p.after)}
            data-until={
              p.until === undefined ? undefined : String(first + p.until)
            }
          >
            <BlockShape {...p} />
          </g>
        ))}
        {strip.moves.map((m, j) => {
          const t = targets.find((tg) => tg.id === `r${k}m${j}a`);
          if (!t) return null;
          return (
            <rect
              key={`l${t.id}`}
              class="blkg-live"
              data-live={String(first + targets.indexOf(t))}
              data-a={`${m[0]},${m[1]}`}
              data-b={`${m[2]},${m[3]}`}
              width={1}
              height={1}
              vector-effect="non-scaling-stroke"
            />
          );
        })}
        {targets.map((t) => (
          <rect
            key={t.id}
            class="blkg-tap"
            data-tap={t.id}
            x={t.x + 0.04}
            y={t.y + 0.04}
            width={0.92}
            height={0.92}
          />
        ))}
      </Grid>
    </div>
  );
}

export default function BlocksGuide({ locale }: GuideProps) {
  return (
    <>
      {/* The demo's scene is hidden from assistive tech: the rules in words */}
      <ul class="blkg-sr">
        {STRIPS.map((s) => (
          <li key={s.rule}>{RULE_TEXT[locale][s.rule]}</li>
        ))}
      </ul>
      <DragDemo
        locale={locale}
        text={TEXT}
        taps={TAPS}
        kinds={KINDS}
        bands={BANDS}
      >
        <ul class="blkg" data-check-at>
          {STRIPS.map((s, k) => (
            <li key={s.rule} class="blkg-rule">
              <span class="blkg-rule__lit" data-band={String(k)}>
                <span class="blkg-rule__on" />
                <span class="blkg-rule__done" />
              </span>
              <Board strip={s} k={k} />
              <span class="blkg-rule__text">{RULE_TEXT[locale][s.rule]}</span>
            </li>
          ))}
        </ul>
      </DragDemo>
    </>
  );
}
