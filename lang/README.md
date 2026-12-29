# Translations

English and Vietnamese are written in the code, side by side, and are always complete. The other languages live here, one folder each. A browser loads only the language that is chosen, and of the puzzle types only the one that is played. A text without a translation shows in English.

## The files

| File in `lang/<code>/` | What it holds |
| --- | --- |
| `glossary.md` | The words this language uses for the game. Read it first, and keep to it. |
| `names.json` | The names of the puzzle types, seen on every page. |
| `site.json` | The pages, menus and messages, and what several types say alike. |
| `<type>.json` | One puzzle type: its board, its "How to play" and the sentences above its levels. |
| `index.ts` | Finds the files. Never edit it. |

A file is one flat JSON object. On the left the address of a text, never to be changed; on the right the translation:

```json
{
  "shop.balance|You have": "Du hast",
  "level.solvedOn|Solved on {date}": "Gelöst am {date}",
  "Holes": "Löcher",
  "Layer {n}": "Lage {n}"
}
```

- A message has its key in front: `key|English`. Every other text is just its English.
- The English is part of the address, so when it changes in the code, the old translation no longer fits and the new English shows until somebody translates it again.
- One English text that means two things gets two translations, told apart by the Vietnamese: `"Target|Đích"` and `"Target|Tổng cần tìm"` instead of `"Target"`. `pnpm lang:list` says where that is possible; most of the time one translation does for both.
- Every text has one file where it belongs. `lang:list` says which.

## The commands

```sh
pnpm lang:list                 # how many texts each language lacks, file by file
pnpm lang:list de              # the German texts that are missing
pnpm lang:list de site bounce  # only those of two files
pnpm lang:list de bounce --all # also those that are there, with their translation
pnpm lang:check de             # what is wrong in lang/de
pnpm exec biome check --write lang/de  # the layout of the files
```

`lang:list` prints each text as the line for its file, ready to be filled in, with where it stands and what it says in Vietnamese:

```
  // text, src/client/types/cubes/guide-data.ts:67
  //   vi: Lỗ
  "Holes": "",
```

Copy the lines without the comments (JSON has none) and without a comma after the last one. `lang:check` ends with an error for an unknown address, an empty text, a placeholder that differs from the English and a guillemet. It only lists what is the same as in English, or was written for an older English text: look at those. A missing text is no error, and nothing here is part of `pnpm lint`, the tests or CI.

## The order of work

1. **`glossary.md`**, then **`names.json`**: every other text uses these words.
2. **`site.json`**: it has the names of the buttons, which the guides quote.
3. **The puzzle types**, one file after the other. Read `src/client/types/<type>/guide-data.ts` and `Guide.tsx` first, to see what the player sees beside each text.
4. `pnpm exec biome check --write lang/<code>`, then `pnpm lang:check <code>`.
5. Look at it: `pnpm dev`, choose the language, and open the pages in a window as narrow as a phone.

## The rules

**How it sounds**

- Natural, short and friendly, as a good game speaks in that language. Translate what is meant, not the words. The Vietnamese is the second opinion: it often says which meaning it is.
- The informal form of address where a game would use it: du, tú, tu, je, ты; Portuguese as in Brazil, with você; Indonesian with kamu; Japanese in です/ます; Korean in 해요체 (-아요/-어요); Arabic in Modern Standard Arabic, a label as a verbal noun (مصدر) where that is natural and otherwise the masculine singular, as apps do; Chinese with 你, the traditional one as in Taiwan.
- The player can be anybody: choose words without a gender where the language has them ("¡Estrénalo!" rather than "¡Sé el primero!").
- One word for one thing, everywhere: the one in the glossary. A new word goes into the glossary.

**What stays**

- Brainful, Coprimal, IQ, passkey, Google, GitHub, and the names of keys (Enter, Backspace, Q, E).
- Every placeholder, `{n}` or `{name}`, letter by letter. It may stand elsewhere in the sentence.
- A line break (`\n`) where the English has one: those texts stand in two lines.

**What to look at**

- **Length:** about as long as the English. The tight places are the bar at the bottom of a phone (`nav.*`), the six tools under a level (`common.undo`, `common.reset`, `common.hint`, `level.favorite`, `level.share`, `level.helpShort`: about 45 letters all together), the tabs of a guide (up to 9 letters), the names in a small picture ("Layer {n}": no wider than the English) and the rows of keys (up to 8 words).
- **Any number:** there are no plural forms, and `{n}` may be 1, 2, 5 or 21. Say it so that it is right for each: "Sterne: {n}", "Звёзды: {n}". Some texts have a second one for a single thing (`played.one` beside `played.many`).
- **Pieces:** a text that begins with a small letter is a part of a sentence, of a list or behind a number ("{n} stars"). Look in its file what stands around it.
- **Buttons:** a text that names a button uses exactly the words of that button, in quotes.
- **Full stops** as in the English: a label has none.
- A row of keys is a label, so an infinitive: "Zahl eingeben", not "Gib die Zahl ein".

**Signs**

- Straight double quotes, `\"` in JSON. Never guillemets, in no language. Japanese and Traditional Chinese use 「 」.
- French: a no-break space (U+00A0) before `?`, `!`, `:` and `;`.
- Japanese and Chinese: full-width signs, `，` `。` `？` `！` `：` `（` `）`; the Japanese comma is `、`. Chinese has a space between its characters and a number or a Latin word, Japanese has none.
- Korean: the signs of English (`.` `,` `?` `!`), straight double quotes.
- Arabic: its own signs `،` `؛` `؟`, straight double quotes, and the digits 0 to 9 (never ٠ to ٩): the boards show those. Never a direction mark (U+200E, U+200F, U+2066 to U+2069) in a text: the page sets them itself around each line, number and name.

## Who may edit what

A translator edits `lang/<code>/` of one language and nothing else, so several can work at the same time. When two share a language, one writes the glossary, `names.json` and `site.json` first; then each takes some of the types, and no file has two writers.

## For those who write code

- A new text needs English and Vietnamese only, `{ en, vi }` or a message in `addMessages`, and shows through `t(...)` of `useT()`. The other languages catch up here.
- Never put a sentence together from pieces, and leave the full stop inside the text: word order and signs differ. Use placeholders.
- Only English and Vietnamese, because no player sees them: `/admin`, `/styleguide` and the parts of the community pages for admins. The list is `LEFT_OUT` in `scripts/lang-texts.ts`.
- Also not here: link previews (`src/worker/share-page.ts`), which are English, the `hints` of a level file, which are drawn on the board and shown nowhere as text, and the countries of the flag game, which the browser names (`src/client/types/flags/names.ts`).
- One more language: a line in `LANGUAGES` (`src/client/locales.ts`) and a folder with an `index.ts` like the others.
