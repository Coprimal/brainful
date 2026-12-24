import type { Outcome } from "../../core/iq.ts";
import { FILL, FOLDS, HALF, SPARKS, star, WAVES, waveAt } from "./shape.ts";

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
  title: string;
  /** What the score is of, under it. */
  of: string;
  solved: string;
  /** That it is no real IQ. */
  note: string;
  /** The address, as it is read. */
  link: string;
};

/** Where the parts go. `x`: the middle of the brain, and of the texts. */
type Layout = {
  /** Of the brain: middle, top, and width of its 200 units. */
  brain: { x: number; y: number; width: number };
  /** Baselines; `width`: the most a line of text may take. */
  text: {
    x: number;
    width: number;
    title: number;
    score: number;
    of: number;
    dots: number;
    solved: number;
  };
  scoreSize: number;
  link: { x: number; y: number };
  note: { x: number; y: number };
};

const LAYOUTS: Record<Ratio, Layout> = {
  "1:1": {
    brain: { x: 540, y: 138, width: 440 },
    text: {
      x: 540,
      width: 920,
      title: 100,
      score: 696,
      of: 764,
      dots: 822,
      solved: 886,
    },
    scoreSize: 200,
    link: { x: 540, y: 962 },
    note: { x: 540, y: 1042 },
  },
  "3:4": {
    brain: { x: 540, y: 250, width: 620 },
    text: {
      x: 540,
      width: 920,
      title: 162,
      score: 1012,
      of: 1092,
      dots: 1164,
      solved: 1236,
    },
    scoreSize: 240,
    link: { x: 540, y: 1318 },
    note: { x: 540, y: 1394 },
  },
  "4:3": {
    brain: { x: 410, y: 268, width: 560 },
    text: {
      x: 1035,
      width: 640,
      title: 262,
      score: 508,
      of: 584,
      dots: 662,
      solved: 736,
    },
    scoreSize: 230,
    link: { x: 720, y: 928 },
    note: { x: 720, y: 1008 },
  },
};

/** Stars in the background, as parts of the width and the height. */
const SKY = [
  [0.07, 0.1, 22, "sun"],
  [0.93, 0.08, 16, "plum"],
  [0.05, 0.52, 14, "mint"],
  [0.95, 0.47, 20, "sky"],
  [0.09, 0.88, 18, "violet"],
  [0.92, 0.86, 24, "sun"],
] as const;

/** Those of the name, letter by letter, as in ui/Wordmark. */
const LETTERS = ["#d9435d", "#2b7fd9", "#e2a228", "#1f9a72", "#263d58"];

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
  const spark = (x: number, y: number, r: number, fill: string) => {
    c.save();
    c.translate(x, y);
    c.fillStyle = fill;
    c.fill(new Path2D(star(r)));
    c.restore();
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

  // The sky, with two soft lights and some stars
  const sky = c.createLinearGradient(0, 0, w * 0.35, h);
  sky.addColorStop(0, "#e4d9fd");
  sky.addColorStop(0.5, "#d9e9ff");
  sky.addColorStop(1, "#d8f4ea");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const light = (x: number, y: number, r: number) => {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, "rgb(255 255 255 / 0.95)");
    glow.addColorStop(1, "rgb(255 255 255 / 0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
  };
  light(at.brain.x, at.brain.y + at.brain.width * 0.42, at.brain.width);
  light(at.text.x, at.text.score, at.text.width * 0.6);
  for (const [x, y, r, name] of SKY) spark(x * w, y * h, r, color(name));

  // The brain, as in Brain.tsx
  c.save();
  const unit = at.brain.width / 200;
  c.translate(at.brain.x - at.brain.width / 2, at.brain.y);
  c.scale(unit, unit);
  c.lineJoin = "round";
  c.lineCap = "round";
  const both = (draw: () => void) => {
    draw();
    c.save();
    c.transform(-1, 0, 0, 1, 200, 0);
    draw();
    c.restore();
  };
  const half = new Path2D(HALF);
  const folds = new Path2D(FOLDS);
  for (const s of SPARKS) {
    const isLit = shown.score >= s.at;
    spark(
      s.x,
      s.y,
      s.r * (isLit ? 1 : 0.7),
      color(isLit ? s.color : "navy-200"),
    );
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
  const filling = c.createLinearGradient(0, 160, 0, 8);
  for (const s of FILL) filling.addColorStop(s.at, color(s.color));
  const y = waveAt(shown.score);
  const pour = (dx: number, dy: number, alpha: number, withFolds: boolean) => {
    c.save();
    c.translate(dx, dy);
    c.clip(new Path2D(WAVES));
    c.translate(-dx, -dy);
    c.globalAlpha = alpha;
    both(() => {
      c.fillStyle = filling;
      c.fill(half);
      if (!withFolds) return;
      c.strokeStyle = "rgb(255 255 255 / 0.75)";
      c.stroke(folds);
    });
    c.restore();
  };
  pour(0, y - 3, 0.35, false);
  pour(-50, y, 1, true);
  c.restore();

  const { text } = at;
  const ink = color("ink");
  line(shown.title, text.x, text.title, 600, 44, color("navy-600"));
  line(`${shown.score}%`, text.x, text.score, 700, at.scoreSize, ink);
  line(shown.of, text.x, text.of, 600, 50, ink);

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

  // The logo, the name and the address in a pill
  const NAME = "Brainful";
  const [logoSize, pad, pillH] = [54, 30, 84];
  c.font = font(700, 40);
  const nameW = c.measureText(NAME).width;
  c.font = font(500, 32);
  const linkW = c.measureText(shown.link).width;
  const pillW = pad + logoSize + 14 + nameW + 24 + linkW + pad;
  let x = at.link.x - pillW / 2;
  c.fillStyle = color("surface");
  c.beginPath();
  c.roundRect(x, at.link.y - pillH / 2, pillW, pillH, pillH / 2);
  c.fill();
  c.textAlign = "left";
  c.textBaseline = "middle";
  x += pad;
  c.drawImage(logo, x, at.link.y - logoSize / 2, logoSize, logoSize);
  x += logoSize + 14;
  c.font = font(700, 40);
  [...NAME].forEach((letter, i) => {
    c.fillStyle = LETTERS[i % LETTERS.length];
    // By what is before it, so the letters stay as close as in the word.
    c.fillText(letter, x + c.measureText(NAME.slice(0, i)).width, at.link.y);
  });
  c.font = font(500, 32);
  c.fillStyle = color("navy");
  c.fillText(shown.link, x + nameW + 24, at.link.y);
  c.textBaseline = "alphabetic";
  line(shown.note, at.note.x, at.note.y, 500, 28, color("navy"), w * 0.85);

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
