#!/usr/bin/env node
// A score on another 4-operator FM machine (live/src/port/score-port.js), at the
// words' level:
//   - every md score (drv/tests) and every pc88 and x68k test score
//     (tools/tests) onto the other two compiles clean, and each track a
//     channel takes keeps its notes — the same ticks and pitches (a noise's
//     ticks, a sample track's ticks and samples), on the channel its row
//     names;
//   - an MDX (the fixture check-import-to-midi builds) read as x68k, onto md
//     and pc88, keeps every melodic note;
//   - the rules: the OPM's LFO frequency the OPN's nearest rate, fm8's noise
//     notes the noise, FM3's operator tracks free channels under
//     one-operator voices, the ROM rhythm presets/rx5's samples and back,
//     and what is dropped is said.
import assert from "node:assert/strict";
import { bankedEngineImage } from "../../live/src/driver/engine-banked-images.js";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileMMLisp } from "../../live/src/lang/mmlisp2ir.js";
import { canonicalTarget } from "../../live/src/lang/compile/keywords.js";
import { readImportSources } from "../../drv/tools/mmb-build.mjs";
import { pitchToMidi } from "../../live/src/ir/pitch.js";
import { midiPlan } from "../../live/src/midi/midi-plan.js";
import { TARGETS, PORT_TARGETS } from "../../live/src/machine/targets.js";
import { noteRangeOf } from "../../live/src/machine/note-ranges.js";
import { parseMdx, analyzeMdx, mdxToMmlisp } from "../../live/src/import/import-mdx.js";
import { importMucom, MUCOM_TARGETS } from "../../live/src/import/import-mucom.js";
import { IRPlayer } from "../../live/src/player/ir-player.js";
import { renderVgm } from "../../live/src/export/export-vgm.js";
import { parseVgm, analyzeVgm, defaultVgmOptions, vgmToMmlisp } from "../../live/src/import/import-vgm.js";
import { portScore, portRows, scoreTargetOf } from "../../live/src/port/score-port.js";
import { WAVEFORM_WORDS, waveformOf, carrierOctave, opnAs2op } from "../../live/src/port/voice-port.js";
import { shapeOf, envelopeOf } from "../../live/src/port/wave-port.js";
import { parse } from "../../live/src/lang/mmlisp-parser.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const compile = (src, file) => {
  const r = compileMMLisp(src, file, { imports: readImportSources(file, src) });
  const bad = r.diagnostics.filter((d) => d.severity === "error").map((d) => `${d.code} ${d.message}`);
  return { ir: r.ir, bad };
};

// A channel's notes as the MIDI export plays them out (the loops unrolled,
// the voice hoist's moves taken back): on and key, a noise's or a sample's on.
// A loop is unrolled up to the song's longest track, which a dropped track
// may have been: the notes are compared up to `until`, the shorter song's end.
function notesOf(ir, channel, kind, until = Infinity, keyed = kind !== "noise" && kind !== "sample") {
  return midiPlan(ir).tracks.filter((t) => t.name === channel)
    .flatMap((t) => t.notes.filter((n) => n.on < until).map((n) => (keyed ? `${n.on}:${n.key}` : `${n.on}`))).sort();
}

let scores = 0;
let tracks = 0;
function check(file, src, to) {
  const from = scoreTargetOf(src);
  const imports = readImportSources(file, src);
  const r = portScore(src, to, { imports });
  assert.ok(!r.error, `${file} → ${to}: ${r.error}`);
  const before = compile(src, file);
  if (before.bad.length) return r; // a score of the language's errors (a diagnostics test): not converted clean
  const after = compile(r.text, file);
  assert.deepEqual(after.bad, [], `${file} → ${to} compiles clean`);
  const { rows } = portRows(src, to, { imports });
  for (const row of rows) {
    const dest = r.map[row.key];
    if (dest === "drop" || row.key.endsWith("/noise")) continue;
    // A split track's notes are on two channels, its tone and its noise
    // half: together they keep its onsets.
    const noise = r.map[`${row.head}/noise`];
    if (noise) {
      const until = Math.min(midiPlan(before.ir).endTick, midiPlan(after.ir).endTick);
      if (noise === "drop") continue;
      const both = [...notesOf(after.ir, dest, "noise", until, false), ...notesOf(after.ir, noise, "noise", until, false)].sort();
      assert.deepEqual(both, notesOf(before.ir, row.head, "noise", until, false), `${file} → ${to}: ${row.head} on ${dest} and ${noise} keeps its onsets`);
      tracks++;
      continue;
    }
    const kind = TARGETS[from].partOf(row.head).kind;
    // A sample on the ROM rhythm plays its role's ROM sound; a role played
    // on a sample channel, its kit's sample: the names are the roles both ways.
    const until = Math.min(midiPlan(before.ir).endTick, midiPlan(after.ir).endTick);
    // A voice across the FM families is a role's or a waveform's, whose
    // `:key` sounds it in its own register: the onsets are what is kept.
    // (And a voice onto a stand-in — a wave, a square, another family's or
    // another ROM's voice — is written at its sounding octave: octaveFor.)
    const rom = (t, h) => TARGETS[t].partOf(h)?.romNames ? TARGETS[t].partOf(h).rom ?? "opll" : null;
    const keyed = kind !== "noise" && kind !== "sample" && !(kind === "fm" && (TARGETS[to].partOf(dest).kind !== "fm" || rom(from, row.head) !== rom(to, dest)));
    // A note under the destination's lowest (the SN76489's A2) is written up
    // by octaves to it.
    const lowest = noteRangeOf(TARGETS[to], dest)?.[0];
    const lift = (x) => { const [on, key] = x.split(":"); return key != null && lowest != null && +key < lowest ? `${on}:${+key + 12 * Math.ceil((lowest - key) / 12)}` : x; };
    const was = notesOf(before.ir, row.head, kind, until, keyed).map(lift).sort();
    const now = notesOf(after.ir, dest, kind, until, keyed);
    // A channel the source machine shared between parts (the PC Engine's
    // wave5, noise5, pcm5) played only one of them where they met: on
    // channels of their own every note sounds — the source's among them.
    const sharedAtSource = rows.some((x) => x.head !== row.head && TARGETS[from].voiceKey(x.head) === TARGETS[from].voiceKey(row.head) && TARGETS[from].partOf(x.head) !== TARGETS[from].partOf(row.head));
    // Sample rows layered on one channel (:prio, the PC Engine's one DDA
    // stream), noise rows on one noise: a lower layer's notes give way to a
    // higher's (language.md §1), so the channel is held to sound, its
    // layers' order by the rules below.
    const layers = kind === "sample" || kind === "noise" ? rows.filter((x) => x.to === dest) : [];
    if (layers.length > 1) {
      assert.ok(now.length > 0, `${file} → ${to}: ${dest}, ${layers.map((x) => x.head).join(" + ")}'s layers, plays`);
    } else if (sharedAtSource) assert.ok(was.every((x) => now.includes(x)), `${file} → ${to}: ${row.head} on ${dest} keeps every note it played`);
    else assert.deepEqual(now, was, `${file} → ${to}: ${row.head} on ${dest} keeps its notes`);
    tracks++;
  }
  scores++;
  return r;
}

const dir = (d) => readdirSync(join(repo, d)).filter((f) => f.endsWith(".mmlisp")).map((f) => join(repo, d, f));
const files = [...dir("drv/tests"), ...["pc88", "x68k", "msx", "pce", "fc", "gb"].flatMap((t) => dir(`tools/tests/${t}`))];
for (const file of files) {
  const src = readFileSync(file, "utf8");
  for (const to of PORT_TARGETS) if (to !== scoreTargetOf(src)) check(file, src, to);
}

// ── An MDX: read as x68k, then onto md and pc88 ──
{
  const be16 = (n) => [(n >> 8) & 255, n & 255];
  const buildMdx = ({ title, pdx, tracks, voices }) => {
    const head = [...Buffer.from(title, "latin1"), 0x0d, 0x0a, 0x1a, ...Buffer.from(pdx, "latin1"), 0];
    const table = 2 + tracks.length * 2;
    const body = [], offs = [];
    for (const tr of tracks) { offs.push(table + body.length); body.push(...tr); }
    const voiceAt = table + body.length;
    for (const v of voices) {
      body.push(v.num, (v.fb << 3) | v.con, 15);
      for (const f of [(o) => (o.dt << 4) | o.mul, (o) => o.tl, (o) => (o.ks << 6) | o.ar, (o) => (o.am << 7) | o.dr,
        (o) => (o.dt2 << 6) | o.sr, (o) => (o.sl << 4) | o.rr]) for (const o of v.ops) body.push(f(o));
    }
    return new Uint8Array([...head, ...be16(voiceAt), ...offs.flatMap(be16), ...body]);
  };
  const op = (o = {}) => ({ dt: 0, mul: 1, tl: 30, ks: 0, ar: 31, am: 0, dr: 10, dt2: 0, sr: 0, sl: 5, rr: 7, ...o });
  const N = (midi, clocks) => [0x80 + midi - 15, clocks - 1];
  const END = [0xf1, 0, 0];
  const A = [0xff, 200, 0xfd, 1, ...[60, 64, 67, 72, 67, 64].flatMap((k) => N(k, 24)), ...END];
  const B = [0xfd, 1, ...[36, 36, 43, 43, 41, 41].flatMap((k) => N(k, 24)), ...END];
  const G = [0xfd, 1, ...[72, 76, 79, 76].flatMap((k) => N(k, 36)), ...END]; // fm7: past the OPN's six
  const H = [0xfd, 2, ...[48, 55].flatMap((k) => N(k, 72)), ...END]; // fm8, on the DT2 voice
  const tracks = [A, B, END, END, END, END, G, H, END];
  const voices = [
    { num: 1, con: 4, fb: 5, ops: [op(), op({ tl: 0 }), op({ tl: 20 }), op({ tl: 0 })] },
    { num: 2, con: 7, fb: 0, ops: [op({ dt2: 1 }), op({ tl: 10 }), op({ tl: 10, dt2: 2 }), op({ tl: 10 })] },
  ];
  const mdx = parseMdx(buildMdx({ title: "MDX song", pdx: "", tracks, voices }));
  const chip = mdxToMmlisp(mdx, { structure: true, fileName: "t.mdx" }, analyzeMdx(mdx));
  const file = join(repo, "tools/tests/t.mmlisp");
  const melodic = (ir) => ir.tracks.filter((t) => /^(fm|sqr)/.test(t.channel))
    .map((t) => t.events.filter((e) => e.cmd === "NOTE_ON").map((e) => `${e.tick}:${Math.round(pitchToMidi(e.args.pitch))}`).join(","))
    .filter(Boolean).sort();
  const was = melodic(compile(chip.source, file).ir);
  assert.equal(was.length, 4, "the MDX: four melodic parts");
  for (const to of ["md", "pc88"]) {
    const r = portScore(chip.source, to);
    assert.ok(!r.error, r.error);
    const out = compile(r.text, file);
    assert.deepEqual(out.bad, [], `MDX → ${to} compiles clean`);
    assert.deepEqual(melodic(out.ir), was, `MDX → ${to}: every melodic note kept`);
    assert.match(r.text, /^; Converted from :target x68k\n/, "says where it came from");
    assert.ok(r.said.some((s) => /'voice-02' plays without :dt2-1 :dt2-2/.test(s)), `MDX → ${to}: DT2 said`);
    assert.deepEqual([r.map.fm7, r.map.fm8], ["fm3", "fm4"], "fm7 and fm8, past the OPN's six, on the FM channels the song leaves free");
  }
  // The log calls a part by the song's name for it.
  const named = portScore(chip.source, "md", { rows: { fm7: "drop" }, names: { fm7: "FM G" } });
  assert.ok(named.said.includes("FM G (4 notes) is not converted"), named.said.join("\n"));
}

// ── The rules ──
const port = (src, to, rows, options) => {
  const file = join(repo, "tools/tests/t.mmlisp");
  const r = portScore(src, to, { rows, options, imports: readImportSources(file, src) });
  assert.ok(!r.error, r.error);
  assert.deepEqual(compile(r.text, join(repo, "tools/tests/t.mmlisp")).bad, [], `compiles clean:\n${r.text}`);
  return r;
};
{
  // The OPM's LFO: 200 is 5.72 Hz, the OPN's rate 2 (5.56 Hz); its depth and wave go.
  const r = port("(def-score :target x68k)\n(fm1 :lfo-freq 200 :lfo-pmd 40 :lfo-wave triangle :len 4 c)", "md");
  assert.match(r.text, /\(fm1 :lfo-rate 2 :len 4 c\)/);
  assert.ok(r.said.some((s) => /:lfo-pmd/.test(s)) && r.said.some((s) => /:lfo-wave/.test(s)));
}
{
  // `:voice`: a name converts as the name written bare; a vector stays one
  // where each name stays or becomes one name, and is taken out, said, with
  // its first name playing, where a name reads as more than a name.
  const fm = "(def-fm kik init-fm :tl1 20)\n(def-fm hat init-fm :tl1 40)\n";
  assert.match(port(fm + "(fm1 :len 8 :voice [kik hat] c c)", "x68k").text, /\(fm1 :len 8 :voice \[kik hat\] c c\)/);
  assert.match(port(fm + "(fm1 :len 8 :voice [kik hat] c c)", "msx").text, /\(fm1 :len 8 :voice \[\S+ \S+\] c c\)/);
  const gb = port(fm + "(fm1 :len 8 :voice [kik hat] c c)", "gb");
  assert.ok(!/:voice/.test(gb.text) && /kik-env c c\)/.test(gb.text), gb.text);
  assert.ok(gb.said.some((s) => /^:voice \[kik hat\] on fm1: .*taken out — kik plays/.test(s)), gb.said.join("\n"));
  assert.equal(port(fm + "(fm1 :len 8 :voice kik c c)", "gb").text.match(/^\(wave.*$/m)[0],
    port(fm + "(fm1 :len 8 kik c c)", "gb").text.match(/^\(wave.*$/m)[0], "a name as a word is the name written bare");
}
{
  // fm8's noise notes the noise, its tone notes fm8's row's channel; the
  // rate the nearest white noise.
  const r = port(readFileSync(join(repo, "tools/tests/x68k/fm8-noise.mmlisp"), "utf8"), "md");
  assert.match(r.text, /\(noise :mode white1 :len 16 c c c c c c :mode white0 c c\n\s+:oct 5 :len 4 _ \|\)/);
  assert.match(r.text, /\(fm2 hat :len 16 _ _ _ _ _ _ _ _\n\s+:oct 5 :len 4 c \|\)/);
  const pc = port(readFileSync(join(repo, "tools/tests/x68k/fm8-noise.mmlisp"), "utf8"), "pc88");
  assert.match(pc.text, /\(noise :noise-rate 17 :len 16/, "the SSG's noise rate is the OPM's");
}
{
  // FM3's operators onto x68k: a channel each, under a one-operator voice.
  const r = port(readFileSync(join(repo, "drv/tests/m3-fm3op.mmlisp"), "utf8"), "x68k");
  assert.match(r.text, /\(def-fm kit-op2 kit :alg 7 :tl1 127 :tl3 127 :tl4 127\)/);
  assert.match(r.text, /\(fm3 :tempo 120 kit-op1 /, "the patch's tempo and voice on the first");
  assert.deepEqual([r.map["fm3-1"], r.map["fm3-2"], r.map["fm3-3"], r.map["fm3-4"]], ["fm3", "fm7", "fm8", "fm1"]);
}
{
  // md's squares onto x68k: free FM channels under the square stand-in,
  // after the noise has fm8; the noise's white noise a rate.
  const r = port("(def-fm lead init-fm)\n(fm1 lead :len 4 c)\n(sqr1 :len 4 e)\n(noise :mode white1 :len 8 c c)", "x68k");
  assert.match(r.text, /\(import "presets\/waveforms\/set\.mmlisp"\)/);
  assert.match(r.text, /\(fm7 wave-square :len 4 e\)/);
  assert.match(r.text, /\(noise :noise-rate 18 :len 8 c c\)/);
  // …and onto pc88 the noise is sqr3: md's sqr3 cannot sit beside it.
  const p = port("(fm1 :len 4 c)\n(sqr3 :len 4 e)\n(noise :len 8 c c)", "pc88");
  assert.equal(p.map.noise, "noise");
  assert.equal(p.map.sqr3, "sqr1");
  assert.ok(portScore("(sqr3 :len 4 e)\n(noise :len 8 c c)", "pc88", { rows: { sqr3: "sqr3" } }).error, "two of md's voices on pc88's one");
}
{
  // The ROM rhythm onto md: presets/rx5's samples under the roles' names,
  // its pan dropped; back onto pc88, a track of roles is the rhythm again.
  const r = port(readFileSync(join(repo, "tools/tests/pc88/rhythm.mmlisp"), "utf8"), "md");
  assert.match(r.text, /\(import "presets\/rx5\/set\.mmlisp"\)/);
  assert.match(r.text, /:pcm-voices 3/);
  // Past md's three channels nothing goes: the kick and the snare keep a
  // channel each, the rest share the third as :prio layers, the hats last
  // and a row's own layers (rhythm4's tom and rim) each their own number.
  assert.ok(!r.said.some((s) => /is not converted/.test(s)), r.said.join("\n"));
  assert.match(r.text, /\(pcm1 :tempo 132 :len 4 kick /);
  assert.match(r.text, /\(pcm2 :len 2 _ snare c \|\)/);
  const third = [...r.text.matchAll(/^\(pcm3 :prio (\d+) [^\n]*?(hat|tom4|rim)/gm)].map((m) => [m[2], Number(m[1])]);
  assert.deepEqual(third, [["hat", 3], ["tom4", 1], ["rim", 2]], r.text);
  const back = port(r.text, "pc88");
  assert.deepEqual([back.map.pcm1, back.map.pcm2, back.map.pcm3], ["rhythm1", "rhythm2", "rhythm3"]);
}
{
  // The ADPCM-B loops a sample's whole range: the loop is made the range.
  const r = port("(def-pcm pad :file \"pad.wav\" :loop-start 9ms :loop-end 36ms)\n(pcm1 :mode loop pad :len 2 c)", "pc88");
  assert.match(r.text, /\(def-pcm pad :file "pad\.wav" :pcm-start 9ms :pcm-end 36ms\)/);
}
{
  // A sound effect is the Mega Drive driver's.
  const r = port("(def-se jump (fm1 :len 16 c e g))\n(fm1 :len 4 c)", "x68k");
  assert.doesNotMatch(r.text, /def-se/);
  assert.ok(r.said.some((s) => /def-se jump/.test(s)));
}

// ── Across the FM families and the PSGs (voice-port.js) ──
{
  // presets/waveforms' four as voice-port holds them.
  const set = new Map(parse(readFileSync(join(repo, "presets/waveforms/set.mmlisp"), "utf8"))
    .filter((n) => n.items?.[0]?.value === "def-fm").map((n) => {
      const w = new Map();
      for (let i = 2; i + 1 < n.items.length; i += 2) w.set(canonicalTarget(n.items[i].value), Number(n.items[i + 1].value));
      return [n.items[1].value, w];
    }));
  for (const [name, words] of WAVEFORM_WORDS)
    for (const [w, v] of words) assert.equal(set.get(name)?.get(w), v, `voice-port's ${name} ${w} is presets/waveforms'`);
  for (const name of WAVEFORM_WORDS.keys()) assert.equal(waveformOf(WAVEFORM_WORDS.get(name)), name, `${name} reads as itself`);

  // 4-op onto the FM-PAC: a role its ROM voice, a gm-* its role's, any other
  // voice its waveform's ROM voice; a 4-op def under a ROM name goes.
  const md = `(def-fm lead init-fm :alg 4 :fb 5 :tl1 20 :ml1 2 :tl2 0 :tl3 30 :tl4 0)
(def-fm organ init-fm :alg 7 :tl1 10)
(import "presets/gm/set.mmlisp")
(fm1 lead :len 4 c e :tl1 30 g)
(fm2 organ :len 4 c)
(fm3 gm-piano :len 4 c)`;
  const r = port(md, "msx");
  assert.match(r.text, /\(def-fm lead init-fm :fb 5 :tl1 \d+ :ar1 \d+ .*:eg1 \d\n  :ar2 /, "the score's own voice stays, read as two operators, on init-fm (its :ws / :ksl / :vib set, none carried from a ROM voice before it)");
  assert.match(r.text, /\(fm1 lead :len 4 c e g\)/, "its op words gone");
  assert.match(r.text, /\(fm2 organ /);
  assert.doesNotMatch(r.text, /def-fm organ/, "the 4-op def that hid the ROM's organ goes");
  // The FM-PAC has one user voice for all its channels: the own voice that
  // plays the most notes keeps it; the others play the ROM's, their defs gone.
  const two4 = port(`(def-fm lead init-fm :alg 4 :fb 5 :tl1 20 :ml1 2 :tl2 0 :tl3 30 :tl4 0)
(def-fm bass init-fm :alg 0 :fb 6 :tl1 30 :tl2 20 :tl3 20 :tl4 0)
(def-fm spare init-fm :alg 7)
(fm1 lead :len 8 c d e f g a b > c)
(fm2 bass :len 4 c g)
(fm3 bass :len 4 e)`, "msx");
  assert.match(two4.text, /\(def-fm lead init-fm :fb 5 /, "the busier voice is the user voice, as two operators");
  assert.doesNotMatch(two4.text, /def-fm bass/, "the other's def goes");
  assert.match(two4.text, /\(fm2 (?!bass)[\w-]+ :len 4 c g\)/, "the other plays a ROM voice");
  // A ROM voice sounds at its own carrier's multiple: a voice an octave up
  // on FM (its carrier :ml 2) is written up an octave on its stand-in, and
  // back down where the track turns to a voice that is not.
  const up = port(`(def-fm lead init-fm :alg 4 :fb 5 :tl1 20 :tl2 0 :tl3 30 :tl4 0)
(def-fm high init-fm :alg 7 :ml1 2 :ml2 2 :ml3 2 :ml4 2)
(fm1 lead :len 8 c d e f g a b > c)
(fm2 high :len 4 c d lead e f)`, "msx");
  assert.match(up.text, /\(fm2 [\w-]+ :oct\+ 1 :len 4 c d lead :oct\+ -1 e f\)/, `the stand-in written up an octave:\n${up.text}`);
  assert.ok(up.said.some((w) => /'high' sounds \+12 semitones off its stand-in \(its carrier's :ml 2: \+12; its stand-in 0\); on fm2 its notes are written 1 octave up/.test(w)), up.said.join("\n"));
  // Every stand-in keeps the pitch the voice sounds at: the octave its tone
  // repeats at (soundingMultiple: its carriers' and its heard modulators'
  // multiples, a modulator at ML 0 an octave down) and its :key, against
  // the stand-in's (soundOf) — a role's too. The FM-PAC's acoustic bass
  // (ML 1 over ML 1) onto fm-roles' (ML 1 under ML 0 modulators, :key 72)
  // sounds where it did: written as it is, not an octave down.
  const roles = port(`(import "presets/fm-roles/set.mmlisp")\n(fm1 synth-bass :oct 2 :len 4 c g)\n(fm2 piano :len 4 c e)`, "msx");
  assert.match(roles.text, /\(fm1 synth-bass :oct 2 :len 4 c g\)/, roles.text);
  assert.match(roles.text, /\(fm2 piano :len 4 c e\)/, "a role that sounds as written moves none");
  const romBack = port("(def-score :target msx)\n(fm1 acoustic-bass :oct 2 :len 4 c g)", "md");
  assert.match(romBack.text, /\(fm1 acoustic-bass :oct 2 :len 4 c g\)/, `the FM-PAC's acoustic bass where it sounded:\n${romBack.text}`);
  const { soundingMultiple } = await import("../../live/src/port/voice-port.js");
  assert.equal(soundingMultiple(new Map([["FM_ALG", 7], ["FM_ML1", 1], ["FM_ML2", 1], ["FM_ML3", 1], ["FM_ML4", 1]])), 1);
  assert.equal(soundingMultiple(new Map([["FM_ALG", 4], ["FM_ML1", 0], ["FM_TL1", 30], ["FM_ML2", 1], ["FM_ML3", 0], ["FM_TL3", 127], ["FM_ML4", 1]])), 0, "a heard modulator at ML 0: an octave down");
  assert.equal(soundingMultiple(new Map([["FM_ALG", 4], ["FM_ML1", 0], ["FM_TL1", 100], ["FM_ML2", 1], ["FM_ML3", 0], ["FM_TL3", 100], ["FM_ML4", 1]])), 1, "a quiet one is not heard in it");
  // A :key the conversion's def keeps; one past the octaves is said.
  const keyed = port("(def-fm low init-fm :alg 7 :key 48)\n(def-fm tom init-fm :alg 7 :key 62)\n(fm1 low :len 4 c e)\n(fm2 tom :len 4 c)", "msx");
  assert.match(keyed.text, /\(def-fm low init-fm :key 48 /, "the user voice keeps its :key");
  assert.match(keyed.text, /\(fm1 low :len 4 c e\)/);
  assert.ok(keyed.said.some((w) => /'tom' sounds \+2 semitones off its stand-in .*the 2 semitones past the octaves are not kept/.test(w)), keyed.said.join("\n"));
  // An operator track sounds at its own operator's multiple; its :oct
  // writes move with it.
  const kit = "(def-fm kit :alg 7 :ml1 4 :ml2 1 :ml3 1 :ml4 1 :tl1 0 :tl2 0 :tl3 0 :tl4 0)\n(fm3 :oct 4 kit)";
  const ops = port(`${kit}\n(fm3-1 :oct 5 :len 4 c e)\n(fm3-2 :len 4 e _ c e)`, "msx");
  assert.match(ops.text, /\(fm3 flute :oct\+ 2 :oct 7 :len 4 c e\)/, `operator 1 (:ml 4) two up, its :oct with it:\n${ops.text}`);
  assert.match(ops.text, /\(fm\d flute :len 4 e _ c e\)/, "operator 2 (:ml 1) as written");
  // The stand-in's own :key counts toward the range: fm-roles' guitar
  // (:key 72) moves a note at :oct 9 past it, so the track goes down.
  const high = port("(def-score :target msx)\n(fm1 :oct 9 guitar :len 4 c g)", "md");
  assert.match(high.text, /\(fm1 :oct 9 guitar :oct\+ -1 /, high.text);
  assert.ok(high.said.some((w) => /'guitar' .*1 octave down, to stay within MIDI 0\.\.127/.test(w)), high.said.join("\n"));
  assert.match(port("(def-fm low init-fm :alg 7 :key 48)\n(fm1 low :len 4 c e)", "gb").text, /\(wave sine low-env :oct\+ -1 /, "a :key 48 voice onto a wave: an octave down");
  assert.match(port("(def-score :target msx)\n(def-fm reed :fb 3 :tl1 30 :ar1 15 :ar2 12 :eg2 1)\n(def-fm deep reed :key 48)\n(fm1 deep :len 4 c)", "md").text, /\(def-fm deep :key 48 /, "an OPLL voice read as 4-op keeps its :key");
  // A channel coming to the user voice from a ROM voice carries none of the
  // ROM's registers: the user voice is one on every channel (no W_TARGET).
  const fromRom = port(`(def-fm lead init-fm :alg 4 :fb 5 :tl1 20 :ml1 2 :tl2 0 :tl3 30 :tl4 0)
(def-fm organ init-fm :alg 7 :tl1 10)
(fm1 organ :len 4 c d lead e f g a b > c)
(fm2 lead :len 4 _ _ c d e f g a)`, "msx");
  const fromRomDiag = compileMMLisp(fromRom.text, join(repo, "tools/tests/t.mmlisp"), { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), fromRom.text) }).diagnostics;
  assert.deepEqual(fromRomDiag.filter((d) => d.code === "W_TARGET").map((d) => d.message), [], `one user voice:\n${fromRom.text}`);
  assert.doesNotMatch(two4.text, /def-fm spare/, "a 4-op def no track names cannot play on the OPLL: it goes");
  // The converted score holds what it plays: a def nothing names goes, and
  // then what only it named; one a track plays stays.
  const kept = port(`(def env-a (macro :vel+ [0 -1]))
(def env-b (macro :vel+ [0 -2]))
(def-fm spare init-fm :alg 7)
(def-fm lead init-fm :alg 4 :tl1 20)
(def-fm uses-env lead)
(fm1 lead env-a :len 4 c)`, "x68k");
  assert.doesNotMatch(kept.text, /spare|env-b|uses-env/, `the unnamed go:\n${kept.text}`);
  assert.match(kept.text, /\(def-fm lead /);
  assert.match(kept.text, /\(def env-a /);
  assert.ok(kept.said.some((w) => /taken out: env-b spare uses-env/.test(w)), kept.said.join("\n"));
  assert.doesNotMatch(port("(def-fm spare init-fm :alg 7)\n(fm1 :len 4 c)", "pce").text, /def-fm/, "with no FM it goes");
  assert.ok(two4.said.some((w) => /one user voice: 'lead' \(8 notes\)/.test(w)), "the choice is said");
  // A 4-op voice's modulators and carrier chosen: alg 4's op3 → op4 chain
  // when op4 is the louder carrier; the detune and the other pair said.
  const two = opnAs2op("v", new Map([["FM_ALG", 4], ["FM_TL2", 10], ["FM_TL4", 0], ["FM_TL3", 40], ["FM_TL1", 20], ["FM_ML3", 3], ["FM_DT1", 1], ["FM_SR4", 6], ["FM_RR4", 9]]));
  assert.match(two.text, /:tl1 20 .*:ml1 3 .*\n  :ar2 .*:rr2 3 .*:eg2 0/);
  assert.deepEqual(two.without, ["operators 1, 2", "the detune"]);
  assert.match(r.text, /\(fm3 piano :len 4 c\)/, "gm-piano is the piano");
  // …and back: the ROM voices are presets/fm-roles' under the same names.
  const back = port(r.text, "md");
  assert.match(back.text, /\(import "presets\/fm-roles\/set\.mmlisp"\)/);
  assert.match(back.text, /\(fm2 organ /);
  // The VRC7's own ROM names are their roles on 4-op.
  const vrc7 = port("(def-score :target fc)\n(vrc7-fm1 wurly :len 4 c e)", "md", { "vrc7-fm1": "fm1" });
  assert.match(vrc7.text, /\(fm1 piano :len 4 c e\)/);
  // An FM-PAC user voice onto 4-op: the same voice, read as 4-op.
  const user = port("(def-score :target msx)\n(def-fm reed :fb 3 :tl1 30 :ar1 15 :ml1 2 :ar2 12 :eg2 1 :ws1 1)\n(fm1 reed :len 4 c)", "x68k");
  assert.match(user.text, /\(def-fm reed :alg 4 :fb 3\n\s+:ar1 30 /);
  assert.match(user.text, /:tl3 127 .*\n.*:tl4 127/s);
  assert.ok(user.said.some((x) => /'reed' plays without :ws/.test(x)), "the rectified sine said");
}
{
  // The noise by Hz: md's white1 (6991 Hz) on the 2A03 is the pitch nearest
  // it, and back the mode nearest the pitch's rate.
  const fc = port("(noise :len 8 :mode white1 c c :mode periodic0 c)", "fc");
  assert.match(fc.text, /\(noise :len 8 :mode white :oct \d [a-g]\+? [a-g]\+? :mode periodic :oct \d [a-g]\+?\)/);
  const md = port(fc.text, "md");
  assert.match(md.text, /\(noise :len 8 :mode white1 [a-g]\+? [a-g]\+? :mode periodic0 [a-g]\+?\)/, "and back: the same modes (the SN76489's noise has no pitch)");
  // A pitched noise's phrase that starts at its :oct and climbs with `>`:
  // on a noise the mode carries, the octave means nothing and goes with its
  // `>`, so a loop's passes do not climb past MIDI 127.
  const climb = port("(def-score :target fc)\n(def ph :oct 2 c > c > c)\n(noise :len 8 (x 12 ph))", "md");
  assert.deepEqual(compileMMLisp(climb.text, join(repo, "tools/tests/t.mmlisp"), { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), climb.text) }).diagnostics.filter((d) => d.severity === "error").map((d) => d.code), [], "a climbing noise phrase stays in range");
  assert.equal(md.text.match(/^; Converted from/gm).length, 1, "a second conversion's line replaces the first's");
  // The SSG's rate on the Game Boy, its pitch.
  const gb = port("(def-score :target pc88)\n(noise :noise-rate 4 :len 8 c c)", "gb");
  assert.match(gb.text, /\(noise :len 8 :mode white :oct \d [a-g]\+? [a-g]\+?\)/);
}
{
  // The FM-PAC's vibrato and tremolo on 4-op: the channel's :fms / :ams, the
  // song's LFO on once.
  const r = port("(def-score :target msx)\n(def-fm reed :fb 3 :tl1 30 :ar1 15 :ar2 12 :eg2 1 :vib2 1 :am2 1)\n(fm1 reed :len 4 c :vib1 0 d (macro :vib2 [1 0]) e)", "md");
  assert.match(r.text, /\(def-fm reed :alg 4 :fb 3 :ams 2 :fms 4\n/);
  assert.match(r.text, /\(fm1 :lfo-rate 4 reed :len 4 c :fms 0 d \(macro :fms \[4 0\]\) e\)/);
}
{
  // An SSG square's noise notes (a PSG drum) onto a machine whose squares
  // have no noise: the noise's row, the tone notes rests there; the tempo
  // with the tone half. On the PC-8801's SSG it stays as written.
  const src = "(def-score :target msx)\n(sqr2 :tempo 140 :noise-rate 8 :len 8 :mode tone c :mode noise c c :mode both c :mode tone e)";
  const md = port(src, "md");
  assert.match(md.text, /\(sqr2 :tempo 140 :len 8 c _ _ _ e\)\n\(noise :mode white0 :len 8 _ c c c _\)/);
  const gb = port(src, "gb", { sqr2: "drop" });
  assert.match(gb.text, /\(noise :tempo 140 :len 8 _ :mode white :oct \d [a-g]\+? [a-g]\+? [a-g]\+? _\)/, "the tone half dropped: the tempo with the noise");
  assert.equal(portRows(src, "pc88").rows.length, 1, "pc88's SSG plays its modes");
  // The split's noise rate is its noise half's: onto a machine with a
  // song-wide rate of its own (the OPM's) the tone half writes none, so the
  // two halves do not race; with the noise half dropped the tone half keeps it.
  const file = join(repo, "tools/tests/t.mmlisp");
  const x68k = port(src, "x68k");
  const race = compileMMLisp(x68k.text, file, { imports: readImportSources(file, x68k.text) }).diagnostics.filter((d) => d.code === "W_SONG_WRITE_RACE");
  assert.deepEqual(race.map((d) => d.message), [], x68k.text);
  const toneHalf = x68k.text.split("\n").find((l) => /^\(fm\d/.test(l) && /:tempo 140/.test(l));
  assert.ok(toneHalf, x68k.text);
  assert.doesNotMatch(toneHalf, /:noise-rate/, x68k.text);
  assert.match(port(src, "x68k", { "sqr2/noise": "drop" }).text, /\(fm\d[^\n]*:noise-rate/, "the noise half dropped: the tone half keeps the rate");
  // Between the SSGs a mixer macro with its loop mark, and an envelope
  // macro beside it, stay as written.
  const buzz = "(def buzz (macro :mode [#sus noise tone tone] :env [#sus none 12 12]))\n(sqr2 buzz :env-rate note :oct 2 c4 c)";
  for (const [from, to] of [["msx", "pc88"], ["pc88", "msx"]]) {
    const r = port(`(def-score :target ${from})\n${buzz}`, to);
    assert.match(r.text, /:mode \[#sus noise tone tone\] :env \[#sus none 12 12\]/, `${from} onto ${to}:\n${r.text}`);
    assert.ok(!r.said.some((x) => /:mode/.test(x)), r.said.join("\n"));
  }
  // A :mode number is its source chip's value: read as the symbol it is
  // there (md's 5 is white1, pc88's 1 noise), then converted as one.
  assert.match(port("(noise :len 4 :mode 0 c)\n(sqr1 c)", "fc").text, /\(noise :len 4 :mode periodic /);
  assert.match(port("(def-score :target pc88)\n(sqr1 :mode 1 c :mode [0 2] c)", "msx").text, /\(sqr1 :mode noise c :mode \[tone both\] c\)/);
}
{
  // A machine short of channels keeps the parts with the most notes.
  const r = port("(fm1 :len 8 c d e f g a b c)\n(fm2 :len 2 c c)\n(sqr1 :len 4 c e g e)\n(sqr2 :len 1 c)", "gb");
  // (gb's three: a square is no timbre of its own to keep, so the FM rows
  // count notes with the squares — sqr2's one note goes.)
  assert.deepEqual([r.map.fm1, r.map.fm2, r.map.sqr1, r.map.sqr2], ["wave", "sqr2", "sqr1", "drop"]);
  // A wave keeps its kind's channel before a busier FM row.
  const w = port("(def-score :target msx)\n(wave1 :len 4 c e)\n(fm1 :len 8 c d e f g a b c)\n(fm2 :len 8 c d e f g a b c)\n(fm3 :len 8 c d e f)", "gb");
  assert.deepEqual([w.map.wave1, w.map.fm3], ["wave", "drop"], "the SCC's wave keeps gb's wave before notes count");
  // ... but not where the bass takes that channel: the FDS's few notes go
  // before a busier square.
  const b = portRows("(def-score :target fc)\n(def-wave saw :wave (saw 0..63))\n(sqr1 :oct 5 :len 8 c d e f g a b > c)\n(sqr2 :oct 5 :len 8 e f g a b > c d e)\n(tri :oct 2 :len 4 c c g g)\n(fds-wave saw :oct 5 :len 2 g e)", "gb");
  assert.deepEqual(b.rows.map((r) => r.to), ["sqr1", "sqr2", "wave", "drop"]);
}
{
  // Notes counted as they play: a short loop repeats under the longest
  // part (an MDX's one-bar drum loop under a melody of many bars), so its
  // few written notes are many.
  const r = portRows("(fm1 :oct 4 :len 4 #top c d e f g a b > c < c d e f g a b > c < (go top))\n(fm2 :oct 4 :len 16 #top c c c c c (go top))\n(fm3 :oct 4 :len 8 #top c d e f g a b > c < c d e f (go top))\n(fm4 :oct 4 :len 2 #top c d e f g a b > c < (go top))", "gb");
  assert.deepEqual(r.rows.map((x) => x.notes), [16, 64, 32, 8]);
  assert.equal(r.rows.find((x) => x.head === "fm4").to, "drop");
}
{
  // The machine as it is had (targets/*.js `options`): its rows' choices and
  // defaults are the channels it has. The Famicom's own unless a cartridge
  // is on, then the cartridge's filled too.
  const song = "(fm1 :len 8 c d e f g a b c)\n(fm2 :len 8 c d e f g a b c)\n(fm3 :len 8 c d e f g a b c)\n(fm4 :len 8 c d e f g a b c)\n(fm5 :len 8 c d e f g a b c)\n(fm6 :len 8 c d e f g a b c)\n(sqr1 :len 8 c d e f)\n(sqr2 :len 8 c d e f)\n(sqr3 :len 8 c d e f)\n(noise :len 8 c c)";
  const to = (t, options) => Object.fromEntries(portRows(song, t, { options }).rows.map((r) => [r.key, r]));
  assert.ok(!to("fc").fm1.choices.includes("vrc6-sqr1"), "no VRC6 unless it is on");
  assert.deepEqual(["fm4", "fm5", "fm6"].map((k) => to("fc", { vrc6: true })[k].to), ["vrc6-sqr1", "vrc6-sqr2", "vrc6-saw"]);
  // The MSX's cartridges: without the FM-PAC its FM goes onto the SCC.
  assert.equal(to("msx").fm1.to, "fm1");
  assert.equal(to("msx", { fmpac: false }).fm1.to, "wave1");
  assert.ok(!to("msx", { scc: false, fmpac: false }).fm1.choices.some((h) => /^(wave|fm)/.test(h)), "the PSG alone");
  // The PC-8801 without its board: three FM channels and the SSG.
  const opn = to("pc88", { sb2: false });
  // (Parts alike: the later channel goes.)
  assert.deepEqual(["fm1", "fm2", "fm3", "fm4", "fm6"].map((k) => opn[k].to), ["fm1", "fm2", "fm3", "sqr1", "drop"]);
  assert.ok(!opn.fm1.choices.includes("fm4"));
  // ... its drums then on the SSG's noise, as the Game Boy's; the X68000
  // without PCM8 one ADPCM voice, the drums :prio layers on it.
  const drums = "(def-score :target x68k)\n(def-pcm kick :file \"a.wav\")\n(def-pcm snare :file \"b.wav\")\n(def-pcm hat :file \"c.wav\")\n(fm1 :len 4 c e g c)\n(pcm1 kick :len 4 c _ c _)\n(pcm2 snare :len 4 _ c _ c)\n(pcm3 hat :len 8 c c c c c c c c)";
  assert.match(port(drums, "pc88", {}, { sb2: false }).text, /\(noise :prio 1 noise-kick [^\n]*\n\(noise :prio 2 noise-snare /);
  assert.deepEqual(portRows(drums.replace("x68k", "md"), "x68k", { options: { pcm8: false } }).rows.filter((r) => r.kind === "sample").map((r) => r.to), ["pcm1", "pcm1", "pcm1"]);
}
{
  // On the triangle (one level) a :vel goes, an echo's :vel+ stays: it is
  // what the echo's taps are.
  const r = port("(def-score :target pc88)\n(fm1 :len 8 :vel 12 c (echo 1 :vel+ -4 :back 2) d)", "fc", { fm1: "tri" });
  assert.match(r.text, /\(tri :len 8 c \(echo 1 :vel\+ -4 :back 2\) d\)/);
}
{
  // Noises past the machine's one are :prio layers on it, the busiest first,
  // as samples past its sample channels are: the AY's three squares' noise
  // notes all onto md's noise.
  const r = port("(def-score :target msx)\n(sqr1 :len 8 :mode tone c :mode noise c c c)\n(sqr2 :len 8 :mode noise _ _ c _)\n(sqr3 :len 8 :mode noise c _ _ _)", "md");
  assert.match(r.text, /\(noise :prio 1 [^\n]*_ c c c\)\n\(noise :prio 2 [^\n]*_ _ c _\)\n\(noise :prio 3 [^\n]*c _ _ _\)/);
}

// ── What a review found (2026-11-08) ──
{
  // A dropped track's opening tempo goes onto the first track kept.
  const r = port("(fm1 :tempo 90 :len 2 c e g e |)\n(fm2 :len 8 c e g e c e g e |)\n(fm4 :len 8 c e g e c e g e |)\n(sqr1 :len 8 c e g e c e g e |)", "gb");
  assert.equal(r.map.fm1, "drop");
  assert.match(r.text, /\((wave|sqr\d) :tempo 90 /);
  // FM3's tracks are one channel on pc88: nothing past room is dropped.
  const fm3 = "(fm3 init-fm)\n(fm3-1 :len 4 c)\n(fm3-2 :len 4 c)\n(fm3-3 :len 4 c)\n(fm3-4 :len 4 c)\n(fm1 c)\n(fm2 c)\n(fm4 c)\n(fm5 c)\n(fm6 c)\n(sqr1 c)\n(sqr2 c)\n(sqr3 c)";
  assert.ok(portRows(fm3, "pc88").rows.every((x) => x.to !== "drop"), "md's FM3 onto pc88: every row kept");
  // The FM-PAC's rhythm takes fm7-9: with a kit row, they are not offered by default.
  const kit = port('(def-score :target x68k)\n(import "presets/rx5/set.mmlisp")\n(fm1 c)\n(fm2 c)\n(fm3 c)\n(fm4 c)\n(fm5 c)\n(fm6 c)\n(fm7 c)\n(fm8 c)\n(pcm1 :len 4 kick c snare c)', "msx");
  assert.equal(kit.map.pcm1, "rhythm1");
  assert.ok(![kit.map.fm7, kit.map.fm8].some((h) => /^fm[789]$/.test(h)));
  // Between two pitched noises the rate goes by Hz, not by the note.
  assert.doesNotMatch(port("(def-score :target fc)\n(noise :oct 3 c c)", "gb").text, /\(noise :oct 3 c c\)/);
  // A layer's forms append: the noise's octave and a split's mode go on.
  assert.match(port("(def-score :target fc)\n(noise :oct 2 c c)\n(noise c c |)", "md").text, /\(noise :mode white2 c c \|\)/);
  assert.match(port("(def-score :target x68k)\n(fm8 :len 8 c :mode noise c)\n(fm8 c c :mode tone c |)", "md").text, /\(noise c c _ \|\)/);
  // A loop that moves the octave ends its passes' moves on; :oct+ moves it.
  assert.match(port("(noise :mode white0 c :oct+ 1 c)", "fc").text, /\(noise :mode white :oct \d [a-g]\+? [a-g]\+?\)/, ":oct+ read, not left");
  // A pruned voice's base goes too when nothing else names it.
  const prune = port('(import "presets/fm-roles/set.mmlisp")\n(def-fm mid piano :tl1 3)\n(def-fm lead mid :tl2 4)\n(fm1 lead :len 4 c e)', "fc");
  assert.doesNotMatch(prune.text, /def-fm (mid|lead)/);
}

// ── The wave memories (wave-port.js) ──
{
  // The SSG's hardware envelope where the destination has none: its shape a
  // :vel* macro at the song's :env-rate; a period too fast to draw keeps the level.
  const env = port("(def-score :target pc88)\n(sqr1 :env-rate 4 :env 8 :len 4 c :env 13 d :env none e)", "md");
  assert.match(env.text, /\(sqr1 \(macro :vel\* \(saw 1\.\.0 :len 15f\)\) :len 4 c \(macro :vel\* \[\(linear 0\.\.1 :len 15f\) 1\]\) d \(macro :vel\* none\) e\)/);
  const buzz = port("(def-score :target msx)\n(sqr1 :env-rate note :env 8 :len 4 c)", "fc");
  assert.match(buzz.text, /\(sqr1 \(macro :vel\* none\) :len 4 c\)/);
  assert.ok(buzz.said.some((x) => /follows the note .*keeps its level/.test(x)));
  // :env none gives the track's own :vel* macro back.
  const back = port("(def-score :target pc88)\n(sqr1 :env-rate 4 (macro :vel* [1 0.5]) :len 4 c :env 8 d :env none e)", "md");
  assert.match(back.text, /\(macro :vel\* \(saw 1\.\.0 :len 15f\)\) d \(macro :vel\* \[1 0\.5\]\) e\)/);
}
{
  // An SSG note under the SN76489's lowest (A2): that note written up by
  // octaves to it, the track's octave unmoved — in a phrase too.
  const low = port("(def-score :target pc88)\n(def lo :oct 1 c a > c)\n(sqr1 :len 4 lo :oct 2 g a)", "md");
  const lowIr = compileMMLisp(low.text, join(repo, "tools/tests/t.mmlisp")).ir;
  assert.deepEqual(lowIr.tracks[0].events.filter((e) => e.cmd === "NOTE_ON").map((e) => e.args.pitch), ["c3", "a2", "c3", "g3", "a2"]);
  // A tie's second token is lifted with its note: still one held note.
  const tie = port("(def-score :target pc88)\n(sqr1 :oct 1 :len 4 c ~ c8 e)", "md");
  const tieEv = compileMMLisp(tie.text, join(repo, "tools/tests/t.mmlisp")).ir.tracks[0].events.filter((e) => /NOTE_ON|TIE/.test(e.cmd));
  assert.deepEqual(tieEv.map((e) => (e.cmd === "TIE" ? "~" : e.args.pitch)), ["c3", "~", "e3"]);
  // An FM voice already written up (its carrier's :ml 2) is not lifted again.
  const fm = port("(def-score :target pc88)\n(def-fm b2 init-fm :alg 7 :ml1 2 :ml2 2 :ml3 2 :ml4 2)\n(fm1 b2 :oct 1 :len 4 c a)", "md", { fm1: "sqr1" });
  const fmIr = compileMMLisp(fm.text, join(repo, "tools/tests/t.mmlisp")).ir;
  assert.deepEqual(fmIr.tracks.find((t) => t.channel === "sqr1").events.filter((e) => e.cmd === "NOTE_ON").map((e) => e.args.pitch), ["c3", "a2"]);
  // A phrase played at several octaves takes its lowest play's lift, said.
  const multi = port("(def-score :target pc88)\n(def ph c d e)\n(sqr1 :len 4 :oct 1 ph :oct 4 ph)", "md");
  assert.ok(multi.said.some((x) => /played at several octaves/.test(x)));
}
{
  // A voice sounding octaves up (its carrier's :ml 8) onto a square: the
  // notes are written up only as far as MIDI 127 reaches.
  const hi = port("(def-fm bell :alg 7 :ml1 8 :ml2 8 :ml3 8 :ml4 8 :tl1 0 :tl2 0 :tl3 0 :tl4 0)\n(fm1 bell :len 8 :oct 8 c a+)", "fc", { fm1: "sqr1" });
  assert.deepEqual(compileMMLisp(hi.text, join(repo, "tools/tests/t.mmlisp"), { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), hi.text) }).diagnostics.filter((d) => d.severity === "error").map((d) => d.code), [], "written up within MIDI 0..127");
  assert.ok(hi.said.some((x) => /as far as MIDI 0\.\.127 reaches|MIDI 0\.\.127 has no room/.test(x)), "the shortfall said");
}
{
  // presets/wavetable's plain shapes read as themselves.
  const file = join(repo, "tools/tests/t.mmlisp");
  const shapes = ["sine", "triangle", "saw", "square", "pulse25", "pulse12"];
  const src = `(def-score :target pce)\n(import "presets/wavetable/set.mmlisp")\n${shapes.map((n) => `(wave1 ${n} c)`).join("\n")}`;
  for (const w of compileMMLisp(src, file, { imports: readImportSources(file, src) }).ir.metadata.waves)
    if (shapes.includes(w.name)) assert.equal(shapeOf(w.data), w.name, `presets/wavetable's ${w.name} reads as itself`);
  // A wave onto FM: its shape's voice; onto a pulse its width.
  const scc = readFileSync(join(repo, "tools/tests/msx/scc.mmlisp"), "utf8");
  assert.match(port(scc, "md").text, /\(fm1 :tempo 132 wave-saw /);
  assert.match(port(scc, "fc", { wave1: "tri", wave2: "sqr2" }).text, /\(sqr2 :duty 4 /, "the SCC's pulse a 25 % pulse");
  // A voice onto a wave channel: a role's wave and its macro; any other its
  // waveform's wave under its carrier's envelope; a square presets/wavetable's.
  const fm = port('(import "presets/gm/set.mmlisp")\n(def-fm pad init-fm :alg 7 :tl1 127 :tl2 127 :tl3 127 :ar4 12 :rr4 3)\n(fm1 gm-piano :len 4 c)\n(fm2 pad :len 2 c)\n(sqr1 :duty 2 :len 4 c)', "pce");
  assert.match(fm.text, /\(import "presets\/wavetable\/set\.mmlisp"\)/);
  assert.match(fm.text, /\(wave1 wave-piano :len 4 c\)/);
  assert.match(fm.text, /\(def pad-env \(macro :vel\+ \[-15 .*#sus 0 #rel/);
  assert.match(fm.text, /\(wave2 sine pad-env :len 2 c\)/);
  // A decay the EG runs at one rate is one line, not a value a step; its
  // release falls from where the note is let go.
  const decay = envelopeOf(new Map([["FM_ALG", 7], ["FM_AR4", 31], ["FM_DR4", 6], ["FM_SL4", 15], ["FM_RR4", 5], ["FM_TL1", 127], ["FM_TL2", 127], ["FM_TL3", 127]]), 60);
  assert.match(decay, /^\[(?:-?\d+ )*\(linear -?[\d.]+\.\.-?[\d.]+ :len \d+f\)/, decay);
  assert.ok(decay.length < 120, `short: ${decay}`);
  assert.match(decay, /#rel \(linear :to -15 :len \d+f\)\]$/);
  // The key scaling: a slow attack at KS 3 is quick on a high note (as the
  // chip plays it), the same at KS 0 is not.
  const slow = (ks) => new Map([["FM_ALG", 7], ["FM_AR4", 4], ["FM_KS4", ks], ["FM_TL1", 127], ["FM_TL2", 127], ["FM_TL3", 127]]);
  // The frame the level first comes within 4 steps of full: values, holds and
  // lines (a line from its start toward its end over its frames).
  const firstLoud = (v) => {
    let f = 0;
    for (const m of v.matchAll(/\(linear (-?[\d.]+)\.\.(-?[\d.]+) :len (\d+)f\)|(-?\d+)(?: \(wait (\d+)f\))?/g)) {
      if (m[1] != null) { const a = Number(m[1]), b = Number(m[2]), n = Number(m[3]); for (let k = 0; k < n; k++, f++) if (Math.round(a + ((b - a) * k) / n) > -4) return f; continue; }
      if (Number(m[4]) > -4) return f;
      f += Number(m[5] ?? 0) + 1;
    }
    return Infinity;
  };
  assert.ok(firstLoud(envelopeOf(slow(3), 84)) < 10, `KS 3 at c6: ${envelopeOf(slow(3), 84).slice(0, 60)}`);
  assert.ok(firstLoud(envelopeOf(slow(0), 84)) > 30, `KS 0 at c6: ${envelopeOf(slow(0), 84).slice(0, 60)}`);
  // (a square, and the SSG-less md square's :duty there is pce's no-duty pulse)
  // Drums past a machine's sample channels share one as layers rather than
  // go, and the ones keeping a channel are the beat's, not the busiest: a
  // snare of two notes before a hat of sixteen.
  const six = `(def-score :target pc88)
(import "presets/rx5/set.mmlisp")
(fm1 :len 4 c e g c)
(rhythm1 kick :len 4 c _ c _)
(rhythm2 snare :len 4 _ c _ c)
(rhythm3 ride :len 8 c c c c c c c c)
(rhythm4 hat :len 16 c c c c c c c c c c c c c c c c)
(rhythm5 tom4 :len 2 _ c)
(rhythm6 rim :len 8 c _ c _ c _ c _)`;
  const onMd = port(six, "md");
  assert.deepEqual([onMd.map.rhythm1, onMd.map.rhythm2], ["pcm1", "pcm2"], "the kick and snare keep channels");
  assert.deepEqual(["rhythm3", "rhythm4", "rhythm5", "rhythm6"].map((k) => onMd.map[k]), ["pcm3", "pcm3", "pcm3", "pcm3"], "the rest share the third");
  const onFc = port(six, "fc");
  assert.deepEqual(new Set(["rhythm1", "rhythm2", "rhythm3", "rhythm4", "rhythm5", "rhythm6"].map((k) => onFc.map[k])), new Set(["pcm1"]), "the Famicom's one DPCM channel takes them all");
  // A drum whose name says nothing (an MDX's pdx-003) is ranked by its
  // sound as heard (`heard`, import-to-midi.js heardRoles): the kick and the
  // snare keep md's channels before the busier hats and cymbal.
  const anon = `(def-score :target x68k)
(def-pcm smp-a :file "a.wav")
(def-pcm smp-b :file "b.wav")
(def-pcm smp-c :file "c.wav")
(def-pcm smp-d :file "d.wav")
(fm1 :len 4 c e g c)
(pcm1 smp-a :len 16 c c c c c c c c c c c c c c c c)
(pcm2 smp-b :len 8 c c c c c c c c)
(pcm3 smp-c :len 4 c _ c _)
(pcm4 smp-d :len 4 _ c _ c)`;
  const byNotes = port(anon, "md");
  assert.deepEqual([byNotes.map.pcm1, byNotes.map.pcm2], ["pcm1", "pcm2"], "by names that say nothing: the busiest");
  const heard = new Map([["smp-a", "hat"], ["smp-b", "crash"], ["smp-c", "kick"], ["smp-d", "snare"]]);
  const byEar = portScore(anon, "md", { heard, imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), anon) });
  assert.ok(!byEar.error, byEar.error);
  const on = (k) => byEar.map[k];
  const alone = (k) => Object.entries(byEar.map).filter(([, h]) => h === on(k)).length === 1;
  assert.ok(alone("pcm3") && alone("pcm4"), `by ear: the kick and snare keep a channel each: ${JSON.stringify(byEar.map)}`);
  assert.equal(on("pcm1"), on("pcm2"), "the hat and the cymbal share the third");
  assert.deepEqual(portRows(anon, "md", { heard }).rows.filter((r) => /^pcm/.test(r.key)).map((r) => r.to), ["pcm1", "pcm2", "pcm3", "pcm4"].map(on), "the dialog's rows read alike");
  // A machine with no sample channel (the Game Boy) plays its drums on its
  // noise — each a noise note of its own (a low clock for the kick, the
  // brightest for the hats) under a falling level, its gate as long — as
  // :prio layers over the noise's own part, in the drums' order.
  const gbDrums = port(six, "gb");
  assert.deepEqual([gbDrums.map.rhythm1, gbDrums.map.rhythm2], ["noise", "noise"]);
  assert.deepEqual(["rhythm3", "rhythm4", "rhythm5", "rhythm6"].map((k) => gbDrums.map[k]), ["noise", "noise", "noise", "noise"]);
  assert.match(gbDrums.text, /\(noise :prio 6 noise-hat :oct 6 :gate 3f :len 16 a\+ /, "the hat the last layer, the brightest and shortest");
  assert.match(gbDrums.text, /\(noise :prio 3 noise-tom :oct 5 :gate 10f :len 2 _ d\+\)/);
  assert.match(gbDrums.text, /\(noise :prio 5 noise-cymbal /, "the ride a cymbal");
  assert.match(gbDrums.text, /\(noise :prio 1 noise-kick :oct 4 :gate 5f :len 4 a _ a _\)/);
  assert.match(gbDrums.text, /\(noise :prio 2 noise-snare :oct 6 :gate 15f :len 4 _ d\+ _ d\+\)/);
  assert.match(gbDrums.text, /\(def noise-kick \(macro :vel\+ \[/);
  const withNoise = port(`(def-pcm kick :file "a.wav")
(def-pcm snare :file "b.wav")
(def-pcm hat :file "c.wav")
(fm1 :len 4 c e g c)
(noise :len 8 c c c c c c c c)
(pcm1 kick :len 4 c _ c _)
(pcm2 snare :len 4 _ c _ c)
(pcm3 hat :len 16 c c c c c c c c c c c c c c c c)`, "gb");
  assert.match(withNoise.text, /\(noise :prio 3 :len 8 /, "the noise's own part under the drums");
  assert.equal(withNoise.map.pcm3, "noise", "the hat too");
  assert.match(withNoise.text, /\(noise :prio 4 noise-hat /, "under the noise's own part");
  // One kit pcm row (an MDX's): each hit by ear — of those heard as snares
  // the one named most is the snare, the others toms.
  const kitRow = portScore(`(def-score :target x68k)
(def-pcm smp-a :file "a.wav")
(def-pcm smp-b :file "b.wav")
(def-pcm smp-c :file "c.wav")
(fm1 :len 4 c e g c)
(pcm1 :len 8 smp-a c smp-b c smp-a c smp-b c smp-c c c)`, "gb", { heard: new Map([["smp-a", "kick"], ["smp-b", "snare"], ["smp-c", "snare"]]) });
  assert.match(kitRow.text, /\(noise :len 8 noise-kick :oct 4 :gate 5f a noise-snare :oct 6 :gate 15f d\+ noise-kick :oct 4 :gate 5f a noise-snare :oct 6 :gate 15f d\+ noise-tom :oct 5 :gate 10f d\+ d\+\)/, kitRow.text);
  // A machine with no sample channel but a ROM kit (the MSX's FM-PAC): a
  // kit row by ear — each sample its role as it sounds — plays the kit.
  const toKitByEar = portScore(`(def-score :target x68k)
(def-pcm smp-a :file "a.wav")
(def-pcm smp-b :file "b.wav")
(def-pcm smp-c :file "c.wav")
(fm1 :len 4 c e g c)
(pcm1 :len 8 smp-a c smp-b c smp-a c smp-c c)`, "msx", { heard: new Map([["smp-a", "kick"], ["smp-b", "snare"], ["smp-c", "hat"]]) });
  assert.ok(!toKitByEar.error, toKitByEar.error);
  assert.match(toKitByEar.text, /\(rhythm1 :len 8 kick c snare c kick c hat c\)/, toKitByEar.text);
  assert.doesNotMatch(toKitByEar.text, /def-pcm/, "the samples' defs go with their names");
  // …and with nothing heard, a sample of a name that says nothing has no role there.
  assert.equal(portScore(`(def-score :target x68k)\n(def-pcm smp-a :file "a.wav")\n(pcm1 smp-a :len 8 c c)`, "msx").map.pcm1, "drop");
  // The levels a conversion sets are by ear, and only where needed: the
  // score's own samples carried over take the machine's gain where its DAC
  // is weak (md 6, pce 9), the PC Engine's waves beside them :vel+ -4, and
  // a square playing an FM part :vel+ -4 (md, pc88). presets/rx5's kit
  // standing in for a rhythm is loud enough: nothing beside it.
  const mixSrc = `(def-score :target x68k)
(def-fm lead init-fm :alg 7 :tl1 0 :tl2 127 :tl3 127 :tl4 127)
(def-pcm smp-k :file "a.wav")
(fm1 lead :len 4 c e g c)
(pcm1 smp-k :len 4 c c c c)`;
  const mdMix = portScore(mixSrc, "md");
  assert.match(mdMix.text, /\(def-pcm smp-k :file "a\.wav" :fx \[\(gain 6\)\]\)/, "the samples take the Mega Drive's gain");
  assert.doesNotMatch(mdMix.text, /def-mod/, "the Mega Drive's FM as it was");
  const eight = mixSrc.replace("(pcm1", [2, 3, 4, 5, 6, 7, 8].map((n) => `(fm${n} :len 4 c e g c)\n`).join("") + "(pcm1");
  const mdEight = portScore(eight, "md");
  const squares = Object.values(mdEight.map).filter((h) => /^sqr/.test(h)).sort();
  assert.ok(squares.length > 0, JSON.stringify(mdEight.map));
  assert.match(mdEight.text, new RegExp(`\\(def-mod :ch ${squares.length > 1 ? `\\[${squares.join(" ")}\\]` : squares[0]} :vel\\+ -4\\)`), mdEight.text);
  assert.doesNotMatch(portScore("(fm1 :len 4 c e g c)\n(sqr1 :len 4 c e g c)", "md").text, /def-mod/, "a square of the score's own as it was");
  const pceMix = portScore(mixSrc, "pce");
  assert.match(pceMix.text, new RegExp(`\\(def-mod :ch ${pceMix.map.fm1} :vel\\+ -4\\)`), pceMix.text);
  assert.match(pceMix.text, /:fx \[\(gain 9\)\]/, "the PC Engine's gain");
  const kit = portScore("(def-score :target msx)\n(fm1 :len 4 c e g c)\n(rhythm1 kick :len 4 c c)\n(rhythm2 snare :len 4 _ c)", "pce");
  assert.match(kit.text, /\(import "presets\/rx5\/set\.mmlisp"\)/, kit.text);
  assert.doesNotMatch(kit.text, /def-mod|:fx/, "beside presets/rx5's kit: nothing");
  for (const to of ["pc88", "x68k", "fc"]) assert.doesNotMatch(portScore(mixSrc, to).text, /def-mod|\(gain/, `onto ${to}: nothing`);
  // The PC-8801's SSG as the Mega Drive's squares: one playing an FM part -4.
  const pcSquares = Object.values(portScore(eight, "pc88").map).filter((h) => /^sqr/.test(h)).sort();
  assert.ok(pcSquares.length > 0);
  assert.match(portScore(eight, "pc88").text, new RegExp(`\\(def-mod :ch ${pcSquares.length > 1 ? `\\[${pcSquares.join(" ")}\\]` : pcSquares[0]} :vel\\+ -4\\)`));
  const msx = portScore("(def-score :target msx)\n(fm1 :len 4 c e g c)\n(rhythm1 kick :len 4 c c)\n(rhythm2 snare :len 4 _ c)\n(noise :len 8 c c c c)", "x68k");
  assert.doesNotMatch(msx.text, /def-mod|:fx/, msx.text);
  assert.deepEqual(compile(msx.text, join(repo, "tools/tests/t.mmlisp")).bad, [], "it compiles");
  assert.doesNotMatch(portScore(mixSrc.replace(/\n\(pcm1[^\n]*/, ""), "md").text, /def-mod/, "no samples, no balance to keep");
  // Rows made :prio layers of one channel share its pan: a hat's panned
  // hits would leave the kick there; they play at the center.
  const panned = portScore("(def-score :target pc88)\n(fm1 :len 4 c e g c)\n(rhythm1 kick :len 4 c c)\n(rhythm2 snare :len 4 _ c)\n(rhythm6 hat :len 8 :pan left c :pan right c :pan left c :pan right c)", "pce");
  assert.ok(panned.text.split("\n").filter((l) => /^\(pcm\d :prio/.test(l)).length >= 2, panned.text);
  assert.doesNotMatch(panned.text.slice(panned.text.indexOf("(pcm")), /:pan/, panned.text);
  // The FM-PAC's rhythm releases at its gate; a sample's :mode gate cuts
  // there: onto samples (md, pce) its hits are shots, played out.
  for (const to of ["md", "pce"]) {
    const g = portScore("(def-score :target msx)\n(fm1 :len 4 c e g c)\n(rhythm2 snare :mode gate :gate-ratio 1 :len 4 c c)\n(rhythm1 kick :mode gate :gate 5t :len 4 c c)", to);
    assert.doesNotMatch(g.text, /:mode gate/, `onto ${to}: ${g.text}`);
    assert.deepEqual(compile(g.text, join(repo, "tools/tests/t.mmlisp")).bad, [], "it compiles");
  }
  // Of the lowest parts the bass is the one whose line stays low: a louder
  // part that starts there and climbs (Asuka 120%'s fm4 beside its fm7) is
  // not it.
  const climb = portScore(`(def-score :target x68k)
(def-pcm smp-k :file "a.wav")
(fm1 :oct 5 :len 8 c d e f g a b > c d e)
(fm2 :oct 5 :len 8 e f g a b > c d e f g)
(fm4 :vel 15 :oct 3 :len 8 e e e e e e > > b > c d e)
(fm5 :vel 12 :oct 3 :len 8 d d d d d d d d d d)
(pcm1 smp-k :len 4 c c c c)`, "pce");
  assert.ok(climb.said.some((w) => /^fm5 is the bass/.test(w)), climb.said.join("\n"));
  // The score's bass — the melodic part sitting a fifth or more under the
  // rest — is kept before busier parts, and on a machine with a bass channel
  // (the 2A03's triangle, the Game Boy's wave) plays there.
  const bassSrc = `(def-score :target x68k)
(fm1 :oct 2 :len 8 c c g g c c g g c c g g)
(fm2 :oct 5 :len 16 c d e f g a b > c < c d e f g a b > c < c d e f g a b > c)
(fm3 :oct 4 :len 8 e g e g e g e g e g e g e g e g)
(fm4 :oct 5 :len 16 e f g a e f g a e f g a e f g a e f g a e f g a)`;
  const bassFc = portScore(bassSrc, "fc");
  assert.equal(bassFc.map.fm1, "tri", `the bass on the triangle: ${JSON.stringify(bassFc.map)}`);
  assert.deepEqual([bassFc.map.fm2, bassFc.map.fm4].sort(), ["sqr1", "sqr2"], "the two busiest on the squares");
  assert.equal(bassFc.map.fm3, "drop", "the quietest of the rest goes");
  assert.ok(bassFc.said.some((w) => /fm1 is the bass .*plays on tri/.test(w)), bassFc.said.join("\n"));
  assert.equal(portScore(bassSrc, "gb").map.fm1, "wave", "the Game Boy's wave");
  // Without a part that low, no bass is picked, and the rows go by notes.
  const noBass = portScore(bassSrc.replace("(fm1 :oct 2", "(fm1 :oct 4"), "fc");
  assert.equal(noBass.map.fm1, "drop", `no bass: the fewest notes go: ${JSON.stringify(noBass.map)}`);
  // The FM-PAC's rhythm (made by the chip) onto the PC-8801's (the user's
  // ROM): without the ROM a kit's samples stand in, so the conversion
  // imports presets/rx5 for the roles it plays, as a mucom88 import does —
  // a score that has the roles' samples keeps its own.
  const fmPac = port("(def-score :target msx)\n(fm1 piano :len 4 c e)\n(rhythm1 kick :len 2 c c)\n(rhythm2 hat :len 4 c c c c)", "pc88");
  assert.deepEqual([fmPac.map.rhythm1, fmPac.map.rhythm2], ["rhythm1", "rhythm2"]);
  assert.match(fmPac.text, /\(import "presets\/rx5\/set\.mmlisp"\)/, fmPac.text);
  assert.ok(fmPac.said.some((w) => /plays a ROM you bring .*presets\/rx5's samples stand in/.test(w)), fmPac.said.join("\n"));
  const ownKit = port('(def-score :target msx)\n(import "presets/tr808/set.mmlisp")\n(rhythm1 kick :len 2 c c)', "pc88");
  assert.doesNotMatch(ownKit.text, /presets\/rx5/, "the score's own kit stands in");
  // The melody — the loudest part in a tune's note lengths, then the
  // highest — is kept before parts of the machine's own kind: an MSX song's
  // FM lead onto the PC Engine, whose waves the SCC's five would fill. A
  // part like the rest (none louder, none higher) names none.
  const msxSong = `(def-score :target msx)
(import "presets/wavetable/set.mmlisp")
(fm1 flute :vel 15 :oct 5 :len 8 e d c d e e e4 d d d4 e g g4 e d c d e e e e d d e d c2)
(fm2 piano :vel 11 :oct 3 :len 2 c g a e f c f g c g a e f c f g)
(wave1 square :vel 10 :oct 4 :len 16 c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e)
(wave2 square :vel 10 :oct 4 :len 16 e g > c < g e g > c < g e g > c < g e g > c < g e g > c < g e g > c < g e g > c < g e g > c < g)
(wave3 saw :vel 9 :oct 4 :len 4 c c c c c c c c c c c c c c c c)
(wave4 saw :vel 9 :oct 4 :len 4 e e e e e e e e e e e e e e e e)
(wave5 saw :vel 9 :oct 4 :len 4 g g g g g g g g g g g g g g g g)
(sqr1 :vel 12 :oct 2 :len 4 c c g g a a e e f f c c f f g g)`;
  const onPce = portScore(msxSong, "pce", { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), msxSong) });
  assert.notEqual(onPce.map.fm1, "drop", `the melody kept: ${JSON.stringify(onPce.map)}`);
  assert.notEqual(onPce.map.sqr1, "drop", "the bass kept");
  assert.ok(onPce.said.some((w) => /fm1 is the melody/.test(w)), onPce.said.join("\n"));
  for (const t of ["gb", "fc"]) assert.notEqual(portScore(msxSong, t).map.fm1, "drop", `${t}: the melody kept`);
  // A bass line doubled (an MSX song's FM bass and its SCC copy, both at the
  // bottom): the pair is the bass, its louder part the bass, the copy the
  // first to go — and the melody is never a bass part, however loud.
  const doubled = `(def-score :target msx)
(import "presets/wavetable/set.mmlisp")
(fm1 flute :vel 13 :oct 5 :len 8 e d c d e e e4 d d d4 e g g4 e d c d e e e e d d e d c2)
(fm6 piano :vel 15 :oct 2 :len 8 c c g g a a e e f f c c f f g g c c g g a a e e f f c c f f g g)
(wave1 saw :vel 10 :oct 2 :len 8 c c g g a a e e f f c c f f g g c c g g a a e e f f c c f f g g)
(wave2 square :vel 10 :oct 4 :len 4 e g e g e g e g e g e g e g e g)
(wave3 square :vel 10 :oct 4 :len 4 c e c e c e c e c e c e c e c e)`;
  const dbl = portScore(doubled, "fc", { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), doubled) });
  assert.equal(dbl.map.fm6, "tri", `the louder of the pair the bass, on the triangle: ${JSON.stringify(dbl.map)}`);
  assert.notEqual(dbl.map.fm1, "drop", "the melody kept, not the loud bass in its place");
  assert.equal(dbl.map.wave1, "drop", "the bass's copy the first to go");
  assert.ok(dbl.said.some((w) => /fm1 is the melody/.test(w)) && dbl.said.some((w) => /fm6 is the bass/.test(w)), dbl.said.join("\n"));
  // From a review of the bass and the melody (2026-11-08):
  // the bass's copy goes first even as the pools first ask (the group read
  // before them) —
  const copyFirst = portScore(`(def-score :target msx)
(fm1 :vel 9 :oct 2 :len 8 c c g g a a e e f f c c f f g g c c g g a a e e f f c c f f g g)
(fm2 :oct 5 :len 1 c e g c)
(fm3 :oct 5 :len 8 e d c d e e e4 d d d4 e g g4 e d c d e e e e d d e d c2)
(fm6 :vel 15 :oct 2 :len 8 c c g g a a e e f f c c f f g g c c g g a a e e f f c c f f g g)`, "fc");
  assert.equal(copyFirst.map.fm1, "drop", `the quiet copy goes: ${JSON.stringify(copyFirst.map)}`);
  assert.notEqual(copyFirst.map.fm2, "drop", "a part of its own kept before the copy");
  // a def-se on a channel is not its song part —
  const withSe = portScore(bassSrc + "\n(def-se zap (fm1 :oct 7 :len 16 c d e))", "fc");
  assert.equal(withSe.map.fm1, "tri", `the bass read off the song, not the effect: ${JSON.stringify(withSe.map)}`);
  // a lead among 32nd runs is the melody (measured by the time it sounds) —
  const leadAmongRuns = portScore(`(def-score :target msx)
(fm1 :oct 5 :len 8 e d c d e e e4 d d d4 e g g4 e d c d e e e e d d e d c2)
(fm2 :vel 13 :oct 4 :len 32 c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e c e g e)
(fm3 :vel 13 :oct 4 :len 32 e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g e g)
(fm4 :oct 2 :len 4 c c g g a a e e f f c c f f g g)`, "gb");
  assert.notEqual(leadAmongRuns.map.fm1, "drop", `the lead kept among the runs: ${JSON.stringify(leadAmongRuns.map)}`);
  // one low note is no bass —
  const oneLow = portScore(`(def-score :target x68k)
(fm1 :oct 1 :len 1 c)
(fm2 :oct 4 :len 8 c d e f g a b > c < c d e f g a b > c)
(fm3 :oct 4 :len 8 e f g a e f g a e f g a e f g a)
(fm4 :oct 5 :len 16 e f g a e f g a e f g a e f g a e f g a e f g a)`, "fc");
  assert.notEqual(oneLow.map.fm1, "tri", `a single low note is not the bass: ${JSON.stringify(oneLow.map)}`);
  assert.equal(oneLow.map.fm1, "drop", "and, the fewest notes, it goes");
  // a drum's name is a word of the name, not letters inside another —
  const notDrums = portScore(`(def-score :target x68k)
(def-pcm custom-lead :file "a.wav")
(def-pcm bottom-bass :file "b.wav")
(def-pcm chat-voice :file "c.wav")
(def-pcm kick2 :file "d.wav")
(fm1 :len 4 c e g c)
(pcm1 :len 4 custom-lead c bottom-bass c chat-voice c kick2 c)`, "gb");
  const nz = notDrums.text.slice(notDrums.text.indexOf("(noise"));
  assert.match(nz, /\(noise :len 4 _ _ _ noise-kick :oct 4 :gate 5f a\)/, `only kick2 a drum: ${nz}`);
  // A sample onto a machine whose samples sit low takes its gain, one for
  // every sample (their balance kept): its own :fx chain ends in (gain N),
  // a variant takes its base's.
  const loud = port(`(def-pcm kick :file "a.wav")
(def-pcm snare :file "b.wav" :fx [(gain 3) (hpf 100)])
(def-pcm kick-hot kick :fx [(gain 6)])
(def-pcm hat :file "c.wav" :fx [(normalize :peak -3)])
(pcm1 kick :len 4 c snare c kick-hot c hat c)`, "pce");
  assert.match(loud.text, /\(def-pcm kick :file "a\.wav" :fx \[\(gain 9\)\]\)/);
  assert.match(loud.text, /\(def-pcm snare :file "b\.wav" :fx \[\(gain 3\) \(hpf 100\) \(gain 9\)\]\)/);
  assert.match(loud.text, /\(def-pcm kick-hot kick :fx \[\(gain 6\) \(gain 9\)\]\)/, "a variant with an :fx of its own (which replaces its base's) takes it too");
  assert.match(port(`(def-pcm kick :file "a.wav")\n(def-pcm kick-soft kick)\n(pcm1 kick-soft :len 4 c)`, "pce").text, /\(def-pcm kick-soft kick\)/, "a variant without takes its base's");
  assert.match(loud.text, /\(def-pcm hat :file "c\.wav" :fx \[\(normalize :peak -3\) \(gain 9\)\]\)/, "after a chain's own normalize");
  // The PC Engine's drivers stream samples on one channel: a score's drum
  // rows are :prio layers on it, the kick and snare over the hats, each
  // hit its own sample; the wave channels stay the melody's.
  const drums = port(`(def-score :target pc88)
(import "presets/rx5/set.mmlisp")
(fm1 :len 8 c d e f g a b > c)
(fm2 :len 4 c g)
(fm3 :len 4 e g)
(fm4 :len 4 g b)
(fm5 :len 4 b d)
(rhythm4 hat (x 8 :len 16 c c))
(rhythm1 kick :len 4 c _ c _)
(rhythm2 snare :len 4 _ c _ c)`, "pce");
  const heads = [...drums.text.matchAll(/^\((pcm\d) :prio (\d) (?:[^\n]*?)(hat|kick|snare)/gm)].map((m) => [m[1], m[3], Number(m[2])]);
  assert.equal(new Set(heads.map(([h]) => h)).size, 1, `one sample channel:\n${drums.text}`);
  const rank = Object.fromEntries(heads.map(([, d, p]) => [d, p]));
  assert.ok(rank.kick < rank.snare && rank.snare < rank.hat, `kick, snare, hat in that order: ${JSON.stringify(rank)}`);
  assert.equal(drums.text.match(/^\(wave\d/gm).length, 5, "five waves for the five FM parts");
  const dda = compile(drums.text, join(repo, "tools/tests/t.mmlisp")).ir.tracks.find((t) => /^pcm/.test(t.channel));
  assert.deepEqual([...new Set(dda.events.filter((e) => e.cmd === "PCM_NOTE_ON").map((e) => e.args.sample))].sort(), ["hat", "kick", "snare"], "each hit plays its own sample");
  assert.ok(drums.said.some((w) => /share pcm\d as :prio layers \(the PC Engine's drivers stream samples on one channel\)/.test(w)));
  // Two rows of one drum (a mucom88 song's part K beside part G's snare)
  // take a :prio each: forms of an equal one append rather than layer,
  // which moved the loop (E_PRIO_LAYER_LOOP).
  const alike = port(`(def-score :target pc88)
(import "presets/rx5/set.mmlisp")
(fm1 :len 4 c e g c)
(rhythm2 snare :len 4 _1 #loop (x 4 c c c c) (go loop))
(pcm1 snare :len 4 _1 #loop (x 4 _ c _ c) (go loop))`, "pce");
  const prios = [...alike.text.matchAll(/^\(pcm\d :prio (\d+)/gm)].map((m) => m[1]);
  assert.equal(new Set(prios).size, 2, `a :prio each:\n${alike.text}`);
  // A channel has one loop: rows looping over other ticks cannot be its
  // layers — the group playing the most notes keeps it (the loops read at
  // the ticks they play, a counted loop written out), the other is said.
  const loops = port(`(def-score :target pc88)
(import "presets/rx5/set.mmlisp")
(fm1 :len 4 c e g c)
(rhythm1 kick #loop (x 4 :len 4 c c c c) (go loop))
(rhythm4 hat #loop (x 16 :len 16 c c c c) (go loop))
(pcm1 kick :len 4 _ #loop c c c (go loop))`, "pce");
  assert.equal((loops.text.match(/^\(pcm\d :prio/gm) ?? []).length, 2, `the two that loop alike layer:\n${loops.text}`);
  assert.doesNotMatch(loops.text, /\(pcm\d (?::prio \d+ )?(?::gate 1t )?kick :len 4 _/, "the one looping over other ticks goes");
  assert.ok(loops.said.some((w) => /pcm1 \(\d+ notes\) is not converted: .*a channel has one loop, and pcm1 loops over other ticks than rhythm1, rhythm4/.test(w)), loops.said.join("\n"));
  // The FDS's modulation is the PC Engine's LFO: wave2 at :vol 0, wave1 its :fms.
  const fds = port(readFileSync(join(repo, "tools/tests/fc/fds.mmlisp"), "utf8"), "pce");
  assert.equal(fds.map["fds-wave"], "wave1");
  assert.match(fds.text, /\(wave2 fds-lfo :lfo-freq \d+ :vol 0 :oct \d [a-g]\+?0\)/);
  assert.match(fds.text, /\(wave1 tri :lfo-freq \d+ .*:fms \d/);
  // …and the PC Engine's LFO the FDS's: wave2's triangle a table summing to it.
  const pce = port("(def-score :target pce)\n(def-wave tri :wave (triangle -128..127))\n(def-wave lead :wave (saw -128..127))\n(wave2 tri :vol 0 :oct 5 :len 1 c ~ c)\n(wave1 lead :lfo-freq 200 :fms 2 :len 4 c e g e)", "fc", { wave1: "fds-wave" }, { fds: true });
  assert.match(pce.text, /\(fds-wave :lfo-wave \[(2 ){8}(-2 ){16}(2 ){7}2\] lead :lfo-freq \d+ :lfo-pmd \d+ /);
  // The FDS's 64 steps onto a 32-step chip: written at the 32 it plays.
  const w64 = port(readFileSync(join(repo, "tools/tests/fc/fds.mmlisp"), "utf8"), "msx", { "fds-wave": "wave1" });
  assert.match(w64.text, /\(def-wave sine64 :wave \[(-?\d+ ){31}-?\d+\]\)/);
}

// ── What a review of the wave memories found (2026-11-08) ──
{
  // presets/wavetable's role macro off a wave channel is its role: a voice, a square.
  const pce = '(def-score :target pce)\n(import "presets/wavetable/set.mmlisp")\n(wave3 wave-piano :len 4 g g g g)';
  assert.match(port(pce, "md").text, /\(fm\d piano :len 4 g g g g\)/);
  port(pce, "fc");
  // …and the converter's own: md's piano onto pce and back.
  port(port("(fm1 piano :len 4 c e)", "pce").text, "md");
  // The FDS's depth written on another track still sways wave1; the LFO's
  // rate rides on wave2, whichever track is dropped.
  const fds = "(def-score :target fc)\n(def vib [1 1 1 1 1 1 1 1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 1 1 1 1 1 1 1 1])\n(sqr1 :lfo-wave vib :lfo-freq 20 :lfo-pmd 8 :len 4 c c)\n(fds-wave :len 4 c e g e)";
  const r = port(fds, "pce", { sqr1: "drop" });
  assert.match(r.text, /\(wave1 :fms \d/);
  assert.match(r.text, /\(wave2 fds-lfo :lfo-freq \d+ /);
  assert.doesNotMatch(r.text, /\(def vib/);
  assert.ok(!portRows(fds, "pce").rows.find((x) => x.key === "sqr1").choices.includes("wave2"), "wave2 is the LFO: no row's");
  // A voice after a role's macro clears its waves.
  assert.match(port("(def-fm lead init-fm :alg 4 :tl1 20)\n(fm1 piano :len 4 c c lead c c)", "pce").text, /wave-piano :len 4 c c \(macro :wave none\) \w+ lead-env c c/);
  // The 2A03's triangle a triangle on a wave channel; a 75 % duty the 25 % pulse.
  assert.match(port("(def-score :target fc)\n(tri :len 4 c e)\n(sqr1 :duty 12 :len 4 c)", "pce").text, /\(wave\d triangle :len 4 c e\)[\s\S]*\(wave\d square pulse25 /);
  // A quiet saw reads as a saw; a silent wave is no pulse.
  assert.equal(shapeOf(Array.from({ length: 32 }, (_, i) => Math.round(-8 + i / 2))), "saw");
  assert.equal(shapeOf(Array(32).fill(0)), "sine");
  // Two kinds on one of pce's channels: said as one channel.
  assert.match(portScore("(fm1 c)\n(noise c)", "pce", { rows: { fm1: "wave5", noise: "noise5" } }).error, /fm1 \(to wave5\) and noise \(to noise5\) are one channel/);
}

// ── The remaining three (2026-11-08) ──
{
  // A track's own :wave (expr) off a wave channel: the wave it folds to, read.
  const src = "(def-score :target msx)\n(def-wave saw :wave (saw -128..127))\n(wave1 :wave (* saw 0.5) :len 4 c)";
  assert.match(port(src, "md").text, /\(fm1 wave-saw :len 4 c\)/);
  // The SCC's wave5 shares wave4's memory: taken last, and said when made to.
  const pce = readFileSync(join(repo, "tools/tests/pce/wave.mmlisp"), "utf8");
  assert.notEqual(portRows(pce, "msx").rows.find((x) => x.key === "wave5").to, "wave5");
  assert.ok(port(pce, "msx", { wave6: "wave5" }).said.some((x) => /share one wave memory/.test(x)));
  // A loop that moves the noise's octave, or a split's :mode, written out pass by pass.
  assert.match(port("(def-score :target fc)\n(noise :oct 2 (x 2 c d >) c)", "md").text, /\(noise :mode white2 c d :mode white0 c d c\)/);
  // A macro's #sus / #rel in the loop are no labels: it is written out too.
  assert.match(port("(def-score :target fc)\n(noise :oct 2 (x 2 (macro :vel [15 #sus 12 #rel 0]) c >) c)", "md").text, /\(noise \(macro :vel \[15 #sus 12 #rel 0\]\) :mode white2 c \(macro/);
  // A (macro :wave …) off a wave channel with nothing else goes, and the waves only it named.
  const mac = port("(def-score :target msx)\n(def-wave saw :wave (saw -128..127))\n(wave1 (macro :wave [saw saw]) :len 4 c)", "fc").text;
  assert.doesNotMatch(mac, /\(macro\)|def-wave saw/);
  const split = port("(def-score :target x68k)\n(fm8 :len 8 (x 2 c :mode noise c) c)", "md").text;
  assert.match(split, /\(noise :len 8 _ c c c c\)/);
}

{
  // A loop that ends in the state its first noise note plays in writes it once.
  assert.match(port("(def-score :target fc)\n(noise :oct 2 (x 3 c c) d)", "md").text, /\(noise \(x 3 :mode white2 c c\) d\)/);
  // …one that does not writes it at its start, so each pass plays as it should.
  assert.match(port("(def-score :target fc)\n(noise :oct 2 c (x 2 c :oct 4 c :oct 2) c)", "md").text, /\(x 2 :mode white2 c :mode white0 c\) :mode white2 c\)/);
  // A def left empty goes, with every place it is named.
  const sec = port("(def chorus (fm7 c))\n(def-score :target x68k)\n(fm1 c chorus)\nchorus", "gb", { fm7: "drop" });
  assert.doesNotMatch(sec.text, /chorus/);
  const empty = port("(def-score :target x68k)\n(def wide :pan left)\n(fm7 wide :len 4 c)", "md", { fm7: "sqr1" });
  assert.doesNotMatch(empty.text, /wide/);
  // A snippet is read where it plays: a wave on FM is its voice…
  const snip = port("(def-score :target msx)\n(def-wave saw :wave (saw -128..127))\n(def half :wave (* saw 0.5))\n(wave1 half :len 4 c)", "md");
  assert.match(snip.text, /\(def half wave-saw\)/);
  // …an FM phrase on a square loses the FM's words (an MDX's fm7 phrase onto
  // md's sqr1 kept its :pan: E_UNSUPPORTED_TARGET), and one phrase on two
  // kinds of channel is a def for each.
  const phrase = port("(def-score :target x68k)\n(def-fm v :alg 7 :fb 0 :tl1 0 :tl2 0 :tl3 0 :tl4 0)\n(def ph v :pan right c d)\n(fm1 :len 8 ph ph)\n(fm7 :len 8 ph e)", "md", { fm7: "sqr1" });
  assert.deepEqual(compile(phrase.text, "phrase.mmlisp").bad, []);
  assert.match(phrase.text, /\(def ph v :pan right c d\)\n\(def ph-sqr1 c d\)/);
  assert.match(phrase.text, /\(fm1 :len 8 ph ph\)/);
  assert.match(phrase.text, /\(sqr1 :len 8 ph-sqr1 e\)/);
  // A track's notes in its phrases are its own: short of channels, the
  // part playing them keeps its channel before one of rests.
  const busy = portRows("(def-score :target pc88)\n(def run c d e f g a b)\n(fm1 :len 8 run run)\n(fm2 :len 8 run)\n(sqr1 :len 1 _)\n(sqr2 :len 1 _)\n(sqr3 :len 1 _)", "gb");
  assert.ok(["fm1", "fm2"].every((h) => busy.rows.find((r) => r.head === h).to !== "drop"), "the parts playing notes keep the Game Boy's channels");
  assert.equal(busy.rows.find((r) => r.head === "fm1").notes, 14);
}

// ── Every import onto every machine (2026-11-08) ──
{
  // mucom88: the pc88 score, converted onto any other machine.
  const muc = new TextEncoder().encode("#title test song\n\nA t120 o4 l8 cdefgab>c\nB o3 l4 c g c g\nD o5 l8 v13 eg>c<g eg>c<g\nE l16 P2 w5 v12 c c c c c c c c\nG l8 v15 @1c @8c @2c @8c\n");
  const own = importMucom(muc).source;
  assert.match(own, /:target pc88/);
  for (const target of MUCOM_TARGETS) {
    const text = target === "pc88" ? own : portScore(own, target, { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), own) }).text;
    assert.deepEqual(compile(text, join(repo, "tools/tests/t.mmlisp")).bad, [], `mucom88 onto ${target} compiles clean`);
  }
  assert.deepEqual(MUCOM_TARGETS.slice().sort(), PORT_TARGETS.slice().sort(), "mucom88 offers every machine");
  // Part G's `p$xy` pans sound y (BD SD TOP HH TOM RIM) as `p x` does a part.
  const panned = importMucom(new TextEncoder().encode("#title pan\n\nG l8 v15 @16c p$14@16c p$24@16c p$34@16c\n")).source;
  assert.match(panned, /\(rhythm5 [^)]*c8 :pan right c8 :pan left c8 :pan center c8\)/, `the tom panned:\n${panned}`);
  const g = (line) => importMucom(new TextEncoder().encode(`#title g\n\nG l8 v63 ${line}\n`)).source;
  // A sound panned to neither side is not heard: it rests.
  assert.match(g("@16 c p$04 c c p$34 c"), /\(rhythm5 [^)]*c _ _ c\)/);
  // The last pass leaves at `/`: what follows has the state there, the
  // keys (`@`) and the pan alike.
  assert.match(g("@16 [c p$24 c / p$14 c]2 c"), /c8 :pan left c8 :pan right c8 c8 :pan left c8 c8\)/);
  assert.match(g("[@1c8 / @3c8]4 c8"), /\(rhythm2 [^\n]*_8\)/, "the snare keyed after the `/` does not sound after the loop");
  // A jump back (a loop across lines, `L`) that comes back with the pan its
  // target left with restates it there; one that does not, plays on.
  const gl = (lines) => importMucom(new TextEncoder().encode(`#title g\n\n${lines}\n`)).source;
  assert.match(gl("G l8 v63 @16 [ c p$24 c p$34\nG ]2 c"), /#loop1 :vel 15 :pan center c8 :pan left c8\)\n\(rhythm5 \(go loop1 2\) :pan center c8\)/);
  assert.match(gl("G l8 v63 @16 c L c p$24 c p$34"), /#loop :pan center c8 :pan left c8 \(go loop\)/);
  assert.match(gl("G l8 v63 @16 [ c p$24 c\nG ]2 c"), /#loop1 :vel 15 c8 :pan left c8\)\n\(rhythm5 \(go loop1 2\) c8\)/);
  // A folded loop whose pan moves restates it where a pass starts.
  assert.match(g("@16 [c c / p$24 c p$34]3 c"), /\(x 3 :vel 15 :pan center c8 c8 \(break\) :pan left c8\) :pan center c8\)/);
  // A VGM of each machine offers every machine: written as its own
  // machine's score, then converted onto each (the one road Live's dialog
  // takes, as Convert to Machine… does), each clean.
  for (const sf of ["drv/tests/ab-core.mmlisp", "tools/tests/x68k/fm.mmlisp", "tools/tests/msx/scc.mmlisp", "tools/tests/gb/apu.mmlisp"]) {
    const file = join(repo, sf);
    const vgm = renderVgm(new IRPlayer(() => {}).loadJSON(compile(readFileSync(file, "utf8"), file).ir), { title: "t" }).bytes;
    const parsed = await parseVgm(vgm);
    const a = analyzeVgm(parsed);
    assert.deepEqual(a.targets.slice().sort(), PORT_TARGETS.slice().sort(), `${sf}'s VGM offers every machine`);
    const own = vgmToMmlisp(parsed, { ...defaultVgmOptions(a, a.target), structure: true, fileName: "t.vgm" }, a);
    const ownFile = join(repo, "tools/tests/t.mmlisp");
    assert.deepEqual(compile(own.source, ownFile).bad, [], `${sf}'s VGM as ${a.target} compiles clean`);
    for (const t of a.targets) {
      if (t === a.target) continue;
      const out = portScore(own.source, t, { imports: readImportSources(ownFile, own.source) });
      assert.ok(!out.error, `${sf}'s VGM onto ${t}: ${out.error}`);
      assert.deepEqual(compile(out.text, ownFile).bad, [], `${sf}'s VGM onto ${t} compiles clean`);
    }
  }
}

// ── A review of the whole area (2026-11-08) ──
{
  // A split's tone half keeps the layer's :mode across forms when its noise half is dropped.
  assert.match(port("(def-score :target msx)\n(sqr1 :len 8 :mode tone c d :mode noise c c)\n(sqr1 e f :mode tone g a)", "md", { "sqr1/noise": "drop" }).text, /\(sqr1 _ _ g a\)/);
  // A snippet's :mode noise notes, which the machine's squares have not, are
  // the track's: they play on the noise, split as the track's own are.
  const drum = port("(def-score :target pc88)\n(def drum :mode noise c c :mode tone)\n(sqr1 :len 8 drum c)", "md").text;
  assert.match(drum, /\(def drum _ _\)\n\(def drum-noise c c\)\n\(sqr1 :len 8 drum c\)\n\(noise :len 8 drum-noise _\)/);
  // A sample track not all kit roles is not offered a ROM rhythm channel.
  assert.ok(portScore('(import "presets/rx5/set.mmlisp")\n(def-pcm mys :file "blip.wav")\n(pcm1 kick mys :len 8 c c)', "pc88", { rows: { pcm1: "rhythm1" } }).error);
  // A role's wave macro cleared at a voice in a later form.
  assert.match(port("(def-fm lead init-fm :alg 4 :tl1 20)\n(fm1 piano :len 4 c d)\n(fm1 lead e f)", "gb").text, /\(wave \(macro :wave none\) \w+ lead-env e f\)/);
  // The log calls :lfo-freq the rate, and a machine with no LFO so.
  assert.ok(port("(def-score :target x68k)\n(fm1 :lfo-freq 100 :len 4 c)", "gb").said.some((x) => /:lfo-freq: the Game Boy has no LFO/.test(x)));
}

// ── FM kept on FM; a voice's sounding octave on a wave or square (2026-11-08) ──
{
  // Short of channels, a row of the machine's own kind keeps its channel
  // before a stand-in, whatever their notes: md's 6 FM + 3 squares onto
  // x68k's 8 FM drop a square, not the quietest FM.
  const r = portRows("(fm1 c)\n(fm2 c)\n(fm3 c)\n(fm4 c)\n(fm5 c)\n(fm6 c)\n(sqr1 :len 8 c c c c c c c c)\n(sqr2 :len 8 c c c c c c c c)\n(sqr3 :len 8 c c c c c c c c)", "x68k").rows;
  assert.ok(r.filter((x) => /^fm/.test(x.key)).every((x) => /^fm/.test(x.to)), "every FM row on FM");
  assert.equal(r.filter((x) => x.to === "drop").length, 1);
  assert.match(r.find((x) => x.to === "drop").key, /^sqr/);
  // A voice whose carrier is at :ml 2 sounds an octave up: on a wave or a
  // square its track is written an octave up, its :oct writes and glides too.
  const bass = "(def-fm bass init-fm :alg 4 :tl1 30 :ml1 4 :tl2 0 :ml2 2 :tl3 127 :tl4 127)\n(def-fm lead init-fm :alg 7 :tl1 127 :tl2 127 :tl3 127 :tl4 0)\n(fm1 bass :oct 2 :len 4 c (glide c2 8) e :oct 3 g lead :oct 4 c)";
  assert.match(port(bass, "pce").text, /\(wave1 \w+ bass-env :oct\+ 1 :oct 3 :len 4 c \(glide c3 8\) e :oct 4 g \w+ lead-env :oct\+ -1 :oct 4 c\)/);
  assert.match(port(bass, "gb", { fm1: "sqr1" }).text, /\(sqr1 :oct\+ 1 :oct 3 :len 4 c \(glide c3 8\) e :oct 4 g :oct\+ -1 :oct 4 c\)/);
  assert.equal(carrierOctave(new Map([["FM_ALG", 7], ["FM_ML4", 3]])), 0, "a 12th is no octave");
}

// ── mucom88's FM3 operator mode (2026-11-08) ──
{
  // The voice written on fm3-1's forms is the four operators' patch: each
  // operator's channel takes it, at a later form's voice change too.
  const src = "(def-score :target pc88)\n(def-fm va init-fm :alg 4 :tl1 20)\n(def-fm vb init-fm :alg 7 :tl1 10)\n(fm3-1 va :oct 5 :len 4 c c)\n(fm3-2 :oct 4 :len 4 e e)\n(fm3-1 vb :len 4 g g)\n(fm3-2 :len 4 b b)";
  const r = port(src, "x68k");
  assert.match(r.text, /\(fm3 va-op1 :oct 5 :len 4 c c\)\n\(fm\d va-op2 :oct 4 :len 4 e e\)\n\(fm3 vb-op1 :len 4 g g\)\n\(fm\d vb-op2 :len 4 b b\)/);
  // mucom88 onto md is the pc88 score converted: part J (fm6) beside the
  // rhythm, which takes the DAC there, moves to a free FM channel.
  const muc = new TextEncoder().encode("#title j\n\nA t120 o4 l8 cdef\nG l8 v15 @1c @8c @2c @8c\nJ o4 l8 [cdef]4 [gab>c<]4 [cdef]4 [gab>c<]4 [cdef]4 [gab>c<]4 [cdef]4 [gab>c<]4 [cdef]4\n");
  const jOwn = importMucom(muc).source;
  const j = portScore(jOwn, "md", { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), jOwn) });
  assert.match(j.text, /\(fm2 :oct 3 \(x 4 :len 8 c d e f\)/, "part J kept on a free FM channel");
  // With every FM part playing (Actraiser's kick on FM6 under the ADPCM
  // snare), a backing part goes to a square and part J — a drum on FM, one
  // pitch — keeps FM on the channel it leaves; the PCM keeps fm6 (the user,
  // 2026-11-26: the backing onto the PSG).
  const full = new TextEncoder().encode("#title f\n\nA t120 o4 l8 cdef\nB o4 l8 cdef\nC o4 l8 cdef\nH o4 l8 cdef\nI o4 l8 cdef\nJ o2 l8 c r c r c r c r\nG l8 v15 r @8c r @8c\n");
  const fOwn = importMucom(full).source;
  const f = portScore(fOwn, "md", { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), fOwn) });
  assert.ok(/^fm[1-5]$/.test(f.map.fm6) && Object.values(f.map).some((h) => /^sqr/.test(h)) && !Object.values(f.map).includes("fm6"), `part J on FM, a backing part on a square, fm6 the PCM's: ${JSON.stringify(f.map)}`);
  assert.match(f.text, /\(pcm\d/, "the drums still on the PCM");
  // With the SSG's three parts playing too there is no square for one: part
  // J keeps fm6 beside the PCM, the two taking it in turn (§16).
  const noRoom = new TextEncoder().encode("#title n\n\nA t120 o4 l8 cdef\nB o4 l8 cdef\nC o4 l8 cdef\nH o4 l8 cdef\nI o4 l8 cdef\nJ o2 l8 c r c r c r c r\nD o4 l8 cdef\nE o4 l8 cdef\nF o4 l8 cdef\nG l8 v15 r @8c r @8c\n");
  const nOwn = importMucom(noRoom).source;
  const n = portScore(nOwn, "md", { imports: readImportSources(join(repo, "tools/tests/t.mmlisp"), nOwn) });
  assert.equal(n.map.fm6, "fm6", `no square free: part J keeps fm6: ${JSON.stringify(n.map)}`);
  // With more FM than md has (an X68000's eight), rows go to the squares,
  // the DAC left to the drums whole: parts alike, the later channels.
  const x8 = port('(def-score :target x68k)\n(import "presets/rx5/set.mmlisp")\n' + [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `(fm${n} :len 8 c d e f g a b c)`).join("\n") + "\n(pcm1 :len 4 kick c snare c)", "md");
  assert.ok(x8.map.fm6 !== "fm6" && !Object.values(x8.map).includes("fm6"), `an 8-FM source leaves fm6 to the PCM: ${JSON.stringify(x8.map)}`);
  assert.match(x8.map.fm6, /^sqr/, "its fm6 row on a square");
  // The backing goes to the squares, not the lead: an X68000 melody on fm7
  // (the loudest, over the rest) keeps FM, quieter parts take the squares.
  const lead = port('(def-score :target x68k)\n(import "presets/rx5/set.mmlisp")\n' + [1, 2, 3, 4, 5, 6].map((n) => `(fm${n} :vel 9 :oct 4 :len 4 c e g e c e g e)`).join("\n") + "\n(fm7 :vel 15 :oct 5 :len 8 c d e f g a b > c < b a g f e d c d)\n(pcm1 :len 4 kick c snare c)", "md");
  assert.match(lead.map.fm7, /^fm[1-5]$/, `the melody keeps FM: ${JSON.stringify(lead.map)}`);
  // A sample the X68000 plays whole (Asuka 120%'s three-second phrases)
  // bakes on md at the engine's rate and each note's pitch, one blob a bank:
  // past that at its lowest note, its :frames are cut to fit; one that fits
  // is left. (No range or loop point on the def to leave behind.) A blob past
  // one bank means a library past one, baked multi-bank: the banked rate is
  // the one it must fit at, so a 2.8 s phrase at its own pitch stays whole.
  const long = portScore("(def-score :target x68k)\n(def-pcm long :file \"long.wav\" :rate 15625 :offset 0 :frames 60000)\n(def-pcm short :file \"long.wav\" :rate 15625 :offset 0 :frames 9000)\n(def-pcm phrase :file \"long.wav\" :rate 15626 :offset 0 :frames 44000)\n(fm1 :len 4 c d e f)\n(pcm1 :len 1 long :oct 4 c :oct 3 c short :oct 4 c phrase c)", "md", {});
  const framesOf = (n) => Number(long.text.match(new RegExp(`\\(def-pcm ${n} [^\\n]*:frames (\\d+)`))[1]);
  assert.equal(framesOf("long"), Math.floor(((32512 - 16) * 15625) / 2 / bankedEngineImage(1, 60).rateHz), `long cut to fit at its lowest note: ${framesOf("long")}`);
  assert.equal(framesOf("short"), 9000, "a sample that fits keeps its frames");
  assert.equal(framesOf("phrase"), 44000, "a phrase that fits the banked rate keeps its frames");
  assert.ok(long.said.some((w) => /long cut to fit a 32 KB bank/.test(w)), long.said.join("\n"));
  assert.deepEqual(compile(j.text, join(repo, "tools/tests/t.mmlisp")).bad, [], "mucom88 onto md compiles clean");
}

console.log(`check:score-port ok — ${scores} conversions compile clean with ${tracks} tracks' notes kept, an MDX onto md and pc88, the rules`);
