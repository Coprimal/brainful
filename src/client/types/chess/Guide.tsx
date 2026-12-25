import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import type { ChessData } from "../../../core/types/chess-sim.ts";
import { TapDemo } from "../../help/TapDemo";
import { usePopover } from "../../help/usePopover";
import type { Locale } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import {
  DEMO,
  ESCAPE,
  hasPiece,
  MOVES,
  PIECES,
  RESTS,
  RIGHT,
  RIGHT_TAP,
  RULES,
  type Strip,
  TAPS,
  TEXT,
  WRONG,
  WRONG_TAP,
} from "./guide-data";
import { boardOf, kingOf, type Step, spot, stepsOf } from "./logic.ts";
import { DarkSquares, Missed, Piece, Tint, Way } from "./Shapes.tsx";
import "../../board/board.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "chess" guide: a small board drawn with the game's own pieces. The hand
// gives a check the king walks away from, takes it back and mates; then a strip
// per rule, and a link to how the level's pieces move.

const B = boardOf(DEMO);
const QUEEN = WRONG.from;
const KING = ESCAPE.from;

const slide = ({ from, to }: Step) => {
  const [p, q] = [spot(B, from), spot(B, to)];
  return { "--dx": `${q.x - p.x}px`, "--dy": `${q.y - p.y}px` };
};

/** The board under its pieces, with its frame. */
function Ground({
  rows,
  children,
  over,
}: {
  rows: string[];
  children?: ComponentChildren;
  over?: ComponentChildren;
}) {
  const b = boardOf({ rows, moves: 1 });
  return (
    <svg
      class="chessg-board"
      viewBox={`-0.05 -0.05 ${b.w + 0.1} ${b.h + 0.1}`}
      aria-hidden="true"
    >
      <rect class="bf-bg" width={b.w} height={b.h} />
      <DarkSquares b={b} />
      {children}
      <rect class="bf-outline" width={b.w} height={b.h} rx={0.06} />
      {over}
    </svg>
  );
}

const Place = ({ i, children }: { i: number; children: ComponentChildren }) => {
  const { x, y } = spot(B, i);
  return <g transform={`translate(${x} ${y})`}>{children}</g>;
};

function Demo() {
  const ways = stepsOf(B, B.start, "white").filter((s) => s.from === QUEEN);
  return (
    <div class="chessg-demo">
      <Ground
        rows={DEMO.rows}
        over={
          <>
            <Place i={kingOf(B.start, "white")}>
              <Piece piece="K" />
            </Place>
            <Place i={KING}>
              <g
                class="chessg-move is-answer"
                data-during={WRONG_TAP}
                style={slide(ESCAPE)}
              >
                <g class="chessg-fall" data-after={RIGHT_TAP}>
                  <Piece piece="k" />
                </g>
                <g class="chessg-missed" data-during={WRONG_TAP}>
                  <Missed />
                </g>
              </g>
            </Place>
            <Place i={QUEEN}>
              <g
                class="chessg-move"
                data-during={WRONG_TAP}
                style={slide(WRONG)}
              >
                <g
                  class="chessg-move"
                  data-after={RIGHT_TAP}
                  style={slide(RIGHT)}
                >
                  <Piece piece="Q" />
                </g>
              </g>
            </Place>
            {/* Where the hand goes: the squares, which stay put */}
            {[QUEEN, WRONG.to, RIGHT.to].map((i) => (
              <rect
                key={i}
                data-tap={`c${i}`}
                {...spot(B, i)}
                width={1}
                height={1}
                fill="none"
              />
            ))}
          </>
        }
      >
        <g class="chessg-landed" data-after={RIGHT_TAP}>
          <Tint b={B} i={KING} kind="check" />
        </g>
        {[WRONG_TAP - 1, RIGHT_TAP - 1].map((tap) => (
          <g key={tap} data-during={tap}>
            {ways.map((s) => (
              <Way key={s.to} b={B} i={s.to} takes={false} />
            ))}
          </g>
        ))}
      </Ground>
      <span class="chessg-undo" data-tap="undo" data-check-at>
        <Icon name="undo" size={18} />
      </span>
    </div>
  );
}

/** A still board, `cell` px a square. */
function Still({
  rows,
  cell,
  mark,
}: {
  rows: string[];
  cell: number;
  mark?: Strip["mark"];
}) {
  const b = boardOf({ rows, moves: 1 });
  const king = kingOf(b.start, "black");
  return (
    <span style={{ width: `${b.w * cell}px` }}>
      <Ground
        rows={rows}
        over={b.start.map((piece, i) => {
          if (piece === ".") return null;
          const { x, y } = spot(b, i);
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <Piece piece={piece} />
              {mark === "missed" && i === king && <Missed />}
            </g>
          );
        })}
      >
        {mark === "check" && <Tint b={b} i={king} kind="check" />}
      </Ground>
    </span>
  );
}

/** A board with one piece, and the squares it can go to. */
function Reach({ rows }: { rows: string[] }) {
  const b = boardOf({ rows, moves: 1 });
  // There is no white king on it, so nothing can leave one in check.
  const ways = stepsOf(b, b.start, "white");
  return (
    <Ground
      rows={rows}
      over={b.start.map((piece, i) => {
        if (piece === ".") return null;
        const { x, y } = spot(b, i);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <Piece piece={piece} />
          </g>
        );
      })}
    >
      {ways.map((s) => (
        <Tint key={s.to} b={b} i={s.to} kind="way" />
      ))}
    </Ground>
  );
}

/** A link that opens the pictures of how the pieces move. */
function Moves({ locale, data }: { locale: Locale; data?: ChessData }) {
  const { open, toggle, button, pop } = usePopover();
  const id = useId();
  const pieces = PIECES.filter(({ of }) => hasPiece(data, of));
  // Four stand two by two, else three in a row.
  const cols = pieces.length === 4 ? 2 : Math.min(pieces.length, 3);
  return (
    <div class="chessg-moves">
      <button
        ref={button}
        type="button"
        class="chessg-more"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {MOVES[locale]}
      </button>
      {open && (
        <div ref={pop} id={id} class="help-pop">
          <ul class="chessg-pieces" style={{ "--cols": cols }}>
            {pieces.map(({ name, rows }) => (
              <li key={name.en}>
                <Reach rows={rows} />
                <span>{name[locale]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function ChessGuide({ locale, data }: GuideProps) {
  const level = data as ChessData | undefined;
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={RESTS}>
        <Demo />
      </TapDemo>
      <ul class="guide-rules">
        {RULES.filter(({ of }) => hasPiece(level, of)).map(
          ({ text, strip: { rows, next, mark } }) => (
            <li key={text.en}>
              <span class="chessg-strip" aria-hidden="true">
                <Still rows={rows} cell={21} mark={mark} />
                {next && (
                  <>
                    <svg
                      class="chessg-arrow"
                      viewBox="0 0 10 10"
                      aria-hidden="true"
                    >
                      <path d="M1.500 5H8.500M5.700 2.200L8.500 5L5.700 7.800" />
                    </svg>
                    <Still rows={next} cell={21} />
                  </>
                )}
              </span>
              <span>{text[locale]}</span>
            </li>
          ),
        )}
      </ul>
      <Moves locale={locale} data={level} />
    </>
  );
}
