// `pnpm lang:list`: the texts to translate, each with all it takes to do it.
// Each text comes as the line for its file in lang/, ready to be filled in.
import { parseArgs } from "node:util";
import { addressesOf } from "../src/client/locales.ts";
import {
  CODES,
  type Files,
  isMissing,
  readFiles,
  readTexts,
  type Text,
  translationOf,
} from "./lang-texts.ts";

const USAGE = `Usage:
  pnpm lang:list                      how many texts each language lacks, by part
  pnpm lang:list <language>           the texts it lacks
  pnpm lang:list <language> <part>... only these parts: names, site or a puzzle type
  --all                               also those it has, with their translation

Languages: ${CODES.join(", ")}`;

const wordsOf = (texts: Text[]) =>
  texts.reduce((n, { en }) => n + en.split(/\s+/).filter(Boolean).length, 0);

/** First what every page needs, then the types. */
function partsOf(texts: Text[]): Map<string, Text[]> {
  const parts = new Map<string, Text[]>([
    ["names", []],
    ["site", []],
  ]);
  for (const text of texts) {
    parts.set(text.part, [...(parts.get(text.part) ?? []), text]);
  }
  return parts;
}

function printTable(texts: Text[]): void {
  const files = CODES.map(readFiles);
  const row = (name: string, own: Text[]) => ({
    part: name,
    texts: own.length,
    words: wordsOf(own),
    ...Object.fromEntries(
      CODES.map((code, i) => [
        code,
        own.filter((text) => isMissing(files[i], text)).length,
      ]),
    ),
  });
  const parts = [...partsOf(texts)].map(([name, own]) => row(name, own));
  console.table([...parts, row("all", texts)]);
}

/** Where it stands, what it says in Vietnamese, and the line to fill in. */
function print(files: Files, text: Text): void {
  const { en, key, uses } = text;
  const saying = new Map<string, typeof uses>();
  for (const use of uses) {
    saying.set(use.vi, [...(saying.get(use.vi) ?? []), use]);
  }
  for (const [vi, same] of saying) {
    const kind = key
      ? "message"
      : same[0].at.endsWith(".json")
        ? "prompt"
        : "text";
    const more = same.length > 1 ? ` and ${same.length - 1} more` : "";
    console.log(`  // ${kind}, ${same[0].at}${more}`);
    console.log(`  //   vi: ${vi.replaceAll("\n", "\\n")}`);
  }
  if (saying.size > 1) {
    const [long] = addressesOf({ en, vi: "<the Vietnamese>" });
    console.log(`  // For more than one translation: ${JSON.stringify(long)}`);
  }
  const said = translationOf(files, text, uses[0]) ?? "";
  console.log(`  ${JSON.stringify(text.address)}: ${JSON.stringify(said)},`);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { all: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});
const [code, ...only] = positionals;
if (values.help) {
  console.log(USAGE);
  process.exit();
}
const { texts } = await readTexts();
const parts = partsOf(texts);
const wrong = only.filter((part) => !parts.has(part));
if ((code && !CODES.some((c) => c === code)) || wrong.length > 0) {
  console.error(`lang:list: no ${wrong[0] ?? code}\n\n${USAGE}`);
  process.exit(2);
}
if (!code) {
  printTable(texts);
} else {
  const files = readFiles(code);
  for (const [part, own] of parts) {
    if (only.length > 0 && !only.includes(part)) continue;
    const missing = own.filter((text) => isMissing(files, text));
    const shown = values.all ? own : missing;
    console.log(
      `// lang/${code}/${part}.json: ${own.length} texts, ${missing.length} to translate`,
    );
    for (const text of shown) print(files, text);
  }
}
