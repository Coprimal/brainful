// The rules of the "answer" type (Mystery Number), pure and without zod:
// lines such as "A + B = 11", where every letter is one whole number from 0 to
// MAX_NUMBER, and a last line "… = ?" that asks for a number. The client view draws the same
// tokens; answer-solve.ts proves that the lines give the stored number.

export type AnswerData = { lines: string[]; answer: string };

export const LETTERS = "ABCDEF";
/** The largest number of a letter: a rule of the game, told in the guide. */
export const MAX_NUMBER = 99;
export const MIN_LINES = 2;
export const MAX_LINES = 6;
export const MAX_LINE = 24;
/** So that a line still fits a phone. */
export const MAX_TOKENS = 13;
/** Two digits at least: a single one could be guessed. */
export const MIN_ANSWER = 2;
export const MAX_ANSWER = 6;
/** Of a submission, before the spaces around it are cut off. */
export const MAX_TYPED = 20;

/** What a line may hold: letters, digits, signs and spaces, never words. */
export const LINE_CHARS = /^[A-F0-9+\-×÷=?() ]*$/;
const ANSWER = new RegExp(`^[1-9]\\d{${MIN_ANSWER - 1},${MAX_ANSWER - 1}}$`);
const TOKEN = /[A-F]|\d+|[+\-×÷=?()]/g;

/** The numbers of the letters, by their place in LETTERS; NaN: not known. */
export type Values = readonly number[];
type Side = (v: Values) => number;
/** One line as an equation, and the letters in it, each once. */
export type Clue = { left: Side; right: Side; letters: number[] };
export type Puzzle = { clues: Clue[]; asked: Side; letters: number[] };

export const tokensOf = (line: string): string[] => line.match(TOKEN) ?? [];
export const isLetter = (token: string) => /^[A-F]$/.test(token);

/** Equal numbers; fractions on the way (7 ÷ 2 × 2) may be off by a hair. */
export const same = (a: number, b: number) =>
  a === b ||
  (!(Number.isInteger(a) && Number.isInteger(b)) &&
    Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)));

const OPS: Record<string, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "×": (a, b) => a * b,
  "÷": (a, b) => (b === 0 ? Number.NaN : a / b),
};

/** One side of a line, × and ÷ before + and -; null when it makes no sense. */
function sideOf(tokens: readonly string[]): Side | null {
  let i = 0;
  const chain = (next: () => Side | null, signs: string): Side | null => {
    let side = next();
    while (side && signs.includes(tokens[i] ?? " ")) {
      const op = OPS[tokens[i++] as string] as (a: number, b: number) => number;
      const [a, b] = [side, next()];
      side = b && ((v) => op(a(v), b(v)));
    }
    return side;
  };
  const atom = (): Side | null => {
    const token = tokens[i++] ?? "";
    if (token === "(") {
      const inside = sum();
      return tokens[i++] === ")" ? inside : null;
    }
    if (isLetter(token)) {
      const k = LETTERS.indexOf(token);
      return (v) => v[k] ?? Number.NaN;
    }
    const n = Number(token);
    return /^\d/.test(token) ? () => n : null;
  };
  const product = () => chain(atom, "×÷");
  const sum = (): Side | null => chain(product, "+-");
  const side = sum();
  return i === tokens.length ? side : null;
}

const lettersOf = (tokens: readonly string[]) =>
  [...new Set(tokens.filter(isLetter))].map((t) => LETTERS.indexOf(t));

/** The lines as equations and the question; or what is wrong with them. */
export function parse(lines: readonly string[]): Puzzle | string {
  const clues: Clue[] = [];
  const last = lines.length - 1;
  for (const [i, line] of lines.entries()) {
    const at = `line ${i + 1}`;
    if (!LINE_CHARS.test(line)) return `${at}: a character is not allowed`;
    const tokens = tokensOf(line);
    if (tokens.length > MAX_TOKENS) return `${at}: over ${MAX_TOKENS} signs`;
    const cut = tokens.indexOf("=");
    const [a, b] = [tokens.slice(0, cut), tokens.slice(cut + 1)];
    const left = cut < 0 ? null : sideOf(a);
    if (i === last) {
      if (!left || b.join() !== "?") return `${at}: must end in "= ?"`;
      const letters = lettersOf(a);
      const known = new Set(clues.flatMap((c) => c.letters));
      if (!letters.length) return `${at}: asks for no letter`;
      if (letters.some((k) => !known.has(k)))
        return `${at}: a letter is in no other line`;
      return { clues, asked: left, letters: [...known] };
    }
    const right = sideOf(b);
    if (!left || !right) return `${at}: not an equation`;
    const letters = lettersOf(tokens);
    if (!letters.length) return `${at}: has no letter`;
    clues.push({ left, right, letters });
  }
  return "no lines";
}

/** What is wrong with a level's data, or null. Cheap: it never searches. */
export function levelProblem(data: unknown): string | null {
  const { lines, answer } = (data ?? {}) as Partial<AnswerData>;
  if (!Array.isArray(lines) || !lines.every((l) => typeof l === "string"))
    return "lines must be a list of texts";
  if (lines.length < MIN_LINES || lines.length > MAX_LINES)
    return `needs ${MIN_LINES} to ${MAX_LINES} lines`;
  if (lines.some((l) => l.length > MAX_LINE))
    return `a line has over ${MAX_LINE} characters`;
  if (typeof answer !== "string" || !ANSWER.test(answer))
    return `answer must have ${MIN_ANSWER} to ${MAX_ANSWER} digits, no 0 first`;
  const puzzle = parse(lines);
  return typeof puzzle === "string" ? puzzle : null;
}

export const isAnswer = (d: AnswerData, typed: string) =>
  typed.trim() === d.answer;
