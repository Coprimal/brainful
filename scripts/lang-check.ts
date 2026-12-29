// `pnpm lang:check [language]...`: what is wrong in lang/. Run by who translates,
// never by lint, the tests or CI: when an English text changes in the code, what
// was written for the old one is a fault here, and the site shows the new English.
// Exit 1 = a fault; a text without a translation is none.
import { addressesOf } from "../src/client/locales.ts";
import { CODES, isMissing, readFiles, readTexts } from "./lang-texts.ts";

const asked = process.argv.slice(2);
const wrong = asked.find((code) => !CODES.some((c) => c === code));
if (wrong) {
  console.error(
    `lang:check: no ${wrong}\n\nUsage: pnpm lang:check [${CODES.join("|")}]...`,
  );
  process.exit(2);
}

const { texts, built } = await readTexts();
/** The text of each address, long and short. */
const known = new Map(
  texts.flatMap((text) =>
    text.uses.flatMap(({ vi }) =>
      addressesOf({ en: text.en, vi }, text.key).map(
        (address) => [address, text] as const,
      ),
    ),
  ),
);
const keys = new Set(texts.map(({ key }) => key));

const placesOf = (text: string) =>
  (text.match(/\{\w+\}/g) ?? []).sort().join(" ") || "none";

/** `items` under a heading, when there are any. */
function print(heading: string, items: string[]): void {
  if (items.length === 0) return;
  console.log(`  ${heading}: ${items.length}`);
  for (const item of items) console.log(`    ${item}`);
}

let faults = 0;
for (const code of asked.length > 0 ? asked : CODES) {
  const files = readFiles(code);
  const wrongs: string[] = [];
  const changed: string[] = [];
  const moved: string[] = [];
  const same: string[] = [];
  for (const [part, words] of files) {
    for (const [address, said] of Object.entries(words)) {
      const at = `${part}.json ${JSON.stringify(address)}`;
      const text = known.get(address);
      if (!text) {
        const isOld = keys.has(address.split("|")[0]);
        (isOld ? changed : wrongs).push(isOld ? at : `${at}: no such text`);
        continue;
      }
      const { en } = text;
      if (typeof said !== "string" || said.trim() === "") {
        wrongs.push(`${at}: empty`);
        continue;
      }
      if (/[\u00ab\u00bb]/.test(said)) wrongs.push(`${at}: a guillemet`);
      if (placesOf(said) !== placesOf(en)) {
        wrongs.push(`${at}: has ${placesOf(said)}, not ${placesOf(en)}`);
      }
      if (text.part !== part) moved.push(`${at}: goes in ${text.part}.json`);
      if (said === en) same.push(at);
    }
  }
  const missing = texts.filter((text) => isMissing(files, text)).length;
  console.log(`${code}: ${texts.length - missing} of ${texts.length} texts`);
  print("Wrong", wrongs);
  print("The English is another one now: translate it again", changed);
  print("In another file than its own", moved);
  print("The same as in English: right?", same);
  faults += wrongs.length;
}
print("Put together in the code, so nobody can translate it", built);
if (faults > 0) process.exit(1);
