// Every text that a player sees, found in the code, and what lang/ has for it:
// for lang-list.ts and lang-check.ts. How it is stored: lang/README.md.
//
// A text is an object with `en` and `vi` in the client or the core: two strings,
// or two objects of strings by key, which are the messages of `addMessages`.
// The `prompt` of a level is one as well.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseAst, transformWithEsbuild } from "vite";
import { addressesOf, isLocale, LANGUAGES } from "../src/client/locales.ts";
import { ownerOf, readTypeFolders } from "./check-type-names.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Only in English and Vietnamese, because no player sees them. */
const LEFT_OUT = [
  "src/client/pages/Admin", // the page and its parts, Admin*.tsx
  "src/client/ui/AdminCard.tsx",
  "src/client/community/Reports.tsx",
  "src/client/community/Pictures.tsx",
  "src/client/pages/Styleguide.tsx",
];
const LEFT_OUT_KEYS = /^styleguide\./;
// Also not read here: src/worker (link previews, the mail to the owner), and the
// `hints` of the level files, which are drawn on the board and shown nowhere.

/** The languages with a folder in lang/. */
export const CODES = LANGUAGES.map(({ code }) => code).filter(
  (code) => !isLocale(code),
);

/** A place where a text stands: `at` is "src/client/shop/Shop.tsx:12". */
export type Use = { part: string; vi: string; at: string };

export type Text = {
  /** Where a file of lang/ has it, if it needs one translation only. */
  address: string;
  /** Of a message. */
  key?: string;
  en: string;
  /** The file it goes in: "names", "site" or a puzzle type. */
  part: string;
  uses: Use[];
};

// biome-ignore lint/suspicious/noExplicitAny: a node of the syntax tree
type Node = any;

/** A string that is written out, not put together. */
function stringOf(node: Node): string | undefined {
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return node?.type === "Literal" && typeof node.value === "string"
    ? node.value
    : undefined;
}

/** The values of an object by key; none when it is something else. */
const fieldsOf = (node: Node): Map<string, Node> =>
  new Map(
    (node?.type === "ObjectExpression" ? node.properties : []).map(
      ({ key, value }: Node) => [key?.name ?? String(key?.value), value],
    ),
  );

const PUT_TOGETHER = /^(?:Template|Binary|Conditional)/;

const filesIn = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .map((file) => `${dir}/${file.replaceAll("\\", "/")}`)
    .sort();

/** All texts, and the places where one is put together: no list has those. */
export async function readTexts(): Promise<{ texts: Text[]; built: string[] }> {
  const types = readTypeFolders(ROOT);
  const found = new Map<string, Text>();
  const built: string[] = [];
  const add = (en: string, key: string | undefined, use: Use) => {
    const address = addressesOf({ en, vi: use.vi }, key).at(-1) as string;
    const text = found.get(address);
    if (!text) {
      found.set(address, { address, key, en, part: use.part, uses: [use] });
      return;
    }
    text.uses.push(use);
    // What several types say is in a file that is always there.
    if (text.part !== use.part) {
      const isName = [text.part, use.part].includes("names");
      text.part = isName ? "names" : "site";
    }
  };

  for (const file of [...filesIn("src/client"), ...filesIn("src/core")]) {
    if (!/\.tsx?$/.test(file) || LEFT_OUT.some((o) => file.startsWith(o))) {
      continue;
    }
    const source = readFileSync(join(ROOT, file), "utf8");
    if (!/\bvi\b/.test(source)) continue;
    const isEntry = file.endsWith("/entry.ts");
    const part = isEntry ? "names" : (ownerOf(file, types) ?? "site");
    /** On from the text before: the same words may stand there twice. */
    let from = 0;
    const placeOf = (words: string) => {
      const at = source.indexOf(words, from);
      if (at >= 0) from = at + 1;
      return `${file}:${source.slice(0, from).split("\n").length}`;
    };
    const read = (enNode: Node, viNode: Node, key?: string) => {
      const [en, vi] = [stringOf(enNode), stringOf(viNode)];
      const at = placeOf(key ?? en ?? "");
      if (en !== undefined && vi !== undefined) {
        if (!key || !LEFT_OUT_KEYS.test(key)) add(en, key, { part, vi, at });
      } else if ([enNode, viNode].some((n) => PUT_TOGETHER.test(n?.type))) {
        built.push(at);
      }
    };
    const visit = (node: Node): void => {
      const fields = fieldsOf(node);
      const [en, vi] = [fields.get("en"), fields.get("vi")];
      if (en && vi) {
        const messages = fieldsOf(en);
        if (messages.size === 0) read(en, vi);
        for (const [key, said] of messages)
          read(said, fieldsOf(vi).get(key), key);
      }
      for (const child of Object.values(node)) {
        if (child !== null && typeof child === "object") visit(child);
      }
    };
    // Without the types, which `parseAst` does not know.
    const { code } = await transformWithEsbuild(source, file, {
      jsx: "automatic",
      target: "esnext",
    });
    visit(parseAst(code));
  }

  for (const at of filesIn("levels").filter((f) => f.endsWith(".json"))) {
    const { type, prompt } = JSON.parse(readFileSync(join(ROOT, at), "utf8"));
    if (prompt) add(prompt.en, undefined, { part: type, vi: prompt.vi, at });
  }
  return { texts: [...found.values()], built };
}

/** The files of a language by part, each a translation by address. */
export type Files = ReadonlyMap<string, Readonly<Record<string, string>>>;

export function readFiles(code: string): Files {
  const dir = join(ROOT, "lang", code);
  const names = existsSync(dir) ? readdirSync(dir) : [];
  const files = new Map<string, Record<string, string>>();
  for (const name of names.filter((name) => name.endsWith(".json"))) {
    try {
      const words = JSON.parse(readFileSync(join(dir, name), "utf8"));
      files.set(name.slice(0, -".json".length), words);
    } catch (e) {
      throw new Error(`lang/${code}/${name} is not JSON`, { cause: e });
    }
  }
  return files;
}

/** What the site shows there, from the files that are loaded by then. */
export function translationOf(files: Files, text: Text, use: Use) {
  const loaded = ["names", "site", use.part].map((part) => files.get(part));
  return addressesOf({ en: text.en, vi: use.vi }, text.key)
    .flatMap((address) => loaded.map((words) => words?.[address]))
    .find(Boolean);
}

export const isMissing = (files: Files, text: Text): boolean =>
  text.uses.some((use) => translationOf(files, text, use) === undefined);
