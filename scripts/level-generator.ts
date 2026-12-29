// What a puzzle type's generator (scripts/generators/<type>.ts) gives to the
// shared driver, and the driver: it makes a batch of levels of one type, the
// same for the same seed. No side effects: generate-levels.ts reads and writes
// the files.
import { random } from "../src/core/economy/daily.ts";
import {
  Difficulty,
  type LevelFile,
  type LevelSource,
} from "../src/core/level.ts";
import { bandOf, guesses } from "../src/core/skill.ts";
import { checkLevel } from "./check-level.ts";
import { boardHash, planBatch } from "./level-batch.ts";
import { allowedBand, withBands } from "./level-files.ts";

export type Generator = {
  /**
   * One board for the recipe `aim`, from `next` alone; or why this try gave
   * none, a short text out of a fixed few: the report counts them. `effort` is
   * a whole number from 0 to 9999. `prompt` names one of the type's hand-made
   * prompts by its English text. `facts` are the numbers the recipe is about,
   * for the report alone; they decide nothing.
   */
  make(
    next: () => number,
    aim: Difficulty,
  ):
    | {
        data: unknown;
        effort: number;
        prompt?: string;
        facts?: Record<string, number>;
      }
    | { no: string };
  /**
   * The least canonical text over the type's own variants: equal = the same
   * board.
   */
  same(data: unknown): string;
  /** What bounds the number of boards, for the report (name -> count). */
  pool?(): Record<string, number>;
  /** Told every hand-made and known board once, before the first `make`. */
  known?(data: unknown): void;
};

/** What a level file holds; load-levels.ts takes nothing else. */
type GeneratedLevel = Pick<
  LevelSource,
  "id" | "type" | "prompt" | "credit" | "data"
> & { effort: number };

/** What came of the tries for one aim. */
type Tally = {
  aim: Difficulty;
  wanted: number;
  kept: number;
  tries: number;
  /** Reason -> how many tries it ended. */
  discards: Map<string, number>;
  /** Name -> its value on each board kept. */
  facts: Map<string, number[]>;
};

/** Tries for each board wanted of an aim, and the least for the whole aim. */
const TRIES = 400;
const LEAST_TRIES = 4_000;
/** A generator's effort goes up to this. */
const MAX_EFFORT = 9_999;
/** Added where the board may not be easy, so that all that may rank below. */
const NOT_EASY = MAX_EFFORT + 1;
/** The highest number that an ID's four digits hold. */
const LAST_ID = 9_999;
/** The dev server that shows a run without its bands (`VITE_BLIND`). */
const BLIND_SERVER = "http://localhost:5179";

/** The band of each rank by effort in a batch of `count`, the lowest first. */
const bandsByRank = (count: number): Difficulty[] => {
  const ranks = Array.from({ length: count }, (_, effort) => ({
    id: String(effort),
    type: "",
    effort,
  }));
  return [...guesses(ranks).values()].map(bandOf);
};

const countOf = (bands: readonly Difficulty[], band: Difficulty): number =>
  bands.filter((other) => other === band).length;

/**
 * A batch of new levels of one type. `handMade` are all hand-made levels of
 * the type and `known` the boards of earlier runs: none is made again.
 * `generator` must be new, since it may remember what it has made. Throws when
 * an aim runs out of tries or a level fails a check.
 */
export function makeBatch({
  type,
  generator,
  seed,
  count,
  start,
  handMade,
  known,
}: {
  type: string;
  generator: Generator;
  seed: string;
  count: number;
  start: number;
  handMade: readonly LevelSource[];
  known: readonly unknown[];
}): {
  files: GeneratedLevel[];
  /** The report's text, with the two things that only the caller knows. */
  report: (run: { commit: string; boardsAMinute: number }) => string;
  summary: string;
} {
  if (start < 1 || count < 1 || start + count - 1 > LAST_ID) {
    throw new Error(
      `${type}: ${count} levels from number ${start} on do not fit 1 to ${LAST_ID}`,
    );
  }
  const prompts = new Map(
    handMade.flatMap(({ prompt }) => (prompt ? [[prompt.en, prompt]] : [])),
  );
  const promptOf = (name: string | undefined) => {
    const [only] = prompts.size === 1 ? prompts.values() : [];
    const prompt = name === undefined ? only : prompts.get(name);
    if (prompt) return prompt;
    throw new Error(
      name === undefined
        ? `${type}: its hand-made levels have ${prompts.size} prompts, so the generator must name one`
        : `${type}: no hand-made level has the prompt "${name}"`,
    );
  };

  /** The boards that are taken, as `same` gives them -> why one is discarded. */
  const taken = new Map<string, string>();
  const take = (data: unknown, reason: string) => {
    const same = generator.same(data);
    if (!taken.has(same)) taken.set(same, reason);
    generator.known?.(data);
  };
  for (const { data } of handMade) take(data, "twin of a hand-made level");
  for (const data of known) take(data, "twin of a known run");

  const files: GeneratedLevel[] = [];
  const efforts = new Set<number>();
  /** Keeps the board of one try, or gives the reason why not. */
  const attempt = ({ aim, tries, facts }: Tally): string | undefined => {
    const made = generator.make(random(`${seed} ${aim} ${tries}`), aim);
    if ("no" in made) return made.no;
    const { data, effort } = made;
    if (!Number.isInteger(effort) || effort < 0 || effort > MAX_EFFORT) {
      throw new Error(
        `${type}: the generator's effort ${effort} is not a whole number from 0 to ${MAX_EFFORT}`,
      );
    }
    const file: GeneratedLevel = {
      id: `gen-${type}-${String(start + files.length).padStart(4, "0")}`,
      type,
      effort,
      prompt: promptOf(made.prompt),
      credit: { name: "Brainful" },
      data,
    };
    const same = generator.same(data);
    const twin = taken.get(same);
    if (twin !== undefined) return twin;
    const mayBeEasy = allowedBand(file, "easy") === "easy";
    // Else the lowest ranks could hold a board that may not be easy.
    if (aim === "easy" && !mayBeEasy) return "not easy";
    // The fraction hangs on the board alone: no ties, and the same number in
    // any later run.
    file.effort += (mayBeEasy ? 0 : NOT_EASY) + random(`${type} ${same}`)();
    if (efforts.has(file.effort)) return "same effort as another";
    efforts.add(file.effort);
    taken.set(same, "twin in this batch");
    files.push(file);
    for (const [name, value] of Object.entries(made.facts ?? {})) {
      facts.set(name, [...(facts.get(name) ?? []), value]);
    }
    return undefined;
  };

  const bands = bandsByRank(count);
  const tallies = Difficulty.options.map((aim) => {
    const wanted = countOf(bands, aim);
    const most = wanted && Math.max(LEAST_TRIES, TRIES * wanted);
    const tally: Tally = {
      aim,
      wanted,
      kept: 0,
      tries: 0,
      discards: new Map(),
      facts: new Map(),
    };
    for (; tally.kept < wanted && tally.tries < most; tally.tries++) {
      const no = attempt(tally);
      if (no === undefined) tally.kept++;
      else tally.discards.set(no, (tally.discards.get(no) ?? 0) + 1);
    }
    return tally;
  });
  // Only after all three aims, so that the next run's count can be chosen.
  if (tallies.some(({ kept, wanted }) => kept < wanted)) {
    const reached = tallies.map((t) => `${t.kept} of ${t.wanted} ${t.aim}`);
    throw new Error(
      [
        `${type}: out of tries, reached ${reached.join(", ")}`,
        ...triedLines(tallies),
      ].join("\n"),
    );
  }

  const levels = checked(files, bands, handMade);
  const mix = Difficulty.options
    .map(
      (band) => `${levels.filter((l) => l.difficulty === band).length} ${band}`,
    )
    .join(", ");
  return {
    files,
    report: ({ commit, boardsAMinute }) =>
      [
        `- type: ${type}`,
        `- seed: ${seed}`,
        `- count: ${count}`,
        `- start: ${start}`,
        `- commit: ${commit}`,
        `- boards a minute: ${boardsAMinute}`,
        "",
        ...triedLines(tallies),
        "",
        ...poolLines(generator),
        "",
        `- bands: ${mix}`,
        "",
        ...lookLines(levels),
        "",
        "| id | effort | band | play |",
        "| --- | --- | --- | --- |",
        ...levels.map(
          ({ id, effort, difficulty }) =>
            `| ${id} | ${effort} | ${difficulty} | ${playUrl(id)} |`,
        ),
        "",
      ].join("\n"),
    summary: `${type}: ${count} levels (${mix})`,
  };
}

/**
 * The files with their bands, once they pass what load-levels.ts will ask of
 * them. `bands` are those of the ranks, so the counts are right as well.
 */
function checked(
  files: readonly GeneratedLevel[],
  bands: readonly Difficulty[],
  handMade: readonly LevelSource[],
): (GeneratedLevel & LevelFile)[] {
  const [{ type }] = files;
  const { rows, refused } = planBatch({
    levels: files,
    earlier: [],
    handMadeKeys: new Map(
      handMade.flatMap(({ id, data }) => {
        const key = boardHash(type, data);
        return key ? [[key, id]] : [];
      }),
    ),
    seed: type,
  });
  const loaded = new Map(rows.map((row) => [row.id, row.difficulty]));
  const byEffort = [...files].sort((a, b) => a.effort - b.effort);
  const ranked = new Map(byEffort.map(({ id }, rank) => [id, bands[rank]]));
  const levels = withBands(files).map((level, i) => ({
    ...files[i],
    ...level,
  }));
  const problems = [
    ...refused.map(({ id, reason }) => `${id}: refused, ${reason}`),
    ...levels.flatMap((level, i) => {
      const { id, difficulty } = level;
      const all = [difficulty, loaded.get(id) ?? "none", ranked.get(id)];
      return [
        ...checkLevel(level, files[i]).map(
          ({ rule, msg }) => `${id}: [${rule}] ${msg}`,
        ),
        ...(new Set(all).size > 1
          ? [`${id}: its band is ${all.join(", ")} (served, loaded, by rank)`]
          : []),
      ];
    }),
  ];
  if (problems.length > 0) {
    throw new Error(
      [`${type}: ${problems.length} problem(s)`, ...problems].join("\n"),
    );
  }
  return levels;
}

// ---- report ----------------------------------------------------------------

const playUrl = (id: string) => `${BLIND_SERVER}/play/${id}`;

const triedLines = (tallies: readonly Tally[]): string[] =>
  tallies.flatMap(({ aim, tries, kept, discards, facts }) => {
    const reasons = [...discards]
      .sort(([, a], [, b]) => b - a)
      .map(([reason, times]) => `${reason} ${times}`);
    return [
      `- ${aim} tries: ${tries}`,
      `- ${aim} boards kept: ${kept}`,
      `- ${aim} discards: ${reasons.join(", ") || "none"}`,
      ...[...facts].map(
        ([name, values]) =>
          `- ${aim} ${name}: ${Math.min(...values)} to ${Math.max(...values)}`,
      ),
    ];
  });

function poolLines(generator: Generator): string[] {
  const pool = generator.pool?.();
  if (!pool) return ["no pool: the limit is yield"];
  return Object.entries(pool).map(([name, size]) => `- pool, ${name}: ${size}`);
}

/** Three levels of each band to look at. */
const lookLines = (levels: readonly (GeneratedLevel & LevelFile)[]): string[] =>
  Difficulty.options.flatMap((band) => {
    const ofBand = levels
      .filter((level) => level.difficulty === band)
      .sort((a, b) => a.effort - b.effort);
    if (ofBand.length === 0) return [];
    const last = ofBand.length - 1;
    return Object.entries({ lowest: 0, middle: last >> 1, highest: last }).map(
      ([place, i]) =>
        `- ${band}, ${place}: ${ofBand[i].id}, effort ${ofBand[i].effort}, ${playUrl(ofBand[i].id)}`,
    );
  });
