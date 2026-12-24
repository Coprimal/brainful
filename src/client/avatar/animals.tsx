import type { ComponentChildren, JSX } from "preact";
import type { Animal } from "../../core/avatar.ts";

// The heads of the avatars, one per animal, and the mask of a player without
// one. Flat shapes in a 48 x 48 box, inside its circle; colours are the
// classes of avatar.css. Each has one feature that tells it apart at 28 px.

/** The same shapes on the left (as drawn) and mirrored on the right. */
function Pair({ children }: { children: ComponentChildren }) {
  return (
    <>
      {children}
      <g transform="matrix(-1 0 0 1 48 0)">{children}</g>
    </>
  );
}

/** Both eyes: the same on every animal, only their place differs. */
function Eyes({ y, gap = 7.5 }: { y: number; gap?: number }) {
  return [24 - gap, 24 + gap].map((x) => (
    <g key={x} transform={`translate(${x} ${y})`}>
      <circle r="2.7" class="avatar-ink" />
      <circle cx="-0.8" cy="-0.9" r="0.95" class="avatar-white" />
    </g>
  ));
}

/** A small nose, and the mouth under it. */
function Nose({ y, fill = "ink" }: { y: number; fill?: "ink" | "pink" }) {
  return (
    <g transform={`translate(24 ${y})`}>
      <path
        d="M-2.5 -1.6H2.5Q3.5 -1.4 2.8 -0.4L1 1.4Q0 2.2 -1 1.4L-2.8 -0.4Q-3.5 -1.4 -2.5 -1.6Z"
        class={`avatar-${fill}`}
      />
      <path d="M-3.6 3.3Q-1.7 5.2 0 3.3Q1.7 5.2 3.6 3.3" class="avatar-line" />
    </g>
  );
}

/** A point `r` from the middle (x, y), `turn` of a full turn from the top. */
function around(x: number, y: number, r: number, turn: number): string {
  const a = turn * 2 * Math.PI;
  return `${(x + r * Math.sin(a)).toFixed(1)} ${(y - r * Math.cos(a)).toFixed(1)}`;
}

/** A round cloud: `n` bumps around a circle (fur, wool). */
function cloud(x: number, y: number, r: number, n: number): string {
  const bump = (r * Math.sin(Math.PI / n) * 1.15).toFixed(1);
  const to = Array.from(
    { length: n },
    (_, i) => `A${bump} ${bump} 0 0 1 ${around(x, y, r, (i + 1) / n)}`,
  );
  return `M${around(x, y, r, 0)}${to.join("")}Z`;
}

/** `n` spikes over the top, from radius `r` out to `tip`; `turn` of a circle. */
function spikes(
  x: number,
  y: number,
  r: number,
  tip: number,
  n: number,
  turn: number,
): string {
  const at = (i: number) => (i / n - 0.5) * turn;
  const to = Array.from(
    { length: n },
    (_, i) =>
      `L${around(x, y, tip, at(i + 0.5))}L${around(x, y, r, at(i + 1))}`,
  );
  return `M${around(x, y, r, at(0))}${to.join("")}Z`;
}

const MANE = cloud(24, 24, 18, 11);
const WOOL = cloud(24, 23.5, 17.5, 11);
const TUFT = cloud(24, 15.5, 6, 7);
const KOALA_EAR = cloud(11.2, 21, 7.6, 8);
const QUILLS = spikes(24, 27, 15, 21.5, 9, 0.62);

export const ANIMAL_HEADS: Record<Animal, () => JSX.Element> = {
  // Big ears, white cheeks down to a pointed chin
  fox: () => (
    <>
      <Pair>
        <path d="M7 24L9 9Q9.3 7 11 8L23 16Z" class="avatar-orange" />
        <path d="M10.5 17L11.5 11.5L17 15Z" class="avatar-ink" />
      </Pair>
      <path
        d="M24 43C19 41 5.5 35 5.5 25.5C5.5 17 14 13.5 24 13.5S42.5 17 42.5 25.5C42.5 35 29 41 24 43Z"
        class="avatar-orange"
      />
      <path
        d="M24 43C19 41 5.5 35 5.5 25.8C13 24 21 28 24 34.5C27 28 35 24 42.5 25.8C42.5 35 29 41 24 43Z"
        class="avatar-white"
      />
      <Eyes y={25} gap={8} />
      <ellipse cx="24" cy="38" rx="3" ry="2.3" class="avatar-ink" />
    </>
  ),

  // Pointed ears, whiskers
  cat: () => (
    <>
      <Pair>
        <path d="M7 26L8.3 9.8Q8.6 7.7 10.4 8.7L22 16Z" class="avatar-grey" />
        <path d="M10.8 18L11.3 13L17 16.5Z" class="avatar-pink" />
      </Pair>
      <ellipse cx="24" cy="27.5" rx="17.5" ry="14.5" class="avatar-grey" />
      <ellipse cx="24" cy="34" rx="7" ry="5" class="avatar-white" />
      <Eyes y={25.5} gap={8.5} />
      <Nose y={31.5} fill="pink" />
      <Pair>
        <path d="M13 31.5L4.5 30M13 35L6 36.5" class="avatar-line" />
      </Pair>
    </>
  ),

  // Long ears that hang at the sides, a patch on one eye
  dog: () => (
    <>
      <path
        d="M24 8C34 8 38 14 38 24C38 36 33 42 24 42S10 36 10 24C10 14 14 8 24 8Z"
        class="avatar-white"
      />
      <circle cx="31.5" cy="22.5" r="6" class="avatar-tan" />
      <Pair>
        <path
          d="M17 8.5C10 7.5 4 14 4 24C4 31 6 35.5 8.5 35.5C12 35.5 13 29 13 23C13 17 14 12 17 8.5Z"
          class="avatar-brown"
        />
      </Pair>
      <Eyes y={23} />
      <ellipse cx="24" cy="29.5" rx="4.2" ry="3" class="avatar-ink" />
      <path
        d="M24 32V34.5M19 34Q21.5 37 24 34.5Q26.5 37 29 34"
        class="avatar-line"
      />
    </>
  ),

  // Small round ears on top, a light muzzle
  bear: () => (
    <>
      <Pair>
        <circle cx="11.3" cy="13.3" r="5.4" class="avatar-brown" />
        <circle cx="11.8" cy="13.8" r="2.7" class="avatar-cream" />
      </Pair>
      <ellipse cx="24" cy="26.5" rx="17" ry="15.5" class="avatar-brown" />
      <ellipse cx="24" cy="33" rx="7.5" ry="6" class="avatar-cream" />
      <Eyes y={24.5} gap={8.5} />
      <Nose y={31} />
    </>
  ),

  // White, with dark ears and eye patches
  panda: () => (
    <>
      <Pair>
        <circle cx="11.5" cy="13.5" r="5.7" class="avatar-dark" />
      </Pair>
      <ellipse cx="24" cy="26.5" rx="18.5" ry="15.5" class="avatar-white" />
      <Pair>
        <ellipse
          cx="15"
          cy="26.5"
          rx="4.8"
          ry="6"
          transform="rotate(35 15 26.5)"
          class="avatar-steel"
        />
      </Pair>
      <Eyes y={25.5} gap={8.5} />
      <Nose y={33} />
    </>
  ),

  // Long ears, straight up
  rabbit: () => (
    <>
      <Pair>
        <rect
          x="12.5"
          y="4.5"
          width="8.5"
          height="24"
          rx="4.25"
          transform="rotate(-6 17 28)"
          class="avatar-white"
        />
        <rect
          x="15"
          y="8"
          width="3.5"
          height="15"
          rx="1.75"
          transform="rotate(-6 17 28)"
          class="avatar-pink"
        />
      </Pair>
      <ellipse cx="24" cy="31" rx="15" ry="12" class="avatar-white" />
      <Eyes y={29.5} />
      <Nose y={34} fill="pink" />
    </>
  ),

  // Fluffy ears at the sides, a tall dark nose
  koala: () => (
    <>
      <Pair>
        <path d={KOALA_EAR} class="avatar-grey" />
        <circle cx="10.7" cy="21.5" r="4.8" class="avatar-mist" />
      </Pair>
      <ellipse cx="24" cy="27.5" rx="13.5" ry="14.5" class="avatar-grey" />
      <Eyes y={25} gap={8} />
      <ellipse cx="24" cy="30" rx="4" ry="6" class="avatar-ink" />
    </>
  ),

  // Round ears, dark stripes
  tiger: () => (
    <>
      <Pair>
        <circle cx="11.3" cy="13.3" r="5.4" class="avatar-amber" />
        <circle cx="11.8" cy="13.8" r="2.6" class="avatar-ink" />
      </Pair>
      <ellipse cx="24" cy="26.5" rx="18" ry="15.5" class="avatar-amber" />
      <ellipse cx="24" cy="34" rx="9" ry="6.5" class="avatar-white" />
      <path d="M22.5 11H25.5L24 19.5Z" class="avatar-ink" />
      <Pair>
        <path
          d="M16 13L19 11.5L19.5 18ZM6 23.5L6.5 20.5L12 24ZM6.7 32L6 29L12.5 30Z"
          class="avatar-ink"
        />
      </Pair>
      <Eyes y={25} gap={8.5} />
      <Nose y={32} />
    </>
  ),

  // A full mane
  lion: () => (
    <>
      <path d={MANE} class="avatar-rust" />
      <Pair>
        <circle cx="13.5" cy="15" r="4" class="avatar-yellow" />
      </Pair>
      <circle cx="24" cy="25" r="13" class="avatar-yellow" />
      <ellipse cx="24" cy="31.5" rx="6.5" ry="5" class="avatar-white" />
      <Eyes y={24} gap={6.5} />
      <Nose y={29.5} />
    </>
  ),

  // Round ears at the height of the eyes, a heart-shaped face
  monkey: () => (
    <>
      <Pair>
        <circle cx="8" cy="25" r="6" class="avatar-brown" />
        <circle cx="8" cy="25" r="3.3" class="avatar-cream" />
      </Pair>
      <circle cx="24" cy="24" r="16.5" class="avatar-brown" />
      <Pair>
        <circle cx="18" cy="23" r="7" class="avatar-cream" />
      </Pair>
      <ellipse cx="24" cy="31" rx="11.5" ry="8.5" class="avatar-cream" />
      <Eyes y={24} gap={6} />
      <path
        d="M18.5 32Q24 37.5 29.5 32M22.8 28.5V28.6M25.2 28.5V28.6"
        class="avatar-line"
      />
    </>
  ),

  // Eyes on top, a wide mouth
  frog: () => (
    <>
      <Pair>
        <circle cx="13.5" cy="15" r="7.5" class="avatar-green" />
      </Pair>
      <ellipse cx="24" cy="28.5" rx="19" ry="13" class="avatar-green" />
      <Pair>
        <circle cx="13.5" cy="15" r="5" class="avatar-white" />
      </Pair>
      <Eyes y={15.5} gap={10.5} />
      <path
        d="M12 29Q24 39 36 29M22 24.5V24.6M26 24.5V24.6"
        class="avatar-line"
      />
    </>
  ),

  // A snout with two holes, folded ears
  pig: () => (
    <>
      <ellipse cx="24" cy="26" rx="18" ry="15.5" class="avatar-pink" />
      <Pair>
        <path d="M8 9Q15 7.5 20 13Q16 21 9.5 20Q6 14 8 9Z" class="avatar-red" />
      </Pair>
      <Eyes y={24} gap={10} />
      <ellipse cx="24" cy="31" rx="8" ry="6" class="avatar-red" />
      <Pair>
        <ellipse cx="21" cy="31" rx="1.5" ry="2.4" class="avatar-ink" />
      </Pair>
    </>
  ),

  // Horns, a patch, a pink muzzle
  cow: () => (
    <>
      <Pair>
        <path
          d="M14 15.5C10 14.5 8.3 11.5 9.7 7.5C12 9.5 14.5 9.5 18.5 10Z"
          class="avatar-brown"
        />
        <path
          d="M14 18C10 15 5 16 3.5 19.5C5 24.5 9 26 14 25Z"
          class="avatar-white"
        />
      </Pair>
      <path
        d="M24 9C34 9 37 15 36.5 23C36 34 33 41 24 41S12 34 11.5 23C11 15 14 9 24 9Z"
        class="avatar-white"
      />
      <path
        d="M37 17.5C34.5 13.5 27 14.5 25.8 20C24.8 26.5 31 29.5 36 25.5Z"
        class="avatar-brown"
      />
      <Eyes y={22} />
      <ellipse cx="24" cy="35" rx="12" ry="7.5" class="avatar-pink" />
      <Pair>
        <ellipse cx="20" cy="34.5" rx="1.7" ry="2.2" class="avatar-ink" />
      </Pair>
    </>
  ),

  // Very large ears, a small pointed face
  mouse: () => (
    <>
      <Pair>
        <circle cx="13" cy="16.5" r="8.7" class="avatar-white" />
        <circle cx="13" cy="16.5" r="5.8" class="avatar-pink" />
      </Pair>
      <path
        d="M24 43C19 42 10 36 10 28.5C10 21.5 16 18 24 18S38 21.5 38 28.5C38 36 29 42 24 43Z"
        class="avatar-white"
      />
      <Eyes y={29} gap={6.5} />
      <Pair>
        <path d="M17 36L9 35M17.5 39L11 41" class="avatar-line" />
      </Pair>
      <circle cx="24" cy="40.5" r="2.7" class="avatar-red" />
    </>
  ),

  // Dark head, white face, orange beak
  penguin: () => (
    <>
      <circle cx="24" cy="24.5" r="19" class="avatar-dark" />
      <Pair>
        <circle cx="17" cy="24" r="8" class="avatar-white" />
      </Pair>
      <path d="M9 24H39C39 35 34 41 24 41S9 35 9 24Z" class="avatar-white" />
      <Eyes y={25} />
      <path
        d="M18.5 30Q24 26.5 29.5 30Q27 35 24 35.5Q21 35 18.5 30Z"
        class="avatar-orange"
      />
    </>
  ),

  // Large round eyes, tufts, a beak
  owl: () => (
    <>
      <path
        d="M10 7L17.5 13Q24 11.5 30.5 13L38 7Q42 14 42 25C42 36 35 42.5 24 42.5S6 36 6 25Q6 14 10 7Z"
        class="avatar-tan"
      />
      <Pair>
        <circle cx="15.7" cy="24" r="8.3" class="avatar-white" />
      </Pair>
      <Eyes y={24} gap={8} />
      <path d="M20.5 28.5Q24 26.5 27.5 28.5L24 35.5Z" class="avatar-yellow" />
    </>
  ),

  // A red comb and wattle, a short beak
  chicken: () => (
    <>
      <path
        d="M15 16C13 9 17 7 19.5 9C20 3.5 28 3.5 28.5 9C31 7 35 9 33 16Z"
        class="avatar-red"
      />
      <path
        d="M24 12C34 12 39 20 39 28C39 37 33 42 24 42S9 37 9 28C9 20 14 12 24 12Z"
        class="avatar-white"
      />
      <path
        d="M24 33C28 34 28.5 40.5 24 40.5S20 34 24 33Z"
        class="avatar-red"
      />
      <path d="M18.5 29Q24 23.5 29.5 29L24 35.5Z" class="avatar-orange" />
      <Eyes y={25} gap={8} />
    </>
  ),

  // A wide flat bill
  duck: () => (
    <>
      <path
        d="M24 13C20 9 21 5 25 3.5C25 6 26 6.5 29.5 6C29.5 9 27 12 24 13Z"
        class="avatar-yellow"
      />
      <ellipse cx="24" cy="26" rx="17" ry="16.5" class="avatar-yellow" />
      <path
        d="M24 25.5C27.5 25.5 28 29 32.5 30C38.5 31.5 38.5 38 33 39Q24 41 15 39C9.5 38 9.5 31.5 15.5 30C20 29 20.5 25.5 24 25.5Z"
        class="avatar-orange"
      />
      <Eyes y={22} gap={8.5} />
      <path d="M22.4 30.5V31M25.6 30.5V31" class="avatar-line" />
    </>
  ),

  // Wide ears and a trunk
  elephant: () => (
    <>
      <Pair>
        <path
          d="M18 13C10 6.5 2.5 12 3 21C3.5 30 8 35.5 12 35C15.5 34.5 17 29 18 26Z"
          class="avatar-steel"
        />
      </Pair>
      <ellipse cx="24" cy="21" rx="12.5" ry="13" class="avatar-grey" />
      <path
        d="M18.5 26V35C18.5 41 22 44.5 27.5 44.5C32.5 44.5 35.5 41.5 35.5 38A2.4 2.4 0 0 0 30.7 38C30.7 39.3 29.8 40 28.7 40C27.5 40 27.5 38.5 28 36L29.5 26Z"
        class="avatar-grey"
      />
      <Eyes y={22} gap={7} />
      <path
        d="M20.5 32H24.5M20.8 36H24.5"
        class="avatar-line avatar-line--crease"
      />
    </>
  ),

  // A huge muzzle with two teeth, tiny ears
  hippo: () => (
    <>
      <Pair>
        <circle cx="13.5" cy="10" r="3.5" class="avatar-mauve" />
        <rect
          x="15"
          y="37"
          width="5"
          height="6"
          rx="1.5"
          class="avatar-white"
        />
      </Pair>
      <ellipse cx="24" cy="20.5" rx="14" ry="13.5" class="avatar-mauve" />
      <rect
        x="5"
        y="24"
        width="38"
        height="15.5"
        rx="7.7"
        class="avatar-orchid"
      />
      <Eyes y={18} gap={7} />
      <Pair>
        <ellipse cx="17" cy="28.5" rx="2.4" ry="1.8" class="avatar-mauve" />
      </Pair>
    </>
  ),

  // A cloud of wool, ears at the sides
  sheep: () => (
    <>
      <path d={WOOL} class="avatar-white" />
      <Pair>
        <path
          d="M15 22C10 18 4.5 20 4 24C7 28.5 12 29 15 27Z"
          class="avatar-sand"
        />
      </Pair>
      <path
        d="M24 15C32 15 34.5 20 34 27C33.5 36 30 41 24 41S14.5 36 14 27C13.5 20 16 15 24 15Z"
        class="avatar-sand"
      />
      <path d={TUFT} class="avatar-white" />
      <Eyes y={27} gap={6} />
      <Nose y={34} />
    </>
  ),

  // Antlers, ears at the sides, spots
  deer: () => (
    <>
      <Pair>
        <path
          d="M20 14C16 13.5 14.5 10.5 15 6M15 11C12.5 11 11 10.3 10.8 8.5"
          class="avatar-line avatar-line--antler"
        />
        <path
          d="M14 21C10 15 5 15 3.5 17.5C4 23 9 25.5 14 25Z"
          class="avatar-tan"
        />
      </Pair>
      <path
        d="M24 12C32 12 36 17 35.5 23C35 31 31 42 24 42S13 31 12.5 23C12 17 16 12 24 12Z"
        class="avatar-tan"
      />
      <ellipse cx="24" cy="36.5" rx="6" ry="5.5" class="avatar-white" />
      <path
        d="M24 15V15.1M20.5 18.5V18.6M27.5 18.5V18.6"
        class="avatar-line avatar-line--spot"
      />
      <Eyes y={25} />
      <ellipse cx="24" cy="34.5" rx="3.5" ry="2.5" class="avatar-ink" />
    </>
  ),

  // A dark band over the eyes
  raccoon: () => (
    <>
      <Pair>
        <path d="M7.5 22L8 11.5Q8.5 7 13 8.5L21 13Z" class="avatar-grey" />
        <path
          d="M11 18L11.2 13.5Q11.5 11.5 13.5 12.3L17 14Z"
          class="avatar-white"
        />
      </Pair>
      <path
        d="M24 12C35 12 40 18 43.5 29C39 31 34 41.5 24 41.5S9 31 4.5 29C8 18 13 12 24 12Z"
        class="avatar-grey"
      />
      <Pair>
        <path
          d="M22 22C17 17 9 19 6.5 26C5 29 6 30 8 31C14 34 21 30 22 22Z"
          class="avatar-white"
        />
        <path
          d="M22 25C18 20 11 21.5 7.5 28C7 30 8 31 9.5 31.5C15 33.5 21 31 22 25Z"
          class="avatar-dark"
        />
      </Pair>
      <ellipse cx="24" cy="34.5" rx="6.5" ry="5.5" class="avatar-white" />
      <Eyes y={26} gap={8} />
      <Nose y={32.5} />
    </>
  ),

  // A crown of quills
  hedgehog: () => (
    <>
      <path d={QUILLS} class="avatar-brown" />
      <circle cx="24" cy="27.5" r="15.5" class="avatar-brown" />
      <Pair>
        <circle cx="13" cy="22.5" r="3.6" class="avatar-cream" />
      </Pair>
      <path
        d="M24 19C33 19 38 24.5 38 30.5C37.5 35 31 41.5 24 41.5S10.5 35 10 30.5C10 24.5 15 19 24 19Z"
        class="avatar-cream"
      />
      <Eyes y={28.5} gap={7} />
      <ellipse cx="24" cy="34.5" rx="3.6" ry="2.8" class="avatar-ink" />
    </>
  ),

  // Two knobbed horns, brown patches on a long face
  giraffe: () => (
    <>
      <Pair>
        <path d="M17 15L15.5 8.5H19.5L22 14Z" class="avatar-yellow" />
        <circle cx="17.3" cy="7" r="3" class="avatar-brown" />
        <path
          d="M14 21C10 14.5 5.5 14 3.5 16C4.5 21 9 24.5 14 24.5Z"
          class="avatar-yellow"
        />
      </Pair>
      <path
        d="M24 11.5C32 11.5 36 15.5 35.5 22C35 28 34 31 33.5 36C33 41 29 43.5 24 43.5S15 41 14.5 36C14 31 13 28 12.5 22C12 15.5 16 11.5 24 11.5Z"
        class="avatar-yellow"
      />
      <path d="M21 12.5H27L29 16L26 19.5H22L19 16Z" class="avatar-brown" />
      <Pair>
        <path
          d="M13.8 28.5L18 27.5L20 30.5L17 33L14.5 32.5Z"
          class="avatar-brown"
        />
      </Pair>
      <ellipse cx="24" cy="37.5" rx="9.5" ry="6" class="avatar-white" />
      <Eyes y={23} gap={7.5} />
      <Pair>
        <ellipse cx="20.8" cy="36.5" rx="1.3" ry="1.7" class="avatar-ink" />
      </Pair>
    </>
  ),

  // An upright mane, stripes, a dark muzzle
  zebra: () => (
    <>
      <Pair>
        <path
          d="M13 19C9.5 14 9.5 9.5 11.5 6.5C16 8.5 18.5 12 19 16Z"
          class="avatar-white"
        />
        <path
          d="M13.8 15.5C12 13 12 11.5 12.7 9.8C15 11.3 16 13 16.3 15Z"
          class="avatar-dark"
        />
      </Pair>
      <path
        d="M24 10.5C32 10.5 36 15.5 35.5 22C35 28 33.5 31 33 36C32.5 41 29 43.5 24 43.5S15.5 41 15 36C14.5 31 13 28 12.5 22C12 15.5 16 10.5 24 10.5Z"
        class="avatar-white"
      />
      <path
        d="M18.5 15L17.5 7.5L20.5 8.5L21.3 4L24 6.5L26.7 4L27.5 8.5L30.5 7.5L29.5 15L24 21Z"
        class="avatar-dark"
      />
      <Pair>
        <path
          d="M12.4 21L12.7 18L19 20ZM13.3 27.5L12.7 24.5L18 28.5ZM14.6 33L14 30L19.5 32.5Z"
          class="avatar-dark"
        />
      </Pair>
      <path
        d="M14.8 35.5Q24 30.5 33.2 35.5C33 41 29 43.5 24 43.5S15 41 14.8 35.5Z"
        class="avatar-dark"
      />
      <Eyes y={24} gap={6.5} />
      <Pair>
        <ellipse cx="20.5" cy="37.5" rx="1.4" ry="1.7" class="avatar-white" />
      </Pair>
    </>
  ),

  // A big horn on the snout, a small one above it
  rhino: () => (
    <>
      <Pair>
        <path
          d="M11 19C7.5 14 8 9.5 10.5 7.5C15 9 17.5 12.5 18 16Z"
          class="avatar-stone"
        />
      </Pair>
      <path
        d="M24 12C34 12 38 17 38 24C38 28 40 30 40 34C40 40 33 43 24 43S8 40 8 34C8 30 10 28 10 24C10 17 14 12 24 12Z"
        class="avatar-stone"
      />
      <path
        d="M24 8C24.8 10.5 25.7 12.5 27 14.5Q24 16.5 21 14.5C22.3 12.5 23.2 10.5 24 8Z"
        class="avatar-white"
      />
      <path
        d="M24 17.5C25 23 27.5 28.5 30.5 32Q24 36.5 17.5 32C20.5 28.5 23 23 24 17.5Z"
        class="avatar-white"
      />
      <Eyes y={23.5} gap={9} />
      <Pair>
        <ellipse cx="15" cy="35" rx="1.8" ry="1.3" class="avatar-ink" />
      </Pair>
      <path d="M18 39.5Q24 41.5 30 39.5" class="avatar-line" />
    </>
  ),

  // A long wide snout, zigzag teeth
  crocodile: () => (
    <>
      <Pair>
        <circle cx="15" cy="12.5" r="6" class="avatar-jade" />
      </Pair>
      <path d="M8 33H40C40 40 34 43 24 43S8 40 8 33Z" class="avatar-forest" />
      <path
        d="M24 11C33 11 35 16 36 21C37 25 43 28 43 33Q43 36 40 36H8Q5 36 5 33C5 28 11 25 12 21C13 16 15 11 24 11Z"
        class="avatar-jade"
      />
      <path
        d="M8 35.5H40L37 40L33.8 35.5L30.5 40L27.2 35.5L24 40L20.8 35.5L17.5 40L14.2 35.5L11 40Z"
        class="avatar-white"
      />
      <Eyes y={13} gap={9} />
      <Pair>
        <ellipse cx="18" cy="28" rx="1.8" ry="1.3" class="avatar-ink" />
      </Pair>
    </>
  ),

  // Two long tusks under whiskered pads
  walrus: () => (
    <>
      <path
        d="M24 6C35 6 41.5 14 41.5 24C41.5 33 35 39 24 39S6.5 33 6.5 24C6.5 14 13 6 24 6Z"
        class="avatar-clay"
      />
      <Pair>
        <path
          d="M15.5 32H21.5C21.5 38 20.5 42 18 44.5C16 42 15.5 38 15.5 32Z"
          class="avatar-white"
        />
        <ellipse cx="17.5" cy="28.5" rx="8" ry="6.5" class="avatar-cream" />
        <path
          d="M13.5 27.5V27.6M17.5 30V30.1M13.8 31.5V31.6"
          class="avatar-line"
        />
      </Pair>
      <Eyes y={18} gap={8.5} />
      <ellipse cx="24" cy="23.5" rx="3.8" ry="2.7" class="avatar-ink" />
    </>
  ),

  // Dark stripes that droop from the eyes, shaggy hair
  sloth: () => (
    <>
      <path
        d="M24 7C35 7 41.5 13 42 23L44 29L40.5 30L41 34.5L36.5 35C33.5 39.5 29 41.5 24 41.5S14.5 39.5 11.5 35L7 34.5L7.5 30L4 29L6 23C6.5 13 13 7 24 7Z"
        class="avatar-sand"
      />
      <path
        d="M24 17C34 17 38 21 38 27C38 34 32 38.5 24 38.5S10 34 10 27C10 21 14 17 24 17Z"
        class="avatar-white"
      />
      <path
        d="M10 22L13 14H35L38 22L32 18.5L28 21L24 18L20 21L16 18.5Z"
        class="avatar-sand"
      />
      <Pair>
        <path
          d="M20.5 24C17 21.5 12 23 9.5 32C13 33.5 20 31 20.5 24Z"
          class="avatar-brown"
        />
      </Pair>
      <Eyes y={26} gap={7.5} />
      <ellipse cx="24" cy="29.5" rx="3.3" ry="2.3" class="avatar-ink" />
      <path d="M18.5 33.5Q24 37 29.5 33.5" class="avatar-line" />
    </>
  ),

  // A big hooked beak, a crest
  parrot: () => (
    <>
      <Pair>
        <path
          d="M21 13C15 12 12.5 9 12.5 5.5C17 5 21 7 24 12Z"
          class="avatar-red"
        />
      </Pair>
      <path
        d="M24 13C20.5 9 21 5.5 24 2.8C27 5.5 27.5 9 24 13Z"
        class="avatar-yellow"
      />
      <path
        d="M24 9.5C34 9.5 40 16 40 26C40 36 34 42.5 24 42.5S8 36 8 26C8 16 14 9.5 24 9.5Z"
        class="avatar-red"
      />
      <Pair>
        <ellipse cx="15.3" cy="23.5" rx="6" ry="6.5" class="avatar-white" />
      </Pair>
      <Eyes y={23} gap={9.5} />
      <path
        d="M24 22C28.5 22 31.5 25 31 29.5C30.5 33 26.5 34.5 24 41C21.5 34.5 17.5 33 17 29.5C16.5 25 19.5 22 24 22Z"
        class="avatar-yellow"
      />
      <path d="M21.8 27V27.1M26.2 27V27.1" class="avatar-line" />
    </>
  ),

  // Huge pointed ears, two fangs
  bat: () => (
    <>
      <Pair>
        <path
          d="M9.5 7.5C2.5 15 3 26 11 31L24 21C21 14 16 9 9.5 7.5Z"
          class="avatar-grape"
        />
        <path
          d="M10 12C6.5 17 7 23 11.5 27L19 20C17 16 14 13.5 10 12Z"
          class="avatar-orchid"
        />
      </Pair>
      <circle cx="24" cy="29.5" r="13" class="avatar-grape" />
      <Eyes y={27.5} gap={6.5} />
      <ellipse cx="24" cy="31.5" rx="3" ry="2" class="avatar-orchid" />
      <path
        d="M19.3 35.6L22.8 36.6L21 41ZM28.7 35.6L25.2 36.6L27 41Z"
        class="avatar-white"
      />
      <path d="M17.5 34.5Q24 38 30.5 34.5" class="avatar-line" />
    </>
  ),

  // Two big front teeth, wide cheeks
  beaver: () => (
    <>
      <Pair>
        <circle cx="12" cy="12.5" r="4.5" class="avatar-tan" />
      </Pair>
      <path
        d="M24 8.5C33 8.5 37 14 38 21C41.5 24 42.5 28 41.5 31.5C40 37 33 39.5 24 39.5S8 37 6.5 31.5C5.5 28 6.5 24 10 21C11 14 15 8.5 24 8.5Z"
        class="avatar-tan"
      />
      <Pair>
        <rect
          x="18.2"
          y="33"
          width="5.2"
          height="11"
          rx="1.6"
          class="avatar-white"
        />
      </Pair>
      <Pair>
        <ellipse cx="17.5" cy="30.5" rx="7.5" ry="5.5" class="avatar-sand" />
      </Pair>
      <Eyes y={20.5} gap={8} />
      <ellipse cx="24" cy="26" rx="4.2" ry="3" class="avatar-ink" />
    </>
  ),

  // A dome with curled arms
  octopus: () => (
    <>
      <Pair>
        <path
          d="M15 27C13 33 9 35 6.5 32.5M19 29C18.5 37 14.5 41 11 39M22.5 30V38C22.5 41 20.5 42.5 18.5 42"
          class="avatar-line avatar-line--arm"
        />
      </Pair>
      <path
        d="M24 5C33.5 5 39 11.5 39 19C39 25 35.5 28 34.5 32H13.5C12.5 28 9 25 9 19C9 11.5 14.5 5 24 5Z"
        class="avatar-violet"
      />
      <Eyes y={21} gap={7} />
      <path d="M20.5 26Q24 29.5 27.5 26" class="avatar-line" />
    </>
  ),
};

/** Nobody in particular: a party mask. */
export function Mask() {
  return (
    <path
      fill-rule="evenodd"
      d="M4.5 18C11 14 18 15 24 18C30 15 37 14 43.5 18C44 27 38 33.5 32 33.5C28 33.5 27 30 24 30S20 33.5 16 33.5C10 33.5 4 27 4.5 18ZM10 22.5C11 27 17 28.5 20 25C18 21 13 20 10 22.5ZM38 22.5C35 20 30 21 28 25C31 28.5 37 27 38 22.5Z"
      class="avatar-steel"
    />
  );
}
