import type { LocaleText } from "../../../core/level.ts";
import type { Hole, Row } from "../../../core/types/cubes-sim.ts";
import type { Translate } from "../../i18n.ts";

// The questions in words. Pure: the translate function is given.

/** The question about a building, with all the player has to know; a line for
 * each sentence. */
export function questionOf(row: Row, t: Translate): string {
  switch (row.kind) {
    case "stack":
      return t({
        en: "How many cubes are there, hidden ones too?",
        vi: "Có bao nhiêu khối, kể cả khối bị che?",
      });
    case "missing":
      return t({
        en: "How many more cubes fill the dashed box?",
        vi: "Cần thêm bao nhiêu khối để lấp đầy hộp nét đứt?",
      });
    case "painted":
      if (row.sides === 0)
        return t({
          en: "The whole outside is painted, the bottom too.\nHow many cubes have no paint?",
          vi: "Mặt ngoài được sơn kín, cả mặt đáy.\nCó bao nhiêu khối không dính sơn?",
        });
      return row.sides === 1
        ? t({
            en: "The whole outside is painted, the bottom too.\nHow many cubes have exactly 1 painted side?",
            vi: "Mặt ngoài được sơn kín, cả mặt đáy.\nCó bao nhiêu khối có đúng 1 mặt sơn?",
          })
        : t(
            {
              en: "The whole outside is painted, the bottom too.\nHow many cubes have exactly {n} painted sides?",
              vi: "Mặt ngoài được sơn kín, cả mặt đáy.\nCó bao nhiêu khối có đúng {n} mặt sơn?",
            },
            { n: `${row.sides}` },
          );
    case "drilled":
      return row.holes.length === 1
        ? t({
            en: "The hole goes straight through.\nHow many cubes are left?",
            vi: "Lỗ xuyên thẳng qua cả khối lớn.\nCòn lại bao nhiêu khối?",
          })
        : t({
            en: "The holes go straight through.\nHow many cubes are left?",
            vi: "Các lỗ xuyên thẳng qua cả khối lớn.\nCòn lại bao nhiêu khối?",
          });
  }
}

const HOLES: Record<Hole["axis"], LocaleText> = {
  x: {
    en: "left to right in row {p}, layer {q}",
    vi: "trái sang phải ở hàng {p}, tầng {q}",
  },
  y: {
    en: "back to front in column {p}, layer {q}",
    vi: "sau ra trước ở cột {p}, tầng {q}",
  },
  z: {
    en: "top to bottom in column {p}, row {q}",
    vi: "trên xuống dưới ở cột {p}, hàng {q}",
  },
};

/** The building itself, for screen readers. */
export function buildingText(row: Row, t: Translate): string {
  if (row.kind === "drilled") {
    const list = row.holes
      .map(({ axis, a, b }) => t(HOLES[axis], { p: `${a + 1}`, q: `${b + 1}` }))
      .join("; ");
    return t(
      {
        en: "A {size}×{size}×{size} cube. Holes: {list}.",
        vi: "Khối lớn {size}×{size}×{size}. Lỗ: {list}.",
      },
      { size: `${row.size}`, list },
    );
  }
  const list = row.heights.map((line) => Array.from(line).join(" ")).join("; ");
  return t(
    {
      en: "Tower heights, row by row from the back: {list}.",
      vi: "Độ cao các tháp, từng hàng từ sau ra trước: {list}.",
    },
    { list },
  );
}

/** Under a layer: "Layer 2", or with its number "Layer 2: 5". */
export function layerText(z: number, n: number | null, t: Translate): string {
  const name = t({ en: "Layer {n}", vi: "Tầng {n}" }, { n: `${z + 1}` });
  return n === null ? name : `${name}: ${n}`;
}
