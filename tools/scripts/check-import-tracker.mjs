#!/usr/bin/env node
// The tracker importer's PC Engine and NES paths on DefleMask modules written
// here, byte by byte (no third-party music). PC Engine: its wavetables come back as
// def-waves, an instrument's wave macro and 10xx as the wave a channel
// plays, 08xy as a pan between the sides, 11xx's noise on noise5 at
// DefleMask's rates — and the score compiles clean as pce, and as md.
import assert from "node:assert/strict";
import { compileMMLisp } from "../../live/src/lang/mmlisp2ir.js";
import { readImportSources } from "../../drv/tools/mmb-build.mjs";
import { parseDmf } from "../../live/src/import/import-dmf.js";
import { analyzeTracker, defaultTrackerOptions, trackerToMmlisp, readArp, trackerDests } from "../../live/src/import/import-tracker.js";
import { IRPlayer } from "../../live/src/player/ir-player.js";

// A DefleMask 0x17 module for the PC Engine (system 0x05): one order of four
// rows. CH1 plays C-4 with instrument 0 (no wave macro) and 1000 (wave 0),
// panned left of centre (08F8), then E-4 with instrument 1, whose wave macro
// (wave 1) starts over at its note; CH5 turns its noise on (1101) and plays
// C-2 and D-2.
function pceDmf() {
  const b = [];
  const u8 = (v) => b.push(v & 0xff);
  const s16 = (v) => b.push(v & 0xff, (v >> 8) & 0xff);
  const i32 = (v) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const pstr = (s) => { u8(s.length); for (const ch of s) u8(ch.charCodeAt(0)); };
  const macro = (values, loop = 255) => { u8(values.length); for (const v of values) i32(v); if (values.length) u8(loop); };
  for (const ch of ".DelekDefleMask.") u8(ch.charCodeAt(0));
  u8(0x17); u8(0x05); // version, system: PC Engine
  pstr("pce test"); pstr("mmlisp");
  u8(4); u8(16); u8(0); u8(6); u8(6); u8(1); u8(0); for (const ch of "60\0") u8(ch.charCodeAt(0));
  u8(4); u8(1); // pattern length, orders
  for (let ch = 0; ch < 6; ch++) u8(0);
  u8(2); // instruments
  pstr("lead"); u8(0); macro([31, 20]); macro([]); u8(0); macro([]); macro([]);
  pstr("pad"); u8(0); macro([31]); macro([]); u8(0); macro([]); macro([1]);
  u8(2); // wavetables
  i32(32); for (let i = 0; i < 32; i++) i32(i < 16 ? 31 : 0);
  i32(32); for (let i = 0; i < 32; i++) i32(i);
  const empty = { note: 0, oct: 0, vol: -1, fx: [], ins: -1 };
  const rows = Array.from({ length: 6 }, () => Array.from({ length: 4 }, () => ({ ...empty })));
  rows[0][0] = { note: 12, oct: 3, vol: 31, fx: [[0x08, 0xf8], [0x10, 0]], ins: 0 };
  rows[0][2] = { note: 4, oct: 4, vol: -1, fx: [], ins: 1 };
  rows[4][0] = { note: 12, oct: 1, vol: 31, fx: [[0x11, 1]], ins: -1 };
  rows[4][2] = { note: 2, oct: 2, vol: -1, fx: [], ins: -1 };
  // The chip's LFO, written on channel 2 (it has no notes): on at row 1,
  // its speed 13 80 ($08 = 7F), off at row 3.
  rows[1][1] = { ...empty, fx: [[0x12, 2], [0x13, 0x80]] };
  rows[1][3] = { ...empty, fx: [[0x12, 0]] };
  for (let ch = 0; ch < 6; ch++) {
    u8(2); // effect columns
    for (const r of rows[ch]) {
      s16(r.note); s16(r.oct); s16(r.vol);
      for (let k = 0; k < 2; k++) { const [code, val] = r.fx[k] ?? [-1, -1]; s16(code); s16(val); }
      s16(r.ins);
    }
  }
  return new Uint8Array(b);
}

const t = await parseDmf(pceDmf());
assert.equal(t.waves.length, 2, "both wavetables read");
assert.deepEqual(t.instruments[1].wave.values, [1], "the instrument's wave macro read");
const a = analyzeTracker(t);
assert.deepEqual(a.targets.slice(0, 2), ["pce", "md"], "a PC Engine module offers pce first");
const opt = defaultTrackerOptions(a, "pce");
assert.equal(opt.dest[0], "wave1");
assert.equal(opt.dest[4], "noise5", "a channel on its noise goes to the noise");

const { source, warnings } = trackerToMmlisp(t, { ...opt, fileName: "t.dmf" }, a);
assert.match(source, /\(def-score :target pce/, "a pce score");
assert.match(source, /\(def-wave wave-0 :wave \[127 127 /, "wave 0, its top 31 at 127");
assert.match(source, /\(def-wave wave-1 :wave \[-128 -120 /, "wave 1, a ramp from −128");
assert.match(source, /wave-0[^\n]*:pan -0\.47/, "10xx's wave and 08F8 as a pan");
assert.match(source, /wave-1 env-pad/, "the instrument's wave macro at its note");
assert.match(source, /\(def env-lead \(macro none\) \(macro :vol \[31 23\]\)\)/, "a PCE volume macro as :vol, 1.5 dB a step");
// C-2 and D-2 by DefleMask's table: rates 4 and 15, from c2 (rate 0).
assert.match(source, /\(def noise5-p00\s+:oct 2 [^\n]*\n\s+e > d\+ \|\)/, "the noise notes at their rates: e2, d+3");
// Compiled as Live compiles an import, its preset imports read from the repo.
const bad = (src) => compileMMLisp(src, "t.mmlisp", { imports: readImportSources("t.mmlisp", src) })
  .diagnostics.filter((d) => d.severity === "error").map((d) => d.message);
assert.deepEqual(bad(source), [], "the pce score compiles clean");
assert.deepEqual(warnings, [], "nothing left out");
// The LFO on wave1's track, where channel 2 wrote it: :lfo-freq 256 − $7F.
assert.match(source.slice(source.indexOf("; wave1")), /:lfo-freq 129 :fms 2\b[^\n]*:fms 0\b/, "12xx / 13xx as wave1's :fms and the song's :lfo-freq");

const md = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), fileName: "t.dmf" }, a);
assert.doesNotMatch(md.source, /:target|def-wave/, "md: no wavetables");
assert.ok(md.warnings.some((w) => /LFO mode/.test(w)) && md.warnings.some((w) => /LFO speed/.test(w)), "md: the PC Engine's LFO skipped, and said by its own names");
assert.deepEqual(bad(md.source), [], "the md score compiles clean");

// A DefleMask 0x17 module for the NES (system 0x06): one order of four
// rows. Pulse 1 plays C-4 with "lead" (a volume and a duty macro: 50 %);
// Pulse 2 G-3 at volume 8 with 1201 (25 %) and no instrument; the
// triangle C-3, then a note-off; the noise
// C-2 and D-2 with "hat", whose duty macro's 1 is the short (periodic)
// mode, DefleMask's table taking the notes to rates 15 and 13 — c2, d2.
// A third instrument, "kick", is a fixed arpeggio (C-3, F#-2), no note
// plays it here.
function nesDmf() {
  const b = [];
  const u8 = (v) => b.push(v & 0xff);
  const s16 = (v) => b.push(v & 0xff, (v >> 8) & 0xff);
  const i32 = (v) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const pstr = (s) => { u8(s.length); for (const ch of s) u8(ch.charCodeAt(0)); };
  const macro = (values, loop = 255) => { u8(values.length); for (const v of values) i32(v); if (values.length) u8(loop); };
  for (const ch of ".DelekDefleMask.") u8(ch.charCodeAt(0));
  u8(0x17); u8(0x06); // version, system: NES
  pstr("nes test"); pstr("mmlisp");
  u8(4); u8(16); u8(0); u8(6); u8(6); u8(1); u8(0); for (const ch of "60\0") u8(ch.charCodeAt(0));
  u8(4); u8(1); // pattern length, orders
  for (let ch = 0; ch < 5; ch++) u8(0);
  u8(3); // instruments
  pstr("lead"); u8(0); macro([15, 10, 5]); macro([]); u8(0); macro([2]); macro([]);
  pstr("hat"); u8(0); macro([15, 8]); macro([]); u8(0); macro([1]); macro([]);
  pstr("kick"); u8(0); macro([]); macro([36, 30]); u8(1); macro([]); macro([]);
  u8(0); // wavetables
  const empty = { note: 0, oct: 0, vol: -1, fx: [], ins: -1 };
  const rows = Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => ({ ...empty })));
  rows[0][0] = { note: 12, oct: 3, vol: 15, fx: [], ins: 0 };
  rows[1][0] = { note: 7, oct: 3, vol: 8, fx: [[0x12, 1]], ins: -1 };
  rows[2][0] = { note: 12, oct: 2, vol: 15, fx: [], ins: -1 };
  rows[2][2] = { note: 100, oct: 0, vol: -1, fx: [], ins: -1 };
  rows[3][0] = { note: 12, oct: 1, vol: 15, fx: [], ins: 1 };
  rows[3][2] = { note: 2, oct: 2, vol: -1, fx: [], ins: -1 };
  for (let ch = 0; ch < 5; ch++) {
    u8(2); // effect columns
    for (const r of rows[ch]) {
      s16(r.note); s16(r.oct); s16(r.vol);
      for (let k = 0; k < 2; k++) { const [code, val] = r.fx[k] ?? [-1, -1]; s16(code); s16(val); }
      s16(r.ins);
    }
  }
  return new Uint8Array(b);
}

{
  const t = await parseDmf(nesDmf());
  const a = analyzeTracker(t);
  assert.deepEqual(a.targets.slice(0, 2), ["fc", "md"], "an NES module offers fc first");
  const opt = defaultTrackerOptions(a, "fc");
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => opt.dest[i]), ["sqr1", "sqr2", "tri", "noise", "drop"]);
  for (const phrases of [true, false]) {
    const { source, warnings } = trackerToMmlisp(t, { ...opt, phrases, fileName: "t.dmf" }, a);
    assert.match(source, /\(def-score :target fc/, "an fc score");
    // A DMF adds the macro's steps to the column (no newVolumeScaling): at
    // column 15 the steps themselves, a def for that column.
    assert.match(source, /\(def env-lead-v15 \(macro none\) \(macro :vol \[31 29 26\] :duty \[8\]\)\)/, "the volume macro as :vol in dB, the duty macro as :duty");
    assert.match(source, /:duty 4[^\n]*:vel 12\.25/, "1201 as :duty 4, volume 8 as :vel in dB");
    assert.match(source, /env-lead-v15[^\n]*:duty 8|:duty 8[^\n]*env-lead-v15/, "the lead's duty macro's first step, 50 %");
    // The triangle's own lines: its phrase def or its track, to the noise's.
    const triAt = source.search(/\n\((?:def tri-|tri )/), noiseAt = source.search(/\n\((?:def noise-|noise )/);
    assert.ok(triAt >= 0 && noiseAt > triAt, "the triangle's lines found");
    assert.doesNotMatch(source.slice(triAt, noiseAt), /:vel/, "the triangle says no :vel");
    assert.match(source, /env-hat-noise[^\n]*:mode periodic|:mode periodic[^\n]*env-hat-noise/, "the hat's duty macro: the short mode");
    assert.match(source, /:mode periodic :oct 2[^\n]*\n?\s*c d\b/, "the noise notes at their rates: c2, d2");
    assert.deepEqual(bad(source), [], `the fc score compiles clean (phrases ${phrases})`);
    assert.deepEqual(warnings, [], "nothing left out");
  }
  const md = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), fileName: "t.dmf" }, a);
  assert.doesNotMatch(md.source, /:target|:duty/, "md: no duty");
  assert.deepEqual(bad(md.source), [], "the md score compiles clean");

  // The DPCM as a .fur carries it (import-fur.js): a 1-bit sample and an
  // NES instrument without a note map, whose notes pick the DMC rate by
  // their low four bits — C-4 (48) rate 0, D#5 (63) rate 15 — the second
  // cut by a note off.
  t.samples = [{ name: "kick", rate: 33144, depth: 1, data: new Float32Array(64).fill(0.5), loop: null }];
  t.dpcmMode = true;
  t.instruments.push({ name: "dmc", kind: "std", type: 34, sampleMap: { init: 0, noteMap: null },
    vol: { values: [], loop: null }, arp: { values: [], loop: null }, wave: { values: [], loop: null }, duty: { values: [], loop: null } });
  const empty = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels[4].patterns.set(0, [{ ...empty, note: 48, ins: 3 }, { ...empty, note: 63 }, { ...empty, note: "off" }, empty]);
  const b = analyzeTracker(t);
  const fc = trackerToMmlisp(t, { ...defaultTrackerOptions(b, "fc"), fileName: "t.fur" }, b);
  assert.match(fc.source, /\(def-pcm dpcm-kick :file "t-dpcm\.wav" :rate 4182 :offset 0 :frames 64\)/, "a def-pcm at the DMC's rate 0");
  assert.match(fc.source, /\(def-pcm dpcm-kick-2 :file "t-dpcm\.wav" :rate 33144 :offset 0 :frames 64\)/, "the same sample at rate 15");
  assert.match(fc.source, /\((?:def pcm1-p00|pcm1)\s+dpcm-kick :mode gate/, "pcm1 plays to the next note or the off");
  assert.equal(fc.pcm?.wavFile, "t-dpcm.wav", "the wav the defs read");
  assert.equal(fc.pcm.mono.length, 64, "each sample once in it");
  assert.deepEqual(bad(fc.source), [], "pcm1 beside sqr1 compiles clean (the DMC is its own channel)");
}

// Fixed arpeggios (Furnace's calcArp): a DMF's fixed mode is every step's,
// ending on a relative 0 without a loop; a .fur's own steps by bit 30 (on
// a positive value, off on a negative one). On the triangle at C-2 the
// kick's C-3 and F#-2 are a :semi of 12 and 6, then back on the note; at
// G-2 a :semi of 5 and −1 — an env for each note it plays.
{
  const t = await parseDmf(nesDmf());
  assert.deepEqual(t.instruments[2].arp, { values: [36, 30, 0], loop: null, fixed: [true, true, false] }, "a DMF's fixed arp");
  assert.deepEqual(readArp({ values: [0x40000000 | 24, 7, -3 & ~0x40000000, -2], loop: 1 }),
    { values: [24, 7, -3, -2], loop: 1, fixed: [true, false, true, false] }, "a .fur's fixed steps by bit 30");
  assert.deepEqual(readArp({ values: [3, -1], loop: null }).fixed, null, "no fixed step, no flags");
  const empty = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels[2].patterns.set(0, [{ ...empty, note: 24, vol: 15, ins: 2 }, { ...empty, note: 31 }, { ...empty, note: 24 }, empty]);
  const a = analyzeTracker(t);
  const { source, warnings } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "fc"), fileName: "t.dmf" }, a);
  assert.match(source, /\(def env-kick-c2-tri \(macro none\) \(macro :semi\+ \[12 6 0\]\)\)/, "C-2: the fixed notes as steps from it");
  assert.match(source, /\(def env-kick-g2-tri \(macro none\) \(macro :semi\+ \[5 -1 0\]\)\)/, "G-2: its own env");
  assert.equal(source.match(/\(def env-kick-c2-tri /g).length, 1, "one env a note, shared");
  assert.deepEqual(warnings, [], "nothing left out");
  assert.deepEqual(bad(source), [], "the fixed arps compile clean");
}

// An old DefleMask module (0x0d, Genesis), in its layout as Furnace's
// dmf.cpp reads it: the arpeggio's tick length after the order count, an FM
// instrument with a spare byte after each word and the OPL's operator words,
// 1-byte macro values, no arp mode; the PSG's notes stored an octave up and
// E5xx a quarter of today's range. One order of two rows: FM1 C-4 with E590,
// SQ1 C-4 (stored as octave 5).
// A Game Boy module (system 0x04, no volume macro from 0x12): a decaying
// hardware envelope, a flat one, a wavetable at the column's top two bits, and
// a noise note on Furnace's table.
function gbDmf() {
  const b = [];
  const u8 = (v) => b.push(v & 0xff);
  const s16 = (v) => b.push(v & 0xff, (v >> 8) & 0xff);
  const i32 = (v) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const pstr = (s) => { u8(s.length); for (const ch of s) u8(ch.charCodeAt(0)); };
  const macro = (values, loop = 255) => { u8(values.length); for (const v of values) i32(v); if (values.length) u8(loop); };
  for (const ch of ".DelekDefleMask.") u8(ch.charCodeAt(0));
  u8(0x17); u8(0x04);
  pstr("gb test"); pstr("mmlisp");
  u8(4); u8(16); u8(0); u8(6); u8(6); u8(1); u8(0); for (const ch of "60\0") u8(ch.charCodeAt(0));
  u8(4); u8(1);
  for (let ch = 0; ch < 4; ch++) u8(0);
  u8(2);
  pstr("pluck"); u8(0); macro([]); u8(0); macro([1]); macro([]); u8(12); u8(0); u8(1); u8(64);
  pstr("flat"); u8(0); macro([]); u8(0); macro([]); macro([]); u8(10); u8(0); u8(0); u8(64);
  u8(1); i32(32); for (let i = 0; i < 32; i++) i32(i < 16 ? 15 : 0);
  const empty = { note: 0, oct: 0, vol: -1, fx: [], ins: -1 };
  const rows = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ({ ...empty })));
  rows[0][0] = { note: 12, oct: 3, vol: -1, fx: [], ins: 0 };
  rows[1][0] = { note: 7, oct: 3, vol: -1, fx: [[0x12, 3]], ins: 1 };
  rows[2][0] = { note: 12, oct: 3, vol: 9, fx: [[0x10, 0]], ins: 1 };
  rows[3][0] = { note: 12, oct: 4, vol: -1, fx: [], ins: 1 };
  for (let ch = 0; ch < 4; ch++) {
    u8(2);
    for (const r of rows[ch]) {
      s16(r.note); s16(r.oct); s16(r.vol);
      for (let k = 0; k < 2; k++) { const [code, val] = r.fx[k] ?? [-1, -1]; s16(code); s16(val); }
      s16(r.ins);
    }
  }
  return new Uint8Array(b);
}

{
  const t = await parseDmf(gbDmf());
  const a = analyzeTracker(t);
  assert.deepEqual(a.targets.slice(0, 2), ["gb", "md"], "a Game Boy module offers gb first");
  const opt = defaultTrackerOptions(a, "gb");
  assert.deepEqual([0, 1, 2, 3].map((i) => opt.dest[i]), ["sqr1", "sqr2", "wave", "noise"]);
  for (const phrases of [true, false]) {
    const { source } = trackerToMmlisp(t, { ...opt, phrases, fileName: "t.dmf" }, a);
    assert.match(source, /\(def-score :target gb/, "a gb score");
    assert.match(source, /\(def env-pluck-v12 \(macro none\) \(macro :vel \[14 13\.625 /, "the hardware envelope baked from its volume");
    assert.match(source, /:duty 12/, "1203 as :duty 12");
    assert.match(source, /\(def-wave /, "the wavetable as a def-wave");
    assert.match(source, /wave-0[^\n]*:vel 12\b/, "volume 9 on the wave: the 50 % its top two bits read");
    assert.deepEqual(bad(source), [], `the gb score compiles clean (phrases ${phrases})`);
  }
}

function oldDmf() {
  const b = [];
  const u8 = (v) => b.push(v & 0xff);
  const s16 = (v) => b.push(v & 0xff, (v >> 8) & 0xff);
  const i32 = (v) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const pstr = (s) => { u8(s.length); for (const ch of s) u8(ch.charCodeAt(0)); };
  for (const ch of ".DelekDefleMask.") u8(ch.charCodeAt(0));
  u8(0x0d); u8(0x02); // version, system: Genesis
  pstr("old"); pstr("mmlisp");
  u8(4); u8(16); u8(0); u8(6); u8(6); u8(1); u8(0); for (const ch of "60\0") u8(ch.charCodeAt(0));
  u8(2); u8(1); u8(1); // pattern length, orders, arpeggio tick length
  for (let ch = 0; ch < 10; ch++) u8(0);
  u8(2); // instruments
  pstr("bell"); u8(1);
  u8(4); u8(0); u8(5); u8(0); u8(2); u8(0); u8(1); u8(1); // alg, fb, fms (+ spares, operator count), ams
  for (let j = 0; j < 4; j++) {
    u8(0); u8(31); u8(0); // am, ar, dam
    u8(10 + j); u8(0); u8(0); u8(0); u8(0); // dr, dvb, egt, ksl, ksr
    u8(j + 1); u8(7); u8(2); u8(0); // mul, rr, sl, sus
    u8(j === 3 ? 0 : 30); u8(0); u8(0); // tl, vib, ws
    u8(0); u8(3); u8(4); u8(0); // rs, dt, sr, ssg
  }
  pstr("sq"); u8(0); u8(2); u8(15); u8(8); u8(255); u8(0); u8(0); u8(0); // vol [15 8], no arp, duty, wave
  u8(0); // wavetables
  const empty = { note: 0, oct: 0, vol: -1, fx: [], ins: -1 };
  const rows = Array.from({ length: 10 }, () => Array.from({ length: 2 }, () => ({ ...empty })));
  rows[0][0] = { note: 12, oct: 3, vol: -1, fx: [[0xe5, 0x90]], ins: 0 };
  rows[6][0] = { note: 12, oct: 4, vol: 15, fx: [], ins: 1 };
  for (let ch = 0; ch < 10; ch++) {
    u8(1); // effect columns
    for (const r of rows[ch]) {
      s16(r.note); s16(r.oct); s16(r.vol);
      const [code, val] = r.fx[0] ?? [-1, -1]; s16(code); s16(val);
      s16(r.ins);
    }
  }
  u8(0); // samples
  return new Uint8Array(b);
}

{
  // The Famicom's expansions are the Famicom's: an NES module with a VRC7
  // (Furnace's 0x9d), an MMC5 (0x8b) and an N163 (0x8c) stays fc, each chip
  // on its own channels.
  const t = await parseDmf(nesDmf());
  const e = { note: null, vol: -1, ins: -1, fx: [] };
  const fmIns = t.instruments.length;
  t.instruments.push({ ...t.instruments[0], name: "keys", kind: "fm", fm: { alg: 0, fb: 0, fms: 0, ams: 0, ops: [{}, {}], opllPreset: 3 } });
  t.channels.push({ ...t.channels[0], kind: "opll", name: "VRC7 FM1", chip: "vrc7", patterns: new Map([[0, [{ ...e, note: 48, vol: 15, ins: fmIns }, e, { ...e, note: 52 }, e]]]) });
  // The MMC5's pulse (the 2A03's), and the N163 on a wavetable its instrument names.
  t.channels.push({ ...t.channels[0], kind: "psg", name: "MMC5 Pulse 1", chip: "mmc5", patterns: new Map([[0, [{ ...e, note: 60, vol: 15, ins: 0 }, e, e, e]]]) });
  t.waves = [{ name: "flat", values: Array(32).fill(8), height: 15 }, { name: "ramp", values: Array.from({ length: 32 }, (_, k) => k >> 1), height: 15 }];
  const wIns = t.instruments.length;
  t.instruments.push({ ...t.instruments[0], name: "ramp", wave: { values: [], loop: null }, waveStart: 1 });
  t.channels.push({ ...t.channels[0], kind: "wave", name: "N163 CH1", chip: "n163", patterns: new Map([[0, [{ ...e, note: 60, vol: 15, ins: wIns }, e, e, e]]]) });
  for (const row of t.orders) row.push(0, 0, 0);
  const a = analyzeTracker(t);
  assert.equal(a.target, "fc", "an NES module with its expansions is the Famicom's");
  const { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "fc"), phrases: false, fileName: "t.fur" }, a);
  assert.match(source, /\(vrc7-fm1 [^\n]*\bwurly\b/, "the VRC7 channel on vrc7-fm1, preset 3 the VRC7's wurly");
  assert.match(source, /\(mmc5-sqr1 /, "the MMC5's pulse on mmc5-sqr1");
  assert.match(source, /\(n163-wave1 [^\n]*\bwave-ramp\b/, "the N163 on n163-wave1, on the wavetable its instrument starts on");
  assert.deepEqual(bad(source), [], "the Famicom expansions' module compiles clean");
}
{
  const t = await parseDmf(oldDmf());
  const fm = t.instruments[0].fm;
  assert.deepEqual([fm.alg, fm.fb, fm.fms, fm.ams], [4, 5, 2, 1], "the old FM words past their spares");
  assert.deepEqual(fm.ops.map((o) => [o.dr, o.mul, o.tl, o.dt, o.sr]), [[10, 1, 30, 3, 4], [11, 2, 30, 3, 4], [12, 3, 30, 3, 4], [13, 4, 0, 3, 4]],
    "the old operators past the OPL's words");
  assert.deepEqual(t.instruments[1].vol.values, [15, 8], "1-byte macro values");
  assert.equal(t.channels[6].patterns.get(0)[0].note, 48, "the PSG's C-4, stored an octave up");
  assert.deepEqual(t.channels[0].patterns.get(0)[0].fx, [[0xe5, 132]], "E590 as a quarter of today's range, E584");
  const a = analyzeTracker(t);
  const { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), fileName: "t.dmf" }, a);
  assert.deepEqual(bad(source), [], "the old module compiles clean");
}

// A DefleMask 0x18 Genesis module whose FM6 plays the DAC (Furnace's
// legacy sample mode): 1701 there, then C-4 and C#-4 play samples 0 and 1
// (12 × bank + the note's place); 1700, and D-4 is FM6's FM voice again.
// Three 8-bit samples: "kick" at 16 kHz (code 3), its amp 100 (2×), its
// pitch 4 (read every half step: twice as long). `customHz`: its rate as
// DefleMask writes one, three characters ("56\0").
function dacDmf(customHz = null) {
  const b = [];
  const u8 = (v) => b.push(v & 0xff);
  const s16 = (v) => b.push(v & 0xff, (v >> 8) & 0xff);
  const i32 = (v) => b.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  const pstr = (s) => { u8(s.length); for (const ch of s) u8(ch.charCodeAt(0)); };
  for (const ch of ".DelekDefleMask.") u8(ch.charCodeAt(0));
  u8(0x18); u8(0x02); // version, system: Genesis
  pstr("dac"); pstr("mmlisp");
  u8(4); u8(16); u8(0); u8(6); u8(6); u8(1); u8(customHz ? 1 : 0); for (const ch of customHz ?? "60\0") u8(ch.charCodeAt(0));
  i32(4); u8(1); // pattern length, orders
  for (let ch = 0; ch < 10; ch++) u8(0);
  u8(1); // instruments
  pstr("fm"); u8(1); u8(4); u8(0); u8(0); u8(0);
  for (let j = 0; j < 4; j++) { u8(0); u8(31); u8(5); u8(1); u8(7); u8(2); u8(j === 3 ? 0 : 30); u8(0); u8(0); u8(0); u8(0); u8(0); }
  u8(0); // wavetables
  const empty = { note: 0, oct: 0, vol: -1, fx: [], ins: -1 };
  const rows = Array.from({ length: 10 }, () => Array.from({ length: 4 }, () => ({ ...empty })));
  rows[5][0] = { note: 12, oct: 3, vol: -1, fx: [[0x17, 1]], ins: 0 };
  rows[5][1] = { note: 1, oct: 4, vol: -1, fx: [], ins: -1 };
  rows[5][2] = { note: 2, oct: 4, vol: -1, fx: [[0x17, 0]], ins: -1 };
  for (let ch = 0; ch < 10; ch++) {
    u8(1); // effect columns
    for (const r of rows[ch]) {
      s16(r.note); s16(r.oct); s16(r.vol);
      const [code, val] = r.fx[0] ?? [-1, -1]; s16(code); s16(val);
      s16(r.ins);
    }
  }
  u8(3); // samples
  for (const [name, amp, pitch] of [["kick.wav", 100, 4], ["snare", 50, 5], ["hat", 50, 5]]) {
    i32(4); pstr(name); u8(3); u8(pitch); u8(amp); u8(8);
    for (const v of [0x80, 0xa0, 0x60, 0x80]) s16(v);
  }
  return new Uint8Array(b);
}

{
  const t = await parseDmf(dacDmf());
  // The DAC note's row sets FM6's volume, which D-4 (FM) then plays at.
  t.channels[5].patterns.get(0)[0].vol = 120;
  assert.deepEqual([...t.samples[0].data], [0, 0, 0.5, 0.5, -0.5, -0.5, 0, 0], "amp 100 doubles, pitch 4 reads each word twice");
  assert.deepEqual([t.samples[1].rate, t.samples[1].data.length], [16000, 4], "rate code 3, pitch 5 as stored");
  const a = analyzeTracker(t);
  assert.equal(a.channels[5].sampleNotes, 2, "two notes on the DAC");
  // FM6 asked onto fm6, which is the DAC's while it plays.
  const opt = defaultTrackerOptions(a, "md");
  const { source, warnings, pcm } = trackerToMmlisp(t, { ...opt, dest: { ...opt.dest, 5: "fm6" }, fileName: "t.dmf" }, a);
  assert.match(source, /\(def-pcm dac-kick :file "t-dac\.wav" :rate 16000 :offset 0 :frames 8\)/, "the kick at its rate, its extension off its name");
  assert.match(source, /\(def-pcm dac-snare :file "t-dac\.wav" :rate 16000 :offset 8 :frames 4\)/, "the snare after it");
  assert.match(source, /\((?:def pcm1-p00|pcm1)\s+dac-kick :mode gate[^\n]*\n?\s*c dac-snare c/, "C-4 and C#-4: samples 0 and 1, on pcm1");
  assert.match(source, /\(def fm\d-p00\s+ins-fm[^)]*:vel 12[^)]*_ d \|\)/, "D-4 after 1700: FM6's FM note at the DAC row's volume, its rest where the DAC played");
  assert.deepEqual(warnings, ["FM6: fm6 is the DAC — its FM notes on fm1"], "17xx read, not skipped; FM6's FM notes off fm6");
  assert.equal(pcm?.wavFile, "t-dac.wav");
  assert.deepEqual(bad(source), [], "the DAC score compiles clean");
}

// FM6's pan is the DAC's (language.md §16): an 08xx on its sample note's
// row — here 08F0, the left side alone — is pcm1's :pan from that note on.
{
  const t = await parseDmf(dacDmf());
  t.channels[5].patterns.get(0)[1].fx = [[0x08, 0xf0]];
  const a = analyzeTracker(t);
  const opt = defaultTrackerOptions(a, "md");
  for (const structure of [true, false]) {
    const { source } = trackerToMmlisp(t, { ...opt, structure, fileName: "t.dmf" }, a);
    assert.match(source, /dac-kick :mode gate :pan center[^\n]*\n?\s*c dac-snare :pan left c/, `FM6's 08F0: the snare's :pan left, the kick's centre (${structure ? "folded" : "flat"})`);
    assert.deepEqual(bad(source), [], "the panned DAC score compiles clean");
  }
}

// fm1-fm5 all asked for: FM6's FM notes stay on fm6, taking it in turn with
// the DAC's (language.md §16) — its sample and FM notes end each other, so
// they never meet.
{
  const t = await parseDmf(dacDmf());
  const a = analyzeTracker(t);
  const opt = defaultTrackerOptions(a, "md");
  const dest = { ...opt.dest, 0: "fm1", 1: "fm2", 2: "fm3", 3: "fm4", 4: "fm5", 5: "fm6" };
  const { source, warnings } = trackerToMmlisp(t, { ...opt, dest, fileName: "t.dmf" }, a);
  assert.deepEqual(warnings.filter((w) => /fm6/.test(w)), [], "no FM note moved or left out");
  assert.match(source, /\((?:def fm6-p00|fm6)\s+ins-fm[^)]*_ d \|\)/, "D-4 on fm6, after the DAC's notes");
  const { diagnostics } = compileMMLisp(source, "t.mmlisp", { imports: readImportSources("t.mmlisp", source) });
  assert.deepEqual(diagnostics.filter((d) => d.severity === "error" || d.code === "W_TARGET").map((d) => d.code), [], "clean, and the DAC's notes meet no fm6 note");
}

// The level under a sounding note: Pulse 1's C-4 at 15 drops to 8 a row
// on (no note there), and its D-4 slides down with 0A01, a quarter step a
// frame — 1.5 a row of six frames, 8 to 5 over two rows. Pulse 2's C-4 at
// 4 slides up with 0A40, a step a frame, to 15 five frames into its
// second row (where the slide stops); its D-4 starts there, and F903
// takes it to 12. On fc the line is a :vel macro, beside the lead's
// envelope on :vol — the linear column a curve in dB, a line a row; on md
// a :vol macro under the loudest the note gets, as its :vel, beside the
// envelope's :vel*.
{
  const t = await parseDmf(nesDmf());
  const e = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels[0].patterns.set(0, [{ ...e, note: 48, vol: 15, ins: 0 }, { ...e, vol: 8 }, { ...e, note: 50, fx: [[0x0a, 0x01]] }, e]);
  t.channels[1].patterns.set(0, [{ ...e, note: 48, vol: 4, ins: 0, fx: [[0x0a, 0x40]] }, e, { ...e, note: 50 }, { ...e, fx: [[0xf9, 3]] }]);
  const a = analyzeTracker(t);
  const fc = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "fc"), fileName: "t.dmf" }, a);
  assert.match(fc.source, /\(macro :vel \[\(wait 24t\) \(linear 12\.25\.\.12\.25 :len 24t\)\]\)[^\n]*\n[^\n]* c /, "fc: a volume under the note, a step on its :vel");
  assert.match(fc.source, /\(macro :vel \[\(linear 12\.25\.\.11\.375 :len 24t\) \(linear 11\.375\.\.10\.25 :len 24t\)\]\) :vel 12\.25 d/, "fc: 0A01 down two rows");
  assert.match(fc.source, /\(macro :vel \[\(linear 9\.25\.\.13\.25 :len 24t\) \(linear 13\.25\.\.15 :len 20t\)\]\)/, "fc: 0A40 up, stopped at the top");
  assert.match(fc.source, /\(macro :vel \[\(wait 24t\) \(linear 14\.\.14 :len 24t\)\]\) :vel 15 d/, "fc: the next note from the top, then F903");
  const md = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), fileName: "t.dmf" }, a);
  assert.match(md.source, /env-lead \(macro :vol \[\(wait 24t\) \(linear 24\.\.24 :len 24t\)\]\)/, "md: the step 7 :vel steps down, on :vol");
  assert.match(md.source, /\(macro :vol \[\(linear 31\.\.28 :len 48t\)\]\) :vel 8 d/, "md: 0A01 under the note's :vel, one line over its rows");
  assert.match(md.source, /env-lead \(macro :vol \[\(linear 20\.\.31 :len 44t\)\]\) :oct 5 :vel 15/, "md: 0A40 up to the note's :vel, its top");
  for (const { source, warnings } of [fc, md]) {
    assert.deepEqual(warnings, [], "nothing left out");
    assert.deepEqual(bad(source), [], "the level lines compile clean");
  }
}

// Volume slides as Furnace's playback.cpp stops and pairs them. Pulse 1:
// 0A02 down a row, an empty 0A (00) stops it; 04 46 under the note, then
// at D-4 0400 and 0501 — the 46 vibrato again, with a slide. Pulse 2: 0A02,
// stopped by a tremolo (0742, itself not imported); D-4 with 0310, G-4
// with 0601 — that portamento again, with a slide. On FM (Genesis): FA0F
// from 127 reaches 0 two and a half frames into D-4's row, which ends
// D-4 there — D-4 at 37, 67.5 dB down, is :vel's floor (30 dB) and :vol
// 12 (38 more); a note at volume 0 is silent (the carriers at TL 127) and
// left out. FM3's volume 100 after ED03 moves its note three frames into
// the row.
{
  const t = await parseDmf(nesDmf());
  const e = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels[0].patterns.set(0, [{ ...e, note: 48, vol: 15, ins: 0, fx: [[0x0a, 0x02]] }, { ...e, fx: [[0x0a, -1]] }, { ...e, fx: [[0x04, 0x46]] }, { ...e, note: 50, fx: [[0x04, 0], [0x05, 0x01]] }]);
  t.channels[1].patterns.set(0, [{ ...e, note: 48, vol: 15, ins: 0, fx: [[0x0a, 0x02]] }, { ...e, fx: [[0x07, 0x42]] }, { ...e, note: 50, fx: [[0x03, 0x10]] }, { ...e, note: 55, fx: [[0x06, 0x01]] }]);
  const a = analyzeTracker(t);
  const { source, warnings } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "fc"), phrases: false, fileName: "t.dmf" }, a);
  assert.match(source, /\(macro :vel \[\(linear 15\.\.14 :len 24t\)\]\)[^\n]*c8\. /, "an empty 0A stops the slide: one row of it");
  assert.match(source, /vib-46 \(macro :vel \[\(linear 14\.\.13\.5 :len 24t\)\]\) :vel 14 d/, "0501: the last vibrato and a slide");
  assert.match(source, /c8 \(macro :vel none\) env-lead-v12/, "the tremolo stops the slide; the line cleared ahead of the voice");
  assert.match(source, /\(glide 4f\)[^~\n]* ~ d /, "0310: a glide from the c, 200 cents at 50 a tick");
  assert.match(source, /\(glide 10f\) \(macro :vel \[\(linear 14\.\.13\.5 :len 24t\)\]\) ~ g/, "0601: the last portamento and a slide");
  // (A DMF's pitch is not linear; the 2A03's portamento is still read so, and said.)
  assert.deepEqual(warnings, ["effect tremolo skipped (1×)", "the song's pitch is not linear: slides and portamento on nes are read as linear"]);
  assert.deepEqual(bad(source), [], "the slides compile clean");
}
{
  const t = await parseDmf(oldDmf());
  const e = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels[0].patterns.set(0, [{ ...e, note: 48, vol: 127, ins: 0, fx: [[0xfa, 0x0f]] }, { ...e, note: 50 }]);
  t.channels[1].patterns.set(0, [{ ...e, note: 48, vol: 0, ins: 0 }, { ...e, note: 50, vol: 100 }]);
  t.channels[2].patterns.set(0, [{ ...e, note: 48, vol: 127, ins: 0 }, { ...e, vol: 100, fx: [[0xed, 3]] }]);
  const a = analyzeTracker(t);
  const { source, warnings } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), phrases: false, fileName: "t.dmf" }, a);
  assert.match(source, /\(macro :vol \[\(linear 12\.\.0 :len 10t\)\]\) :vel 0 d10t _14t/, "FAxx reaching 0 ends the FM note");
  assert.match(source, /\(fm2 [^\n]*\n\s+#top ins-bell :oct 4 :vel 4\.875 _ d/, "an FM note at volume 0 left out, the column in eighths");
  assert.match(source, /\(macro :vol \[\(wait 36t\) \(linear 21\.\.21 :len 12t\)\]\)/, "ED03: the volume three frames in");
  assert.deepEqual(warnings, []);
  assert.deepEqual(bad(source), [], "the FM lines compile clean");
}

// The FDS on fc: the NES module with a Disk System channel beside it (the
// model as an NES + FDS module reads, built here): fds-wave with the
// 64-step wavetable whole, 11xx / 13xx as the song's :lfo-pmd / :lfo-freq
// under 12xy's switch (12x0: x on, 1200 off — the depth none), 15xx a
// modulation table made of the wavetable, 16xy the rate from the note's
// frequency (and the switch on); the VRC6 rows' names are fc's.
{
  const t = await parseDmf(nesDmf());
  const e = { note: null, vol: -1, ins: -1, fx: [] };
  t.channels.push({ kind: "wave", name: "FDS", chip: "fds", volMax: 32, patterns: new Map([[0, [
    { ...e, note: 48, vol: 32, ins: 0, fx: [[0x10, 0], [0x11, 8], [0x12, 0x10], [0x13, 20]] },
    { ...e, note: 52, vol: 20, fx: [[0x12, 0x00], [0x13, 20]] },
    { ...e, note: 55, fx: [[0x15, 0]] },
    { ...e, note: 60, fx: [[0x16, 0x12]] }]]]) });
  t.orders = t.orders.map((o) => [...o, 0]);
  t.waves = [{ name: "tri", height: 63, values: Array.from({ length: 64 }, (_, i) => (i < 32 ? i * 2 : 127 - i * 2)) }];
  const a = analyzeTracker(t);
  const opt = defaultTrackerOptions(a, "fc");
  assert.equal(opt.dest[5], "fds-wave");
  const { source, warnings } = trackerToMmlisp(t, { ...opt, phrases: false, fileName: "t.dmf" }, a);
  assert.match(source, /\(def-wave wave-tri :wave \[(?:-?\d+ ){63}-124\]\)/, "the 64-step wavetable whole");
  assert.match(source, /\(fds-wave wave-tri [^\n]*:lfo-freq 20 :lfo-pmd 8/, "13xx and 11xx as the song's LFO words");
  assert.match(source, /\(def modtab \[0 0 0 0 0 1 [^\]]*reset[^\]]*-2\]\)/, "15xx: a table of the chip's steps made of the wave");
  assert.match(source, /:lfo-pmd 0 (?::vel \d+ )?e/, "1200: the modulation off");
  assert.match(source, /:lfo-wave modtab g :lfo-freq \d+ :lfo-pmd 8 > c/, "16xy: the rate set from the note, the switch on");
  assert.deepEqual(warnings, []);
  assert.deepEqual(bad(source), [], "the FDS lines compile clean");
  assert.deepEqual(trackerDests("fc").filter((d) => /^vrc6-|^fds-/.test(d)), ["vrc6-sqr1", "vrc6-sqr2", "vrc6-saw", "fds-wave"]);
}

console.log("Tracker import checks passed: a PC Engine module as pce and as md, an NES module as fc and as md, a Game Boy module as gb, fixed arpeggios, an old DMF, a DMF's DAC, volume slides, an FDS channel as fc");

{
  // An AY module as parseFur reads a Furnace one (built here: no third-party
  // music), 50 Hz: instrument 0 a buzzer — its wave macro a frame of noise,
  // then tone on the envelope, looping; its shape the saw (ex2 12) on the
  // auto-envelope at 1:1 (ex3) — and instrument 1 an attack — the envelope
  // (shape 10) for its first frame, its own level after (wave 4, 1).
  const m = (values, loop = null) => ({ values, loop, rel: null });
  const ins = (name, macros) => ({ name, kind: "std", vol: m([]), arp: { ...m([]), fixed: null }, wave: m([]), duty: m([]), ex2: m([]), ex3: m([]), alg: m([]), ...macros });
  const row = (note, i) => ({ note, vol: -1, ins: i, fx: [] });
  const rest = { note: null, vol: -1, ins: -1, fx: [] };
  const t = {
    format: "Furnace", system: "AY", title: "ay", author: "mmlisp", hz: 50, rowsPerBeat: 4, rowsPerBar: 16, speeds: [6, 6], patLen: 4,
    orders: [[0, 0, 0]], waves: [], samples: [], grooves: [], dpcmMode: false, fmVolMax: 127, psgVolMax: 15, linearPitch: true, pitchSlideSpeed: 4,
    properNoiseLayout: false, newVolumeScaling: true, brokenSpeedSel: false, tuning: 440, macroDelays: 0, arpSpeed: 1, rowResetsArpPos: false, resetArpPhaseOnNewNote: false,
    channels: [
      { kind: "psg", name: "AY SSG1", chip: "ssg", patterns: new Map([[0, [row(36, 0), rest, row(36, 0), rest]]]) },
      { kind: "psg", name: "AY SSG2", chip: "ssg", patterns: new Map([[0, [row(60, 1), rest, row(64, 1), rest]]]) },
      { kind: "psg", name: "AY SSG3", chip: "ssg", patterns: new Map([[0, [rest, rest, rest, rest]]]) },
    ],
    instruments: [
      ins("buzz", { wave: m([2, 5, 5, 5, 5, 5], 0), duty: m([31]), ex2: m([12]), ex3: m([1]) }),
      ins("pluck", { vol: m([15, 12, 9, 6, 3, 0]), wave: m([4, 1]), ex2: m([10]), ex3: m([1]) }),
    ],
  };
  const a = analyzeTracker(t);
  const { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "msx"), fileName: "ay.fur" }, a);
  assert.deepEqual(bad(source), [], `the AY module compiles clean as msx:\n${source}`);
  // The buzzer: on the envelope but for its noise frame, the loop on frames
  // at 60 Hz (six 50 Hz ticks, seven frames); the attack: the envelope its
  // first frame alone (a 50 Hz tick of 1.2 frames, one).
  assert.match(source, /:env \[#sus none 12 12 12 12 12 12\]/, `the buzzer's envelope steps:\n${source}`);
  assert.match(source, /:mode \[#sus noise tone tone tone tone tone tone\]/, "its mixer steps on frames");
  assert.match(source, /:env \[10 none\]/, "the attack: the envelope a frame");
  // The auto-envelope at 1:1 is a saw's cycle an octave under the tone
  // (Furnace's period the tone's / 8), a triangle's two.
  assert.match(source, /env-buzz [^\n]*:env 12 :env-rate note :env-semi -12/, `the saw an octave under:\n${source}`);
  assert.match(source, /env-pluck [^\n]*:env-rate note :env-semi -24/, "the triangle two");
  assert.match(source, /:mode \[env tone\] :env \[10 none\]/, "the attack's first frame the envelope alone");
  // Played: the buzzer's lane goes onto the envelope a frame after its key-on
  // and stays there through the loop's noise frames' returns (the shape
  // written once: a step back onto the shape the chip runs rides it); the
  // attack's lane is on the envelope for one frame, then on its own level.
  const { ir } = compileMMLisp(source, "t.mmlisp", { imports: readImportSources("t.mmlisp", source) });
  const log = new IRPlayer(() => {}).loadJSON(ir).captureRegisterLog();
  const w = (log.writes ?? log).filter((x) => x.sec < 0.5);
  const frame = (x) => Math.round(x.sec * 60);
  const shapes = w.filter((x) => x.addr === 13).map((x) => [frame(x), x.data]);
  // (The attack's key-ons, frames 0 and 14, put the shape the lanes share on
  // its triangle: the saw comes back the frame after. Between them the loop's
  // returns to the saw write nothing.)
  assert.deepEqual(shapes, [[0, 10], [1, 12], [14, 10], [15, 12]], `the saw written where the chip runs another, not at each loop: ${JSON.stringify(shapes)}`);
  const lane = (n) => w.filter((x) => x.addr === 8 + n).map((x) => [frame(x), x.data & 0x10 ? "env" : x.data]);
  const pluck = lane(1);
  assert.equal(pluck.find(([f]) => f === 0)?.[1], "env", `the attack on the envelope at its key-on: ${JSON.stringify(pluck)}`);
  assert.ok(pluck.some(([f, v]) => f === 1 && v !== "env"), `and off it the next frame: ${JSON.stringify(pluck)}`);
}
{
  // A DMF's slides, as Furnace plays one (its VGM of a Genesis module: 02 14
  // on G#2 writes F-numbers 1002, 982, 962 for 1022; 02 17 on C3, at its
  // block's bottom, spends its first tick changing block, then 1264, 1241 on
  // the block under; 01 03 on the PSG periods 296, 293, 290 for 299): the
  // chip's own value moved `xx` a tick from the tick it is written on, a
  // note's pitch written a frame at a time. And a vibrato that changes
  // inside a note changes there.
  const t = await parseDmf(dacDmf());
  const none = { note: null, vol: -1, ins: -1, fx: [] };
  const rows = (...r) => new Map([[0, r]]);
  // (A row's C-0 is MIDI 12 on FM, 36 on the SN76489.)
  t.channels[0].patterns = rows({ note: 44 - 12, vol: -1, ins: 0, fx: [[0x02, 0x14]] }, { ...none, fx: [[0x02, 0]] }, none, none);
  t.channels[1].patterns = rows({ note: 48 - 12, vol: -1, ins: 0, fx: [[0x02, 0x17]] }, { ...none, fx: [[0x02, 0]] }, none, none);
  t.channels[2].patterns = rows({ note: 69 - 12, vol: -1, ins: 0, fx: [[0x04, 0x71]] }, none, { ...none, fx: [[0x04, 0x69]] }, none);
  t.channels[5].patterns = rows(none, none, none, none);
  t.channels[6].patterns = rows({ note: 57 - 36, vol: 15, ins: -1, fx: [[0x01, 0x03]] }, { ...none, fx: [[0x01, 0]] }, none, none);
  t.samples = [];
  const a = analyzeTracker(t);
  const { source, warnings } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), phrases: false, fileName: "slides.dmf" }, a);
  assert.deepEqual(bad(source), [], `the slides compile clean:\n${source}`);
  assert.ok(!warnings.some((w) => /not linear/.test(w)), `the Mega Drive's chips are read as they slide: ${warnings}`);
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const cents = (x, of) => Math.round(1200 * Math.log2(x / of));
  const pathOn = (head) => {
    const name = new RegExp(`\\(${head} [^\\n]*?(bend(?:-\\d+)?) `).exec(source)?.[1];
    return name && new RegExp(`\\(def ${name} \\(macro :pitch\\+ \\[([^\\]]*)\\]`).exec(source)?.[1];
  };
  // Six ticks a row (speed 6), the slide's row: 1022 less 20 a tick.
  const fnum = (midi, block) => (hz(midi) * 144 * 2 ** (21 - block)) / 7670454;
  const g = fnum(44, 2);
  assert.equal(pathOn("fm1"), [1, 2, 3, 4, 5, 6].map((k) => cents(Math.round(g) - 20 * k, g)).join(" "), `G#2 down 20 a tick:\n${source}`);
  // C3 is 644 on block 3, the block's bottom: a tick to the block under's
  // top (1287), then 23 a tick there.
  // (From the note's own F-number, 644: 1288 on the block under.)
  const c2 = 2 * Math.round(fnum(48, 3));
  assert.equal(pathOn("fm2"), [0, 1, 2, 3, 4, 5].map((k) => cents(1287 - 23 * k, c2)).join(" "), `C3 down 23 a tick, across its block:\n${source}`);
  const p0 = Math.round(3579545 / (32 * hz(57))); // (the note's own period)
  assert.equal(pathOn("sqr1"), [1, 2, 3, 4, 5, 6].map((k) => cents(p0, p0 - 3 * k)).join(" "), `the PSG's period down 3 a tick:\n${source}`);
  // The vibrato: 04 71 from the note, 04 69 from its third row (tick 12) —
  // a depth of 1/16 semitone, then 9/16; the last cycle looped.
  const vib = pathOn("fm3")?.split(" ");
  assert.ok(vib?.includes("#sus"), `the vibrato's cycle loops:\n${source}`);
  const depth = (xs) => Math.max(...xs.map((x) => Math.abs(Number(x))));
  assert.ok(depth(vib.slice(0, 12)) <= 7 && depth(vib.slice(12).filter((x) => x !== "#sus")) >= 50, `shallow, then deep from tick 12: ${vib.join(" ")}`);
}
{
  // A slide stays on the channel: written once, it moves the next notes too,
  // each from its own pitch, until a note off (Furnace: silversurfer2's 023F,
  // organic_spring's OFFs). A DMF's arpeggio steps every second tick, and a
  // note's own tick sounds the note (dead_feelings, organic_spring).
  const t = await parseDmf(dacDmf());
  const none = { note: null, vol: -1, ins: -1, fx: [] };
  const rows = (...r) => new Map([[0, r]]);
  t.channels[0].patterns = rows({ note: 44 - 12, vol: -1, ins: 0, fx: [[0x02, 0x10]] }, { note: 46 - 12, vol: -1, ins: 0, fx: [] }, { note: "off", vol: -1, ins: -1, fx: [] }, { note: 48 - 12, vol: -1, ins: 0, fx: [] });
  t.channels[1].patterns = rows({ note: 48 - 12, vol: -1, ins: 0, fx: [[0x00, 0x37]] }, none, none, none);
  t.channels[5].patterns = rows(none, none, none, none);
  t.samples = [];
  assert.equal(t.arpSpeed, 2, "a DMF's arpeggio a step every second tick");
  const a = analyzeTracker(t);
  const { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), phrases: false, fileName: "run.dmf" }, a);
  assert.deepEqual(bad(source), [], `compiles clean:\n${source}`);
  // (The track's body: its head line restates the first note's switches.)
  const fm1 = /#top [^\n]*/.exec(source.slice(source.indexOf("(fm1 ")))?.[0] ?? "";
  assert.match(fm1, /\bbend [^\n]*g\+ bend-2 a\+ _ \(macro :pitch none\) > c/, `the slide on G#2 and on A#2 after it, C3 after the OFF still:\n${source}`);
  assert.match(source, /:semi\+ \[0 #sus 0 0 3 3 7 7\]/, `the arpeggio's first frame the note, then two frames a step:\n${source}`);
}
{
  // A Genesis module's channels keep their places (Furnace's: SQ2 is sqr2,
  // FM2 fm2, with FM1 and SQ1 empty). The SN's volume macro adds its steps
  // to the column's (a DMF: 9 + 7 - 15, 2 dB a step under :vel 9). A note
  // at volume 0 fades in with the column after it. 12xx-16xx are the
  // operators' words, until another instrument. A volume slide down
  // through 0 is a note off, and the next note plays at the column's top
  // (legacyVolumeSlides). A custom rate's text is NUL-padded.
  assert.equal((await parseDmf(dacDmf("56\0"))).hz, 56, "a custom rate of two digits");
  const t = await parseDmf(dacDmf());
  const none = { note: null, vol: -1, ins: -1, fx: [] };
  const rows = (...r) => new Map([[0, r]]);
  t.instruments.push({ name: "lead", kind: "std", vol: { values: [7], loop: null }, arp: { values: [], loop: null, fixed: null }, wave: { values: [], loop: null }, duty: { values: [], loop: null } });
  const lead = t.instruments.length - 1;
  for (let c = 0; c < 10; c++) t.channels[c].patterns = rows(none, none, none, none);
  t.channels[1].patterns = rows({ note: 48 - 12, vol: 0, ins: 0, fx: [[0x15, 23], [0x16, 0x12]] }, { ...none, vol: 96 }, none, { note: 50 - 12, vol: -1, ins: -1, fx: [] });
  // (FM3: a note that stays at 0 is a rest; the same voice as another
  // instrument ends the effects, so the voice is stated again.)
  t.instruments.push({ ...t.instruments[0] });
  t.channels[2].patterns = rows({ note: 48 - 12, vol: -1, ins: 0, fx: [[0x15, 23], [0x16, 0x12]] }, { note: 55 - 12, vol: 0, ins: 0, fx: [[0x08, 0x10]] },
    { note: 50 - 12, vol: 127, ins: t.instruments.length - 1, fx: [[0x12, 40]] }, none);
  t.channels[7].patterns = rows({ note: 57 - 36, vol: 9, ins: lead, fx: [] }, none, none, none);
  t.channels[8].patterns = rows({ note: 57 - 36, vol: 15, ins: -1, fx: [[0x0a, 0x0f]] }, none, { note: 59 - 36, vol: -1, ins: -1, fx: [] }, none);
  t.samples = [];
  const a = analyzeTracker(t);
  const { dest } = defaultTrackerOptions(a, "md");
  assert.equal(dest[1], "fm2", "FM2 on fm2");
  assert.equal(dest[7], "sqr2", "SQ2 on sqr2");
  assert.equal(dest[8], "sqr3", "SQ3 on sqr3");
  const { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), phrases: false, fileName: "levels.dmf" }, a);
  assert.deepEqual(bad(source), [], `compiles clean:\n${source}`);
  const track = (h) => source.slice(source.indexOf(`(${h} `)).split("\n\n")[0];
  assert.match(track("fm2"), /:tl4 23 :ml1 2/, `15xx and 16xy as the operators' words:\n${source}`);
  assert.match(track("fm2"), /\(macro :vol \[\(linear 0\.\.0 :len \d+t\) \(linear \d+\.\.31/, `the note at volume 0 fades in at 96:\n${source}`);
  assert.match(track("fm3"), /#top [^\n]*\bc _ ins-fm-2 :tl1 40 :pan left d8/, `the note that stays at 0 a rest, its pan kept; another instrument without the effects before it:\n${source}`);
  assert.match(source, /\(macro :vol \[23\]\)/, `7 added to the column: 8 steps (16 dB) down, a :vol of 23:\n${source}`);
  assert.match(track("sqr3"), /:vel 15 [^\n]*b/, `the note after the slide at the column's top:\n${source}`);
}
{
  // The SN's noise as Furnace plays it: its mode starts on tone 3's period
  // (white3), a note that period — `:noise-rate`, the clock over 32 times
  // its pitch, above period 16 a period a step, and in a DMF 1 from A#7 up
  // — said again at each note where SQ3 plays too (its notes write the
  // same register). 20xy sets the mode, and in a fixed one the note's name
  // its rate (C# is 1). The noise's notes are not read: all c.
  const t = await parseDmf(dacDmf());
  const none = { note: null, vol: -1, ins: -1, fx: [] };
  const rows = (...r) => new Map([[0, r]]);
  for (let c = 0; c < 10; c++) t.channels[c].patterns = rows(none, none, none, none);
  const noiseRows = (third) => rows({ note: 60 - 36, vol: 15, ins: -1, fx: [] }, { note: 125 - 36, vol: -1, ins: -1, fx: [] },
    { note: third - 36, vol: -1, ins: -1, fx: [] }, { note: 61 - 36, vol: -1, ins: -1, fx: [[0x20, 0x01]] });
  t.channels[9].patterns = noiseRows(130);
  t.samples = [];
  const import1 = () => { const a = analyzeTracker(t); return trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), phrases: false, fileName: "noise.dmf" }, a); };
  const { source } = import1();
  assert.deepEqual(bad(source), [], `compiles clean:\n${source}`);
  const track = (src, h) => src.slice(src.indexOf(`(${h} `)).split("\n\n")[0];
  // (C4: 3579545 / 32 / 261.63 Hz = 428; 125: 16 − (125 − 117) = 8.)
  assert.match(track(source, "noise"), /#top [^\n]*:mode white3 :noise-rate 428 [^\n]*c :noise-rate 8 c :noise-rate 1 c :mode white1 c/, `white3 and each note's period, white1 at 2001 and C#:\n${source}`);
  assert.ok(!/\(sqr3 /.test(source), `no sqr3 track for the noise:\n${source}`);
  // A column of 0 under a note silences it and leaves it keyed: the column
  // after it brings it back (one long note gated by its volume).
  t.channels[0].patterns = rows({ note: 48 - 12, vol: 127, ins: 0, fx: [] }, { ...none, vol: 0 }, { ...none, vol: 127 }, none);
  assert.match(track(import1().source, "fm1"), /\(macro :vol \[\(wait \d+t\) \(linear 0\.\.0 :len \d+t\) \(linear 31\.\.31 :len \d+t\)\]\)[^\n]* c \|/, `one note through the column's 0 and back:\n${import1().source}`);
  // Two speeds a row each (DefleMask's): a row is timed by the row played
  // next, so one that jumps (0Dxx) takes the other speed.
  t.channels[0].patterns = rows({ note: 48 - 12, vol: -1, ins: 0, fx: [] }, none, { ...none, fx: [[0x0d, 0]] }, none);
  const speeds = t.speeds;
  t.speeds = [2, 5];
  assert.match(track(import1().source, "fm1"), /:shuffle \[2 5\] c8 ~ :shuffle \[5 2\] c16/, `rows 0 and 1 at 2 and 5, the row that jumps at 5:\n${import1().source}`);
  t.speeds = speeds;
  t.channels[0].patterns = rows(none, none, none, none);
  // An FM column in a DMF scales what the carrier has under its own TL
  // (Furnace's product): a carrier at 22 and a column of 104 are TL 42 —
  // 127 − ⌊105 × 104 / 127⌋ — 20 steps over the voice, :vel 7.5 (the
  // column alone would be 23 steps, 6.375).
  const fm0 = t.instruments[0];
  t.instruments.push({ ...fm0, name: "lead2", fm: { ...fm0.fm, alg: 2, ops: fm0.fm.ops.map((o, k) => ({ ...o, tl: [26, 22, 16, 22][k] })) } });
  t.channels[0].patterns = rows({ note: 48 - 12, vol: 104, ins: t.instruments.length - 1, fx: [] }, none, none, none);
  assert.match(track(import1().source, "fm1"), /:vel 7\.5 /, `the column over the carrier's TL:\n${import1().source}`);
  t.channels[0].patterns = rows(none, none, none, none);
  // An instrument's arpeggio macro steps the period under the note, its
  // duty macro the mode: the note's (macro :noise-rate … :mode …).
  t.instruments.push({ name: "drum", kind: "std", vol: { values: [], loop: null }, arp: { values: [0, -12], loop: null, fixed: null }, wave: { values: [], loop: null }, duty: { values: [3, 2], loop: null } });
  t.channels[9].patterns = rows({ note: 60 - 36, vol: 15, ins: t.instruments.length - 1, fx: [] }, none, none, none);
  assert.match(import1().source, /\(def env-drum \(macro none\) \(macro :noise-rate \[428 855\] :mode \[white3 periodic3\]\)\)/, `the drum's period and mode a step at a time:\n${import1().source}`);
  assert.deepEqual(bad(import1().source), [], `compiles clean:\n${import1().source}`);
  t.channels[9].patterns = noiseRows(125);
  assert.match(track(import1().source, "noise"), /c :noise-rate 8 c c :mode/, `the same period is said once:\n${import1().source}`);
  t.channels[8].patterns = rows(none, none, none, { note: 64 - 36, vol: 12, ins: -1, fx: [] });
  assert.match(track(import1().source, "noise"), /c :noise-rate 8 c :noise-rate 8 c/, `SQ3 playing, the rate at every note:\n${import1().source}`);
  t.channels[8].patterns = rows(none, none, none, none);
  // A slide on a note that follows tone 3 moves its period, a frame at a
  // time (Furnace's pitch, the period it gives): the note's
  // (macro :noise-rate …), and none on the next.
  t.channels[9].patterns = rows({ note: 100 - 36, vol: 15, ins: -1, fx: [[0x01, 0x04]] }, none, { note: 100 - 36, vol: -1, ins: -1, fx: [[0x01, 0]] }, none);
  {
    const { source, warnings } = import1();
    assert.deepEqual(bad(source), [], `compiles clean:\n${source}`);
    assert.match(source, /\(def noise-bend \(macro :noise-rate \[\d+( \d+)+\]\)\)/, `the slide's periods:\n${source}`);
    assert.match(track(source, "noise"), /noise-bend [^\n]*c[^\n]* \(macro :noise-rate none\) [^\n]*c/, `the next note without it:\n${source}`);
    assert.ok(!warnings.some((w) => /noise note is dropped/.test(w)), `nothing dropped:\n${warnings.join("\n")}`);
  }
  // A chip without easy noise (a Master System module; a .fur's
  // noEasyNoise) takes a high note's period from its pitch: 125 is 10.
  t.channels[9].patterns = noiseRows(125);
  t.snEasyNoise = false;
  assert.match(track(import1().source, "noise"), /c :noise-rate 10 c/, `125 at its pitch's period:\n${import1().source}`);
  delete t.snEasyNoise;
}
{
  // A note held over the loop point ties into it when the song's end holds
  // that pitch too (`(go top)` arrives with it sounding, as the first pass
  // does); another pitch at the end, and the loop strikes it again.
  const t = await parseDmf(dacDmf());
  const none = { note: null, vol: -1, ins: -1, fx: [] };
  const note = (m, fx = []) => ({ note: m - 12, vol: -1, ins: 0, fx });
  for (let c = 0; c < 10; c++) t.channels[c].patterns = new Map([[0, [none, none, none, none]], [1, [none, none, none, none]]]);
  t.orders = [t.orders[0].map(() => 0), t.orders[0].map(() => 1)];
  t.samples = [];
  const head = (end) => {
    t.channels[0].patterns = new Map([[0, [none, none, none, note(48)]], [1, [none, none, note(52), note(end, [[0x0b, 1]])]]]);
    const a = analyzeTracker(t), { source } = trackerToMmlisp(t, { ...defaultTrackerOptions(a, "md"), fileName: "loop.dmf" }, a);
    assert.deepEqual(bad(source), [], `compiles clean:\n${source}`);
    return source.slice(source.indexOf("(def fm1-p01")).split("\n").slice(0, 3).join("\n");
  };
  assert.match(head(48), /\n {2}~ c8 e c \|\)$/, `held over the loop into the same pitch at the end: tied:\n${head(48)}`);
  assert.match(head(55), /\n {2}c8 e g \|\)$/, `another pitch at the end: struck again:\n${head(55)}`);
}
console.log("Tracker import checks passed: a Genesis module's places, its levels (the SN's macro, a fade from 0, a note left at 0, the operators' TL, a slide through 0); the SN's noise mode and its period as :noise-rate, its macros; a column's 0 under a note, a jumping row's speed, an FM column over the carrier's TL; a note held over the loop point");
console.log("Tracker import checks passed: an AY module's envelope macros as :env steps, on 60 Hz frames; a DMF's slides on the Mega Drive's chips a tick at a time, a vibrato changed inside a note");
