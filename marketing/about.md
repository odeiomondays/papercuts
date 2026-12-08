_**Cut letters. Make words. Shred the boss.**_
A daily collage word-battle, made of paper, glue and scissors. One handmade boss a day, the same for everyone on Reddit.

---

## ✂️ Inspiration

Ransom notes, zines and the kind of collage you make at a kitchen table with **old magazines, a glue stick and a pair of scissors**.

We wanted a word game that _feels_ like that: letters you can physically **cut, shuffle and tape**, and a villain that is itself a collage of found pictures. Mix that with the **daily ritual** of Wordle and the _line-things-up-to-attack_ rhythm of puzzle RPGs, and you get **Papercuts**.

## 📰 What it does

Every day a new boss is glued together from vintage cut-outs: _a gold coin for a head, an apple for a body, an engraved arm, roller skates for feet._ Each body part hides a word, and the boss is named after its head's clue.

**How a fight works**

* 🔠 **The board** is a grid of ransom-note letters pulled up toward the boss. **Words read top to bottom**, and _every_ word you form attacks.
* ✂️ **Cuts:** each turn you get a few. Snip a letter out, move it, or pull a fresh one from your **cuttings box**.
* 🏷️ **Part words:** the tags on the boss (`L····`, `C····`) give the first letter and length of each hidden word. They are clues, never the picture's plain name: an antenna is _SIGNAL_, a teapot is _BREW_. Spell one and you **rip that part off**.
* 🎯 **Theme words** for the day hit twice as hard, and a word cut from **a single paper** gets a bonus.
* 🟥 **Red tape:** the boss fights back by gluing rows in place as a shield. Your next word tears the tape instead of the boss.

```text
   S
   I
   G   ← cut the G into place...
   N
   A
   L   ...and SIGNAL rips the antenna off the boss
```

**Damage** for a word of length \\( L \\):

$$
d = L \cdot m \;+\; L \cdot [\text{one paper}], \qquad
m = \begin{cases} 3 & \text{part word} \\ 2 & \text{theme word} \\ 1 & \text{any other word} \end{cases}
$$

You have a limited number of turns to bring its HP to zero. Then you compare your run with everyone else's in the thread.

## 🛠️ How we built it

* **One rules engine, three users.** The rules are pure **TypeScript** with no DOM. The client, the server (to replay and verify a result) and a balance bot all run _the same file_. Everything comes from one **seeded RNG keyed on the date**, so every player gets the same board, theme and boss.

  ```ts
  const seed = hashSeed(`cutcutcut:${date}`); // same day → same fight for everyone
  ```

* **A balance bot.** A greedy bot and a depth-2 search bot play dozens of daily seeds on each difficulty. Turns, cuts, HP and letter supply are tuned from their **win rates**, not by feel.
* **Ransom-note letters as vectors.** Ten open-licensed typefaces are turned into **SVG glyph paths** at build time, so every letter looks the same on every phone. Each clipping gets its own face, print treatment (_plain, off-register, cut from a black page_) and **scissor-cut edge**.
* **A procedural collage boss.** Bitmap cut-outs, vector shapes, scribbles and hand-drawn faces are assembled into a **paper puppet** hung at its joints.
  * Its patterns come from a port of a Figma pattern-maker plugin.
  * Its colours come from a daily palette.
  * A **mood** (_nervous, sleepy, cocky, grumpy…_) drives its stop-motion animation and reactions.
* **Hand-drawn 3D UI.** The cuttings box, scissors and tally are low-poly **Blender** models rendered in **three.js** with a custom **ink shader**. Its wobbly marker outlines "boil" at 16 fps, filled with the page colour, so they sit on the paper like drawings.
* **Built for Reddit.** A **Vite + TypeScript** web app, packaged as a **Devvit Web interactive post**, so the daily fight lives right in the feed.

## 🧱 Challenges we ran into

* **Balance with a single daily seed.** Everyone gets the same board, so a bad day is bad for _everyone_. New letters must never hand out free damage, part words have to stay reachable, and turns have to matter on every difficulty.
* **Legibility at 40 px.** Ransom-note style fights readability. We:
  * thickened thin typefaces with a stroke in their own colour;
  * kept the four paper colours apart even in greyscale;
  * let syllable pieces (_TH, ING, QU_) shrink to fit their tile.
* **A clean dictionary.** About **114k English words**, filtered with a blocklist so nothing offensive can ever be spelled for damage or shown as a hint.
* **Mobile rendering quirks.** For example, Safari left clip-pathed moving pieces half-painted. We also had to keep the 3D ink lines the same visual weight on a 60 px icon and a 245 px one.
* **Teaching without a tutorial.** Tape, cuts and part-word hints had to read at a glance on a phone screen.

## 🏆 Accomplishments that we're proud of

* A boss that is **different every day** yet always reads as one handmade character, built from a small kit of cut-outs.
* A rules engine that is **fully deterministic and verifiable**, with a test suite and a balance bot behind it.
* An art direction where _everything_, including the UI, letters, tape and icons, looks **cut, glued or drawn by hand**.

## 💡 What we learned

* **Simulation beats intuition** for tuning a puzzle game: several "obvious" difficulty knobs did nothing until the bot showed what actually mattered.
* Keeping every look and number as **swappable data** let us iterate on art and balance late without touching the logic.
* Style and readability can coexist, but only if the **game signals** (paper colour, tape, hints) are designed first and the decoration second.

## 🚀 What's next for Papercuts

* 📊 **Leaderboards and streaks** in the thread, plus a shareable result card for each day's fight.
* 🖼️ **More cut-outs and themes**, so bosses keep surprising.
* 🧑‍🎨 **Community-made bosses:** players submit their own collage parts and clues.
* 🌎 **More languages.** A Portuguese edition is already playable as a debug build.
