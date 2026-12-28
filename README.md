# Brainful

Puzzle games for brain training: small, calm levels you play in the browser,
in English and Vietnamese.

- About 60 puzzle types on flat and 3D boards, three difficulties, timed levels,
  hints on the board.
- A Puzzle of the Day (double stars), a daily trio, a puzzle for the week and
  one for the month, and an archive of past days.
- Doors: one fixed row of levels, the same for everyone, opened one by one.
- A weekly IQ test: seven puzzles that get harder or easier as you go, a score of
  its own from 0 to 100 %, its history and a leaderboard.
- Stars, streaks with freezes, badges, board themes, favorites, sharing.
- Play as a guest, or sign in to keep your progress, collect badges and join the
  leaderboards.
- Make your own Pixel, Trail and Maze levels, publish them, and play what other
  players made.

Preact 11 + preact-iso, TypeScript, Vite, Vitest, Biome, on Cloudflare Workers
and D1. New levels are welcome: see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Requirements

- Node 24 (`.nvmrc`; `nvm use`)
- pnpm 12.26 (`packageManager` in `package.json`)

## Run

Install (fresh checkout):

```sh
nvm use                            # Node 24
pnpm install
cp -n .dev.vars.example .dev.vars  # optional: admin password, sign-in, mail
pnpm db:local                      # local database: once, and after new migrations
```

Run locally:

```sh
pnpm dev        # dev mode, http://localhost:5173
pnpm prod       # prod mode, same address and database: stop `pnpm dev` first

pnpm try:setup  # a try-out database with six example levels
pnpm try:dev    # dev mode on it, http://localhost:5175
pnpm try:prod   # prod mode on it, same address: stop `pnpm try:dev` first
```

Deploy:

```sh
pnpm exec cloudflare deploy --dry-run  # builds and checks, uploads nothing
pnpm exec cloudflare deploy
```

- Nothing is deployed yet. The first deploy attaches the domain and puts the
  site online; do the steps that [Production database](#production-database)
  lists before it.
- The first deploy also takes `--secrets-file <file>`: the command refuses a
  new Worker while a secret of `cloudflare.config.ts` is missing. The file is
  JSON, `{ "ADMIN_PASSWORD": "...", ... }` with all seven names, and lives
  outside the repository, under a name without `.dev.vars` (a local build
  would read it). Later deploys keep the secrets; one is changed with
  `pnpm exec cloudflare workers secrets update <NAME> --worker brainful --type secret_text`.
- Put `BRAINFUL_GENERATED=1` in front of every deploy from the one just before
  the first load of generated levels on. Never load levels under a build
  without it.
- Never deploy with `--prebuilt`: `pnpm prod` leaves a build with a local
  address in `.cloudflare/output`.

Other commands:

```sh
pnpm db:seed        # optional: fake players on the local leaderboards
pnpm test           # vitest
pnpm levels:check   # validates every level file
pnpm levels:stamp   # publishes new levels: writes their number, date and door
pnpm levels:verdicts  # levels that felt easier or harder than their label
pnpm iq:report      # IQ tests in the local database: scores and time limits
pnpm lint           # biome + type-name check
pnpm typecheck
pnpm build
```

### Dev mode and prod mode

| Mode | For | Commands | What is on |
| --- | --- | --- | --- |
| Dev | Making levels and code | `pnpm dev`, `pnpm try:dev` | Admin mode without a password, the test player "Dev", levels not stamped yet |
| Prod | Seeing the site as players will | `pnpm prod`, `pnpm try:prod` | None of these; admin only with `ADMIN_PASSWORD` in `.dev.vars` |

Prod mode is a production build with generated levels on. To be signed in there,
first sign in as "Dev" in dev mode: both share the address and the database, so
the session carries over. Or set up a provider in `.dev.vars`; its redirect
address must name the port in use.

Both modes run on this Mac alone, with no Docker and no Cloudflare account.
Start a running prod mode again after any other build.

## Puzzle types

| Type | Name | The puzzle |
| --- | --- | --- |
| `trail` | Trail | One line through every cell, meeting the numbers in order |
| `sudoku6` | Sudoku 6 | 1 to 6 in every row, column and box |
| `balance` | Balance | As many circles as squares, never three in a line |
| `gems` | Gems | One gem per row, column and region, none touching |
| `blocks` | Blocks | Rectangles as large as the number inside |
| `lights` | Lanterns | Taps that switch neighbours, to match a picture |
| `nonogram` | Pixel | Runs of cells that draw a picture |
| `maze` | Maze | Keys, doors and a way out |
| `push` | Crates | Push every crate onto a spot |
| `latin` | More or Less | Each number once per row and column, and every `<` true |
| `pipes` | Pipes | Turned tiles that carry water everywhere without a leak |
| `fence` | Loop | One closed line; a number counts the sides on it |
| `stroke` | One Stroke | Every line drawn once, without lifting the finger |
| `slide` | Sliding Tiles | Numbers slid into order through one gap |
| `patch` | Shapes | Pieces that fill an outline |
| `scales` | Weights | Loose weights that level every scale |
| `river` | River Crossing | Everyone over the river, nobody left with the wrong one |
| `answer` | Mystery Number | Shapes that stand for numbers, and one to work out |
| `robot` | Robot | A short program that takes a robot to every star |
| `mirror` | Symmetry | Pieces joined into a shape with a mirror line |
| `sums` | Sum Hunt | Every rectangle of digits that makes the target |
| `link` | Color Pairs | Lines that join equal dots and use every cell |
| `knight` | Knight's Tour | A chess knight on every square once |
| `pyramid` | Number Pyramid | Three blocks that make a number |
| `cards` | Four Cards | Four cards that keep every rule |
| `roll` | Rolling Die | A die rolled onto marks, their number on top |
| `sight` | Lines of Sight | Shapes placed by what is seen from the edges |
| `fleet` | Fleet | Hidden ships, found by the numbers around them |
| `pegs` | Last Peg | Jumps that take pegs off until one is left |
| `swap` | Trading Places | Two kinds of pieces that change places |
| `shift` | Shifting Rows | Rows and columns pushed round to match a picture |
| `twist` | Turning Blocks | Blocks of four turned to match a picture |
| `jump` | Leaps | Leaps as long as the number under the piece |
| `flags` | Flags | The flags of all countries |
| `recall` | Flashback | Squares tapped in the order they lit up |
| `hanoi` | Tower of Hanoi | Discs moved from peg to peg, never onto a smaller one |
| `mines` | Minesweeper | Every cell opened but the mines, without a guess |
| `matrix` | Missing Picture | The picture that completes a 3×3 grid |
| `sequence` | Next Number | The number that comes next |
| `labyrinth` | Classic Maze | A maze with walls only, as printed on paper |
| `climb` | Step Up | Crates pushed as steps up to a flag |
| `shadow` | Shadows | Few cubes that throw two wanted shadows |
| `cubes` | Count the Cubes | Cubes counted, hidden ones too |
| `slice` | Slices | The shape of a cut through a solid |
| `beam` | Light Beam | Pillars turned until light reaches the crystals |
| `water` | Water Level | Valves that raise the water to swim up |
| `wheel` | Turntable | Parts of the floor turned into a way |
| `rails` | On Rails | Blocks that carry the player along their rails |
| `twins` | Twins | Walkers that all obey the same press |
| `sink` | Soft Ground | Ground that sinks behind the player |
| `magnet` | Magnet | Metal blocks pulled and driven away |
| `bubble` | Bubbles | Crates lifted by a bubble |
| `bounce` | Bounce | Springs that throw a ball into a basket |
| `wind` | Glide | Fans and high edges to glide from |
| `rewind` | Rewind | Crates sent back to where they were pushed from |
| `lift` | Lifts | Plates that hold up lifts |
| `faces` | Color Cube | A cube whose layers turn until each side has one color |
| `tetra` | Color Pyramid | The same with a pyramid |
| `chess` | Checkmate | Mate in one to three moves |
| `gates` | Timed Gates | A way out through gates that shut or open as a clock counts the steps |
| `combo` | Challenge Rooms | Two to five mechanics of the other 3D types in one room, all needed |

`climb` to `tetra` and `combo` are played in 3D (`src/client/board/`).

Each type lives in `src/client/types/<type>/` and `src/core/types/<type>.ts`,
and is named only there and in the two registries
(`src/client/types/registry.ts`, `src/core/registry.ts`). `pnpm lint` enforces
this.

## Levels

One file per level: `levels/<type>/<id>.json`. A new level is that one file,
without `no` and `added`; `pnpm levels:stamp` writes them, once, after the
merge. A level may also come without a `difficulty`: the same command writes one,
from the level's rank by `effort` (a program's guess of how hard it is) within
its type. A published level's difficulty never changes. The command also gives
each new level a door in `src/core/door-order.json` (see [Doors](#doors)): commit
that file together with the levels. `pnpm dev` shows unstamped levels too; a
build leaves them out.
[CONTRIBUTING.md](./CONTRIBUTING.md) describes the file and each type's data.

The client never loads the whole catalog: `scripts/level-data.ts` splits it
into `/data/types/<type>.json` (a light list) and `/data/levels/<id>.json`.

### How hard a level feels

A level's stars follow its fixed `difficulty`; the level a player is offered
follows two numbers that move with the plays. How hard a level is starts as the
machine's first guess and is worked out again, at most once an hour, from how
often the level was started and solved (`src/worker/difficulty.ts`). The
player's skill, one number per type, is kept only in the browser
(`src/client/store/skill.ts`): a solve raises it, a level left unsolved for
another one lowers it, and the answer after a solve ("Too easy", "Too hard")
moves it too. "Play" and "Next level" offer the unsolved level the player has
about a 75% chance to solve; a new player starts with the easiest one. The
formulas are in `src/core/skill.ts`.

On the local site, "Feedback" on a level asks the admin how hard it is, with an
optional note. The answer goes into `verdicts/<type>.json` (commit it), together
with the board, so it stays true when the level gets another one. `label` is the
difficulty that was shown, `null` in a blind test. `pnpm levels:verdicts` lists
the levels that were judged unlike their label; what to do about them is decided
by hand.

For a blind test, put boards into `<folder>/levels/<type>/<id>.json` and run
`VITE_BLIND=<folder> BRAINFUL_PORT=5176 pnpm dev`: that server plays only them
and hides the difficulty. Give them all the same `difficulty`: the order, the
numbers and the stars still follow it. The answers go into `verdicts/` here all
the same.

### Generated levels

There are two stores. The levels made by hand are the files in `levels/`. The
ones made by programs are rows of the `levels` table in D1 and never enter git.
The id and the number tell them apart: a generated level has an id such as
`gen-slide-0001` and a `no` from 101 on; no file has either
(`pnpm levels:check`).

```sh
pnpm levels:load <folder> --dry-run      # shows the plan, writes nothing
pnpm levels:load <folder> --publish 100  # loads them, publishes 100 per type
pnpm levels:export <file>                # backup of every row, outside git
```

- A load reads `<folder>/levels/<type>/<id>.json`: level files with an `effort`
  and without `no`, `added`, `difficulty` and `hints`. One bad file, or a board
  another level has, stops it before anything is written. A load that stopped
  half way can run again: levels that are there already are skipped.
- The band comes from the rank by `effort` among all generated levels of the
  type: the lowest 20 % are easy, the highest 30 % hard, the rest medium, or the
  nearest band the checks allow. It is set at the load and never again, also not
  by a later batch.
- Without `--publish` every level waits in the reserve (`added` is empty).
  `--publish` only counts for a type that has no published generated level yet.
- Both commands use the local database. `BRAINFUL_STATE=<folder>` in front, also
  of `pnpm db:local` and `pnpm dev`, takes another one, to try a load on.
  `--remote <database-id>` takes one at Cloudflare.

The browser asks the Worker for the published ones; the hand-made levels stay
static files.

| Address | Answer | A browser keeps it |
| --- | --- | --- |
| `/api/levels` | The list of all types, without boards | 5 minutes, never past the UTC day |
| `/api/levels?type=<type>` | The list of one type | The same |
| `/api/levels/<id>` | One level with its board; 404 in the reserve | 1 hour |

- A build asks for them only when made with `BRAINFUL_GENERATED=1`; `pnpm dev`
  and the tests always do. That build goes live while the table is still empty.
  Never load levels under a build without it: the Worker would pick other daily
  puzzles than the browsers.
- When the list cannot be read, the browser takes the last one it got on the
  same UTC day (a copy is in `localStorage`). Without one the whole list fails,
  hand-made levels included: a pick from half the levels would be a wrong one.

The reserve opens by itself (`src/worker/release.ts`). When a signed-in player
solves a level, also one solved before, and has 5 or fewer (`LOW`) unsolved
levels left in one difficulty of that type, hand-made ones included, the type's
next 20 (`BATCH`) come out, by number.

- A type opens at most once a UTC day. The new levels join the daily picks from
  the next day on and change no past pick.
- A type that has only reserve rows opens the same way, through its hand-made
  levels.
- `/admin` lists the types with generated levels that have 40 or fewer
  (`LOW_RESERVE`) left to open, under "Reserve running low".
- When a player is near the end of such a type, the owner also gets a mail, at
  most one per type and UTC day. It needs the secrets `NOTICE_TO` (one address,
  or several with commas between them) and `NOTICE_FROM`; while one is empty,
  none is sent. A mail that fails is only logged, and not sent again that day.

A guest can solve 20 levels of each type (`src/core/guest.ts`), hand-made ones
included. Solved ones stay open, and signing in opens the rest. Only the browser
keeps this rule.

Try them on this Mac, with the example levels:

1. `pnpm try:setup`.
2. `pnpm try:dev`, then open `http://localhost:5175`. The page of `slide` lists
   three example levels, from #101 on. Sign in as "Dev" and solve any `slide`
   level: the three levels of the reserve open.
   - The lists show them after a reload, at the latest five minutes later. They
     join the daily picks the next day.
   - The line for `slide` in `/admin` goes from 3 to 0.
   - With `NOTICE_TO` and `NOTICE_FROM` in `.dev.vars`, the terminal shows the
     notice mail and the file with its text. Nothing is sent.
3. Stop it and run `pnpm try:prod`, on the same address: you are still signed
   in, without admin mode. Optional, as a guest in a private window: after 20
   solved levels of `combo` the next one asks to sign in.
4. To start over, stop the server, run `pnpm try:setup` again and use a private
   window: a browser keeps a guest's solves.

A published row is frozen: triggers refuse to change or delete it. If a
published level turns out broken, write a migration for it that

1. drops the three triggers `levels_frozen_update`, `levels_frozen_delete` and
   `levels_frozen_insert`;
2. changes the row, and with another board also its `key` (`boardHash` in
   `scripts/level-batch.ts`);
3. creates the three triggers again, as they are in
   `migrations/0016_levels.sql`;
4. rebuilds the type's row in `level_lists`, which holds copies: the two
   statements of `refresh` in `src/core/level-rows.ts`, with the type in place
   of `?1`.

### Production database

The owner does these steps by hand, in this order, with the `cloudflare`
command:

1. Done: the site's address. `cloudflare.config.ts` names the domain
   `brainful.win` and, in production mode only, the origin
   `https://brainful.win`: dev, the tests and `pnpm prod` keep localhost. The
   first deploy attaches the domain. Still to do: give the sign-in providers
   redirect addresses with that origin.
2. Done: the database `brainful-db`. Its id is in the `DB` binding in production
   mode only, and a `BRAINFUL_LOCAL=1` build drops it again (`vite.config.ts`):
   with an id, the local database would be another file than the one
   `pnpm db:local` filled.
3. Done: the migrations in `migrations/`. After a new one:
   `pnpm exec cloudflare d1 migrations apply <database-id>`.
4. Done: Email Routing for `brainful.win`, which sends the mail. Every address
   in `NOTICE_TO` has to be a verified destination address of the account
   (`pnpm exec cloudflare email-routing addresses list`), or the mail is
   refused. Still to do: `NOTICE_TO` and `NOTICE_FROM` in the secrets file of
   the first deploy.
5. Done once, on 2026-12-27: a rehearsal of the loader on a scratch database
   with the same migrations, `pnpm levels:load` and `pnpm levels:export`, both
   with `--remote <database-id>`. No test covers that way: do it again after a
   change to the loader, and delete the scratch database afterwards.
6. Deploy a build made with `BRAINFUL_GENERATED=1` while the table is empty,
   with the secrets file (see [Run](#run)), and keep the variable for every
   later deploy.
7. Load the levels: first with `--dry-run`, then for real, then export a backup.
   A published level stays for good.

After a restore of the database, deploy the Worker again: a running one may
still hold the list from before.

## Doors

Every player opens the same doors in the same order, one after another. Behind
each door is one official level; the page shows the door's number and the type,
never which level it is. A level solved elsewhere has to be solved again at its
door, but pays its stars only once.

- Guests can open the first 3 doors. After signing in, these are in the account.
- A door sells at most 3 hints. Both limits are in `src/core/doors.ts`.
- A door is played as the level `door-<n>` (`door-7`): that id is in the plays,
  the solves and the paid hints. Only the server knows the level behind it.

The order is in `src/core/door-order.json`, a list of level ids: the first one is
behind door 1. `pnpm levels:stamp` adds new levels at its end. A door that is
there never changes, or players would have opened another level than the one
behind it now; `pnpm levels:check` refuses such a change. Only the server may
import the file (`src/worker/doors.ts`): in the client it would tell every
player what is behind the doors.

## Level editor

`/create` is for signed-in players. A type can be made there once it has an
editor: see [CONTRIBUTING.md](./CONTRIBUTING.md#give-a-type-an-editor).

- A draft is saved by itself while you edit. It can be checked (is there one
  solution, how hard is it) and played before it is published.
- To publish a level, its author has to solve it first. A published level is
  final: "Edit a copy" starts a new draft from it, and "Take down" removes it.
- A player can have 50 drafts and publish 5 levels a day (UTC); the limits are
  in `src/core/creation.ts`. A board its author has published already is refused.
  So is one the admin removed, except for its title; one removed as copied is
  refused only for the player who copied it.

Published levels are in the Community tab of their type (`/type/<type>`) and at
`/play/made-…`. Guests can play them too. They never earn stars, streaks or
leaderboard times. The worker serves those pages itself, only to put the
level's title, difficulty and author into the tags that link previews read
(`src/worker/share-page.ts`). They live in the database, not in `levels/`.

The author's name on a level leads to their page, `/player/<id>`: their stats,
badges and published levels. A player who turned on "Anonymous on the
leaderboards" keeps their rank there as "Anonymous player"; their levels still
name them, and their page shows only the name and the levels (no page without a
level).

A signed-in player can report a level. The admin sees the reports on `/admin`,
where a level can be removed and restored; a report alone never hides one.

## Admin mode

`/admin` asks for a password and then shows a "Show solution" button on every
level. The worker checks it against the `ADMIN_PASSWORD` secret: copy
`.dev.vars.example` to `.dev.vars` and set it (at least 12 characters). Leave
it empty to keep admin mode off.

The local site (`pnpm dev`, on `http://localhost`) is always in admin mode, no
password needed. `BRAINFUL_PORT=5174 pnpm dev` starts a second one beside it, on
that port. With `BRAINFUL_ADMIN=0` in front it opens without admin mode, to try
the site as a player.

The admin can make levels on `/create` without signing in. Those drafts belong
to the admin; a signed-in player sees their own there. The admin publishes to
the main levels instead: that writes a file into `levels/`, so it works only
from `pnpm dev`, and refuses a board that is there already.

## Visit statistics

`/admin` shows how many visits there were in the last 30 days, where they came
from (the site's domain only), with what browser, device and country, as a guest
or signed in, and how often and how long each puzzle type was played. The
browser reports it (`src/client/count.ts`), the worker adds it to totals per day
(`src/worker/visits.ts`): no cookie, no ID, no IP address, nothing about one
visitor. What is counted is on `/privacy` too: change both together. Days older
than 13 months are deleted.

The statistics stop for the day after about 40,000 written rows: on D1's free
plan the whole site may write 100,000 a day, and after that nothing can be saved
at all. On a paid plan, raise the constant in `src/worker/visits.ts`.

On an official level, "Feedback" also lets anyone say that it is too hard or too
easy for its difficulty (`src/worker/votes.ts`). The table `level_votes` keeps a
total per level, with nothing about who voted. The votes use the same daily
limit; an admin's votes count.

After the first solve of an official level the player is asked how hard it was:
too easy, about right or too hard, whatever its difficulty. The table
`level_counts` adds up the answers, and the level's starts and solves until that
first solve (an admin's do not count). A level takes at most 40 reports of
starts and solves a day (UTC), which bounds what a flood from one browser can
do. `/admin` lists up to 50 levels, first those that at least half of 20 or more
answers call too easy or too hard. After the release, a level that gets another
board needs a migration that deletes its rows in both tables.

From the starts and solves the worker works out how hard each level is
(`fitLevels` in `src/core/skill.ts`); the answers do not count there. Anyone can
read it: `GET /api/difficulty?type=<type>` gives for each level of the type `d`
(0 is the middle, more is harder) and `n`, the starts counted. The first request
after an hour fits all levels again and keeps them in the table `level_fits`,
one row per type. Those rows are not part of the 40,000.

An admin's own visits do not count, so nothing done on the local site does. To
try it, open a second one as a player and look at `/admin` on the first:

```sh
BRAINFUL_ADMIN=0 BRAINFUL_PORT=5174 pnpm dev
```

## Sign-in

Google, GitHub and passkeys. Of a provider only the user id is stored; of a
passkey its public key and the name the player gave it. No email, no real name.
A player can link both providers and add passkeys. Adding or removing a way to
sign in and deleting the account need a sign-in within the last 10 minutes.

Google and GitHub are in `src/worker/auth.ts`. A provider stays off until its
client id and secret are in `.dev.vars`; `.dev.vars.example` says where to
create them and which redirect URI to register.

Passkeys are in `src/worker/passkeys.ts` and belong to the host name. On
`localhost` they are shared between ports, the databases may not be: a passkey
made on another port can be unknown here. The production host name must not
change once there are passkeys, or they all stop working.

### Test user

`pnpm dev` has a ready test user, "Dev", with no password: "Sign in" on
`/profile`, then "Dev login (this computer only)". It is always the same player, kept in the local
database, and gets a random nickname. What you played as a guest moves to it.

For another test player, run this in the browser's console:

```js
await fetch("/api/auth/dev", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Test" }),
});
location.assign("/?signedIn=1");
```

It works only in development mode on `localhost`: anywhere else the server
answers 404 and the button is not there.

## Fake players

`pnpm db:seed` puts 20 fake players into the local database, to see the
leaderboards, the home page's top 5 and the player count filled in. Their stars
of this week and times of today are dated when it runs: run it again on another
day. `pnpm db:seed 130` makes more, to see the leaderboards' next pages. It
replaces only its own players; `pnpm db:seed --clear` removes them.

They also have finished IQ tests. Four more players are there to sign in as, by
the dev names `iq-0`, `iq-1`, `iq-2` and `iq-26` (see [Test user](#test-user)),
with that many tests: these names belong to the seed, which replaces whoever
signed in by them.
