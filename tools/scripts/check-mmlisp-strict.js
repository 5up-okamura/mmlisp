#!/usr/bin/env node
"use strict";

const path = require("node:path");

const ROOT = path.resolve(__dirname, "..", "..");
const COMPILER_PATH = path.join(ROOT, "live", "src", "lang", "mmlisp2ir.js");

async function compile(src, filename) {
  const { compileMMLisp } = await import(COMPILER_PATH);
  return compileMMLisp(src, filename);
}

function assertCodes(actualDiagnostics, expectedCodes, label) {
  const actualCodes = actualDiagnostics.map((d) => d.code);
  const sameLength = actualCodes.length === expectedCodes.length;
  const sameCodes =
    sameLength &&
    actualCodes.every((code, index) => code === expectedCodes[index]);

  if (!sameCodes) {
    throw new Error(
      `${label}: expected [${expectedCodes.join(", ")}], got [${actualCodes.join(", ")}]`,
    );
  }
}

async function main() {
  const cases = [
    {
      label: "unknown atom",
      src: "(fm1 :tempo 120 xyz)",
      expected: ["E_UNKNOWN_ATOM"],
    },
    {
      label: "unknown list",
      src: "(fm1 :tempo 120 (foo))",
      expected: ["E_UNKNOWN_LIST"],
    },
    // A word has one spelling: not the IR's name for its target, not capitals.
    {
      label: "a word's other spellings",
      src: "(fm1 :note-pitch 50 :fm-tl1 9 :VOL 5 c)\n(noise :noise-mode 5 c)\n(pcm1 :range-start 4)",
      expected: ["E_UNKNOWN_KEYWORD", "E_UNKNOWN_KEYWORD", "E_UNKNOWN_KEYWORD", "E_UNKNOWN_KEYWORD", "E_UNKNOWN_KEYWORD"],
    },
    // An endless loop's pass has a length, however it is written; a counted
    // one of no length ends.
    {
      label: "an endless loop of no length",
      src: "(fm1 c #a (go a))\n(fm2 c #a :vol 5 (go a))\n(fm3 c #a (x 2 :vol 3) (go a))",
      expected: ["E_LOOP_NO_LENGTH", "E_LOOP_NO_LENGTH", "E_LOOP_NO_LENGTH"],
    },
    // (x N …) takes its count first: with none it is no loop.
    {
      label: "a loop with no count",
      src: "(fm1 c (x) (x d e) (x n c) (x (note 60) c))\n(fm2 (let [n 2] (x n c) (x (+ n 1) c)))",
      expected: ["E_LOOP_COUNT", "E_LOOP_COUNT", "E_LOOP_COUNT", "E_LOOP_COUNT"],
    },
    {
      label: "loops that move on",
      src: "(fm1 c (x 4 :tl1+ 1) (x 4) (go b) d #b #c e (go c))",
      expected: [],
    },
    {
      label: "empty list",
      src: "(fm1 :tempo 120 ())",
      expected: ["E_UNKNOWN_LIST"],
    },
    {
      label: "unknown form in a tuplet",
      src: "(fm1 :tempo 120 :len 4 (t c (foo) d))",
      expected: ["E_UNKNOWN_LIST"],
    },
    {
      label: "tuplet note with a length",
      src: "(fm1 :tempo 120 :len 4 (t c8 d e))",
      expected: ["E_UNKNOWN_TUPLET_ELEM"],
    },
    ...[":len 8", ":shuffle 70", ":shuffle-base 16", "(note 60 8)", "(echo 2 :vel+ -1)", "(x 2 c)",
      "#a", "(go a)", "(for [i 0..1] c8)", "(if 1 (x 2 c))", "(let [k 1] :len 8 c)"].map((body) => ({
      label: `tuplet refuses ${body}`,
      src: `(fm1 :tempo 120 :len 4 (t c ${body} d) e)`,
      expected: ["E_UNKNOWN_TUPLET_ELEM"],
    })),
    // In a tuplet, what reads a length takes a share: a note, a rest, a
    // computed note, a tuplet inside. let / for / if are folded first, once.
    {
      label: "a for in a tuplet is its passes written out, the remainder spread over them",
      src: "(fm1 :len 4 (t (for [i 0..4] :vel (+ 5 i) c)) g)",
      sameAs: "(fm1 :len 4 (t :vel 5 c :vel 6 c :vel 7 c :vel 8 c :vel 9 c) g)",
      expected: [], onsets: [0, 19, 38, 57, 76, 96],
    },
    {
      label: "a let, an if a note and a computed note in a tuplet",
      src: "(fm1 :len 4 :oct 4 (t (let [k 64] c (note k) (for [i 0..1] (if (> i 0) g _)))) g)",
      sameAs: "(fm1 :len 4 :oct 4 (t c e _ g) g)",
      expected: [],
    },
    // fm3-csm-rate's number is a note, its rate in Hz: what a note takes, it takes.
    {
      label: "a rate in Hz is a note: a tie, a tuplet's share, a word note by note",
      src: "(fm3-csm-rate :len 4 440 ~ 880 (t 440 (t 220 880) _) :len [8 4] 440 a 440)",
      expected: [],
      sameAs: "(fm3-csm-rate :len 4 :oct 4 a ~ > a < (t a (t < a > > a <) _) :len [8 4] a a a)",
    },
    {
      label: "a rate computed is the number written",
      src: "(fm3-csm-rate :len 4 (let [k 200] k (* k 2) (t k (hz a4) (for [i 1..2] (* k i)))))",
      expected: [],
      sameAs: "(fm3-csm-rate :len 4 200 400 (t 200 440 200 400))",
    },
    {
      label: "a rate that is no compile-time number",
      src: "(def-val s 5)\n(fm3-csm-rate (+ 100 $s) (linear 100..400 :len 4))\n(fm1 (* 100 3))",
      expected: ["E_EVAL_NOT_LOWERABLE", "E_UNKNOWN_LIST", "E_UNKNOWN_LIST"],
    },
    {
      label: "a number in a tuplet is a note on fm3-csm-rate alone",
      src: "(fm1 :len 4 (t c 440 d))",
      expected: ["E_UNKNOWN_TUPLET_ELEM"],
    },
    {
      label: "a tuplet in a tuplet is one share, divided again",
      src: "(def q (t d e))\n(fm1 :len 2 (t c q g) (t c (t d e d e d e d) g))",
      expected: [], onsets: [0, 64, 96, 128, 192, 256, 265, 274, 283, 292, 301, 310, 320],
    },
    {
      label: "a let outside a tuplet and inside it are one",
      src: "(fm1 :len 4 c (t d (let [k (linear :from 0 :to 12 :len 4)] :vel k e f)) g)",
      sameAs: "(fm1 :len 4 c (t d :vel 0 e :vel 4 f) :vel 8 g)",
      expected: [],
    },
    {
      label: "a let that fails in a tuplet says itself alone, and the slot is kept",
      src: "(fm1 :len 4 (t c (let [c 1] d)) g)",
      expected: ["E_LET_NAME"], onsets: [96],
    },
    {
      label: "an empty tuplet in a tuplet keeps its share",
      src: "(fm1 :len 4 (t c (t) e) g)",
      expected: ["E_TUPLET_EMPTY"], onsets: [0, 64, 96],
    },
    {
      label: "a voice named with _ is no rest in a tuplet",
      src: "(def-fm _lead :alg 4) (fm1 :tempo 120 :len 4 (t _lead c d) e)",
      expected: [],
    },
    {
      label: "tuplet rest with a length",
      src: "(fm1 :tempo 120 :len 4 (t _8 d e))",
      expected: ["E_UNKNOWN_TUPLET_ELEM"],
    },
    {
      label: "go arity",
      src: "(fm1 :tempo 120 #a c (go a 2 3))",
      expected: ["E_GO_ARITY"],
    },
    {
      label: "unknown top-level form",
      src: "(zonk :tempo 120 c)",
      expected: ["E_UNKNOWN_TOPLEVEL_FORM"],
    },
    // Values that compile but cannot mean what was written: warned, not dropped.
    {
      label: "macro :step 0",
      src: "(fm1 (macro :vel [15 12 9] :step 0) c)",
      expected: ["W_MACRO_STEP_INVALID"],
    },
    // Every length position reads one way (language.md §7.4): a length, or
    // E_LENGTH_INVALID — never the old length kept in silence.
    // A note's words read note by note (language.md §5.4): a curve at the
    // note's time, a vector a key-on at a time; a loop that bakes it is said.
    {
      label: "a note's words take a curve or a vector",
      src: "(fm1 :len 8 :vel [15 9 12 9] c c _ c ~ c :vel+ (linear 0..-4 :len 1) c c " +
        ":oct [4 5] c c > c :gate-ratio (linear 1..0.5 :len 1/2) c c :vel (noise 8..15) c c " +
        "(let [line (linear 0..12 :len 1/1) acc [15 9]] (for [i 0..3] (note (+ 60 line))) :vel (+ acc -1) c c))",
      expected: [],
    },
    {
      label: "a loop over a moving word is said, unless a vector comes round whole",
      src: "(fm1 :len 8 :vel [15 9] (x 4 c c) :vel [15 9 12] (x 4 c c) (x 4 :vel [1 2 3] c))",
      expected: ["W_LOOP_BAKES"],
    },
    {
      label: "a curve written in (note …) is refused, a let names it",
      src: "(fm1 (note (+ 60 (sin 0..12 :len 1/1))))",
      expected: ["E_EVAL_TYPE"],
    },
    {
      label: "a :gate-ratio vector outside 0..1",
      src: "(fm1 :gate-ratio [1 1.5] c c)",
      expected: ["E_GATE_INVALID"],
    },
    // Vectors (language.md §7.1): elementwise arithmetic, bound by a let,
    // read where a word takes several values — refused elsewhere.
    {
      label: "vector arithmetic, a let's vector into for",
      src: "(fm1 :len 8 (let [maj7 [0 4 7 11]] (for [n (+ 60 maj7)] (note n)) (for [n (- 72 maj7)] (note n))))",
      expected: [],
    },
    {
      label: "vectors refused where one value decides",
      src: "(fm1 (let [v [1 2 3]] (if (= v 1) c) (note v) c))",
      expected: ["E_EVAL_TYPE", "E_EVAL_TYPE"],
    },
    {
      // Vectors meet from their first; where one has no element the others
      // stand as they are. A word's + is that arithmetic on what it holds,
      // and the notes go round the result — a note's own word or not.
      label: "vectors of two lengths: the longer's length, the rest standing",
      src: "(fm1 :len 8 :tl1 (- 10 [1 1] [1 1 1]) c c c :tl2 [30 45] :tl2+ [0 5 10] c c c c " +
        ":vel [15 9] :vel+ [0 -1 -2] c c c c :vel 10 :vel+ [-3] c c)",
      sameAs: "(fm1 :len 8 :tl1 8 c :tl1 8 c :tl1 9 c :tl1 8 :tl2 30 c :tl1 8 :tl2 50 c :tl1 9 :tl2 10 c :tl1 8 :tl2 30 c " +
        ":tl1 8 :tl2 50 :vel 15 c :tl1 9 :tl2 10 :vel 8 c :tl1 8 :tl2 30 :vel 0 c :tl1 8 :tl2 50 :vel 15 c :tl1 9 :tl2 10 :vel 7 c :tl1 8 :tl2 30 :vel 7 c)",
      expected: [],
    },
    // A vector on any other word is the word written before each note, one
    // element a key-on (language.md §5.4): what writing it by hand compiles to.
    {
      label: "a word's vector is the word written before each note",
      src: "(fm1 :len 8 :pan [left right] c c c :tl1 [30 45] c d ~ d e (let [k 30] :tl2 [k (+ k 5)] c :tl3 (+ k [0 5]) c c))",
      sameAs: "(fm1 :len 8 :pan left c :pan right c :pan left c :pan right :tl1 30 c :pan left :tl1 45 d ~ d :pan right :tl1 30 e " +
        ":pan left :tl1 45 :tl2 30 c :pan right :tl1 30 :tl2 35 :tl3 30 c :pan left :tl1 45 :tl2 30 :tl3 35 c)",
      expected: [],
    },
    {
      // The gate is one value written three ways: it holds the one written
      // last, a vector or a curve as a number.
      label: "the gate holds the one written last, vector or number",
      src: "(sqr1 :len 4 :gate [16 8] c c :gate-ratio 0.5 c c :gate-cut [16 8.] c c c :gate-ratio [0.5 0.25] :gate [8] c c :gate 16 c)",
      sameAs: "(sqr1 :len 4 :gate 16 c :gate 8 c :gate-ratio 0.5 c c :gate-cut 16 c :gate-cut 8. c :gate-cut 16 c :gate 8 c c :gate 16 c)",
      expected: [],
    },
    {
      label: ":gate and :gate-cut take a curve; a denominator below 0; a loop that bakes",
      src: "(sqr1 :len 4 :gate (linear 16..4 :len 1/1) c c :gate-cut (linear 16..8 :len 1/1) c c " +
        ":gate [16 8.] (x 2 c c c) :gate (linear 4..-4 :len 1/1) c c c c)",
      expected: ["W_LOOP_BAKES", "E_GATE_INVALID"],
    },
    {
      // The gate's + and * are arithmetic on the kind it holds, spelled for
      // it: a time (:gate), a time cut off (:gate-cut), a ratio (the
      // default, a full gate). A tap's :gate* is the suffix as anywhere.
      label: "the gate's + and * are on the kind it holds",
      src: "(fm1 :gate* 0.5 c :gate- 16 c :gate 8 :gate-ratio+ 0.1 c (delay 2 :gate-ratio 0.5 :time 16) c)",
      expected: ["E_GATE_INVALID", "E_UNKNOWN_KEYWORD", "E_GATE_INVALID", "E_DELAY_TARGET"],
    },
    {
      label: "every note's own word has + and *",
      src: "(fm1 :len 4 :len+ 16 c :len* 2 c :len+ -8 c :gate 8 :gate+ 16 c :gate* 2 c :gate-cut 16 :gate-cut+ 16 c " +
        ":gate-ratio 0.5 :gate-ratio+ 0.25 c :gate-ratio* 0.5 c :oct 2 :oct* 2 c)",
      sameAs: "(fm1 :len (ticks 120) c :len (ticks 240) c :len 2 c :gate 8. c :gate 4. c :gate-cut 8 c :gate-ratio 0.75 c :gate-ratio 0.375 c :oct 4 c)",
      expected: [],
    },
    {
      // Over a movement, each term in ticks: a curve's or an expression's
      // values are note denominators, a written vector's lengths.
      label: "a + and * on a moving length",
      src: "(fm1 :len (* 2 [2 4]) :len+ 16 c c :len [4 8] :len+ [16 -16] c c :len* 2 c :gate [8 16] :gate* 2 c c)",
      sameAs: "(fm1 :len (ticks 120) c :len (ticks 72) c :len (ticks 120) c :len (ticks 24) c :len (ticks 240) c " +
        ":gate 4 :len (ticks 48) c :gate 8 :len (ticks 240) c)",
      expected: [],
    },
    {
      label: "a length a + takes below 0",
      src: "(fm1 :len 8 :len+ -4 c :gate 16 :gate+ -8 c)",
      expected: ["E_LENGTH_INVALID", "E_GATE_INVALID"],
    },
    {
      // :len holds a vector or a curve: whatever takes its length from it
      // reads the next — a rest too, a tuplet and an echo one for all; a
      // note with its own length reads none. One length ends it.
      label: ":len holds a vector: a rhythm apart from its pitches",
      src: "(sqr1 :len [8 16 4.] c _ g c e4 g (t c d e) (note 60) c (echo 1 :vel+ -3) :len 8 c c " +
        "(let [r [8 16]] :len (* r 2) c c c))",
      sameAs: "(sqr1 c8 _16 g4. c8 e4 g16 :len 4. (t c d e) (note 60 8) c16 :len 4. (echo 1 :vel+ -3) :len 8 c c c16 c32 c16)",
      expected: [],
    },
    {
      label: ":len takes a curve; a loop that bakes it is said; an element that is no length",
      src: "(sqr1 :len (linear 16..4 :len 1/1) c c (x 2 c c) :len [8 16] (x 2 c c) :len [8 bogus] c)",
      expected: ["W_LOOP_BAKES", "E_LENGTH_INVALID"],
    },
    {
      // A + while the word holds a vector is arithmetic on what it holds:
      // numbers are added here, held to the word's range; the notes after
      // read the sum. A value written to the word itself ends the vector.
      label: "a + on a word that holds a vector is arithmetic on it",
      src: "(fm1 :len 8 :tl1 [30 45] :tl1+ 5 c c :tl1+ 1 c c :tl1 [120] :tl1+ 10 c :tl1 20 c :tl1+ 1 c)",
      sameAs: "(fm1 :len 8 :tl1 35 c :tl1 50 c :tl1 36 c :tl1 51 c :tl1 127 c :tl1 20 c :tl1+ 1 c)",
      expected: [],
    },
    {
      // What is no number here (a *, a $slot) is written after the value.
      label: "a * and a $slot on a word that holds a vector",
      src: "(def-val x 3)(fm1 :len 8 :tl1 [30 45] :tl1* 2 :tl1+ $x c c)",
      sameAs: "(def-val x 3)(fm1 :len 8 :tl1 30 :tl1* 2 :tl1+ $x c :tl1 45 :tl1* 2 :tl1+ $x c)",
      expected: [],
    },
    {
      // The chip's value now is not the compiler's to add a vector to.
      label: "a + vector on a word that holds none",
      src: "(fm1 :len 8 :tl1 30 :tl1+ [0 5] c c)",
      expected: ["E_VECTOR_BASE"],
    },
    {
      // :voice is the name written bare, and so is each element of its
      // vector — the voice already on too.
      label: ":voice, a name or a vector of names",
      src: "(def-fm kik init-fm :tl1 20)(def-fm hat init-fm :tl1 40)(fm1 :len 8 :voice hat c :voice [kik hat hat] c c c c hat c c)",
      sameAs: "(def-fm kik init-fm :tl1 20)(def-fm hat init-fm :tl1 40)(fm1 :len 8 hat c kik c hat c hat c kik c hat c c)",
      expected: [],
    },
    {
      // At a key-on the words are written in the order their vectors were:
      // a voice after a chip word sets it again, as by hand.
      label: "words' vectors are written in their order",
      src: "(def-fm kik init-fm :tl1 20)(def-fm hat init-fm :tl1 40)(fm1 :len 8 :tl1 [30 45] :voice [kik hat] c c :tl1 [30 45] c c)",
      sameAs: "(def-fm kik init-fm :tl1 20)(def-fm hat init-fm :tl1 40)(fm1 :len 8 :tl1 30 kik c :tl1 45 hat c kik :tl1 30 c hat :tl1 45 c)",
      expected: [],
    },
    {
      label: "an unknown word's vector is said where it is written, notes or not",
      src: "(fm1 :len 8 :bogus [1 2])",
      expected: ["E_UNKNOWN_KEYWORD"],
    },
    {
      label: ":voice on a pcm track and a wave channel; def-mod selects a wave",
      src: "(def-score :target pce)(def-wave buzz :wave (square -128..127))(def-wave soft :wave (sin -128..127))" +
        "(wave1 :len 8 :voice [buzz soft] c c c)(def-mod :voice soft :vel 9)",
      sameAs: "(def-score :target pce)(def-wave buzz :wave (square -128..127))(def-wave soft :wave (sin -128..127))" +
        "(wave1 :len 8 buzz c soft :vel 9 c buzz :vel 15 c)",
      expected: [],
    },
    {
      // A word whose one value is a list steps through a list of them; the
      // song's words take a vector as any word does.
      label: "a list-valued word's vector, a song-wide word's",
      src: "(fm1 :len 8 :snap [[0 4 7] [0 3 7]] c d :tempo [120 140] e f)",
      sameAs: "(fm1 :len 8 :snap [0 4 7] c :snap [0 3 7] d :snap [0 4 7] :tempo 120 e :snap [0 3 7] :tempo 140 f)",
      expected: [],
    },
    {
      label: "a word's vector in a loop: whole each pass or said; a name :voice does not take",
      src: "(def-fm kik init-fm :tl1 20)(fm1 :len 8 :pan [left right] (x 2 c c) (x 2 c c c) :voice [kik nope] c)",
      expected: ["W_LOOP_BAKES", "E_VOICE_NAME"],
    },
    // `noise` with no :len is one draw wherever a number goes (language.md
    // §11.1); with one, and the other stochastic curves, it sweeps inline.
    {
      label: "noise draws where a number goes",
      src: "(def-fm vv init-fm :tl1 (noise 10..20)) (fm1 vv :vol (noise 20..30) :tl2 (+ 4 (noise 0..5)) " +
        ":tl3 (linear :from 0 :to (noise 3..9) :len 1) (if (> (noise 0..1) 0.5) c d) (for [n [60 (noise 60..72)]] (note n)))",
      expected: [],
    },
    {
      label: "a stochastic curve sweeps inline; a noise with a :len is one",
      src: "(fm1 :vol (pink 20..30 :len 2 :hold 6f) c :tl1 (noise 0..9 :len 1) c :tempo (perlin 100..140 :len 1 :hold 6f) c)\n(fm3-csm :csm-rate (brown 100..200 :len 1) c)",
      expected: [],
    },
    // A seed from the nearest place written (language.md §11.1).
    {
      label: "seeds on the score and on a track",
      src: "(def-score :seed 3) (fm1 :len 8 (note (+ 60 (noise 0..12))) :seed 7 (note (+ 60 (noise 0..12))) " +
        "(macro :pitch (noise -9..9 :len 4f)) c)",
      expected: [],
    },
    {
      label: "a seed is a whole u32",
      src: "(def-score :seed -1) (fm1 :seed 1.5 c :seed $x c)",
      expected: ["E_SCORE_OPTION", "E_PARAM_VALUE", "E_VALUE_COMPILE_TIME"],
    },
    {
      // One refusal (words.js `compiled`): bare, inside an expression, a
      // vector or a curve's end, a `+`, a let's name for one.
      label: "a word the compiler reads takes no $slot, however it is written",
      src: "(def-val x 5)\n(fm1 :len 4 :vel $x :vel+ $x :vel (+ $x 1) :vel [$x 3] :vel (linear :from $x :to 3 :len 1) " +
        ":oct $x :oct* $x :gate $x :gate-ratio $x :gate-ratio (* $x 0.5) :gate-cut $x :len $x :len [$x 8] " +
        ":seed $x :shuffle $x :shuffle-base $x :tempo $x :tempo+ $x :tempo (linear :from $x :to 60 :len 1) " +
        "(let [v $x] :vel v :len v :gate-ratio v :tempo v) c)\n(fm3-csm :csm-rate 100 :csm-rate $x :csm-rate+ $x :csm-rate (+ 100 $x) c)",
      expected: Array(26).fill("E_VALUE_COMPILE_TIME"),
    },
    {
      label: "the words the driver reads take the $slot the compiler's do not",
      src: "(def-val x 5)\n(fm1 :len 4 :vol $x :semi $x c)",
      expected: [],
    },
    // A tap's words (language.md §12): pitch, gate and pan beside vel.
    {
      label: "delay and echo taps move pitch, gate and pan",
      src: "(fm1 :len 16 (delay 3 :vel+ -3 :semi+ 12 :time 16) c _ _ _ (delay :vel+ [-2 -4 -6] :semi+ [4 7 11] :time 16) c _ _ _ " +
        "(delay 3 :gate* 0.6 :time 16) c _ _ _ :pan left (delay 4 :vel+ -2 :pan [right left right left] :time 16) c _ _ _ _ " +
        "(delay :pan none) c (delay none) c e (echo 2 :vel+ -2 :semi+ 7))",
      expected: [],
    },
    // A word of a delay is cleared by its spelling in the tap table; :vel+
    // and :vel* are one word.
    {
      label: "(delay :word none) takes a tap word as written",
      src: "(fm1 :len 16 (delay 2 :vel* 0.5 :semi+ 7 :gate* 0.5 :time 16) c (delay :vel+ none) c (delay :gate* none) c (delay :semi+ none) c)\n" +
        "(fm2 :len 16 (delay 2 :vel+ -3 :semi+ 7 :time 16) c (delay :vel none) c (delay :semi none) c (delay :gate none) c)",
      expected: ["E_DELAY_TARGET", "E_DELAY_TARGET", "E_DELAY_TARGET"],
    },
    // :gate-ratio is a number as any other: read by the one reader, so
    // trailing junk is not a number.
    {
      label: ":gate-ratio reads a number, a name or an expression",
      src: "(fm1 :gate-ratio 0.5 c :gate-ratio .25 c (let [r 0.25] :gate-ratio r c :gate-ratio (* r 2) c))\n(fm2 :gate-ratio 0.5abc c)",
      expected: ["E_GATE_INVALID"],
    },
    // :pcm-voices' 0-3 is the part's that reads it: a target with no such
    // choice says only that it ignores the setting.
    {
      label: ":pcm-voices out of range on a target that ignores it",
      src: "(def-score :target pc88 :pcm-voices 5)\n(fm1 c)",
      expected: ["W_TARGET"],
    },
    {
      label: ":pcm-voices out of range on the Mega Drive",
      src: "(def-score :pcm-voices 5)\n(fm1 c)",
      expected: ["E_PCM_VOICES"],
    },
    // × $slot is refused on the words whose value is a signed 16-bit one
    // (ir/words.js `i16`): :pitch, :semi, :snap. Any other word takes it.
    {
      label: "× $slot on the signed 16-bit words",
      src: "(def-val d 5)\n(fm1 :pitch* $d :semi (* $d $d) :snap (* $d $d) :tl1 (* $d $d) c)\n(noise :noise-rate (* $d $d) c)",
      expected: ["E_EVAL_NOT_LOWERABLE", "E_EVAL_NOT_LOWERABLE", "E_EVAL_NOT_LOWERABLE"],
    },
    // A def with no parameters is its bare name; a list is a call of a def
    // that has them (language.md §9.1).
    {
      label: "a def with no parameters is written bare",
      src: "(def riff c e g)\n(def (up n) c e n)\n(fm1 riff (up g))\n(fm2 (riff))",
      expected: ["E_UNKNOWN_LIST"],
    },
    // A def that refers to itself is said where it is written, once, and
    // expands to nothing — used or not, directly or through another, however
    // many times its body names it. A parameter hides a def of its name, and
    // a call nested in its own argument is no ring.
    {
      label: "a def that refers to itself",
      src: "(def rr c rr rr rr)\n(def xa c xb)\n(def xb e xa)\n(def (ff n) c (ff n))\n(fm1 rr xa (ff e))",
      expected: ["E_DEF_RECURSION", "E_DEF_RECURSION", "E_DEF_RECURSION", "E_DEF_RECURSION"],
    },
    {
      label: "defs that only look like a ring",
      src: "(def (up n) c e n)\n(def (ff riff) riff)\n(def riff (ff c))\n(fm1 (up (up g)) riff)",
      expected: [],
    },
    // An import's options are :fx [...] and :over; anything else is said.
    {
      label: "an import's unknown option",
      src: "(import \"a.mmlisp\" :ovr)\n(import \"b.mmlisp\" :fx)\n(fm1 c)",
      expected: ["E_IMPORT_OPTION", "E_IMPORT_OPTION", "E_IMPORT_NOT_FOUND", "E_IMPORT_NOT_FOUND"],
    },
    // :prio's value is a number as anywhere: written or computed.
    {
      label: ":prio takes a number or an expression",
      src: "(fm1 :prio (+ 1 1) c)\n(fm1 :prio 3 e)\n(fm2 :prio 2.5 c)\n(fm3 :prio [1 2] c)",
      expected: ["E_PRIO_INVALID", "E_PRIO_INVALID"],
    },
    // A glide's start is a pitch with its octave or a number (the note's, or
    // the rate's Hz on fm3-csm-rate); what does not read is said, and so is
    // an argument past the length.
    {
      label: "(glide from T) reads its start",
      src: "(fm1 c (glide f5 8) d (glide 77 8) e (let [n 70] (glide (+ n 7) 8) d))\n" +
        "(fm2 c (glide zz 8) d (glide e 8) d (glide c4 8 9 9) d)\n" +
        "(fm3-csm init-fm c)\n(fm3-csm-rate c (glide 440 8) e (glide a4 8) c (glide (* 2 220) 8) e)",
      expected: ["E_GLIDE_ARGS", "E_GLIDE_ARGS", "E_GLIDE_ARGS"],
    },
    // A keyword with nothing after it has no value to hold: at a body's end
    // (a loop's and a let's too) and in a macro.
    {
      label: "a keyword with no value",
      src: "(fm1 c :vel)\n(fm2 :len)\n(fm3 (x 2 c :tl1) (let [n 2] c :oct) d)\n(fm4 (macro :vel) c (macro [:tl1 :tl2]) c)",
      expected: ["E_PARAM_VALUE", "E_PARAM_VALUE", "E_PARAM_VALUE", "E_PARAM_VALUE", "E_MACRO_VALUE_INVALID", "E_MACRO_VALUE_INVALID"],
    },
    {
      label: "a def cannot take a head's name, a builtin's or a curve's; a def read by position can",
      src: "(def sin c4) (def (linear a) a) (def + c) (def-fm max :alg 0) (def-wave saw :wave (saw 0..15 :len 32)) " +
        "(def-fm :alg 4) (def \"x\" c) (fm1 :voice max :vol (max 1 2) :tl1 (sin 0..10 :len 4) c)",
      expected: ["E_DEF_RESERVED", "E_DEF_RESERVED", "E_DEF_RESERVED", "E_DEF_NAME", "E_DEF_NAME"],
    },
    {
      label: "a curve's :seed out of 0..4294967295 is said and held, as its other params are",
      src: "(fm1 :vol (noise 0..10 :len 4 :seed -1) c :vol (noise 0..10 :len 4 :seed 5000000000) c :vol (noise 0..10 :len 4 :seed 7) c)",
      expected: ["W_CURVE_PARAM_CLAMPED", "W_CURVE_PARAM_CLAMPED"],
    },
    {
      label: "an undeclared $name is said wherever it is written: a word, a curve's end, a macro's curve and its depth",
      src: "(def-val d 3 0..10) (fm1 :tl1 $nope :tl2 (linear :from 0 :to $nope :len 4) (macro :tl3 (sin :from 0 :to $nope :len 8f)) " +
        "(macro :tl4 (* (sin :from 0 :to 10 :len 8f) $nope)) :tl1 (linear :from 0 :to $d :len 4) (macro :tl2 (* (sin :from 0 :to 10 :len 8f) $time)) c)",
      expected: ["E_VAL_UNDEFINED", "E_VAL_UNDEFINED", "E_VAL_UNDEFINED", "E_VAL_UNDEFINED"],
    },
    {
      label: "a $slot on a curve param the driver reads no slot for is the error an expression with one is",
      src: "(def-val d 3 0..10) (fm1 :tl1 (sin :from 0 :to 5 :len 4 :phase $d) :tl2 (sin :from 0 :to 5 :len 4 :phase (+ $d 1)) " +
        "c) (fm2 :tl3 (sin :from $d :to 5 :len 4) (macro :tl4 [5 (wait $d) 3]) c)",
      expected: ["E_CURVE_PARAM_RUNTIME", "E_CURVE_PARAM_RUNTIME", "E_CURVE_PARAM_RUNTIME"],
    },
    {
      label: "(midi …) and (hz …) take a note name, and a number, a name, an expression or a vector as the other builtins do",
      src: "(fm1 (let [n 60 ch [60 64 67]] :vol (/ (midi n) 6) (note (midi (+ n 2))) :vel (/ (hz ch) 40) (note (midi c+4)) c d " +
        ":vol (midi c) :vol (hz e) :vol (midi zz)))",
      expected: ["E_EVAL_OPERAND", "E_EVAL_OPERAND", "E_EVAL_OPERAND"],
    },
    {
      label: "a scaled macro's signal may be a number, one step held; a $ any other way is still refused",
      src: "(def-val d 128 0..255) (fm1 (macro :tl1 (* 40 $d)) c (macro :tl1 (* $d 40)) c (macro :tl1 (+ 40 $d)) c)",
      expected: ["E_EVAL_NOT_LOWERABLE"],
    },
    {
      label: "two looping curves combined past 255 steps compile: what a macro holds is the export's to say",
      src: "(fm1 (macro :tl1 (+ (sin :from 0 :to 10 :len 17f) (triangle :from 0 :to 10 :len 19f))) c)",
      expected: [],
    },
    {
      label: "a 17th def-val compiles: 16 is the driver's RAM, the MMB export's to say",
      src: "(def-val v0 0 0..127) (def-val v1 1 0..127) (def-val v2 2 0..127) (def-val v3 3 0..127) (def-val v4 4 0..127) (def-val v5 5 0..127) (def-val v6 6 0..127) (def-val v7 7 0..127) (def-val v8 8 0..127) (def-val v9 9 0..127) (def-val v10 10 0..127) (def-val v11 11 0..127) (def-val v12 12 0..127) (def-val v13 13 0..127) (def-val v14 14 0..127) (def-val v15 15 0..127) (def-val v16 16 0..127) (fm1 :v16 5 :tl1 $v16 c)",
      expected: [],
    },
    {
      label: "a wave's curve writes its :from, and a $name there is a def-val's or $time",
      src: "(def-score :target pce) (def-wave w :wave (sin 0..15)) (def-wave x :wave (sin :to 15)) (def-val d 3 0..9) " +
        "(wave1 :voice w :wave (+ w (saw :to 3)) c :wave (* w $nope) c :wave (* w $d) c :wave (* w $time) c)",
      expected: ["E_CURVE_FROM", "E_CURVE_FROM", "E_VAL_UNDEFINED"],
    },
    {
      label: "a slur where the channel has none — an FM3 operator, a sample — strikes the note, and says so",
      src: "(def-pcm k :file \"k.wav\") (fm3-1 c ~ d c ~ c) (fm1 c ~ d) (pcm1 :voice k c ~ d c ~ c)",
      expected: ["W_TIE_NOTHING", "W_TIE_NOTHING", "W_SAMPLE_BASE_UNKNOWN"],
    },
    {
      label: "a def-se part is one of the target's channels but one played several ways, and writes no song word",
      src: "(def-val q 1) (def-se z (fm3-1 c) (zz c) (fm1 :master 3 :lfo-sync on c) (fm2 :q 3 c) (sqr1 :tempo 100 c)) (fm1 c)",
      expected: ["E_SE_PART", "E_SE_PART", "E_SE_PART", "E_SE_PART", "E_SE_PART"],
    },
    {
      label: "a def-pcm's numbers take an expression, its :fx's too; a key with no value is said",
      src: "(def-pcm k :file \"k.wav\" :rate (* 2 8000) :frames (+ 100 20) :fx [(gain (+ 1 2))]) (def-pcm j :file \"j.wav\" :rate) (pcm1 :voice k c)",
      expected: ["E_PARAM_VALUE", "W_SAMPLE_BASE_UNKNOWN", "W_SAMPLE_BASE_UNKNOWN"],
    },
    {
      label: "a def-pcm's points take what a length takes; one that is not a length is said as a track's is",
      src: "(def-pcm k :file \"k.wav\" :pcm-start 10ms :pcm-len (ticks 24) :loop-start (frames 1) :loop-len (* 8 8)) " +
        "(def-pcm j :file \"j.wav\" :pcm-start zz) (pcm1 :voice k c)",
      expected: ["E_LENGTH_INVALID", "W_SAMPLE_BASE_UNKNOWN", "W_SAMPLE_BASE_UNKNOWN"],
    },
    {
      label: "tap words that disagree on the count, a word a form does not take",
      src: "(fm1 :len 16 (delay 3 :vel+ -1 :semi+ [1 2] :time 16) c (delay :vel+ [-1 -2] :semi+ (linear 0..12 :len 1/2) :time 16) c " +
        "c (echo 2 :pan left) (delay 2 :tl1+ 3 :time 16) c)",
      expected: ["E_DELAY_ARGS", "E_DELAY_ARGS", "E_ECHO_TARGET", "E_DELAY_TARGET"],
    },
    {
      label: "a tap's pan is written back, so it must be known, and the channel must have one",
      src: "(fm1 :len 16 :pan (sin -1..1 :len 1) (delay 2 :pan [left right] :time 16) c _ _) (sqr1 (delay 2 :pan [left right] :time 16) c)",
      expected: ["E_UNSUPPORTED_TARGET", "E_DELAY_PAN"],
    },
    {
      label: "length positions refuse what is not a length",
      src: "(def-val s 4) (fm1 :len $s c :len 8x c " +
        ":gate $s c :gate-cut [8x] c :shuffle-base nonsense c (note 60 $s) (glide 8x) c " +
        "(delay 2 :vel+ -1 :time $s) c)",
      expected: ["E_VALUE_COMPILE_TIME", "E_LENGTH_INVALID", "E_VALUE_COMPILE_TIME", ...Array(5).fill("E_LENGTH_INVALID")],
    },
    {
      label: "length positions take a let name and an expression",
      src: "(fm1 (let [half 2 step 16] :len half c :gate step c :gate-cut (ticks 12) c (note 60 half) " +
        "(glide step) c (delay 2 :vel+ -1 :time step) c :shuffle-base step c))",
      expected: [],
    },
    {
      label: "def-pcm number typo",
      src: '(def-pcm k :file "/k.wav" :rate 8k :offset 1.5 :frames 100)',
      expected: ["W_SAMPLE_KEY_INVALID", "W_SAMPLE_KEY_INVALID"],
    },
    {
      label: "shuffle in range: a short first step, a long one, a groove, straight",
      src: "(sqr1 :shuffle 30 c :shuffle 95 c :shuffle [7 6 3 4] c :shuffle 0 c :shuffle 50 c :shuffle none c)",
      expected: [],
    },
    {
      label: "shuffle out of range",
      src: "(sqr1 :shuffle 100 c :shuffle -5 c :shuffle [] c :shuffle [3 0] c)",
      expected: ["E_SHUFFLE_INVALID", "E_SHUFFLE_INVALID", "E_SHUFFLE_INVALID", "E_SHUFFLE_INVALID"],
    },
    // The shuffle warps the grid (§5.2): every onset lands on it, any length.
    { label: "shuffle: the sixteenth base by default", src: "(sqr1 :shuffle 70 :len 16 c d e f)", expected: [], onsets: [0, 34, 48, 82] },
    { label: "shuffle: base-length notes", src: "(sqr1 :shuffle 70 :shuffle-base 16 :len 16 c d e f)", expected: [], onsets: [0, 34, 48, 82] },
    { label: "shuffle: a dotted note", src: "(sqr1 :shuffle 70 :shuffle-base 16 :len 16 c8. d e f g)", expected: [], onsets: [0, 82, 96, 130, 144] },
    { label: "shuffle: a dotted rest", src: "(sqr1 :shuffle 70 :shuffle-base 16 :len 16 c _8. d e f)", expected: [], onsets: [0, 96, 130, 144] },
    { label: "shuffle: a short first step", src: "(sqr1 :shuffle 30 :len 16 c d e)", expected: [], onsets: [0, 14, 48] },
    { label: "shuffle: a groove", src: "(sqr1 :shuffle [7 6 3 4] :shuffle-base 16 :len 16 c d e f g)", expected: [], onsets: [0, 34, 62, 77, 96] },
    { label: "shuffle: a tuplet on the grid", src: "(sqr1 :shuffle 66 :len 16 (t c d e) f g)", expected: [], onsets: [0, 11, 21, 32, 48] },
    // An odd body is written k passes a turn, the leftover pass after it.
    { label: "shuffle: an odd loop body", src: "(sqr1 :shuffle 70 :len 16 (x 3 c d e) f)", expected: [], onsets: [0, 34, 48, 82, 96, 130, 144, 178, 192, 226] },
    { label: "shuffle: a groove's loop", src: "(sqr1 :shuffle [7 6 3 4] :shuffle-base 16 :len 16 (x 5 c d e) f)", expected: [],
      onsets: [0, 34, 62, 77, 96, 130, 158, 173, 192, 226, 254, 269, 288, 322, 350, 365] },
    { label: "shuffle: an endless section", src: "(sqr1 :shuffle 70 :len 16 #a c d e (go a))", expected: [], onsets: [0, 34, 48, 82, 96, 130] },
    // A body that sets the shuffle plays every pass as written (as a :len),
    // and what follows goes on from its first pass's end.
    { label: "shuffle: a section that starts it", src: "(sqr1 :len 16 #a c d :shuffle 70 e (go a))", expected: [], onsets: [0, 24, 48] },
    { label: "shuffle: a loop that restates it", src: "(sqr1 :len 16 :shuffle 70 (x 3 :shuffle 70 c d e) f)", expected: [], onsets: [0, 34, 48, 82] },
    { label: "shuffle: after a loop that sets it", src: "(sqr1 :len 16 (x 4 c d :shuffle 70 e) f g)", expected: [], onsets: [0, 24, 48, 82, 96] },
    { label: "shuffle-base of no length", src: "(sqr1 :shuffle 70 :shuffle-base 0 c)", expected: ["E_SHUFFLE_INVALID"] },
    {
      label: "shuffle squeezes a note to nothing",
      src: "(sqr1 :shuffle 2 :len 32 c d)",
      expected: ["W_SHUFFLE_SQUEEZED"],
    },
    {
      label: "shuffle loop off the steps",
      src: "(sqr1 :shuffle 70 :len 16 (x 3 c32 d) #a c32 d (go a 2))",
      expected: ["W_SHUFFLE_LOOP", "W_SHUFFLE_LOOP"],
    },
    {
      label: "an inline sweep's :wait is the sweep written that much later: a note cut by a tie",
      src: "(fm1 :len 4 :tl1 (linear :from 0 :to 60 :len 8 :wait 8) c d)",
      sameAs: "(fm1 :len 8 c ~ :tl1 (linear :from 0 :to 60 :len 8) c :len 4 d)",
      expected: [],
    },
    {
      label: "an inline sweep's :wait that ends on a note's start, and one inside a rest",
      src: "(fm1 :len 4 :tl1 (linear :from 0 :to 60 :len 8 :wait 4) c :tl2 (linear :from 0 :to 60 :len 8 :wait 8) _ d)",
      sameAs: "(fm1 :len 4 c :tl1 (linear :from 0 :to 60 :len 8) :len 8 _ :tl2 (linear :from 0 :to 60 :len 8) _ :len 4 d)",
      expected: [],
    },
    {
      label: "an inline sweep's :wait key-off is its note's key-off",
      src: "(fm1 :len 4 :gate-ratio 0.5 :tl1 (linear :from 0 :to 60 :len 8 :wait key-off) c d)",
      sameAs: "(fm1 :gate-ratio 0.5 :len 8 c ~ :tl1 (linear :from 0 :to 60 :len 8) c :len 4 d)",
      expected: [],
    },
    {
      label: "a :tempo sweep's :wait, from the tempo where it is written",
      src: "(fm1 :len 4 :tempo (linear :to 60 :len 4 :wait 8) c d)",
      sameAs: "(fm1 :len 8 c ~ :tempo (linear :from 120 :to 60 :len 4) c :len 4 d)",
      expected: [],
    },
    {
      label: "a sample point's sweep waits inside a note, past its key-off's tie",
      src: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :mode loop :len 4 :loop-start (linear :to 20ms :len 8 :wait 8) c c)",
      sameAs: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :mode loop :len 8 c ~ :loop-start (linear :from 9ms :to 20ms :len 8) c :len 4 c)",
      expected: [],
    },
    {
      label: "an inline sweep's :wait that outruns its loop's body or its track, or has no key-off, never starts",
      src: "(fm1 (x 2 :tl1 (linear 0..60 :len 8 :wait 4) c) (macro :tl1 (linear 0..60 :len 8 :wait 4)) c)\n(fm2 :tempo (linear :from 100 :to 200 :len 4 :wait 4) c)\n(fm3 :tl1 (linear 0..60 :len 8 :wait key-off) _)",
      expected: ["W_SWEEP_WAIT", "W_SWEEP_WAIT", "W_SWEEP_WAIT"],
    },
    {
      label: "an inline sweep's :wait does not cross a label or a (break): the track's flow may turn there",
      src: "(fm1 :len 4 :tl1 (linear 0..60 :len 8 :wait 8) #a c d (go a))\n(fm2 :len 4 (x 2 c :tl1 (linear 0..60 :len 8 :wait 8) (break) d))\n(fm3 :len 4 #a :tl1 (linear 0..60 :len 8 :wait 8) c (x 2 :tl1 (linear 0..60 :len 8 :wait 8) c (break) d) (go a))",
      expected: ["W_SWEEP_WAIT", "W_SWEEP_WAIT"],
    },
    {
      label: "a :csm-rate sweep waits for its note's key-off",
      src: "(fm3-csm :csm-rate 100 :csm-rate (linear :to 200 :len 4 :wait key-off) c)",
      expected: [],
    },
    // A word the compiler reads is read where its events are placed: a
    // waiting sweep starts at the value when it starts, and a `+` after it is
    // on where it has got to.
    {
      label: "a waiting :tempo sweep with no :from starts at the tempo written inside its wait",
      src: "(fm1 :len 4 :tempo (linear :to 60 :len 4 :wait 8) :tempo 100 c d)",
      sameAs: "(fm1 :len 4 :tempo 100 c8 ~ :tempo (linear :from 100 :to 60 :len 4) c8 d)",
      expected: [],
    },
    {
      label: "a :tempo sweep with no :from starts where a sweep under way has got to, another track's too",
      src: "(fm1 :len 4 :tempo 150 c c)\n(fm2 :len 4 c :tempo (linear :to 60 :len 4) c)",
      sameAs: "(fm1 :len 4 :tempo 150 c c)\n(fm2 :len 4 c :tempo (linear :from 150 :to 60 :len 4) c)",
      expected: [],
    },
    {
      label: ":csm-rate+ after a sweep that waits for the key-off is on the rate before it",
      src: "(fm3-csm :len 4 :csm-rate 100 :csm-rate (linear :to 200 :len 4 :wait key-off) c :csm-rate+ 0 c c)",
      sameAs: "(fm3-csm :len 4 :csm-rate 100 :csm-rate (linear :from 100 :to 200 :len 4 :wait key-off) c :csm-rate 100 c c)",
      expected: [],
    },
    {
      label: "a :csm-rate written inside a sweep's wait is where the sweep starts, and a + after the sweep is on its end",
      src: "(fm3-csm :len 4 :csm-rate 100 :csm-rate (linear :to 200 :len 4 :wait 8) :csm-rate 300 c c :csm-rate+ 0 c)",
      sameAs: "(fm3-csm :len 4 :csm-rate 100 :csm-rate (linear :from 300 :to 200 :len 4 :wait 8) :csm-rate 300 c c :csm-rate 200 c)",
      expected: [],
    },
    {
      label: "a waiting :csm-rate sweep with no :from starts where the sweep under way has got to (Timer A's period)",
      src: "(fm3-csm :len 4 :csm-rate (linear :from 100 :to 200 :len 1) :csm-rate (linear :to 400 :len 4 :wait 4) c c c)",
      sameAs: "(fm3-csm :len 4 :csm-rate (linear :from 100 :to 200 :len 1) :csm-rate (linear :from 114.29 :to 400 :len 4 :wait 4) c c c)",
      expected: [],
    },
    {
      label: "a rest's stop and the note that starts the buzz again keep the rate a + is on",
      src: "(fm3-csm :len 4 :csm-rate 100 c _ c :csm-rate+ 5 c :csm-rate none c :csm-rate (linear :to 200 :len 4) c)",
      sameAs: "(fm3-csm :len 4 :csm-rate 100 c _ c :csm-rate 105 c :csm-rate none c :csm-rate (linear :from 105 :to 200 :len 4) c)",
      expected: [],
    },
    {
      label: ":csm-rate+ and a curve with no :from, with no rate before them",
      src: "(fm3-csm :len 4 :csm-rate+ 5 c)\n(fm3-csm :len 4 :csm-rate (linear :to 200 :len 4) c)",
      expected: ["E_CSM_RATE_INVALID", "E_CSM_RATE_INVALID"],
    },
    {
      // Written out under the layers, it is the first pass's label.
      label: "a label in a counted loop on a channel with :prio layers",
      src: "(fm1 :prio 1 (x 2 #a c) #b c (go b))\n(fm1 :prio 5 g)",
      expected: [],
    },
    {
      // What it folds to decides: a number is a step, as one written.
      label: "an expression in a macro's step vector",
      src: "(def m (macro :vol [15 #sus (+ 7 7) 13 #rel 0]))\n(fm1 m c)",
      sameAs: "(def m (macro :vol [15 #sus      14 13 #rel 0]))\n(fm1 m c)", // the same columns
      expected: [],
    },
    {
      // On the tempo the song plays there: another track's at the same tick
      // before it, a sweep where it has got to.
      label: "a :tempo+ / :tempo* on the song's tempo",
      src: "(fm1 :tempo 140 c c)\n(fm2 :tempo+ 10 c :tempo* 0.5 c)",
      sameAs: "(fm1 :tempo 140 c c)\n(fm2 :tempo  150 c :tempo   75  c)",
      expected: [],
    },
    {
      label: "a :tempo+ to 0 or under",
      src: "(fm1 :tempo 100 c :tempo+ -100 c)",
      expected: ["E_TEMPO_INVALID"],
    },
    {
      label: "a :seed+ / :seed* on the seed in force",
      src: "(def m (macro :tl1 (noise 0..60 :len 4)))\n(def-score :seed 7)\n(fm1 :seed* 2 m c :seed+ 1 m c)",
      sameAs: "(def m (macro :tl1 (noise 0..60 :len 4)))\n(def-score :seed 7)\n(fm1 :seed  14 m c :seed  15 m c)",
      expected: [],
    },
    {
      label: "a :seed+ with no seed, and one past the range",
      src: "(fm1 :seed+ 1 c)\n(fm2 :seed 5 :seed* 0.5 c)",
      expected: ["E_PARAM_VALUE", "E_PARAM_VALUE"],
    },
    {
      // `+` adds a length, also on a vector it holds; `*` scales.
      label: "a :shuffle-base+ / :shuffle-base*",
      src: "(sqr1 :shuffle 70 :shuffle-base 16 :shuffle-base+ 16 :len 16 c c c c)\n(sqr2 :shuffle 70 :shuffle-base* 2 :len 16 c c c c)",
      sameAs: "(sqr1 :shuffle 70 :shuffle-base 16 :shuffle-base  8  :len 16 c c c c)\n(sqr2 :shuffle 70 :shuffle-base  8 :len 16 c c c c)",
      expected: [],
    },
    {
      label: "a :csm-rate+ / :csm-rate* on the rate running",
      src: "(fm3-csm :csm-rate 100 c :csm-rate+ 10 c :csm-rate* 2 c)",
      sameAs: "(fm3-csm :csm-rate 100 c :csm-rate  110 c :csm-rate  220 c)",
      expected: [],
    },
    {
      // Timer A stops, and a note does not start it: the next value does.
      label: ":csm-rate none",
      src: "(fm3-csm :csm-rate 100 c :csm-rate none c _ c :csm-rate 200 c)",
      csmRates: ["0 hz 100", "48 run false", "192 hz 200"],
      expected: [],
    },
    {
      label: "a :csm-rate it cannot read",
      src: "(def-val x 3)\n(fm3-csm :csm-rate $x c :csm-rate loud c)",
      expected: ["E_VALUE_COMPILE_TIME", "E_CSM_RATE_INVALID"],
    },
    {
      label: "a :csm-rate+ before any rate",
      src: "(fm3-csm :csm-rate+ 10 c :csm-rate (linear :to 200 :len 4) c)",
      expected: ["E_CSM_RATE_INVALID", "E_CSM_RATE_INVALID"],
    },
    {
      label: "a :csm-rate value is read as any value is: a let's name, a draw",
      src: "(fm3-csm (let [r 150] :csm-rate r c) :csm-rate (noise 100..200) c)",
      expected: [],
    },
    {
      label: "a let's name for a curve sweeps :tempo and :csm-rate as the curve written there does",
      src: "(fm1 (let [s (linear 100..200 :len 4)] :tempo s c))\n(fm3-csm :csm-rate 100 c (let [s (linear :to 200 :len 4)] :csm-rate s c))",
      sameAs: "(fm1 :tempo (linear 100..200 :len 4) c)\n(fm3-csm :csm-rate 100 c :csm-rate (linear :to 200 :len 4) c)",
      expected: [],
    },
    {
      label: "a note's word's curve with no :from starts at its value where it is written",
      src: "(fm1 :len 8 :vel 12 c :vel (linear :to 4 :len 2) c c :oct 3 :oct [(linear :to 6 :len 2) 2] c c :gate-ratio 0.5 :gate-ratio (linear :to 1 :len 2) c c)",
      sameAs: "(fm1 :len 8 :vel 12 c :vel (linear 12..4 :len 2) c c :oct 3 :oct [(linear 3..6 :len 2) 2] c c :gate-ratio 0.5 :gate-ratio (linear 0.5..1 :len 2) c c)",
      expected: [],
    },
    {
      label: "a :len curve with no :from starts at the note denominator nearest the length now",
      src: "(fm1 :len 4. :len (linear :to 16 :len 2) c c c)",
      sameAs: "(fm1 :len 4. :len (linear 3..16 :len 2) c c c)",
      expected: [],
    },
    {
      label: "a note word's curve with no :from where it has no value now to start at",
      src: "(fm1 :len 8 :vel+ (linear :to -8 :len 2) c :vel (+ 2 (linear :to 9 :len 2)) c :gate (linear :to 32 :len 2) c)",
      expected: ["E_CURVE_FROM", "E_CURVE_FROM", "E_CURVE_FROM"],
    },
    {
      label: "a sample point's curve with no :from starts at the point where the track is",
      src: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :loop-len (linear :to 5ms :len 4) c :loop-start 12ms c :loop-start (linear :to 20ms :len 4) c :loop-start (linear :to 9ms :len 4) c)",
      sameAs: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :loop-len (linear :from 27ms :to 5ms :len 4) c :loop-start 12ms c :loop-start (linear :from 12ms :to 20ms :len 4) c :loop-start (linear :from 16ms :to 9ms :len 4) c)",
      expected: [],
    },
    {
      label: "a def-pcm's point is the sample's time: a curve starts at it as the note that starts there hears it",
      src: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :oct 3 :loop-start (linear :to 20ms :len 4) c :loop-len (linear :to 1ms :len 4) c)",
      sameAs: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :oct 3 :loop-start (linear :from 18ms :to 20ms :len 4) c :loop-len (linear :from 54ms :to 1ms :len 4) c)",
      expected: [],
    },
    {
      label: "a sample point's curve before a rest starts at the point of the note before, and with none before at the first note's",
      src: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop :loop-len (linear :to 1ms :len 4) _ :oct 3 c c :loop-start (linear :to 20ms :len 4) _ :oct 4 c)",
      sameAs: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop :loop-len (linear :from 54ms :to 1ms :len 4) _ :oct 3 c c :loop-start (linear :from 18ms :to 20ms :len 4) _ :oct 4 c)",
      expected: [],
    },
    {
      label: "a sample point's curve starts where a looping curve has got to",
      src: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :loop-start (triangle :from 10ms :to 20ms :len 2) c :loop-start (linear :to 5ms :len 4) c)",
      sameAs: "(def-pcm pad :file \"/pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 pad :mode loop c :loop-start (triangle :from 10ms :to 20ms :len 2) c :loop-start (linear :from 15ms :to 5ms :len 4) c)",
      expected: [],
    },
    {
      label: "a part that reads a point at key-on sweeps it as any does, a curve with no :from starting where the one before ended",
      src: "(def-score :target pc88)\n(def-pcm pad :file \"/pad.wav\" :pcm-start 9ms :pcm-end 36ms)\n(pcm1 pad c :pcm-start (linear :to 20ms :len 8) c :pcm-start (linear :to 30ms :len 8) c)",
      sameAs: "(def-score :target pc88)\n(def-pcm pad :file \"/pad.wav\" :pcm-start 9ms :pcm-end 36ms)\n(pcm1 pad c :pcm-start (linear :from 9ms :to 20ms :len 8) c :pcm-start (linear :from 20ms :to 30ms :len 8) c)",
      expected: [],
    },
    {
      label: "a sample point's curve with no :from where the point is the sample's end",
      src: "(def-pcm hit :file \"/hit.wav\")\n(pcm1 hit c :pcm-end (linear :to 20ms :len 4) c :pcm-end 50ms :pcm-len (linear :to 5ms :len 4) c)",
      expected: ["E_CURVE_FROM"],
    },
    {
      label: "a sample point's + adds a length and its * a number, to the point where the track is",
      src: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :mode loop :len 4 c :loop-start+ 3ms c :loop-len* 2 c :loop-start (linear :from 12ms :to 20ms :len 4) _ :loop-start+ 1ms c :pcm-start+ 8 c)",
      sameAs: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :mode loop :len 4 c :loop-start 12ms c :loop-len 42ms c :loop-start (linear :from 12ms :to 20ms :len 4) _ :loop-start 21ms c :pcm-start 8 c)",
      expected: [],
    },
    {
      label: "a sample point reads a length as every length is read",
      src: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :len 4 (let [n 8] :pcm-start (+ n 8) c :pcm-len (ticks 12) c :loop-len (frames 3) c :pcm-start n c))",
      sameAs: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :len 4 :pcm-start 16 c :pcm-len 12t c :loop-len 3f c :pcm-start 8 c)",
      expected: [],
    },
    {
      label: "a $slot is a sample point itself: a value, a vector's element, a curve's end",
      src: "(def-val x 5)\n(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :mode loop :len 4 :pcm-start $x c :pcm-start [8 $x] c c :loop-len (linear :from $x :to 20ms :len 4) c)",
      expected: [],
    },
    {
      label: "arithmetic on a sample point is the compiler's: no $slot in it, none on a point a slot wrote or the sample's end",
      src: "(def-val x 5)\n(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p :len 4 :pcm-start+ $x c :pcm-start (+ 8 $x) c :pcm-start $x :pcm-start+ 8 c :loop-start $x :loop-start (linear :to 9ms :len 4) c :pcm-end* 2 c :loop-len* (linear :to 2 :len 4) c)",
      // (what the writer says, then what the pass over the track's points does)
      expected: ["E_PARAM_VALUE", "E_PARAM_VALUE", "E_EVAL_TYPE", "E_PARAM_VALUE", "E_CURVE_FROM", "E_PARAM_VALUE"],
    },
    {
      label: "a sample point takes no macro",
      src: "(def-pcm p :file \"/p.wav\" :loop-start 9ms :loop-end 30ms)\n(pcm1 p (macro :loop-start [9ms 12ms]) c)",
      expected: ["E_MACRO_TARGET"],
    },
    {
      label: "a + of less than half a step adds nothing and says so; an expression keeps the fraction",
      src: "(fm1 :vol 20 c :vol+ 0.4 c :vol+ 0.6 c :vol (+ 20 0.4 0.4) c :pan+ 0.4 c)",
      sameAs: "(fm1 :vol 20 c c :vol+ 1 c :vol 21 c :pan+ 0.4 c)",
      expected: ["W_ADD_NOTHING"],
    },
    {
      label: "a :csm-rate curve with no :from sweeps from the rate running",
      src: "(fm3-csm :csm-rate 100 c :csm-rate (linear :to 200 :len 4) c)",
      sameAs: "(fm3-csm :csm-rate 100 c :csm-rate (linear 100..200 :len 4) c)",
      expected: [],
    },
    {
      label: "comments inside a curve form are not elements",
      src: "(fm1 :tl1 (linear 0..60 ; open up\n  :len 8) c (macro :tl1 (sin 0..20 :len ; held\n  4 :rate 2)) e)",
      expected: [],
    },
    {
      label: "curve value written without its keyword",
      src: "(fm1 :len 8 (note (+ 60 (noise -12..12 3))) (macro :tl1 (sin -20..20 8)) c (note (+ 60 (noise -12..12 :seed 3))) (macro :tl1 (sin -20..20 :len 8)) c)",
      expected: ["E_CURVE_STRAY_VALUE", "E_CURVE_STRAY_VALUE"],
    },
    {
      label: "curve param that does not read",
      src: "(fm1 (macro :tl1 (sin :from 0 :to 20 :len 8x :phase p)) c (macro :tl1 (sin :from 0 :to 20 :len 8 :phase 4)) c)",
      expected: ["W_CURVE_PARAM_INVALID", "W_CURVE_PARAM_INVALID"],
    },
    {
      label: "curve params from compile-time values",
      src: "(def-val v 5)\n(fm1 (let [n 20 w 2] (macro :tl1 [(wait (* w 8)) (sin :from $v :to (* n 2) :len (+ 4 4) :phase (+ 60 4) :rate n)]) :tl2 (linear :from 0 :to n :len (frames 12)) c))",
      expected: [],
    },
    {
      label: "curve param expression with a $",
      src: "(def-val v 5)\n(fm1 (macro :tl1 (linear :from 0 :to (+ $v 4) :len 8)) c (let [x (* $v 2)] :tl1 (linear :from 0 :to x :len 8) c))",
      expected: ["E_CURVE_PARAM_RUNTIME", "E_CURVE_PARAM_RUNTIME"],
    },
    {
      label: "let binds as a [name expr …] vector",
      src: "(def riff c d)\n(fm1 :len 8 (let [root 60 up (+ root 2)] (note root) (note up)) :tl1 (let [x 30] (+ x 5)) c (let ((old 1)) c) (let [odd 1 two] c) (let [riff 60] c))",
      expected: ["E_LET_SHADOWS_DEF", "E_LET_BINDING", "E_LET_BINDING"],
    },
    {
      label: "for: values, names, passes",
      src: "(def riff c d)\n(def-val v 3 0..10)\n(fm1 :len 16 (for [i 0..3 n [0 7]] (note (+ 60 i n))) (for [i 7] c) (for [i 0.5..2] c) (for [i [$v]] c) (for [c 0..1] d) (for [riff 0..1] d) (for [lo 0..99 hi 0..99] c) (for [] c) :tl1 (for [i 0..1] 3))",
      expected: ["E_LET_SHADOWS_DEF", "E_FOR_VALUES", "E_FOR_VALUES", "E_EVAL_TYPE", "E_LET_NAME", "E_FOR_COUNT", "E_FOR_VALUES", "E_EVAL_UNKNOWN_HEAD"],
    },
    {
      label: "if: tests, arity, $ and curve tests",
      src: "(def riff c e g)\n(def-val v 3 0..10)\n(fm1 :len 16 (for [i 0..7] (if (= (mod i 4) 0) (note 72) (note 60))) (if (< 1 2) riff b) (if 0 c) :tl1 (if (<= 1 1 2) 10 20) (if (= $v 1) c) :tl1 (if 1 2) (if 1) (if (sin :from 0 :to 1 :len 4f) c) (note (mod 3 0)))",
      expected: ["E_EVAL_TYPE", "E_EVAL_ARITY", "E_EVAL_ARITY", "E_EVAL_TYPE", "E_EVAL_DIV_ZERO"],
    },
    {
      label: "parametric def: a name the argument mentions is not captured",
      // Captured, (hi n) would play n + n = 180 (past g9: W_TARGET), and (sh 0)
      // would bind the name 0 (E_LET_NAME).
      src: "(def (hi root) (for [n [0 90]] (note (+ root n))))\n(def (sh n) (let [m (+ n 1) n 5] (note (+ 60 m n))))\n(fm1 :len 8 (let [n 20] (hi n)) (sh 0))",
      expected: [],
    },
    {
      label: ":snap: its classes are whole numbers; no word, fraction, note name; not on pcm",
      src: "(fm1 :len 8 :snap foo c :snap [0 4.5] c :snap [c e g] c :snap [0 4 7] :snap 2741 :snap none c)\n(pcm1 :snap [0] c)",
      expected: ["E_PARAM_VALUE", "E_PARAM_VALUE", "E_EVAL_OPERAND", "E_PCM_NO_PITCH", "E_PCM_SAMPLE_REQUIRED"],
    },
    {
      label: ":snap and :lfo-sync are written as any word: + *, a curve, a $value, a macro",
      src: "(def-val v 1 0..4095)\n(fm1 :len 8 :snap+ 1 c :snap* 2 c :snap (linear 0..4095 :len 4) c :snap $v c (macro :snap [[0 4 7] 137 none]) c\n  :lfo-sync 1 c :lfo-sync+ -1 c :lfo-sync (linear 1..0 :len 4) c :lfo-sync $v c (macro :lfo-sync [on off 1]) c)",
      expected: [],
    },
    {
      label: "the SSG envelope's moves and a MIDI channel's settings take every form",
      src: "(def-score :target pc88)\n(sqr1 :len 8 :mode env :env 8 :env-rate note :env-semi+ 12 c :env-detune* 2 c :env-semi (linear 0..-12 :len 4) c (macro :env-semi [0 -12] :env-detune [0 3]) c :env (linear 8..14 :len 4) c)",
      expected: [],
    },
    {
      label: "an effect steps no song word by a macro either",
      src: "(def-val d 1)\n(def-se zap (fm1 :len 8 (macro :master [1 2] :lfo-sync [on off] :d [1 2] :tl1 [1 2]) c))\n(fm1 c)",
      expected: ["E_SE_PART", "E_SE_PART", "E_SE_PART"],
    },
    {
      label: "a MIDI channel's :prog :bank :bend-range take a macro",
      src: "(def-score :target midi)\n(ch1 :len 8 (macro :prog [5 40] :bank [0 1] :bend-range [2 12]) c c)",
      expected: [],
    },
    {
      label: "~ with nothing to join: no note before it, a rest or the track's end after it; a (break)'s exit joins",
      src: "(fm1 ~ c d _ ~ e f ~ _ g ~)\n(fm2 (x 2 _8 c d (break) ~ d e _) ~ d e)",
      expected: ["W_TIE_NOTHING", "W_TIE_NOTHING", "W_TIE_NOTHING", "W_TIE_NOTHING"],
    },
    {
      label: "a note past its channel's reach is said once a track; a moving pitch, a sample and CSM are not",
      src: "(def-score :pcm-voices 1)\n(def-pcm k :file \"/k.wav\")\n(def-fm r init-fm)\n(sqr1 :oct 1 c d :oct 3 c (macro :pitch (linear 0..-4800 :len 4)) c)\n(fm1 :oct 9 c)\n(pcm1 k :oct 1 c)\n(fm3-csm r :oct 9 c)\n(fm3-csm-rate :oct 2 c)",
      expected: ["W_TARGET", "W_TARGET"],
    },
    {
      label: "a note past its track's reach plays the end's pitch, said once a track: any octave, (note N), a :key, a tap",
      src: "(def-fm k init-fm :key 100)\n(fm1 :oct -1 c c)\n(fm2 :oct 0 < c)\n(fm3 o-5 c)\n(fm4 :oct 0 c :oct 11 c (note 5) (note 130))\n(fm5 k :oct 8 c)\n(fm6 :oct 8 g (echo 1 :semi+ 24) (delay 2 :time 8 :semi+ 24) g)",
      expected: ["W_TARGET", "W_TARGET", "W_TARGET", "W_TARGET", "W_TARGET", "W_TARGET"],
    },
    {
      label: "fm3-csm-rate's notes reach a1–b10; a rate in Hz past Timer A's is clamped, each said",
      src: "(fm3-csm :len 1 c)\n(fm3-csm-rate :len 4 :oct 10 c :oct 11 c :oct 0 c 20)",
      expected: ["W_CSM_RATE_CLAMPED", "W_TARGET"],
    },
    {
      label: "echo before any note",
      src: "(fm1 (echo 3 :vel+ -3) c d (echo 2 :vel+ -2))",
      expected: ["W_ECHO_NO_NOTE"],
    },
    {
      label: "def-pcm rate not above 0",
      src: '(def-pcm k :file "/k.wav" :rate 0)',
      expected: ["W_SAMPLE_KEY_INVALID"],
    },
    {
      label: "wait value typo",
      src: "(fm1 (macro :tl1 (linear 0..60 :len 8 :wait 4x) :vel [15 (wait zz) (linear 15..0 :len 4)]) c)",
      expected: ["W_WAIT_INVALID", "W_WAIT_INVALID"],
    },
    // A noise curve where a number is needed is one draw (language.md §11.1).
    {
      label: "noise drawn as a note, a length and a rounded value",
      src: "(fm1 (let [root 60] (note (+ root (noise 0..12))) (note (+ root (noise 0..12)) (frames (round (noise 10..20)))) (for [i 0..1] (note (+ root (round (noise 0..12 :seed 1)))))))",
      expected: [],
    },
    {
      label: "every compile-time number takes an expression",
      src: "(def-score :pcm-voices (+ 1 0))\n(def-val g (+ 10 10) :from 0 :to (* 4 10))\n(def-mod :ch fm2 :vel+ (- 2))\n(def-se hit :prio (+ 1 2) (fm1 c))\n(fm4 :shuffle (+ 50 10) c c)\n(fm2 :gate-ratio (/ 1 2) c :gate-cut (ticks 12) c (x (+ 1 2) c) #a c (go a (+ 1 1)) (trig (+ 1 2)) (echo (+ 1 1) :vel+ -3) c (delay (+ 1 2) :vel+ -4 :time (* 2 4)) c :oct (round (noise 4..6)) c)",
      expected: [],
    },
    {
      label: "midi and hz",
      src: "(def (rnd root) (note (+ root (noise 0..12))))\n(fm1 (rnd (midi c+4)) (note (midi b-3)) :tl1 (round (/ (hz a4) 22)))\n(def-fm v :alg 7)\n(fm3-csm v)\n(fm3-1 :oct 5 c)\n(fm3-csm-rate (note (midi e3)))",
      expected: [],
    },
    {
      label: "hz as an inline CSM rate",
      src: "(def-fm v :alg 4)\n(fm3-csm v :oct 4 :csm-rate (hz a3) c :csm-rate (* 2 (hz a3)) c)",
      expected: [],
    },
    {
      label: "midi takes a note name with its octave",
      src: "(fm1 (note (midi c)) (note (midi 60)))",
      expected: ["E_EVAL_OPERAND", "E_EVAL_OPERAND"],
    },
    {
      label: "a movement curve where a number is needed",
      src: "(fm1 (note (+ 60 (pink 0..12))))",
      expected: ["E_EVAL_TYPE"],
    },
    // CSM with the operators as tracks (language.md §15): a note-less
    // (fm3-csm voice) beside fm3-1..fm3-4, the rate from an fm3-csm-rate track.
    {
      label: "CSM formant tracks accepted",
      src: "(def-fm v :alg 7)\n(fm3-csm v)\n(fm3-1 :oct 5 c (macro :vol [31 16]) c)\n(fm3-2 :oct 6 e)\n(fm3-csm-rate :oct 3 c _ c)",
      expected: [],
    },
    {
      label: "CSM formant tracks: a note on fm3-csm",
      src: "(def-fm v :alg 7)\n(fm3-csm v c)\n(fm3-1 :oct 5 c)\n(fm3-csm-rate :oct 3 c)",
      expected: ["E_FM3_MODE_CONFLICT"],
    },
    {
      label: "CSM formant tracks without a rate track",
      src: "(def-fm v :alg 7)\n(fm3-csm v)\n(fm3-1 :oct 5 c)",
      expected: ["E_CSM_RATE_MISSING"],
    },
    {
      label: "CSM formant tracks: inline :csm-rate beside the rate track",
      src: "(def-fm v :alg 7)\n(fm3-csm v :csm-rate 200)\n(fm3-1 :oct 5 c)\n(fm3-csm-rate :oct 3 c)",
      expected: ["E_CSM_RATE_SOURCE_CONFLICT"],
    },
    {
      label: "fm3-1 beside fm3-csm-rate alone",
      src: "(fm3-1 :oct 5 c)\n(fm3-csm-rate :oct 3 c)",
      expected: ["E_FM3_MODE_CONFLICT"],
    },
    {
      label: "fm3 beside fm3-csm",
      src: "(fm3 c)\n(fm3-csm c)",
      expected: ["E_FM3_MODE_CONFLICT"],
    },
    {
      label: "def-se part on CH3",
      src: "(fm1 c)\n(def-se hit (fm3 c) (fm3-1 c) (fm3-csm c) (fm2 c))",
      expected: ["E_SE_PART", "E_SE_PART", "E_SE_PART"],
    },
    // A body reads its words; a def-val may not take one, nor `time` or `step`.
    {
      label: "a name that is no body word is said where it is written",
      src: "(fm1 :step [1 2] :time [1 2] c)",
      expected: ["E_UNKNOWN_KEYWORD", "E_UNKNOWN_KEYWORD"],
    },
    {
      label: "a def-val may not take a word a channel reads",
      src: "(def-val wave 0)(def-val prio 0)(def-val time 0)(def-val step 0)(def-val vel 0)(def-val pcm-voices 0)(fm1 c)",
      expected: ["E_DEFVAL_NAME", "E_DEFVAL_NAME", "E_DEFVAL_NAME", "E_DEFVAL_NAME", "E_DEFVAL_NAME"],
    },
    // A word's vector is said where it is written, with no note after it:
    // the channel has the word, each element is one it takes, its + / *.
    {
      label: "a vector's element is said where it is written",
      src: "(fm1 c :pan [left bogus] :pcm-start [0 16] :csm-rate [100 200])",
      expected: ["E_PARAM_VALUE", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "a + / * a held word's reader refuses is said where it is written",
      src: "(pcm1 kick c :pcm-start [0 16] :pcm-start+ $x)\n(fm1 c :shuffle [[1 2]] :shuffle+ 1)\n(def-pcm kick :file \"kick.wav\")",
      expected: ["E_PARAM_VALUE", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "a + / * on a held vector is on the vector, not on the value before it",
      src: "(fm1 :seed [1 2] :seed+ 1 c d)\n(fm3-csm :csm-rate [100 200] :csm-rate* 2 c d)",
      expected: [],
    },
    {
      label: "checking a vector draws nothing: a let's noise is drawn by the notes",
      src: "(def-score :seed 7)\n(fm1 :len 8 (let [k (noise 0..9)] :tl1 [k 3] c c c))",
      sameAs: "(def-score :seed 7)\n(fm1 :len 8 (let [k (noise 0..9)] :tl1 k c :tl1 3 c :tl1 k c))",
      expected: [],
    },
    // :lfo-wave is a list only where a part has a table (the FDS's): the
    // OPM's waveform holds a vector as every word does.
    {
      label: "x68k :lfo-wave holds a vector of waveforms",
      src: "(def-score :target x68k)\n(fm1 :len 8 :lfo-wave [saw square] c c c)",
      sameAs: "(def-score :target x68k)\n(fm1 :len 8 :lfo-wave saw c :lfo-wave square c :lfo-wave saw c)",
      expected: [],
    },
    {
      label: "x68k :lfo-wave's vector of vectors is a type error",
      src: "(def-score :target x68k)\n(fm1 :len 8 :lfo-wave [[0] [1]] c c)",
      expected: ["E_EVAL_TYPE"],
    },
    {
      label: "the FDS's :lfo-wave is a table, so it takes no macro",
      src: "(def-score :target fc)\n(fds-wave (macro :lfo-wave [0 1 2]) c)",
      expected: ["E_MACRO_TARGET"],
    },
    // :mode is the part's mode word, written as any word: a number or one of
    // the part's symbols, + * $slot a curve and a macro of either.
    {
      label: ":mode takes a number as its symbol's value",
      src: "(noise :len 8 :mode 5 c :mode 0 c)",
      sameAs: "(noise :len 8 :mode white1 c :mode periodic0 c)",
      expected: [],
    },
    {
      label: ":mode is written every way a word is",
      src: "(def-val m 4 0..7)\n(noise :len 8 :mode+ 1 c :mode* 0.5 c :mode $m c :mode (linear 0..7 :len 2) c :mode none c (macro :mode [5 white0 periodic3]) c)",
      expected: [],
    },
    {
      label: "an SSG square's and fm8's :mode take numbers and macros",
      src: "(def-score :target x68k)\n(fm8 :len 8 :mode 1 c :mode+ -1 c (macro :mode [tone noise 1]) c)",
      expected: [],
    },
    {
      label: "the 2A03's :mode is $400E's bit",
      src: "(def-score :target fc)\n(noise :len 8 :mode 1 c :mode 0 c)",
      sameAs: "(def-score :target fc)\n(noise :len 8 :mode periodic c :mode white c)",
      expected: [],
    },
    {
      label: "a :mode symbol the part has not, inline and in a macro",
      src: "(noise :mode bogus c (macro :mode [white0 bogus]) c (macro :mode bogus) c)",
      expected: ["E_NOISE_MODE_INVALID", "E_MACRO_VALUE_INVALID", "E_MACRO_VALUE_INVALID"],
    },
    {
      label: "a sample track's :mode is its symbol or 0-2, chosen when the score compiles",
      src: "(def-val m 1 0..2)\n(def-pcm k :file \"/k.wav\")\n(pcm1 k :mode 1 c :mode $m c :mode+ 1 c)",
      expected: ["E_PCM_MODE_INVALID", "E_PCM_MODE_INVALID"],
    },
    // Velocity sensitivity (:vel1–:vel4): 0–15, an operator word as any.
    {
      label: "velocity sensitivity accepted",
      src: "(def-fm v :alg 4 :vel1 8 :vel4 0)\n(fm1 v c :vel2 15 :vel3 4 c)",
      expected: [],
    },
    {
      label: "velocity sensitivity takes every form a word has",
      src: "(def-val x 8)\n(fm1 :vel2+ 2 :vel2* 0.5 :vel2 (linear 0..15 :len 4) c :vel2 none :vel2 $x :vel2 [0 8 15] (macro :vel2 [0 15]) c)",
      expected: [],
    },
    {
      label: "velocity sensitivity off FM",
      src: "(sqr1 :vel1 8 c)",
      expected: ["E_UNSUPPORTED_TARGET"],
    },
    // A word a channel lacks is said one way (keywords.js wordLacks): the
    // machine has none, or another of its channels has it — a part's word,
    // a channel's own (:csm-rate), :mode — inline and in a macro alike.
    {
      label: "a word the machine has on another channel",
      src: "(fm1 :csm-rate 400 c)\n(fm3-csm-rate :csm-rate 400 c)\n(fm1 :mode white0 c (macro :mode [0 1]) c)",
      expected: ["E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "a word no channel of the machine has, inline and in a macro",
      src: "(fm1 :wave saw c (macro :wave [saw]) c)",
      expected: ["E_TARGET", "E_TARGET"],
    },
    {
      label: "a channel's own word on a machine without that channel",
      src: "(def-score :target x68k)\n(fm1 :csm-rate 400 c)",
      expected: ["E_TARGET"],
    },
    {
      label: ":mode where the machine's modes are other channels'",
      src: "(def-score :target msx)\n(fm1 (macro :mode [0 1]) c :mode noise c)\n(sqr1 (macro :mode [0 1]) c)",
      expected: ["E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: ":mode on x68k: fm8's and the samples', not fm1's",
      src: "(def-score :target x68k)\n(fm1 (macro :mode [0 1]) c)\n(fm8 (macro :mode [0 1]) c)",
      expected: ["E_UNSUPPORTED_TARGET"],
    },
    {
      label: ":mode on a channel with no modes",
      src: "(def-score :target fc)\n(sqr1 :mode 1 c)\n(tri (macro :mode [0 1]) c)",
      expected: ["E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "a sample track's :mode takes no macro",
      src: "(def-pcm k :file \"/k.wav\")\n(pcm1 k (macro :mode [0 1]) c)",
      expected: ["E_PCM_MODE_INVALID"],
    },
    // Targets (language.md §19): what pc88's chips have, and what they do not.
    {
      label: "pc88 score accepted",
      src: '(def-score :target pc88)\n(fm6 c)\n(sqr1 :mode both :noise-rate 12 c)\n(noise c)\n(rhythm1 :prio 1 kick :len 4 c c)\n(rhythm1 :prio 2 hat :len 8 c c c c)\n(rhythm2 :pan right snare c)',
      expected: [],
    },
    {
      label: "pc88 settings ignored, sounds it lacks and another machine's modes refused",
      src: '(def-score :target pc88 :pcm-voices 1)\n(sqr3 c)\n(noise :mode white1 c :mode periodic0 c)\n(pcm1 kick c)\n(rhythm1 kick :mode loop d)',
      expected: ["W_TARGET", "E_TARGET", "E_TARGET", "E_TARGET", "E_TARGET", "E_TARGET", "E_TARGET"],
    },
    // msx: the AY-3-8910 alone, the SSG's language.
    {
      label: "msx score accepted",
      src: '(def-score :target msx)\n(sqr1 :mode both :noise-rate 12 c)\n(sqr2 c)\n(noise c)',
      expected: [],
    },
    {
      label: "msx has no PCM, pan or LFO rate, nor the Mega Drive's noise modes",
      src: '(def-score :target msx)\n(def-fm v init-fm :alg 4)\n(pcm1 c)\n(sqr1 :pan left :lfo-rate 3 c)\n(noise :mode white0 c)',
      expected: ["E_TARGET", "E_TARGET", "E_TARGET", "E_TARGET"],
    },
    // #label … (go label N) in one form is (x N …): one loop, one reader.
    {
      label: "a counted go in its label's form is (x N …): what follows its break ties to it",
      src: "(fm1 #a c ~ (break) d (go a 2) c)",
      sameAs: "(fm1 (x 2 c ~ (break) d) c)",
      expected: [],
    },
    {
      label: "an endless go in its label's form is (x …): it says a word that moves, and keeps its label",
      src: "(fm1 :vel [15 10 5] #a c c (go a))\n(fm2 #a c (x 2 d) (go a) e (go a))",
      expected: ["W_LOOP_BAKES"],
    },
    {
      label: "a counted go in its label's form says a word that moves, as (x N …) does",
      src: "(fm1 :vel [15 10 5] #a c c (go a 2))",
      expected: ["W_LOOP_BAKES"],
    },
    {
      label: "a counted go closes its label; a count that is no number is the go's to say",
      src: "(fm1 #b c (go b 2) #b d (go b 2) #a c (go a :x))",
      expected: ["E_GO_COUNT"],
    },
    // A count has one reader: rounded, and out of range said and played as
    // the nearest in it.
    {
      label: "no passes and no taps write nothing; a count under 0 is 0, said",
      src: "(fm1 c (x 0 d) #a e (go a 0) (echo 0 :vel+ -2) (x -1 f) (echo -1 :vel+ -2))",
      sameAs: "(fm1 c)",
      expected: ["W_COUNT", "W_COUNT"],
    },
    {
      label: "a count's fraction is rounded, in every form",
      src: "(fm1 (x 2.5 c) #a d (go a 1.6) e (echo 1.5 :vel+ -2 :back 1.6))",
      sameAs: "(fm1 (x 3 c) (x 2 d) e (echo 2 :vel+ -2 :back 2))",
      expected: [],
    },
    // (echo …) is mucom88's `\`, held to its renders: a tap is as long as
    // the last note written, a rest and a tap are not in the history, a
    // tie's second half is.
    {
      label: "an echo's taps are as long as the last note written, not the current :len",
      src: "(fm1 :len 4 c d8 (echo 1 :vel+ -2) :len 2 (echo 2 :vel+ -2) e4 ~ e8 (echo 1 :vel+ -2))",
      sameAs: "(fm1 :len 4 c d8 :vel+ -2 d8 d8 :vel+ -2 d8 :vel+ 4 e4 ~ e8 :vel+ -2 e4.)",
      expected: [],
    },
    {
      label: "an echo's history: no rest, no tap, a tie's second half again",
      src: "(fm1 :len 8 c d _ e4 _ (echo 1 :vel* 1 :back 2) (echo 1 :vel* 1 :back 2) f ~ f (echo 1 :vel* 1 :back 2))",
      sameAs: "(fm1 :len 8 c d _ e4 _ d4 d4 f ~ f f4)",
      expected: [],
    },
    {
      label: "an echo's :back is mucom's 1..9, among the notes written: past them the furthest plays, said",
      src: "(fm1 c d (echo 1 :vel+ -2 :back 20) (echo 1 :vel+ -2 :back 0) (echo 1 :vel+ -2 :back (+ 1 1)))",
      sameAs: "(fm1 c d (echo 1 :vel+ -2 :back 2) (echo 1 :vel+ -2 :back 1) (echo 1 :vel+ -2 :back 2))",
      expected: ["W_COUNT", "W_COUNT"],
    },
    // A trig's id is a whole number of the language's; a reader's ids are its
    // own to say (the driver's 0..63 at the MMB export).
    {
      label: "a trig's id is a number, rounded, with no range on any machine",
      src: "(fm1 c (trig 64) (trig 2.6) (trig (+ 60 40)) d)\n(sqr1 (trig 0) c (trig -1) d)",
      sameAs: "(fm1 c (trig 64) (trig 3) (trig 100) d)\n(sqr1 (trig 0) c (trig -1) d)",
      expected: [],
    },
    {
      label: "a trig takes one id, a number",
      src: "(fm1 c (trig) (trig foo) (trig 1 2) d)",
      expected: ["E_TRIG_ARITY", "E_TRIG_ARITY", "E_TRIG_ARITY"],
    },
    {
      label: "an echo's :back that is no number is said",
      src: "(fm1 c d (echo 1 :vel+ -2 :back foo))",
      expected: ["E_ECHO_ARGS"],
    },
    // A point's curve is a sweep on every sample part: where the chip reads
    // the range at key-on, the notes read where it has got to (the preview).
    {
      label: "a sample point's curve is a sweep where the range is read at key-on",
      src: '(def-score :target pc88)\n(def-pcm s :file "/x.wav")\n(pcm1 s :len 4 :pcm-start (linear :from 0ms :to 40ms :len 1) c c :pcm-start none c)',
      stops: ["RANGE_START"],
      expected: [],
    },
    // :snap is every pitched channel's: a sample part that pitches its voice
    // takes it with the other pitch words, one that does not refuses them all.
    {
      label: ":snap on a sample part that pitches its voice, refused where it does not",
      src: '(def-score :target pc88)\n(def-pcm s :file "/x.wav")\n(pcm1 s :snap [0 4 7] (macro :snap [[0] [0 2]]) c)',
      expected: [],
    },
    {
      label: ":snap on the Mega Drive's pcm has no pitch to snap",
      src: '(def-pcm s :file "/x.wav")\n(pcm1 s :snap [0 4 7] c)',
      expected: ["E_PCM_NO_PITCH"],
    },
    {
      label: ":tempo none stops its sweep where it has got to, as :tempo+ 0 writes it",
      src: "(fm1 :tempo (linear 120..240 :len 1) c2 :tempo none c2)\n(fm2 c1)",
      sameAs: "(fm1 :tempo (linear 120..240 :len 1) c2 :tempo+ 0 c2)\n(fm2 c1)",
      expected: [],
    },
    // A number the compiler reads is one number written or computed: the
    // word rounds it to its step.
    {
      label: ":oct rounds a written fraction as it does a computed one",
      src: "(fm1 :len 8 :oct 4.5 c :oct 4 :oct+ 0.5 c :oct 4.4 c)",
      sameAs: "(fm1 :len 8 :oct (/ 9 2) c :oct 4 :oct+ (/ 1 2) c :oct (/ 22 5) c)",
      pitches: ["c5", "c5", "c4"],
      expected: [],
    },
    // `none` on a word that holds a number stops its sweep, whichever word.
    {
      label: "none stops the sweep on :env-semi and :env-detune, as on any number",
      src: '(def-score :target pc88)\n(sqr1 :env 8 :env-rate note :env-semi -12 :env-detune 1 :len 4 c :env-semi none :env-detune none c)',
      stops: ["ENV_SEMI", "ENV_DETUNE"],
      expected: [],
    },
    // A controller a word writes is that word's on a MIDI channel (the
    // part's `writtenBy`), every way it is written; on another machine it
    // is the MIDI channel's, as any controller is.
    {
      label: "a controller a word writes is refused for the word, on midi alone",
      src: '(def-score :target midi)\n(ch1 :cc7 3 :cc10+ 1 (macro :cc11 [1 2]) c)\n(drum1 :cc7 3 kick c)',
      expected: ["E_TARGET", "E_TARGET", "E_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "a controller on a machine with none is the MIDI channel's, whichever",
      src: '(fm1 :cc7 3 :cc74 3 c)',
      expected: ["E_TARGET", "E_TARGET"],
    },
    {
      label: "the FM-PAC: two operators, no algorithm, no op2 level",
      src: '(def-score :target msx)\n(fm1 piano :ws1 1 :eg2 0 :ksl1 2 :vib2 1 :sus 1 :tl2 3 :alg 4 :len 4 c)\n(fm2 :len 4 _ :ws3 1 c)',
      expected: ["E_TARGET", "E_TARGET", "E_UNKNOWN_KEYWORD"],
    },
    {
      label: "the FM-PAC's words are its own elsewhere",
      src: '(def-fm reed init-fm :ws1 1)\n(fm1 reed c)\n(fm2 :sus 1 c)',
      expected: ["W_TARGET", "E_TARGET"],
    },
    {
      label: "the FM-PAC plays one user voice at a time; the ROM's need none",
      src: '(def-score :target msx)\n(def-fm reed flute :ar2 9)\n(def-fm brass oboe :ml1 9)\n(fm1 :len 2 reed c c)\n(fm2 oboe c)\n(fm3 :len 2 _ brass c)',
      expected: ["W_TARGET"],
    },
    {
      label: "user voices one after another, on one channel or taking turns, are fine",
      src: '(def-score :target msx)\n(def-fm reed flute :ar2 9)\n(def-fm brass oboe :ml1 9)\n(fm1 :len 4 reed c brass c reed c _)\n(fm2 :len 4 _ _ _ brass c)',
      expected: [],
    },
    {
      label: "the FM-PAC's rhythm: no pan, a pair at one pitch, fm7-fm9 beside it said where they meet",
      src: '(def-score :target msx)\n(rhythm1 snare c)\n(rhythm2 hat d)\n(rhythm3 :pan left kick c)\n(fm8 piano c)',
      expected: ["E_TARGET", "W_TARGET", "W_TARGET"],
    },
    {
      label: "the FM-PAC's rhythm and fm7-fm9 taking turns: nothing to say",
      src: '(def-score :target msx)\n(rhythm1 kick :len 4 c _ _ c)\n(fm7 piano :len 4 _ _ e _)',
      expected: [],
    },
    {
      label: "fm6 and the PCM taking turns on fm6: nothing to say",
      src: '(def-pcm k :file "/k.wav")\n(pcm1 :len 4 k c _ c _)\n(fm6 piano :len 4 _ e _ g)',
      expected: [],
    },
    {
      label: "fm6 over a PCM note: said where they meet",
      src: '(def-pcm k :file "/k.wav")\n(pcm1 :len 2 k c)\n(fm6 piano :len 4 _ e)',
      expected: ["W_TARGET"],
    },
    {
      // pcm1 plays on beats 2, 4 and 5; the IR holds the loop's body once, so
      // the note after it sits on beat 3 there, under fm6's note.
      label: "fm6 and the PCM through a counted loop: read as they play",
      src: '(def-pcm k :file "/k.wav")\n(pcm1 :len 4 k (x 2 _ c) c)\n(fm6 piano :len 4 _ _ e)',
      expected: [],
    },
    {
      label: "fm6 over a loop's second pass: said where they meet",
      src: '(def-pcm k :file "/k.wav")\n(pcm1 :len 4 k (x 2 _ c) c)\n(fm6 piano :len 4 _ _ _ e)',
      expected: ["W_TARGET"],
    },
    {
      label: "a ROM voice name plays everywhere",
      src: '(fm1 violin c)\n(def-score :target x68k)',
      expected: [],
    },
    {
      label: "a voice on a channel with no FM keeps only its :key",
      src: '(def-fm bell init-fm :alg 4 :tl2 3)\n(sqr1 bell c bell d)\n(def-pcm k :file "/k.wav")\n(pcm1 bell k c)',
      expected: ["W_TARGET", "W_TARGET"],
    },
    {
      label: "Mega Drive refuses the SSG's words",
      src: '(sqr1 :env-rate 3 c)',
      expected: ["E_TARGET"],
    },
    {
      // (The SN76489's tone 3 period: song-wide, a value or a sweep; a macro on the noise track alone.)
      label: "Mega Drive's :noise-rate is the song's, a note's macro moves it",
      src: '(fm1 c :noise-rate 400 c)\n(noise :mode white3 :noise-rate (linear 1..1017 :len 2) c (macro :noise-rate [1 2]) c)\n(sqr3 (macro :noise-rate [1 2]) c)',
      expected: [],
    },
    {
      label: "every song word takes a note's macro: :master, the LFO, a value slot",
      src: '(def-val depth 40)\n(fm1 (macro :master [20 31] :lfo-rate [3 5] :depth [50 60]) c)\n(def-pcm k :file "/k.wav")\n(pcm1 (macro :master [10 20]) k)\n(fm2 :tl1 $depth c)',
      expected: [],
    },
    {
      label: "pc88 rhythm by the kit roles",
      src: '(def-score :target pc88)\n(def-pcm kick :file "/k.wav" :fx [(gain 3)])\n(def-pcm clap :file "/c.wav")\n(pcm1 kick c clap c)\n(rhythm1 kick c clap c)',
      expected: ["W_TARGET", "E_TARGET"],
    },
    {
      label: "pc88's rhythm is its own channels, not a pcm track's",
      src: '(def-score :target pc88)\n(pcm2 kick c)\n(rhythm1 kick c)',
      expected: ["E_TARGET"],
    },
    // An effect's time is a length as a def-pcm's point is: a token, a bridge
    // or an expression; a span of 0 is still refused.
    {
      label: "a def-pcm :fx time is a length: a token, (ticks …), an expression",
      src: '(def-pcm k :file "k.wav" :fx [(fade :at 100ms :len 8) (fade :len (ticks 48)) (fade :len (* 2 4))])\n(pcm1 k c)',
      expected: ["W_SAMPLE_BASE_UNKNOWN"],
    },
    {
      label: "a def-pcm :fx time that does not read, and a span of 0",
      src: '(def-pcm k :file "k.wav" :fx [(fade :len xyz) (fade :len 0f)])\n(pcm1 k c)',
      expected: ["E_LENGTH_INVALID", "E_SAMPLE_FX_PARAM", "W_SAMPLE_BASE_UNKNOWN"],
    },
    // A curve takes the params its shape reads: a square's :duty, the other
    // loop waves' :skew.
    {
      label: "a curve param its shape does not read is refused",
      src: "(fm1 :tl1 (square 0..20 :duty 64 :len 4) c :tl1 (sin 0..20 :skew 40 :len 4) c :tl1 (sin 0..20 :duty 64 :len 4) c :tl1 (square 0..20 :skew 40 :len 4) c)",
      expected: ["E_CURVE_PARAM_UNKNOWN", "E_CURVE_PARAM_UNKNOWN"],
    },
    // A step out of range plays held at the range's end and is said, written
    // or computed, in a def-wave or a track's :wave; one in range says nothing.
    {
      label: "a wave step out of range is held and said",
      src: '(def-score :target msx)\n(def-wave wa :wave [0 0 0 300 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0])\n(def-wave wb :wave (* (saw -128..127) 3))\n(def-wave wc :wave (saw -128..127))\n(wave1 :wave wa c :wave wb c :wave (* wc 2) c :wave (* wc 0.5) c)',
      expected: ["W_WAVE_VALUE", "W_WAVE_VALUE", "W_WAVE_VALUE"],
    },
    {
      label: "wave expressions: what a def-wave and a track's :wave refuse",
      src: '(def-score :target msx)\n(def-val x 0 0..1)\n(def-wave wa :wave (+ wb 1))\n(def-wave wb :wave (+ wa 1))\n(def-wave wc :wave (* (sin -1..1) $x))\n(def-wave wd :wave (saw -128..127))\n(wave1 :wave (* wd $x) c)\n(sqr1 :wave wd c)',
      expected: ["E_WAVE_VALUE", "E_WAVE_VALUE", "E_UNSUPPORTED_TARGET"],
    },
    // :wave is a word as any: a number is a wave of that step, + and * work
    // on the wave the channel has.
    {
      label: "a number is a wave, in a def-wave and on a track",
      src: '(def-score :target msx)\n(def-wave flat :wave 3)\n(wave1 :wave 3 c)',
      sameAs: '(def-score :target msx)\n(def-wave flat :wave (+ 3 0))\n(wave1 :wave (+ 3 0) c)',
      expected: [],
    },
    {
      label: ":wave+ and :wave* are the word's + and *, the other side an expression",
      src: '(def-score :target msx)\n(def-val x 0 0..1)\n(def-wave wd :wave (saw -128..127))\n(wave1 wd :wave* 0.5 c :wave+ wd c :wave* $x c)\n(sqr1 :wave+ 1 c)',
      expected: ["E_UNSUPPORTED_TARGET"],
    },
    {
      label: "the kit roles are built in on pc88 only",
      src: '(pcm1 kick c)',
      expected: ["E_UNKNOWN_ATOM", "E_PCM_SAMPLE_REQUIRED"],
    },
    {
      label: "unknown target",
      src: "(def-score :target nes)\n(fm1 c)",
      expected: ["E_SCORE_OPTION"],
    },
    // A part's word on another part's channel (language.md §19): inline, in
    // a macro; a song-wide word is any track's.
    {
      label: "a channel takes its own part's words",
      src: '(sqr1 :tl1 30 :pan left :lfo-rate 3 (macro :ar1 [3 1]) :tl2 3 c)\n(noise :ssg1 8 c)\n(fm1 :pcm-start 4 (macro :mode [white0]) c)\n(def-pcm k :file "/k.wav")\n(pcm1 k :tl1 3 c)',
      expected: ["E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET",
        "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET", "E_UNSUPPORTED_TARGET"],
    },
    {
      label: "md's pcm :pan is fm6's, the DAC's one pan (§16); a note's pan macro is not a pcm track's",
      src: '(def-pcm k :file "/k.wav")\n(pcm1 k :pan left c :pan (linear :to 1 :len 1) c :pan+ -1 c)\n(pcm2 k :pan right c (macro :pan [-1 1]) c)',
      expected: ["E_PCM_MACRO_TARGET"],
    },
    {
      label: "an inline :semi is :pitch in semitones: what the compiler knows is the same write",
      src: "(fm1 :len 8 :semi 7 c :semi+ -2 c :semi* 2 c :semi [0 12] c c :semi (linear 0..12 :len 4) c :semi none c)",
      sameAs: "(fm1 :len 8 :pitch 700 c :pitch+ -200 c :pitch* 2 c :pitch [0 1200] c c :pitch (linear 0..1200 :len 4) c :pitch none c)",
      expected: [],
    },
    {
      label: "a :keyon is a macro's: inline it holds no value",
      src: "(fm1 :keyon 1 c)",
      expected: ["E_UNSUPPORTED_TARGET"],
    },
    {
      label: "another machine's sample track takes a macro on its part's words: the ADPCM-B's, a rhythm sound's and the DDA's pan",
      src: '(def-score :target pc88)\n(def-pcm k :file "/k.wav")\n(pcm1 k (macro :pan [-1 1]) c)\n(rhythm1 kick (macro :pan [-1 1]) c)',
      expected: [],
    },
    {
      label: "the DDA's pan in a note's macro",
      src: '(def-score :target pce)\n(def-pcm k :file "/k.wav")\n(pcm1 k (macro :pan [-1 1]) c)',
      expected: [],
    },
    {
      label: "the ADPCM-B reads a range point at key-on, a curve moving it between them",
      src: '(def-score :target pc88)\n(def-pcm k :file "/k.wav")\n(pcm1 k :pcm-start 8 c :pcm-len (linear :from 8 :to 16 :len 1) c)',
      expected: [],
    },
    {
      label: "pc88's parts take pan where the chip has it",
      src: '(def-score :target pc88)\n(def-pcm k :file "/k.wav")\n(sqr1 :pan left c)\n(pcm1 k :pan left c)\n(rhythm1 kick :pan right c)',
      expected: ["E_UNSUPPORTED_TARGET"],
    },
    {
      label: "forms of fm3-csm append: CSM turns off once, at the stream's end",
      src: "(def-fm v init-fm :alg 7)\n(fm3-csm v :csm-rate 220 :len 4 c)\n(fm3-csm e)\n(def s (fm3-csm g))\ns",
      expected: [],
      csmOffs: [288],
    },
    {
      label: "a note left at the top level by a def",
      src: "(def riff c e)\nriff\n(fm1 c)",
      expected: ["E_UNKNOWN_TOPLEVEL_FORM", "E_UNKNOWN_TOPLEVEL_FORM"],
    },
    {
      label: "a section written inside a track",
      src: "(def s (fm1 c))\n(fm2 c s)",
      expected: ["E_UNKNOWN_LIST"],
    },
    {
      // A song-wide value written by two tracks on one tick: a race only
      // where the writes differ (each part setting the song's LFO alike).
      label: "the same song-wide write on two tracks",
      src: "(fm1 :lfo-rate 5 :len 4 c)\n(fm2 :lfo-rate 5 :len 4 e)",
      expected: [],
    },
    {
      label: "different song-wide writes on two tracks",
      src: "(fm1 :lfo-rate 5 :len 4 c)\n(fm2 :lfo-rate 3 :len 4 e)",
      expected: ["W_SONG_WRITE_RACE"],
    },
    {
      // A let binds a curve as a curve in either position: a noise it names
      // draws at each use, so (- n n) is two draws, not 0.
      label: "a let's noise draws a use, in a value as in the stream",
      src: "(fm1 :len 8 (note (+ 60 (let [n (noise 0..12)] (- n n)))))",
      expected: [],
      pitches: ["d3"],
    },
    {
      // A tap's vector is the evaluator's, as any vector: names, expressions.
      label: "a tap vector of expressions",
      src: "(fm1 :len 4 (let [k 4] (delay :vel+ [-2 -4] :semi+ [k (+ k 3)] :time 8) c _ _ _))",
      expected: [],
      pitches: ["c4", "g4"],
    },
    {
      // An envelope's :len in frames is ticks at the tempo: 60f is two beats
      // at 120, four taps an eighth apart (the first under the note).
      label: "a tap envelope a frame length long",
      src: "(fm1 :len 4 (delay :vel+ (linear 0..-8 :len 60f) :time 8) c _ _ _)",
      expected: [],
      pitches: ["c4", "c4", "c4", "c4"],
    },
    {
      // Its body is still read: a :mode there has no part to ask.
      label: "a channel the machine has not, with a :mode",
      src: "(def-score :target pce)\n(noise :mode white1 :len 8 c)",
      expected: ["E_TARGET"],
    },
    // A loop of one pass is its body: no loop in the IR, and what follows
    // its (break) is not written (survey driver 11).
    {
      label: "(x 1 …) is its body, cut at its (break)",
      src: "(fm1 :len 4 (x 2 (x 1 f) g) (x 1 c (break) d) e)",
      expected: [],
      sameAs: "(fm1 :len 4 (x 2 f g) c e)",
    },
    {
      label: "(go label 1) is its body, cut at its (break)",
      src: "(fm1 :len 4 #a c (break) d (go a 1) e)",
      expected: [],
      sameAs: "(fm1 :len 4 c e)",
    },
  ];

  for (const testCase of cases) {
    const result = await compile(testCase.src, testCase.label);
    assertCodes(result.diagnostics, testCase.expected, testCase.label);
    // The first track's key-ons, as compiled (a loop's body once a turn).
    if (testCase.onsets) {
      const got = (result.ir?.tracks?.[0]?.events ?? []).filter((e) => e.cmd === "NOTE_ON").map((e) => e.tick);
      if (got.join(" ") !== testCase.onsets.join(" "))
        throw new Error(`${testCase.label}: key-ons expected [${testCase.onsets.join(" ")}], got [${got.join(" ")}]`);
    }
    // The same events as another score gives (their places in the source apart).
    if (testCase.sameAs) {
      const bare = (r) => JSON.stringify((r.ir?.tracks ?? []).map((t) => t.events.map(({ src, ...e }) => e)));
      const other = await compile(testCase.sameAs, testCase.label);
      assertCodes(other.diagnostics, [], `${testCase.label} (written out)`);
      if (bare(result) !== bare(other)) throw new Error(`${testCase.label}: not the events of the score written out`);
    }
    // The sweeps stopped (PARAM_SWEEP_STOP), by target.
    if (testCase.stops) {
      const got = (result.ir?.tracks ?? []).flatMap((t) => t.events).filter((e) => e.cmd === "PARAM_SWEEP_STOP").map((e) => e.args.target);
      if (got.join(" ") !== testCase.stops.join(" "))
        throw new Error(`${testCase.label}: sweeps stopped expected [${testCase.stops.join(" ")}], got [${got.join(" ")}]`);
    }
    if (testCase.pitches) {
      const got = (result.ir?.tracks?.[0]?.events ?? []).filter((e) => e.cmd === "NOTE_ON").map((e) => e.args.pitch);
      if (got.join(" ") !== testCase.pitches.join(" "))
        throw new Error(`${testCase.label}: pitches expected [${testCase.pitches.join(" ")}], got [${got.join(" ")}]`);
    }
    if (testCase.csmRates) {
      const got = (result.ir?.tracks ?? []).flatMap((t) => t.events).filter((e) => e.cmd === "CSM_RATE")
        .map((e) => `${e.tick} ${"run" in e.args ? `run ${e.args.run}` : `hz ${e.args.hz}`}`);
      if (got.join(", ") !== testCase.csmRates.join(", "))
        throw new Error(`${testCase.label}: CSM_RATE expected [${testCase.csmRates.join(", ")}], got [${got.join(", ")}]`);
    }
    if (testCase.csmOffs) {
      const got = (result.ir?.tracks ?? []).flatMap((t) => t.events).filter((e) => e.cmd === "CSM_OFF").map((e) => e.tick);
      if (got.join(" ") !== testCase.csmOffs.join(" "))
        throw new Error(`${testCase.label}: CSM_OFF expected at [${testCase.csmOffs.join(" ")}], got [${got.join(" ")}]`);
    }
  }

  console.log(`Strict compiler checks passed: ${cases.length}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
