# MMLisp Composer's Guide

Practical authoring guide for the current MMLisp language. This is the
tutorial; the full reference (every keyword, range, and rule) is
`docs/language.md`, and `docs/cheatsheet.md` is all of it on two pages.

---

## 1. Minimal Score

```lisp
(fm1 c e g c)
```

- The file is the score — no wrapper form. Channel forms are written directly
  at top level as `(fm1 ...)`, `(sqr1 ...)`, `(noise ...)`.
- Notes/rests/modifiers are written inline in the channel body.
- File metadata is `(def-score :title "…" :composer "…" :author "…")`;
  global `:tempo` / `:lfo-rate` are written on any track (see
  `docs/language.md` §1).

Default state:

- `:oct` = `4`
- `:len` = `8` (eighth note)
- `:gate` = full note length
- `:vol` = `31`
- `:vel` = `15`

---

## 2. Channel Reference

| Name                      | Hardware                                              |
| ------------------------- | ----------------------------------------------------- |
| `fm1`-`fm6`               | YM2612 FM channels (`fm6` and the PCM take turns on it: a PCM note the DAC, an `fm6` note FM) |
| `fm3-1`-`fm3-4`           | FM3 independent-operator mode (one track per OP)      |
| `fm3-csm`, `fm3-csm-rate` | FM3 CSM mode (§17)                                    |
| `sqr1`-`sqr3`             | SN76489 square tone channels                          |
| `noise`                   | SN76489 noise channel                                 |
| `pcm1`-`pcm3`             | Software-mixed PCM channels (§19)                     |

See `docs/language.md` §2 for mode-exclusivity rules.

---

## 3. Notes and Rests

### Note names

`c d e f g a b` with accidentals `+` / `-`:

- `c+` = C sharp
- `d-` = D flat

Octave comes from current `:oct`.

### Rest tokens

- `_` uses current `:len`
- `_8`, `_4.`, `_12t`, `_6f` are explicit-length rests

### Per-note length

Append a length token to one note:

```lisp
(fm1 :oct 4 :len 8
  c4 e8 g8 c4.)
```

This affects only that note.

### Tie and slur — `X ~ Y`

Every note attacks. `~` between two notes is what joins them:

```lisp
(fm1 :oct 4 :len 8
  c ~ c      ; same pitch  → tie: one attack, held for both slots
  e ~ g      ; other pitch → slur: the pitch moves, the envelope carries over
  c ~ d ~ e) ; chains: one attack gliding through all three
```

`~` attaches to the next real note, skipping state tokens (`c ~ > d` slurs to
the octave-up `d`), and the right note keeps its own length.

The left note of a slur always sounds its full slot: its `:gate` is ignored,
so it never keys off before the connection and the envelope carries over. The
right note keeps its own gate. Slur is an FM/PSG thing; on PCM a
different-pitch `~` is just a new note.

---

## 4. Length Syntax

These formats are accepted wherever a length value appears — `:len`, note/rest
suffix, `:gate` / `:gate-cut`, curve `:len`, macro `:step`, `(wait N)`,
`(glide T)`, `(delay … :time T)`, `:shuffle-base`:

| Form  | Meaning                                                          |
| ----- | ---------------------------------------------------------------- |
| `N`   | note-length denominator (`4` = quarter, `8` = eighth)            |
| `N.`  | dotted length (`1.5x`)                                           |
| `N/M` | fraction of a whole note (`2/1` = 2 bars, `1/3` = triplet whole) |
| `Nt`  | exact tick count                                                 |
| `Nf`  | frame count (60 Hz) — a true frame count in curve `:len`, macro `:step` and `(wait …)`; elsewhere converted to ticks at the tempo in force |
| `Nms` | milliseconds — the nearest frame count where `Nf` is one; elsewhere converted to ticks at the tempo in force |
| `0`   | hold (`:len 0` waits for the key-off, `:gate 0` holds through the slot) |

Examples:

- `4` = quarter note
- `4.` = dotted quarter
- `2/1` = 2 whole notes (2 bars at 4/4)
- `1/3` = triplet whole
- `24t` = 24 ticks exactly
- `8f` = 8 frames (on a note or rest, the ticks they take at this tempo)
- `100ms` = 100 milliseconds

The tick grid is PPQN 96 (quarter = 96 ticks, whole = 384). See
`docs/language.md` §4.

### Bar markers — `|`

Put `|` at the **end of each bar**. It is editorial only — no effect on playback
— and lets the editor show a bar's tick count: each bar runs from the previous
`|` up to this one, and the first bar counts implicitly from the track start (no
leading `|` needed). The Nth `|` closes bar N. There is no fixed meter, so bars
may be any length; comparing a bar's tick count across tracks is the quick way to
catch drift.

In the live app, tap a `|` to pop up its bar number and tick count; the popup
stays open and follows the marker as you edit above it (see §22).

```lisp
(fm1 :oct 4 :len 8
  c c c c c c c c |
  c c c c c c c c |)
```

---

## 5. Inline Modifiers (Persistent State)

```lisp
(fm1 :oct 4 :len 8 :gate-ratio 0.8
  c e g e
  :oct 5
  c e g e)
```

Common modifiers:

- `:oct N` — octave (an integer ≥ 0; `4` holds middle C)
- `:len token` — default note length (length token); `0` holds the note and stops the track until the key-off (§15)
- `:gate token` — gate time as an absolute length token (e.g. `8`, `12t`); `0` holds until runtime KEY-OFF
- `:gate-ratio ratio` — gate as a fraction of the note length (`0.0`–`1.0`)
- `:gate-cut token` — shorten the gate: note length **minus** this time (key off early / staccato)
- `:vel N` — note-on velocity (`0`–`15`); a ~2 dB/step musical ladder (PMD /
  MDSDRV style). `15` plays at the patch level, `0` is a ~-30 dB floor —
  velocity **never mutes** (use a rest for silence)
- `:vol N` — channel output level (`0`–`31`); a mixer-fader with unity (0 dB)
  at the top: `31` = full, lower values cut — a pure attenuator; **`0`
  mutes**. Default (unset) = `31` (unity).
- `:master N` — global master level (`0`–`31`); same fader as `:vol`; **`0`
  mutes**
- `:shuffle N` — swing: each pair of `:shuffle-base` lengths (a sixteenth) splits
  `N` : 100−`N` (`1`–`99`; `none` = straight), and any length lands on the
  swung grid; `:shuffle [7 6 3 4]` is a groove of four steps; per-track (no
  score-wide default)
- `(glide T)` — portamento from the pitch sounding over duration `T` (same
  length-token forms as `:len`); a `T` longer than the notes keeps sliding on
  from wherever the pitch has got to, like a mono synth's slow portamento.
  `(glide none)` disables, and the next note starts at its own pitch.
- `(glide from-pitch T)` — glide from an explicit start pitch. The start pitch is
  an absolute pitch (note + octave, e.g. `f5`, where the trailing number is the
  **octave**); `T` is the duration. Example: `(glide f5 32)`.

Shorthands:

- `>` octave up
- `<` octave down
- `o+`, `o-`, `o+N`, `o-N` adjust `:oct`
- `v+`, `v-`, `v+N`, `v-N` adjust `:vel` (0-15)

---

## 6. Tuplets, Loops, and Break

### Tuplet

```lisp
(fm1 :len 4
  c (t e g a) f)
```

`(t e g a)` divides one `:len` slot among its notes and rests using Bresenham
distribution. Anything that takes no time may sit between them and takes no
share — `>` `<`, `:vel`, `:tl1`, a voice, `~`: `(t b > c d <)` is b4 c5 d5 in one
slot. What would change the division is refused, such as a length on a note.

### Counted loop

```lisp
(fm1 :len 8
  (x 4
    c d e (break) f g))
```

- `(x N ...)` repeats body `N` times.
- `(break)` skips the tail on the last pass.

**`(x N …)` is a loop, not an unroll.** The body is compiled **once** and
replayed `N` times, so sticky state changed inside the body (octave `>`/`<`,
`:oct`, `:vel`, `:len`, …) does **not** accumulate across iterations — each pass
replays the same baked notes. A net octave shift inside the body therefore does
not climb:

```lisp
(x 4 c >)        ; plays c c c c — NOT c, c↑, c↑↑, c↑↑↑
c > c > c > c    ; this climbs (spell it out, or (go … N) which is the same loop)
```

A trailing shift only moves the state for what comes **after** the loop:
`(x 4 n > n <)` plays `n n↑` four times (the `<` is a no-op inside the loop),
but the `<` keeps the octave from drifting up by one each time you re-invoke the
snippet or continue with more notes. So use `<`/`o-` to rebalance a body whose
net octave change is non-zero when it is reused or followed by more notes.

### Labels and `go`

```lisp
(fm1 :len 8
  #verse
  c e g e
  (go verse 4)     ; the #verse section plays 4 times, then falls through
  #head
  c g
  (go head))       ; infinite loop
```

`(go label N)` compiles to the same loop as `(x N ...)`; the label and the
`go` may even live in different forms of the same channel. A loop resumes at
the label, so what is written before it — a `:tempo`, `:lfo-rate`, voice or
`:vel` ahead of `#label` — plays once and is not re-applied on the way round.
See `docs/language.md` §13.

---

## 7. Definitions and Reuse

### `def` (named snippet)

```lisp
(def riff c e g e)

(fm1 :oct 4 :len 8
  riff
  riff)
```

`def` expands inline.

### Parametric snippet — `(def (name param…) …)`

When phrases differ by only a token or two, give the snippet parameters and call
it as `(name arg…)`. Each argument node is substituted for its parameter in the
body (token-level only — no arithmetic); a wrong argument count is `E_DEF_ARITY`.
A `let` or `for` inside the body keeps its own names, so an argument always
means what it meant where the call is written.

An argument is one token or one form. Several items go as one in an empty
`let` — `(let [] …)` binds nothing, so it is just its body written out:

```lisp
(def (chord s a t b) (fm3-1 s) (fm3-2 a) (fm3-3 t) (fm3-4 b))

(chord e g (let [] > c <) c)    ; the third voice one octave up, then back
```

```lisp
(def (beat n) (x 8 > n > n <))

(fm1 :oct 1
  (beat c) (beat b-) (beat a) (beat f))
```

### Sections — a def of channel forms

A def can hold whole channel forms. Its name, written at the top level, puts
every channel's part in place at once — each form appends to its channel as
if it stood there — so a song is arranged in one line, and a chord on
`fm3-1`–`fm3-4` or a CSM phrase is one name (language.md §9.5).

```lisp
(def intro
  (fm1 :len 2 g e)
  (fm2 :oct 2 :len 4 c g c g))
(def verse
  (fm1 :len 8 e d c d e e e _)
  (fm2 :oct 2 :len 4 c g c g))

intro verse verse
```

A channel a section does not mention does not move: give it a rest there.

### Sharing across files — `(import "…")`

Put voices, macros, or snippets you reuse into their own file and pull them in
with `import`. It merges those defs at compile time — no runtime cost, exactly
as if you'd pasted them in.

```lisp
; voices-lib.mmlisp — a defs-only library (no tracks)
(def-fm lead init-fm :alg 4 :fb 3 :tl1 30)
(def vib  (macro :pitch+ (sin -30..30 :len 8)))
```

```lisp
; song.mmlisp
(import "voices-lib.mmlisp")
(fm1 lead vib c e g e)          ; lead / vib come from the library
```

The path is relative to your score (open its folder with File > Open Folder…).
In the live editor, **⇧Shift-dragging a `.mmlisp` onto the window** writes the
`(import "…")` line for you — a plain drag opens the file instead.
An imported def is a **default you can override** — a local `(def lead …)` of
the same name wins. Only defs are imported; `def-val` slots and tracks in the
library file are ignored. Two imports that define the same name are an error,
unless the later one says `:over` — then its defs replace the earlier ones', and
the names it lacks stay. That is how one kit fills in for another:

```lisp
(import "presets/gm-drums/set.mmlisp")      ; every GM drum name
(import "presets/tr808/set.mmlisp" :over)   ; the 808 where it has one
```

Full reference: `docs/language.md` §9.2.

---

## 7b. Compile-time Expressions

Parenthesized forms with an arithmetic head are computed at compile time and
bake to static data — the sound is the same as if you'd typed the number, but
you write intent. Full reference: `docs/language.md` §7.

**Numbers.** `+ - * / min max abs round floor` in any value position:

```lisp
(fm1 :tl1 (+ 20 10)              ; = :tl1 30
     :fb  (min 7 (round 5.4)))   ; = :fb 5
```

**Curves.** A curve is a value too. Shift or scale one and it stays a curve
(zero cost); multiply two same-kind curves and it bakes to a step vector:

```lisp
(fm1 (macro :pitch (* (sin :from -1 :to 1 :rate 6 :len 4f) 40)))  ; ±40¢ vibrato
```

**`let`** binds a local value (number or curve) for its body — handy for a
root note or a shared depth you tweak in one place:

```lisp
(fm1 :len 8
  (let [root 60]
    (note root) (note (+ root 4)) (note (+ root 7))))   ; c e g, from one root
```

**`(note n)`** plays a computed MIDI number (C4 = 60), otherwise a normal note.
An optional second argument is its length — a token (`4`, `20f`), `(ticks …)` /
`(frames …)`, or an expression (a bare number is a denominator, so `(+ 2 2)` is
a quarter). `let` names must be words, not note letters (`a`–`g`).

**`for`** writes its body out once for each value — a run, an arpeggio, a
pattern that shifts each time:

```lisp
(fm1 :len 16
  (for [i 0..7] (note (+ 60 i)))              ; c up to g, a semitone at a time
  (let [root 48]
    (for [n [0 4 7 12]] (note (+ root n)))))  ; c e g c, offsets from one root
```

Values are a range (`0..7`, both ends included) or a list of numbers; notes
are MIDI numbers, so write a chord as offsets from a `let` root. Several
names nest: `(for [o 0..1 n [0 7]] …)`. When every pass is the same, use
`(x N …)` instead — it repeats one body on the driver.

**`if`** chooses between two branches when the score compiles. With `for` it
varies a pattern pass by pass:

```lisp
(fm1 :len 16
  (for [i 0..15]
    (if (= (mod i 4) 0) (note 72) (note 60))))   ; up an octave on each beat
```

A comparison (`=` `<` `>` `<=` `>=`) gives 1 or 0, `not` flips it, and `if`
takes any non-zero as true. In the note stream the `else` may be left out; in
a value (`:tl1 (if … 20 30)`) it is required. The test cannot read a `$`
value — the driver does not branch, so a choice made while the song plays is
written another way (a `$` in the value itself, §7.1.2 of the reference).

---

## 7c. Composing with Values

The forms above combine. A few ways they work together, each a value the
compiler reads somewhere a word takes one — a chord is a vector, a phrase's
shape a curve, a random choice a seed.

**Chords and scales are vectors.** `[0 4 7 11]` is a chord as semitones from
its root, and arithmetic on a vector goes element by element, so adding the
root places it. `presets/chords` names the common ones:

```lisp
(import "presets/chords/set.mmlisp")   ; maj m dim … maj7 m7 dom7 … major dorian blues …

(fm1 :len 16 (for [n (+ 60 maj7)] (note n)) (for [n (+ 57 m7)] (note n)))  ; Cmaj7, Am7
(fm2 :len 2 (macro :step 16 :semi maj7 :keyon 1) c a)                     ; the same chords as an arpeggio
(fm3 :len 8 :snap dorian c d e f g a b > c)                                 ; a run kept in C dorian
```

**A note's own words move note by note.** Write a curve or a vector on
`:vel`, `:oct` or `:gate-ratio` and each note reads it as it strikes — a curve at
the note's time, a vector one element a note. Inside a `(macro …)` a value
moves within a note; on the word it moves from note to note:

```lisp
(fm1 :len 16 :vel [15 9 12 9] c c c c c c c c)                 ; an accent pattern
(fm2 :len 8 :vel (linear 8..15 :len 2/1) c d e f g a b > c)    ; a crescendo over two bars
(fm3 :len 8 :gate-ratio (linear 1..0.3 :len 1/1) c d e f g a b > c) ; legato into staccato
```

Every other word holds a vector too, each note reading its next element: `:pan`,
a chip word, a noise `:mode` — and `:voice`, the voice's name as a word,
so a drum line is its notes and three patterns:

```lisp
(pcm1 :len 16 :voice [kick hat snare hat] :vel [15 9 12 9] c c c c c c c c)  ; the kit and its accents
(fm4 :len 16 :pan [left right] :tl1 [30 45] c e g e c e g e)                  ; side to side, bright and dull
```

A loop's body is written once, so `(x 4 …)` plays the first pass's values
four times and says so (`W_LOOP_BAKES`) — but a vector that comes round
whole each pass, like the accent above over four notes, plays as written.

**A line from a curve.** A curve a `let` names starts where the `let` is, and
a `(note …)` inside reads it at its own time — the curve is the melody's
contour:

```lisp
(sqr1 :len 16 :snap major
  (let [line (sin 0..12 :len 1/1)]
    (for [i 0..15] (note (round (+ 72 line))))))   ; up and back down over a bar, in C major
```

**Random, then chosen.** A `noise` where a number goes is one draw, and the
same score always draws the same — randomness as a way to compose, not a
different song each play. `:seed` picks the roll: on a track it holds the
phrase after it whatever is written before, and `(def-score :seed N)` rolls
the whole score again. `brown` walks rather than jumps:

```lisp
(sqr2 :len 16 :seed 7 :snap minor-pentatonic
  (for [i 0..15] (note (+ 72 (noise 0..12)))))           ; sixteen draws in C minor pentatonic, held by seed 7
(sqr3 :len 16 :vel (noise 10..15)                        ; a hand's unevenness, one draw a note
  (let [walk (brown -7..7 :len 2/1 :seed 3)]
    (for [i 0..15] (note (round (+ 60 walk))))))          ; a melody that wanders
```

Listen, change the seed, keep the one you like.

**A riff that moves each pass, at run time.** A value of the score's own
(`def-val`, §18b) changes while the song plays, so one bar of data can climb
through a progression without being written out — and a game can write the
same slot:

```lisp
(def-val root 0)
(def riff c e g > c < b g e d)
(fm1 :len 8 #top :pitch $root riff :root+ 500 (go top 4))  ; up a fourth each pass
```

**Echoes that change.** A `(delay …)` tap can move its pitch (`:semi+`),
its length (`:gate*`) and its pan (`:pan`) as well as its level, each read
the way `:vel+` is; and a voice whose modulator takes the velocity
(`:vel1`–`:vel4`, language.md §6) returns duller as each tap returns quieter:

```lisp
(fm1 :len 16 (delay :vel+ [-2 -4 -6] :semi+ [4 7 11] :time 16) c _ _ _ _ _ _ _)     ; one note returns as a maj7
(fm2 :len 16 (delay 4 :vel+ -2 :pan [right left right left] :time 16) g _ _ _ _ _ _ _) ; ping-pong
```

---

## 8. FM Voice Definitions

An FM voice is a `def-fm`: a keyword map of the YM2612 algorithm/operator
parameters. The quickest way is to extend the built-in neutral patch `init-fm`
— name it first — and override only what you need:

```lisp
(def-fm brass init-fm
  :alg 7
  :tl1 20 :tl2 30 :tl3 25 :tl4 0)

; use by bare identifier:
(fm1 :oct 4 :len 8
  brass
  c e g e)
```

`init-fm` (ALG 7, full envelope, TL 0 on all operators) is always available as
a base, and any voice of yours can be one too. You can also write a full patch
from scratch — every operator's `:ar`/`:dr`/`:sr`/`:rr`/`:sl`/`:tl`/`:ks`/`:ml`/`:dt`
plus `:alg`/`:fb`/`:ams`/`:fms`; unset params are not emitted, so start from a
full patch or extend one. See
`docs/language.md` §9 for the full parameter list.

### Velocity that changes the timbre

`:vel` normally moves only the carriers, so a softer note is quieter but the
same colour. `:vel1`–`:vel4` give an operator its own share of the velocity,
from 0 to 15 (all of it). On a modulator it makes a soft note darker as well as
quieter, the way a struck instrument behaves:

```lisp
(def-fm keys init-fm :alg 4 :fb 5
  :tl1 28 :vel1 8          ; op1 modulates op2: half the velocity
  :tl2 0
  :tl3 32 :tl4 0)

(fm1 keys :len 8 :vel 15 c :vel 9 e :vel 4 g e)
```

Unset, a carrier takes all of it and a modulator none, so existing voices
sound as before. A carrier below 1 narrows the voice's dynamic range. `:vol`
and `:master` never reach a modulator, so a fade keeps the timbre. The FM
panel's VEL row sets it per operator (language.md §6).

---

## 9. Macro Basics (`(macro ...)`)

Macros are KEY-ON scoped per NOTE_ON.

### Single-target def

```lisp
(def pluck (macro :vel [15 12 8 4 0]))
```

### Multi-target def

```lisp
(def synth-env (macro
  :vel   [15 12 8 4 0]
  :pitch (linear :from 0 :to -1200 :len 8)))
```

### Use-site forms

```lisp
(def pluck (macro :vel [15 12 8 4 0]))

(fm1 pluck c)                              ; bare name — applies the macro def
(fm1 (macro :vel [15 10 5 0]) c)           ; inline anonymous macro
(fm1 (macro pluck :pan [left center right]) c)  ; mix named + inline
```

If the same target appears multiple times, last one wins.

### Relative macros (`+` / `*`)

A macro target may take a trailing operator to combine its values with a base
instead of replacing it.

**`*` multiplies** (ratios, typically `0`–`1`; `effective = value × base`).
Supported on `:vel`, whose base is the note's `:vel` — resolved per note, so the
def tracks per-note `:vel` changes:

```lisp
(fm1 :vel 12 (macro :vel* [1 0.5 0]) c)   ; peaks at 12, then 6, then 0
```

**`+` adds.** On `:vel` it offsets by the note's vel (baked per note-on). On the
offset targets `:pitch` / `:semi` it is **additive over the channel's live pitch
offset** — each frame writes `note + (offset + macro sample)`. So one shared
vibrato macro plus a per-voice static `:pitch` detune makes a chorus:

```lisp
(def vib (macro :pitch+ (sin :from -40 :to 40 :len 8 :wait 4)))

(fm1 :oct 5          vib c e g)    ; wobble centered at 0
(fm2 :oct 5 :pitch 8 vib c e g)   ; centered at +8c → detuned against fm1
```

Plain `:pitch` / `:semi` (no `+`) **override** the offset instead. `*` on an
offset target (e.g. `:pitch*`) has no base to scale and is a compile error
(`E_MACRO_OP_NO_BASE`).

---

## 10. Multi-stage Macro and `wait key-off`

Multi-stage uses a vector of curve/wait stages and runs sequentially for one target.

```lisp
(def adsr-curve (macro :vel [
  (linear :from 0  :to 15 :len 4)
  (wait key-off)
  (linear :from 15 :to 0  :len 4)
]))
```

Behavior:

- Triggered at KEY-ON
- First stage runs attack
- `(wait key-off)` holds value until KEY-OFF
- After KEY-OFF, following stage runs release

`(wait token)` waits by length token (same forms as `:len`).

### Cycling sustain (looping stage)

A **looping** curve stage runs until KEY-OFF instead of for a fixed `:len`,
giving a modulated sustain (LFO). Loop-wave curves (`sin` `triangle` `square`
`saw` `ramp`) loop by default; any other curve loops with **`:mode loop`**
(and `:mode shot` plays a loop wave once):

```lisp
(def organ (macro :vel [
  (ease-in :from 0 :to 15 :len 2)         ; attack
  (sin :from 13 :to 15 :len 4)            ; vibrato sustain — loops until key-off
  (ease-out :from 15 :to 0 :len 6)        ; release
]))
```

With nothing after it, a loop on a level (`:vel`, `:vol`) ends at KEY-OFF;
on a pitch or timbre word it runs on, through the release and a rest, to the
track's next note — so a vibrato keeps going while the note dies away. End it
with `(wait key-off)` to stop it there:

```lisp
(fm1 (macro :pitch (triangle -30..30 :len 1/16)) :gate-cut 1/8 c4 e4)          ; vibrato through the release
(fm1 (macro :pitch [(triangle -30..30 :len 1/16) (wait key-off)]) c4 e4)   ; still at key-off
```

`:mode loop` makes a non-loop curve cycle, e.g.
`(ease-out :from 15 :to 0 :len 4 :mode loop)` as a pulsing sustain stage.

### Numbers and curves in one vector

A vector can mix plain values with stages: a number is one `:step`, a curve
runs for its `:len`. A flat run is a curve from a value to itself — combined
with `:step` it fires once per step, e.g. to retrigger for a fixed span after
key-off without listing repeats (see §12):

```lisp
(def swell (macro :vel [15 12 (linear 12..0 :len 8f)]))   ; two steps, then a fade
(def tail (macro :step 16 :keyon [(wait key-off) (linear 1..1 :len 8)]))

(fm1 tail :len 4 c)   ; fire every :step across :len 8 after key-off
```

---

## 11. Curve and Step Value Domains

### `:pan`

Accepted values:

- Symbolic: `left` = `-1`, `center` = `0`, `right` = `+1`
- Numeric: `-1`, `0`, `1` are also valid directly

Curve/function outputs are snapped to `-1 / 0 / +1`.

### `:mode` (noise)

Accepted symbolic values:

- `white0`-`white3`
- `periodic0`-`periodic3`

Default: `white0`. Curve/function outputs are snapped to integer `0..7`.
Inline `:mode white2` sets the mode as persistent channel state — it holds
across notes until the next `:mode`. A `:mode` macro (see §14) steps it
through its note, and its last step stays the channel's mode.

---

## 12. Step Macros (`:semi`, `:keyon`, `:step`)

Step-vector macro targets for arpeggios, drum rolls, and per-note echo tails.

### `:semi` — semitone arpeggio

Discrete semitone offsets (the counterpart to `:pitch`, which is continuous
cents). On a sustained voice this is a classic arpeggio. `#sus` marks the loop
point.

```lisp
(fm1 (macro :step 1/16  :semi [#sus 0 4 7])  c)   ; c–e–g, looping
```

### `:snap` — stay in a scale

`:snap` gives the channel a scale (its pitch classes, 0 = C), and every pitch
it writes from then on — the notes, a `:semi` arp's steps, a transposition —
snaps down onto it; cents (vibrato, glide) ride the snapped note. So a
chromatic arp becomes a scale run, and the same line changes mode when the
mask changes — from a `$slot` the game writes, if you like (§18b).

```lisp
(def major [0 2 4 5 7 9 11])
(fm1 :snap major (macro :step 1/16 :semi [#sus 0 1 2 3 4 5 6 7]) c1)  ; c d e f g a b c
(fm1 :snap none c+)                                                   ; off again
```

### `:keyon` — retrigger gate

Sampled once per `:step`; a value `>= 0.5` fires a key-on retrigger (re-attacks
the envelope). Accepts `0`/`1` step lists, a scalar, or a curve/stochastic
signal.

- `:keyon 1` — retrigger every step (drum roll)
- `:keyon [0 #rel 1 1 1]` — retrigger only in the release section (after KEY-OFF)

`:keyon` honors `#rel`: steps before `#rel` loop until the gate (a roll that
stops at KEY-OFF); steps after `#rel` fire after KEY-OFF (a 1-channel echo
tail). While a `:keyon` macro is active it owns the channel keying — the note
keys off after the last retrigger.

```lisp
(fm1 (macro :step 32 :keyon 1)  c)   ; drum roll
```

### `:step` — sampling clock

`:step token` lives inside the `(macro ...)` form and sets the **sampling
interval**. It is **position-free**: one `:step` applies to every target in that
macro, wherever you write it. Default `1f` (one 60 Hz frame). A macro takes at
most one `:step` (a second is `E_MACRO_STEP_DUP`); for two different rates, use
two `(macro …)` forms — they compose.

It applies to every macro form: a **step vector** advances one step per `:step`;
a **curve** is sampled-and-held every `:step` (so a coarse step turns a smooth
curve into a stepped / sample-and-hold one — e.g. `:step 8 :tl1 (sin …)` is a
1/8 stepped LFO; the default `1f` keeps curves smooth). A curve-form `:keyon` is
just a curve sampled at `:step`, so `:keyon (square …) :step 16` gates
retriggers on the 1/16 grid.

```lisp
(fm1 (macro :step 1/16 :semi [#sus 0 4 7])   ; arp on the 1/16 grid
     (macro :step 1/8  :keyon [0 #rel 1 1 1])  ; echo tail on the 1/8 grid
     c)
```

### Echo-tail preset (1-channel delay on one note)

```lisp
(def echo-tail (macro :step 1/8  :keyon [0 #rel 1 1 1]
                                 :vel   [15 #rel 10 5 0]))

(fm1 echo-tail :len 8  c _ _ _)
```

After KEY-OFF the note retriggers three times at 1/8 spacing, decaying via the
phase-locked `:vel` release. (`:vel` floors at ~-30 dB; for a tail that fades to
true silence, automate `:tl` to 127 instead — see §5.) For a long tail, replace
the `1 1 1 …` list with `[(wait key-off) (linear 1..1 :len N)]` — it fires once per
`:step` across `:len` without counting taps (see §10).

Clear a macro with `none`: `(macro :semi none)`, or `(macro none)` clears all.

---

## 13. Track Delay (`(delay ...)`)

`(delay ...)` echoes the **written notes** at compile time — a whole phrase
repeats, shifted and decayed. (Distinct from `:keyon`, which retriggers a single
note.) Taps are **relative** to each note's own value: an echo follows whatever
velocity that note carries.

```text
(delay N :vel+ step :time T)      ; N taps, each `step` further (tap k = vel + k·step)
(delay N :vel* ratio :time T)     ; N taps, each × ratio (tap k = vel · ratio^k)
(delay :vel+ [d1 d2 …] :time T)   ; the taps themselves, each relative to the note
(delay :vel* (curve …) :time T)   ; an envelope: its :len ÷ T taps
```

- `:vel+` adds, `:vel*` multiplies — the value after it is what each tap
  changes, as everywhere else (§7.0 of the reference).
- `:time T` — tap spacing (length token).

`(delay ...)` is **sticky** track state that applies to following notes;
`(delay none)` clears it, `(delay :vel none)` clears one target. Delay is an
**overlay** that fills gaps — it does **not** lengthen the phrase.

```lisp
(fm1 (delay 3 :vel+ -4 :time 1/8)
  c e g e)
```

plays the phrase plus three decaying repeats (−4 vel each tap), spaced an eighth
apart. The same taps written out: `(delay :vel+ [-4 -8 -12] :time 1/8)`.

```lisp
(fm1 (delay 3 :vel+ -1 :time 4t)  c e g e)   ; 3 echoes, −1 vel each, spaced 4t
(fm1 :len 16 (delay :vel* (linear 0.8..0 :len 4) :time 16)  c _ _ _ _)  ; ratio fade
```

The channel is monophonic: written notes take priority. A tap that would start
while a written note sounds is dropped; one that starts in a gap is cut short
at the next written note, and a newer tap cuts an older one. So the dry note's
`:gate` decides where the taps get in — a dotted-eighth delay on quarter notes
needs the quarters released at the dotted eighth:

```lisp
(fm1 (delay 3 :vel+ -4 :time 8.)  :len 4 :gate 8. c _ g _ e _ d _)
```

For true overlapping delay, `def` the phrase and replay it on another channel.

### `(echo ...)` — phrase-lengthening replay

`(echo ...)` is an inline note-replay that **lengthens** the phrase: its taps
occupy real time, so later notes shift back. This is the opposite of `(delay
...)`, which overlays into gaps without lengthening. `(echo ...)` is relative and
**one-shot** at its position (not sticky). It is how the mucom88 import writes
`\=`; for an echo effect in your own score, write `(delay ...)`.

```text
(echo N :vel+ step [:back B])      ; N taps as long as the last note, each `step` further
(echo N :vel* ratio [:back B])
(echo :vel+ [d1 d2 …] [:back B])   ; the taps themselves
(echo :vel* (curve …) [:back B])   ; an envelope: its :len ÷ the last note's length taps
```

- The value reads as in `(delay …)`; the taps are spaced by the last
  note's length.
- `:back B` — replay the single note B positions back (`B=1` = the last note,
  the default).

```lisp
(fm1 c (echo 3 :vel+ -1))         ; last note replayed at vel−1, −2, −3 (decaying trail)
(fm1 c (echo 3 :vel* 0.7))        ; ×0.7, ×0.49, ×0.343
(fm1 c e (echo 1 :vel+ -4 :back 2))  ; replay the note 2 back (c) once at vel−4
(fm1 c (echo :vel+ [-1 -4 -8]))    ; three taps, written out
```

### Echoes inherit articulation

Delay echoes carry the source's per-note macros (`:keyon`, `:semi`, …), so a
phrase with a 1-channel `:keyon` tail repeats with that tail.

```lisp
(def echo-tail (macro :step 16 :vel [15 #rel 10 5 0] :keyon [0 #rel 1 1 1]))

(fm1 echo-tail (delay 4 :vel+ -3 :time 4)
  :len 16 c _ _ _ :len 4 _ _ _)
```

Each phrase repeat retriggers like the source; its vel tail rides the note's
velocity, lowered by the delay's per-tap step.

---

## 14. Noise Authoring (`noise` channel)

```lisp
(def perc-buzz (macro :mode [white0 #sus periodic3]))
(def hh-env (macro :vel [15 9 4 0]))

(noise :len 8 (macro perc-buzz hh-env)
  c c c c)
```

- The channel starts in `white0`; inline `:mode` sets the persistent mode
  (see §11), and a `:mode` macro writes `NOISE_MODE` for per-frame timbre
  motion, its last step staying the channel's mode

---

## 14b. The Buzz: the SSG's Hardware Envelope

The AY-3-8910 and the YM2608's SSG (`msx`, `pc88`, `fc`'s 5B) have one
hardware envelope the three channels share: a saw or a triangle the chip
runs on its own, as fast as a note. Put a channel on it and its level *is*
that wave — the buzz of chiptune bass. (The language's whole of it is
`docs/language.md` §19.)

```lisp
(def-score :target msx)
(sqr1 :env 8 :env-rate note :mode env :oct 2 :len 8   ; a saw buzzer bass
  c c g g a a g _)
```

- **`:env 0–15`** puts the channel on the envelope, the number its shape:
  `8` and `12` the saws (down, up), `10` and `14` the triangles, `0`/`9` a
  one-shot decay. `:env none` gives the channel its own level back. A key-on
  starts the envelope over.
- **`:env-rate note`** runs the envelope at the note's pitch, so it plays
  the tune; **`:env-semi -12`** puts it an octave under the tone. A rate in
  Hz (`:env-rate 40`) holds it still while the notes move.
- **`:mode env`** turns the tone and the noise off: the envelope alone, the
  buzzer. **`:mode tone`** keeps the square on top, gated by the envelope —
  and **`:env-detune 1`**, one register step off, makes the two drift against
  each other: the classic slowly beating bass.

```lisp
(sqr1 :env 8 :env-rate note :env-detune 1 :mode tone :oct 2 :len 2 c g)  ; beating
```

### A frame of envelope

The envelope does not have to last the note. A `(macro :env [...])` puts it
on or takes it off a frame at a time — the old trackers' favourite tricks:

```lisp
(def pluck (macro :env [10 none] :vol [31 28 25 22 19 16 13 10 0])) ; one frame of triangle: a bright attack
(def buzz  (macro :mode [#sus noise tone tone tone tone tone]       ; a click of noise, then the saw buzz,
                  :env  [#sus none 12 12 12 12 12]))                ; over and over
(sqr1 pluck :env-rate note :env-semi -12 :oct 4 :len 8 c e g e)
(sqr2 buzz  :env-rate note :env-semi -12 :oct 2 :len 4 c c g g)
```

- A step writes the shape only when the chip is running another one — that
  starts the envelope over. A step back onto the shape already running
  **rides** it, so the `buzz` loop above keeps one continuous saw under its
  noise clicks. Change the shape (`[8 10]`) to restart it mid-note.
- The envelope is the chip's one: a shape or a rate another channel writes
  is everyone's, and a key-on on the envelope restarts it for all of them.
  Two buzzers at once share their rate — the later write wins.
- A Furnace AY song opens with its instruments' envelope macros as these
  `:env` steps (§23).

---

## 15. Gate and Hold Notes

The gate family controls how long the note sounds within its slot. The
operation is chosen by the keyword so the argument is never ambiguous:

```lisp
(fm1 :len 8 :gate  24t  c d e f)  ; absolute: KEY-OFF 24 ticks into each slot
(fm1 :len 8 :gate-ratio 0.5  c d e f)  ; ratio:    KEY-OFF at 50% of each slot
(fm1 :len 8 :gate-cut 2t   c d e f)  ; minus:    KEY-OFF 2 ticks before each slot ends
```

> **Every note attacks; `~` is how you join them.** A note at full gate sounds
> for its whole slot and still keys off at the very end, so the note after it
> attacks. You never need a cut just to hear the repeats:
>
> ```lisp
> (fm1 :len 16 c c c c)     ; four distinct attacks
> (fm1 :len 16 c ~ c ~ c c) ; one attack held over three slots, then a new one
> ```
>
> The gate family is for articulation — how *short* a note is inside its slot —
> not for separating notes. Joining them is `~` (§3): a tie at the same pitch,
> a slur at a different one.
>
> This matters on FM, where the key-off → key-on transition *is* the attack: a
> note that ran into the next without one would swallow it. PSG re-asserts its
> attenuation and PCM restarts its sample on every note, so those attack either
> way; `~` is what holds them over. The one exception is a hold, `:gate 0`
> (below): the channel stays keyed, so on FM the next note moves the pitch
> without a new attack.

### `:gate 0` — hold, timeline advances

`:gate 0` fires KEY-ON and holds until the runtime keys it off (a host
call, or Tools ▸ Release Holds in Live), while the timeline still advances by
`:len`. Use this when the channel needs to stay in sync with others while
holding a note. A rest or the track's end still ends the hold, and on FM the
notes after it move the pitch without a new attack (`:gate 0 c e g` sounds like
`c ~ e ~ g`).

```lisp
(fm1 :len 4 :gate 0
  c ~ c ~ c ~ c)   ; KEY-ON on beat 1, held across 4 beats, KEY-OFF via runtime
```

### `:len 0` — hold, the track waits

`:len 0` fires KEY-ON, holds indefinitely, and **stops the track** there: what follows waits for the key-off, then plays on from that moment. Useful for a held note with a release macro, or a charge-up whose release shot follows it:

```lisp
(sqr1 :len 0 (macro :vel [15 #sus 14 13 #rel 8 4 0])
  c)
(fm1 :len 0 c :len 8 > c)   ; c holds; the key-off lets it go and > c plays
```

In both cases the key-off is the game's (`MMLisp_keyOff`); in MMLisp Live it is Tools > Release Holds.

---

## 16. Track Append by Channel Name

Repeating the same channel form appends events and keeps sticky state.

```lisp
(fm1
  c e g e)
(fm1
  f g a g)
```

---

## 16b. Layering with `:prio`

By default, repeated forms of a channel **append** (§16). To instead **layer**
two forms on the same channel at the same time, give them different `:prio`
values.

- `:prio N` — unsigned integer, **lower number = higher priority**. Default `8`.
- **Same `:prio` → append** (one timeline; the §16 behaviour).
- **Different `:prio` → layer** as parallel timelines on the one physical
  channel. The channel is monophonic, so collisions are resolved by priority:
  the higher-priority (lower-number) note sounds, and the lower-priority part
  fills the gaps it leaves.
- Resolution is **preemptive**: a higher-priority note that begins while a
  lower-priority note is sounding cuts it off (the lower note is simply
  silenced at that point — no release tail).

```lisp
(fm1 :prio 1  :len 4   c _ _ g _ _)   ; sparse lead — always sounds
(fm1 :prio 5  :len 16  e e e e e e e e e e e e)  ; filler — yields to the lead
```

The whole thing is resolved at compile time into a single event stream, so the
player and driver still see one track per channel. A counted loop on a layer
is written out before the layers merge, so it plays as written. The channel
has one song loop: any layers may carry it, but they must start and end it on
the same ticks (`E_PRIO_LAYER_LOOP` otherwise), and notes past its end never
play.

---

## 17. FM3 CSM Mode

In CSM, Timer A re-keys FM3 at an audio rate: the rate is the pitch you hear,
and where the four operators ring is the formant.

```lisp
(fm3-csm :csm-rate 110
  c _ c _)
```

- `fm3-csm` puts FM3 in CSM mode; its notes set the formant (each operator
  rings at the note times its own `:ml`).
- `:csm-rate N` sets the Timer A frequency, `:csm-rate (curve ...)` sweeps
  it; an `fm3-csm-rate` track writes the rate as notes instead.

A formant per operator — a vowel, a vocoder voice — is the same channel with
the operators as tracks: a note-less `(fm3-csm voice)` holds the patch,
`fm3-1`–`fm3-4` each put one operator at a frequency and a level, and the
`fm3-csm-rate` track sings. The buzz plays while that track plays; a rest on it
is a breath.

```lisp
(def-fm vowel init-fm :alg 7 :rr1 15 :rr2 15 :rr3 15 :rr4 15)
(fm3-csm vowel)
(fm3-1 :oct 5 :len 2 c+ ~ c+)        ; F1 ≈ 550 Hz
(fm3-2 :oct 6 :len 2 f+ (macro :vol [31 28 24 20]) a)   ; F2 moves: "ah" to "eh"
(fm3-3 :oct 7 :len 1 d+ :vol 20)     ; F3, softer
(fm3-csm-rate :oct 2 :len 4 g g _ a)
```

---

## 18. Tempo Sweeps

`:tempo` is written inline in a track body and accepts a curve form for
smooth changes:

```lisp
(fm1 :tempo 120 :len 4
  c e
  :tempo (linear :from 120 :to 180 :len 8)
  g c)
```

- `:tempo N` changes tempo immediately (`TEMPO_SET`).
- `:tempo (linear :from N :to M :len L)` emits `TEMPO_SWEEP` — any curve name
  works (`ease-out`, `sin`, …; there is no curve literally named `curve`).
- Tempo is global: all tracks follow the change.

---

## 18b. Dynamic Parameters (`def-val` / `$name`)

Declare a runtime value with `(def-val ...)` and reference it with `$name`
anywhere a runtime parameter takes a value. The live app renders a **Dynamic
Parameters** slider for each one — drag it while the score plays, standing
in for the game — and marked `:public` it is also an input the game writes.
The slider shows the slot as the score plays it, from its init, and follows
the score's own writes of it (§22, *The panel's sliders and knobs*).

```lisp
(def-val cutoff 30 0..127 :public)
(def-val depth 20 0..60 :public)

(fm1 :tl1 $cutoff                              ; absolute from the slot
     :tl2+ $cutoff                             ; relative to the slot
     (macro :pitch (sin :from -40 :to $depth)) ; dynamic LFO depth
     c e g e)
```

A slot can also be a scale: `(def-val scale 2741 0..4095 :public)` and
`:snap $scale` (§12) — the game writes the mask, and the melody changes mode.

- `:from` / `:to` set the slider's endpoints (either direction); the
  positional value is the initial setting.
- `$time` is built in: elapsed frames since playback started (60 a second; 50 on PAL).

**The score's own values.** Without `:public` a `def-val` is a variable of
the score: nothing the game sees (its slider is still there, so you can nudge
it by hand — a hand's write ends the score's sweep of it, as the game's
would). The score writes it like any
parameter — `:name 12`, `:name+ -4`, `:name (linear 0..40 :len 8)` — from any
track, and every track reads it. One sweep can then turn a knob across the
whole song, wherever it is read:

```lisp
(def-val open 16)                                    ; 16 = dark
(fm1 :open (linear 16..0 :len 8/1) :len 1 (x 8 _))   ; eight bars to open up
(fm2 :len 8 (x 64 :tl2 (+ 20 $open) c e g e))        ; read at each write
```

**Expressions over slots.** A `$name` can sit inside an arithmetic expression;
it is evaluated at the event, so the write tracks the slot live:

```lisp
(fm1 :tl1 (+ 20 (* $tension 0.2))   ; the level follows tension every write
     c e g e)
```

**When each read happens (sampling tiers).** The same `$name` differs only in
*when* it is read:

- **event** — `:tl1 (+ $a 5)` reads at the directive (game writes → next write follows).
- **note-on** — a sweep's `:from`/`:to` read when the sweep fires, so a later
  note swells to a new target:  `:vol (linear :from $lo :to $hi :len 60f)`.
- **frame** — a **scaled macro** `(* <LFO> $slot)` reads every frame, so the
  slot is a live **depth knob**:

```lisp
(def-val depth 128 0..255)                       ; 0 = off, 255 ≈ full
(fm1 (macro :pitch (* (sin -40..40 :len 8f) $depth)) c e g)  ; live vibrato depth
(fm2 (macro :tl1  (* (triangle 0..40 :len 8f) $depth)) c e g)  ; live tremolo
```

Curve `:from`/`:to`/`:rate`/`:len` also accept a bare `$name`, read once per
note-on. (On the driver, inline-sweep endpoints are slot-fed; slot-fed
macro-curve params and a sweep's `:len` bake to the slot's initial value.)

See `docs/language.md` §7 (expressions, scaled macro) and §8 (`:step`, `:unit`,
the IR mapping).

---

## 19. PCM Samples

Samples are defined with `(def-pcm name …)`, then named in a `pcm1` / `pcm2` / `pcm3` body — before the notes, and again wherever the sound changes — as a voice is on FM.

```lisp
(def-score :pcm-voices 2)
(def-pcm kick :file "sounds/kick.wav")
(def-pcm snare :file "sounds/snare.wav" :rate 11025)

(pcm1 kick :tempo 120  :len 4  c _ c _)
(pcm2 snare :len 4  _ c _ c)
```

- `:file` is required.
- `:rate` overrides the C4 playback rate.
- Stereo WAV files are downmixed to mono at compile time.
- WAV data is converted to 8-bit signed PCM at compile time.

**Decide how many voices you need first.** `(def-score :pcm-voices N)` is a whole-song
choice, and it buys quality: one voice plays at 14.4 kHz, two at 10.1 kHz,
three at 6.7 kHz. Leave it out and it is the highest `pcmN` track you wrote,
so an idle third track costs the other two their bandwidth. The samples all
share the available sample storage, and every note you play a sample at is
baked separately. Single-bank profiles hold about 2.3 seconds at one voice or
4.9 seconds at three. NTSC and PAL songs with up to three voices automatically expand
to [multi-bank PCM](pcm-multibank.md) when needed, at about 10.1/10.0 kHz for one or two voices and 6.65/6.59 kHz for three (NTSC/PAL). This expands
total storage; an individual baked sample must still fit within 32,512 bytes.

**Make it loud before it is baked.** An 8-bit sample next to FM tends to sound
thin; `:fx` processes it at compile time, in the order written, at no cost
to the driver (language.md §16):

```lisp
(def-pcm snare :file "sounds/snare.wav"
  :fx [(comp :threshold -30 :ratio 8)   ; squeeze the body up to the peak
           (normalize)                        ; put the peak back at full scale
           (fade :len 60ms :curve ease-out-expo)])  ; shorten the tail
```

`comp` alone only takes level off — end the chain with `(normalize)` (or push
with `gain` and cap with `(limit)`) to turn it into loudness. `(normalize)` on
its own scales a quiet file to full scale, `(crush 4)` is the lo-fi
step, `(hpf 100)` / `(lpf 3000)` cut the lows or highs, `(drive 12)`
saturates, and `(fade …)` cuts the sample where it ends — which also frees bank
space. A whole kit takes one chain on its import, and one sound a variant of
its own:

```lisp
(import "presets/tr808/set.mmlisp" :fx [(gain 12) (limit)])
(def-pcm snare-hot snare :fx [(fade :len 60ms)])
```

**Put the cursor on a sample def to play it from the keyboard**, as with an FM
voice: each key bakes that def at that note, effects included, and plays it on
the driver's engine; the next Play or Build puts the song's bank back. While
the song plays, the engine is the song's, so the key — and Library's ▶, and
the completion list — plays the same baked bytes on a player of its own beside
it: you can play along. That player
follows the key's velocity smoothly rather than in the driver's 6 dB steps.

Two things a PCM voice cannot do: **bend** (a note picks a pre-baked blob, so
`:pitch`, `:semi`, `(glide …)` and a pitch vibrato are errors on a pcm track)
and **fade smoothly** (the level ladder is 6 dB a step). Put a fade on FM or
PSG when it has to be smooth.

A note plays between four points of its sample, the way a sampler does:

```
:pcm-start ── :loop-start ════ :loop-end ── :pcm-end
```

The **range** (`:pcm-start`, `:pcm-end`, `:pcm-len`) is what a note plays: a
`shot` plays it once — the tail of a crash, one word of a phrase. The **loop**
(`:loop-start`, `:loop-end`, `:loop-len`) sits inside it: `:mode loop` plays
from the range's start, repeats the loop while the note is held, and after the
note-off runs on to the range's end — attack, sustain, release. Leave the loop
out and it is the whole range. All six take lengths — `300ms`, `16`, `6t` — on
the sample def and on the track, and on the track they also take curves. On a
track they hold for the notes that follow, like any track parameter — and so
does `:mode loop`, until a `:mode shot`. A shot plays on through its gate;
**`:mode gate`** plays the range once and is cut at the gate, so `:gate` is
how long it sounds — a hi-hat closed short and opened long on one channel.

One thing it can do that nothing else on this machine does: **move its loop
while the note sounds**:

```lisp
(pcm1 pad :mode loop :len 1
  :loop-len 16                                   c   ; a 16th-note loop
  :loop-len (linear :from 100ms :to 2ms :len 2)  c)  ; tightened to a buzz
```

The points round to 16 bytes (1.11 ms at one voice), which is also the shortest
loop there is — so this is a rhythmic device, not a way to play pitches.
language.md §16 has the rest.

**What you hear in the editor is the driver.** The preview bakes the samples
exactly as an export does and plays them through the driver's own engine: 8-bit,
at the rate your `pcm-voices` picks, with the same 6 dB level steps and the
same loop rounding. A sample that sounds dull or stepped in the editor will
sound that way on the Mega Drive, and the other way round.

**Drag a `.wav` onto the live editor** (or pick it with `File > Import >
Instruments…`) and its `def` is written for you at the cursor. Drag it out of the folder you opened with `File > Open Folder…` and the
`:file` path is the right relative one; drag it from anywhere else and the def
gets the bare file name — it plays straight away from memory, but only survives
a reload once the wav actually sits next to the score.

---

## 20. Stochastic Curves

The curve system includes `noise`, `pink`, `perlin`, and `brown`. Their home
is a **macro**: it bakes their values into the table the driver plays, and
restarts at each key-on, so the movement lives inside each note — a long note
wanders furthest. An inline sweep (`:tl1 (brown 0..40 :len 2)`, `:tempo`,
`:csm-rate`) takes them too and runs on across the notes, on MMLispDRV as in
the preview: the export samples the curve into a table the driver reads.

They are **deterministic** — the same source always bakes the same sequence.
Add `:seed N` to pick a different (statistically independent) sequence; the
default seed is fixed, so a seedless curve is stable across builds. `:seed`
costs nothing at runtime (the values are baked at compile time).

```lisp
(fm1 (macro :tl1 (noise :from 8 :to 0 :len 8f))          ; one fixed sequence
     (macro :tl2 (noise :from 8 :to 0 :len 8f :seed 42)) ; a different one
     c e g)
```

---

## 21. Example

```lisp
(def-fm fm-init :alg 0 :fb 0 :ams 0 :fms 0
  :ar1 31 :dr1 0 :sr1 0 :rr1 15 :sl1 0 :tl1 127 :ks1 0 :ml1 0 :dt1 0
  :ar2 31 :dr2 0 :sr2 0 :rr2 15 :sl2 0 :tl2 127 :ks2 0 :ml2 0 :dt2 0
  :ar3 31 :dr3 0 :sr3 0 :rr3 15 :sl3 0 :tl3 127 :ks3 0 :ml3 0 :dt3 0
  :ar4 31 :dr4 0 :sr4 0 :rr4 15 :sl4 0 :tl4 127 :ks4 0 :ml4 0 :dt4 0)

(def-fm brass fm-init
  :alg 7
  :tl1 20 :tl2 30 :tl3 25 :tl4 0)

(def phrase c e g e)
(def env (macro
  :vel [15 12 8 4 0]
  :pan [#sus left center right center]))

(fm1
  brass
  env
  phrase
  (x 2 phrase))

(noise
  c _ c _)
```

---

## 22. Editing values in the live app

Every adjustable value in the source can be nudged in place — no retyping. This
covers keyword numbers (`:vel 12`, `:tl1 45`, `:pitch -40`, `:oct 4`), every
note-length form (`8`, `8.`, `16t`, `16f`, `3/4`), note names (`c`, `c+`), the
note + length compound (`c4`, `e8.` — the note and the length edit separately),
and the `v±` / `o±` shifts. A voice or sample name a track plays is a token
too: long-pressing it opens the name list (Completions, below) on it.

Hover a value to confirm it is editable: the whole token gets a dotted underline
and a hint shows its range. Three ways to change it:

- **Long-press** the token (works with mouse and touch) to open a popup — a
  slider + `−`/`+` steppers for a bounded number, or a one-octave piano for a
  note (tap a key to audition and set it, staying in the current octave). The
  popup stays open until you dismiss it (click away or `Esc`). On a voice or
  sample name it opens the name list instead, starting at that name: `↓` / `↑`
  step through its neighbours in the set, sounding each, and the pick replaces
  the name.
- **Alt-drag** the token up/down to scrub it — up raises, down lowers, like a
  slider (hold `Shift` for a coarse step). Desktop only; the pointer turns into
  a resize cursor.
- **`Cmd/Ctrl+Shift+.`** / **`Cmd/Ctrl+Shift+,`** nudge the value under the
  cursor up / down (the `>` / `<` keys, matching MML's octave shifts); add
  `Alt` for a coarse step.

While the score is playing, an edit hot-swaps at the next bar so you hear it
immediately; stopped, changes apply on the next **Build**. Tap a bar marker `|`
for its bar number and tick count (§4).

### Following the playback

`MMLisp > Follow Playback` keeps the highlighted notes in view while the score
plays. The view stays put as long as they sit comfortably inside the editor —
a looping pattern never moves it — and glides once one drifts toward the edge,
turning the page so the notes land near the top. When the tracks are too far
apart to show at once, it goes where the music is busiest — the biggest group
of highlights that fits, the lowest track first — but leaves what is on screen
only for a clearly bigger group, and not again for a few seconds after a
turn. Scrolling, clicking or typing in the editor hands the view back to you
for a few seconds.

### The piano roll

`MMLisp > View` turns the score's three views on and off, each on its own:
**Source** (the text and its line numbers), **Piano Roll** (a pane under the
editor; drag the line between them to size it) and **Oscilloscope** (each
channel's waveform behind the text; a PCM track shows its own voice, not the
DAC's mix — under MMLispDRV, which streams the DAC itself, their sum;
channels that sound as one, the fm3 parts or the MIDI drums, share a pane). With
Source off the oscilloscope fills the editor's place; with both off the piano
roll takes the whole column — a view for listening, or for a phone. While a
phone's or tablet's on-screen keyboard is up, the piano roll steps aside and
gives its height to the text. In the piano roll, every pitched channel shares
one pitch axis, with the keys down the left, so what the tracks play at one
moment — the chord, the spacing, a clash — reads at a glance; noise and PCM
tracks, and each sound of a ROM rhythm (`kick`, `snare` …), are rows of onset
marks underneath. Many rows (x68k's `pcm1`–`pcm8`, pc88's rhythm) grow thinner
rather than crowd out the pitches — together they take at most a third of the
pane — and once too thin to name, only the focus's row is named. The playhead
stands still and the music runs past it.

One channel is in focus: the one whose form holds the editor cursor, or
whose note you click. It is drawn bright, the others dim, its sounding keys
light up, and behind the playhead a line traces the pitch the chip actually
played — glides, vibrato and arpeggio macros as they sounded. The pitch axis
follows it: its range and a few semitones either side, so a wide song stays
readable; the other channels show what falls inside. With the cursor in no
channel's form (a comment, a def with no note there, the score's settings),
nothing is in focus: every channel is drawn alike over the whole song's
range. Clicking a note
selects the note it came from in the score (for a note inside `(x …)` or a
def, the one written there); hovering one names its channel, pitch and
length. The other way round, the notes written at the cursor (or inside the
selection) are drawn solid in the roll, every time they play — a note in a
def lights up wherever the def is used.

The grid marks quarter notes from the top of the song. MMLisp has no meter, and
`|` goes wherever each track's writer wants it, so the roll draws no bars.
**1× 2× 4×** zooms; a wider pane shows more of the song at the same scale, and
zoomed in, eighths and sixteenths are marked too. On a phone the zoom control
can sit over the top note; scrolling the roll shows it. Drag the roll sideways
to move through the song, as the TIME bar does: playing, the song pauses while
you drag and plays on from where you let go; stopped or paused, it sets where
Play starts. The roll shows the last build: after an edit, play or Build to
bring it up to date.

### Playing from a point

**TIME**, under Global in the panel, shows where the song is, and its bar spans
one pass of it: up to where every part is in its loop — a part that plays once,
to its end — and one time round from there, that point marked on the bar. Past the end the position carries on from the loop start, as the
song does. While it plays, tap or drag the bar to play from there; as you
drag, it keeps playing a moment from under your finger, so the spot can be
found by ear. Stopped or paused, the bar only sets the point — the piano
roll moves to it — and Play starts there, Resume picks up there, and Stop
puts it back to the top.

**Tap a line number** to play from that line's first note — for a line in a
loop, the first time round. A label's line (`#top`) plays from the label; a line
with no note (a def, a comment) does nothing. A line inside a `(def-se …)`
plays that effect from there, alone.

Either way the song is played up to the point without a sound, in an instant,
so it arrives as it would have: the voice, `:vol`, tempo and every other change
before the point are in place, not just the notes after it.

### Font size

`MMLisp > Font Size` sets the editor's text size in pixels, typed or stepped in
the same popup as a panel value — anywhere from 8 to 96, so it can go large for a
projector or a recording. It is remembered, and holds on touch screens too:
tapping into the editor does not zoom the page, whatever the size.

### The panel's sliders and knobs

The values the panel shows — MASTER, TEMPO and the LFO under Global, each
Channels strip's knob, a selected FM channel's registers, the Dynamic
Parameters' sliders and pad — are the score's
as it plays: a strip's knob is its tracks' `:vol` (a `:vol` macro moves it
note by note), MASTER the song's `:master`, an operator's TL its voice's
`:tl` (the level a note makes of it with `:vel`, `:vol` and `:master` is the
strip's to show). Moving one takes it in hand:
while you hold it, its value is the one heard and the score's writes of it
go unheard; let go, it stays where you left it until the score next writes
that word (a value, a sweep, a note's macro), and from there follows the
score again. A Play starts from the score's own values (a `def-val`'s
init). Stopped, they show what the keys play at — every level at unity, the
LFO off — and moving one moves the keys' sound. The MMLispDRV backend
follows the same rule (its sliders reach a `def-val` only when it is
`:public`, the names its MMB carries). Nothing is written
to the score — what writes the text is the editor below, under its pencil —
so a level you like is one to copy into the score's `:vol`; an export
says when a held value is off the score's. A typed value or a MIDI knob
(MIDI Learn) moves it as one touch let go at once.

### The panel's editor

Below Channels the panel has one editor, for what you touched last: a strip
picked in Channels, or the def or vector the cursor went into. Its title
says what it edits — `FM`, `Wave`, `Macro :vel` — and names it. An FM
channel or voice brings the FM editor; a wave channel, a `def-wave` or a
macro's step vector brings the vector editor; a `def-pcm` brings the sample
editor. When the cursor leaves what
it was on, a picked strip is the subject again; with none picked, the editor
dims and keeps showing what it had, until something else is touched or another
score opens.

**What is shown, and what can be edited.** A def in the score is edited where
it stands. One the score does not hold is shown read only: an import's, and a
built-in voice's (`init-fm`, the OPLL's ROM voices). Its title says `read only`,
its values show and do not move, and the keys play it. **Copy** in the title
puts what the editor shows on the clipboard as text: a def as it is written,
a built-in voice or an FM channel's sound as a `(def-fm my-… init-fm …)` of its
values, a macro's steps as a vector; a dimmed editor still copies what it
keeps showing. Paste an import's def anywhere at
the score's top level and that def is the score's own — one of the same name
wins over the import (language.md §9.2), so the tracks keep the name, and
deleting it goes back to the import. The text reads as the import did: a
sample's `:file` is rewritten from the score, and an `(import … :fx […])`
chain is written ahead of its own `:fx`. Nothing is written to the score until
you paste. An import added to the score is read at a pause in typing.

**A voice in the FM editor.** The cursor's voice is the `(def-fm …)` it is
in, or the voice whose name it is on — in a track, or a `def-mod :voice` —
and the keyboards play it. The title names it, with the preset set it comes
from. Moving a slider writes the def.

**A vector in the vector editor.** A `def-wave`'s wave, or a macro's step
vector (`(macro :vel [15 #sus 12 10 #rel 6 0])`), drawn as bars: press and
drag across, and every step the pointer passes takes the value under it, as
an array is drawn in Max or Pd. The editor draws only what the score can
hold — a wave's 32 steps (or 64, the FDS's memory) at −128..127, a macro target's range (§10), and for
a relative one (`:pitch`, `:semi`, a `+` or `*` macro) a view around its
values — whole numbers, so nothing it writes is out of range. `#sus` and
`#rel` show as marks, a hold (`_`) as an empty step. Letting go writes the
vector into the score, each changed step in place (a wave written as a curve
becomes its 32 values); one undo takes the stroke back. A macro written as
one curve (`(macro :vel (ease-out 15..0 :len 4))`) shows as the steps it
plays — at its `:step`, its lengths at the song's opening tempo — and drawing
on it writes those steps as a vector, a loop curve's cycle after `#sus`; the
steps no longer follow the tempo, as a written vector does not. While a stroke goes,
a wave sounds at once on every channel playing it, so a held note changes as
you draw; with the cursor on a `def-wave`, the keys play it on a wave
channel. With Alt (Option) held, a stroke over a macro's steps makes them
holds (`_`); − and + under a macro's vector take its last step off or add
one, a copy of the last. A macro
written as stages (`[(ease-in …) (wait key-off) (linear …)]`) is shown — each
stage's steps, a looping one's cycle between `loop` and `key-off`, a
`(wait key-off)` as a mark — but not drawn on.

**A sample in the sample editor.** With the cursor in a `(def-pcm …)`, or on a
sample's name, its wave is drawn as a note bakes it: the `:offset` / `:frames` slice, `:fx` done, on the
time its points are read in (`:rate`, else the file's). It fills the height,
scaled to its peak, so a quiet sample shows its shape; the level is the `peak`
beside it, in dB of full scale, which is where a `gain` or a `normalize` in `:fx`
shows. Above 0 (`+3.0 dB`) the bake clips it, which the wave does not show.

Four handles lie on it, the range's `:pcm-start` and `:pcm-end` along the lower
half and the loop's `:loop-start` and `:loop-end` along the upper, so one can be
taken where they meet; the wave outside the range is dimmed, the loop filled. A target whose
chip repeats the whole range (`pc88`'s ADPCM-B, `fc`'s DPCM) has no loop to
place and shows the range's alone.

Letting go of a handle writes that one key into the def in whole ms, one undo:
over its value, or as a new key where the def has none. A length written
another way (`:loop-start 16`) stays until its handle is moved. A bound written
as a `…-len` stays a `…-len`, so it holds the length when its start moves, as
in the score (language.md §16). A handle stops where the order
`pcm-start ≤ loop-start < loop-end ≤ pcm-end` would break. To take a point
out again, delete its key. The keys play the def as the text has it, a held key
repeating the loop when the def sets one.

**Trim to Range** folds the range into the slice: `:pcm-start` and `:pcm-end` go,
`:offset` and `:frames` take what they cut, and the loop moves with the sample
under it, in one undo. The range alone only says what a note plays, and the
whole slice stays in the bank; a trim takes the rest out. It rewrites this def
and nothing else, so mind three things that count from the slice: a point
written on a track stays at its number, a def extending this one has its own
points read from the new start, and `:fx` now runs on what is left — its times
from the new start, and a `normalize` on the new peak.

**Its effects are tabs under the wave**, one for each effect of the def's
`:fx`, in the chain's order. A tab opens its effect's controls, and the same
tab again closes them; putting the cursor in an effect's form in the score
opens its tab too. A control writes its value into the def as it moves — a
time in whole ms, so a length written another way (`:len 8`) stays until its
control is moved — and the wave, drawn after the chain, shows what it did. A
tap on a number types it. **+ Effect** adds one after the open tab, or at the
end, with what it needs already written (`(fade :len 100ms)`), and a def with
no `:fx` gets one; **Remove** takes the open one out, and the `:fx` with the
last. To reorder the chain, move the forms in the score.

**While the song plays** the editor shows where it is. The vector editor
outlines the step a playing macro is at — a curve's at its `:step`, a stage
vector's run end to end as it is drawn — and the sample editor draws a line
where a playing note is among the def's points: from `:pcm-start` on, a `loop`
note round its loop while held. A sample the keys play is marked the same
way, stopped or along with the song. Where one def plays on several tracks,
the newest note's place is shown. A macro from an import is not marked.

### Chords on the keyboards

The keys play what is selected: a channel picked in the panel's Channels plays
its voice — the one the score has on it while it plays, the one its part
opens with while stopped (a PCM part, its sample: the one it last played, or
opens with) — and with no channel picked, the voice or sample under the
cursor, else FM1's. The cursor's voice or sample wins over a picked
channel from when the cursor goes into it until it leaves (The panel's
editor, above).

Every keyboard — on screen, the computer's, MIDI — is polyphonic: each held
key takes a channel of its own, with the voice copied onto it. An FM voice
has the machine's FM channels (the Mega Drive's six), a PSG one its square
channels; the noise channel plays one note. While the score is stopped all of them are free.
While it plays, the keys take the channels it has no track on first, then
borrow its own: the selected channel — the part you are replacing — then the
parts with the fewest notes, so a chord drops the quietest ones (fm6 is never
borrowed while PCM holds its DAC). A borrowed FM channel is the keys' alone,
as an effect takes a part on the driver: the score's writes to it wait, the
release rings out, and the part comes back at its next note. A PSG channel,
or CH3 while the score uses `fm3-1`… or `fm3-csm`, is played over the score's
own writes instead. With every channel held, the oldest key gives its channel
to the newest. A sample plays one note: while the score is stopped on the
driver's engine, while it plays on a player of its own beside the song (§19).
With `Tools > MMLispDRV Backend` on, the keys sound FM and PSG only while the
score is stopped.

### Sound effects over the song

With `Tools > MMLispDRV Backend` on, a score with `def-se` forms (§9.3 of
the reference) gets a **Sound Effects** section in the panel, one button per
effect with its number — the one `MMLisp_playSe` takes. A tap while the
score plays does what the game does: the effect takes its channels from the
song, whose parts come back when it ends, each at its next note. Stopped, a tap plays the effect alone,
like Play with the cursor inside the `def-se`. An effect that holds (a
`:len 0` note) sounds while the button is held. The button is lit while
the effect plays. The IR player plays an effect alone only, so the section
is not shown with it.

### Two values under one finger: the XY pad

A score with two or more `def-val`s gets an **XY** button in the Dynamic
Parameters title. It opens a pad under the sliders: pick a value for X and
one for Y, then drag — the pointer writes both at once, their sliders follow,
and the score reads them as it does any `$name`. Each axis runs the way its
slider does (`90..10` runs its axis backwards, and `:step` snaps it), and a
slider or a learned CC moving one of the two moves the dot. A controller's XY
pad sends two CCs, so MIDI Learn on the two sliders (below) plays the pad
from the hardware. Neither value needs `:public` — a value the game never
sees is still yours to play. The pad and its axes are remembered by this
browser, as MIDI assignments are.

### A MIDI keyboard and knobs

`MMLisp > MIDI > MIDI Input` listens to every connected MIDI input (Chrome,
Edge and Firefox; Safari, and so every iPad and iPhone browser, has no Web
MIDI, and the menu is not shown there). The choice is remembered.

- **Keys** play where the on-screen keyboard plays — the selected channel, or
  the voice under the cursor — and with the step-input button (●) on they are
  written into the score the same way. Rests and ties stay on the on-screen
  buttons.
- **Step input writes octaves relatively**, from any keyboard: a note in
  another octave than the one in force at the cursor gets `>` / `<` (or
  `o+N` / `o-N` for a bigger jump) in front of it — never an `:oct`. The
  octave in force is what the score has there, `:oct`, earlier shifts and a
  `:key` voice included. The delete button takes back a shift or a `:vel` too.
- **`Velocity`** makes how hard a key is struck matter: the preview sounds at
  that `vel` (127 → 15), and step input writes `:vel N` whenever it changes.
  Off, every key plays at the channel's level.
- **`MIDI Learn`** assigns knobs to the panel's sliders: click a slider (it
  is picked, not moved), then turn a knob. The slider shows its CC
  (`CC74`, or `CC74/2` on MIDI channel 2), and the knob then moves it across
  its whole range. An FM parameter writes where the slider writes — the
  selected channel live, or the `def-fm` under the cursor in the source — so
  no `def-val` is needed; a Dynamic Parameters slider moves its slot. `Delete`
  unassigns the picked slider, `Esc` ends. `Clear CC Assignments` removes them
  all. Assignments belong to this browser, not to the score.

A score for a MIDI instrument rather than a chip is `(def-score :target midi)`
(`docs/language.md` §19): its channels are `ch1`–`ch16` and the drums
`drum1`–`drum8`, its instruments `:prog` or a voice's name, its controllers `:cc74` …, and it
sounds only through the output below.

`MMLisp > MIDI > Output` plays a `:target midi` score to a MIDI output — a
sound module, a DAW, a synthesizer. (A chip's score sounds on its chips,
which nothing turns down, so on one the output's items are disabled; its
**File ▸ Export ▸ MIDI…** is there on every machine.) Two are the page's own,
in every browser (an iPhone's too, which has no Web MIDI): **GM
(FluidR3Mono)**, a General MIDI SoundFont fetched the first time it is chosen
(22.5 MB), and **SoundFont: …**, an `.sf2` or `.sf3` of your own that **Load
SoundFont…** keeps in the browser. Either plays a `:target midi` score in
Live with nothing else connected, and its **File ▸ Export ▸ WAV…** and
**Stems…** render on that SoundFont (FluidR3Mono unless yours is the output
chosen). **GM Reverb** (Off — the default —, Half or Full) is that SoundFont's reverb as it
plays and in its WAV; a channel's own send is its `:cc91`. A `:target midi`
score's Channels meters show its notes — each note's `:vel` under the
faders, peaking as it starts — since the sound is not the page's chips'; on
the GM output, the oscilloscope shows each MIDI channel's own sound (dry,
before the reverb), the drums' channel 10 as one pane for every drum track
(`drum1–3`).
The Library's ▶ sounds on the output as well — a voice's row as its GM
program — and with a voice's row highlighted the keys play that program, on
a channel the score leaves free.
`Choose Output…` asks the browser once,
then lists the MIDI ports; `Off` stops. What goes out is what
**File ▸ Export ▸ MIDI…** writes (`docs/language.md` §19): each track its
channel, its notes, its `gm-*` or role voice's program, its levels, pan and
bends, sent a little ahead on the preview's clock so it lands with the
sound. A tempo dialled in, a seek, the loop going round, a mute or solo, a
Dynamic Parameters slider and an edit's swap at the bar all follow; a seek
sends each channel's program and controllers first, and a stop lets every key
go. Tracks past fifteen channels are the file's second port and are not sent,
and an effect played alone (a `def-se`) is not sent. While the output is on,
each edit compiles the score once more for its plan. The keyboards (on
screen, the computer's, MIDI) play there too: a key goes out at once on the
selected track's channel — a drum track's is channel 10, the key a GM kit's
— else on the score's first channel, beside the song; while the score is
stopped, the channel first takes the bank, program, volume and pan its track
opens with. The chosen output is remembered by its name.

---

### New scores, exports and the Mega Drive's own items

**File ▸ New…** lists the machines, the Mega Drive first, each with what it
has (`OPN FM ×6 · SN76489 tone ×3 · SN76489 noise · DAC ×3`, the cartridges
after a `+`); the machine clicked is the new score. **Tour** beside a machine
opens its tour in the Guide (below), and **Tutorial** under the list the
tutorial, from the first step not done. The app's first launch, with no score
to come back to, opens here. A new score has a looping track for each
channel that machine plays at once, a rhythm track on a sound of its own, and
names the rest in a comment: a Famicom cartridge's channels, `md`'s `fm6`,
`pcm2` and `pcm3`, a name that shares a track's channel. It imports the preset sets those
tracks can play — `gm`, `fm-roles` and `waveforms`, `wavetable`, the `rx5` kit — without
assigning any of them, so every preset name completes from the first keystroke.
Only what a track plays reaches the song. A comment lists the names built into the machine, which need no import.

**File ▸ Export** writes the score out: **VGM…** and **WAV…** on every
machine, **MIDI…** on every machine too — the notes, levels, pans, pitch
bends and tempo as a Standard MIDI File for a DAW or a sound module, a
`gm-*` voice, a role (`piano` …) or a ROM voice as its GM program and a
kit role's sample on channel 10
(`docs/language.md` §19) — **Stems…** on every machine, a WAV a mixer strip
in one ZIP (each strip soloed and rendered as WAV… renders the score, each
from the start, so they line up in a DAW beside the MIDI), **Video…** (§26),
**Imported…** a song import's samples, and, on the Mega Drive, **MMB…** — the score and its sample bank
for MMLispDRV (`docs/mmb.md`). The Mega Drive's other items are **MMLisp ▸ Analog LPF**,
the Model 1's ~3 kHz output filter on the preview, and **Tools ▸ MMLispDRV
Backend** (plays the preview through the driver's reference, which cannot
seek: Pause stops, the time bar is off while it plays, and a **Build** applies
at the next Play rather than at the next bar) and **Tools ▸ Release
Holds** (keys off what `:gate 0` / `:len 0` holds). On another machine they
are not in the menus. **MMLisp ▸ Theme** picks the app's colors.

### Reopening scores

The score being edited is kept in the browser as you type, and comes back
when the page is opened again — after a reload, or a phone dropping the tab.
It is one score, the one in the editor — with the files a share link brought
it (§26), kept beside it in the browser: `File > New` or opening another file
replaces it, and asks first when it has edits not saved — a share link opened
over them too: keep them, and the draft stays while the link is let go. A
share link opened over a score with nothing unsaved only shows its score; that
score takes the place of yours at its first edit. The kept copy has no file
behind it, so `Save` after a reload asks where.

While a song plays the screen stays on (where the browser allows a page to
ask: Chrome, and Safari from iOS 16.4), and the page goes on playing when it
is hidden behind another tab or app. On an iPhone or iPad the sound plays as
media, so the lock screen and Control Center show the song with play, pause
and stop. In a Safari tab on an iPhone, Safari floats its address bar above
the on-screen keyboard, and a strip of the page shows around it; the app
added to the home screen has no such strip.

A browser without file pickers — Safari on iPhone and iPad, Firefox — opens
with a plain file chooser, has only Save (every save asks where, so there is
no Save As…), and Save and the exports hand the file over: on a touch device to the share sheet (`Save to Files` on iOS), else as
a download. An export that took a while to render asks for one more tap in
the console (`Save…`), since the share sheet needs one. Such a browser cannot
open a folder, so `Open Folder…` is not offered — but an archive opens as one
(below). When a score's own `:file`
samples or `(import …)`s are missing, a `Load … missing files` button over the
editor names them: pick those files (several at once) and they are matched by
file name and held until the app is closed. Presets and URLs load as usual.

`File > Open Recent` lists the last ten scores opened or saved (Chrome and
Edge; a browser without file handles has no such menu). A score opened from
its folder (`File > Open Folder…`) comes back with the folder, so its samples
play again; one opened from an archive comes back with the archive. The browser may ask for access again the first time after a
reload; an installed app can keep the grant. A score that has since moved or
been deleted drops off the list when picked, and `Clear Menu` empties it.

With the app installed from Chrome or Edge, a `.mmlisp` can also be opened
from the Finder or Explorer (double-click, or Open With > MMLisp) — it opens
in a window of its own, and Save writes back to that file. An app installed
that is not offered for `.mmlisp` may need reinstalling.

A score opened on its own this way (or with `File > Open…`) comes with
access to that one file only — not to the wavs and imports beside it, which
the browser grants only from a click. When it needs them, a **Load samples
from …'s folder** button appears over the editor: it opens the folder picker
already in the score's folder, so one click on Open does it. From then on
Open Recent brings the score back with its folder.

### Folders, archives and songs

`File > Files in Folder` lists what the open folder holds: its scores and its
songs — `.vgm` `.vgz` `.nsf` `.nsfe` `.mid` `.dmf` `.fur` `.mdx` `.mgs` `.muc`, each with its
format beside it. A song opens as `File > Open…` opens one: converted, through
the import dialog where it has one, as a new unsaved score. Opened from the folder, it keeps the
folder, so the next song is one click away, and what the song names beside
itself is read from there — an MDX's `.pdx`, a mucom88 song's `#voice` and
`#pcm` banks. Without a folder — on a phone — `File > Open…` takes the song
and its banks selected together (a `.muc` with its `.dat` / `.bin`, an `.mdx`
with its `.pdx`); a `.dat` / `.bin` opened alone is the bank of the mucom88
song opened last, which is converted again with it. Opening a folder opens its
first score, or its one file when it holds only one; a folder of songs only
lists them.

A song or score opened while one plays — from the folder, ← →, Open, Open
Recent, a drop — plays too, once it has built; opened from silence it stays
silent. Stop or Pause while it opens cancels that, and cancelling the import
dialog leaves the song playing as it was. One that does not build stays
stopped, and so does a binary `.mmb`. A Library preview is an audition: opening a
score ends it.

The top line of Global in the panel names what is open — the folder first
when it came from one (`pack.zip / daisy.vgm`) — and the browser's title says
the same. A converted song keeps its own name until it is saved; `Save` then
offers it as `.mmlisp`. A `●` after the name means edits not yet saved. With a
folder open, the name ends in `⌄` and tapping it opens the folder's list
there, and the two buttons at the line's end step to the previous and next
file, round from the last to the first. A name too long for the line loses its
middle, as much kept of its start as of its end. Moving on from edits asks first;
a song just converted, or a score as it was opened or saved, goes without
asking.

An archive — `.zip`, `.lzh` (`.lha`) — opened with `File > Open…` or dropped
opens as the folder it holds, in every browser, an iPhone's and iPad's too: a
downloaded song pack needs no unpacking. It is read in memory, each file when
it is opened; an archive with one folder inside opens as that folder. A score
in it has no file to write back to, so `Save` asks where. ZIP: stored and
deflate (not encrypted, not ZIP64). LZH: `-lh0-`, LHarc's `-lh1-`, and
`-lh4-` to `-lh7-`, header levels 0 to 2. Names are read as UTF-8, or as
Shift_JIS when they are not UTF-8.

A score that comes with no file at all — brought back from the browser's
draft after a reload, opened from a share link, or never saved — has no folder
to start that picker from. Then Chrome and Edge show the same `Load … missing
files` button as the browsers without pickers: pick the wavs and imports it
names, or open the score's folder with `File > Open Folder…`.

## 23. Dragging files into the live app

Drop files anywhere on the window. Each kind of file does what it does from
the menus: what `File > Open…` takes opens as the document — a score, an
`.mmb`, a song, an archive — and what `File > Import > Instruments…` takes
goes in at the cursor. Dropped together, the one document opens first, with
what a song takes beside it (an `.mdx`'s `.pdx`, a `.muc`'s `.dat` /
`.bin`), and the rest goes in at its cursor; a second document is left out
(a second score goes in as an `(import "…")` line). A `:target midi` score
takes no instruments — its are its `:prog` programs — so a voice or a sample
dropped on one is turned away:

| Dropped                            | Result                                                    |
| ---------------------------------- | --------------------------------------------------------- |
| a folder                           | same as `File > Open Folder…`                             |
| `.zip` / `.lzh`                    | opens it as a folder (§22)                                 |
| `.mmlisp`                          | opens it — **⇧Shift** inserts `(import "…")` instead (§7) |
| `.mmb`                             | loads it as a binary preset                                |
| `.wav`                             | inserts a sample def (§19)                                 |
| `.dmp` `.fui` `.tfi` `.vgi` `.opni` | inserts the FM voice def                                  |
| `.opm`                            | inserts a VOPM / MiOPMdrv bank's named voices, DT2 as `:dt2-N` (an `x68k` score's) |
| `.muc` / `.mml`                    | opens a mucom88 song — drop its `.dat` / `.bin` alongside to get voices and drums in one go |
| `.dat` / `.bin` without a `.muc`   | inserts a mucom88 voice bank / PCM bank's defs             |
| `.sf2`                             | inserts a SoundFont's drum kit as sample defs (below)      |
| `.mid`                             | opens it converted, through its dialog (below)             |
| `.dmf` / `.fur`                    | opens a DefleMask / Furnace module converted, through its dialog (below) |
| `.vgm` / `.vgz`                    | opens a VGM converted, through its dialog (below)          |
| `.nsf` / `.nsfe`                   | opens an NSF converted (an `fc` score by default), through its dialog (below) |
| `.mdx` (+ `.pdx`)                  | opens an MDX as an `x68k` score — drop its `.pdx` alongside for the ADPCM (below) |
| `.mgs`                             | opens an MGS as an `msx` score (below)                      |

A mucom88 PCM bank decodes to one wav that every drum def slices. It plays
from memory until it is saved: **Save** asks for it right after the score, in
the score's folder with its name filled in, until it is written (also
`File > Export > Imported…`); a VGM's DAC or PCM-chip samples arrive the
same way (below). Onto `md`, where the drums (K or G) play through fm6's DAC,
part J moves to a free FM channel — where every FM part plays, a backing
part goes to a square for it (a kick on FM6 under an ADPCM snare stays an FM
kick), and only where the SSG takes every square does part J keep `fm6`,
taking it from the drums in turn (where the two meet, the later note sounds). NTSC and PAL drum
libraries with up to three PCM voices can expand to multiple sample banks
automatically. If an individual baked sample is still too large, the
importer can select a lower-rate voice profile with `(def-score :pcm-voices 2)` or
`3`. A sample that cannot fit even then is omitted, its notes become rests,
and the log identifies it.

A SoundFont (`.sf2`, also `File > Import > Instruments…`) gives its drum
kit, inserted at the cursor like any instrument import — the dialog asks
which kit when the file has several. Each GM drum key comes
out under the role name every preset kit uses (`kick`, `snare`, `hat`,
`tom1`–`tom6`, …), so a score written against `presets/rx5` plays it
unchanged — and since a local def wins over an import, inserted into a score
that imports a kit it takes over those names. Keys outside that vocabulary
are skipped and named in the log.
A key is rendered as the SoundFont plays it at full velocity — every layer,
at that key's pitch, through the volume envelope — then shaped like the
preset kits: mono, 22,050 Hz, shortened with a fade, and its loudest 50 ms
set to the role's level (`presets/rx5/README.md`). The kit is one wav that
the defs slice, held in memory until Save writes it, as above. Melodic
presets are not imported; filters, modulators and LFOs are not read.

### What a mucom88 import carries

A `.muc` is written for the YM2608, so the import is a `pc88` score (the NEC
PC-8801), which keeps what the chip has (language.md §19): FM parts A–C / H–J
go to `fm1`–`fm6`, SSG D–F to `sqr1`–`sqr3`, ADPCM K to `pcm1`, rhythm G to
`rhythm1`–`rhythm6`. The import dialog's **Target** is pc88 first; any other
machine takes the pc88 score as Edit ▸ Convert to Machine… does (§ Converting
to another machine) — on the Mega Drive the SSG's notes under A2 are written
up an octave, its hardware envelope drawn as a level, the rhythm on the RX5
kit's samples; General MIDI reads it as pc88, then through its MIDI (§ Song
imports: the rhythm's sounds are their kit roles). Notes, lengths
and ties land on mucom's clock grid; loops, breaks and the last `L` become the
loop point (a part without `L` plays once). **Every mucom command imports**:
key shift `K`/`k`, detune `D` (relative `D n+` too), `v`, `)`/`(`, `V`, `q`,
reverb `R`, register writes `y`, SSG `E` envelopes and `@n` presets, `P`/`w`,
slot detune `S`, key-on revise `s`, mucomDotNET's SSG hardware envelope `S`
/ `m`, inline, `@%` and `.dat` voices, macros,
echo, portamento, hardware and software LFO, and both tempo commands. Where
mucom's driver behaves in a particular way, the import does the same rather
than approximating:

- **Loop passes.** `)`/`(`, `D n+`, `q` and ties act on every pass of a loop,
  so a loop whose passes would differ — or one tied into or out of — is
  written out pass by pass.
- **Bars.** mucom has no meter: a `|` (and a line break) goes at each whole
  note of the part, as the text runs (an `(x …)` body once), where a note
  ends on it. A part stops marking at its first macro call (`*n`, whose
  notes take the length where it is called) or at a loop across lines kept
  as a `#label`. A key shift's octave wrap meeting the part's own `>` / `<`
  is written as the one move it makes. `:len` is chosen as the notes read,
  not copied from `l`: three notes of one length in a row write it once and
  go bare (`c+ d+ f g+` under `:len 8`), any other is written with its own
  length — and it is the default length again before a
  macro, which plays at `:len` (an echo tap is as long as the last note). A macro's def keeps its lengths as written.
- **Software LFO and detune** move the raw pitch word, so their cents depend
  on the note. An LFO that keeps the word in range is a triangle, however
  slow — one `lfoN` def a setting, its depth the mean of the twelve pitch
  classes' (a low note's swing a few cents off mucom's); one that carries
  into the block is a sweep, drawn per pitch class from
  the exact curve as far as its longest note — counted as the part plays, so
  a note tied through a loop's passes (`[b8&)]7`) is one long note. An LFO or
  SSG envelope longer than a driver macro holds (255 steps) is sampled at a
  coarser `:step`. The driver steps its LFO on its own clock and a macro steps
  on the frame, so a fast vibrato drifts against mucom's by up to a step.
- **Levels.** mucom sets every carrier TL from its volume table and ignores
  the voice's own, so voices come in with carrier TL 2 (the `v15` value). An
  SSG level is the channel's fader: `v` is the `:vol` that lands on the same
  register step, every one of the sixteen (`:vel`'s ladder would end 30 dB
  down), so a `(` / `)` inside a tie is a fader move. An `E` envelope is a
  `:vel*` macro under it, drawn per `v` and reaching 30 dB below the note's
  top; where mucom's level reaches silence, its `:vol` drops to 0.
- **Slot detune** `S a,b,c,d` (part C) puts CH3 in the chip's
  independent-operator mode and offsets each operator's pitch word — the
  values are operators 4, 3, 1, 2, as the chip's registers run. The part
  renders once per operator onto `fm3-1`–`fm3-4`, each copy carrying its
  offset in the `:pitch` cents it writes per note; the voice and `:pan` ride
  the first copy (they are the shared channel's), and `v` reaches the
  carriers alone, as mucom's volume table writes them. All-zero offsets are
  the normal mode, so a part that only ever writes those stays one `fm3`
  track.
- **The SSG's hardware envelope** (mucomDotNET's `S n` / `m n` on D–F;
  mucom88 itself rejects them) imports on pc88 as `:env n` — the shape, R13
  as written — and the song's `:env-rate`, `m`'s period as a cycle's Hz on
  the shape in force. `v` turns it off (`:env none`), `)`/`(` are not read
  under it, a `P0` on it is the envelope alone (`:mode env`), and the `E`
  envelope's macro is off while it plays, as the driver writes none of it.
- **Key-on revise** `s n` adds n clocks to a note's length and flips the
  sign, so a run alternates +n, −n — a micro-shuffle whose pairs still add
  up. Rests keep their length; a tie and a portamento count as notes. The
  flip is the compiler's, so a loop body plays the lengths it was compiled
  with, as an `(x …)` body does.
- **Tempo** is `BPM = 832000 / ((256 − t) × C)`, to two decimals; `T` goes
  through the Timer-B value it compiles to.
- **ADPCM** K comes in on `pcm1` with its bank's defs: o1 c plays at
  16,143.6 Hz, the bank's labelled rate; the driver stops a drum at its
  key-off, so each sample's `:frames` is cut to the longest stretch the song
  plays of it. `v` is the fader (the level register mucom88 writes, `v` + 4,
  to within 1 dB) and `p` is `:pan`; `K` / `k` shift its notes as they do on
  the chip. `D` is the `:pitch` it moves the note's Delta-N by, and under
  `vm<n>` each sample brings its bank level, which `v` adds to.
- **Rhythm** G keys up to six sounds at once (`@` is a mask: 1 BD, 2 SD,
  4 TOP, 8 HH, 16 TOM, 32 RIM), each the chip's own sound on a track — BD on
  `rhythm1`, SD on `rhythm2`, TOP, HH, TOM and RIM on `rhythm3`–`rhythm6`,
  under the kit roles (`kick` `snare` `ride` `hat` `tom4` `rim`) with no
  `:gate` (each sound is a voice of its own, and rings as the ROM has it);
  `v`'s total and per-sound levels become an absolute `:vel`, which the
  chip's level takes back. The RX5 kit is imported beside it: its sounds
  stand in for the ROM's until you load yours (File ▸ Import ▸ YM2608 Rhythm ROM…).
  `p$xy` pans sound y (0 BD … 5 RIM) as `p x` does a part: `:pan` on its
  track; `p$0y`, neither side, rests it.
- **SSG** `P` is the channel's `:mode tone|noise|both` (`P0` rests the
  notes), `w` the song's `:noise-rate`. SSG reverb rings without its level
  drop.

### Resynthesizing a recording on FM3

Both resyntheses below open a session rather than a dialog: at the end of
the panel's Params, beside the editor, or over it on a phone. The recording
is read once and kept until the session closes, so a result that does not
please is set again and heard again, not read again from its file. Its wave
is a strip whose two handles drag the range that is read, its seconds under
it; **▶ Source** plays that range, and **File…** — or a file dropped on the
session — reads another recording into it, its effects and settings kept. Effects go on the recording before it is
read, as tabs under the strip — the same effects, tabs and controls as a
sample's `:fx` (the sample editor, above): a `hpf` to clear a rumble, a
`normalize`, a `comp` to even a phrase out. **Insert** puts the result at the
cursor and closes the session, and so do × and Escape, without inserting.
The menu item shows ✓ while its session is open, and choosing it again
closes it.

`File > Import > Audio as Formants…` reads any recording — WAV, or whatever the
browser decodes (MP3, AAC / M4A, FLAC, Ogg, Opus) — as four formant tracks
(language §15): every 60 Hz frame gets a loudness, a pitch and the four peaks
of its spectral envelope, and each peak becomes one `fm3-N` track — a note
per phrase with a `:pitch` table for its frequency and a `:vol` table for its
level, one value a frame — while the frames that hiss rather than buzz become
bursts on the `noise` track. The session chooses the synthesis, and the
result is built again at every change; **▶ Result** plays it alone, each
phrase at its own length:

- **CSM** — a note-less `(fm3-csm formant)`, the operators as the formants
  and an `fm3-csm-rate` track as the voice, its rate the recording's pitch
  phrase by phrase (or the one given): a vocoder's voice. The formant width is each ring's decay (`:rr` / `:ks`).
- **Sine waves** — the four operators as sine waves on the formants:
  sine-wave speech, a whistled voice with no pitch of its own.

The tracks are the score's machine's: on `pc88` the same as on the Mega
Drive (the YM2608's FM3 has both modes); on `x68k`, whose YM2151 has neither,
the sine waves only, all four on `fm1`. Its operators share the channel's
pitch, each at a ratio of it (`:ml` ½–15 times `:dt2-` ×1–×1.73), so each
frame's pitch is the base whose ratios come nearest the four formants — a few
tens of cents off at worst, under the analysis's own wander — written as
`:pitch`, `:ml1`–`:ml4`, `:dt2-1`–`:dt2-4` and `:tl1`–`:tl4` tables. The hiss
is `fm8`'s `:mode noise`, and the formants sit 6 dB down so the consonants,
the OPM's noise being quieter than a sine, keep their place. On `msx` the
sine waves are the SCC's: `wave1`–`wave4` each play one cycle of a sine
(`def-wave sine`) at a formant, its level the chip's 16 linear steps, and
the hiss is the PSG's `noise`, 5 dB down against the SCC. The SCC's period
grows coarse up high (some 50 cents a step near 3.4 kHz), about what x68k's
ratios give. On `pce` the same four sines are the HuC6280's `wave1`–`wave4`
(its period as coarse up high as the SCC's), the level its 5-bit volume,
and the hiss is `noise5` at its fastest rate. The Famicom's FM (the VRC7)
has two operators and its waves are the FDS's one and the N163's, and the
Game Boy has one wave, so the import is disabled on both.

It reads best what has a shaped envelope — a voice, a wah or a moving
filter, a drum's body. A sound whose colour is its partials (a bell, a
metallic hit) or that has no envelope shape (noise, a dense chord) comes out
as its rough outline.

The result goes in at the cursor, like an instrument: one def, a section
(§9.5 of the language), whose name is the phrase said. A phrase is one note
on every track, and no note has a length of its own: the tables run a value
a frame whatever the tempo, each note's `:gate` is its phrase's length in
frames, and where a phrase sits in the music is the tracks' `:len`, yours —
the section's tracks line up under any `:len` and any tempo. A note longer
than its phrase plays it through, a shorter one cuts it. The recording is
read down to 8 kHz (formants live below 4 kHz); a few seconds of a clear,
dry sound work best, and the noise track's level is a dial. The result is a
sketch of the sound to edit — a table's values are the score's, so a formant
can be redrawn, a phrase retimed, the rate track given a melody. Under CSM
each phrase's tables hold their vowel (`#sus`) and carry their tail
(`#rel`), and the note is gated at the vowel: a longer gate holds the vowel
longer, and the tail follows by itself. The buzz runs on through a phrase's
consonants, where the formants' tables are silent.

### An FM voice from a recording

`File > Import > Audio as FM Voice…` (on a machine with FM) estimates a
YM2612 patch for one note of a recording — a bass, a piano, a bell, a pluck — in WAV or any format the
browser decodes. FM has no way back from a
sound to its patch, so this searches: candidate patches are played on a fast
model of the chip, compared with the recording, and moved towards it. The
pitch and the loudness contour are read first; then every algorithm is
searched side by side (in as many workers as the computer has cores), and the
best three are refined.

Its session (above) reads the range as one note when **Search** is
pressed, and lists the recording as read and the three candidates, nearest
first. ▶ plays one against the recording at the same loudness, and the
keyboard — on screen or MIDI — plays the one chosen on the chip, so you can
hear it across the range before deciding. A change to the range or the
effects drops the candidates: they were of another sound, and Search finds
new ones. **Insert** puts the one chosen at the cursor as a `def-fm` named
after the file; a comment says the note it was read at.

Give it one note, the range from its start, with little else under it: the
range's first 0.8 s is read. Simple tones (bass, electric piano, bell, organ) come close; a
complex one (strings, a voice) comes out as a starting point to adjust. A
search takes some 10–20 seconds.

A sound with no pitch — a hat, a snare, a clap, a cymbal — is read as a
noise. FM makes noise from an operator fed back on itself near the top of
its range, so the search then looks for the note it plays at as well, and
compares the sounds by their colour (the spectrum smoothed across
neighbouring bands) rather than by lines a noise does not have. Its voice
comes out with that note as `:key`, as the `presets/fm-drums` voices do: c4
plays it as found, other notes retune it.

### Song imports: MIDI, DefleMask / Furnace, VGM, NSF, MDX, MGS

**A song import opens a dialog first** (an MDX or MGS has only its Target
and, onto another machine, its rows to choose): what the file holds, the timing and
tempo (a MIDI file's), the loop, and one row per source part with its destination.
**Enter** imports with the defaults. The loop is the file's own when it marks
one; otherwise the box loops the whole song — ticked for a MIDI file (they
rarely mark one), unticked for a VGM (one without a loop point is usually a
jingle).

**Target** is the machine the score is written for. A MIDI file is a General
MIDI instrument's, so it starts on `midi` (a channel each, the drums on
`drum1`…) and offers every other machine, its rows that machine's channels. A
VGM, NSF, tracker module, MDX, MGS or mucom88 song starts on the machine of
its own chips, which keeps what they have — or, where no one machine has them
all (an arcade mix, a Furnace module of two machines' chips), the machine that
keeps the most of its notes, but never the MSX, whose 2-op FM and SCC hold
notes a mechanical reading plays far from the song — and offers every other
machine: the song is written as its
own machine's score, then moved onto the one chosen at the words' level, as
Edit ▸ Convert to Machine… moves a score (§ Converting to another machine) —
so opening a song onto a machine and opening it, then converting it, give the
one result. Picking another machine sets the rows to the conversion's: a row
per channel of the song's own score, onto one of the machine's or dropped. The
score's first line says it (`read as md, then onto pc88`), and Edit ▸ Tap
Tempo converts it again as it rewrites it.

**A level that moves** — an envelope, a release, a fade — is written the
same way by every import: on the coarsest `:step` every change lands on, a
span that runs straight is a `(linear a..b :len N)`, the rest values and
their `(wait …)` holds. A staircase is straight too: a line that passes
through each stair to within half a step is one (a chip plays a level in
steps, so the line plays the stairs again, each change where it crosses
one), and none runs into the last value's hold.

**General MIDI** is the last Target of every chip song — VGM, NSF, DefleMask /
Furnace, MDX, MGS, mucom88. The song is read as its own machine's score (the rows are
that machine's), and that score through its MIDI — the MIDI import's beat,
repeats and bends, onto `ch1`… and `drum1`…. A GM instrument has none of the
chip's sound, so each channel is given one: an instrument's name says it
where the song names them (a tracker's "Bass", a ROM voice); otherwise its
kind and range do — a part under C3 a bass, and so the song's lowest part a
fifth under the rest; a square the square lead, a wave the saw lead, an FM
part an electric piano (strings where its notes are held).
The noise becomes drums by pitch — the higher a hat, the lower a snare — and
the samples kit roles by their names (BD, snare, HH …) or their sound: the
most played low one the kick, the other low ones toms, bright ones hats,
open hats and crashes by how long they ring. A sample longer than 2 s is a
driver's mix, not a hit, and is left out. The log lists every guess; rename
in the score what reads wrong. FM patches, duties, wavetables, the noise's
mode and the samples' own sound do not carry.

**MIDI.** The dialog shows the quantize grid (the coarsest one the notes sit
on) and the loop marked with CC111 or `loopStart` / `loopEnd` markers. MIDI
plays chords on one channel and a track plays one note, so a channel is
split into lanes, one a track; the defaults put each channel's first lane
before any second lane, on the kind of channel the machine has most of (FM
first of equals), and drop what does not fit. Channel 10 goes on a ROM
rhythm's tracks (`pc88`, `msx`, which then has `fm1`–`fm6`), else on sample
channels — `pcm1`–`pcm2` on `md`, one `pcm` on `pce` and `fc` — then the noise.
On `fc` the triangle, which has no level, takes the lowest lane.

- A program is read by the channel it lands on. On 4-op FM it names its
  `presets/gm` voice, played at the bank's own note offset. On the OPLL's FM
  (`msx`) it plays the nearest ROM voice, on a wave channel the nearest
  `wave-` macro of `presets/wavetable` (`wave-piano`, `wave-violin`, …). A
  part sent to a square channel takes the envelope of its program's family
  from `presets/envelopes` (piano → `env-piano`, organ → `env-organ`, strings
  and pads → `env-pad`, brass → `env-brass`, leads → `env-lead`, …).
- Drums play `presets/gm-drums` on a sample channel. On a ROM rhythm each hit
  plays the nearest of its sounds; on a noise channel, a rate and an envelope
  by the kind of hit (kick, tom, snare, hat, cymbal).
- Velocity, volume (CC7) and expression (CC11) become `:vel`, the loudest
  note at 15, as each note's note-on finds them; where volume and expression
  move during a note, they are its `:vel+` macro (an `env-NN` def where notes
  share it, as a VGM's envelopes; on the PSG in place of its family's
  envelope, which the notes after it take back); pan (CC10) is each note's
  `:pan` (−1..1) where the channel pans; the sustain pedal holds notes.
- Pitch bend (its range from RPN 0) becomes a `:pitch` macro on the notes it
  moves — a vibrato or a few lines, shared as `vib-…` / `bend-NN` defs as a
  VGM's are (below). The modulation wheel (CC1) is a vibrato on a fixed
  mapping, 127 → ±50 cents at 5.5 Hz, coming in 12 frames (0.2 s) into the
  note — a held note starts to wobble, a short one stays still. Other
  controllers are skipped, and the log says how many.
- The music starts at the first note: a silent setup section before it, and
  the tempo it runs at, are left out. When the notes do not sit on the
  file's own beat (a recorded performance, a file converted from a log), the
  timing is the beat estimated from the notes' times instead of the file's
  tempo map; **Timing** switches between the two.

**DefleMask and Furnace.** A DefleMask module from v5.1 on is read, and a
module plays its order list as the tracker does
— `0Bxx` jumps, `0Dxx` breaks, looping where it jumps back to (or to the
start) — with a row a fixed number of ticks and the speed as `:tempo`
(speeds that take turns a row each — a swing, a Furnace groove `09xx`
picks — at their average; the log names them; in a DefleMask module the
two go by the parity of the row played next, so a row that jumps takes the
other speed). By
default each pattern of each channel becomes a phrase `(def fm1-p03 …)` that
restates its voice, octave and velocity, and each track names its phrases in
order (`(x 2 …)` for a run); a note held into the next pattern starts that
phrase with `~` — into the loop's first pattern only when the song's end
holds that pitch too (as `(go top)` arrives), else it is struck again there.
Untick **One def per pattern** for one long body instead.

- FM instruments become `def-fm`s; a volume or arpeggio macro becomes a
  `(macro …)` def, its loop a `#sus` and its release point a `#rel` (held
  there until the note is let go), a step a tick as Furnace runs it: each
  held its speed, an ADSR or LFO macro run out (the ADSR's release after
  the point where it rests, the LFO's cycle looped). A sequence's delay
  before its first step is not kept (the log counts it); an arpeggio that
  ends holds its last step. An instrument's pitch macro (Furnace's,
  1/128 semitone a step, relative ones added up, its delay and speed kept)
  is a `(def pitch-… (macro :pitch+ […]))` the note names, unless a slide,
  portamento or vibrato on its row takes the note's one pitch macro (the
  log counts it). A Furnace song's tuning (its A-4) and the fine tune are
  the channel's `:pitch`, which the pitch macros and arpeggios ride. Notes sound where Furnace plays them: the FM chips and
  the AY at their names, the SN76489 two octaves up and the other PSGs and
  wavetables (the SCC, the HuC6280, the 2A03, the VRC6) one, as Furnace
  reckons their periods. A fixed-pitch arpeggio (a drum's pitch sweep) becomes a
  `:semi+` from the note played, so it gets one def for each note it plays.
  The volume column, pan (`08xy`; Furnace's `80xx`, a side only at its
  end), arpeggio (`00xy`), note
  cut (`ECxx`) and delay (`EDxx`) come along. The arpeggio is a `(macro
  :semi+ …)` that runs on through the notes as Furnace's does — its
  phase carried from note to note at the song's arpeggio speed (`E0xx`)
  — and on the PSGs and wave chips (not FM, the OPLL or the SCC) a new
  note stops it until its row's `00xy` starts it again.
- The volume column is the note's `:vel`. Where the level moves under a
  sounding note — a column written on a row without a note, or a volume
  slide (`0Axy`, `05xy`, `06xy`, `FAxy`, `F3xx`/`F4xx`, `F8xx`/`F9xx`) —
  the note gets a level line, a `(macro :vol […])` of `(linear …)` and
  `(wait …)` stages in ticks, under a `:vel` that is the loudest the line
  reaches (`(macro :vel […])` on `fc` and `pce`, where the instrument's
  volume macro is the `:vol` one). A slide goes on into the next notes as in
  the tracker, each starting where it has got to, until `0A00` or a tremolo
  (`07xy`) stops it; `05xy` and `06xy` also bring back the last vibrato and
  portamento. A volume of 0 is silent on every chip, FM's too: a note
  there keys on silent and the column or slide after it brings it in (a
  fade from nothing); one nothing brings in is left out. A column of 0
  under a note silences it and leaves it keyed, so the column after it
  brings it back — one long note gated by its volume. A slide that
  reaches 0 ends its note — and in a DefleMask module (a Furnace one with
  its legacy volume slides) the column is back at its top for the next.
  An FM column is a TL step, `:vel` in eighths (`:vel 3.375`) — in a
  DefleMask module (an older Furnace one) the column scales what the
  voice's carrier has left under its own TL, as Furnace's product does, so
  a quiet note of a voice whose carrier is not at 0 is a step or two
  louder than the column alone; on the
  SN76489 and the other log chips an instrument's volume macro adds its
  steps to the column's (a DefleMask module's, an older Furnace one's) —
  the SN's 2 dB a step.
- An FM chip's operator effects are the track's words, held until another
  instrument: `11xx` `:fb`, `12xx`–`15xx` an operator's `:tl1`–`:tl4`,
  `16xy` operator x's `:ml`, `19xx` every operator's `:ar`, `1Axx`–`1Dxx`
  one's. Written under a sounding note they take effect at its next note
  (the log counts them).
- The pitch effects come along as `:pitch+` macros over the channel's
  `:pitch`: a vibrato (`04xy`) is a shared `(def vib-xy (macro :pitch+
  (sin …)))`, from the middle rising as Furnace's starts, a slide (`01xx`/`02xx`,
  `E1xy`/`E2xy`) a line on its note, a portamento (`03xx`) a slur with a
  `(glide Nf)` over the frames its speed takes (beside the note's vibrato or
  pitch macro), and fine tune (`E5xx`) an offset rounded to 10 cents. Furnace's
  slide/portamento compatibility flags are followed approximately.
- The log counts the effects that do not come along. On a non-Genesis
  system the channels play their notes on a `presets/waveforms` stand-in
  voice; sample channels are left out, but for the YM2612's DAC: FM6's
  sample notes come in on `pcm1` (below). Of a Furnace module, the first
  subsong is imported; a song on several chips lists every chip's channels.
- A **PC Engine** module's **Target** starts at `pce`.
  As `pce` each channel goes to its own `wave1`–`wave6`: the module's
  wavetables become `def-wave`s, and the wave a channel plays is its
  instrument's wave macro (a `(macro :wave …)` where it moves) and `10xx`.
  Channel 5 or 6 that turns its noise on (an instrument's duty macro, or
  `11xx`) goes to `noise5` / `noise6`, each note at the rate the tracker
  plays it (Furnace's: the note; a DefleMask module's: its table by the
  note's name); one that plays both kinds goes to both names, the noise
  over the wave where they meet (language.md §19's `:prio` across a channel's names).
  The LFO, whichever channel writes it, is the chip's: `12xx` its mode as
  `wave1`'s `:fms` (channel 1 swayed by channel 2), `13xx` its speed as the
  song's `:lfo-freq`, both on `wave1`'s track (on md it is left out, and
  said). DDA (`17xx`) is left out. `08xy` is the channel's pan between its left and right
  levels, the volume column the chip's 5-bit volume (1.5 dB a step).
- A **Game Boy** module starts at `gb`. Each channel keeps its place. An
  instrument's hardware envelope, its sequence and its sound length are baked
  into a `:vel` macro from the column, a software envelope's volume macro is a
  `:vol` as on `fc`; the wave's column is its top two bits, as the chip's
  level; `12xx` and the duty macro are `:duty`, on the noise `11xx` and the
  duty macro the `:mode`; `10xx` the wavetable, `08xy` the side. The sweep's
  `13xy` and `14xx` are left out.
- An **NES** module starts at `fc` (where the 2A03 and its expansions — the
  VRC6, the FDS, the VRC7, the MMC5, the N163, the 5B — play the most notes), each
  chip on its own channels. The VRC6's channels go to `vrc6-sqr1`,
  `vrc6-sqr2` and `vrc6-saw`: a pulse's duty is its duty macro and `12xx` (eight, `:duty
  1`–`8`), the columns and volume macros linear (the saw's to 63); a
  pulse's PCM mode (a sample instrument, `17xx`) is left out. The VRC7's go
  to `vrc7-fm1`–`vrc7-fm6`, a preset its ROM voice by the VRC7's name, a user
  voice a 2-op def-fm, as the FM-PAC's (below); the MMC5's pulses to
  `mmc5-sqr1`–`mmc5-sqr2` as the 2A03's (its PCM is left out); the N163's
  channels to `n163-wave1`–`n163-wave8` as the SCC's, each instrument on its
  wave macro or, where the instrument changes, the wavetable it starts on (in
  a module of Furnace's older instrument format that start is not read yet:
  it plays the first); an AY's channels (Furnace's 5B) to `5b-sqr1`–`5b-sqr3`
  as the SSG's. The FDS goes to `fds-wave`:
  its wavetables as 64-step def-waves (a 32-step one as it is), its gain
  0–32 linear, and its modulation unit as the song's `:lfo-wave` (the
  instrument's table, or `15xx`'s made of a wavetable), `:lfo-freq` (its
  speed, `12xy` / `13xx`, `16xy` a ratio of each note's frequency) and
  `:lfo-pmd` (its depth, `11xx`; 0 while the modulation is switched off:
  by `12xy` with x 0, an instrument or a depth macro of depth 0, or `16xy`
  with a 0 in its ratio), set where the instrument changes; a
  moving depth or speed macro keeps its first step (the log counts it). As `fc` the pulses go to `sqr1` / `sqr2`, the triangle to `tri`,
  the noise to `noise`, as Furnace plays them: a pulse's duty is its
  instrument's duty macro (a `(macro :duty …)`, starting over at each note)
  and `12xx`, from 12.5 % where nothing sets it (Furnace's), written as
  `:duty`; the volume column is the chip's linear 4-bit level, as `:vel`
  in dB, and the volume macro a `:vol` macro in dB of the level Furnace
  writes — the column times the step, rounded down (Furnace's newer
  modules), or the two added (a DefleMask module, an older Furnace one) —
  a def for each column level it plays at, named `-v8` … (the SCC's and
  the VRC6's macros alike). A `12xx` under a sounding note takes effect at the next note
  (the log counts it). The triangle has no level: its notes say no `:vel`;
  its volume macro's 0 silences it, and a column of 0 only where a volume
  macro reads it. A noise note is its rate
  (Furnace's: the note's low four bits; a DefleMask module's: its table),
  its mode the duty macro's first step or `12xx` (`:mode white` /
  `periodic`). A Furnace module's DPCM channel comes in on `pcm1`: each
  note its instrument's sample (its note map's, or its one) at the DMC rate
  the note picks (an NES instrument's map or the note's low four bits; a
  sample instrument's note, C-4 its rate, at the nearest DMC rate), played
  to the next note or a note off (`:mode gate`, or `:mode loop` for a
  looping sample) — a `def-pcm` for each sample and rate, all in one wav
  (`<song>-dpcm.wav`, Save writes it beside the score). The sweep (`13xy`
  `14xy`) and the other 2A03 effects are left out.
- A module of another machine's chips starts its **Target** at that
  machine (where its chips play the most notes):
  `msx` for the AY-3-8910, the SCC and the YM2413, `x68k` for the YM2151,
  `pc88` for the YM2203, YM2608 and YM2610 (and an AY's songs, after
  msx). A channel goes to its own chip's part there. The SSG's mixer
  (the wave macro, `20xx`) is `:mode tone|noise|both|env`, its noise period
  (the duty macro, `21xx`) `:noise-rate`, each a `(macro …)` where it moves;
  the hardware envelope is `:env` with its shape (`22xy`, the ex2 macro)
  and its period — `:env-rate note` with an `:env-semi` for the
  auto-envelope (`29xy`, ex3 : alg), else `:env-rate` in Hz (`23xx`
  `24xx`, ex5). The SCC's wavetables are `def-wave`s as the PC Engine's
  are, its volume linear. A YM2413 instrument is its ROM voice by name
  (`piano` …) or a 2-op `def-fm` of the FM-PAC's words; its drums mode
  goes to `rhythm1`–`rhythm5` (`kick` `snare` `tom4` `ride` `hat`), at c4,
  beside `fm7`–`fm9`, which share its channels in turn. The YM2608's rhythm goes to pc88's
  `rhythm1`–`rhythm6`, with the RX5 kit imported to stand in for a
  rhythm ROM not loaded; the ADPCM is left out. On x68k DT2 comes along
  and channel 8's noise (`10xx`, the duty macro) is `fm8`'s `:mode noise`
  with its `:noise-rate`. The SSG's and the YM2413's volume column and
  macro are 3 dB steps, the rhythm's 0.75 dB.
- A **Genesis** module's channels keep their places on `md`, as Furnace
  plays them — FM2 on `fm2` though FM1 is empty, SQ2 on `sqr2` (the noise
  follows `sqr3`'s period), channel 3's operators on `fm3` — and another
  chip's take what is left.
- **The SN's noise** on `md` keeps Furnace's mode: it starts on tone 3's
  period (`:mode white3`), `20xy` sets it, and in a fixed mode the note's
  name picks the rate (C, C#, D: `white2`, `white1`, `white0`; another
  note leaves it). While it follows tone 3 a note is that period, the
  song's `:noise-rate` — Furnace's own number, its top notes down to
  period 1 — said again at every note where SQ3 plays too, since its notes
  write the same register. A Master System module, and a Furnace one whose
  chip has no easy noise, take every note's period from its pitch. The
  noise track's notes are all `c`: their pitch is not read. An
  instrument's arpeggio macro and noise-mode macro that move under a note
  are the note's `(macro :noise-rate … :mode …)`, a drum's fall; so is a
  slide or a vibrato while it follows tone 3, the periods its pitch moves
  through a frame at a time. One under an instrument's arpeggio macro, and
  a portamento, are left out (the log counts them).
- **The DAC and the legacy sample mode.** A Genesis module's FM6 notes that
  play samples go to `pcm1`, as `md` plays them. FM6's FM notes move to an
  `fm1`–`fm5` no channel takes (the log says which), or else stay on `fm6`,
  which they take in turn with the DAC's notes (language.md §16). A sample instrument's note plays
  its sample. In a DefleMask module, or a Furnace one of a format before
  239 (which Furnace converts the same way), `17xx` turns FM6's sample mode
  on and off, and a note plays sample 12 × bank + its place in the octave
  (`EBxx` the bank) at the sample's rate, as an NES module's DPCM channel
  always does. Each sample is a `def-pcm` in one wav, `<song>-dac.wav`
  (`-dpcm` on `fc`), read as Furnace reads it, its amp and pitch applied.
  FM6's pan (`08xx`, Furnace's `80xx`) is the DAC's too: once the channel
  pans, each sample note carries the side in force as `pcm1`'s `:pan`.

**VGM.** A VGM is a log of register writes, so its notes are rebuilt from
them: a key-on starts a note, a key-off ends it.

- On the YM2612, YM2203, YM2608, YM2610 and YM2151 the voice is the
  channel's registers at the key-on. A file with a YM2151 asks for its
  **Target**: x68k (the default when the YM2151 is its only tone chip) keeps
  the eight channels on `fm1`–`fm8` (on their own numbers when they all
  fit), DT2 as `:dt2-N`, channel 8's noise as `fm8`'s `:mode noise` — its
  voice whole, its period as `:noise-rate` — and an OKIM6258's or OKIM6295's
  samples on PCM8's `pcm1`–`pcm8`, whole; md fits them to the Mega Drive, drops DT2 and reads
  the noise's period as the nearest `:mode white0`–`white2`. The
  carriers' TL is taken relative to the voice's loudest use and the rest
  becomes `:vel`. The SSG and the SN76489 become `sqr` and `noise` tracks;
  the OPL chips give notes on a stand-in voice. The YM2413's notes keep
  their voice, read on four operators: a ROM voice by its name (`piano`), a
  VRC7's ROM voice (its YM2413 clock's bit 31) as `vrc7-1`…`vrc7-15`, the
  user voice as `opll-user-01` … each as it stood at the key-on, at the
  channel's volume (3 dB a step). A note keeps
  the pitch it played: its cents off the semitone (a chip tuned off A440, a
  driver's table, a step after the strike) are a `:pitch` on it, to 5. A
  header that gives a chip no clock gets the chip's usual one (some
  arrangements leave it 0).
- A file with a YM2608 or YM2203 can be the **PC-8801**'s score
  (`:target pc88`), and one with an AY-3-8910, an SCC or a YM2413 the
  **MSX**'s (`:target msx`) — each the default when that chip plays every
  channel. There the
  SSG is the machine's own: each channel keeps its noise (`:mode noise`, or
  `:mode both` with the tone) with the song's `:noise-rate`, so the shared
  noise row is not offered — a note on the noise alone struck again where
  its level and a new noise period are written together (a drum stepping
  through two colours is two notes; a period another channel sweeps is
  not one) — and its hardware envelope comes back as `:env`
  — the shape — and the song's `:env-rate`: `note` where the period follows
  the notes (a buzzer, `:mode env`, at its own pitch; a tone whose period
  sets it, with `:env-semi` / `:env-detune`), else the cycle in Hz. A note
  the driver does not start the envelope over for runs it on, slurred. On
  md the envelope has no sound — the log counts the notes on it, which play
  at their level — and a buzzer plays as a square at its pitch. A YM2413
  is the MSX's FM-PAC: its channels go to `fm1`–`fm9` by number, a ROM
  voice by its name, a user voice a 2-op `def-fm` in the chip's words
  (`opll-user-01` …). Its rhythm mode is a row per sound (`YM2413 rhythm
  BD` … `TOM`), on the FM-PAC's `rhythm1`–`rhythm5` under its kit role at
  the pitch its channel was tuned to: a tuning moved while it rings is a
  `:pitch` macro (a kick's fall), a key-off before the next hit its gate
  (`:mode gate`); its channels 7–9 give no tones then. Elsewhere the
  sounds are the RX5 kit's, as the YM2608's below.
- The **YM2608's rhythm** is a row per ROM sound it keys (`YM2608 rhythm
  BD` … `RIM`), its hits counted with the onsets the tempo is read from. On
  pc88 each comes back on its own `rhythm1`–`rhythm6` track under its kit
  role (`kick`, `snare`, `ride`, `hat`, `tom4`, `rim`; on msx the FM-PAC's
  `rhythm1`–`rhythm5`, without the rim), its level the
  chip's total and own level as `:vel` and its pan the hit's; a hit lower
  than the IL reaches (23 dB down) plays at that floor. On md the sounds are
  the RX5 kit's on `pcm1`, as a mucom88 import plays part G: one `:prio`
  layer a sound, a hit dropped while a higher one rings, levels against the
  loudest hit — and fm6 shares the DAC with the PCM in turn. Either way the score imports
  `presets/rx5`, which on pc88 stands in for a rhythm ROM not loaded.
- A wavetable chip's channels — the SCC's (an MSX file, `:target msx`) and
  the HuC6280's (a **PC Engine** file, `:target pce`, the default when it
  plays every channel) — go to the target's `wave` channels, each keeping
  its number. Each distinct wave they start a note with becomes a
  `def-wave` (`wave-01` …), named where a track's wave changes. On the
  SCC a wave rewritten under a sounding note steps a frame at a time as a
  `(macro :wave …)` (`wmac-01` …: a driver's frame of a noisier wave as a
  strike, a timbre stepping through waves); on the HuC6280 it is not
  followed. On the SCC a key let
  go and taken again within 2 ms is no new note (a driver dropping every
  key for a moment as one channel starts), and a level jumping up three
  steps or more is a new one (the next note on a channel kept keyed). A HuC6280 channel on
  its noise is a row of its own (`HuC6280 CH5 noise`) that goes to
  `noise5` / `noise6` at the rate it played, and where a channel plays
  both, the row with more notes keeps it. Its left and right levels come
  back as `:pan` with the note (a pan moving under a note is not
  followed). Its LFO comes back on `wave1`'s notes — its mode their `:fms`,
  its speed the song's `:lfo-freq`, each where it moved (its reset is
  counted, not followed); its DDA is counted. On md the waves play on a
  `presets/waveforms` stand-in and the busier noise on `noise`.
- A **Game Boy** file (`:target gb` by default) goes to `sqr1`, `sqr2`, `wave`
  and `noise`. Its hardware envelope comes back as a `:vel+` envelope, its
  length counter as the note's end, its sweep as the pitch moving under the
  note, a level moved without a trigger as a level under the note, and NR50's
  fade as level. A channel taken off both sides (NR51) is a rest. A wave comes
  back as a `def-wave` at a note; rewritten under a note it is not followed.
- A **Famicom** file (the 2A03, `:target fc` by default) goes to `sqr1`,
  `sqr2`, `tri` and `noise`, each keeping its place. A pulse's duty comes
  back as `:duty` (12.5 / 25 / 50 / 75 % as 2 / 4 / 8 / 12), its sweep as
  the pitch moving under the note (a bend; a sweep that mutes a high
  period, a silence): a duty
  macro's steps through a note's first frames are its attack, and the note
  takes the duty it settles on; one moved later under the note starts a
  new note. Its hardware envelope comes back as a `:vel+` envelope,
  its length counter as the note's end. The channels start enabled (a rip
  of an NSF often leaves out the player's `$4015`), and the 2A03's pitches
  are read as its clock gives them (no tuning estimate). The triangle
  has no level, so its notes say no `:vel`; a note ends where its linear
  counter runs out, and a `$400B` starts a new one except in a glide (a
  drum's fall crossing a high byte). The noise's notes are its rates (c2 the slowest) with
  `:mode white` or `periodic`. The DMC's samples come from the memory
  blocks the file carries, each hit's the memory as it stood (a bank
  switched is another sample), decoded to one wav and `pcm1`; a sample the
  driver loops is a `:mode loop` note. On md the triangle is an FM
  channel's on `wave-triangle` (the SN76489 stops at 109 Hz, above a
  triangle's bass and drums), a tone channel past `sqr3` (a Sunsoft 5B's)
  goes to a free FM channel, the
  noise's modes the nearest `white` / `periodic` rate, and the duties are
  left out; the DAC written on and on by the CPU (a PCM the game streams)
  is counted, not imported.
  The Disk System's channel (the FDS: the 2A03's clock with bit 31) goes
  to `fds-wave`. Its 64-step memory is a `def-wave` — 32 steps where each is
  held twice, and on a 32-step chip's `wave1` (msx, pce) every other step —
  rewritten under a note a `(macro :wave …)`; its gain is `:vel`, its
  volume envelope a `:vel+` envelope; a note starts where the pitch and the
  gain are written together (the gain up or the pitch a semitone away), or
  the pitch jumps with the modulation set. The modulation a note starts
  with is the song's `:lfo-wave` (a def, `lfo-01` …), `:lfo-freq` and
  `:lfo-pmd`; a depth moved under a note (a delayed vibrato) is written
  where it moved, the note tied on there (`~`), its envelope and release one
  macro through the tie. A rate swept under a note, the modulation's own
  envelope and the pitch it bends are left to the chip (on msx and pce,
  left out).
  A YM2413 whose clock has bit 31 set is the VRC7: on `fc` its channels go
  to `vrc7-fm1`–`vrc7-fm6` by number, a ROM voice by the VRC7's own name
  (`wurly` …), a user voice a 2-op `def-fm` in the chip's words
  (`opll-user-01` …); elsewhere it plays as a YM2413 does, on 4-op voices.
  An AY beside the 2A03 is the Sunsoft 5B: its channels go to `5b-sqr1`–
  `5b-sqr3` as an MSX's SSG goes to `sqr1`–`sqr3` (its noise a channel's
  `:mode noise`, its hardware envelope `:env`). A YM2149 the file runs with
  its divider pin low (the 5B's) plays at half its clock. The MMC5 and the
  N163 have no VGM slot.
- A pitch moved during a note is followed — untick it to keep only the
  struck pitch. A jump it then stays at is a new note, slurred (`~`); a
  wobble is a vibrato, a shared `(def vib-40-10 (macro :pitch (sin -40..40
  :len 10f :phase 64)))` (depth to 10 cents, period to the frame, from its
  centre the way the note went: `vib-…-down` the other way); any other move — a
  scoop, a fall — a few `linear` lines, a `(def bend-NN …)` once two notes
  share it (a note cut short shares a longer one's).
- An SCC+ log (K052539) reads as an SCC's, on `wave1`–`wave5`. Its channels 4
  and 5 have a wave each, and `:target msx`'s share one, so a song that uses
  both differently loses one's timbre; the log says so.
- A level that moves during a note — the driver's envelope on the PSG, a
  carrier TL it steps on the FM — becomes a `:vel+` macro in a shared def
  (`(def env-01 (macro :vel+ [0 -1 -2 #sus -3 #rel -5 -7]))`), the note's
  `:vel` its loudest point. A level held four frames or more is the `#sus`,
  and on the PSG what follows it is the release, so the note is keyed off
  there and plays it as `#rel` — unless its pitch still moves there: a
  macro's loop ends at the key-off, so such a note stays keyed to its end. A
  note cut short names the shape it is the start of.
- A YM2203 set to another prescaler ($2D–$2F, as 1943 sets its pair) sounds at
  the pitch that gives.
- A note held over the loop point ties into it when the song's end holds that
  pitch too, as the file plays it; otherwise it starts over there.
- Time is kept, not read as beats: the score runs at 150 BPM, a tick
  1/240 s (a frame four ticks), and each note sits where the driver wrote
  it and lasts as long as it sounded — a rest after it where it was keyed
  off before the next. A groove, a swing, a tempo of the driver's own timer
  play as they did (to 2 ms on a timer not of the frame), which a beat grid
  would bend. An import is a performance to listen to and to take voices
  and pitches from; the bar lines are marks a 4/4 bar of 150 BPM apart, not
  the song's. The file's loop becomes `#top … (go top)`, at the first note
  within a frame of the point the file marks (a driver marks it a moment
  off the notes it goes back to).
- **Edit ▸ Tap Tempo** writes a VGM or NSF just imported again on a beat of
  your own, for as long as that score is open. Play the song and tap at least
  four beats (the button, or a MIDI key); the first tap is a beat, a bar's first
  with bar lines, so a pickup is where you start. The onsets then hold the taps
  to the song's tempo, near what was tapped, so a tempo is never read as its
  double or half; ×2 and ÷2, the beat and frame moves and the BPM box correct
  it by hand, and Click sounds the score's beats. A note within **Snap** of the
  **Grid** lands on it, since that much is the driver's frame; one further off
  stays where it is, so a groove is not corrected, and a gap of up to half a
  step closes. **Shuffle** takes a `:shuffle` value, offered where it brings
  more notes onto the grid; **Gate −** cuts every melody note by that many
  frames. **Bar lines** are off by default, as a song may change its meter:
  without them repeats do not fold, and with them a song folds on the bars set.
  On a score with no such song behind it the panel's controls are off.
  Each change writes the score again, one undo; **As imported** goes back. The
  settings are the score's `; Timing:` comment, and a song set before offers
  them under **Last settings**. One tempo a song: where it changes, the status says how
  long the beat held.
- An SSG level becomes `:vel` by its decibels (the SSG's steps are 3 dB,
  `:vel`'s 2 dB), so a decay keeps its depth; the quietest levels (under
  `:vel`'s 30 dB) sit at its floor.
  A tone above hearing (a period of 0 to 5) counts as off: a driver sets
  one to hear the hardware envelope alone (a kick's click). What a driver
  writes within 2 ms of a key-on — the mixer, the shape — is the note's
  own, its pitch as it then stands.
- The YM2612's DAC comes in as a `pcm1` track (the `YM2612 DAC` row). The
  VGM's PCM data bank becomes one wav, `<song>-dac.wav`, and each place the
  driver starts a sample from is a `(def-pcm dac-NN … :offset … :frames …)`
  slicing it, at the rate most of its hits play (`:rate`); a hit at another
  rate is that many semitones off, and each hit lasts to the next. Seeks with
  `8n` writes and DAC stream control both read, and so does a hit the
  stream plays on into without a seek — where the driver turns the DAC on
  again, or a few bytes written straight to it start one (Revenge of
  Shinobi's). A seek a few bytes into a sample (a driver a byte late) is
  that sample's. A DAC written byte by byte, without a data bank, does
  not read — nor can a driver's own mix of several samples be split again.
  FM6 is the DAC then, so its track is dropped. The DAC comes out on FM6's
  left and right bits, so where the song moves them its hits take that pan
  as `pcm1`'s `:pan` (language.md §16).
- An arcade, X68000 or PC-8801 chip's PCM comes in too: **SegaPCM** (System
  16, X, OutRun), the **YM2610's ADPCM-A and ADPCM-B** (Neo Geo, Taito), the
  **OKIM6295** (CPS1 and many others, whose four voices fit PCM8 beside a
  YM2151 on `:target x68k`), the **K053260** (Konami) and the **C140** (Namco
  System 2, its 24 voices fitted to PCM8's 8), the **X68000's OKIM6258** and the **YM2608's ADPCM-B** (its RAM image, data
  block 0x81, or the bytes a driver loads through the chip). Each of its
  channels is a row (`pcm1–3` or drop);
  the sample data the file carries is decoded into one wav,
  `<song>-pcm.wav`, sliced by `(def-pcm sega-NN …)`, `pcma-NN`, `pcmb-NN`,
  `oki-NN`, `k053-NN` or `c140-NN` defs — one gain for the song brings its loudest sample to full
  scale, though the X68000's samples still come in a little quiet (a `:fx`
  `comp` on its defs raises them), and on PCM8, beside a YM2151, at the chip's own level against the FM, far
  enough below full scale that what sounds at once does not clip — and each
  hit's level becomes `:vel` (the loudest hit 15). A hit stopped before its
  sample's end is a `:mode gate` note, a level a driver moves under a hit a
  `(def pcm-fade-NN …)`, and one sound doubled across voices (a stereo pair) is
  one note.
  **PCM voices** picks how many of pcm1–3 the score uses — the rate the
  driver plays them at — and starts at the most that ring at once, three at
  most. With as many voices as channels, a channel is a track; with fewer,
  each hit takes a free voice, or cuts the sound that began longest ago —
  never an ADPCM-B note, the one melodic part — and the log counts the hits
  cut. A sample too long to bake into one 32 KB bank at its lowest pitch is
  cut to fit; a hit's pan is not imported (the DAC has one pan, fm6's,
  for every voice). With PCM in the
  song, FM is offered fm1–fm5; the YM2612's own FM6, which plays where the
  song turns the DAC off, takes `fm6` in turn with the PCM when fm1–fm5 are
  full, each PCM step ending where the song hands fm6 back. A song whose log
  never turns the DAC on was on the DAC throughout: its FM6 is not read. On pc88 the YM2608's ADPCM-B is `pcm1`
  again: a note per key-on at its Δ-N's pitch, its level the register's as
  `:vol` (at `:vel 15`, as a mucom88 part K) and its pan the hit's — what the
  driver writes just after the key-on (level, pan, Δ-N) counts as the
  hit's; a level moved while it sounds is not followed. The YM2608's rhythm
  on md then takes the next voice.
- QSound and the other PCM chips and a C219 (the C140's later ASIC) are not
  imported — the log
  names each VGM command it skipped — and neither is a second chip, a second
  YM2203 aside, whose channels are read as more of the first's; the log reports them. (A tempo change within the song needs nothing: the notes
  keep their times.)

**NSF (Famicom).** An NSF (`.nsf`, NSF2, `.nsfe`) is a song's own code —
its driver and its data — so each song is run, on a 6502, and what it
writes to the sound chips is read as a VGM's writes are (above): the same
rows, the same dialog, notes at the times they were written. An NSF of
several songs opens as the folder of them, as an archive does: each song is
a file of its own under `File > Files in Folder` — `game #03 Title.nsf`, in
the order the file plays them, its NSFe / NSF2 name where it has one — the
one it starts on converts, and ← → go on to the next. An NSF in a folder or
an archive lists its songs there the same way. Every chip the header names comes in on its own `fc`
channels: the 2A03, the **VRC6** (`vrc6-sqr1`, `vrc6-sqr2` with their duty
in sixteenths, `vrc6-saw`), the **VRC7**, the **FDS**, the **MMC5**'s pulses,
the **N163** (its channel 8 on `n163-wave1`, down from there) and the
**5B** — the VRC6, the MMC5 and the N163 come in no other way, since VGM has
none of them. A DMC sample is the memory as the song's banks map it when the
hit starts.

- NSF has no length. The song runs until its state comes round — RAM and
  banks as they were at an earlier frame, a loop exact by construction —
  or, for a driver with a counter of its own, until its writes repeat for two
  periods; the loop starts on the first frame there that writes something
  new (a note starting, not a held one). A song whose writes stop changing
  ends there and does not loop. With neither, it is cut at five minutes (or
  its NSFe / NSF2 length) and the log says so. **Loop** keeps the loop the
  run found.
- An N163 wave is 4-bit samples of any length; on `fc` it is a 32-step
  def-wave at the pitch the chip played — a shorter wave stretched, a longer
  one read every few samples (the log says so) — and with six channels or
  more the score's waves are 16 steps, as language.md §19 says.
- Not run: an NSF2's IRQ and non-returning init (the play routine is called
  a frame at a time), the MMC5's PCM and a `$4011` the CPU writes on and on
  (counted in the log, as a VGM's).

**MDX (X68000) and MGS (MSX).** A song compiled for MXDRV (`.mdx`) or
MGSDRV (`.mgs`, MGSARC's compressed form too) is played as its driver plays
it — repeats unrolled, each track up to its own loop point or its end — and
written for the song's own machine: an MDX as an `x68k` score, an MGS as an
`msx` one (or, as its Target, General MIDI's: above). Either one's
Target can also be any other machine: `md`, `pc88`, `x68k`, `msx`, `pce`, `fc` or `gb`.
The song is then moved from its own machine's score onto that one at the
words' level, as Edit ▸ Convert to Machine… moves a score (below). A row
per part (an MDX's FM A–H and PCM, an MGS's PSG, SCC, FM and FM rhythm)
takes it to a channel or drops it, and the log names each change by the
part's name. Both count in clocks, 48 a quarter, so the timing is exact (no
tempo is estimated); an MDX whose notes sit on another grid (176-clock
bars: 44 a quarter) is read on that one, its notes 8ths and 16ths and its
tempo scaled to match and the tempo commands become `:tempo`. Each track keeps
its own loop, `#top … (go top)`, as the drivers loop each track on its own.

- **MDX:** FM A–H go to `fm1`–`fm8`, each voice a `def-fm` with its DT2 (and
  the track's `MH` sensitivities as `:fms` / `:ams`); `v` / `@v` become
  `:vel` (0.75 dB a TL step), `p` `:pan`, `q` / `@q` `:gate-ratio` / `:gate-cut` on
  notes written their whole length, `&` a tie or slur, `k` a late key-on,
  `D` `:pitch`, `_` a portamento — one that lands on a note as that note
  glided to from its own over the length (`c_e` as `(glide c4 T) e`), else a
  `:pitch+` line — and the software LFOs (`MP`, `MA`) `:pitch+` / `:vel+`
  curves in MXDRV's phase (under an `MD` restarted at each key-on, that many
  clocks late; without one running on from the `MP` / `MA`, so each note's
  curve starts at its `:phase`, to a sixteenth of the cycle), each one
  written twice or more a def named by its curve
  (`vib-tri-19-24t`, `bend-up200-24t`, `trem-…`), `MH` the OPM's LFO words (its sync a track's `:lfo-sync on`), and track H's noise (`w`, or `y$0F`)
  stays on `fm8` as its `:mode noise` / `:mode tone`, the voice whole — a
  hi-hat keeps its envelope. A track with no notes that only sets the tempo — a
  loop dithering it between two Timer B values, for one in between — becomes
  its average, one `:tempo`. The ADPCM — one track, or eight under PCM8 — plays
  the song's PDX: pick (or drop) the `.pdx` together with the `.mdx`; its
  samples are decoded into one wav, `<song>-pdx.wav`, a `def-pcm pdx-NNN`
  each, held in memory until Save writes it. Their `v` is PCM8's volume, as
  MXDRV sets it: `v8` the sample as it is (`:vel 15`), louder above — the
  loudest a sample plays at becomes its def's `:fx [(gain …)]`. Without the
  PDX the PCM tracks are left out, and the log says so.
- **MGS:** read as MGSC 1.11's reference (MGSC111.TXT) defines the MML,
  and held to MGSDRV itself where the reference leaves numbers open (the
  pitch tables, the tempo's frames, the envelopes, the detunes).
  The PSG goes to `sqr1`–`sqr3`, its mixer (`/`, or the mode an `@` sets)
  as `:mode tone | noise | both` and `n` as `:noise-rate`, `s` and `m` as
  the hardware envelope's `:env` and `:env-rate` (`v` turns it off); the SCC to
  `wave1`–`wave5`, each `@s` wave a `def-wave scc-NN`. `v` is `:vol` (the
  SSG's and the OPLL's 3 dB steps; 0 until a `v`), on the SCC `:vel` in
  eighths of a step, its sixteen linear levels exact, under `:vol 31`.
  A tone's envelope — the `@e` or `@r` of its number, or the one `@e<n>`
  puts in — is a `(def vol-… (macro :vol …))` at that `v` (on the SCC a
  `(def env-… (macro :vel …))`), frame by frame
  (`n:c` held, `n=c` moved to, `[ ]` the sustain loop); `@r`'s RR, or `k`
  on the PSG and the SCC, is its release after `#rel`, written as its level
  steps, and an `@e`'s `\` steps a `(def bend-… (macro :pitch+ …))` — its
  noise and mixer steps a note's `(macro :noise-rate …)` and `(macro :mode …)`,
  and its `@n` steps on the SCC a `(def wmac-e… (macro :wave …))` of its
  waves (on FM the note keeps its first voice, said). The FM-PAC goes to `fm1`–`fm9`
  (`fm1`–`fm6` beside the rhythm, `#opll_mode 1`): `@0`–`@14` are the ROM's
  voices 1–15 (`violin` …, as `@#` assigns them), a tone on the original
  voice its `@v` as a `def-fm mgs-vNN` on the OPLL's words; `so` / `sf` are
  `:sus`, and `q0` holds a note to the next `/`. `q` is `:gate-ratio` on notes
  written their whole length, `&` a tie or slur, `\` / `@\` `:pitch`, `h` a `:pitch+` triangle — one `(def vib-…)`
  a setting, its depth the middle of its notes' swings (in cents a setting's
  swing grows with the pitch) — `_` a portamento as `(glide <base> T)` over
  the note (MGSDRV's slide is a line on the frequency, the glide's on the
  cents; a track's first note, which never glides, keeps it as a `:pitch+`
  line) and `p` a fall. The rhythm track goes to `rhythm1`–`rhythm5`, a track a
  sound (`b s m c h` as `kick snare tom4 ride hat`), each hit ringing
  to the sound's next (`kf`: keyed off at the next hit of any, `:mode
  gate`), `v` and `vb` … `vh` its `:vol`. `y` is read where MGSDRV reads
  it: the user voice's registers as the OPLL's words after its `def-fm`,
  the PSG's mixer and noise, the rhythm's levels and tunings (a hit's
  note, c4 the chip's datasheet tuning). A `y14` that turns the rhythm on
  outside `#opll_mode 1` makes `fm7`–`fm9`'s notes its hits: `fm7` the kick,
  `fm8` the snare and hat, `fm9` the tom and ride, each at its note's pitch
  with its pitch moves, its gate and its `v` (the hat's and the tom's level
  their channel's `@`), less the sounds the `y` holds keyed. The log counts
  what was left out.

**A MIDI, VGM, NSF, MDX or MGS import is structured** (a MIDI, VGM or NSF import's
dialog has **Fold repeats** to untick, for one bar after another): bars that
repeat back to back become `(x n …)`, a run that comes round once more cut
short becomes `(x n A (break) B)`, and a run that comes back elsewhere
becomes a `(def fm1-a …)` named in place. Bars match
when they play the same — velocity compared at its 16 steps. A part that
plays behind the beat (an echo a 16th late) has every bar tied on from the
last; its repeats fold as `~ (x n … ~)` — the `~` before the loop ties the
first pass on, the one ending it each pass into the next. A def states the
voice, octave and velocity it starts with; a loop body states a voice only
where one changes — on the way in, or coming back round from its end. Where
a MIDI file timed by its notes gives no bars, the meter
comes from how the song repeats: 3/4 where the song comes back every three
beats clearly more than every four, 4/4 otherwise. The downbeat comes from
the drums (GM's kick and snare) where a 4/4 song
has a backbeat: the duller drum of the pair on 1 and 3, the other on 2 and
4 — 1 rather than 3 where clearly more long notes start on it, as chords
change on 1 — and a pickup where the song starts before that 1. With no backbeat to go
by the first bar starts at the first note; a change of meter within the
song is not read. On a PCM or ROM rhythm
track a hit is cut at the bar line (and the loop point) rather than tied
over it: a shot plays out whatever its length.

Several files at once are fine. Everything except opening a document appends at
the cursor, so a handful of `.dmp`s or `.wav`s lands as a block of defs — press
**Build** to apply them. Only one document can be open, so a multi-score drop
opens the first and turns the rest into `(import …)` lines.

**Paths follow the opened folder.** A file dragged out of the folder you opened
with `File > Open Folder…` is written with its correct folder-relative path
(`"sounds/kick.wav"`) — something the file picker cannot do, since a picked file
never reveals its directory. A file dragged from anywhere else gets its bare
name and is held in memory, so it works immediately; move it next to the score
and reopen the folder to keep it after a reload.

---

## 24. Typing help in the live app

### Brackets

Typing `(`, `[` or `"` inserts the closer too, with the cursor between them.
Typing the closer yourself steps over the one already there rather than adding
a second, `Backspace` on an empty pair removes both, and typing a bracket with
text selected wraps the selection instead of replacing it — so
`(x 16 c _ g _)` can be built by selecting `c _ g _` and pressing `(`. `'` is
an ordinary atom character in MMLisp and is left alone.

The form the cursor sits in is highlighted: both of its brackets, plus a faint
fill over the whole form when it is on one line. A form spanning several lines
(a track, a long `def`) shows only its brackets, so the highlight never floods
the editor.

An unclosed `(` / `[`, or a closer with nothing to close, is underlined in the
error color and counted in the badge at the top-right of the editor; click the
badge to jump to the first one. Nothing is repaired behind your back — where a
missing bracket belongs is a guess, and in a score a wrong guess silently
changes what plays. **Edit ▸ Close Open Brackets** (`Cmd/Ctrl+Alt+]`) closes
them on request: it appends, at the cursor, the closers for every form still
open there, innermost first. Reformatting (**Edit ▸ Format Source**,
`Cmd/Ctrl+Shift+F`) is the fastest way to see whether the structure is really
what you meant.

A compile's errors and warnings are listed in the log under the editor, each
with its line and column: click one and the cursor goes there. One from an
imported file names that file, and its place is in the file, not the score.

### Selecting by form

`Alt+↑` grows the selection one step outward — the contents of the form the
cursor is in, then that form including its brackets, then the next level out.
`Alt+↓` retraces the same steps inward. Combined with bracket-wrapping, this is
the quick way to restructure: `Alt+↑` until the phrase you want is selected,
then `(` to wrap it and type the head.

### Looping a selection

**Edit ▸ Loop Selection** writes the loop for you. With
notes of one channel selected, they become the loop: `#loop` goes in front of
the first and `(go loop)` after the last, widened to whole notes and forms so
nothing is split (selecting the whole channel writes `#top` instead). With a selection across channels — or just the cursor in a
channel — each channel it touches loops whole, `#top` at its head and
`(go top)` at its end (a channel written in several forms loops across all of
them; one that already ends in a `go` is left alone). On a channel with
`:prio` layers the loop belongs to a layer: the cursor's layer, or each layer
the selection touches — and layers that loop must start and end together
(`E_PRIO_LAYER_LOOP`, which the log repeats). The log says how long
each loop is in bars, since channels that loop at different lengths drift
apart, and warns when notes follow a loop and so never play. It is one undo
step.

### The Logical Editor

**Edit ▸ Logical Editor** picks source notes by a condition and acts on them
at once. On desktop it opens at the end of **Params** and scrolls into view.
Its checked menu item toggles it closed; the heading's **×** closes it too.
Click the heading to shrink it without closing. Existing parameter sections
keep their places, and the keyboard stays below the scrolling panel.
On a phone the same controls open in a small floating window so the source
stays visible.

- **Scope**: the selection, the layer the cursor is in (its channel at its
  `:prio` — every form of it, since they append), the channel with all its
  layers, or the whole score. Notes a higher `:prio` layer hides count too:
  they are in the text even when they do not sound. The target follows the
  current source selection or cursor, while the chosen Scope stays set.
  An empty selection or a cursor outside a channel has no target.
- **Condition**: written pitch (any note, a note name in any octave, a range such as
  `c4`–`b4`, or rests), length (`=`, `>` or `<` a length written as the score
  writes one — `8`, `4.`, `96t`, before shuffle, not gate time), and
  **Voice / sample / wave**: a name used by the score, including imported
  definitions, built-in FM voices and named waves (`snare`, `lead`, `piano`,
  `saw`). A wave expression or wave macro is not treated as one named wave;
  select **Any** to include those notes. The condition describes the score's
  named sound selection, not changes to the hardware's shared voice or wave
  memory. A name removed from the source stays selected with zero matches.
- **Do**: **Select** creates multiple source selections from the matching
  tokens without changing the score. Shared and tied/slurred tokens can be
  selected too; each source token is selected once. Scope **Selection** uses
  all selected ranges, so it can narrow those selections further.
  Other operations delete (leaving a rest, so nothing after it moves, or closing up),
  set / add to / multiply the length, **transpose** by semitones (a note that
  crosses an octave is written `> c <`, so its neighbours stay put, and
  neighbours that cross together share one: `> c d <`), or **reverse** — the run from the first
  matched note to the last, rests and all, played backwards, in each layer on
  its own. A reversed note
  is written out in full (`> e+8 <`), so the notes around it keep their octave
  and sample. For reverse, all notes/rests in the affected interval are marked,
  including those between the first and last match that do not meet the
  condition. FM voice and wave switches stay in place.

Notes in a `def` or a counted loop are **shared**: one token plays in several
places, so editing it changes all of them. They are marked with an outline and
left unchanged unless you tick *Include shared notes*; reverse never touches them.
Editing operations leave tied and slurred notes unchanged too, including a
shared token tied or slurred at any of its uses; Select includes them.
The status distinguishes matched
tokens, tokens that will change, and exclusions. Only plain note/rest tokens
in the current source are editable: generated forms such as `(note …)` and
notes in imported files are excluded. A tuplet's notes transpose and turn into
rests, but their length is their share of the tuplet, so the length operations
and Remove leave them alone. Reverse refuses an interval containing
unsupported notation — a tuplet, a loop, a `def`'s notes — rather than skipping
it silently.

On desktop, **Apply** keeps the tool and its conditions
open. An edit is one undo step; Select focuses the source without adding a
source-edit undo step. Source edits and Undo/Redo refresh the targets;
Apply is unavailable while the current source is being analysed, or until an
invalid score or operation is corrected. A voice's `:key`
does not shift a transposed note a second time. Closing dismisses the tool and its highlights;
use Undo to revert an applied edit. On a phone, Apply closes the window.
Build to hear the edited score, as with other source edits. Opening a different
score closes the tool. Escape closes it while focus is inside it; source-editor
shortcuts keep their normal meaning.

### Converting to another machine

**Edit ▸ Convert to Machine…** puts the open score on another machine:
`md`, `pc88`, `x68k`, `msx`, `pce`, `fc` and `gb` take one another's scores
at the words' level. The voices, loops, gates, curves and comments stay as written;
only what the other machine lacks changes. Every machine's score can also go
to General MIDI, read as it plays (as a song import's last Target is, above).
A General MIDI score goes onto any machine through its own MIDI, in the
dialog File ▸ Import ▸ MIDI shows — the rows, the timing, the loop (ticked
when the score loops).

Under the machine, its boxes say which of it you have — the machine the
conversion fills, and the channels the rows offer:

| Machine | Boxes | Off |
| ------- | ----- | --- |
| `fc` | VRC6, FDS, MMC5, Sunsoft 5B, VRC7, N163 (all off) | the 2A03 alone |
| `msx` | SCC, FM-PAC (both on) | the PSG, and the SCC or the FM-PAC left |
| `pc88` | Sound Board II (on) | `fm1`–`fm3` and the SSG: drums onto its noise |
| `x68k` | PCM8 (on) | one ADPCM voice, `pcm1`: samples its `:prio` layers |

They are kept for the next score or song (each machine its own), and every
song import's Target reads them too. Off, the score is still the machine's
(`:target pc88` writes the YM2608 as ever); only the channels it fills are
fewer.

The dialog has a row per channel the score writes, each going to one of the
machine's channels or dropped:

- A channel the machine has, of the same kind, stays: `fm1` is `fm1`.
- FM past the machine's count (x68k's `fm7`, `fm8`), FM3's operator tracks
  and CSM where the machine has none go to an FM channel the score leaves
  free, else a square. On a 4-operator chip each operator track gets a
  one-operator voice made from the patch's (`kit-op2`); CSM's notes play as
  plain notes.
- Onto `md` with samples, `fm6` is left to the PCM (its DAC): a row on
  `fm6` goes to a free FM channel.
- FM rows past the FM channels left (x68k's eight, or six beside md's PCM)
  go to the squares, the backing ones first: not the bass, the melody or a
  drum played on FM (a part on one pitch), the quietest and then the one
  with fewest notes — so the lead and the bass keep FM wherever they were.
  With no square free, a row on `fm6` keeps `fm6` beside the PCM, the two
  taking it in turn.
- Onto `md`, a sample longer than one 32 KB bank holds at the lowest note it
  plays (the driver bakes each note's pitch at its engine's rate — the
  multi-bank one, since a sample that long puts the bank past one: about
  3.2 s at its own pitch with one PCM voice) has its `:frames` cut to fit,
  as a VGM imported onto `md` does; the log names them. Another machine plays it whole (the X68000's PCM8).
- A square goes to a free square, else to a free FM channel.
- The noise stays the noise. Notes a channel plays as noise by its `:mode` —
  x68k `fm8`'s `:mode noise`, an SSG square's `:mode noise` / `both` (a PSG
  drum) — go to it too, onto a machine whose squares cannot; its tone notes
  stay on its row's channel.
- A sample track that plays only kit roles (`kick`, `snare` …) goes to a
  machine's ROM rhythm (the PC-8801's, the FM-PAC's), and a ROM rhythm goes
  to sample channels playing `presets/rx5` under the same names.
- On the Famicom a cartridge (the VRC6, the VRC7 …) is filled when its box
  is ticked, as the machine's own channels are.
- The converted score keeps only what it plays: a def — a macro, a voice,
  a wave, a sample — that nothing names any more goes, as does one the score
  only kept (the log lists them). A mucom88 import does the same.
- A machine short of channels keeps the parts of a sound it has first —
  FM onto FM, a wave onto a wave, a sample onto a sample, as many as it has
  channels of that kind (less the one its bass line takes) — then the parts
  with the most notes, counted as they play: a loop's body as many times as
  it repeats, and an endless loop as often as it comes round while the
  longest part plays once (a bar of drums under a melody of many bars). A square is a square on every machine, so onto a machine of
  squares (the Famicom, the Game Boy) a song's squares and its FM parts
  count their notes alike. The song's bass — the part whose
  notes sit a fifth or more under every other's (of the parts down there,
  the one whose line stays lowest: a part that starts low and climbs is
  not it; a line doubled at the bottom counts as one, the louder part the
  bass, its copy the first to go) — is kept before them all,
  and on a machine with a channel for a bass line (the Famicom's triangle,
  the Game Boy's wave) plays there. Then the melody — of the parts moving
  in a tune's note lengths (not a run of 32nds), the loudest, or of the
  loudest the one clearly highest — before every other part, even one of
  the machine's own kind (an MSX song's FM lead onto the PC Engine, before
  its SCC parts). Parts alike name no melody. The log names both. Of
  parts with as many notes, the later channel goes first.
- Drums and samples past a machine's sample channels are not dropped: the
  beat's (the kick, the snare) keep a channel each, and the rest share one
  as `:prio` layers in the drums' order — a snare is kept before the hats
  however few its notes.
- Noise parts past a machine's noise channels share one the same way, as
  `:prio` layers, the busiest first (an AY song's three squares' noise
  onto the Mega Drive's one noise).
- A machine with no sample channel (the Game Boy) plays its drums on its
  noise, as `:prio` layers over the noise's own part: each a noise note of
  its own — a low clock for the kick, a bright one for the snare, a middle
  one for a tom, the brightest and shortest for the hats, a long bright one
  for a cymbal — under a level that falls away (`noise-kick`,
  `noise-snare`, `noise-tom`, `noise-rim`, `noise-cymbal`, `noise-hat`). A
  sample whose name says nothing (an MDX's `pdx-003`) is told by its sound;
  one that sounds as no drum plays nothing there.
- Drums onto the PC-8801's rhythm play from your YM2608 rhythm ROM;
  without it a score's samples under the roles' names stand in, so where
  the score has none for a role it plays, `presets/rx5` is imported for it,
  as a mucom88 import does (the score's own samples stay its own).
- A machine with no sample channel but a ROM rhythm (the MSX's FM-PAC)
  plays a drum track on it: each sample as the kit's role it is named or
  sounds as (an MDX's samples by their sound: kick, snare, tom, top
  cymbal, hat).
- The FM-PAC's rhythm releases at its gate; a sample's `:mode gate` is cut
  there, so onto samples its hits are shots, played out.
- A voice keeps the octave it sounds at: the one its tone repeats at, read
  off its main carrier's multiple and every operator loud enough to be
  heard (TL 40 or under) — a modulator at `:ml 0` sounds an octave down —
  and its `:key`, against its stand-in's.
- A conversion sets levels only where a machine needs them, by ear. The
  score's own samples, carried over, are too quiet on a machine whose DAC
  is weak: every one takes one gain, so they keep their balance with each
  other — `:fx […(gain 6)]` on `md`, `(gain 9)` on `pce` (what overshoots
  clips) — and the PC Engine's waves, loud beside them, come down by a
  `def-mod :ch […] :vel+ -4` line. A square playing an FM part (the Mega
  Drive's PSG, the PC-8801's SSG) comes down `-4` too. presets/rx5's kit, standing in for a rhythm, is
  loud enough: nothing changes beside it, and onto another machine nothing
  does. The score's own notes and defs stay as written; delete the lines
  to undo it.
- The PC Engine's drivers stream samples on one channel, so a score's drum
  and sample parts all go onto one DDA channel as `:prio` layers (§ Channel
  forms, language.md §1), a `:prio` each: the kick and snare first, then
  toms, a rim or clap, cymbals, and the hats last; each hit holds the channel a tick
  (`:gate 1t`, a shot plays out anyway), so where two strike at once the
  higher sounds, and otherwise the latest. The layers share the channel's
  one pan, so their `:pan` is taken out (a hat panned hit by hit would leave
  the kick where it last went): write one on the channel to move them all.
  The other five channels stay the melody's. A channel has one loop, so the parts sharing it must loop over
  the same ticks: those that do and play the most notes between them are
  kept, and a part looping on its own (a mucom88 song's part K beside its
  rhythm) is left out, said in the log.

A voice crossing between the FM chips with 4 operators (OPN, OPM) and the
OPLL's 2 (the FM-PAC, the VRC7) plays as follows:

- A voice named for an instrument — `piano`, `flute`, `synth-bass` …
  (the OPLL's ROM names, `presets/fm-roles`), a `gm-*` voice, the VRC7's
  own names — plays that machine's voice for it. That is the ROM's on the
  OPLL, and on a 4-operator chip `presets/fm-roles`' under the same name.
- The chip has one user voice for all its channels, so onto the OPLL one
  voice of the score's own stays as itself — the one that plays the most
  notes on its FM channels, named in the log — read as two operators: its
  main carrier under the loudest of that carrier's modulators, the rates
  halved to the chip's, a sustain rate as the percussive envelope; the other
  two operators and the detune go, said. Every other voice, an imported
  one, or a wave's, plays the ROM voice of its nearest plain shape
  (`clarinet`, `synth`, `flute`), and a def no track names then goes.
- An FM-PAC voice of your own goes onto a 4-operator chip as itself, read
  as 4 operators. Its vibrato and tremolo (`:vib`, `:am`, in the voice, on
  a track or in a macro) become the channel's `:fms 4` / `:ams 2` on the
  song's LFO, which `:lfo-rate 4` turns on (the OPLL's are fixed, about
  ±12 cents at 6 Hz and 4.8 dB).

A square on an FM channel plays the waveforms' square (the OPLL's
`clarinet`).

A wave memory's channels (the SCC, the PC Engine's, the FDS, the N163, the
Game Boy's `wave`) take FM, squares and one another's waves the same way:

- A wave goes onto another wave channel as it is; the FDS's 64 steps are
  written as the 32 a 32-step chip plays.
- A wave named for an instrument (presets/wavetable's `piano`, `flute` …)
  plays that instrument's voice on FM. Any other wave plays its nearest
  plain shape, read off its harmonics: `sine`, `triangle`, `saw`,
  `square`, `pulse25` or `pulse12`. That is the waveforms' voice on FM, and
  a square of that width on a pulse (`:duty 4`, `:duty 2`).
- An FM voice onto a wave channel: a role's voice plays presets/wavetable's
  wave and macro for it (`wave-piano`: the steps of wave and level that make
  the instrument); any other its waveform's wave under an envelope read off
  its main carrier (`pad-env`, a `:vel+` macro). A square plays the
  wavetable's `square`, its `:duty` the pulse of that width.
- A voice played by a stand-in keeps the pitch it sounds at. A voice
  sounds off its written note by its main carrier's octave (`:ml 2` one
  up, `:ml 4` two) and its `:key`; a wave or a square plays the written
  note, and another family's or another ROM's voice sounds at its own
  (the FM-PAC's `oboe` an octave up, its `synth-bass` an octave down,
  presets/fm-roles' `synth-bass` an octave up). The track is written by the
  octaves between them (`:oct+ 1`, its `:oct` writes and glides moved), a
  role's voice too; what a `:key` leaves past the octaves is not kept. The
  log says each. A voice that goes as itself, read in the other family's
  operators, keeps its `:key`.
- The FDS's modulation and the PC Engine's LFO (wave2 swaying wave1) are one
  another's: the FDS's table summed is wave2's wave, held at `:vol 0`; its
  rate is wave2's pitch with `:lfo-freq`; its depth is wave1's nearest
  `:fms` at its middle note. Other LFOs do not cross (said).
- A `(macro :wave …)` onto FM or a square loses its waves and keeps the rest;
  a track's `:wave (expr)` is read as the wave it folds to.
- The SCC's `wave5` plays wave4's memory: it is taken last, and said when
  the two would play different waves.

The words the machine lacks are read in its own words or dropped:

- `:lfo-freq` becomes the nearest `:lfo-rate` (in Hz).
- The noise's rate goes by Hz between the Mega Drive's `:mode whiteN`, a
  `:noise-rate` and the Famicom's and Game Boy's noise, whose rate is each
  note's pitch.
- A rhythm sound with a pitch plays at `c4` on the PC-8801's ROM rhythm.
- A loop whose passes move the noise's octave, or a split track's `:mode`,
  is written out pass by pass.
- These are dropped: DT2 and SSG-EG; the OPM's LFO depths and wave; the
  SSG's mixer and envelope where the machine has none; `:duty` on a square
  without one; a voice's operator words across the FM families; a sample's
  `:pan`, `:pitch` or glide where it has none; `:vel` on the Famicom's
  triangle.

The log names each change, and the score's first line says where it came
from. It is one undo step.

### Comparing two versions with A/B

**Edit ▸ A/B Compare** shows two small buttons at the source's upper right.
It reveals the source pane if hidden, and closes a phone's covering side panel.
The selected side is lit and cannot be pressed; press the other to switch.
The first switch to B starts it as a copy of the current A. Edit either side
normally: switching away keeps its source, undo history, folded code and Dynamic
Parameters values. The current cursor/selection (line and column) and visible
source position carry across the switch, clamped if the destination is shorter.
The editor stays in place so changed values can be compared visually; changing
line lengths or folds can still change the source layout. Switching itself adds
no source-edit undo step. **Edit ▸ Copy A to B** (or **Copy B to A**, when B is selected)
replaces the other side with the current version without switching sides.

Each side remembers its **audition start position**, in seconds. Setting the
TIME bar or starting playback from a source line sets that position; listening
does not move it forward. A switch compiles the destination. If playing, it
restarts that version at its saved position; stopped or paused, it stays
stopped with the saved cue ready for Play. A version with errors remains
editable and stopped: the other side's last successful build is not played
in its place. The MMLispDRV reference backend has no seek and plays from the
beginning, as it does outside A/B. Mixer controls and external sample/import
files are shared between the two versions. Each version also remembers its
auditioned sound effect by name. If that effect no longer exists, automatic
playback stays stopped.

Unchecking **A/B Compare** only hides the buttons. Both versions remain for
the current document while the page is open; opening another score resets
them. Save, export and the automatic draft use the currently selected source.
The inactive version is not saved across a page reload.

### Finding, replacing, and editing every occurrence at once

`Cmd/Ctrl+F` (**Edit ▸ Find / Replace…**) opens the find/replace panel at the
bottom of the editor. `Enter`
(`Shift+Enter`) steps through the matches, **all** puts a cursor on every one of
them, and the second row replaces the current match or all of them. `Esc` closes
the panel. The query is plain text unless **regexp** is ticked — a typed `\n` is
a backslash and an `n`, never a newline — and **match case** / **by word**
narrow it further.

`Cmd/Ctrl+D` is the one to reach for while composing: with nothing selected it
takes the token at the cursor, and every further press adds the next occurrence
as another cursor. Type once and all of them change together — renaming a `def`,
turning `:vel 10` into `:vel 12` down a track, fixing an octave you spelled four
times. `Cmd/Ctrl+Shift+L` takes every occurrence at once instead. Both are in the
**Edit** menu, which is also where undo and redo live when there is no keyboard
to press `Cmd/Ctrl+Z` on. Whatever is
selected has its other occurrences tinted, so the next press is never a guess.

Cursors can also be placed by hand: `Alt+click` — or `Cmd/Ctrl+click` — puts one
wherever you click, and clicking an existing cursor the same way takes it back
out, so overshooting costs nothing. `Cmd/Ctrl+Alt+↑` / `↓` adds one on the line
above / below, which turns a column of note lengths into a single edit. On a
touch screen, with no key to hold, **Edit > Add Cursor Above / Below** does the
same, as VS Code's Selection menu does on a tablet. `Esc` collapses them all
back to one cursor.

Over a value token, `Alt` is shared with the scrub (§22), and the press decides
which one you meant: click and it places a cursor, drag and it scrubs the
value.

A "word" in the editor is a whole MMLisp atom — `:vel*`, `def-val`, `1/4`,
`c4~` — so a double-click, and `Cmd/Ctrl+D` on its own, take the token you see
rather than a fragment of it. Two things follow from it: a `"` typed right
before such a character does not close itself, and a double-click in a
comment takes the punctuation after a word with it.

### Completions

Typing `(` opens the form and track list; `:` opens the keyword list. Beside
the highlighted entry the list shows what it is — its syntax and one line from
the reference (Library's Ref, §25) — and resting the mouse on a keyword or a
form head in the score shows the same card (on a touch screen, tapping one);
it goes when you type, move the cursor or tap it. Forms with a fixed argument shape
insert a filled-in template instead of a bare name, with `Tab` moving between
the fields:

| Typed          | Inserted                              |
| -------------- | ------------------------------------- |
| `(x`           | `(x 4 )`                              |
| `(go`          | `(go head)`                           |
| `(echo`        | `(echo 3 :vel+ -1)`               |
| `(delay`       | `(delay 3 :vel+ -4 :time 1/8)`    |
| `(def-val`     | `(def-val name 0 0..127)`             |
| any curve head | `(linear 0..100 :len 8)`              |

`(def-fm`, `(def-wave` and `(def-pcm` write a def out whole, as the score's
machine has it (the last build's `:target`): a def-fm every parameter of its
FM chip at `init-fm`'s values — the OPN's `:ssg1`…, the OPM's `:dt2-1`…, the
FM-PAC's two operators — a def-wave a sine of the steps its wave memory holds
(64 on the FDS), a def-pcm a file to name. A machine with two such parts (the
Famicom's FDS and N163) offers one each, labelled with the part.

The placeholders are usable defaults, so leaving a template early (`Esc`) still
leaves valid source. Forms whose shape genuinely varies — a track, `t`, the
eval heads — insert just the name.

Names complete too. Two characters of a word offer the voices, samples, macros
and snippets the score can use — its own defs, everything its imports bring
in, the names built into the score's machine (`init-fm`, the ROM voices, a
rhythm kit's `kick` `snare` …), and every preset set's voices, samples and
waves, imported or not — each labelled
with its kind and the set it comes from, and with the comment above its def as
the description (`gm-piano` — *GM 1 / MIDI 0: GrandPiano*; a kit's sample
shows its file). What you type is matched anywhere in the name **or** the
description, so `piano` finds `gm-piano` and `ride` every kit's ride. A local
def hides an imported one of the same name, as it does when compiling. A name
from a set the score does not import yet is marked `+ import`: picking it also
writes that set's `(import …)` at the top (one undo takes both back out).
`$` offers the `def-val` slots and `$time`, and `(` offers the parametric defs
next to the forms. Notes stay quiet: one letter never opens the list, nor does
a word that reads as music (`a-`, `e8.`, `v-2`).

The list follows the track the cursor is in: an `fm…` track is offered FM
voices, a `pcm…` track samples, a PSG track the macros — an envelope is the
voice it does not have, and `presets/envelopes` ships a set of them; outside
a track, everything. What the track plays comes first, the rest after.

Typing `@` where no name is being written opens the whole list without
knowing a single letter of a name; what follows narrows it, and the pick
replaces the `@` too. `@` is an editor shortcut, not notation — but a mucom
import names its voices `@1`, `@brass`, and those are in the list as typed, so
writing `@12 c` by hand still works: the space closes the list and types on.

The list never takes typing — letters go into the score and narrow it; Space,
`(` and the like close it and are typed. Only `↑` / `↓`, `Enter` and `Esc`
belong to it. Moving the selection with `↑` / `↓` auditions the highlighted
voice or sample (as Library's ▶ does) — the score's own too, a sample's
`:file` read from the score's folder — after a short pause so running
down the list does not sound every row; during playback a sample sounds on
the player beside the song (§19). Imported names are read when the score
compiles, so a set of your own imported by hand joins the list after the next
Play or Build; a preset set's names are there all along.

---

## 25. The Library: what the app ships

The side panel (the ⚙ button) has three tabs: **Params**, the sliders, mixer and
open editing tools, **Library**, everything that comes with the app in one
list — the language reference (**Ref**), the **Presets** (the voice, sample and wave sets), the
**Snippets** and the **Scores** (the examples) — so looking up a keyword,
picking a voice or trying a technique takes one click instead of a file
dialog — and **Guide** (below). Under All and Ref, the Library lists the
Guide's steps too: a search for `export` or `tap tempo` finds how the app does it, and
**Open** goes to the step. **Tools ▸ Library** — or **⌘K** / **Ctrl+K** from
anywhere, the editor included — opens the panel on Library with the search box
taking the keys; **Tools ▸ Params** — **⌘J** / **Ctrl+J** — opens it on Params,
and closes it again when Params is already showing. The ⚙ button reopens the
panel on the tab it was left on; a fresh launch starts on Params, with
Library's filters cleared.

**Tools ▸ Guide** opens the panel on **Guide**: the tutorial, a tour of each
machine and the app's tools, a step at a
time. **Start Lesson** begins at the first step not done yet (the first when
none or all are), or pick a step in the list; its code goes in the editor, in
a working copy of its own — the score you were writing is set aside, undo
history and all, and the same button, now **End Lesson**, brings it back as it
was (the draft a reload comes back to stays that score). Opening another score
ends the lesson too. A step's title leads back to the list with the lesson
still open; **Clear Progress**, beside the list, unticks every step.

A step is a few lines of text and a few of code, and most have a **Try**: an
exercise, checked as you type. Its box says **Not yet** and why (an error, the
notes so far, the tempo) or **Correct!**, and holds what acts on the code:
**Start Over** puts the step's code back, **Show Answer** one way of doing it —
marked as the answer, so it ticks nothing until Start Over makes the step yours
again. **Back** and **Next**, at the two ends below, move between steps; a step
keeps your edits while the lesson is open, and one without a Try is done once
read. A step done is ticked in the list, in this browser. While the Guide tab
is out of sight (on a phone, the panel closed to write) the Try and its verdict
sit over the editor, with Start Over and Show Answer, and **Next** once it is
done.

Under **Machines** is a tour of each machine, only what it has and the others
lack (the Mega Drive's FM3 operators, CSM and PCM voices, the PC-8801's SSG
envelope and ROM rhythm, the Famicom's expansion chips, MIDI's programs,
controllers and drums …), each step a score for that machine; Start Lesson and Next keep to the lessons, and a tour is
picked from the list, or opened from **File ▸ New…**. Under **Tools** the
app's own tools are told the same way, a step each: the Logical Editor (with a
Try), Tap Tempo, folders and archives, export and share. The lessons' texts
follow MMLisp ▸ Language. They live in
`tutorial/` (`lessons.json` and a score per step, its leading comment the
text, as a snippet's is), held by `cd tools && npm run check:lessons`.

On desktop, temporary tools such as the Logical Editor (§24) appear after
all parameter sections. Switching tabs, hiding the panel or opening another
file keeps them open, and they open again with the app, as A/B Compare does on
every screen; their checked menu items and heading close buttons remove them.

**MMLisp ▸ Language** picks the language the reference and the snippets are
explained in — the Ref entries' summaries and category names, the snippets'
descriptions, in the Library, the completion's info and the hover card — and
the dialogs that ask before something goes. The
app starts in the browser's language when it has one (English, 日本語,
Español) and remembers the choice. The language's own words, the menus, the
log and the compiler's messages stay in English.

- **Search** matches a name, then the description (`piano` finds `gm-piano`,
  `env-piano` and every voice whose comment says piano). While there is a
  query the list is one list, ranked as the completion ranks names.
- **All / Ref / Presets / Snippets / Scores**, the bar across the top, picks
  one source.
- The chips under it each narrow on their own. **FM / PCM / Macro / Wave**
  keep only those kinds of preset (any number of them; none means all). **Fits
  track** keeps what the track at the cursor can play on the score's machine —
  voices on an fm track, samples on a pcm track, waves on a wave track, macros
  everywhere, and no row marked as lacking something — and follows the cursor;
  outside a track it keeps what the score's machine can play.
  **A–Z** shows one alphabetical list instead of groups. A chip that means
  nothing for the source picked is greyed out and rests —
  FM / PCM / Macro / Wave apply to All and Presets, Fits track to all but Snippets
  and Scores — and takes effect again when its source comes back.
- The score's machine is the one it was last built for, as the mixer's: a
  `:target` typed in follows on the next Build or Play, and the list redraws
  then, only when the machine changed.
- Nothing is hidden for the score's machine: a row says what it lacks there
  beside its kind. A preset says `4-op` (the machine's FM has two operators,
  as the FM-PAC's and the VRC7's do: the voice plays what it can), `no FM`,
  `no PCM` or `no wave`; a snippet or a score whose channels the machine does
  not have says `not pce`. **Fits track** is what leaves the presets out.
- **Built-in** comes first among the presets: what the score's machine has
  with no def and no import — `init-fm`, its ROM voices, its rhythm kit's
  sounds, by their roles; a voice an import hides is left out. ▶ plays one and **Insert** writes its name; there is
  no def to copy.
- A wave row plays on ▶ and the keys, on the machine's first wave channel; a
  machine with none has neither for it. ▶ plays it under its role's macro
  (`piano`, `wave-piano`) where its set has one. The keys play that macro too,
  held for as long as the key is, and its release when it lets go: it is the
  one kind of macro they play. The keys' channels are the score's as of its
  last Build.
- Without a query the list is grouped — a preset set, a snippet topic, an
  examples folder — every group folded until opened. The line under the list
  describes the highlighted row: a preset's comment, a file's leading comment.

Each preset set is one directory under `presets/`, and its rows are read
straight out of the `set.mmlisp` a score would import — so a name in the
panel is always the def behind it, never a copy that drifted.

What the panel offers comes from three files, `presets/index.json`,
`examples/index.json` and `snippets/index.json`, each a plain list of paths — a
directory cannot be listed over HTTP, so a new set, example or snippet has to
be named in one of them to show up. They hold paths and nothing else: the names, kinds and contents are
read from the files themselves. The panel shows them in the order listed; presets are kept in
alphabetical order of their directory names.

| Row                | ▶                                       | Other actions |
| ------------------ | --------------------------------------- | ------------- |
| an FM voice (`fm`) | one `len 4` c4 on FM1 — a `:key` voice (an FM drum) at its key | **Insert** pastes the definition at the cursor, to edit as your own |
| a sample (`pcm`)   | one c4 on the score's machine, on its first sample channel — baked and played as that machine plays a sample (the Mega Drive's through the driver's own engine: what an export will sound like); none on a machine with no sample channel | **Insert** pastes the definition at the cursor, its `:file` written from the score |
| a macro (`macro`)  | a half-note c4 shaped by it, then a rest for its release — on the score's machine, on its first square channel (a wave or FM channel where it has none) | **Insert** pastes the definition at the cursor |
| a set (group)      | —                                       | **Import set** |
| a Ref entry        | plays its example                       | **Insert** writes the form at the cursor |
| a score            | plays it, without opening it            | **Open** puts it in the editor |
| a snippet          | plays it, without opening it            | **Insert** puts it at the cursor; **Open** puts it in the editor |

**Ref** is the language in short entries, one per feature, grouped as the
reference is (score, channels, notes, track keywords, FM, definitions,
macros, curves, echo/delay/glide, flow, FM3/CSM, PCM, sample effects). The
line under the list shows the highlighted entry's syntax, what it does, its
example and the section of `docs/language.md` that has the rest; a search
finds an entry by its other spellings too (`:vel+` finds `:vel`), and
**Fits track** keeps the entries the track at the cursor can use. The entries
live in `live/src/lang/reference.js`; `cd tools && npm run check:reference`
compiles every example.

The audition is one note: enough to tell a sound, and a drum has only the one.
To hear a voice or a sample across its range, play the keyboard: while Library
shows, the keys (on screen, the computer's, a MIDI keyboard) play the
highlighted FM voice, sample or wave (a wave under its role's macro, above),
and the keyboard is shown only then — any other macro, a snippet or a score
has nothing for the keys to play. Back on Params, the keys
play the channel or the def at the cursor.

The list is driven from the keyboard, from the search box as from the list:
**↑↓** moves through it, **Enter** is the row's action (the first button —
insert the def or the snippet, open the score) or
opens and folds a group, and **Esc** empties the search, then goes back to the
score. In the list itself **Space** auditions the highlighted row (and stops a
score that is playing) and **←→** fold and open the groups. Everything is
clickable too.

An insert hands the focus to the editor with the inserted text selected, so
writing goes on from there; on a phone, where the panel covers the screen, it
also closes the panel.

**Snippets** are short scores, one technique each — echo and delay, `trig`,
FM3 and CSM, curves and the noise curves, parametric defs, and tricks like
`:prio` layering or runtime accumulation — grouped by topic, with the comment
at the top of each file shown as you move through the list. Where the Guide
teaches a concept a step at a time, a snippet is a finished recipe to take into
a song: a step names the snippet that takes its idea further. They play on their
own player, so listening to one leaves the score in the editor, its compiled
song and its mixer alone; starting one stops the song, since there is one
chip. **Insert** moves the snippet's `(import …)` lines to the top of the score
(skipping any already there) and puts the rest at the cursor, in one undo step.
A snippet is written as if it sat next to a new score, so its imports read
`presets/…` wherever it ends up.

A `(trig N)` cue has no sound, so the log shows it as it passes — `trig 2 —
fm1` — whether the score is playing from the editor or from the panel.

**Import set** adds `(import "presets/…/set.mmlisp")` to the top of the score.
A sample def's **Insert** writes its `:file` from the score's folder, so the
pasted def finds the set's wav (its `:file` in the set is relative to the set's
own folder, language.md §16). Importing a whole kit costs nothing in the sample bank —
only the samples you actually play are baked (language.md §16).

A sample preview replaces the loaded PCM bank, so it waits for playback to
stop; the next **Play** or **Build** puts the score's bank back, and the same
goes for a score or snippet played from the panel. A played score's
`def-val` sliders are not shown until it is opened. Opening a score replaces
what is in the editor, as `File ▸ Open…` does.

### Names: roles, and particular sounds

A name with no prefix is a **role**, and what fills it is up to the machine and
the imports: `kick` is whichever kit is imported, `piano` on an FM channel the
machine's ROM voice, `piano` on a wave channel the imported wave set's. On a
machine with no OPLL the ROM voices are read as 4-op, a thin stand-in, and
`presets/fm-roles`, which a new score there imports, fills the roles with `gm`'s
voices instead. A
prefix names one set's own sound: `gm-piano` is that voice everywhere. The
melodic roles are the ROM voices' names (language.md §19 `msx`), and a voice, a wave and a
sample can all have one, as the channel says which it plays. A score keeps its
names when it moves between an FM channel and a wave channel.

### Drum kits swap

Every kit names its sounds by role — `kick` `snare` `hat` `hat-open` `rim`
`clap` `crash` `ride` `tom1`–`tom6` (low to high), and the percussion beyond
them — so changing which kit you import changes the sounds under the same
names, and the score is untouched:

```lisp
(import "presets/tr808/set.mmlisp")        ; ← swap this line for
; (import "presets/gm-drums/set.mmlisp") ;   this one
(pcm1 :len 8 kick c4 hat c4 snare c4 hat c4)
```

Two kits imported at once is `E_IMPORT_CONFLICT`, which is the point: they
compete for the same names. A kit that lacks a sound the other has simply has
no def of that name; fill the gap with an alias to one it does have
(`(def clap snare)`), or copy the def line from the other kit's `set.mmlisp`.

Six of the roles are also the sounds of the YM2608's ROM kit: `kick` BD,
`snare` SD, `ride` TOP, `hat` HH, `tom4` TOM, `rim` RIM. A `pc88` score plays
the chip's own sound under the same name on `rhythm1`–`rhythm6`, with or without a kit
imported (language.md §19). The ROM is the user's to bring (File ▸ Import ▸
YM2608 Rhythm ROM…); until then an imported kit's sounds stand in, cut to the ROM
sounds' lengths.

The FM drums (`presets/fm-drums`) use the same vocabulary with an `fm-`
prefix — `fm-kick`, `fm-snare`, `fm-tom1` — so they import alongside a PCM
kit: PCM kick and snare on `pcm1`, FM toms and cymbals on a spare FM channel.
The set holds five kits in one: the standard kit under those names, and the
drums of four more under `fm-std2-`, `fm-analog-`, `fm-elec-` and
`fm-symph-`, to mix freely. Each FM drum is a voice with a `:key`
(language.md §9): on a track at `:oct 4`, `c` plays it at the bank's pitch,
and another note retunes it:

```lisp
(import "presets/tr808/set.mmlisp")
(import "presets/fm-drums/set.mmlisp")
(pcm1 :len 8 kick c4 hat c4 snare c4 hat c4)
(fm5 :oct 4 :len 8 fm-tom3 c fm-tom4 c fm-tom6 c d fm-crash c2)
```

An FM drum rings until its note keys off, so a cymbal wants a long note.

---

## 26. Sharing a score

`File > Share…` turns the open score into a short link (`/s/…`) for posting.
Copy it, or post it straight to X (**More…** opens the system share
sheet where the browser has one). The link's card on a timeline shows the
score's name.

The score is stored on the server under an id made from its contents: sharing
the same score again gives the same link, and a link never changes what it
plays — edit and share again for a new one. Where there is no server (the local
dev server, offline), the dialog gives the long form instead, with the whole
score compressed after the `#`; it needs nothing but the app, and still opens
anywhere.

Whoever opens the link gets the score in the editor with a **Play** button over
it — a browser only lets sound start after a tap; over a score of their own
with edits not saved, it asks first (§22). From there it is an ordinary
unsaved score: they can edit it, play it, save it, or share their own version.

Preset sets and samples the app ships (`presets/…`, §25) and a Library score's
own folder resolve for everyone. Imports and `.wav`s from a folder you opened,
an archive or a drop travel with a short link: the server keeps them beside
the score, and the Share dialog lists them with their sizes. A wav goes as the
machines play it — mono, 16-bit, at most 22.05 kHz, so a drum kit is tens of
KB — except one a def counts in frames (`:offset`, `:frames`) or plays at a
`:rate` of its own, which keeps its rate. Up to 256 KB of files go with one
link; past that, the largest stay behind, and so does a file outside the
score's folder (`../`). A long link (no server) carries the text alone. The
dialog names whatever stays behind; a score that fails to compile is flagged
too.

Whoever opens a link with files gets them as the score's folder, read in
memory (`song (shared)` under Global), so every sample and import resolves as
it did for you. They stay with the score through a reload, and **Save** writes
a `.zip` of the score and its files — on a phone, where there is no folder to
keep them in, that `.zip` is how they are kept. Opening it again brings both
back.

## 27. Writing with an AI

An AI client on your computer — Claude Code or Claude Desktop, on your own
subscription — can work on the score open in the editor: read it, change it,
and play it, while you keep editing and listening in the same window. It needs
the MMLisp MCP server (`tools/mcp/README.md`) registered with the client.

Turn on **Tools > Connect to AI** (or open the app with `?ai-bridge=5190`);
the log says when the AI is connected, and the choice is remembered. The
browser may ask to let the site reach the local network — allow it. Then ask
the AI in its own window: "add a bass line to fm2", "make the lead brighter".

Each AI change is one entry in the log and one step of **Undo**, so a change
you do not like is a Cmd/Ctrl+Z away. The AI can start playback too, but only
after you have clicked the page once — before that it puts up a Play button for
you. The connection stays on this computer (127.0.0.1), and turning the menu
item off ends it.

### A video to post with it

A link alone does not play on a timeline. `File > Export > Video…` (or **Make
video** in the Share dialog) records the editor as the score plays — the
oscilloscope behind the code, the notes lighting up — into a square 1080×1080
video with its sound, the score's name on top and the site underneath. Post
the video, and the link in a reply for anyone who wants to open it.

It plays the score from the top for the length you set (30 seconds by default,
up to 140, X's limit), in real time; **Stop** ends it early. For the take the
editor becomes a fixed square without line numbers, the same on a phone and a
desktop — the screen looks off meanwhile and comes back after — and follows the
music as `MMLisp > Follow Playback` does, even when that is off. What changes
the picture is yours to pick: the theme's colors, and `MMLisp > Font Size` for
how much code fits. The take draws the editor with the oscilloscope behind it,
on for the take even when `MMLisp > View > Oscilloscope` is off (the piano
roll's pane is outside the frame); with `MMLisp > View > Source` off it is the
oscilloscope alone. X takes
H.264 video in MP4, which recent Chrome and Safari record; other browsers say
so before recording.

---

## 28. Keyboard shortcuts in the live app

| macOS              | Windows / Linux     | Action                                   |
| ------------------ | ------------------- | ---------------------------------------- |
| **File and play**  |                     |                                          |
| `Cmd+O`            | `Ctrl+O`            | Open                                     |
| `Cmd+S`            | `Ctrl+S`            | Save                                     |
| `Cmd+Shift+S`      | `Ctrl+Shift+S`      | Save As                                  |
| `Cmd+B`            | `Ctrl+B`            | Build                                    |
| `Cmd+Return`       | `Ctrl+Enter`        | Play / Pause                             |
| `Cmd+.`            | `Ctrl+.`            | Stop                                     |
| **Side panel**     |                     |                                          |
| `Cmd+J`            | `Ctrl+J`            | Params — open the panel on it, or close it |
| `Cmd+K`            | `Ctrl+K`            | Library — search the reference, presets, snippets, scores |
| **Editor**         |                     |                                          |
| `Cmd+Z` / `Cmd+Shift+Z` | `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo                  |
| `Cmd+F`            | `Ctrl+F`            | Find / Replace                           |
| `Cmd+D`            | `Ctrl+D`            | Add next occurrence                      |
| `Cmd+Shift+L`      | `Ctrl+Shift+L`      | Add all occurrences                      |
| `Cmd+Option+↑` / `↓` | `Ctrl+Alt+↑` / `↓` | Add a cursor on the line above / below |
| `Esc`              | `Esc`               | Back to one cursor                       |
| `Option+↑` / `↓`   | `Alt+↑` / `↓`       | Grow / shrink the selection by form      |
| `Cmd+/`            | `Ctrl+/`            | Comment / uncomment lines                |
| `Cmd+Option+]`     | `Ctrl+Alt+]`        | Close the open brackets                  |
| `Cmd+Shift+F`      | `Ctrl+Shift+F`      | Format current score                     |
| `Cmd+Shift+.` / `,` | `Ctrl+Shift+.` / `,` | Nudge the value at the cursor up / down (add `Option` / `Alt` for a coarse step) |
| **Library list**   |                     |                                          |
| `↑` `↓`            | `↑` `↓`             | Move through the list (from the search box too) |
| `Return`           | `Enter`             | Insert / open the highlighted row, or fold a group |
| `Space`            | `Space`             | Play the highlighted row (in the list)   |
| `←` `→`            | `←` `→`             | Fold / open a group (in the list)        |
| `Esc`              | `Esc`               | Clear the search, then back to the score |
