import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  BOARD,
  FILLS,
  LIT,
  READ,
  SIGNS,
  TAPS,
  TEXT,
  UNIT_LABEL,
} from "./guide-data";
import { SignMark } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "latin" guide: a small made-up board drawn with the game's own Grid and
// signs, and a small copy of the pad. The hand fills the two cells a sign
// decides between, then the last cell of a row and of a column, each lit
// while it does. Under it, how to read a sign, each way round.

const N = BOARD.length;
const LINE = Array.from({ length: N }, (_, i) => i);

function Digit({ d, cls }: { d: string; cls: string }) {
  return (
    <text
      class={cls}
      x={0.5}
      y={0.53}
      text-anchor="middle"
      dominant-baseline="central"
      font-size={0.5}
    >
      {d}
    </text>
  );
}

function renderCell(x: number, y: number) {
  const k = FILLS.findIndex((f) => f.x === x && f.y === y);
  const fill = FILLS[k];
  if (!fill) return <Digit d={BOARD[y]?.[x] ?? ""} cls="lag-given" />;
  // Selected from its cell's tap until its digit lands, then the digit.
  return (
    <>
      <rect
        class="lag-sel"
        data-tap={`c${x}${y}`}
        data-during={String(2 * k)}
        x={0.04}
        y={0.04}
        width={0.92}
        height={0.92}
      />
      <g data-after={String(2 * k + 1)}>
        <Digit d={fill.d} cls="lag-user" />
      </g>
    </>
  );
}

/** The cells each band lights: a line, or the cells its sign stands between. */
const BAND_CELLS = LIT.map(({ unit, from, to }) => {
  const f = FILLS[from] ?? { x: 0, y: 0 };
  if (unit === "row") return LINE.map((x) => ({ x, y: f.y }));
  if (unit === "col") return LINE.map((y) => ({ x: f.x, y }));
  return FILLS.slice(from, to + 1);
});

export default function LatinGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
        <div class="lag">
          <div class="lag-tags">
            {LIT.map(({ unit }, k) => (
              <span key={unit} class="lag-tag" data-band={String(k)}>
                {UNIT_LABEL[locale][unit]}
              </span>
            ))}
          </div>
          <div class="lag-board" data-check-at>
            <Grid w={N} h={N} renderCell={renderCell}>
              {BAND_CELLS.map((cells, k) => (
                <g key={LIT[k]?.unit} class="lag-band" data-band={String(k)}>
                  {["lag-band__on", "lag-band__done"].map((cls) => (
                    <g key={cls} class={cls}>
                      {cells.map((c) => (
                        <rect
                          key={`${c.x},${c.y}`}
                          x={c.x + 0.04}
                          y={c.y + 0.04}
                          width={0.92}
                          height={0.92}
                        />
                      ))}
                    </g>
                  ))}
                </g>
              ))}
              {SIGNS.map((s) => (
                <SignMark key={`${s.x},${s.y}${s.side}`} s={s} />
              ))}
            </Grid>
          </div>
          <div class="bf-pad lag-pad">
            {LINE.map((i) => (
              <span key={i} class="bf-pad__key" data-tap={`k${i + 1}`}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {READ.map(({ row, kind, text }) => (
          <li key={row}>
            <span class="lag-read__board" aria-hidden="true">
              <Grid
                w={2}
                h={1}
                renderCell={(x) => <Digit d={row[x] ?? ""} cls="lag-given" />}
              >
                <SignMark s={{ x: 0, y: 0, side: "r", kind }} />
              </Grid>
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
