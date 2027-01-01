// Plans a batch of generated levels of one type: which are new, their bands,
// numbers and order of release. No side effects: load-levels.ts reads the
// files and writes the database.
import { createHash } from "node:crypto";
import { random } from "../src/core/economy/daily.ts";
import { type LevelSource, Ranked, ranked } from "../src/core/level.ts";
import { GENERATED_FROM } from "../src/core/level-id.ts";
import type { LevelRow } from "../src/core/level-rows.ts";
import { bandOf, guesses } from "../src/core/skill.ts";
import { boardKey } from "./check-level.ts";
import { allowedBand } from "./level-files.ts";

/** A level of the type that is in the table already, published or not. */
export type EarlierRow = Pick<
  LevelRow,
  "id" | "effort" | "guess" | "difficulty" | "no" | "key"
>;

type Batch = {
  /** The new rows, in the order of `no`: all of them go into the reserve. */
  rows: LevelRow[];
  /** Already there, by ID. */
  skipped: string[];
  refused: { id: string; reason: string }[];
};

/**
 * How much of a run of released levels is of each band (`bandOf`) where the
 * rank gives the bands; a super hard level counts as hard.
 */
const SHARE: Readonly<Record<Ranked, number>> = {
  easy: 0.2,
  medium: 0.5,
  hard: 0.3,
};

/** Equal for the same board, as `boardKey`, and short enough for an index. */
export function boardHash(type: string, data: unknown): string | undefined {
  const key = boardKey(type, data);
  return key && createHash("sha256").update(key).digest("hex");
}

/**
 * `levels` are of one type, `earlier` all rows of that type, and
 * `handMadeKeys` gives the hand-made level of each `boardHash`. Nothing about
 * an earlier row changes. The same `seed` always gives the same order. When
 * any level is marked easy, medium or hard, all of them must bring a band.
 */
export function planBatch({
  levels,
  earlier,
  handMadeKeys,
  seed,
}: {
  levels: readonly (LevelSource & { effort: number })[];
  earlier: readonly EarlierRow[];
  handMadeKeys: ReadonlyMap<string, string>;
  seed: string;
}): Batch {
  const skipped: string[] = [];
  const refused: Batch["refused"] = [];
  const hasOwnBands = levels.some(
    ({ difficulty }) => difficulty !== undefined && difficulty !== "superhard",
  );
  const keyOf = new Map(earlier.map((row) => [row.id, row.key]));
  const idOf = new Map(earlier.map((row) => [row.key, row.id]));
  const fresh = levels.flatMap((file) => {
    const { id } = file;
    const refuse = (reason: string) => {
      refused.push({ id, reason });
      return [];
    };
    if (hasOwnBands && file.difficulty === undefined) {
      return refuse("its band is missing");
    }
    const key = boardHash(file.type, file.data);
    if (key === undefined) return refuse("its data is not valid");
    if (keyOf.get(id) === key) {
      skipped.push(id);
      return [];
    }
    if (keyOf.has(id)) return refuse("its id is there with another board");
    const handMade = handMadeKeys.get(key);
    if (handMade !== undefined) {
      return refuse(`the same board as the hand-made level ${handMade}`);
    }
    const twin = idOf.get(key);
    if (twin !== undefined) return refuse(`the same board as ${twin}`);
    idOf.set(key, id); // for a twin later in this batch
    return [{ file, key }];
  });

  const guess = guesses([
    ...earlier.map((row) => ({ ...row, type: seed })),
    ...fresh.map(({ file: { id, effort } }) => ({ id, effort, type: seed })),
  ]);
  const planned = fresh.flatMap(({ file, key }) => {
    const ofLevel = guess.get(file.id) ?? 0;
    const band = bandOf(ofLevel);
    if (file.difficulty === "superhard" && band !== "hard") {
      const reason = `marked super hard, but its effort ranks it ${band}`;
      refused.push({ id: file.id, reason });
      return [];
    }
    return [
      {
        file,
        key,
        guess: Math.round(ofLevel * 100) / 100,
        difficulty: file.difficulty ?? allowedBand(file, band),
        // Hangs on the ID alone: the rest of a load that stopped half way keeps
        // its order within its band.
        luck: random(`${seed} ${file.id}`)(),
      },
    ];
  });
  // Each band spread evenly over the release: its i-th level comes where that
  // many of its share are due.
  const order = Ranked.options.flatMap((band) => {
    const ofBand = planned.filter(
      (level) => (ranked(level) ? level.difficulty : "hard") === band,
    );
    const share = hasOwnBands ? ofBand.length / planned.length : SHARE[band];
    return ofBand
      .sort((a, b) => a.luck - b.luck)
      .map((level, i) => ({ ...level, due: (i + 0.5) / share }));
  });
  order.sort((a, b) => a.due - b.due);

  const last = Math.max(GENERATED_FROM - 1, ...earlier.map((row) => row.no));
  const rows = order.map(({ file, key, guess, difficulty }, i) => ({
    id: file.id,
    type: file.type,
    no: last + 1 + i,
    difficulty,
    timeLimit: file.timeLimit,
    effort: file.effort,
    guess,
    key,
    level: { prompt: file.prompt, credit: file.credit, data: file.data },
  }));
  return { rows, skipped, refused };
}
