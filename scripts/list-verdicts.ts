// `pnpm levels:verdicts`: the levels whose board the admin found easier or
// harder than its label. Only a list to decide from: it changes nothing.
import { fileURLToPath } from "node:url";
import { boardKey } from "./check-level.ts";
import { readLevelFiles } from "./level-files.ts";
import { readVerdicts } from "./verdicts.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const levels = readLevelFiles(ROOT).map((l) => l.file);
const verdicts = new Map(
  [...new Set(levels.map((l) => l.type))].map((type) => [
    type,
    readVerdicts(ROOT, type).map((v) => ({
      ...v,
      board: boardKey(type, v.data),
    })),
  ]),
);

let none = 0;
let unlike = 0;
for (const { id, type, difficulty, data } of levels) {
  const board = boardKey(type, data);
  const judged = verdicts.get(type)?.filter((v) => v.board === board) ?? [];
  if (judged.length === 0) none++;
  if (judged.every((v) => v.verdict === difficulty)) continue;
  unlike++;
  console.log(`levels/${type}/${id}.json is ${difficulty}`);
  for (const { verdict, label, at, note } of judged) {
    const seen = label === null ? ", blind" : "";
    console.log(
      `  judged ${verdict} (${at}${seen})${note ? `: ${JSON.stringify(note)}` : ""}`,
    );
  }
}
console.log(
  `${levels.length} levels: ${unlike} judged unlike their label, ${none} without a verdict`,
);
