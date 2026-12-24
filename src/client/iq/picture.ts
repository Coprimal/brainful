import type { Outcome } from "../../core/iq.ts";
import { above, FOLDS, HALF, PIECES, RAYS, WAVES, waveAt } from "./shape.ts";

// The result as a picture to share, drawn in the browser: nothing is sent
// anywhere. Each ratio has a layout of its own. Colors and the font are those
// of the page (styles/tokens.css).

/** Width and height in pixels, by ratio. */
export const RATIOS = {
  "1:1": [1080, 1080],
  "3:4": [1080, 1440],
  "4:3": [1440, 1080],
} as const;
export type Ratio = keyof typeof RATIOS;

export type Shown = {
  score: number;
  /** Of each puzzle, in order. */
  outcomes: readonly Outcome[];
  /** What the score is of, under it. */
  of: string;
  solved: string;
  /** What was taken, and who scored it. */
  note: string;
  /** The address, as it is read. */
  link: string;
};

/** Where the parts go. `x`: the middle of the brain, and of the texts. */
type Layout = {
  /** The logo, in the first row: middle and height. */
  logo: { x: number; y: number; size: number };
  /** The address, under it: middle and baseline. */
  link: { x: number; y: number; size: number };
  /** Of the brain: middle, top, and width of its 200 units. */
  brain: { x: number; y: number; width: number };
  /** Baselines; `width`: the most a line of text may take. */
  text: {
    x: number;
    width: number;
    score: number;
    of: number;
    dots: number;
    solved: number;
  };
  scoreSize: number;
  note: { x: number; y: number };
};

const LAYOUTS: Record<Ratio, Layout> = {
  "1:1": {
    logo: { x: 540, y: 98, size: 128 },
    link: { x: 540, y: 210, size: 38 },
    brain: { x: 540, y: 244, width: 424 },
    text: {
      x: 540,
      width: 920,
      score: 780,
      of: 850,
      dots: 908,
      solved: 970,
    },
    scoreSize: 200,
    note: { x: 540, y: 1036 },
  },
  "3:4": {
    logo: { x: 540, y: 142, size: 176 },
    link: { x: 540, y: 290, size: 46 },
    brain: { x: 540, y: 340, width: 610 },
    text: {
      x: 540,
      width: 920,
      score: 1080,
      of: 1162,
      dots: 1234,
      solved: 1306,
    },
    scoreSize: 240,
    note: { x: 540, y: 1386 },
  },
  "4:3": {
    logo: { x: 720, y: 130, size: 164 },
    link: { x: 720, y: 270, size: 44 },
    brain: { x: 385, y: 392, width: 500 },
    text: {
      x: 1050,
      width: 640,
      score: 580,
      of: 656,
      dots: 734,
      solved: 808,
    },
    scoreSize: 240,
    note: { x: 720, y: 992 },
  },
};

/** A piece of a puzzle, 100 by 100 without its knob. */
const PIECE =
  "M10 0H36C41 0 42-4 40-8A12 12 0 1 1 60-8C58-4 59 0 64 0H90A10 10 0 0 1 100 10V36C100 41 96 42 92 40A12 12 0 1 0 92 60C96 58 100 59 100 64V90A10 10 0 0 1 90 100H10A10 10 0 0 1 0 90V10A10 10 0 0 1 10 0Z";

/**
 * The pieces in the corners: middle as parts of the width and the height, size
 * in pixels, turn in degrees.
 */
const CORNERS = [
  { x: 0.05, y: 0.06, size: 300, turn: 14, color: "coral-100" },
  { x: 0.96, y: 0.09, size: 280, turn: 196, color: "sky-100" },
  { x: 0.02, y: 0.95, size: 240, turn: 78, color: "sun-100" },
  { x: 0.98, y: 0.96, size: 250, turn: -20, color: "mint-100" },
] as const;

/** Of the characters of the score, as in the name (ui/Wordmark.tsx). */
const INKS = ["coral-600", "sky-600", "sun-600", "mint-600"] as const;

/** Draws it at full size; the promise fails when the browser cannot. */
export async function pictureOf(ratio: Ratio, shown: Shown): Promise<Blob> {
  const [w, h] = RATIOS[ratio];
  const at = LAYOUTS[ratio];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");

  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--${name}`).trim();
  const family = css.getPropertyValue("--font-sans");
  const font = (weight: number, size: number) =>
    `${weight} ${size}px ${family}`;
  const words = Object.values(shown).join(" ");
  const [logo] = await Promise.all([
    loadImage("/logo.png"),
    // Each script is a file of its own, and a canvas waits for none. Without
    // them the page has the system's font, and so has the picture.
    ...[500, 600, 700].map((n) =>
      document.fonts.load(font(n, 40), words).catch(() => []),
    ),
  ]);

  const dot = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fill();
  };
  /** One line around x, smaller when it would be too wide. */
  const line = (
    text: string,
    x: number,
    y: number,
    weight: number,
    size: number,
    fill: string,
    width: number = at.text.width,
  ) => {
    c.font = font(weight, size);
    const wide = c.measureText(text).width;
    if (wide > width) c.font = font(weight, (size * width) / wide);
    c.textAlign = "center";
    c.fillStyle = fill;
    c.fillText(text, x, y);
  };

  c.fillStyle = color("surface");
  c.fillRect(0, 0, w, h);
  for (const { x, y, size, turn, color: name } of CORNERS) {
    c.save();
    c.translate(x * w, y * h);
    c.rotate((turn * Math.PI) / 180);
    c.scale(size / 100, size / 100);
    c.translate(-50, -50);
    c.fillStyle = color(name);
    c.fill(new Path2D(PIECE));
    c.restore();
  }

  // The brain, as in Brain.tsx
  c.save();
  const unit = at.brain.width / 200;
  c.translate(at.brain.x - at.brain.width / 2, at.brain.y);
  c.scale(unit, unit);
  c.lineJoin = "round";
  c.lineCap = "round";
  const both = (draw: (side: number) => void) => {
    draw(0);
    c.save();
    c.transform(-1, 0, 0, 1, 200, 0);
    draw(1);
    c.restore();
  };
  const half = new Path2D(HALF);
  const folds = new Path2D(FOLDS);
  c.lineWidth = 5;
  for (const { at, d, color: name } of RAYS) {
    c.strokeStyle = color(shown.score >= at ? name : "navy-100");
    c.stroke(new Path2D(d));
  }
  both(() => {
    c.fillStyle = color("surface");
    c.strokeStyle = color("navy-200");
    c.lineWidth = 3;
    c.fill(half);
    c.stroke(half);
    c.lineWidth = 4;
    c.stroke(folds);
  });
  c.translate(0, waveAt(shown.score));
  c.clip(new Path2D(WAVES));
  c.translate(0, -waveAt(shown.score));
  both((side) => {
    const { top, bottom, seam } = PIECES[side];
    c.save();
    c.clip(half);
    c.fillStyle = color(bottom);
    c.fill(half);
    c.fillStyle = color(top);
    c.fill(new Path2D(above(seam)));
    c.strokeStyle = color("surface");
    c.stroke(new Path2D(seam));
    c.restore();
    c.strokeStyle = "rgb(255 255 255 / 0.75)";
    c.stroke(folds);
  });
  c.restore();

  const { text } = at;
  const score = `${shown.score}%`;
  c.font = font(700, at.scoreSize);
  c.textAlign = "left";
  const from = text.x - c.measureText(score).width / 2;
  [...score].forEach((character, i) => {
    c.fillStyle = color(INKS[i]);
    c.fillText(
      character,
      from + c.measureText(score.slice(0, i)).width,
      text.score,
    );
  });
  line(shown.of, text.x, text.of, 600, 50, color("ink"));

  // One dot per puzzle, in the colors of the test's own (iq.css)
  const gap = 46;
  shown.outcomes.forEach((outcome, i) => {
    c.fillStyle = color(
      outcome === 0 ? "navy-200" : outcome === 1 ? "mint" : "success",
    );
    const x = text.x + (i - (shown.outcomes.length - 1) / 2) * gap;
    dot(x, text.dots, 14);
  });
  line(shown.solved, text.x, text.solved, 500, 34, color("navy-600"));

  const { size } = at.logo;
  c.drawImage(logo, at.logo.x - size / 2, at.logo.y - size / 2, size, size);
  line(shown.link, at.link.x, at.link.y, 600, at.link.size, color("ink"));
  line(shown.note, at.note.x, at.note.y, 500, 32, color("navy"), w * 0.85);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
      "image/png",
    ),
  );
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
