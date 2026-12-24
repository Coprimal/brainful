import type { ComponentChildren } from "preact";
import { nextStep, type Outcome, SIZE } from "../../core/iq.ts";
import type { Difficulty } from "../../core/level.ts";
import { useT } from "../i18n";
import { type ClientType, clientTypes } from "../types/registry";
import { Icon } from "../ui/Icon";
import { useMark } from "./Result";
import type { Done } from "./state.ts";
import "./page.css";

const ROWS: readonly Difficulty[] = ["hard", "medium", "easy"];

/** A test with some of everything, for those who have not taken one. */
const SAMPLE: readonly Outcome[] = [2, 3, 0, 1, 1, 0, 0, 2, 3, 1];
const SAMPLE_TYPES: ClientType[] = Object.values(clientTypes).slice(0, SIZE);

/** The row of each puzzle, by the rule that chose it (nextStep of core/iq.ts). */
function rowsOf(outcomes: readonly (Outcome | undefined)[]): number[] {
  let label: Difficulty = "medium";
  return outcomes.map((outcome) => {
    const row = ROWS.indexOf(label);
    label = nextStep(label, outcome ?? 0);
    return row;
  });
}

/** One puzzle at its height: checked when solved, paler when not. */
function Step({
  art: Art,
  row,
  i,
  solved,
  text,
}: {
  art?: ClientType["art"];
  row: number;
  i: number;
  solved: boolean;
  text?: string;
}) {
  return (
    <li class="iq-step" data-tip={text} style={{ "--row": row, "--i": i }}>
      <span class="iq-step__art" data-missed={!solved || undefined}>
        {Art && <Art size={40} />}
      </span>
      {solved && (
        <span class="iq-step__check">
          <Icon name="check" size={10} />
        </span>
      )}
      {text && <span class="sr-only">{text}</span>}
    </li>
  );
}

function Track({
  rows,
  label,
  children,
}: {
  rows: number[];
  /** Without one it is only a picture. */
  label?: string;
  children: ComponentChildren;
}) {
  const t = useT();
  const line = rows.map((row, i) => `${i + 0.5} ${row}`).join("L");
  return (
    <div class="iq-path" aria-hidden={label ? undefined : "true"}>
      <div class="iq-path__labels" aria-hidden="true">
        {ROWS.map((row) => (
          <span key={row}>{t(`difficulty.${row}`)}</span>
        ))}
      </div>
      <div class="iq-path__steps">
        <svg
          class="iq-path__line"
          viewBox={`0 0 ${rows.length} 2`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            class="iq-path__level"
            d={`M0 0H${rows.length}M0 1H${rows.length}M0 2H${rows.length}`}
          />
          <path class="iq-path__way" d={`M${line}`} />
        </svg>
        <ol aria-label={label}>{children}</ol>
      </div>
    </div>
  );
}

/** How a test goes: a solved puzzle leads up, an unsolved one down. */
export function SamplePath() {
  const rows = rowsOf(SAMPLE);
  return (
    <Track rows={rows}>
      {SAMPLE.map((outcome, i) => (
        <Step
          key={i}
          i={i}
          row={rows[i]}
          art={SAMPLE_TYPES[i].art}
          solved={outcome > 0}
        />
      ))}
    </Track>
  );
}

function DoneStep({
  i,
  row,
  done,
}: {
  i: number;
  row: number;
  done: Done | undefined;
}) {
  const { art, text } = useMark(i + 1, done);
  return (
    <Step i={i} row={row} art={art} solved={!!done?.outcome} text={text} />
  );
}

/** The way a test went; what is missing in `done` was never started. */
export function DonePath({ done, size }: { done: Done[]; size: number }) {
  const t = useT();
  const rows = rowsOf(Array.from({ length: size }, (_, i) => done[i]?.outcome));
  return (
    <Track rows={rows} label={t("iq.marks", { size: String(size) })}>
      {rows.map((row, i) => (
        <DoneStep key={i} i={i} row={row} done={done[i]} />
      ))}
    </Track>
  );
}
