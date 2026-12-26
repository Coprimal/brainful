import { PIECE } from "../iq/shape.ts";
import "./doors.css";

/** One after the other: the logo's, without its red, which would warn. */
const COLORS = ["sky", "mint", "sun"] as const;

type Props = {
  no: number;
  /** `soon`: only the frame, as the door is not made yet. */
  look?: "locked" | "soon";
};

/** A closed door with its number. In a link it opens a little on hover. */
export function DoorArt({ no, look }: Props) {
  const color = COLORS[(no - 1) % COLORS.length];
  return (
    <svg
      class="door-art"
      viewBox="0 0 120 172"
      // Grey when it is locked.
      style={
        look
          ? undefined
          : {
              "--door": `var(--${color})`,
              "--door-dark": `var(--${color}-600)`,
            }
      }
      aria-hidden="true"
      focusable="false"
    >
      <rect class="door-art__step" y="160" width="120" height="10" rx="5" />
      <path
        class="door-art__frame"
        d="M8 160V16A10 10 0 0 1 18 6H102A10 10 0 0 1 112 16V160Z"
      />
      <path
        class={look === "soon" ? "door-art__empty" : "door-art__behind"}
        d="M17 160V18A3 3 0 0 1 20 15H100A3 3 0 0 1 103 18V160Z"
      />
      {look !== "soon" && (
        <g class="door-art__leaf">
          <path
            class="door-art__wood"
            d="M17 160V18A3 3 0 0 1 20 15H100A3 3 0 0 1 103 18V160Z"
          />
          <rect
            class="door-art__plate"
            x="32"
            y="29"
            width="56"
            height="32"
            rx="6"
          />
          <text class="door-art__no" x="60" y="52.5">
            {no}
          </text>
          {look === "locked" ? (
            <g class="door-art__lock">
              <path d="M50 104V95A10 10 0 0 1 70 95V104" />
              <rect x="43" y="103" width="34" height="27" rx="5" />
              <circle cx="60" cy="116.5" r="3.5" />
            </g>
          ) : (
            <>
              <path
                class="door-art__piece"
                transform="translate(38 94) scale(0.44)"
                d={PIECE}
              />
              <circle class="door-art__knob" cx="93" cy="96" r="4.5" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}
