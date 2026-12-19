# The language and IR — rulings not to re-propose

`docs/language.md` is the spec. `:key value` is a sticky parameter,
`(form …)` an event or control, `#name` a position (§7.0).

- **No CALL/RET in the language**: sharing is the encoder's job.
- Counted `(go label N)` stays.
- Holds keep both `:len 0` (waits for the host) and `:gate 0` (does not).
- The short forms `>` `<` `o±N` `v±N` stay; `:wait` and `(wait …)` both
  stay; `:csm-rate` and the `fm3-csm-rate` track both stay; `(glide …)`
  stays a form.
- PSG envelopes are macros, not a def head. No second sigil (`@vel`).
- **`for` binds numbers only** (no `:step`, literal range ends, no note
  names); a `for` over tokens is the next step if chords as offsets prove
  awkward, not an evaluator exception.
- Comparisons `=` `<` `>` `<=` `>=` give 1/0; no boolean type.
- **Macro-curve `$slot` params stay baked on MMB** (cost in
  representation); reopen as an offset slot on the scaled-macro mechanism,
  not live endpoints.
- More PCM tracks than voices, if built, drops by `:prio` (no merged bake).
- No def-se on CH3.
- **The driver gains no evaluator**, only readers and flags: the
  compile-time evaluator may grow; an `if` on a `$` value is an error.
  Live ≡ hardware is reached by growing the driver's reads, not shrinking
  the preview.
- **A word the compiler reads on takes no `$slot`** (2026-12-09; words.js
  `compiled`): `:vel` `:oct` the gate `:len`, `:tempo` `:shuffle`
  `:shuffle-base` `:seed` `:csm-rate`. Not "the driver reads nothing new" —
  PARAM_FROM_VAL already reaches GATE (0..8 eighths) and VEL (as a host's
  write, at once) — but what reads the value at compile, each checked in
  the code 2026-12-10: a tap's level (taps.js `tap.vel`) and a velocity
  macro's `+` / `*` (notes.js makeNoteArgs); `:wait key-off` (layers.js
  keyOffTick), the :prio layers' spans (prioNoteSpan) and a tap's gate;
  `:oct` is the note's number, and a driver offset would be `:pitch`'s one
  (PARAM_FROM_VAL NOTE_SEMI writes NOTE_PITCH); `:csm-rate` is Hz the
  export turns into Timer A's period (opcodes.md §6: Hz never reaches the
  driver); the rest are the tick clock. A slot there is either a
  run-time twin of each in the driver or a word that loses them under a
  slot. `:vol $x` and `:semi $x` are the slot's level and transposition.
  The line (the user, 2026-12-10): a slot reaches a value the driver holds,
  not one the compiler uses up — so no word is weighed for its use. `:vel
  $x` stays refused: the user ruled it needs nothing (a level at the next
  key-on is a small use for a second level path).
- **A sample point's `$slot` is milliseconds** (the user, 2026-12-10): the
  value, a vector's element, a curve's end; bytes would change meaning
  with the PCM voice count. One 16-bit multiply in the driver (mmb.js
  pcmMsBytes ≡ mmlispseq.c slot_value). Arithmetic with a slot is refused:
  read_param has no point, and reading one back is the compiler's now-pass
  (params.js resolvePcmPointNow) written again in C, drv-player and the
  preview. A point's `+` / `*` of numbers is that pass's, at compile.
- **A sample point takes no macro** until the note-on takes a macro's first
  step generally (survey driver 28): PCM_NOTE_ON sends the START before
  macro_trigger, and param_set_ex's point branch keeps a macro's write for
  the next notes (no `force` guard) — checked in mmlispseq.c 2026-12-10.

## Flow and the stream's limits (ruled 2026-12-02/03; language.md §13)

- **`E_GO_ACROSS_LOOP` stays one rule**: a `go` and its label in the same
  counted loop. One crossing has a meaning on the driver — a jump back into
  an `(x N …)` that has finished, which falls through its LOOP_END and
  plays from the label on — and was not let through: it parts from the
  preview with a `(break)` after the label, and breaks inside an outer
  loop still counting, so allowing it is three rules for one. The label
  goes outside the loop. (The importers never write the form: mucom writes
  a loop holding `L` out, the folds split at the loop point first.)
- **A count past 255 is the MMB export's error, not the compiler's**: the
  limit is the stream's byte, and the preview and the other machines play
  any count. A `(trig N)` id past the status byte's 0..63 likewise
  (`E_MMB_TRIG_ID`): not clamped, a clamped id is another cue. The exporter does not split a long loop itself — a `(break)`
  and nested loops' ids would have to be rewritten.
- **A curve the driver does not compute travels as a table** (2026-12-09,
  overturning "the driver gains no shapes": a sweep must sound as written on
  MMLispDRV too). 256 points, 8-bit, 64 = 0 / 192 = 1 (opcodes.md §8.2). Only
  a slot-fed `:rate` is still lowered, said at export (`W_MMB_CURVE_LOWERED`).
- **A forward `(go)` is the language's**, not an error: every reader jumps.
- **A form with no partner is a warning where it has a harmless reading, an
  error where it has none**: a `(break)` with no counted loop around it has
  no last pass to leave, does nothing and is dropped (`W_BREAK_OUTSIDE_LOOP`)
  — so one def with a `(break)` serves inside a loop and outside — as a `~`
  with no note is (`W_TIE_NOTHING`); a `(go)` with no label has nowhere to
  go (`E_JUMP_UNRESOLVED`). Not two answers to one case.
- **`$time` in the preview counts 60 a second**: its whole frame clock is
  NTSC, PAL being a bake for the driver. Only the wording was wrong.

## Value kinds × positions (built 2026-11-30; language.md §5.4, §7.1, §11.1, §12)

The aim: what a composer tries should work — a value kind is refused in a
position only where the driver's shape refuses it. Rulings from the talk:

- **A loop bakes, never unrolls on its own** (W_LOOP_BAKES): the ROM is the
  composer's; `for` or a slot make passes differ. What bakes is a value. The
  shuffle's time does not: baked, a body that is not whole cycles drifts off
  the other tracks, so it is written out, a cycle's steps of passes at most
  (language.md §5.2; held by drv/tests/m4-shuffle-loop).
- **`let` stays immutable.** `:p+ s` on a let name would spell a slot's
  `:swell+ 1` and do the opposite in a loop.
- **A vector on a note's word steps by key-on**, not on a `:len` grid: a
  vector has no time of its own. A curve reads time — both "note by note".
- **Any other word holds a vector too** (2026-12-03): the vector is the
  word's value and a note reads its next element — one model for every
  word, a note's own or not. No word is left out where there is no harm —
  the song's words too, and a list-valued word (`:snap`) takes a list of
  lists. What a key-on reads is written as the word by hand would be, in
  the order the vectors were written, so the driver gains nothing. A curve
  there stays a sweep.
- **`+` and `*` are arithmetic on what a word holds** (2026-12-03, "B"):
  the vector is a value, not a repetition of writes. `:tl1 [30 45] :tl1+ 5`
  holds `[35 50]`; a `+` vector with no vector held is `E_VECTOR_BASE` (the
  compiler does not know the chip's value). Numbers fold at compile to one
  write a note.
- **Vectors of two lengths meet from their first** (2026-12-03): where one
  has no element the others stand as they are (`(+ [1 1 1] [1 1])` is
  `[2 2 1]`, `(- [1 1] [1 1 1])` `[0 0 1]`), the longer's length — no
  error, and no going round: only a word goes round, a macro holds, the
  rest end. A word's `+` is this same arithmetic, so `:w a :w+ b` ≡
  `:w (+ a b)`; two rounds of two lengths on one word went with it. If one
  is wanted, a builtin that repeats a vector to n — not a second rule.
- **`:len` holds a vector or a curve** (2026-12-03): its reader is whatever
  takes its length from it — a rest too, a tuplet and an echo one for all
  (a tap count needs one spacing); a note with its own length reads none.
  So a rest moves the rhythm on and not `:vel`'s accents: the rule's own
  result, kept. A curve is not left out for going off the grid — how it is
  used is the composer's, not ours to refuse.
- **The gate is one value written three ways** (2026-12-03): `:gate` a
  time, `:gate-ratio` a ratio of the note's length, `:gate-cut` that length
  less a time — it holds the one written last, vector, curve or number, all
  three a note's own word. The two were `:gate*` and `:gate-`, renamed the
  same day: a suffix is arithmetic on what a word holds, and those set the
  gate from the note's length instead (language.md had called the gate
  "the one exception"). No alias — nobody had scores yet. A tap's `:gate*`
  stays: it is the suffix.
- **`:voice` is the name as a word, and each element of its vector the
  name written bare** — the voice already on too (the user, 2026-12-11,
  over the 2026-12 "only switches" ruling): MMLispDRV's VOICE_SET is
  change-only, so the skip bought no load, only a second meaning.
- **Randomness is chosen, not rolled each play**: every draw is
  deterministic; `:seed` is how a composer picks.
- **Draw streams are per track; a macro's table seed is not.** The
  channel-derived default seed applies to draws only — a table is not a
  stream (edits never move it), and a seed a channel would make a def'd
  macro sound different by channel (a part moved,
  a machine converted). Unison that should part writes `:seed` or `:phase`.
  Ruled 2026-11-30. ROM is not the reason either way: a second table
  measured +16 B (4 steps) to +128 B (60 steps, i16), 8 B of it the
  descriptor; sharing one blob at shifted offsets was looked at and dropped
  (a short loop has few rotations; scaled and release-from macros carry
  bytes after their values).
- **No chip word on a delay tap** (`:tl1+` …): undoing it drifts at a clamp
  (the driver's add clamps: 125 + 5 − 5 is 122) or needs a value unknown
  mid-sweep, and an FM word's starting value is its voice's, so writing it
  back means following every voice change and loop at compile (checked
  2026-12-13). A tap changes the copied note's own values. A darker echo
  is `:vel1`–`:vel4`.
- **Not built: a running sum (`reductions`)** — nobody has a use yet; the one
  thing elementwise arithmetic does not give (a melody from intervals).
- **Not built: a run-time table read (`(pick $slot […])`)** until a
  game-driven score needs it. A reader, not an evaluator: one opcode beside
  `PARAM_FROM_VAL` in `mmlispseq.c`, the table a MACRO_TABLE entry, no RAM.
- **`:shuffle` takes no curve**: its vector already means step weights.

Open:

- **An audit of the other features by "one rule, no exception without
  harm"** (asked 2026-12-03, to do later; the word vectors themselves are
  "mostly OK"). Propose, do not remove: an exception the user agreed to
  stays. It became the survey of all of `live/` — its handoff, with the
  leads, is live-app.md's last section.

- **Seeing the value a note reads** (raised 2026-12-03, set aside): with
  words holding vectors and their `+` / `*`, one wants to check the `:vel`
  — and every other word's value — a note gets. `:vol` shows in the GUI;
  nothing shows the rest. A Live feature, not a language one; not designed.

- The encoder's sharing of a transposed repeat: `:pitch 500 riff` per pass
  measured 166 B for a 16-note riff once, 240 B four times, 364 B eight —
  ~31 B a pass where a CALL and the write would be under 10.
- A delay on an FM3 operator track (`fm3-1` …) parts preview from driver at
  a tap's key-off (`ab-compare`: `$28` ch2 one frame set apart by ~15
  frames), before and after the tap words; not looked into.

Known: an override looping curve on a pitch macro skews the ir↔drv A/B by
±8 in the F-number at note boundaries.
