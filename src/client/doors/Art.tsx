import type { ArtProps } from "../types/registry";
import { doorColors, doorLook } from "./looks.ts";
import "./doors.css";

type Props = {
  no: number;
  /** `soon`: only the frame, as the door is not made yet. */
  look?: "locked" | "soon";
};

/** A closed door with its number. In a link it opens a little on hover. */
export function DoorArt({ no, look }: Props) {
  const { sign, frame, leaf } = doorLook(no);
  return (
    <svg
      class="door-art"
      viewBox="0 0 120 172"
      // Grey when it is locked.
      style={look ? undefined : doorColors(no)}
      aria-hidden="true"
      focusable="false"
    >
      <rect class="door-art__step" y="160" width="120" height="10" rx="5" />
      <path class="door-art__frame" d={frame} />
      <path
        class={look === "soon" ? "door-art__empty" : "door-art__behind"}
        d={leaf}
      />
      {look !== "soon" && (
        <g class="door-art__leaf">
          <path class="door-art__wood" d={leaf} />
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
                class="door-art__sign"
                transform="translate(38 94) scale(0.44)"
                d={sign}
              />
              <circle class="door-art__knob" cx="93" cy="96" r="4.5" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

/** Only the door's leaf, for the top bar: a little shorter, its sign larger. */
export function DoorIcon({ no, size = 48 }: ArtProps & { no: number }) {
  const { sign, leaf } = doorLook(no);
  return (
    <svg
      class="door-icon"
      viewBox="17 15 86 108"
      height={size}
      style={doorColors(no)}
      aria-hidden="true"
      focusable="false"
    >
      <path class="door-art__wood" d={leaf} />
      <path
        class="door-icon__sign"
        transform="translate(31 41) scale(0.54)"
        d={sign}
      />
      <circle class="door-art__knob" cx="94" cy="98" r="4.5" />
    </svg>
  );
}
