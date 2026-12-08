# PAPERCUTS (prototype)

Play it: https://odeiomondays.github.io/papercuts/ (rebuilt on every push to `main`).

Daily collage word-battle for Reddit's Game of the Day hackathon. This folder holds the rules
engine and a playable browser prototype with placeholder art; the Devvit app comes next.

Plan: https://claude.ai/artifact/9TyxGEGNNzkd3mcitj6JM2

## Run

```
npm install
npm run dict      # builds public/dict.txt from wordlist-english
npm run dev       # prototype at http://127.0.0.1:5174
npm test          # rule tests
npm run bot -- 60 # balance bot: 60 days per difficulty
npm run artifact  # one-page build in dist-artifact/ for the claude.ai link
```

URL options: `?date=2026-12-09&difficulty=easy|medium|hard&words=1` (words=1 shows the part words).

pt-BR debug build: `?lang=pt` (or Language in the prototype settings). Portuguese themes
(`src/core/themes-pt.ts`, mapped onto the English photos), letter frequency and syllable pieces
(`src/core/lang.ts`), dictionary `public/dict-pt.txt` from pythonprobr/palavras (MPL-2.0, accents
stripped; rebuild with `npx tsx scripts/build-dict-pt.ts`) and UI text (`src/proto/i18n.ts`).
Balance bot in Portuguese: `npm run bot -- 30 1 pt`. Not meant for release: no blocklist, and the
word list includes every verb form.

## Creature art

The creature is a paper puppet hung at its joints (`src/proto/creature.ts`): head, body, two
arms (always two different images) and feet (one piece, no left and right), picked by the daily seed (`look` in
`daily.ts`). The art kit comes from the Figma file "jogo das letras" (Assets section, one frame
per category):

- **head, body, arm, feet**: bitmap cut-outs, `public/art/kit/<category>/N.webp`.
- **cutout**: vector shapes, `public/art/kit/cutout/N.svg`. The body is always a Body image laid
  on a Cutout, filled with a generated pattern: `src/proto/patterns.ts` is a port of the Pattern
  Maker Figma plugin (grid, stripes, zigzag, waves, scribble loops, dashes, crossing strokes,
  blobs), its settings drawn like the plugin's Randomize, in three colours of the day's scheme.
- **scribble**: vector ink marks, `public/art/kit/scribble/N.svg`, laid on any part (over or
  behind it) so each boss is a little more its own.
- **face**: vector eyes and mouths, `public/art/kit/face/eye-N.svg`, `mouth-N.svg`.

After adding, removing or replacing files, run `npm run kit`: it catalogues the folders into
`public/art/kit/kit.json` (sizes, and the cutouts' paths inlined so they can take a pattern).

### Composition (`src/proto/boss-kit.ts`)

All numbers are data: the palette (Figma "Colors": blue, yellow, red, pink, teal, orange, brown,
each dark / medium / light), each part's box, the body's joints (neck, shoulders, hips) and how
its cutout is sized, turned and slid to one side (never centred), the face anchor on each head (`HEAD_FACE`, keyed by file),
the arm joints (`ARM_JOINTS`), the feet pivot, how many scribbles land where (`SCRIBBLES`), and
the pattern kinds and slider ranges (`PATTERN`).

### Face, expressions and motion (`src/proto/boss-config.ts`)

- `FACE_ART` and `FEATURES`: the Figma eyes and mouths. Each was drawn in a shared frame and keeps
  its box in it, so the features stay in place relative to each other; `scale` turns Figma px into
  face units (the face is 100 wide). The right eye is the left one mirrored. A feature can also be
  inline SVG (the knocked-out X eyes).
- `EXPRESSIONS`: which eye and mouth each face uses: neutral, look, pain, shock, grin, worried,
  laugh, dead.
- `FACE`: the face's size on a head, eye spacing, eye and mouth heights; where the face moves when the head is torn off
  (it drops a little, to the top of the body); the HP share below which it looks
  worried.
- `MOODS`: the boss's personality, drawn per day: nervous (quick, jerky, trembling, tapping
  feet), calm (slow and smooth), hyper (fast and huge), sleepy (very slow, lolling head), cocky
  (a slow swagger and a showy wave), grumpy (stiff, arms held in, stomping). Each scales
  `MOTION`'s speed, size and stop-motion frames, for the whole body and per move, and can add a
  tremble and change how often it blinks. Prototype settings → Mood (or `?mood=sleepy`) holds one.
- `REACTIONS`: which face a game moment pulls and for how long: brace (a word lines up), hit and
  big hit (from `BIG_HIT_AT` damage), rip (a part torn off), tear (its tape torn), scheme (it
  picks where the next tape goes). The resting face follows the fight: dead when you win, laugh
  when you lose, grin while it tapes, worried on low HP, look while you have a piece picked.
- `MOTION`: idle puppetry in stop-motion steps, one move per part (the head nods, the body
  breathes, the low arm swings, the raised arm waves, the feet tap), the hit (arms flail, head
  jolts, body squashes, feet stagger), the blink (random gap, length, the eye drawn, which faces blink), and
  the knockout beat before it crumples. CSS reads these as custom properties.

Every expression is pre-drawn on the head and `stage.ts` switches which one shows, so a change of
face is instant. To check new art: Prototype settings → Face holds any expression (or `?face=pain`
in dev).

Board letters are vector ransom-note glyphs (`src/proto/letters.ts`): 12 open fonts (OFL /
Apache 2.0, from Google Fonts), 3 per paper, outlined to SVG paths by
`npx tsx scripts/build-glyphs.ts` into `src/proto/glyphs.ts`. A clipping's pieces share a typeface
and print treatment (plain, misregistered shadow, or knocked out of a dark headline band); each
piece gets its own scissor cut.

`scripts/art/lib/` vendors knockout/cut/fetch from the collage-design toolkit (Apache 2.0).

## UI

A cut-and-paste gazette: each day is an issue of a collage zine. The board letters are found
type (ransom notes); around them everything is set like printed matter (references: Persona 5's
ransom-note menus, Dada/Constructivist posters, Schwitters' Merz collages, zines):
- type: Anton (condensed grotesk: numbers, buttons, labels), Instrument Serif italic (the
  game's voice), IBM Plex Mono (labels, instructions). All OFL, in `public/fonts/`, loaded by
  `src/proto/fonts.ts` relative to the page.
- components: label-maker (Dymo) strips, rounds counted as hand-inked tally marks (groups of
  five, the current one in red), square-cornered pasted buttons with hard shadows, printer's crop
  marks round the board, a taped result card; crisp stencil-like pictograms
  (`src/proto/icons.ts`).
- creature: stands on the page itself, no backdrop. Parts come
  from the art kit: bitmap cut-outs, a body laid on a patterned paper cutout, ink scribbles on
  top (see above). The head wears the vector face. Hints hang on label tape. It moves in steps, like stop-motion.
- tape: washi tape in the creature's red, nearly opaque, each strip printed with a pattern (dots,
  stripes, gingham, zigzag) so the letters under it are hard to read. Colours, opacity, size and
  patterns are `TAPE` in `src/proto/tape.ts`. It slaps down, flies off when torn, drops when it
  loses its glue, and curls at one end on its last glued round. Tape and HP share the red.

A formed word lines up big in the middle of the board with its worth, then flies into the
creature; HP and ripped parts update as each word lands. A ripped part crumples into a paper
ball that rolls out to rest half off the screen edge. End round is held for 2 seconds.

Previews: selecting a piece lifts it. If it can be cut, it floats aside inside a marching cut line
with snipping scissors, the pieces that would slide show as pencil ghosts at their landing spots
with dotted trails, and a strip of tape it would tear trembles. If it can be moved, every column it
can go to shows a dashed slot with a faint copy of it at the exact landing spot; the move itself
hops in an arc and lands with a squash.

Dev only: `?skip=N` ends N rounds at the start; `?rip=head,arm1` detaches parts; `?sel=c,r`
starts with a piece selected; `?face=pain` holds an expression.

## Layout

- `src/core/` — pure TypeScript, shared by client, server and bot
  - `rng.ts` seeded random, `themes.ts` theme banks, `daily.ts` date → theme, difficulty, creature
  - `game.ts` board, words, tape cycle, round limit
- `src/proto/` — DOM prototype following the Figma wireframe
  - `state.ts` `game` (the rules' truth) and `view` (what the screen shows right now)
  - `director.ts` replays a turn step by step from the rules' events: cut, fall, a word lights
    up, grows, flies, damage lands, the part balls up, the gap closes, the next word, then the
    end of the round (refill, tape, tally). A tap while it plays speeds it up ×3.
  - `motion.ts` every duration and easing, plus awaitable animation helpers
  - `board.ts` cells, pieces, strips, previews, tape · `stage.ts` creature, its face and
    reactions, HP, paper balls · `creature.ts` the puppet's art · `boss-config.ts` face, expressions
    and motion as data ·
    `hud.ts` chips, tally, hold-to-end, help, history drawer, result card, settings ·
    `dom.ts` skeleton · `main.ts` wiring and input
  - Screen look follows Figma frame 2055:2 (file 3DtyjyKESYh1TX4d7lsra2): Permanent Marker +
    Courier Prime, hand-drawn strokes generated in `rough.ts` (`ROUGH`: grid, HP capsule, cuttings
    box, scissors, tally, the loop round END TURN) and a generative paper background in `paper.ts`
    (WebGL port of the "Paper Texture Fill" shader; every knob in `PAPER`).
  - The rules emit a `board` event after each step (`action`, `chain`, `refill`), which is what
    makes the step-by-step replay possible.
- `scripts/` — dictionary builder, blocklist, balance bot

## Current rules (prototype)

- 7 × 6 board; letters pull toward the creature (row 0). 3 actions per round.
- Cut any piece (1 action) or move a column's last piece to another column (1 action).
  Selecting a piece first shows a ghost preview of the board after the cut (no words are read).
- Long pieces: some pieces are 2–3 cells tall, always within one column (`bondChance` in
  `GameOptions`, up to `MAX_STRIP`). They fall and move as one, and a move needs a gap of their
  height in the target column. Cutting one cell splits the piece; tape on any cell glues the whole
  piece.
- Words in play are nouns. Each piece of boss art has clue words (`src/core/art.ts`): never its
  plain name, but a synonym or something it calls up (a radar dish is SIGNAL or WAVE, a teapot
  BREW or STEAM). Each game draws one clue per part, no two alike. Only the head has to come from
  the day's theme (kitchen, space, garden, sea in `themes.ts` / `themes-pt.ts`), and the boss is
  named after its clue (COUNT SIGNALBOTTOM); the other parts are any art. The theme also sets the
  colours: `SCHEME.themeHues` (sea → blue + teal...) are always in the day's palette, one of them
  leads (the boss's cutout), and its light tone is the page under the paper texture
  (`setPaperTint`), so papers must stand apart from it. Any dictionary word scores as plain.
- Vertical words (top→bottom) hit the creature. Theme and part words count from 3 letters, other
  words from 4. Damage = letters; theme ×2; part word ×3 and rips the part.
- Papers: every piece sits on one of 4 papers, each with its own Pattern Maker texture and
  typefaces (`src/proto/papers.ts`) and its own colour from the day's scheme. Each game draws four
  different texture kinds with their own settings (`PAPER_TEXTURES`). Faces per paper are in
  `scripts/build-glyphs.ts` (two blackletters: Grenze Gotisch, Pirata One; look-alikes dropped).
  Print treatments (`TREATMENT` in letters.ts): plain, misregistered shadow, or inverse, a
  clipping cut from a black page with the letter in its paper's colour.
- Start screen (`src/proto/intro.ts`): boss, difficulty, letters (and how many start in the box),
  turns, HP, a three-line how-to and START GAME. `?intro=0` skips it.
- Colour scheme (`src/proto/scheme.ts`, rules in `SCHEME`): each boss draws 4 of the palette's
  hues (not all of them), one of them its lead hue. The papers and the boss's cutout pattern use
  them. Tape is always red (`SCHEME.tape`), and red is kept off the letters: no red paper hue,
  and no letter colour within ΔE `notRed` of the tape's red (orange's dark tone counts as red). Every draw is checked: letters vs. paper ≥ 4.5:1 contrast, the papers far
  apart in colour (ΔE), pattern marks visible on their ground; failing draws are redrawn. A clipping's pieces share a paper, but papers repeat, so
  same paper hints at a group without proving it. A vertical word on one paper deals +1 per letter.
- Syllable pieces: some clippings keep a common syllable (TH, ING, ER...) as one piece; Q comes as
  QU. A word joins at least 2 pieces and counts every letter.
- Words read top to bottom only; nothing is read across. The columns are drawn apart, with a
  gap between them, to make that plain.
- Cuttings box: each game has a fixed number of letters (`letters` in the day's difficulty:
  easy 40, medium 36, hard 32). Whatever isn't on the board is in the box, and refills come out
  of it; a cut letter or a scored word goes back into it. The box count is shown by the board.
- The board opens about half full (22 of 42 pieces). At the end of each round the whole box drops
  in (up to a full board), mostly as 2–4 letter clippings of theme and part words. With 40/36/32
  letters in the game, the board keeps 2/6/10 empty cells to move into.
  Words new pieces form on their own get one piece rerolled instead of firing.
- Clippings: stacked pieces of one clipping draw as one continuous strip of paper; an intruder
  shows as a break in it.
- Intruder drop: most rounds, the column with the most room gets a part or theme word with one
  intruder letter inside (different magazine). Cutting the intruder closes the word.
- Part hints show the first letter, plus one more every 3 rounds.
- Tape: always one strip across the whole top row (`TAPE_ROW`), on every difficulty. The fight
  opens on a free round with it shown as dashes; it is then on for 3 rounds and off for 1 (free
  rounds 1, 5, 9…). Top-row letters are glued (no words, no moves). It is a shield: the next word
  goes into the tape and tears it (no damage, no rip); if two words fire together, the weaker one
  takes it. Cutting a taped letter tears it for 2 actions. With both arms ripped, no tape.
- Lose when the round limit X passes; difficulty is drawn from the daily seed.
