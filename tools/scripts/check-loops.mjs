#!/usr/bin/env node
// A track's loop, several passes of it: the IR preview against the
// MMLispDRV reference. The A/B gate (drv ab-gate) compares one pass; what a
// sweep does when its track comes round — one written in the loop starts
// over, one from before it runs on through (driver.md §4 step 3) — shows only
// from the second.
//
//   cd tools && npm run check:loops
//
// (A PCM voice's fader is compared the same way: the A/B gate does not see it.)
// Each case plays six seconds on both (the preview on a clock stepped by
// hand, as Live runs it) and compares a register's value frame by frame,
// a frame's slack either way.
import { compileMMLisp } from "../../live/src/lang/mmlisp2ir.js";
import { IRPlayer } from "../../live/src/player/ir-player.js";
import { DrvPlayer } from "../../live/src/driver/drv-player.js";
import { encodeMmb, encodeSampleBank } from "../../live/src/driver/export-mmb.js";

const SECS = 6;
function parts(src, port, addr) {
  const { ir, diagnostics } = compileMMLisp(src, "loops.mmlisp", {});
  const errs = diagnostics.filter((d) => d.severity === "error");
  if (errs.length) throw new Error(errs.map((d) => d.message).join("; "));
  const w = [];
  const ctx = { currentTime: 10, state: "running", resume() {} };
  // port "pcm": a PCM voice's fader (addr the voice), the preview's event against the driver's voice.
  const p = new IRPlayer((pt, a, d, when) => {
    if (typeof pt === "object") { if (port === "pcm" && pt.type === "pcm-ev" && pt.kind === "vol" && pt.voice === addr) w.push([pt.when, pt.value]); }
    else if (port === "psg") { if (pt === 2 && (d & 0x90) === 0x90 && ((d >> 5) & 3) === addr) w.push([when ?? ctx.currentTime, d & 15]); }
    else if (port === "key") { if (pt === 0 && a === 0x28 && (d & 7) === addr) w.push([when ?? ctx.currentTime, d >> 4]); }
    else if (pt === port && a === addr) w.push([when ?? ctx.currentTime, d]);
  });
  p.loadJSON(ir);
  p.play(ctx);
  for (let t = 10; t < 10 + SECS + 0.5; t += 0.01) {
    ctx.currentTime = t;
    clearTimeout(p._schedulerTimer);
    p._scheduleLoop();
    clearTimeout(p._schedulerTimer);
  }
  p.stop();
  w.sort((a, b) => a[0] - b[0]);
  const irAt = (f) => { let v = port === "pcm" ? 31 : null; /* a voice's fader starts at unity */ for (const [t, d] of w) { if (Math.round((t - 10.05) * 60) > f) break; v = d; } return v; };
  // A PSG channel's attenuation and an FM channel's key are read off the
  // writes as the driver steps (it keeps stepping a held note's macros).
  const stepped = [];
  const d = new DrvPlayer((pt, a, x) => {
    if (port === "psg" && pt === 2 && (x & 0x90) === 0x90 && ((x >> 5) & 3) === addr) stepped.push(x & 15);
    if (port === "key" && pt === 0 && a === 0x28 && (x & 7) === addr) stepped.push(x >> 4);
  });
  d.loadMMB(encodeMmb(ir).bytes);
  let dw;
  if (port === "psg" || port === "key") {
    dw = [];
    d.play?.();
    let last = null;
    for (let f = 0; f < SECS * 60 + 5; f++) {
      stepped.length = 0;
      d.stepFrame();
      if (stepped.length) last = stepped.at(-1);
      dw.push({ frame: f, data: last });
    }
  } else if (port === "pcm") {
    dw = [];
    d.play?.();
    for (let f = 0; f < SECS * 60 + 5; f++) { d.stepFrame(); dw.push({ frame: f, data: d._pcmVoices[addr].vol }); }
  } else dw = d.captureRegisterLog({ maxFrames: SECS * 60 + 5 }).writes.filter((x) => x.port === port && x.addr === addr);
  const drvAt = (f) => { let v = null; for (const x of dw) { if (x.frame > f) break; v = x.data; } return v; };
  let n = 0;
  for (let f = 2; f <= SECS * 60; f++) if (irAt(f - 1) !== drvAt(f) && irAt(f) !== drvAt(f) && irAt(f + 1) !== drvAt(f)) n++;
  return n;
}

const TL4 = [0, 0x4c], FB = [0, 0xb0], FNUM = [0, 0xa0];
const CASES = [
  ["a one-shot :vol sweep longer than its loop starts over each pass", `(fm1 :tempo 120 :len 4 #top :vol (linear 31..0 :len 2/1) c c (go top))`, TL4],
  ["a loop curve in the loop starts over each pass", `(fm1 :tempo 120 :len 4 #top :vol (sin 31..11 :len 90f) c c c (go top))`, TL4],
  ["a sweep from before the loop runs on through it", `(fm1 :tempo 120 :len 4 :vol (linear 31..0 :len 2/1) #top c c (go top))`, TL4],
  ["a loop curve from before the loop runs on", `(fm1 :tempo 120 :len 4 :vol (sin 31..11 :len 50f) #top c c c (go top))`, TL4],
  ["a :master sweep on another track's loop", `(fm1 :tempo 120 :len 4 #top c c (go top))\n(fm2 :len 4 #top :master (linear 31..8 :len 2/1) c c c (go top))`, TL4],
  ["a register word's sweep in the loop", `(fm1 :tempo 120 :len 4 #top :fb (linear 0..7 :len 2/1) c c (go top))`, FB],
  ["a pitch sweep from before the loop", `(fm1 :tempo 120 :len 4 :pitch (linear 0..300 :len 2/1) #top c c (go top))`, FNUM],
  ["a PCM voice's :vol sweep runs on through a + and a *", `(def-val m 12 0..31 :public)\n(def-pcm pad :file "pad.wav")\n(pcm1 pad :tempo 120 :vol 20 :len 4 c :vol (linear :to 4 :len 1/1) c c c :vol+ 5 c c :vol* 1.5 c :vol $m c)`, ["pcm", 0]],
  ["a PCM voice's :vol sweep in its loop", `(def-pcm pad :file "pad.wav")\n(pcm1 pad :tempo 120 :len 4 #top :vol (linear 31..4 :len 2/1) c c (go top))`, ["pcm", 0]],
  // A value slot swept (a song-wide sweep, stepped after a frame's macros)
  // and read: by a note's :vol, through a `+` and a `*`, a loop of it, and
  // a macro step reading it.
  ["a slot swept, read by :vol", `(def-val m 31 0..31 :public)\n(fm1 :tempo 120 :len 8 :m (linear 31..0 :len 2/1) #t :vol $m c (go t))`, TL4],
  ["a slot's sweep through + and *", `(def-val m 31 0..31 :public)\n(fm1 :tempo 120 :len 8 :m (linear 31..4 :len 2/1) #t :vol $m c :m+ 3 c :m* 0.5 c c (go t))`, TL4],
  ["a slot's loop curve", `(def-val m 31 0..31 :public)\n(fm1 :tempo 120 :len 8 :m (sin 31..11 :len 50f) #t :vol $m c (go t))`, TL4],
  ["a macro step reading a swept slot", `(def-val m 0 -100..100 :public)\n(fm1 :tempo 120 :len 4 :m (linear 0..100 :len 1/1) #t (macro :pitch [0 0 0 0 0 0 0 0]) :pitch $m c (go t))`, FNUM],
  // A held note (:len 0) runs its macros as long as it sounds — while the
  // song plays on (fm4) — stepped one at a time, nothing laid out ahead.
  ["a held note's sustain loop", `(sqr1 :tempo 120 :len 0 (macro :vel [#sus 15 10 6]) c)\n(fm4 :len 1 #t c (go t))`, ["psg", 0]],
  ["a held note's looping :keyon", `(fm1 :tempo 120 :len 0 (macro :keyon [#sus 1 0 0 0]) c)\n(fm4 :len 1 #t c (go t))`, ["key", 0]],
  ["a held note's pitch curve", `(fm1 :tempo 120 :len 0 (macro :pitch (sin -30..30 :len 8f)) c)\n(fm4 :len 1 #t c (go t))`, FNUM],
  ["a glide in the loop", `(fm1 :tempo 120 :len 4 #top c (glide 8) e g (go top))`, FNUM],
];
let failed = 0;
for (const [name, src, [port, addr]] of CASES) {
  let n;
  try { n = parts(src, port, addr); } catch (e) { n = e.message; }
  if (n !== 0) { failed++; console.error(`FAIL ${name}: ${typeof n === "number" ? `${n} frames part from the driver` : n}`); }
}
// A held note with a macro that never ends, on the machines no driver plays:
// the preview plays it — while the song goes on, and when the held note is
// all there is (the run is over at once) — and captures it, without laying
// the macro out (it used to run the player out of memory, or of stack).
const HELD = [
  `(def-score :target pce)\n(wave1 :lfo-sync on :len 0 (macro :keyon [#sus 1 0]) c)`,
  `(def-score :target pc88)\n(rhythm1 kick :len 0 (macro :keyon [#sus 1 0 0 0]) c)`,
  `(def-score :target pc88)\n(rhythm1 kick :len 0 (macro :keyon [#sus 1 0 0 0]) c)\n(fm1 :len 1 #t c (go t))`,
  `(def-score :target msx)\n(rhythm1 kick :len 0 (macro :keyon [#sus 1 0 0 0] :vel [#sus 15 8]) c)\n(fm1 piano :len 1 #t c (go t))`,
  `(def-score :target msx)\n(sqr1 :len 0 (macro :vel [#sus 15 10]) c)`,
  `(fm1 :len 0 (macro :keyon [#sus 1 0 0 0] :vel [#sus 15 10]) c)`,
  `(sqr1 :len 0 (macro :vel [#sus 15 10]) c)`,
];
for (const src of HELD) {
  try {
    const { ir, diagnostics } = compileMMLisp(src, "loops.mmlisp", {});
    const errs = diagnostics.filter((d) => d.severity === "error");
    if (errs.length) throw new Error(errs.map((d) => d.message).join("; "));
    const ctx = { currentTime: 10, state: "running", resume() {} };
    const p = new IRPlayer(() => {});
    p.loadJSON(ir);
    p.play(ctx);
    for (let t = 10; t < 13; t += 0.01) {
      ctx.currentTime = t;
      clearTimeout(p._schedulerTimer);
      p._scheduleLoop();
      clearTimeout(p._schedulerTimer);
    }
    p.stop();
    new IRPlayer(() => {}).loadJSON(ir).captureRegisterLog();
  } catch (e) {
    failed++;
    console.error(`FAIL a held note plays: ${src.replace(/\n/g, " ")}: ${e.message}`);
  }
}
// A held note let go (the host's key-off): its macro leaves its sustain for
// its release and ends, as the driver's does — a tone lane falls silent
// after it, and stays so (it used to step its sustain on, the tone droning).
try {
  const { ir } = compileMMLisp(`(sqr1 :tempo 120 :len 0 (macro :vel [#sus 15 10 #rel 6 3 0]) c)\n(fm4 :len 1 #t c (go t))`, "loops.mmlisp", {});
  const att = [];
  const ctx = { currentTime: 10, state: "running", resume() {} };
  const p = new IRPlayer((pt, a, d, when) => { if (pt === 2 && (d & 0x90) === 0x90 && ((d >> 5) & 3) === 0) att.push([(when ?? ctx.currentTime) - 10, d & 15]); });
  p.loadJSON(ir);
  p.play(ctx);
  const to = (sec) => { for (; ctx.currentTime < 10 + sec; ctx.currentTime += 0.005) { clearTimeout(p._schedulerTimer); p._scheduleLoop(); clearTimeout(p._schedulerTimer); } };
  to(1);
  p.releaseHolds();
  to(3);
  p.stop();
  const after = att.filter(([t]) => t > 1).map(([, v]) => v);
  const tail = after.slice(after.findIndex((v, i) => v === 9 && after[i + 1] === 12));
  // (the release's 9, 12, 15, then silence — the lane's off, and the stop's)
  if (tail.length < 3 || tail[1] !== 12 || tail.slice(2).some((v) => v !== 15)) throw new Error(`after the key-off: ${after.slice(-8).join(" ")}`);
} catch (e) {
  failed++;
  console.error(`FAIL a held note let go takes its release: ${e.message}`);
}
// A loop past the driver's count: the export's error, and an error is no
// file (every one of them said at once) — while the preview, which plays any
// count, still gets the score's sample bank.
try {
  const { ir, diagnostics } = compileMMLisp(`(def-score :pcm-voices 1)\n(def-pcm s :file "/x.wav")\n(pcm1 s :len 16 (x 300 c))\n(fm1 :len 16 (x 400 c))`, "loops.mmlisp", {});
  if (diagnostics.some((d) => d.severity === "error")) throw new Error("the compiler refuses a count the preview plays");
  const samples = { s: { data: Float32Array.from({ length: 4000 }, (_, i) => Math.sin(i / 5) / 2), baseRate: 8000 } };
  let said = null;
  try { encodeMmb(ir, { samples }); } catch (e) { said = e; }
  if (!said) throw new Error("the export hands back a file");
  if (!/300 passes.*400 passes/.test(said.message) || said.diagnostics?.filter((d) => d.code === "E_MMB_LOOP_COUNT").length !== 2) throw new Error(`the export says: ${said.message}`);
  if (!encodeSampleBank(ir, samples).sampleBank?.length) throw new Error("no sample bank for the preview");
  // A trig id past the status byte's six bits likewise: said, not masked into another cue.
  const trig = compileMMLisp(`(fm1 :len 4 c (trig 63) d (trig 64) e (trig -1))`, "loops.mmlisp", {});
  if (trig.diagnostics.length) throw new Error("the compiler says a trig id the preview carries");
  let ids = null;
  try { encodeMmb(trig.ir); } catch (e) { ids = e.diagnostics?.filter((d) => d.code === "E_MMB_TRIG_ID").map((d) => d.message.match(/\(trig (-?\d+)\)/)?.[1]); }
  if (ids?.join() !== "64,-1") throw new Error(`the export says trig ids ${ids}`);
  // What the driver's state holds: 4 loops open at once (a one-pass loop is
  // not one), 8 macros a channel.
  const codes = (src) => {
    const c = compileMMLisp(src, "loops.mmlisp", {});
    if (c.diagnostics.length) throw new Error(`the compiler says ${c.diagnostics[0].code} of what the preview plays`);
    try { encodeMmb(c.ir); } catch (e) { return e.diagnostics?.map((d) => d.code).join(); }
    return "";
  };
  const held = [
    ["(fm1 (x 2 (x 2 (x 2 (x 2 (x 2 c))))))", "E_MMB_LOOP_DEPTH"],
    ["(fm1 (x 2 (x 2 (x 2 (x 2 c)))) (x 2 (x 1 (x 2 (x 2 (x 2 d))))))", ""],
    [`(fm1 ${["vol", "pitch", "semi", "tl1", "tl2", "tl3", "tl4", "ar1", "ar2"].map((w) => `(macro :${w} [1 2])`).join(" ")} c d)`, "E_MMB_MACRO_BINDS"],
    [`(fm1 ${["vol", "pitch", "semi", "tl1", "tl2", "tl3", "tl4", "ar1"].map((w) => `(macro :${w} [1 2])`).join(" ")} c d)`, ""],
    ["(fm1 :len 200/1 c)", "E_MMB_NOTE_LENGTH"], // one duration: 65535 ticks
    ["(fm1 :len 100/1 c ~ c :len 200/1 _ :len 4 d)", ""], // tied, and a rest as long as it likes
    [`(fm1 :len 16 ${Array.from({ length: 257 }, (_, i) => `(macro :pitch [${i} ${i + 1}]) c`).join(" ")})`, "E_MMB_MACRO_ENTRIES"],
  ];
  for (const [src, want] of held)
    if (codes(src) !== want) throw new Error(`the export says "${codes(src)}", not "${want}", of ${src.slice(0, 60)}`);
  // The two sweeps a channel runs are the driver's too: said by the export,
  // a warning (the file is written), and by no compile on any machine.
  const three = `(fm1 ${[1, 2, 3].map((n) => `:tl${n} (linear :from 10 :to 20 :len 1)`).join(" ")} c1)`;
  for (const head of ["", "(def-score :target pc88) "])
    if (compileMMLisp(head + three, "loops.mmlisp", {}).diagnostics.length) throw new Error("the compiler says a third sweep the preview runs");
  const swept = encodeMmb(compileMMLisp(three, "loops.mmlisp", {}).ir).diagnostics.map((d) => d.code).join();
  const long = encodeMmb(compileMMLisp("(fm1 :tempo 60 :tl1 (linear :from 0 :to 100 :len 400/1) :len 4 c)", "loops.mmlisp", {}).ir).diagnostics.map((d) => d.code).join();
  if (long !== "W_MMB_SWEEP_LONG") throw new Error(`the export says "${long}" of a sweep past 65535 frames`);
  // A macro past the 255 steps one holds is cut and said, whatever its form.
  for (const m of [`[${Array.from({ length: 300 }, (_, i) => i % 100).join(" ")}]`, "(linear 0..100 :len 300f)", "[(linear 0..100 :len 200f) (wait key-off) (linear 100..0 :len 100f)]"]) {
    const cut = encodeMmb(compileMMLisp(`(fm1 (macro :tl1 ${m}) :len 1 c c)`, "loops.mmlisp", {}).ir).diagnostics.map((d) => d.code).join();
    if (cut !== "W_MMB_MACRO_TRUNCATED") throw new Error(`the export says "${cut}" of a macro of 300 steps, ${m.slice(0, 30)}`);
  }
  if (swept !== "W_MMB_SWEEP_SLOTS") throw new Error(`the export says "${swept}" of a third sweep at once`);
} catch (e) {
  failed++;
  console.error(`FAIL an export error is no file: ${e.message}`);
}
if (failed) process.exit(1);
console.log(`check:loops ok — ${CASES.length} cases, ${SECS} s each, the preview's passes are the driver's; ${HELD.length} held notes play`);
