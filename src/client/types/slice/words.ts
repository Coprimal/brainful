import type { Point } from "../../../core/iso.ts";
import type { LocaleText } from "../../../core/level.ts";
import type { Cut, SolidName } from "../../../core/types/slice-sim.ts";
import { areaOf } from "../../../core/types/slice-sim.ts";
import type { Translate } from "../../i18n.ts";
import { LINE, OPEN } from "./logic.ts";

// Solids, planes and shapes in words, for screen readers. Pure: the translate
// function is given.

const SOLIDS: Record<SolidName, LocaleText> = {
  cube: { en: "A cube", vi: "Khối lập phương" },
  box: { en: "A tall box", vi: "Khối hộp đứng" },
  cylinder: { en: "A cylinder", vi: "Khối trụ" },
  cone: { en: "A cone", vi: "Khối nón" },
  sphere: { en: "A ball", vi: "Khối cầu" },
  pyramid: { en: "A square pyramid", vi: "Khối chóp đáy vuông" },
  prism3: { en: "A triangular prism", vi: "Lăng trụ tam giác" },
  prism6: { en: "A six-sided prism", vi: "Lăng trụ lục giác" },
  tetrahedron: { en: "A tetrahedron", vi: "Khối tứ diện" },
  octahedron: { en: "An octahedron", vi: "Khối bát diện" },
};

/** The solid and how the plane lies in it. */
export function solidText(
  solid: SolidName,
  { n, d }: Cut,
  stage: number,
  t: Translate,
): string {
  const isLevel = n[0] === 0 && n[1] === 0;
  const way: LocaleText = isLevel
    ? { en: "The plane lies level", vi: "Mặt cắt nằm ngang" }
    : n[2] === 0
      ? { en: "The plane stands upright", vi: "Mặt cắt dựng đứng" }
      : { en: "The plane is slanted", vi: "Mặt cắt nằm nghiêng" };
  const place: LocaleText =
    d === 0
      ? { en: "through the middle", vi: "qua chính giữa" }
      : { en: "beside the middle", vi: "lệch khỏi chính giữa" };
  const said = t(
    { en: "{solid}. {way}, {place}.", vi: "{solid}. {way}, {place}." },
    { solid: t(SOLIDS[solid]), way: t(way), place: t(place) },
  );
  if (stage < LINE) return said;
  const shown: LocaleText =
    stage >= OPEN
      ? { en: "One half is away.", vi: "Một nửa đã được bỏ đi." }
      : { en: "The cut is outlined.", vi: "Vết cắt đã được vẽ viền." };
  return `${said} ${t(shown)}`;
}

/** A shape by its edges, all shapes being equally large; never by its name. */
export function shapeText(shape: readonly Point[], t: Translate): string {
  const k = 10 / Math.sqrt(areaOf(shape));
  const long = shape.map((p, i) => {
    const q = shape[(i + 1) % shape.length] as Point;
    return Math.hypot(q.x - p.x, q.y - p.y) * k;
  });
  if (shape.length <= 12) {
    const list = long.map((l) => Math.round(l)).join(", ");
    return t(
      { en: "{n} edges, {list} long", vi: "{n} cạnh, dài {list}" },
      { n: `${shape.length}`, list },
    );
  }
  const size = (of: (p: Point) => number) => {
    const all = shape.map(of);
    return Math.round((Math.max(...all) - Math.min(...all)) * k);
  };
  const [w, h] = [size((p) => p.x), size((p) => p.y)];
  // An edge much longer than the others is a straight one.
  const isRound = Math.max(...long) < 4;
  return t(
    isRound
      ? {
          en: "Curved all round, {w} wide, {h} high",
          vi: "Tròn đều hoặc bầu dục, rộng {w}, cao {h}",
        }
      : {
          en: "Curved, with a straight edge, {w} wide, {h} high",
          vi: "Có cạnh cong và cạnh thẳng, rộng {w}, cao {h}",
        },
    { w: `${w}`, h: `${h}` },
  );
}
