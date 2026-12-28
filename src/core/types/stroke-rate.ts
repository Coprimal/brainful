import { type Rating, rateBy } from "../rating.ts";
import { levelProblem, type StrokeData } from "./stroke-sim.ts";

// How hard a figure is (One Stroke): the number of lines. In a blind test it
// agreed with the admin on 8 of 8 new figures (`r3-` in verdicts/stroke.json).

/** The numbers of lines where medium and hard begin. */
const CUTS = [10, 13] as const;

/** An estimate of how hard the figure is; "unrated" for invalid data. */
export function rate(data: unknown): Rating | "unrated" {
  if (levelProblem(data)) return "unrated";
  const n = (data as StrokeData).lines.length;
  const reason = { en: "{n} lines to draw", vi: "{n} nét cần vẽ" };
  return rateBy(n, CUTS, reason, { n });
}
