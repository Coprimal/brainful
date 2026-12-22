import { useRef, useState } from "preact/hooks";
import { TapDemo } from "../../help/TapDemo";
import type { Locale } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { LESSONS, type Lesson, sceneOf } from "./guide-data";
import { colorOf, panelOf, TILE } from "./logic.ts";
import { Code, Floor, Put, Robot, RowNumber, STAR, Tool } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "robot" guide: a tab per lesson (the basics, the numbers, the colors),
// each a made-up floor drawn with the game's own pieces. The hand fills the
// slots and presses Run, then the robot goes its way: the keyframes come from
// the game's own run (guide-data.ts). Under it that lesson's rules.

const RUN_TEXT = { en: "Run", vi: "Chạy" };
const PAD = 0.06;

const SCENES = LESSONS.map((lesson) => {
  const scene = sceneOf(lesson);
  // Which taps put the color and the command into each slot.
  let tap = 0;
  const rows = lesson.demo.solution.map((codes) =>
    codes.map((code) => ({
      code,
      color: colorOf(code) && tap++,
      command: tap++,
    })),
  );
  return { lesson, ...scene, rows, panel: panelOf(lesson.demo) };
});

const box = (w: number, h: number) =>
  `${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}`;

function Demo({ index, locale }: { index: number; locale: Locale }) {
  const scene = SCENES[index];
  if (!scene) return null;
  const { lesson, taps, bands, film, ms, stars, css, rows, panel } = scene;
  const { demo, id, text } = lesson;
  const run = `${taps.length - 1}`;
  const start = film.frames[0];
  const w = demo.rows[0]?.length ?? 1;
  const h = demo.rows.length;
  /** A part that moves with the run, by the keyframes of that name. */
  const moves = (name: string, transform?: string) => ({
    "data-after": run,
    style: { "--run": `${id}-${name}`, "--run-ms": `${ms}ms`, transform },
  });
  return (
    <TapDemo locale={locale} text={text} taps={taps} bands={bands}>
      <style>{css}</style>
      <div class="robotg">
        <svg
          class="robotg-map"
          viewBox={box(w, h)}
          style={{ width: `${(w + 2 * PAD) * 2.4}rem` }}
          aria-hidden="true"
          data-check-at
        >
          <Floor
            rows={demo.rows}
            marks={panel.tools.some((t) => colorOf(t.tool))}
          />
          {stars.map(({ x, y, at }) => (
            <Put key={`${x} ${y}`} x={x + 0.5} y={y + 0.5}>
              <path
                class="robot-star robotg-star"
                data-after={run}
                style={{ "--at": `${at}ms` }}
                d={STAR}
              />
            </Put>
          ))}
          <Put x={0.5} y={0.5}>
            {/* It stands at the start before it goes */}
            <g
              class="robotg-go"
              {...moves("move", `translate(${start?.x}px, ${start?.y}px)`)}
            >
              <g
                class="robotg-go"
                {...moves("turn", `rotate(${start?.angle}deg)`)}
              >
                <Robot />
              </g>
            </g>
          </Put>
        </svg>
        <svg
          class="robotg-panel"
          viewBox={box(panel.w, panel.h)}
          style={{ width: `${(panel.w + 2 * PAD) * 2}rem` }}
          aria-hidden="true"
        >
          {panel.rows.map((r, row) => {
            const strip = { x: r.x, y: r.y, width: r.w, height: r.h, rx: 0.24 };
            return (
              <g key={row}>
                <rect class="robotg-strip" {...strip} />
                {row > 0 && (
                  <rect
                    class="robotg-lit robotg-called"
                    {...moves(`row-${row}`)}
                    {...strip}
                  />
                )}
                <Put {...r.badge}>
                  <RowNumber n={`${row + 1}`} />
                </Put>
                {rows[row]?.map(({ code, color, command }, slot) => (
                  <Put key={slot} {...panel.slot({ row, slot })}>
                    <Code code="" />
                    {color !== null && (
                      <g data-after={`${color}`}>
                        <Code code={colorOf(code) ?? ""} />
                      </g>
                    )}
                    <g data-after={`${command}`}>
                      <Code code={code} />
                    </g>
                  </Put>
                ))}
                <Put {...panel.slot({ row, slot: 0 })}>
                  <rect
                    class="robotg-lit robotg-now"
                    {...moves(`ring-${row}`)}
                    x={-TILE / 2}
                    y={-TILE / 2}
                    width={TILE}
                    height={TILE}
                    rx={0.18}
                  />
                </Put>
              </g>
            );
          })}
          {panel.tools.map(({ tool, x, y }) => (
            <Put key={tool} x={x} y={y}>
              <g data-tap={tool}>
                <Tool tool={tool} />
              </g>
            </Put>
          ))}
        </svg>
        <span class="btn btn--primary btn--sm robotg-run" data-tap="run">
          <Icon name="play" size={14} />
          {RUN_TEXT[locale]}
        </span>
      </div>
    </TapDemo>
  );
}

function Rules({ rules, locale }: { rules: Lesson["rules"]; locale: Locale }) {
  return (
    <ul class="guide-rules">
      {rules.map(({ codes, text }) => (
        <li key={codes.join()}>
          <span class="robotg-rule">
            <svg
              viewBox={box(codes.length, 1)}
              style={{ width: `${codes.length * 32}px` }}
              aria-hidden="true"
            >
              {codes.map((code, i) => (
                <Put key={code} x={i + 0.5} y={0.5}>
                  <Code code={code} />
                </Put>
              ))}
            </svg>
          </span>
          <span>{text[locale]}</span>
        </li>
      ))}
    </ul>
  );
}

export default function RobotGuide({ locale }: GuideProps) {
  const [on, setOn] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const lesson = LESSONS[on];
  /** The arrow keys go through the tabs, around the ends. */
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const next = (on + by + LESSONS.length) % LESSONS.length;
    setOn(next);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  };
  return (
    <>
      <div
        ref={tabs}
        class="robotg-tabs"
        role="tablist"
        aria-labelledby="help-title"
        onKeyDown={onKeyDown}
      >
        {LESSONS.map(({ id, name }, i) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`robotg-tab-${id}`}
            aria-selected={i === on}
            aria-controls="robotg-lesson"
            tabIndex={i === on ? 0 : -1}
            onClick={() => setOn(i)}
          >
            {name[locale]}
          </button>
        ))}
      </div>
      <div
        id="robotg-lesson"
        class="robotg-lesson"
        role="tabpanel"
        aria-labelledby={`robotg-tab-${lesson?.id}`}
      >
        {/* A new demo per tab: it starts from the beginning */}
        <Demo key={on} index={on} locale={locale} />
        {lesson && <Rules rules={lesson.rules} locale={locale} />}
      </div>
    </>
  );
}
