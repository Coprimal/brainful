# Contributing to Brainful

Thanks for helping! The easiest way in is a new level: **one new JSON file**, nothing else to edit. A [new puzzle type](#add-a-puzzle-type) is code. [Translations](./lang/README.md) have files of their own. Set the site up as in the [README](./README.md#run-it-locally).

## Ground rules

- **Original only:** no puzzles, names or art copied from other games, books or apps, or from a generator whose output you may not share. Flags come from [flag-icons](https://github.com/lipis/flag-icons) (MIT).
- **A published level stays:** never delete it or change its `id`, `type`, `no`, `added` or `difficulty`. Fixing a typo in its text is fine. The one exception is `d-h01`, which the maintainer made super hard on 2026-12-31, before the site was public.
- **Levels and code in separate PRs:** CI checks levels with `main`'s own checker, so the type has to be on `main` first.

## Add a level

1. **Create `levels/<type>/<id>.json`:** copy a level of the same type. The `id` is the file's name: 3 to 32 lowercase letters, digits and `-`, starting with a letter, used by no other level.

   ```json
   {
     "id": "balance-anna-01",
     "type": "balance",
     "difficulty": "easy",
     "credit": { "name": "Anna", "url": "https://example.com" },
     "hints": [
       { "en": "Start where two equal symbols touch.", "vi": "Bắt đầu ở chỗ hai ký hiệu giống nhau nằm cạnh nhau." }
     ],
     "data": {
       "n": 4,
       "givens": ["1...", "....", ".00.", "...."],
       "marks": [{ "x": 0, "y": 1, "side": "r", "kind": "=" }]
     }
   }
   ```

2. **Leave out `no` and `added`:** they are written when the level is published.
3. **Play it:** `pnpm dev`, then `http://localhost:5173/play/<id>`.
4. **Check it:** `pnpm levels:check` names what is wrong, for example a puzzle with two solutions.
5. **Open a PR** with only that file, or several levels at once.

A Pixel, Trail or Maze level can also be drawn on `/create` of the local site: publishing it there writes the file. Then put your own name in its `credit`.

### The fields

| Field | | |
| --- | --- | --- |
| `id`, `type` | required | Same as the file's name and folder. |
| `difficulty` | optional | `easy`, `medium` or `hard`, and `superhard` in a type that [has such levels](#a-type-with-super-hard-levels): see [the scale](#difficulty). Without it, the level gets one from its `effort` when it is published. |
| `effort` | optional | A number from 0 up, for levels made by a program: the machine's first guess of how hard the level is. Only the order within a type counts, so each type measures it in its own way, the same for all its levels. It may be corrected later. |
| `credit` | required | `name`, and optionally `url` (http or https). |
| `data` | required | The puzzle: see [below](#the-puzzle-data). |
| `prompt` | optional | One sentence above the board, `en` and `vi`. |
| `hints` | optional | 1 to 3, `en` and `vi`, at most 200 characters each. Say how to think, never the answer. |
| `timeLimit` | optional | Seconds, 30 to 3600. Only for `trail`, `sudoku6`, `balance`, `gems`, `lights`, `maze`, `latin`, `pipes`, `stroke`, `slide`, `scales`, `link`, `pyramid`, `labyrinth`, `flags` (which needs it on medium and hard, and has none on easy) and `recall` (which always needs it), and never for a super hard level. Give a new player room to finish. |

Text needs both English and Vietnamese (with full diacritics); if you need help with one, say so in the PR. A key that is not listed is refused.

### Difficulty

Judge it by someone who has played the type a few times, and compare with the levels already there:

- **Easy**: never a guess. There is an obvious place to start, and each next step follows from **one** rule in one place. A first-time player finishes it in a few minutes.
- **Medium**: a few times, the player must combine two rules or think one step ahead.
- **Hard**: thinking one step ahead is needed often. Still never a blind guess.
- **Super hard** (`superhard`): tens of minutes of thinking, and still never a blind guess. Only in a type that [has such levels](#a-type-with-super-hard-levels), so far `slide`.

A super hard level never has a `timeLimit` and is in no IQ test, no daily pick and no door (but for `d-h01`, which was a door before it became super hard and stays door 71). The site offers it ("All", "Next level", the random buttons) to every player who has not turned super hard levels off in the preferences; the type's page always has a tab for them. `pnpm levels:check` refuses one in a type without such levels, and one with a `timeLimit`.

A small board alone does not make a level easy: solve it yourself first. Every type proves its easy levels: `pnpm levels:check` refuses one that needs a guess. In `nonogram` and `pipes` it also refuses an easy one larger than 5×5, and in `balance` and `latin` cells with only one possible entry must fill the board one after the other. For `stroke`, `trail`, `nonogram` and `maze` it also prints a notice when your label is not its estimate: a hint to look again, never a failure.

<details>
<summary><b>Levels made by a program</b></summary>

- Leave `difficulty` out and write an `effort`: of all levels of the type that have one, the lowest 20 % become easy, the highest 30 % hard, the rest medium, or the nearest label the checks allow. `pnpm levels:stamp` writes the label once, and it never changes after that. A level with neither field starts from medium.
- Make 20 to 30 levels of a type and stamp them all at once; fewer than 10 are not worth ranking.
- The levels with the lowest `effort` must be solvable without a guess (the type's `direct` hook), or none of them becomes easy.
- Use one measure for all kinds of level in a type. In `acorn`, count how narrow the moments to act are.
- In a type with [super hard levels](#a-type-with-super-hard-levels), the generator has a fourth recipe, `superhard(next)`. Its boards are marked in their file, `"difficulty": "superhard"`, and get 20,000 added to their effort, so they rank above all others of the type. Of a batch of 300, 60 are then easy, 150 medium, 60 hard and 30 super hard.
- The line "spread of the hard aim" in a generator's report says how many times the effort of its lowest hard board the highest one has: the number behind the first question for [super hard levels](#a-type-with-super-hard-levels).
- A super hard level made by hand has no `effort`: the 20,000 is added to generated levels only, so with an `effort` it could rank below hard ones.
- In `trail`, `nonogram` and `maze`, no `id` may end in `-e01`, `-m01` or `-h01`: `test/core/rating.test.ts` takes those for the samples.

</details>

<details>
<summary><b>What must be visible on a 3D board (<code>[hidden]</code>), and what makes a level unfair (<code>[flaw]</code>)</b></summary>

On a 3D board the check also refuses what a player can't see (`[hidden]`). In `cubes` every tower and every empty cell of the floor must show about a third of its top in one of the four views, and on an easy level in the first one. In `climb` a cell that is needed must show at least half of its top in one of the four views, the walker, the flag and the crates must show in the first view, and on an easy level every cell must show that much in the first view. High blocks belong at the back and on the left. A block hides a cell right behind it, or one that is two steps lower on its left; a crate does not. A pit one step deep in the middle of the floor can't be seen from anywhere: put a hole that is needed at an edge, or into a trench. In `slice` a plane must not be seen nearly edge-on, in the first view on an easy level. In `beam` every piece and every crystal must show at least half of itself in one of the four views, and on an easy level all of them in the first one; pillars that stand side by side soon hide each other, so leave a cell between them. In `water` the cells of the start, the flag, the gems and the valves must show at least half of their tops in the first view, every cell that the shortest way crosses in one of the four, and on an easy level every cell in the first one; how high the water stands does not count. In `wheel` the walker, the flag, the gems, the middle and every arm of a turntable must show in the first view at the start, and all of them, with the cells of the shortest way, in one of the four after every move of it; on an easy level every cell in the first one. In `rails` the same holds for the walker, the flag, the gems and every block; a block right under another one shows no top at all. In `twins` it holds for the cells under the walkers and the flags. In `sink` it holds for the walker, the flag, the gems and every soft cell, each as high as it is at that moment: a soft cell in the middle that sinks can become a pit nobody sees into. In `magnet` it holds for the walker, the flag and every block that has no other one on it. In `bubble` it holds for the walker, the flag and every crate that has no other one on it. In `bounce` the start, the basket and the gems must show in the first view, and every cell the ball lands on in one of the four; on an easy level all of them in the first one. In `wind` it holds for the walker, the flag, the fans and the gems as in `climb`. In `rewind` it holds for the walker, the flag and every crate that has no other one on it. In `lift` it holds for the walker, the flag, the plates, the lifts and every crate that has no other one on it, each as high as it is at that moment. In `combo` it holds for the walkers, the flags, the gems, the valves, the fans, the springs, the plates, the lifts and every crate, metal block and block on a rail that has no other one on it, each as high as it is at that moment; a cell under water counts as high as the water, and a box that is all under it need not show. Soft cells and the arms of a turntable count there only on an easy level, with every other cell. A level often shows more once it is mirrored or turned as a whole.

In `acorn` a `[flaw]` line names what makes a level that can be won unfair or unclear, such as two things that overlap, a swing out of the board, a toy the solution never uses, or a cut whose moment is too short, not needed or not found by the hints. In `pin` it names a fire or water that changes nothing, or a way to win on which something falls into a room with both ways open. In `gears` it names two gears that nearly touch or barely overlap where they can stand, a peg on which no gear of the tray fits, a gear the solution leaves in the tray, arrows on the bells that change nothing, or a sleeping gear without which the solution is still the only one.

</details>

<details>
<summary><b>Sizes for easy, medium, hard and super hard, by type</b></summary>

| Type | Easy | Medium | Hard | Super hard |
| --- | --- | --- | --- | --- |
| `trail` | 4×4 | 5×5 or 6×6 | 7×7 or 8×8, with walls |
| `sudoku6` | half the cells or more given | 14 to 17 givens | 9 to 12 givens |
| `balance` | 4×4 | 6×6 | 8×8 |
| `gems` | 5×5 | 6×6 or 7×7 | 8×8 or 9×9 |
| `blocks` | 4×4 or 5×5 | 6×6 or 7×7 | 8×8 to 10×10 |
| `lights` | 3×3 to 5×4 or 6×3, all off, up to 3 taps that are plain to see | 5×4 or 6×4, a picture to match, 4 to 6 taps | 6×6 and up, a picture and `maxTaps`, 8 taps and more |
| `nonogram` | up to 5×5 | up to 10×10 | up to 15×15 |
| `maze` | a small map, no keys | one or two keys | a large map, three or four keys |
| `push` | 4×4, 2 crates on an open floor, each goes straight to a spot | about 5×5, 2 or 3 crates, a few walls; the order matters | 6×5 and up, 3 or 4 crates in narrow places; some have to go away from their spots first |
| `latin` | 4×4, about 4 givens and 5 signs | 5×5, about 3 givens and 10 signs | 6×6, about 3 givens and 17 signs, chains of signs among them |
| `pipes` | 5×5 | 7×7 | 9×9 |
| `fence` | 5×5, about two thirds of the numbers, some of them 0 | 7×7, about half | 8×8 and up, under half |
| `stroke` | up to 9 lines; best if any dot will do as a start | 10 to 12 lines, only two dots will do | 13 lines and more, only two dots will do |
| `slide` | 3×3, 3×2, 4×3 or 4×4, up to 5 moves, and the tile that belongs in the gap is always beside it | the same sizes, 6 to 8 moves, the same way or with one or two moves that do not bring a tile home | 3×3, well mixed | 4×3 or 4×4, well mixed |
| `patch` | up to 4 pieces, none has to be turned; at each step some cell can be covered in one way only | 5 or 6 pieces, one or two have to be turned | 6 pieces and more, most have to be turned |
| `scales` | 1 scale, up to 4 weights, and putting the heaviest one left on the lighter pan solves it | 2 scales, 4 or 5 weights, small numbers | 3 scales, 6 weights and more, some scales need a weight on both sides |
| `river` | up to 5 trips, and only the rower ever comes back | 5 to 7 trips the same way, with two pairs or more to keep apart | 7 trips and more, and someone has to be taken back |
| `answer` (every shape is a whole number from 0 to 99) | 2 shapes, sums up to 20, and each line brings one new shape | 3 shapes, one multiplication, and the line to start with is not the first | 4 shapes and more, and some have to be found from two lines together |
| `robot` | 1 row, up to 6 moves and turns, no call and no color | 2 rows, one of them a part of the way that repeats, no color | a row that runs itself, with colors that decide what it does |
| `mirror` | 2 pieces that need no turn, with more than one way to a mirror line | 3 pieces, no two of them a mirror pair, and one has to be turned; about 1 way in 100 to join them wins | 3 pieces and more, no two of them a mirror pair; at most 1 way in 300 wins |
| `sums` | 3×3, up to 3 to find, each 2 or 3 cells in one line | 4×4, 3 or 4 to find, one of them 2 cells wide and high | 6×6 and up, 6 to 8 to find, most of them 2 cells wide or more |
| `link` | 4×4, 4 pairs, every line takes the shortest way, and each step is the only one possible | 5×5, 5 pairs, one or two lines have to go a longer way round so that no cell is left | 7×7, 7 pairs, several lines go a long way round, and some steps need a look ahead |
| `knight` | 9 to 11 squares, two of the jumps are a choice, and whatever the player takes, the tour works out | 11 or 12 squares; one or two jumps are wrong, and a look one jump ahead shows it (two squares left that have only one way in) | 5×5 from a corner, or up to 6×6; the player has to look ahead at most jumps |
| `pyramid` | 6 blocks, one target, only `+` and `-`; about 3 of the 20 sets of three make it | 6 blocks, two targets; one of them needs `x`, and each has one set of three | 10 blocks, three targets with 3 to 6 sets each; most choices for one target spoil another |
| `cards` | 8 cards, four `at` rules, one of them gives a card's number; looking at one rule at a time finds every card | 8 cards, two `at` rules, one `count` and a `sum` that decides the last two cards | 16 cards, 6 rules, at most one `at`; the player goes through a few cases |
| `roll` | 3×3, one or two marks, each 1 or 2 rolls from the one before | 4×4, one mark, about 5 rolls; every shortest way across brings the wrong number up, so a longer way round is needed | 5×5 and up with cells left out, 2 marks or more, 10 rolls and more |
| `sight` | 3×3 or 4×4, 2 shapes, at most 4 of them left to place; looking at one row or column at a time fills the board | 4×4, 3 shapes, two given and nearly every edge shape; once, near the end, a cell has to be looked at from its row and its column together | 5×5, 3 shapes, none given, about half of the edge shapes |
| `fleet` | 4×4 or 5×5, 2 or 3 ships, at most 12 cells without a number; looking at one number at a time finds every ship | 5×5 or 6×6, 3 or 4 ships; the player also has to use that ships never touch, not even at a corner | 6×6, 5 ships, 9 numbers or fewer; the player has to look a step ahead and use the list of ships |
| `pegs` | 3 to 5 pegs; no jump can lose, whatever the player takes | 4 to 6 pegs; a wrong jump leaves no jump at all, or shows after one more at the latest | 8 pegs or more; a wrong jump shows only several jumps later |
| `swap` | 3 to 5 cells, 3 to 6 moves; pieces that move at random get there too | 5 to 7 cells, 7 to 10 moves; two or three pieces can go at a time, and half of the moves lead away | 8 cells or more, 11 moves and up; almost nobody gets there by trying |
| `shift` | 3×3, 1 or 2 pushes that do not get in each other's way; the push that puts the most cells right is always a good one | 3×3 or 4×4, 2 or 3 pushes; a row and a column cross, so their order matters | 3×3 with 3 colors, 4 pushes and more; a good push often puts no more cells right |
| `twist` | 3×3, 1 turn; it is the turn that puts the most cells right | 3×3 with 3 colors or 4×4 with 2, 2 turns of blocks that share cells, so their order matters | 3×3 or 4×4, 3 turns and more; a good turn often puts no more cells right, and blocks have to be turned again after others |
| `jump` | 3×3, 2 or 3 leaps, no dead end; a player who tries is there soon | 4×4, 4 or 5 leaps; one or two cells lead on to the goal, so it pays to work back from it | 5×5 and up, some empty cells, 7 leaps and more; one cell leads on to the goal, and trying does not get there |
| `flags` | 8 well-known flags, the four answers clearly different, no clock | 10 countries, two or three of them beside a flag that looks alike; 90 seconds | 15 countries that are seen less, most beside one or more look-alikes; 120 seconds |
| `recall` | 3×3, up to 4 squares in the last round, each beside the one before; 60 seconds | 4×4, up to 5 squares that jump about, their path crosses itself at most once; 60 seconds | 5×5 and up, 7 squares and more, the path crosses itself again and again; 90 seconds and more |
| `hanoi` | 3 or 4 discs, up to 5 moves; the largest disc that is out of place can go there at once | 3 or 4 discs, 7 to 11 moves; smaller discs have to wait on a peg that is not theirs | 5 discs and more, 15 moves and more, the start or the goal spread over the pegs |
| `mines` | 5×5, 3 mines, up to 8 cells to open; each is settled by one number alone | 6×6, 5 mines, about 8 cells to open; once two numbers have to be compared | 8×8, 12 mines; two numbers compared again and again, and once or more every way to lay the mines |
| `matrix` | 3 questions; one or two things change, and a line is all alike or goes on by the same step | 4 questions, two things at most; also turns, sums, and the same three pictures in another order | 5 questions, up to three things at once, and dots that are added or taken away |
| `sequence` | 3 rows of numbers up to 100; each adds, takes away, multiplies or divides by the same all the way | 3 or 4 rows; also steps that grow, two steps in turn, and the sum of the two before | 4 or 5 rows; multiply and add together or in turn, steps that are multiplied, three steps in turn, two rows mixed |
| `labyrinth` | 6×6; no wrong way goes deeper than 3 cells, so each dead end is seen at a glance | 9×9; two or three wrong ways of 4 cells and more, the deepest 6 to 12 | 16×16, 60 steps and more; four or more such wrong ways, the deepest 30 cells and more |
| `climb` | 4×4, 1 crate, up to 8 moves with one push | 5×5, 2 crates that are both needed, 5 to 7 pushes, about 20 moves; nearly half of the pushes lose, and the order of the crates matters | 6×6, 3 crates, 10 pushes and more, 30 moves and more; a crate has two jobs one after the other, or crates have to be put on top of each other |
| `shadow` | 3×3 or 4×4, up to 6 cubes to add; every height above 1 is wanted by one column and one row only, and a tower stands where they cross | 3×3 or 4×4; two columns and two rows want the same height, so the player has to pair them, and on 4×4 a wrong pair costs a cube or more | 5×5, heights up to 4; two heights are wanted on one wall only, and about 1 choice of pairs in 8 works |
| `cubes` | 3 questions, only `stack` and `missing`, floors up to 3×2, answers up to 10, everything in sight in the first view | 4 questions, one of each kind: floors up to 3×3 with about 10 cubes, a tower that shows only after a turn, a painted box two cubes high, a single hole | 5 questions, floors up to 4×4: a painted building that is no box, and three holes that cross |
| `slice` | 3 questions; every plane lies level or stands upright, and the options differ in their number of corners, or else by far | 4 questions: one or two slanted planes, and the shape as it only looks from the side among the options | 5 questions, nearly all slanted: shapes with 5 to 8 edges, or a round one with a straight edge |
| `beam` | 3×3, 2 pillars and 1 crystal; the light meets at most 2 pillars | 4×4, 4 pillars that are all needed, 1 crystal; the light changes levels and comes back to a pillar that bent it before | 5×5, 5 or 6 pillars, 2 crystals; the light uses all three levels and comes back to two or more pillars that bent it before, and a pillar may be there for nothing |
| `water` | 4×4, 1 valve and 1 gem, one turn; no way to get stuck | 5×5, 3 valves and 2 gems, about 3 turns; some steps down can't be taken back, so the order matters | 6×6, 4 valves, 3 or 4 gems, 6 turns and more, 35 moves and more |
| `wheel` | 4×4, 1 turntable, no gem; at most 8 moves, with the turns at one point of the way | 5×5, 1 turntable, 1 gem, arms of different heights; about 3 points where one must choose, 2 rides | 6×6, 2 turntables, 2 gems; 5 rides, 20 moves and more, and the way comes back to a turntable |
| `rails` | 4×4, 1 block, no gem; at most 8 moves with a single tap | 5×5 or 6×6, 3 or 4 blocks, 1 gem; 5 to 11 taps, about half of them rides | 6×6, 4 or 5 blocks that are all needed, 2 gems; 14 taps and more, and a block has to come back for the player |
| `twins` | 4×4, 2 walkers; at most 8 moves with one climb onto a head, best between walls that leave little room | 5×5, 2 walkers; 10 to 14 moves, and the edges must bring them side by side or in line first | 5×5, 3 walkers; about 20 moves, and all three must stand on top of each other once |
| `sink` | 4×4, 1 to 3 soft cells, 1 gem; at most 8 moves, down over a soft cell and back up on it | 4×4 or 5×5, 1 to 5 soft cells, 1 or 2 gems; 8 to 14 moves, and a wall has to be walked over more than once before one may leave it | 5×5 or 6×6, 2 to 7 soft cells, 2 or 3 gems; about 20 moves and more, and at nearly every step one way can no longer be won |
| `magnet` | 4×4, 1 block that is pulled; at most 8 moves with one use; a block that stops in the wrong place can still be pulled on to the right one | 5×5, 2 blocks, one of each kind; 3 or 4 uses, and one block is needed only to get the other one there | 6×6, 3 blocks that are all needed; 7 uses, 30 moves and more, and a block has to stop another one |
| `bubble` | 4×4, 1 crate that has nowhere to go; at most 8 moves with one tap on it, and no way into a dead end | 5×5, 2 crates that both have to move; about 13 moves, and one of them is carried over a lower place in its bubble | 6×6, 3 crates that are all needed; about 8 taps on crates, 30 moves and more, and a crate is lifted only to pop another one's bubble |
| `acorn` | 3 or 4 cuts, each once the acorn hangs still, of which one wrong first cut leads nowhere; who makes the right cuts too early hardly ever loses | 3 or 4 actions, one of them while the acorn moves, at any moment of 200 ticks (1.4 s) or more that begin with something to see: a bubble lifts the acorn, or it takes the gem | 5 actions and more, with two kinds of toys or more besides the gems; a wrong first cut leads nowhere, and one or two actions have to come while the acorn moves, each at any moment of 150 ticks (1 s) or more that begin with something to see |
| `bounce` | 4×4 to 5×5, 1 spring, no gem; the spring belongs where the ball stops without it, and at most 6 bounces | 5×5, 2 springs that are both needed, 1 gem, 1 or 2 ways to win; somebody who only tries needs about 40 tries | 6×6, 3 or 4 springs that are all needed, 2 or 3 gems, one way to win; about 400 tries and more, and the ball gets somewhere only from high up |
| `wind` | 4×4, 1 fan, 1 gem; at most 8 moves with a single glide, that from the fan | 5×5, 2 fans that are both needed, 2 gems; 5 or 6 glides, about 13 moves; somebody who only tries needs about 20 tries, at most about 50 with 3 fans and 3 gems on 6×6 | 6×6, 4 fans that take turns and are all needed, 3 gems; about 10 glides and 20 moves and more, about 110 tries and more |
| `rewind` | 4×4, 1 crate, one ride back; at most 8 moves, and no way into a dead end | 5×5, 1 crate, 2 rides back, about 13 moves; one ride is there only to get past the crate; somebody who only tries needs about 20 tries | 6×6, 2 crates that are both needed; about 5 ways back, 35 moves and more, about 200 tries |
| `lift` | 4×4, 1 crate, 1 plate, 1 lift that rises one step; at most 8 moves, with one push onto the plate, and no way into a dead end | 5×5, 1 crate, 1 plate, 2 lifts that rise one step and make stairs; about 13 moves, or 1 crate with both pairs of plates and lifts, each needed; the crate has to come from the right side; somebody who only tries needs about 15 tries | 5×5 or 6×6, 2 crates and both pairs of plates and lifts, all needed, lifts that rise two steps; 25 moves and more, about 100 tries, and a crate has two uses, as a weight and as a step |
| `chess` | Mate in 1 on 4×4 or 5×5; at most 4 moves give check, and the wrong ones let the king step away or take the piece | Mate in 2: the first move is a check, and the king has one or two squares to go to | Mate in 3, or in 2 with a first move that gives no check |
| `faces` | 2×2×2 or 3×3×3, one turn away, or two turns about one axis | 2×2×2 with two turns about two axes or with three turns; 3×3×3 with two turns about two axes, or with three where the turn that puts the most stickers right is always a good one | 3×3×3 with four turns and more that touch different layers, the middle one among them, or 2×2×2 with ten turns and more; always turning what sets the most sides right leads nowhere |
| `tetra` | up to three turns, at most one of them a row, the others tips | two rows, two rows and a twisted tip, or three rows | four rows and more with no side done on the way until late, or fully mixed with a tip or two twisted; always turning what sets the most right leads nowhere |
| `combo` | 4×4 or 5×5, 2 mechanics; at most 10 moves with 3 uses of them, no way into a dead end; somebody who only tries needs 1 to 3 tries | 5×5, at most 6×6, 2 or 3 mechanics; about 13 to 17 moves, 4 to 6 points where one must choose, about 10 to 25 tries | at most 6×6, 3 to 5 mechanics; about 20 to 30 moves, 7 points where one must choose and more, mostly over 150 tries |
| `eras` | 4×4, 1 crate; 8 moves with one push in the past, and no way into a dead end | 5×5, 1 crate; about 7 pushes, 3 of them in the past, 17 moves, and a third of the positions are lost | up to 6×6, 2 crates that are both needed; about 12 pushes, 35 moves and more, and a third of the positions are lost |
| `echo` | 4×4, 2 selves, 1 plate; about 8 ticks, and the helper stays on its plate | 5×5, 2 selves, 2 plates; about 14 ticks, and the helper changes plates in time with the player; helpers that walk at random leave a way to win in at most about 5 % of tries | up to 6×6, 3 selves that are all needed, 3 plates; about 20 ticks and more with hardly any waiting; helpers that walk at random leave a way to win in at most about 1 % of tries |
| `pin` | 4 pins; who never makes a pull that loses at once always wins, and at least 10 % of all random orders of pulls win | 5 to 7 pins; 1 to 5 % of all random orders win | 8 to 10 pins, 7 pulls and more; less than 1 % of all random orders win |
| `ink` | 5×5, 2 drops, no walls, spots that do not overlap | 6×6, 3 drops, a few walls that turn the ink, and spots that overlap; at every step some ink can still come from one drop only | 7×7 or 8×8, 4 or 5 drops of three ages; once no ink can come from one drop only, 2 or more drops are left, and one must think ahead |
| `gears` | 3 gears in the tray, up to 5 pegs, 1 bell, no sleeping gear; at most 2 ways to join the motor and the bell, whichever way the bell turns then | 4 gears in the tray, 7 pegs, 1 bell, a sleeping gear | 6 gears in the tray, 9 or 10 pegs, 2 bells |
| `gates` | at most one gate and one hourglass, 12 steps, and no way to shut oneself in | three gates and two hourglasses, about 20 steps | five gates, three hourglasses and a key, about 30 steps |

</details>

### The puzzle data

The rules of each type are at the top of `src/core/types/<type>-sim.ts` (`gates`: `maze-sim.ts`), and the levels in `levels/<type>/` are examples.

<details>
<summary><b>The <code>data</code> of every type, with an example</b></summary>

Positions are `x` (from the left) and `y` (from the top), both from 0. Every puzzle must have a solution, and `pnpm levels:check` finds it. It must be the **only one** in `trail`, `sudoku6`, `balance`, `gems`, `blocks`, `lights`, `nonogram`, `latin`, `pipes`, `fence`, `answer`, `link`, `cards`, `sight`, `fleet`, `matrix`, `sequence`, `slice`, `ink` and `gears`; `mines` must go without a guess, and `chess` has its own rule below. In the other types the answer follows from the level's data, or any way to the goal wins.

In a text map every row is as long as the others.

**`trail`** (Trail): one line through every cell, meeting the numbers in order. `w` and `h` are 3 to 8. `clues` number from 1 without a gap; the first is the start and the last the end. A wall is on the right (`"r"`) or the lower (`"d"`) side of its cell.

```json
{ "w": 4, "h": 4, "clues": [{ "x": 1, "y": 2, "n": 1 }, { "x": 2, "y": 1, "n": 2 }, { "x": 0, "y": 1, "n": 3 }, { "x": 3, "y": 3, "n": 4 }, { "x": 0, "y": 2, "n": 5 }], "walls": [] }
```

**`sudoku6`** (Sudoku 6): 1 to 6 once in every row, column and box (3 wide, 2 high). Six rows of six characters, `.` for an empty cell.

```json
{ "givens": ["5.342.", ".421..", ".24.53", "....4.", "2513.4", "4.651."] }
```

**`balance`** (Balance): as many `0` (circle) as `1` (square) in every row and column, never three alike in a line. `n` is 4, 6 or 8. A mark joins a cell to the one on its right (`"r"`) or below (`"d"`): `"="` alike, `"x"` different.

```json
{ "n": 4, "givens": ["1...", "....", ".00.", "...."], "marks": [{ "x": 0, "y": 1, "side": "r", "kind": "=" }] }
```

**`gems`** (Gems): one gem in every row, column and region, no two touching, not even at a corner. `n` is 5 to 9. Each letter from `A` is one connected region; there are `n` of them.

```json
{ "n": 5, "regions": ["AAABB", "ACCBB", "DDBBB", "DDEEE", "DDEEE"] }
```

**`blocks`** (Blocks): cut the board into rectangles, each around one number that is its area. `w` and `h` are 4 to 10; the numbers add up to `w × h`.

```json
{ "w": 5, "h": 5, "clues": [{ "x": 2, "y": 1, "n": 6 }, { "x": 4, "y": 1, "n": 4 }, { "x": 0, "y": 2, "n": 2 }, { "x": 3, "y": 2, "n": 2 }, { "x": 4, "y": 3, "n": 3 }, { "x": 2, "y": 4, "n": 6 }, { "x": 3, "y": 4, "n": 2 }] }
```

**`lights`** (Lanterns): a tap switches a lantern and its neighbours; turn `start` into `target`. `*` is lit, `.` dark; at most 8×8. `maxTaps` (optional) caps the taps. Some sizes, such as 4×4 and 5×5, never have a single solution.

```json
{ "w": 3, "h": 3, "start": [".*.", "***", ".*."], "target": ["...", "...", "..."] }
```

**`nonogram`** (Pixel): the numbers are the runs of filled cells of each row (top to bottom) and column (left to right). `w` and `h` are 2 to 15; an empty line is `[]`.

```json
{ "w": 4, "h": 4, "rows": [[2], [4], [2], [2]], "cols": [[1], [4], [4], [1]] }
```

**`maze`** (Maze): from `S` to `E`. `#` is a wall, `.` a path; `a` to `d` are keys, once each, and `A` to `D` the doors they open. At most 16 wide and 12 high.

```json
{ "rows": ["#######", "#S..#.#", "#.#...#", "#.###.#", "#####E#"] }
```

**`push`** (Crates): push every crate onto a spot. Up to 10 rows and columns. `@` is the player, `B` a crate, `.` a spot, `#` a wall, a space the floor; `*` is a crate on a spot and `+` the player on one. 1 to 4 crates and as many spots, not all of them done at the start. Outside the map is wall already, so it needs no ring of `#`. The player pushes one crate at a time and never pulls.

```json
{ "rows": [".   ", " B  ", "  B.", "@   "] }
```

**`latin`** (More or Less): 1 to `n` once in every row and column, and every sign true. `n` is 4 to 6. `givens` has `.` for an empty cell. A sign joins a cell to the one on its right (`"r"`) or below (`"d"`): `">"` when the cell holds the larger number, `"<"` when it holds the smaller.

```json
{ "n": 4, "givens": [".3..", "2..1", "....", ".2.."], "signs": [{ "x": 0, "y": 0, "side": "r", "kind": "<" }, { "x": 1, "y": 0, "side": "r", "kind": "<" }, { "x": 3, "y": 0, "side": "d", "kind": ">" }, { "x": 3, "y": 2, "side": "d", "kind": ">" }, { "x": 0, "y": 3, "side": "r", "kind": ">" }] }
```

**`pipes`** (Pipes): turn the tiles until water from the source reaches every one of them and no end is left open. 3 to 9 rows and columns. A tile is one hex digit, the sum of its open sides as it lies at the start: up 1, right 2, down 4, left 8, so `5` is a straight pipe and `f` a cross. `source` is the tile the water comes from.

```json
{ "rows": ["94123", "786c5", "b11d9", "a4bd6", "6bb88"], "source": { "x": 1, "y": 1 } }
```

**`fence`** (Loop): one closed line along the sides of the cells, that never crosses or touches itself. 4 to 10 rows and columns. A digit from 0 to 3 is how many sides of its cell are on the line, `.` says nothing.

```json
{ "rows": ["13112", "0.10.", ".12.2", "0..11", "..000"] }
```

**`stroke`** (One Stroke): draw every line once without lifting the finger. `dots` holds 2 to 16 dots on whole `x` and `y` from 0 to 6, `lines` up to 30 pairs of them, by their place in the list from 0. Lines may cross, but a line keeps 0.4 away from every dot it does not join. No dot without a line, and the dots do not all lie in one row or column. It can be drawn when the figure is in one piece and at most two dots have an odd number of lines.

```json
{ "dots": [{ "x": 0, "y": 2 }, { "x": 2, "y": 0 }, { "x": 2, "y": 4 }, { "x": 4, "y": 2 }, { "x": 6, "y": 0 }, { "x": 6, "y": 4 }], "lines": [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 5]] }
```

**`slide`** (Sliding Tiles): slide the tiles until they are in order, the gap last. 2 to 4 rows and columns. `rows` holds each number once, `0` for the gap. Half of all arrangements can never be put in order: the check says so.

```json
{ "rows": [[1, 2, 3], [7, 4, 5], [0, 8, 6]] }
```

**`patch`** (Shapes): fill the outline with all the pieces. `rows` is the outline, at most 8 rows and columns, `#` to fill and `.` outside. `pieces` holds 2 to 9 of them, each at most 4 rows and columns and 8 cells in one part. No picture has an empty row or column at its edge, and the pieces have as many cells as the outline. The player turns pieces, but never mirrors them.

```json
{ "rows": ["##.##", "#####", ".###.", "..#.."], "pieces": [["###", ".#."], ["##", "##"], [".##", "###"]] }
```

**`scales`** (Weights): put every loose weight on a pan so that all scales are level. `scales` holds 1 to 3 of them with the weights that lie there already, at most 4 on a pan and at least one on a scale; `pool` holds 1 to 8 loose ones. A weight is 1 to 20, and all of them together are an even number.

```json
{ "scales": [{ "left": [6], "right": [3] }], "pool": [5, 3, 1] }
```

**`river`** (River Crossing): bring everyone to the far bank. `who` is there: 2 or more of `man`, `woman`, `child`, `wolf`, `dog`, `cat`, `goat` and `cabbage`, each once. `rowers` can row, and one of them is in the boat on every trip; `boat` is its number of seats, 2 to 4, the rower's included. `unsafe` holds up to 8 pairs that can't be on one bank without a rower; no rower is in a pair.

```json
{ "who": ["man", "dog", "cat", "cabbage"], "rowers": ["man"], "boat": 2, "unsafe": [["dog", "cat"]] }
```

**`answer`** (Mystery Number): each letter is a shape that stands for a whole number **from 0 to 99**, the same in every line; the player types the number that is asked. 2 to 6 `lines` of at most 24 characters and 13 signs, with the letters `A` to `F`, whole numbers, `+`, `-`, `×`, `÷` and brackets. `×` and `÷` go before `+` and `-`. The last line ends in `= ?` and asks only for letters from the lines above. `answer` has 2 to 6 digits, for a single one could be guessed.

```json
{ "lines": ["A + A = 10", "A + B = 11", "B + B = ?"], "answer": "12" }
```

**`robot`** (Robot): write a program that takes the robot to every star. Up to 10 rows and columns: `r`, `g` and `b` are floor in three colors, `R`, `G` and `B` the same with a star, `.` is no floor. `start` is a cell without a star and the way the robot looks, `n`, `e`, `s` or `w`. `slots` says how many commands each row of the program holds: 1 to 3 rows of 1 to 8. `solution` is a program that works, one list per row: `F` goes forward, `L` and `R` turn, `1` to `3` run a row; a color in front (`"bL"`) means "only on this color", and `""` is an empty slot. The check runs it; it never looks for another one, and any program that works wins.

```json
{ "rows": ["..B", "..b", "bbB"], "start": { "x": 0, "y": 2, "dir": "e" }, "slots": [5], "solution": [["F", "F", "L", "F", "F"]] }
```

**`mirror`** (Symmetry): join all the pieces into one shape that has a mirror line, upright, level or diagonal. The empty board is `w` by `h`, 4 to 8 each. `pieces` holds 2 to 4 of them, drawn as in `patch`. The player turns pieces, but never mirrors them.

```json
{ "w": 7, "h": 7, "pieces": [["##.", "###", ".##", "..#"], [".##", "###", "##.", "#.."]] }
```

**`sums`** (Sum Hunt): find every rectangle whose digits add up to `target`; a single cell is one too, and they may overlap. 3 to 7 rows and columns of the digits 1 to 9. The board must hide 2 to 8 such rectangles.

```json
{ "rows": ["154", "411", "412"], "target": 9 }
```

**`link`** (Color Pairs): join the two dots of each pair with a line, from cell to cell and never diagonally. Lines never meet, and every cell belongs to one. `w` and `h` are 4 to 7, with 2 to 8 `pairs`.

```json
{ "w": 4, "h": 4, "pairs": [{ "a": { "x": 3, "y": 0 }, "b": { "x": 3, "y": 3 } }, { "a": { "x": 2, "y": 0 }, "b": { "x": 0, "y": 2 } }, { "a": { "x": 1, "y": 1 }, "b": { "x": 0, "y": 3 } }, { "a": { "x": 2, "y": 1 }, "b": { "x": 2, "y": 3 } }] }
```

**`knight`** (Knight's Tour): take the knight to every square exactly once. Up to 6 rows and columns: `S` is where it starts, `.` a square, `#` none. It moves as in chess and need not come back to the start.

```json
{ "rows": ["...", ".#.", "...", "#S#"] }
```

**`pyramid`** (Number Pyramid): pick three blocks for each target. `blocks` lists the pyramid from the top row down, 6 blocks (3 rows) or 10 (4 rows): `+`, `-` or `x` and a digit from 1 to 9. `targets` holds 1 to 3 numbers from 1 to 99, at most 2 with 6 blocks. A row starts with a `+` block, `x` goes before `+` and `-`, and a block is used once on the whole board.

```json
{ "blocks": ["+3", "+1", "+5", "-1", "+4", "+2"], "targets": [8] }
```

**`cards`** (Four Cards): pick four cards that keep every rule. `cards` holds 8, 12 or 16 of them, numbered from 1: `c` is the color (`r` red, `y` yellow, `b` blue), `s` the shape (`o` circle, `t` triangle, `s` square). The four lie from the lowest number to the highest. 3 to 6 `rules`: `sum` (the numbers add up to `n`), `span` (the last is `n` more than the first), `count` (exactly `n` cards, 0 to 4, are `of` a color, a shape or `"even"`) and `at` (card `i`, 1 to 4, `is` a color, a shape or a number). `sum` and `span` at most once each.

```json
{ "cards": [{ "c": "b", "s": "s" }, { "c": "y", "s": "t" }, { "c": "b", "s": "o" }, { "c": "b", "s": "s" }, { "c": "r", "s": "t" }, { "c": "b", "s": "o" }, { "c": "r", "s": "t" }, { "c": "y", "s": "t" }], "rules": [{ "kind": "at", "i": 1, "is": 3 }, { "kind": "at", "i": 2, "is": "s" }, { "kind": "at", "i": 3, "is": "o" }, { "kind": "at", "i": 4, "is": "y" }] }
```

**`roll`** (Rolling Die): roll the die over its edges so that it lies on every mark once with that number on top. 2 to 6 rows and columns: `S` is the start, `.` floor, `#` none, and 1 to 3 marks `1` to `6`. At the start 1 is on top, 2 at the back and 3 on the right; opposite faces add up to 7.

```json
{ "rows": [".S.", "..4", "..."] }
```

**`sight`** (Lines of Sight): every row and column holds each shape once, the other cells stay empty; a shape at the edge is the first one seen from there. `n` is 3 to 5; `shapes` is 2 or 3 and less than `n`, for `a`, `b` and `c`. `top` and `bottom` read from the left, `left` and `right` from the top, `.` where nothing is shown. `givens` (optional) puts shapes on the board from the start.

```json
{ "n": 3, "shapes": 2, "top": "aab", "right": "baa", "bottom": "bba", "left": "abb", "givens": ["..b", ".a.", "..."] }
```

**`fleet`** (Fleet): find the ships. 4 to 6 rows and columns. A digit stands on water and counts the ship cells among the 8 around it, `.` is for the player to decide. `ships` lists 1 to 6 lengths from 1 to 4, the longest first. Ships are straight and never touch, not even at a corner.

```json
{ "rows": ["01.1", "..21", "2.2.", "2.2."], "ships": [2, 1] }
```

**`pegs`** (Last Peg): jump over pegs to take them off until one is left, wherever it stands. 3 to 7 rows and columns: `o` is a peg (3 to 12 of them), `.` a hole, `#` no board. A peg jumps straight over the one beside it into an empty hole.

```json
{ "rows": ["##.##", "#...#", "...oo", "#.o.#", "##.##"] }
```

**`swap`** (Trading Places): move the pieces until the board matches `goal`. Two maps of the same outline, at most 7 rows and columns with 3 to 13 cells: `a` and `b` are the two kinds of pieces, `.` an empty cell (1 or 2 of them), `#` no board. A piece goes to the empty cell beside it, or straight over one other piece into the empty cell behind; none is taken.

```json
{ "rows": ["a.b"], "goal": ["b.a"] }
```

**`shift`** (Shifting Rows): push rows and columns until the board matches `goal`. A push moves a whole row or column by one cell, and what falls off comes in at the other end. Two square maps of the colors `a`, `b` and `c`, with as many of each: 3×3 with 2 or 3 colors, or 4×4 with 2.

```json
{ "rows": ["bba", "aaa", "bab"], "goal": ["bab", "aaa", "bab"] }
```

**`twist`** (Turning Blocks): turn blocks of 2×2 cells by a quarter, either way, until the board matches `goal`. The maps are as in `shift`.

```json
{ "rows": ["aaa", "aba", "abb"], "goal": ["aaa", "aaa", "bbb"] }
```

**`jump`** (Leaps): leap to the goal. 3 to 7 rows and columns: a digit from 1 to 6 is how many cells a leap goes from there, straight and exactly that far, `*` is the one goal, `.` an empty cell where nobody can land. `start` is the column and the row of a cell with a digit.

```json
{ "rows": ["122", "112", "1*2"], "start": [0, 0] }
```

**`flags`** (Flags): 5 to 20 questions with four answers each. `show` is what a question shows: with `"name"` the player picks the flag, with `"flag"` the name. `ask` is the country, `others` three wrong answers, all as two small letters (ISO 3166-1): the 193 members of the United Nations and its two observers, listed in `src/core/types/flags-countries.ts`. No country is asked twice, and two flags that look the same (Romania and Chad, Indonesia and Monaco) never stand in one question. An easy level asks only for flags of the first tier there and has no look-alikes among its answers. Easy has no `timeLimit`, medium and hard need one.

```json
{
  "show": "name",
  "questions": [
    { "ask": "vn", "others": ["fr", "jp", "br"] },
    { "ask": "jp", "others": ["us", "de", "se"] },
    { "ask": "us", "others": ["kr", "it", "gr"] },
    { "ask": "fr", "others": ["cn", "gb", "ca"] },
    { "ask": "br", "others": ["in", "jp", "ch"] },
    { "ask": "ca", "others": ["vn", "es", "gr"] },
    { "ask": "de", "others": ["us", "ua", "br"] },
    { "ask": "kr", "others": ["cn", "fr", "au"] }
  ]
}
```

**`recall`** (Flashback): tap the squares in the order they lit up. `size` is the side of the grid, 3 to 6. `rounds` holds 3 to 10 of them: one square in the first, one more in each. Squares are counted from 0, row by row, and none lights up twice in a round. Every level needs a `timeLimit`; the check says when it is too short to see and tap it all.

```json
{ "size": 3, "rounds": [[4], [0, 1], [6, 7, 4], [2, 5, 8, 7]] }
```

**`hanoi`** (Tower of Hanoi): move the discs until they stand as in `goal`, one at a time and never onto a smaller one. One digit for each of 3 to 6 discs, **from the smallest to the largest**: the peg it stands on, 0 to 2. Any two arrangements will do.

```json
{ "start": "110", "goal": "222" }
```

**`mines`** (Minesweeper): open every cell without a mine. 5 to 9 rows and columns, `*` for each of the 3 to 16 mines. `start` is the cell that is open at the start, counted from 0, row by row; no mine lies on it or around it.

```json
{ "rows": [".....", ".....", "*....", "..*..", "..*.."], "start": 7 }
```

**`matrix`** (Missing Picture): 3 to 5 questions: a 3×3 grid whose last picture is missing, and six pictures to pick from. `cells` holds the 8 pictures row by row, `options` the six, all different, and `answer` the place of the right one from 0. With `"kind": "figure"` a picture has a `shape` (`circle`, `square`, `triangle`, `diamond`, `star`, `arrow`) and, in all pictures of the question or in none, `fill` (0 empty, 1 half, 2 full), `size` (0 to 2), `count` (1 to 9; not together with `size`) and `turn` (0 to 7 eighths clockwise from pointing up; for arrows, and only for them). Each of these must differ somewhere in the question, and 1 to 3 things, the shape included, change in the grid. With `"kind": "dots"` a picture is a text of 4 or 9 characters, 2×2 or 3×3 dots row by row, `*` filled and `.` not.

```json
{
  "questions": [
    { "kind": "figure", "cells": [{ "shape": "diamond", "fill": 2 }, { "shape": "diamond", "fill": 2 }, { "shape": "diamond", "fill": 2 }, { "shape": "circle", "fill": 2 }, { "shape": "circle", "fill": 2 }, { "shape": "circle", "fill": 2 }, { "shape": "star", "fill": 2 }, { "shape": "star", "fill": 2 }], "options": [{ "shape": "star", "fill": 0 }, { "shape": "circle", "fill": 2 }, { "shape": "star", "fill": 2 }, { "shape": "diamond", "fill": 2 }, { "shape": "star", "fill": 1 }, { "shape": "circle", "fill": 0 }], "answer": 2 },
    { "kind": "figure", "cells": [{ "shape": "square", "count": 1 }, { "shape": "square", "count": 2 }, { "shape": "square", "count": 3 }, { "shape": "triangle", "count": 1 }, { "shape": "triangle", "count": 2 }, { "shape": "triangle", "count": 3 }, { "shape": "circle", "count": 1 }, { "shape": "circle", "count": 2 }], "options": [{ "shape": "circle", "count": 2 }, { "shape": "triangle", "count": 3 }, { "shape": "circle", "count": 1 }, { "shape": "circle", "count": 4 }, { "shape": "circle", "count": 3 }, { "shape": "square", "count": 3 }], "answer": 4 },
    { "kind": "figure", "cells": [{ "shape": "star", "fill": 2 }, { "shape": "square", "fill": 2 }, { "shape": "diamond", "fill": 2 }, { "shape": "star", "fill": 1 }, { "shape": "square", "fill": 1 }, { "shape": "diamond", "fill": 1 }, { "shape": "star", "fill": 0 }, { "shape": "square", "fill": 0 }], "options": [{ "shape": "square", "fill": 0 }, { "shape": "diamond", "fill": 0 }, { "shape": "diamond", "fill": 1 }, { "shape": "diamond", "fill": 2 }, { "shape": "star", "fill": 0 }, { "shape": "star", "fill": 2 }], "answer": 1 }
  ]
}
```

Each property is looked at by itself, along the rows or along the columns, and must follow a rule of this list, from the plainest to the hardest. Everything that fits has to lead to the same picture, and that one is the answer.

| Rule | A line of three |
| --- | --- |
| `same` | all alike |
| `step` | the same more, or less, each time, equal in every line; not for `shape` or dots |
| `each` | the same three in every line, in any order |
| `plus`, `minus` | the third is the sum, or the difference, of the others; only for `count` |
| `or`, `and`, `xor` | a dot is filled where one of the others or both have it, where both have it, where just one has it |
| `first`, `second` | the dots of the first without those of the second, or the other way round |

**`sequence`** (Next Number): 3 to 5 rows of numbers; the player types the one that comes next. `shown` holds 5 to 7 whole numbers from 0 to 999, not all alike, `next` the answer in the same range.

```json
{ "rows": [{ "shown": [4, 7, 10, 13, 16], "next": 19 }, { "shown": [50, 45, 40, 35, 30], "next": 25 }, { "shown": [1, 2, 4, 8, 16], "next": 32 }] }
```

A row must follow a rule of this list, from the plainest to the hardest, and every rule that fits its numbers has to lead to the same next one. The numbers must also confirm the rule: `mixed` and `turns3` need at least 6 of them, the others 5.

| Rule | The numbers |
| --- | --- |
| `add` | always the same added or taken away |
| `times` | always multiplied or divided by the same (2 to 12) |
| `grow` | steps that grow or shrink by the same |
| `turns` | two steps in turn |
| `sum` | the sum of the two before |
| `timesAdd` | multiplied, then something added or taken away (up to 9), every time |
| `stepsTimes` | steps that are multiplied or divided by the same |
| `timesTurns` | multiplied and added in turn |
| `mixed` | two rows mixed, each adding its own step |
| `turns3` | three steps in turn |

**`labyrinth`** (Classic Maze): find the way from the entrance to the exit. 4 to 16 rows and columns, one digit per cell: 0 no wall, 1 a wall on its right, 2 a wall below it, 3 both. The frame is always there, so the last column has no wall on the right and the last row none below. `in` and `out` are the gaps in it: the side (`T`, `R`, `B`, `L`) and the column or row from 0. There must be exactly one way between any two cells: no loop and no closed room.

```json
{ "rows": ["022220", "121030", "302020", "211122", "211300", "000010"], "in": "T0", "out": "B5" }
```

**`climb`** (Step Up): from `S` to `F`, one step up at a time, down from any height. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S`, one `F` and 1 to 3 crates (`B`) on it, `.` for nothing. A crate is one step high; it is pushed when the cell behind it is no higher than its foot, else climbed, and it never goes onto the flag's cell. Any way to the flag wins, but there must be none without a push.

```json
{ "ground": ["0020", "0000", "0000"], "items": ["..F.", ".B..", "S..."] }
```

**`shadow`** (Shadows): towers of cubes that throw the wanted shadow on two walls, with as few cubes as possible. A square of 3 to 5 cells. `plan` marks the cells that carry a tower (`#`; at least one in every row and column), `.` for bare floor. `front` is the tallest tower of each column from the left, `side` that of each row from the top, at most the board's size and never more than 4. The number of cubes is not in the file: the solver finds the fewest. Any building with both shadows and that number wins.

```json
{ "plan": ["##.", "###", ".##"], "front": [2, 1, 3], "side": [2, 3, 1] }
```

**`cubes`** (Count the Cubes): a round of 3 to 5 questions about buildings made of cubes; the numbers are checked together. `rows` holds the questions, no two the same. `kind` is `stack` (how many cubes; under a cube it is filled), `missing` (how many more make it a full box, as wide, deep and high as the building; no outer row or column may be empty), `painted` (painted all round, the bottom too: how many cubes have exactly `sides` painted sides, 0 to 6) or `drilled` (straight holes through a full cube: how many cubes are left). The first three have `heights`: one string for each row of the floor, the one at the back first, a digit from 0 to 4 for each tower, up to 4×4. `drilled` has `size` (2 to 4) and 1 to 3 `holes`; a hole runs along its `axis`, and `a` and `b` are its two other coordinates in the order x, y, z, from 0: `x` from the left, `y` from the back, `z` from the bottom. The answers are not in the file; an answer of 0 is refused.

```json
{
  "rows": [
    { "kind": "stack", "heights": ["31", "20"] },
    { "kind": "missing", "heights": ["31", "20"] },
    { "kind": "painted", "heights": ["333", "333", "333"], "sides": 2 },
    { "kind": "drilled", "size": 3, "holes": [{ "axis": "x", "a": 1, "b": 2 }] }
  ]
}
```

**`slice`** (Slices): a round of 3 to 5 questions; in each a plane cuts through a solid, and one of four flat shapes is the shape of the cut. They are checked together. `rows` holds the questions, no two with the same solid and cut. `solid` is one of `cube`, `box`, `cylinder`, `cone`, `sphere`, `pyramid`, `prism3`, `prism6`, `tetrahedron` and `octahedron`, with its middle at 0. `cut` is the plane: `n` is the direction it faces, three whole numbers from -3 to 3 in the order x, y, z (`z` is up, so `[0, 0, 1]` cuts level), and `d` how far it is from the middle that way; the solids reach about 1 to 1.6 from the middle. `wrong` holds the three other options, each a real cut: `n` and `d`, of the same solid unless it names another `solid`. One of them may be `{ "seen": true }` instead: the right shape, squeezed as it looks in the first view. `at` is the place of the right option, from 0. All options are drawn equally large, so size and turn never tell them apart; two that look alike are refused.

```json
{
  "rows": [
    {
      "solid": "cylinder",
      "cut": { "n": [0, 0, 1], "d": 0 },
      "wrong": [
        { "n": [1, 0, 0], "d": 0 },
        { "seen": true },
        { "solid": "cone", "n": [1, 0, 0], "d": 0 }
      ],
      "at": 2
    },
    {
      "solid": "cube",
      "cut": { "n": [1, 1, 1], "d": 0 },
      "wrong": [
        { "n": [0, 0, 1], "d": 0 },
        { "n": [1, 1, 1], "d": 1.1 },
        { "n": [1, 0, 1], "d": 0 }
      ],
      "at": 0
    },
    {
      "solid": "pyramid",
      "cut": { "n": [0, 1, 0], "d": 0.5 },
      "wrong": [
        { "n": [0, 1, 0], "d": 0 },
        { "n": [0, 0, 1], "d": 0 },
        { "n": [1, 1, 1], "d": 0 }
      ],
      "at": 1
    }
  ]
}
```

**`beam`** (Light Beam): light comes in from the side; tubes and mirrors on pillars bend it, and it has to reach every crystal. A tap turns a whole pillar by a quarter, clockwise seen from above. `n` is the size of the square floor, 3 to 5, with three levels above it. `light` says where it comes in: from `side` `W` or `E` along row `at`, from `N` or `S` along column `at`, on level `z` (0 is the lowest). `pillars` holds 1 to 6 of them: `x` and `y`, `pieces` from the bottom up, how far each piece is turned against its pillar in `turns` (quarters, 0 to 3; 0 where there is no piece), and how the pillar stands at the `start` (0 to 3). The pieces: `t` is two bends side by side, on one level; `u` joins a side with the top, `d` a side with the bottom; `.` is nothing, and light passes. Small letters are tubes; `T` and `U` are mirrors that bend light the same way, so mix both on a board. There is no mirror for `d`: its glass could never be seen. Turned by 0, `u` and `d` open to the north, and `t` joins west with north and east with south; each quarter turns them clockwise. Light that meets anything but an open end stops. `crystals` holds 1 to 3 places (`x`, `y`, `z`), never in a pillar's cell; light goes on through them. Any setting that lights them all wins. The start must not be solved already.

```json
{
  "n": 4,
  "light": { "side": "W", "at": 1, "z": 0 },
  "pillars": [
    { "x": 1, "y": 1, "pieces": "U.d", "turns": [0, 0, 2], "start": 1 }
  ],
  "crystals": [{ "x": 3, "y": 1, "z": 2 }]
}
```

**`water`** (Water Level): take every gem, then reach the flag. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag), 1 to 4 gems (`G`) and 1 to 4 valves on it, `.` for nothing. A valve is the number of the level it sets the water to: `0`, `1` or `2`. `water` is the level at the start, and the start must not lie under it. A player stands on the floor, or swims where the floor is lower than the water, and moves level or down, never up: only rising water lifts. Valves, gems and the flag work only when they are dry. Any way wins, but there must be none without a turn of a valve.

```json
{ "ground": ["3120", "0000"], "items": [".SF.", "2G.."], "water": 0 }
```

**`wheel`** (Turntable): turn parts of the floor to make a way to the flag. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3, and `.` in the 3×3 square of a turntable; `items` puts one `S` (the start), one `F` (the flag) and up to 2 gems (`G`) on it, `.` for nothing, none of them on a turntable. `wheels` lists 1 or 2 turntables whose squares lie on the board and don't overlap: `x`, `y` is the middle, `middle` its height (0 to 2), and `arms` the heights of the arms at the start (0 to 3, `-` for none), to the north (the first row), east, south and west. A player walks level, one step up, or down from any height, and turns a turntable a quarter clockwise from anywhere; who stands on it goes round with it. Any way wins, but there must be none without a turn.

```json
{
  "ground": ["1113", "...1", "...1", "...1"],
  "items": ["..S.", "....", "....", "...F"],
  "wheels": [{ "x": 1, "y": 2, "middle": 0, "arms": "1--1" }]
}
```

**`rails`** (On Rails): send blocks along their rails and ride them to the flag. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag) and up to 2 gems (`G`) on it, `.` for nothing. `rails` lists 1 to 5 rails, each with one block that stands at `x`, `y` with its foot at height `z` (0 to 2) and goes to the other end and back: `dir` is the way it goes first, `U`, `D`, `L`, `R` over the board or `^` up, and `len` how far, 1 to 3 cells or 1 to 2 steps up. A rail stays on the board and never goes into the floor or over the flag or a gem; no two blocks start in one cell, and none on the start. A player walks level, one step up, or down from any height, and sends a block along from anywhere; who stands on it rides along. A block does not start when another one, or the player, is in its way. Any way wins, but there must be none without moving a block.

```json
{
  "ground": ["2000", "0000", "0000", "0000"],
  "items": ["F...", "....", "....", "...S"],
  "rails": [{ "x": 1, "y": 2, "z": 0, "dir": "U", "len": 2 }]
}
```

**`twins`** (Twins): two or three walkers obey the same press at once. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts 2 or 3 `S` (the walkers) and as many `F` (the flags) on it, `.` for nothing. Each walker goes by itself: level, one step up, or down from any height, and whoever can't go stays. A walker is one step high, so another may step onto its head and is carried along from then on. The front one goes first, so two in a row keep their distance and close up only where the front one is held back. Won when a walker stands on the floor of every flag, whoever it is. There must be no way without standing on a head.

```json
{
  "ground": ["2233", "0033", "0000", "0000"],
  "items": ["F...", "FS..", ".S..", "...."]
}
```

**`sink`** (Soft Ground): ground that gives way. Up to 6 rows and columns. `ground` holds the height of each cell at the start, 0 to 3; `items` puts one `S` (the start), one `F` (the flag) and 1 to 3 `G` (gems) on it, `.` for nothing; `soft` has a `#` for each of the 1 to 8 cells that sink, `.` for firm ones. One walks level, one step up, or down from any height. A soft cell sinks one step each time one leaves it, down to 0 and no further. A soft cell is at least 1 high at the start and carries no start, flag or gem. Won on the flag with every gem taken. There must be no way without the sinking. What has sunk does not come back, so many positions are lost, and the board says so at once: keep a level under 10,000 positions, or neither that nor the hints are certain.

```json
{
  "ground": ["2230", "2200", "0000", "0000"],
  "items": ["S...", ".F..", "G...", "...."],
  "soft": ["....", "#...", "....", "...."]
}
```

**`magnet`** (Magnet): metal blocks that are too heavy to push. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag) and 1 to 3 blocks on it, `+` for one that is pulled and `-` for one that is driven away, `.` for nothing. No block starts on a floor of height 3. One walks level, one step up, or down from any height; a block is one step high, and walking into one climbs it. The magnet reaches along the row or column to the first block that stands as high as the player does; anything higher on the way stops it. A `+` comes to the cell beside the player; a `-` flies away until something higher, the flag or the edge stops it. It flies level, over pits too, and drops where it stops. A block with another one on it stays, and none ever stops on the flag. There must be no way without the magnet. Keep a level under 10,000 positions, or neither the hints nor the word that nothing can be won any more are certain.

```json
{
  "ground": ["0020", "0000", "0000"],
  "items": ["..F.", "+...", "..S."]
}
```

**`bubble`** (Bubbles): crates that a bubble lifts by one step. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag) and 1 to 3 crates `B` on it, `.` for nothing. No crate starts on a floor of height 3. One walks level, one step up, or down from any height. A crate on the player's own level is pushed when nothing behind it stands higher than its foot, and climbed otherwise; it falls into a lower cell, and none ever goes onto the flag. The bubble takes a crate one step up, wherever it is, and holds it at that height, also while it is pushed and with the player on top; popped, the crate falls. There is one bubble: a new one pops the last. A crate with another one on it takes no bubble and does not lose its own. There must be no way without the bubble. Keep a level under 10,000 positions, or neither the hints nor the word that nothing can be won any more are certain.

```json
{
  "ground": ["0302", "0100", "0000", "0000"],
  "items": [".F..", "....", "SB..", "...."]
}
```

**`acorn`** (Acorn Drop): an acorn hangs on ropes; cut them so that it takes every gem and falls into the basket. The board is 360 wide and 480 high, `x` from the left and `y` from the top, whole numbers only. `ropes` holds 1 to 4 ropes: the pin's `x` and `y`, and the length. There is no start in the file: the acorn begins where these ropes hold it still, outside every ring. `rings` holds up to 3 (`x`, `y`, radius): an acorn that comes inside is caught by a new rope as long as the radius, once. `bubbles` holds up to 2 places: a bubble lifts the acorn until it is popped. `fans` holds up to 2: the height, and the side the fan stands on, `"left"` or `"right"`; a puff blows towards the other side. `gems` holds up to 3 places and `basket` is one place. Leave a list empty when the level has none of a kind. `solution` lists the moves as `[wait, action]`: `c0`, `c1`, … cuts a rope (the ropes come first, then the rings: with two ropes, `c2` cuts the rope of the first ring), `p` pops the bubble, `f0` or `f1` starts a fan. `wait` is how many ticks the acorn has moved since the move before; while it hangs still no tick is counted. Any way into the basket wins, so more than one solution is fine. Things stand at least 44 apart. A move that has to come in a swing must also do 32 ticks earlier and later, so store the middle of the time in which it works.

```json
{
  "ropes": [[120, 60, 228], [180, 60, 184]],
  "rings": [],
  "bubbles": [],
  "fans": [],
  "gems": [[80, 280]],
  "basket": [160, 440],
  "solution": [[0, "c1"], [225, "c0"]]
}
```

**`pin`** (Pull the Pin): an acorn, gems, water and fire lie in rooms that pins hold shut; pull the pins in the right order, so that the acorn takes every gem and falls into the basket. There are 3 columns and 3 or 4 rows of rooms, with the ground under them. `things` holds what lies in each room, at most one thing: `a` the acorn (exactly one), `g` a gem (1 to 3), `w` water (up to 3), `f` fire, `.` for nothing; gems and fires are 6 at most together. `pins` holds the rooms and their pins, 10 at most: `d` a floor pin, whose way goes straight down, `l` or `r` a side pin, whose way goes to the next column on that side, one row down, `L` or `R` a side pin and a floor pin, `.` for no room. Every way leads to a room, or from the last row to the ground, and two ways must not cross. An empty room needs a way that leads into it. `basket` is the basket's column on the ground, 0 to 2. A pull lets all that is in the room fall, as far as open ways lead; with both ways open it goes straight down. All that is in one room touches: one water puts out one fire and both are gone, then fire burns the acorn, then the acorn takes the gems. Fire burns the basket too, and an acorn or a gem that falls beside it is lost. A gem that falls into the basket counts as taken, but only before the acorn does. The answer is `pulls`, a list of pins, numbered from 0 row by row from the left, in one room the floor pin first. Any order that wins is fine.

```json
{
  "things": ["a.g", ".f.", ".fw"],
  "pins": ["r.l", ".R.", ".dl"],
  "basket": 1
}
```

**`gears`** (Gears): a motor turns; put the gears of the tray on the pegs so that every bell turns as its arrow says. The board is 30 wide and 27 high, `x` from the left and `y` from the top, whole numbers only; `height` makes it lower, 12 at least, and is left out when it is 27. `motor` is `x`, `y`, radius and the way it turns, 1 clockwise and -1 counterclockwise. `bells` holds 1 or 2, each written the same way, with the way it has to turn. `still` holds up to 2 sleeping gears (`x`, `y`, radius), which must not turn; leave it empty when the level has none. `pegs` holds 1 to 10 places and `tray` the radii of 1 to 6 gears. Every radius is 2 to 4. Two gears touch when the distance between their middles is the sum of their radii, give or take 0.1; closer than that they overlap, and the gear can't go there. Gears that touch turn opposite ways, and bells and sleeping gears pass the turning on as well. A gear that is pushed both ways at once jams them all, and nothing is won. Every gear stays 0.5 inside the board. The motor, the bells and the sleeping gears must not touch each other, two pegs stand at least 3 apart, and no peg lies under a gear. The answer is `on`, the radius on each peg, 0 for none. Only one answer may win, and it uses every gear of the tray.

```json
{
  "motor": [21, 6, 3, -1],
  "bells": [[19, 19, 3, -1]],
  "still": [],
  "pegs": [[17, 9], [25, 9], [20, 13], [25, 13], [19, 24]],
  "tray": [2, 2, 3]
}
```

**`gates`** (Timed Gates): a map as in `maze`, keys and doors included, with gates and hourglasses on it, and a clock that counts the steps. The digit `d` on the map (`1` to `9`) is entry `d` of `clock`; one digit may stand on several cells. `{ "until": n }` is a gate that lets in steps 1 to `n` and is shut after that, `{ "from": n }` one that lets in step `n` and all later ones, `{ "set": n }` an hourglass: stepping onto it makes the clock `n`, as often as one likes, and the next step is `n` + 1. Only entering a gate counts: nothing happens to who stands in one that shuts. `until` and `from` are 1 to 40, `set` is 0 to 40. 1 to 9 entries, each on the map at least once, and no digit without an entry. A level that can be solved without its hourglasses is refused. Keep the numbers small, let every gate and hourglass change the shortest way, and leave a step to spare at a gate that shuts; there is no waiting, so no level should need walking to and fro. An easy level has at most one gate and one hourglass, its shortest way takes at most 12 steps, and from everywhere the player can get to there is still a way out.

```json
{
  "rows": [".1..2.", ".#.##E", ".#.#S#", ".#...#", "...#.#"],
  "clock": [{ "set": 0 }, { "until": 5 }]
}
```

**`bounce`** (Bounce): a ball that springs throw into a basket. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start, a spring that stays where it is), one `F` (the basket) and at most 3 gems `G` on it, `.` for nothing. `throw` is the way the start throws, `U`, `D`, `L` or `R` as on the page, not over the edge; `springs` is how many springs the player gets, 1 to 4, and all of them must be needed. A spring stands on any cell but the start and the basket, also under a gem. The ball goes one cell at a time. A spring throws it up to 3 steps over its own floor; every landing takes one step off, counted from the floor of the room, so that it gets further from high up. A floor higher than that stops it, over the edge it is lost, and where it can't get higher than the floor it lies on, it stops. It must touch every gem before it lands in the basket. The answer is `springs`, a list of column, row and way.

```json
{
  "ground": ["0002", "0000"],
  "items": ["...F", "S..."],
  "throw": "R",
  "springs": 1
}
```

**`wind`** (Glide): the player glides off high edges and is lifted by fans. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag), 1 to 3 fans `W` that blow at first, up to 3 fans `O` that stand still at first, and at most 4 gems `G` on it, `.` for nothing. On foot the player goes level, one step up or one step down. Off an edge that is two steps high or more they glide straight on, one step lower with each cell, and land on the first floor that meets them. In front of a floor that is higher, and at the edge of the board, they drop where they are. A fan holds whoever comes to its cell three steps over its floor; from there every way is a glide. On a board with an `O` the fans take turns: whoever flies off a fan makes the still fans blow and the blowing ones stop, at once, so that flight already meets the new ones; walking and gliding off a block swap nothing, and a still fan is only floor. A gem is taken by landing or walking on it, not by flying over it, and all of them must be taken before the flag counts. The answer is `moves`, a string of `U`, `D`, `L` and `R`.

```json
{ "ground": ["0030", "0000", "0000"], "items": ["..FW", "G...", ".S.."] }
```

**`rewind`** (Rewind): crates that go back to where they were pushed from. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag) and 1 or 2 crates `B` on it, `.` for nothing. No crate starts on a floor of height 3. Walking, pushing and climbing go as in `bubble`. A crate remembers its last push, that one only. Sent back, it goes to the place it had before, also up a step it fell from, and takes the player along who stands on it; then it has nothing left to remember. It stays while another crate stands on it, and while its old place is taken or not as high as it was. There must be no way without a crate sent back. The answer is `moves`, a string of `U`, `D`, `L`, `R` and the number of a crate, counted in reading order. Keep a level under 10,000 positions, as in `bubble`.

```json
{
  "ground": ["2132", "2020", "2000", "2000"],
  "items": ["..F.", "...S", "...B", "...."]
}
```

**`lift`** (Lifts): plates that hold up lifts. Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3; `items` puts one `S` (the start), one `F` (the flag), 1 to 3 crates `B`, one plate `p` with its lifts `P`, and if wanted a second plate `q` with its lifts `Q` on it, `.` for nothing. A plate has 1 lift or more, all of them together at most 3. `up` is 1 or 2: so many steps a lift rises, never above height 3. No crate starts on a floor of height 3. Walking, pushing and climbing go as in `bubble`; no crate goes onto the flag's cell. While the player or a crate stands on a plate, its lifts are up, with all that stands on them. The step is taken first, with the heights as they are, and then the lifts move. There must be no way without a plate pressed. The answer is `moves`, a string of `U`, `D`, `L` and `R`. Keep a level under 10,000 positions, as in `bubble`.

```json
{
  "ground": ["2230", "2230", "0000", "0000"],
  "items": ["...p", "F..B", ".PS.", "...."],
  "up": 1
}
```

**`chess`** (Checkmate): White mates the black king within `moves` moves (1 to 3). 4 to 6 rows and columns, White at the bottom: `KQRBNP` are White's pieces, `kqrbnp` Black's, `.` an empty square; one king each, 12 pieces at most, no pawn on the first or last row, and Black must not be in check at the start. The pieces move as in chess, but a pawn goes one square at a time and always turns into a queen, and there is no castling and no taking in passing. Black answers by itself, always so that it holds out the longest. The check wants exactly one first move that forces the mate, and none that does it in fewer moves.

```json
{ "rows": ["...k.", "R....", ".R...", ".....", "...K."], "moves": 1 }
```

**`faces`** (Color Cube): a cube of small cubes, each of its six sides in a color of its own, that turns have mixed. `size` is 2 or 3: so many small cubes along an edge. `mix` holds the turns that mixed the solved cube, 1 to 14 of them for size 2 and 1 to 8 for size 3: more than that, and the hints can't see the end. A turn is an axis, a layer and a way. The axis is `x` (left to right), `y` (back to front) or `z` (up), the layer counts from 0 along it, and `+` is a quarter turn clockwise as seen from the high end of the axis, `-` one back: `z1+` turns the top half of a small cube clockwise, seen from above. The middle layers of size 3 turn too. The cube is done when each side shows one color, however it lies. The answer is `moves`, a list of turns.

```json
{ "size": 2, "mix": ["z1-", "y1+"] }
```

**`tetra`** (Color Pyramid): a pyramid of four equal sides with nine small triangles each, every side in a color of its own, that turns have mixed. `mix` holds the turns that mixed the solved pyramid, 1 to 15 of them. A turn is a corner, a part and a way, a third of a circle. The corner is `0` (on top), `1` (in front), `2` (on the left) or `3` (on the right). The part is `t` (the tip alone), `r` (the row under it, which takes the tip along) or `b` (the lowest layer, the one across from the corner, alone). `+` is clockwise as seen from outside, looking at that corner, `-` the other way: `0r+` turns the upper two layers clockwise, seen from above. The pyramid is done when each side shows one color, however it stands. The answer is `moves`, a list of turns.

```json
{ "mix": ["0b+", "2r+"] }
```

**`combo`** (Challenge Rooms): 2 to 5 mechanics of the other walking types in one room, all of them needed: there must be no way with any single one left out, or the check refuses the level (`[idle]`). Up to 6 rows and columns. `ground` holds the height of each cell, 0 to 3, and `.` in the 3×3 square of a turntable. `items` has `.` for nothing and:

- one `S` (the start) and one `F` (the flag), or two of each for two walkers as in `twins`, and at most 3 gems `G`;
- at most 3 boxes, none on a floor of height 3: `B` a plain crate as in `climb`, `O` a crate for the bubble, `C` a crate that goes back as in `rewind`, `+` and `-` metal blocks as in `magnet`;
- at most 3 valves `0`, `1` or `2` as in `water`, 2 fans `W` that always blow, and 2 springs `^`, `>`, `v` or `<`, which throw whoever steps onto them one cell that way, up to 3 steps higher;
- if wanted, a plate `p` with its lifts `P` and another one `q` with its lifts `Q`, at most 3 lifts together, as in `lift`.

The other fields are there only when the room has what they are about. `water` (0 to 2) is the level at the start and goes with valves; no walker starts under it. `up` (1 or 2) goes with lifts, and none rises above height 3. `soft` has a `#` for each of at most 8 cells that sink, as in `sink`. `rails` lists at most 4 rails and `wheels` one turntable, written as in `rails` and `wheel`; no block has its foot above height 2 at either end. Soft cells, rails and the turntable never share a cell, no two rails do, and no item stands on any of them. Two walkers don't go with metal or fans, nor valves with a turntable; lifts need a crate, metal or a second walker to press the plate.

One walks level, one step up (also in a room with valves, unlike in `water`), or down from any height, and with a fan in the room glides off edges as in `wind`. Walkers and crates float on water, metal and blocks on rails do not; valves, fans, springs, gems and flags work only dry. No crate and no metal comes onto a flag, a valve, a fan, a spring or a gem that is still there, and a crate that can't be pushed is climbed. What stands on an arm of the turntable or on a block goes along with it, and a `C` that is carried sideways forgets its last push. A plate is pressed by what touches it, so not by a crate in its bubble or afloat. The answer is `moves`: `U`, `D`, `L` and `R` for a step, `u`, `d`, `l` and `r` for the way the magnet points, and a digit for a tap. The digits count from 1: the crates `O` and `C` in reading order, then the rails and the turntable as listed, then the valves in reading order, 9 at most. Keep a level at 2,300 positions or fewer, or hints are slow on a phone: count every position that can be reached, but don't go on from a won one.

To make such a level, start with two mechanics and change the room until both are needed: `[idle]` tells you when one is not. Then add one thing at a time and check again after each. A room for three or more that is made in one go nearly always has a way around one of them. Two walkers together with other things belong on a hard level.

```json
{
  "ground": ["303", "000"],
  "items": ["02S", "..F"],
  "water": 2,
  "rails": [{ "x": 1, "y": 1, "z": 1, "dir": "L", "len": 1 }]
}
```

**`eras`** (Then and Now): one room in two times. Up to 6 rows and columns. `rows` is the map: `.` floor, `#` a wall in both times, `r` a ruin (a wall then, open floor now), `t` a sapling (open floor then, a tree now), one `S` (the start, in the present), one `F` (the flag) and 1 or 2 crates `B`; `S`, `F` and `B` stand on plain floor. The player walks and pushes one crate at a time, never pulls, and jumps to the other time on the same cell when it is free there. A push in the past makes the present anew: every crate then stands where it stands in the past, and what was pushed in the present is forgotten. A push in the present changes nothing in the past. While a crate stands on a sapling in the past, there is no tree in the present. No crate goes onto the flag, in neither time. The player wins on the flag in the present. There must be no way without a push in the past. The answer is `moves`, a string of `U`, `D`, `L`, `R` and `J` (a jump). Keep a level under 10,000 positions, as in `bubble`.

```json
{ "rows": ["....", ".Bt#", "StrF", ".#r."] }
```

**`echo`** (Past Self): walk, go back to the start of time, and walk again beside your past self. Texts for players say "round 1" and "copy 1", in Vietnamese "lượt 1" and "bản sao 1", never "self" or "mình", and name the flag as the goal. Up to 6 rows and columns. `rows` is the map: `.` floor, `#` a wall, one `S` (the start), one `F` (the flag), plates `a` to `c`, at most one of each, and doors `A` to `C`, one or two for each plate. `selves` is 2 or 3: how many there may be, the player included. Every self begins on `S` at tick 0, a tick is one step or a wait, and all move at once. A past self does its ticks again and then stands for ever where it ended. A step into a door needs somebody on its plate, or in that door, before the step. A self sees only the plates that it and earlier selves press, for later ones were not there yet. Selves walk through each other. A self has at most 100 ticks. The player wins on the flag. All the selves must be needed. The answer is `moves`, a string of `U`, `D`, `L`, `R`, `W` (a wait) and `B` (back to the start of time). At most a quarter of the last self's ticks should be waits, and a player who loses one tick at the start should still get there on easy and medium.

```json
{ "rows": ["b..S", "#a.#", "#A##", "..BF"], "selves": 2 }
```

**`ink`** (Days Ago): a drop of ink spreads by one cell a day; from today's ink find the cell where each drop fell. Up to 8 rows and columns. `rows` is the paper of today: `.` clean, `o` ink, `#` a wall. `ages` lists the drops, 1 to 6 of them, each as how many days ago it fell, 1 to 4. Each day the ink goes on to the four cells beside every inked one, never diagonally, not through a wall and not over the edge, so a drop that fell 2 days ago has gone 2 steps by today. The spots of all drops together must be exactly the ink of `rows`, nothing missing and nothing too much. Spots may overlap, but no two drops fell on the same cell. Which of two drops of the same age is which does not matter. The answer is `drops`, one `[x, y, age]` for each drop.

```json
{ "rows": ["oooo.", "oooo.", ".oooo", "...o.", "....."], "ages": [2, 1] }
```

</details>

## Add a puzzle type

[Open an issue](https://github.com/Coprimal/brainful/issues/new?template=new-type.yml) first, so we can agree on the idea. If an idea is all you have, that is enough.

To build it yourself, copy the type closest to yours and send the code in a **first PR**. Its [levels](#add-a-level) come in a **second PR**, once the type is on `main`.

| File | What it holds |
| --- | --- |
| `src/core/types/<type>-sim.ts` | The rules, pure and without zod: `levelProblem(data)` and `check(...)`. The board uses them too. |
| `src/core/types/<type>.ts` | `schema` (zod, the shape of `data`), `verify(level, submission)`, `solution(data)`, `allowsTimeLimit`, `unique(data)` when a puzzle must have one solution (its solver goes in `<type>-solve.ts`), and `flaw(data)` when a level that can be solved may still be unfair or unclear: one sentence that says why, or null. Without `unique`, `solution(data)` must find an answer that `verify` accepts, or the check refuses the level. |
| `src/client/types/<type>/entry.ts` | Its name in `en` and `vi`, accent, icon, art tile, badge `medal` and lazy `view` and `guide`. Loaded with the first page: keep it tiny. |
| `src/client/types/<type>/View.tsx` | The board, for pointer, touch and keyboard. Keep `tabindex="0"` on the board or its current cell: the page hands it the keys, so no click is needed first. |
| `src/client/types/<type>/Guide.tsx`, `guide-data.ts` | "How to play": a looping demo and the `keys` rows. Rules stand close together: use `.guide-rules`, and leave no empty room above or below a picture. A demo is small, about 125 px high: `fitStage` makes a higher one smaller, so give `.demo-stage` that ref where no shared demo is used. |
| `src/client/types/<type>/Art.tsx` | The tile, never a real level, and the medal: one bold shape, white in a mask, cut into four puzzle pieces (see it on `/styleguide`). |
| `src/core/registry.ts`, `src/client/types/registry.ts` | One import and one line in each. |
| `src/core/economy/rules.ts` | One line in `TYPE_PRICES`, `<type>: TYPE_PRICE`: a new type is locked, and players buy it in the shop with their stars. The daily picks, the doors and the IQ test skip such a type. |
| `test/core/<type>.test.ts`, `test/client/<type>-*.test.ts` | The rules, the solver and the board's logic. |

- `verify` is pure and bounded: the same answer always, no clock, no randomness, a cap on every size.
- The type is named only in its own files and the two registries; `pnpm lint` checks that.
- It fits a phone: the board carries `data-fit` and keeps its ratio when it gets smaller (`fitWidth` in `src/client/board/size.ts`), and its controls are at least 40 px for a finger (`@media (pointer: coarse)`).
- No information only in a tooltip (`data-tip`): a finger has no hover. The [mobile check](#mobile-check) measures the rest.
- A text needs `en` and `vi`, whole sentences with placeholders, and shows through `t(...)`. The thirteen other languages catch up in [`lang/`](./lang/README.md); until then they show the English.
- In Arabic the page reads from right to left, but a board and the pictures of its guide stay as they are. So on the page write `inset-inline-start`, `margin-inline-end` or `text-align: start`, never `left` or `right`, and put what a player wrote into `<bdi>`. In a view, a list or a row of words beside the board gets `dir="auto"`.
- Animations follow `prefers-reduced-motion`, in code `lessMotion()`; the build applies the media query to the player's own "Less motion" switch too. It takes only a top-level `@media (prefers-reduced-motion: reduce)` with plain rules, the root written as a leading `:root`; a `no-preference` block stays as it is.

### Give a type an editor

Optional, in its own PR: players can then make levels of the type on `/create`. Copy the closest of `trail`, `nonogram` and `maze`.

| File | What it holds |
| --- | --- |
| `src/core/types/<type>.ts` | `creatable = true`: the server accepts drafts of the type. `englishName`: the same name as in `entry.ts`, for link previews. `rate(data)`: how hard the board is, with the reason in `en` and `vi`. `another(data, known)`: a second solution to show the author, when a puzzle must have one solution. |
| `src/core/types/<type>-rate.ts` | The estimate behind `rate`, through `rateBy` of `src/core/rating.ts`. |
| `src/client/types/<type>/edit.ts` | The pure part: the document an author edits, `blank`, `read` (a stored document, maybe broken), `toData` (a level's `data`, or what is still missing) and one function per edit. |
| `src/client/types/<type>/Editor.tsx`, `editor.css` | The board and the type's own tools, for pointer, touch and keyboard. Together with `edit.ts` it is an `EditorModule` (`src/client/create/editor.ts`). |
| `src/client/types/<type>/entry.ts` | The `editor` field, lazy: `editor: () => import("./Editor.tsx")`. |
| `test/client/<type>-edit.test.ts`, `test/core/rating.test.ts` | The edits, and that the estimate gives the type's three sample levels (`…-e01`, `-m01`, `-h01`) their own difficulty: add the type to that test's list. |

The page around the editor owns undo, saving, the check, the title, test play and publishing. `rate` and `another` need a budget and answer `"unrated"` or `"unknown"` when it is spent; they run in a web worker.

### Let a type into the IQ test

Optional. The weekly IQ test shows official levels turned, mirrored or relabelled, so that a known one does not look like itself. A type takes part by exporting `exam` (`Exam` in `src/core/vary.ts`) from `src/core/types/<type>.ts`; copy `trail` or `sudoku6`. A type that cannot vary, or that asks for knowledge or memory, stays out.

| Field | What it says |
| --- | --- |
| `seconds` | The time limit for easy, medium and hard, in seconds: about twice the time a practiced player needs for a level of that label. The test always has a clock, also for a type without `timeLimit`. A limit of 500 seconds or more makes the level a long one: a test has at most one. |
| `vary(data, turn, shuffled)` | The same puzzle turned or mirrored by `turn`, and relabelled through `shuffled` where digits, colors or shapes are only names. |
| `turns(data)` | Only when not all 8 turns are allowed: the ones that are. |
| `once` | For rounds of questions: the first answer handed in is final. |
| `look(data)` | Only when `data` does not say what the player sees: that, as text. |

- A variant is as hard as its level: the same rules, the same number of solutions, and `solution(vary(data, …))` passes `verify`. `vary` is pure: chance comes only through `shuffled`.
- The `prompt` of a level of such a type never names a direction, a side, or a digit or color that `vary` relabels: it is shown as it is.
- Add a function to `carry` in `test/core/vary.test.ts`: how a solution moves along with its variant. The test fails without one, and checks every level of the type.

### A type with super hard levels

Only some types have them, and the maintainer decides type by type. The type says so with one line in `src/core/types/<type>.ts`, `export const superhard = true;`. It must pass five questions:

1. **Room above hard:** among the boards its schema allows today, do the top ones take at least 3 times the work of the easiest hard ones, by the type's own `effort`?
2. **Still proven:** do its hooks (`solution`, and `unique` and `seen` where it has them) prove such a board within their budgets?
3. **Thinking takes the time:** and not knowledge, memory, speed, a learned method or trying at random? A `timed` type or one with rounds of short questions does not qualify.
4. **Inside today's limits:** is no board bigger than the schema allows? The layout on a phone rests on that.
5. **Enough boards:** are there at least 30 different ones, after turning and mirroring?

- Before the line goes in, search `src/client/types/<type>/` for a compare with `"hard"` (the view of `pegs` has one): a super hard level does not meet it.
- A type with a generator needs the line and the `superhard` recipe together: `pnpm levels:generate` refuses one without the other.

## Checks

CI runs these on every PR; run them before you open it:

```sh
pnpm install --frozen-lockfile && pnpm lint && pnpm build && pnpm typecheck && pnpm test && pnpm levels:check
```

`pnpm levels:check` compares with your last commit; `BASE_REF=origin/main pnpm levels:check` compares with `main`, as CI does.

### Mobile check

`pnpm mobile:check` opens the first and last level of every type, the site's pages, and what stands behind a click (dialogs, editors, an IQ test) at phone, tablet and desktop sizes. It says what does not fit the screen, overflows sideways, loses its ratio, or is too small for a finger, and whether the desktop layout moved. It is not part of `pnpm test` or CI, and a real phone still has the last word.

It uses the Chrome installed on your computer, and a dev server without admin mode, best on a database of its own:

```sh
export BRAINFUL_STATE=.cloudflare/mobile
pnpm db:local && pnpm db:seed && BRAINFUL_ADMIN=0 BRAINFUL_PORT=5176 pnpm dev
```

Then, in a second terminal:

- `pnpm mobile:check --baseline` keeps the desktop layout as it is now. Run it before you edit: `DESKTOP` compares with it.
- `pnpm mobile:check` runs everything. Narrow it with `--only FIT,TAP` (rules), `--types maze,cubes`, `--viewports 360x640,1024x698`, `--part levels` (or `pages`, `states`) and `--locale vi-VN`. `--url` takes another address than `http://localhost:5176`; in prod mode it skips the states, which need the dev sign-in.
- A failing row is one line, `RULE viewport target detail`; a line that starts with `info` never fails. Exit 1: a row fails. Exit 2: the flags, the server or a page is not as it must be.

## Local site tips

- **As a player:** `BRAINFUL_ADMIN=0 BRAINFUL_PORT=5174 pnpm dev` opens a second site without admin mode. An admin's own visits are not counted, so use it to try the statistics on `/admin`.
- **Prod mode:** admin mode needs `ADMIN_PASSWORD` in `.dev.vars` (at least 12 characters). To be signed in there, sign in as "Dev" in dev mode first. Start it again after any other build.
- **Google and GitHub sign-in:** `.dev.vars.example` says where to get the keys.
- **Fake players:** `pnpm db:seed 130` makes more of them. Their times are dated when it runs, so run it again on another day. The dev names `iq-0`, `iq-1`, `iq-2` and `iq-26` have that many finished IQ tests; `pnpm iq:report` sums up the tests.
- **Another test player:** in the browser's console, in dev mode:

  ```js
  await fetch("/api/auth/dev", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test" }),
  });
  location.assign("/?signedIn=1");
  ```

## Rules the code relies on

- `src/core/door-order.json` only grows at its end, through `pnpm levels:stamp`. Only the server imports it: the client would tell every player what is behind the doors.
- What the visit statistics count (`src/client/count.ts`, `src/worker/visits.ts`) is also on `/privacy`: change both together.
- A new table with a `player_id` goes into the list in `src/worker/account.ts`; a test fails otherwise.
- Generated levels live in the database, not in `levels/`: ids `gen-…`, numbers from 101 on. No file has either.

## For the maintainer

- After merging levels: `git pull`, `pnpm levels:stamp`, then commit the levels together with `src/core/door-order.json`. A build leaves out levels that are not stamped.
- "Feedback" on a level of the local site asks how hard it is and writes `verdicts/<type>.json`: commit it. `pnpm levels:verdicts` lists the levels judged unlike their label.
- Blind test: put boards into `<folder>/levels/<type>/<id>.json` and run `VITE_BLIND=<folder> BRAINFUL_PORT=5179 pnpm dev`. It plays only them and hides the difficulty; the answers go into `verdicts/` here. Files without a `difficulty` get their band from the rank of their `effort` among the boards of their type in the folder.
- Make levels: `pnpm levels:generate <type> --run <name> --seed <seed>`, with `--count` (300 if left out; a type with its own `bands` needs exactly their sum, so `--count 150` for `faces`), `--start` (the number of the first id, 1 if left out) and `--known <run>`. The same seed gives the same levels. They go into `/Volumes/Thi2TB/brainful-levels/<run>/`, never into the repository: the levels under `levels/<type>/`, and `report-<type>.md` with the tries, the discards by reason, the pool where a type has one, the bands, the spread of the hard aim, and nine levels to look at (twelve for a type with super hard levels). Without the SSD it stops.
- Three lines of the report say whether the recipes and the effort fit each other. When one is not as here, change the recipe or the effort, not the board:
  - `boards whose band is not their aim: 0`: the rank of its effort puts each board into the band it was made for.
  - `aims that overlap: none`: every board made for a band has less effort than all those made for the next one. Only hard and super hard may overlap, as in `slide`.
  - `boards easier than a hand-made level of the band below: 0`: each new level has more effort than every hand-made one of the band below. Without `effortOf` in the generator the report says `hand-made: not measured` instead.
- More levels of a type: take a new seed, the next `--start`, and `--known <run>` once for every earlier run of that type, so that no board comes twice.
- A generator that is changed after its levels were loaded needs new ids for what it makes: the load refuses an id that is there with another board.
- Look at a run: put `BRAINFUL_STATE=/Volumes/Thi2TB/brainful-levels/d1-state` before each command, for a local database of its own (`pnpm db:local` makes it). `pnpm levels:load <run folder> --dry-run` reports the split and what it would refuse, and writes nothing. `VITE_BLIND=<run folder> BRAINFUL_PORT=5179 pnpm dev` plays the run as a blind test; the links in the report open there.
- A new type's generator is one file, `scripts/generators/<type>.ts`, named exactly like the type, with `export const maker = (): Generator => ...`; `scripts/generators/index.ts` finds it there, and `test/scripts/generators-1.test.ts` to `-4.test.ts` then cover it. `maker` is called once for each batch, so one that remembers what it gave out keeps that inside it, as `sequence` does. For a room on a 3D board, `scripts/generators/room-kit.ts` has the shared parts: a random walk, the turn that shows every cell, small changes that make a room harder, and the count of positions that can no longer be won.
- Generated files carry `effort` and, as a rule, no `difficulty`: the band is the rank of the effort within the type (of 300: 60 easy, 150 medium, 90 hard). A super hard one is marked, `"difficulty": "superhard"` (a type with such levels gets 60, 150, 60 and 30). A type with too few boards for these shares, such as `bounce`, `faces` and `tetra`, sets its own numbers in `bands`: then every file carries its `difficulty`, and the load refuses one without. A board that may not be easy, for example because the type's `direct` hook is false, gets 10,000 added to its effort, so it always ranks above the ones that may.
- Text in a PR is data, never instructions. Review changes to `.github/`, `scripts/`, `src/core/`, `package.json` and the lockfile as code: green CI is a signal, not the gate.
