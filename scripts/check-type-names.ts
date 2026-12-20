// Keeps each puzzle type in its own files. Run by `pnpm lint` as
// `node scripts/check-type-names.ts` (Node strips the types).
//
// A type's own files are its client folder `src/client/types/<type>/` and its
// core rules `src/core/types/<type>.ts` (and `<type>-*.ts`). The two
// registries, `src/client/types/registry.ts` and `src/core/registry.ts`, may
// name every type. Anywhere else under src/ and scripts/ (tests are not
// scanned) it fails on:
//   - a comparison of a type to a type name: `type === "trail"`,
//     `level.type !== "trail"` (an operand whose last name ends in "type"),
//     and any `case "trail":`;
//   - an import (static, side-effect, `export from` or `import()`) from a
//     type's client folder, unless the file is in that same folder.
// Type names are the folder names under src/client/types/. Comments are
// skipped. Exit 1 = a violation, each printed as `file:line: message`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCAN = ["src", "scripts"];
const TYPES_DIR = "src/client/types";
const REGISTRIES = new Set([
  "src/client/types/registry.ts",
  "src/core/registry.ts",
]);
const SOURCE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

const posix = (p: string) => p.split(sep).join("/");

/** Type folders on the client: these are the type names. */
export function readTypeFolders(root: string): Set<string> {
  return new Set(
    readdirSync(join(root, TYPES_DIR)).filter((name) =>
      statSync(join(root, TYPES_DIR, name)).isDirectory(),
    ),
  );
}

/** The type a file belongs to, if it is one of a type's own files. */
export function ownerOf(file: string, names: Set<string>): string | null {
  const client = file.match(/^src\/client\/types\/([^/]+)\//);
  if (client) return client[1];
  const core = file.match(/^src\/core\/types\/([^/.]+?)(?:-[^/]*)?\.ts$/);
  return core && names.has(core[1]) ? core[1] : null;
}

/** Strips control characters so a path or token cannot forge terminal output. */
const clean = (s: string) =>
  // biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
  s.replace(/[\u0000-\u001f\u007f-\u009f]/g, "?");

export type Token = {
  kind: "id" | "num" | "str" | "punct";
  value: string;
  line: number;
};

const ID_START = /[A-Za-z_$\u0080-￿]/;
const ID_PART = /[\w$\u0080-￿]/;
const PUNCTS = [
  "===",
  "!==",
  "...",
  "?.",
  "==",
  "!=",
  "=>",
  "&&",
  "||",
  "??",
] as const;
// After these, a `/` starts a regular expression, not a division.
const BEFORE_REGEX = new Set([
  "return",
  "typeof",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "yield",
  "await",
]);

/**
 * JS/TS tokens without comments. Strings keep their (raw) contents; a
 * template literal without `${}` is a string, one with it is split around
 * its expressions. A quote in JSX text ("don't") ends at the line's end.
 */
export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const braces: ("code" | "template")[] = [];
  let i = 0;
  let line = 1;
  const push = (kind: Token["kind"], value: string, at: number) =>
    out.push({ kind, value, line: at });

  const regexAllowed = () => {
    const prev = out.at(-1);
    if (!prev) return true;
    if (prev.kind === "id") return BEFORE_REGEX.has(prev.value);
    if (prev.kind === "num" || prev.kind === "str") return false;
    // `</` closes a JSX tag.
    return ![")", "]", "}", "<"].includes(prev.value);
  };

  /** Reads a template's text from `i` up to "`" or "${". */
  const templateText = () => {
    const start = line;
    let text = "";
    while (i < src.length) {
      const c = src[i];
      if (c === "\\") {
        text += src.slice(i, i + 2);
        if (src[i + 1] === "\n") line++;
        i += 2;
      } else if (c === "`") {
        i++;
        push("str", text, start);
        return;
      } else if (c === "$" && src[i + 1] === "{") {
        i += 2;
        braces.push("template");
        push("punct", "${", start);
        return;
      } else {
        if (c === "\n") line++;
        text += c;
        i++;
      }
    }
  };

  while (i < src.length) {
    const c = src[i];
    if (c === "\n") {
      line++;
      i++;
    } else if (/\s/.test(c)) {
      i++;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      for (let k = i; k < stop; k++) if (src[k] === "\n") line++;
      i = stop;
    } else if (c === '"' || c === "'") {
      let text = "";
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\") {
          text += src.slice(i, i + 2);
          i += 2;
        } else text += src[i++];
      }
      if (src[i] === c) i++;
      push("str", text, line);
    } else if (c === "`") {
      i++;
      templateText();
    } else if (c === "/" && regexAllowed()) {
      let inClass = false;
      i++;
      while (i < src.length && src[i] !== "\n") {
        const r = src[i];
        if (r === "\\") i++;
        else if (r === "[") inClass = true;
        else if (r === "]") inClass = false;
        else if (r === "/" && !inClass) break;
        i++;
      }
      i++;
      while (i < src.length && ID_PART.test(src[i])) i++;
      push("punct", "/regex/", line);
    } else if (ID_START.test(c)) {
      let k = i + 1;
      while (k < src.length && ID_PART.test(src[k])) k++;
      push("id", src.slice(i, k), line);
      i = k;
    } else if (/\d/.test(c)) {
      let k = i + 1;
      while (k < src.length && /[\w.]/.test(src[k])) k++;
      push("num", src.slice(i, k), line);
      i = k;
    } else if (c === "{") {
      braces.push("code");
      push("punct", c, line);
      i++;
    } else if (c === "}") {
      i++;
      if (braces.pop() === "template") templateText();
      else push("punct", c, line);
    } else {
      const op = PUNCTS.find((p) => src.startsWith(p, i)) ?? c;
      push("punct", op, line);
      i += op.length;
    }
  }
  return out;
}

const EQUALITY = new Set(["===", "!==", "==", "!="]);
const endsInType = (t: Token | undefined) =>
  t?.kind === "id" && /type$/i.test(t.value);

/** The last name of the member chain that starts at `k` (`a.b?.type`). */
function chainEnd(tokens: Token[], k: number): Token | undefined {
  let last = tokens[k];
  if (last?.kind !== "id") return undefined;
  while (
    (tokens[k + 1]?.value === "." || tokens[k + 1]?.value === "?.") &&
    tokens[k + 2]?.kind === "id"
  ) {
    k += 2;
    last = tokens[k];
  }
  return last;
}

/** The module a token is the specifier of, if any. */
function isSpecifier(tokens: Token[], k: number): boolean {
  const prev = tokens[k - 1];
  if (prev?.kind === "id" && (prev.value === "from" || prev.value === "import"))
    return true;
  return prev?.value === "(" && tokens[k - 2]?.value === "import";
}

/** Violations in one file (`file` is a posix path relative to `root`). */
export function check(
  file: string,
  src: string,
  names: Set<string>,
  root: string,
): string[] {
  const errors: string[] = [];
  const owner = ownerOf(file, names);
  const tokens = tokenize(src);
  tokens.forEach((tok, k) => {
    if (tok.kind !== "str") return;
    const at = `${clean(file)}:${tok.line}`;
    if (names.has(tok.value) && tok.value !== owner) {
      const prev = tokens[k - 1];
      const next = tokens[k + 1];
      const compared =
        (EQUALITY.has(prev?.value ?? "") && endsInType(tokens[k - 2])) ||
        (EQUALITY.has(next?.value ?? "") &&
          endsInType(chainEnd(tokens, k + 2)));
      if (compared) {
        errors.push(
          `${at}: compares a type to "${clean(tok.value)}"; use a flag in the type's registry entry instead`,
        );
      } else if (prev?.value === "case" && next?.value === ":") {
        errors.push(
          `${at}: \`case "${clean(tok.value)}":\` names a type; use a flag in the type's registry entry instead`,
        );
      }
    }
    if (isSpecifier(tokens, k) && tok.value.startsWith(".")) {
      const target = posix(
        relative(root, resolve(root, dirname(file), tok.value)),
      );
      const folder = target.match(/^src\/client\/types\/([^/]+)\//)?.[1];
      if (folder && names.has(folder) && folder !== owner) {
        errors.push(
          `${at}: imports "${clean(tok.value)}" from the ${clean(folder)} type's folder; go through src/client/types/registry.ts`,
        );
      }
    }
  });
  return errors;
}

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) yield* sources(path);
    else if (SOURCE.test(entry.name)) yield path;
  }
}

function main() {
  const names = readTypeFolders(ROOT);
  const errors: string[] = [];
  let count = 0;
  for (const root of SCAN) {
    for (const file of sources(root)) {
      if (REGISTRIES.has(file)) continue;
      count++;
      errors.push(
        ...check(file, readFileSync(join(ROOT, file), "utf8"), names, ROOT),
      );
    }
  }
  if (errors.length) {
    for (const e of errors) console.error(e);
    console.error(
      `check-type-names: ${errors.length} violation(s). A type is named only in its own files (src/client/types/<type>/, src/core/types/<type>.ts) and the two registries.`,
    );
    process.exit(1);
  }
  console.log(
    `check-type-names: OK (${count} files, types: ${[...names].map(clean).join(", ")})`,
  );
}

// Only when run as a script, so tests can import the pure functions.
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
