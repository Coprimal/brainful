import type { LocaleText } from "../../../core/level.ts";
import type { Hole, Row } from "../../../core/types/cubes-sim.ts";

// The questions in words. Pure: the locale is given.

type Locale = keyof LocaleText;

/** The question about a building, with all the player has to know; a line for
 * each sentence. */
export function questionOf(row: Row): LocaleText {
  switch (row.kind) {
    case "stack":
      return {
        en: "How many cubes are there, hidden ones too?",
        vi: "Có bao nhiêu khối, kể cả khối bị che?",
      };
    case "missing":
      return {
        en: "How many more cubes fill the dashed box?",
        vi: "Cần thêm bao nhiêu khối để lấp đầy hộp nét đứt?",
      };
    case "painted": {
      const vi = "Mặt ngoài được sơn kín, cả mặt đáy.\nCó bao nhiêu khối";
      const en =
        "The whole outside is painted, the bottom too.\nHow many cubes";
      if (row.sides === 0)
        return { en: `${en} have no paint?`, vi: `${vi} không dính sơn?` };
      return {
        en: `${en} have exactly ${row.sides} painted ${row.sides === 1 ? "side" : "sides"}?`,
        vi: `${vi} có đúng ${row.sides} mặt sơn?`,
      };
    }
    case "drilled":
      return {
        en: `${row.holes.length === 1 ? "The hole goes" : "The holes go"} straight through.\nHow many cubes are left?`,
        vi: `${row.holes.length === 1 ? "Lỗ" : "Các lỗ"} xuyên thẳng qua cả khối lớn.\nCòn lại bao nhiêu khối?`,
      };
  }
}

function holeText({ axis, a, b }: Hole): LocaleText {
  const [p, q] = [a + 1, b + 1];
  switch (axis) {
    case "x":
      return {
        en: `left to right in row ${p}, layer ${q}`,
        vi: `trái sang phải ở hàng ${p}, tầng ${q}`,
      };
    case "y":
      return {
        en: `back to front in column ${p}, layer ${q}`,
        vi: `sau ra trước ở cột ${p}, tầng ${q}`,
      };
    case "z":
      return {
        en: `top to bottom in column ${p}, row ${q}`,
        vi: `trên xuống dưới ở cột ${p}, hàng ${q}`,
      };
  }
}

/** The building itself, for screen readers. */
export function buildingText(row: Row, locale: Locale): string {
  if (row.kind === "drilled") {
    const list = row.holes.map((h) => holeText(h)[locale]).join("; ");
    return locale === "vi"
      ? `Khối lớn ${row.size}×${row.size}×${row.size}. Lỗ: ${list}.`
      : `A ${row.size}×${row.size}×${row.size} cube. Holes: ${list}.`;
  }
  const list = row.heights.map((line) => Array.from(line).join(" ")).join("; ");
  return locale === "vi"
    ? `Độ cao các tháp, từng hàng từ sau ra trước: ${list}.`
    : `Tower heights, row by row from the back: ${list}.`;
}

/** Under a layer: "Layer 2", or with its number "Layer 2: 5". */
export function layerText(z: number, n: number | null, locale: Locale): string {
  const name = `${locale === "vi" ? "Tầng" : "Layer"} ${z + 1}`;
  return n === null ? name : `${name}: ${n}`;
}
