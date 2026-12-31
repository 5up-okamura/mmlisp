#!/usr/bin/env node
// Every word written every way on every kind of Mega Drive track, the IR
// preview against the MMLispDRV reference (ab-compare.js). A word is one
// thing whatever track writes it; a way of writing it (a value, + * $slot,
// a sweep with and without :from, a stop) one rule — this lists where the
// preview and the driver part.
//
//   cd tools && npm run check:words                     # the table; fails on any
//   node scripts/probe-words.mjs           # the same
//   node scripts/probe-words.mjs --only vol            # one word
//   node scripts/probe-words.mjs --show pan:sqr1:sweep # one case's mismatches
import { abCompare, formatAbReport } from "../../live/src/render/ab-compare.js";
import { loadSamplesForIr } from "../../drv/tools/wav.mjs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
process.chdir(join(HERE, "..", "..", "drv", "tests")); // the wavs the PCM track plays

const TRACKS = {
  fm1: "(fm1",
  "fm3-1": "(fm3-1",
  sqr1: "(sqr1",
  noise: "(noise",
  pcm1: "(pcm1 pad :mode loop",
};
// word → [value, a second value, the word's range for a sweep, tracks it is for]
const WORDS = {
  vol: ["20", "12", ["31", "4"], Object.keys(TRACKS)],
  master: ["20", "12", ["31", "4"], Object.keys(TRACKS)],
  vel: ["12", "6", ["15", "4"], Object.keys(TRACKS)],
  pan: ["-1", "1", ["-1", "1"], ["fm1", "pcm1"]],
  pitch: ["50", "-30", ["0", "200"], ["fm1", "fm3-1", "sqr1"]],
  semi: ["5", "-3", ["0", "12"], ["fm1", "fm3-1", "sqr1"]], // the pitch in semitones: a slot ×100 in the driver
  tl1: ["20", "40", ["0", "60"], ["fm1"]],
  vel1: ["8", "4", ["0", "15"], ["fm1", "fm3-1"]],
  vel4: ["8", "4", ["0", "15"], ["fm1"]],
  fb: ["2", "5", ["0", "7"], ["fm1"]],
  "lfo-rate": ["3", "6", ["0", "8"], ["fm1", "sqr1", "pcm1"]],
  snap: ["2192", "2184", ["0", "4095"], ["fm1", "fm3-1", "sqr1"]], // masks without c: every note snaps
  "lfo-sync": ["1", "0", ["0", "1"], ["fm1", "fm3-1"]],
  mode: ["5", "2", ["0", "7"], ["noise"]], // the SN76489's noise: white1, periodic2
  m: ["9", "20", ["0", "40"], ["fm1", "sqr1", "pcm1"]], // a value slot, read each 16th by fm2's :tl1 $m
};
const FORMS = {
  set: (w, a, b) => `:${w} ${a} c c :${w} ${b} c c c c`,
  // the word at its bottom: a fader's 0 keys nothing, a macro's 0 attenuates
  zero: (w, a) => `:${w} 0 c c (macro :${w} [${a} 0]) c c (macro none) :${w} ${a} c c`,
  add: (w, a) => `:${w} ${a} c c :${w}+ 3 c c :${w}+ -2 c c`,
  mul: (w, a) => `:${w} ${a} c c :${w}* 0.5 c c :${w}* 1.5 c c`,
  slot: (w, a) => `:${w} ${a} c c :${w} $m c :m 7 c c c`,
  sweep: (w, a, b, [f, t]) => `:${w} ${a} c :${w} (linear ${f}..${t} :len 1/1) c c c c c`,
  "sweep-slot": (w, a, b, [, t]) => `:${w} ${a} c :${w} (linear :from $m :to ${t} :len 1/1) c c c c c`,
  "sweep-to": (w, a, b, [, t]) => `:${w} ${a} c :${w} (linear :to ${t} :len 1/1) c c c c c`,
  "sweep+": (w, a, b, [f, t]) => `:${w} ${a} c :${w} (linear ${f}..${t} :len 1/1) c :${w}+ 2 c c c c`,
  // a note's macro: its note's, the song's value back at the next note
  // without it (a song word's), `+` from the song's
  macro: (w, a, b) => `:${w} ${a} c (macro :${w} [${b} ${a} ${b}]) c c (macro none) c :${w}+ 2 c c`,
  // a scaled macro: its samples at the slot's depth, the first on the note
  "macro-slot": (w, a, b, [f, t]) => `:m 200 :${w} ${a} c (macro :${w} (* (linear :from ${f} :to ${t} :len 8f) $m)) c :m 128 c (macro none) c c c`,
  "sweep-set": (w, a, b, [f, t]) => `:${w} ${a} c :${w} (linear ${f}..${t} :len 1/1) c :${w} ${b} c c c c`,
};

const argv = process.argv.slice(2);
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
const show = argv.includes("--show") ? argv[argv.indexOf("--show") + 1] : null;
const src = (word, track, form) => {
  const [a, b, range] = WORDS[word];
  const body = FORMS[form](word, a, b, range);
  return `(def-pcm pad :file "pad.wav" :loop-start 9ms :loop-end 36ms)
(def-val m 9 -64..64 :public)
${TRACKS[track]} :tempo 120 :len 4 ${body})${word === "m" ? "\n(fm2 :len 16 (x 32 :tl1 $m c))" : ""}`;
};
const cell = (word, track, form) => {
  const r = abCompare(src(word, track, form), { maxSec: 5, filename: "probe.mmlisp", samples: (ir) => loadSamplesForIr(ir) });
  if (r.stats?.compileErrors) return { text: "—", r };
  return { text: r.mismatches.length ? String(r.mismatches.length) : "ok", r };
};

if (show) {
  const [word, track, form] = show.split(":");
  console.log(src(word, track, form));
  console.log(formatAbReport(cell(word, track, form).r, { maxLines: 20 }));
  process.exit(0);
}
const forms = Object.keys(FORMS);
console.log(["word:track".padEnd(16), ...forms.map((f) => f.padStart(9))].join(""));
let bad = 0;
for (const [word, [, , , tracks]] of Object.entries(WORDS)) {
  if (only && word !== only) continue;
  for (const track of tracks) {
    const row = forms.map((f) => cell(word, track, f).text);
    bad += row.filter((t) => t !== "ok" && t !== "—").length;
    console.log([`${word}:${track}`.padEnd(16), ...row.map((t) => t.padStart(9))].join(""));
  }
}
console.log(`\n${bad} cases where the preview and the driver part ("—": the compiler refuses it)`);
if (bad) process.exit(1);
