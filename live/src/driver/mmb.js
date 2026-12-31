// MMB v0.5 shared tables and framing helpers.
//
// Single source of truth for the binary container, imported by BOTH the writer
// (export-mmb.js) and the reference decoder (drv-player.js) so their opcode,
// target, channel and curve ids can never drift apart. Pure data + small pure
// functions — no DOM, no audio, no Node APIs — so it runs in the browser and in
// headless tooling alike.
//
// Frozen spec: docs/mmb.md (container), docs/opcodes.md (opcode/target/curve
// freeze), docs/ir.md (event vocabulary). Ids and layouts here match those
// documents verbatim, and drv/68k/mmlispseq.c carries the same ids.
import { FRAME_HZ_NTSC } from "../ir/timing.js";
import { sampleCurveUnit } from "../ir/curves.js";

// Ticks per quarter note — the musical grid every tick count is in.
const PPQN = 96;

// ── File header (mmb.md §4) ───────────────────────────────────────────────
export const MAGIC = [0x4d, 0x4d, 0x42, 0x30]; // "MMB0"
export const VERSION_MAJOR = 0;
export const VERSION_MINOR = 5;
export const HEADER_SIZE = 12;

// Header flags (mmb.md §4). WIDE_OFFSETS is reserved and 0. PAL_TIMEBASE says
// the score's frame-counted numbers — the tempo increment, every macro, sweep
// and delay length — were baked for a 50 Hz frame clock; the driver never
// reads a rate, so this flag is what tells a loader the ROM's region.
// Bits 2-3 are the score's PCM voice count, 0..3: which engine image plays it
// (live/src/driver/engine-images.js), and so the rate its sample bank is baked at.
export const HEADER_FLAG = {
  WIDE_OFFSETS: 1 << 0,
  PAL_TIMEBASE: 1 << 1,
  MULTIBANK_PCM: 1 << 4,
};
export const HEADER_PCM_VOICES_SHIFT = 2;
const HEADER_PCM_VOICES_MASK = 0x03;
/** The PCM voice count an MMB header's flags word names. */
export const headerPcmVoices = (flags) => (flags >> HEADER_PCM_VOICES_SHIFT) & HEADER_PCM_VOICES_MASK;
/** The frame clock an MMB header's flags word was baked for, in Hz. */
export const headerFrameHz = (flags) => ((flags & HEADER_FLAG.PAL_TIMEBASE) ? 50 : 60);

// ── Section directory (mmb.md §5) ─────────────────────────────────────────
export const SECTION_ID = {
  TRACK_TABLE: 0x0001,
  EVENT_STREAM: 0x0002,
  METADATA: 0x0003,
  SAMPLE_BANK: 0x0004,
  VAL_TABLE: 0x0005,
  VOICE_TABLE: 0x0006,
  MACRO_TABLE: 0x0007,
  SE_TABLE: 0x0008,
  CURVE_TABLE: 0x0009,
};
export const SECTION_FLAG = { REQUIRED: 1 << 0 };

// ── Track table (mmb.md §6) ───────────────────────────────────────────────
export const TRACK_FLAG = {
  hasLoop: 1 << 0, // backward JUMP present (loops forever)
  isCsm: 1 << 1, // fm3-csm track, drives Timer A / CSM
  isFm3Op: 1 << 2, // fm3 independent-operator sub-track
  isSe: 1 << 3, // a sound effect's part (def-se): started by the host, never with the song
};

// The tracks a sequencer holds (mmlispseq.h MML_MAX_TRACKS): a song's 16 —
// one a channel — and as many effect parts again.
export const MAX_TRACKS = 32;

// A track's control stack (driver.md §4.3): the loops open at once, and the
// CALL the encoder's dedup spends on a factored phrase (mmlispseq.h
// MML_LOOP_DEPTH).
export const CONTROL_STACK = 4;

// The macros a channel holds bound at once, one a target (mmlispseq.h
// MML_MACRO_BINDS).
export const MACRO_BINDS = 8;

// The sweeps a channel runs at once (mmlispseq.h: a bank of two); a song-wide
// word's sweep has a slot of its own.
export const SWEEP_SLOTS = 2;

// The entries a table indexed by one stream byte holds: voices, macros, samples.
export const TABLE_ENTRIES = 256;

// The ids a `(trig N)` has on the driver: the low six bits of a track's status
// byte, under its firing counter (opcodes.md §0x42).
export const TRIG_ID_MAX = 0x3f;

// Channel id map (mmb.md §6.1), keyed by the canonical hardware channel name.
export const CHANNEL_ID = {
  fm1: 0,
  fm2: 1,
  fm3: 2,
  fm4: 3,
  fm5: 4,
  fm6: 5,
  sqr1: 6,
  sqr2: 7,
  sqr3: 8,
  noise: 9,
  fm3op1: 16,
  fm3op2: 17,
  fm3op3: 18,
  fm3op4: 19,
  pcm1: 20,
  pcm2: 21,
  pcm3: 22,
};

// Resolve a compiler `scoreChannel` (e.g. "fm3-1", "fm3-csm", "pcm2") to its MMB
// channel id. The four FM3 independent-op sub-tracks are ids 16-19, one each —
// including op1, which used to share channel 2 with the `(fm3 …)` voice track
// and was indistinguishable from it, so it could hold no per-operator state of
// its own. Channel 2 is the shared CH3: the patch and the channel-wide level.
// The CSM variants share it too. Everything else is a direct name lookup.
// Returns null for an unknown channel.
export function resolveChannelId(scoreChannel) {
  if (scoreChannel in CHANNEL_ID) return CHANNEL_ID[scoreChannel];
  if (scoreChannel === "fm3-csm" || scoreChannel === "fm3-csm-rate") {
    return CHANNEL_ID.fm3;
  }
  const m = /^fm3-([1-4])$/.exec(scoreChannel);
  if (m) return 15 + Number(m[1]); // op1-4 → 16-19
  return null;
}

// ── Opcodes (opcodes.md §3, §5, §6) ───────────────────────────────────────
export const OPCODE = {
  END_OF_TRACK: 0x00,
  NOTE_ON: 0x10,
  REST: 0x11,
  TIE: 0x12,
  NOTE_ON_EX: 0x13,
  VOICE_SET: 0x14,
  LOOP_BEGIN: 0x40,
  LOOP_END: 0x41,
  TRIG: 0x42,
  JUMP: 0x43,
  CALL: 0x44,
  RET: 0x45,
  LOOP_BREAK: 0x46,
  PARAM_SET: 0x60,
  PARAM_SWEEP: 0x61,
  PARAM_ADD: 0x62,
  PARAM_MUL: 0x63,
  PARAM_FROM_VAL: 0x64,
  PARAM_SWEEP_STOP: 0x65,
  TEMPO_SET: 0x80,
  TEMPO_SWEEP: 0x81,
  CSM_ON: 0xa0,
  CSM_OFF: 0xa1,
  CSM_RATE: 0xa2,
  FM3_MODE: 0xa3,
  FM3_OP_PITCH: 0xa4,
  PCM_NOTE_ON: 0xc0,
  PCM_NOTE_OFF: 0xc1,
  PCM_NOTE_CUT: 0xc2,
  MACRO_SET: 0xe0,
  PARAM_ADD_VAL: 0xe1,
  PARAM_MUL_VAL: 0xe2,
  MACRO_CLEAR: 0xe3,
};
export const OPCODE_NAME = Object.fromEntries(
  Object.entries(OPCODE).map(([name, id]) => [id, name]),
);

// ── Target ids (opcodes.md §7) ────────────────────────────────────────────
// 0x02 is unassigned and stays parked (opcodes.md §7.1). Width is 2 (i16) for
// the WIDE_TARGET_IDS below, 1 (i8) for everything else.
/** The value slots the driver's RAM holds (driver.md §6.4): a score's def-vals. */
export const VAL_SLOTS = 16;

export const TARGET_ID = {
  NOTE_PITCH: 0x01,
  TEMPO_SCALE: 0x03,
  VOL: 0x04,
  MASTER: 0x05,
  VEL: 0x06,
  NOTE_SEMI: 0x07,
  KEYON: 0x08,
  GATE: 0x09,
  SNAP: 0x0a, // pitch-class mask (12 bits), i16
  FM_FB: 0x10,
  FM_TL1: 0x11,
  FM_TL2: 0x12,
  FM_TL3: 0x13,
  FM_TL4: 0x14,
  FM_ALG: 0x15,
  FM_AR1: 0x16,
  FM_AR2: 0x17,
  FM_AR3: 0x18,
  FM_AR4: 0x19,
  FM_DR1: 0x1a,
  FM_DR2: 0x1b,
  FM_DR3: 0x1c,
  FM_DR4: 0x1d,
  FM_SR1: 0x1e,
  FM_SR2: 0x1f,
  FM_SR3: 0x20,
  FM_SR4: 0x21,
  FM_RR1: 0x22,
  FM_RR2: 0x23,
  FM_RR3: 0x24,
  FM_RR4: 0x25,
  FM_SL1: 0x26,
  FM_SL2: 0x27,
  FM_SL3: 0x28,
  FM_SL4: 0x29,
  FM_KS1: 0x2a,
  FM_KS2: 0x2b,
  FM_KS3: 0x2c,
  FM_KS4: 0x2d,
  FM_ML1: 0x2e,
  FM_ML2: 0x2f,
  FM_ML3: 0x30,
  FM_ML4: 0x31,
  FM_DT1: 0x32,
  FM_DT2: 0x33,
  FM_DT3: 0x34,
  FM_DT4: 0x35,
  FM_SSG1: 0x36,
  FM_SSG2: 0x37,
  FM_SSG3: 0x38,
  FM_SSG4: 0x39,
  FM_AMEN1: 0x3a,
  FM_AMEN2: 0x3b,
  FM_AMEN3: 0x3c,
  FM_AMEN4: 0x3d,
  FM_AMS: 0x3e,
  FM_FMS: 0x3f,
  PAN: 0x40,
  LFO_RATE: 0x41,
  NOISE_MODE: 0x42,
  // A PCM note's points (language.md §16), as the engine's own byte offsets
  // into the playing blob: the loop (:loop-*) and the range (:pcm-*). One
  // image plays one byte a sample, so a point is at most 32,512 and fits the
  // same i16 every other wide target uses (docs/driver.md §5.3).
  LOOP_START: 0x43,
  LOOP_END: 0x44,
  LOOP_LEN: 0x45,
  RANGE_START: 0x46,
  RANGE_END: 0x47,
  RANGE_LEN: 0x48,
  // An operator's velocity sensitivity (language.md §6): 0–16 sixteenths, or
  // -1 for the role's own (16 on a carrier, 0 on a modulator).
  FM_VEL1: 0x49,
  FM_VEL2: 0x4a,
  FM_VEL3: 0x4b,
  FM_VEL4: 0x4c,
  // `:lfo-sync on|off` (language.md §5): an FM channel's key-ons start the
  // LFO over ($22 off, then on at its rate).
  LFO_SYNC: 0x4d,
  // `:noise-rate` (language.md §5): the SN76489's tone 3 period, 1–1023,
  // which the noise takes in white3 / periodic3. Song-wide, as LFO_RATE.
  NOISE_RATE: 0x4e,
  // The value slots (def-val, language.md §8) as write targets: VAL0–VAL15,
  // i16 like the slots themselves. Score-global, so their sweeps run in the
  // driver's global sweep slots, not a channel's (driver.md §4).
  ...Object.fromEntries(Array.from({ length: VAL_SLOTS }, (_, n) => [`VAL${n}`, 0x50 + n])),
};
export const TARGET_NAME = Object.fromEntries(
  Object.entries(TARGET_ID).map(([name, id]) => [id, name]),
);

/** The six PCM point targets: a note's range and its loop (byte offsets). */
export const PCM_POINT_TARGET_IDS = new Set([TARGET_ID.LOOP_START, TARGET_ID.LOOP_END,
  TARGET_ID.LOOP_LEN, TARGET_ID.RANGE_START, TARGET_ID.RANGE_END, TARGET_ID.RANGE_LEN]);

/** The value-slot targets VAL0–VAL15, by id. */
export const VAL_TARGET_IDS = new Set(Array.from({ length: VAL_SLOTS }, (_, n) => 0x50 + n));

// i16 targets (mmb.md §7.4): NOTE_PITCH (cents), the reserved TEMPO_SCALE,
// SNAP (a 12-bit mask), the six PCM points (byte offsets), the value slots
// and NOISE_RATE (a 10-bit period). Every other target is i8.
const WIDE_TARGET_IDS = new Set([TARGET_ID.NOTE_PITCH, TARGET_ID.TEMPO_SCALE,
  TARGET_ID.SNAP, ...PCM_POINT_TARGET_IDS, ...VAL_TARGET_IDS, TARGET_ID.NOISE_RATE]);

// Byte width (1 = i8, 2 = i16) of a target's PARAM value, by target id.
export function targetWidth(id) {
  return WIDE_TARGET_IDS.has(id) ? 2 : 1;
}

// ── Curve ids (opcodes.md §8) ─────────────────────────────────────────────
// The driver computes four easing shapes and four loop waveforms (ids 0-7);
// any other curve travels as a table of its own (id 8 + n, §8.2).
export const CURVE_ID = {
  linear: 0,
  "ease-in": 1,
  "ease-out": 2,
  "ease-inout": 3,
  sin: 4,
  triangle: 5,
  square: 6,
  saw: 7,
};

// A computed curve's id. `ramp` is `saw`, and a quad easing its base name.
export function curveId(name) {
  const n = String(name || "linear").replace(/-quad$/, "");
  return n === "ramp" ? CURVE_ID.saw : CURVE_ID[n] ?? CURVE_ID.linear;
}

// A sweep the driver computes (opcodes.md §8): one of its shapes by name, and
// nothing written that moves it — no :phase, :rate, :duty, :skew. Any other
// curve the driver reads from its table.
const DRIVER_SWEEP_CURVES = new Set([
  "linear", "ease-in", "ease-in-quad", "ease-out", "ease-out-quad",
  "ease-inout", "ease-inout-quad", "sin", "triangle", "square", "saw", "ramp",
]);
export const curveComputed = (curve, params) =>
  DRIVER_SWEEP_CURVES.has(curve ?? "linear") && !Object.keys(params ?? {}).length;

// ── Integer curve evaluation (opcodes.md §8, the sweep engine) ────────────
// The driver evaluates curves integer-only from an 8-bit phase (0..255) to a
// unit (256 = the curve's 1). Seven of the eight shapes are computed (a
// multiply or a fold); `sin` and a curve's table are looked up. Both
// drv-player.js and the C sequencer use THIS definition — gen-c-tables.mjs
// emits SIN_LUT verbatim, and curveUnit8 is hand-ported to C — so the two
// cannot disagree.

// sin loop waveform: (1 - cos(2π·t/256)) / 2, i.e. the ir/curves.js `sin` curve
// with default params, quantized to 0..255. Starts at 0, peaks 255 at t=128.
export const SIN_LUT = (() => {
  const lut = new Uint8Array(256);
  for (let t = 0; t < 256; t++) {
    lut[t] = Math.round(((1 - Math.cos((2 * Math.PI * t) / 256)) / 2) * 255);
  }
  return lut;
})();

// A curve table (opcodes.md §8.2): the curve's unit at phase i/256, i =
// 0..255, a byte each on a grid of 1/128 — 64 its 0, 192 its 1 — so an
// easing's overshoot (back, elastic: −0.37..1.37) fits. Everything written on
// the curve is in it: :phase, :rate, :duty, :skew, a stochastic curve's
// :seed, :hold and shape. The sweep's frames and its ends are the sweep's.
export const CURVE_TABLE_ID0 = 8;
export const CURVE_TABLE_MAX = 256 - CURVE_TABLE_ID0;
const TABLE_ZERO = 64;
const tableCache = new Map();
export function curveTableKey(curve, params) {
  const p = params ?? {};
  return JSON.stringify([curve ?? "linear", ...Object.keys(p).sort().map((k) => [k, p[k]])]);
}
export function curveTable(curve, params) {
  const key = curveTableKey(curve, params);
  let t = tableCache.get(key);
  if (!t) {
    t = new Uint8Array(256);
    for (let i = 0; i < 256; i++)
      t[i] = Math.max(0, Math.min(255,
        TABLE_ZERO + Math.round(sampleCurveUnit(curve ?? "linear", i / 256, params) * 128)));
    if (tableCache.size >= 1024) tableCache.clear(); // a drag writes a table a value
    tableCache.set(key, t);
  }
  return t;
}

// curveUnit8(id, t, tables): id = a curve byte, t = phase 0..255 → the unit,
// 256 = 1. Loop shapes (4..7) are periodic over t; easing shapes (0..3) are
// one-shot; a table (8 + n, `tables[n]`) is what it holds: −128..382.
export function curveUnit8(id, t, tables = null) {
  t &= 0xff;
  switch (id) {
    case 0: // linear
    case 7: // saw (ramp) — identity ramp over the period
      return t;
    case 1: // ease-in (quad): t²
      return (t * t) >> 8;
    case 2: // ease-out (quad): 1 - (1-t)²
      return 255 - (((255 - t) * (255 - t)) >> 8);
    case 3: // ease-inout (quad)
      return t < 128
        ? (2 * t * t) >> 8
        : 255 - ((2 * (255 - t) * (255 - t)) >> 8);
    case 4: // sin loop
      return SIN_LUT[t];
    case 5: // triangle loop: up then down
      return t < 128 ? t << 1 : (255 - t) << 1;
    case 6: // square loop: 50% duty (another :duty is a table)
      return t < 128 ? 0 : 255;
    default: {
      const table = tables?.[id - CURVE_TABLE_ID0];
      return table ? (table[t] - TABLE_ZERO) << 1 : t;
    }
  }
}

// sweepValue(from, to, unit): from + trunc((to-from)·unit / 256), truncating
// toward zero (a magnitude multiply, then the sign — mmlispseq.c sweep_value).
// A table's unit may lie outside 0..256, and the value with it outside
// from..to: the per-target clamp at the register write bounds it.
export function sweepValue(from, to, unit) {
  const p = (to - from) * unit;
  return from + (p < 0 ? -((-p) >> 8) : p >> 8);
}

// Per-frame phase increment (8.8→16-bit phase) for a sweep of `len` frames.
// Loop: one full period over `len` frames. One-shot: reaches ~full at the last
// frame (endpoint is forced to `to` on completion, so the residue is harmless).
export function sweepStep(len, loop) {
  const n = Math.max(1, len | 0);
  if (loop) return Math.min(0xffff, Math.floor(65536 / n));
  return n <= 1 ? 0 : Math.min(0xffff, Math.floor(65536 / (n - 1)));
}

// A sweep's value on its `frame`-th frame as written (0 = the frame the
// sweep starts), stepped as the driver steps it: the phase accumulates
// `sweepStep` per frame into the curve — computed, or its table — and a
// one-shot writes `to` exactly from its last frame on. Every player of a
// sweep, the preview on any machine, reads it here.
export function sweepFrameAsWritten(curve, params, from, to, len, loop, frame) {
  if (!loop && frame >= len - 1) return to;
  const t = ((frame * sweepStep(len, loop)) & 0xffff) >> 8;
  const unit = curveComputed(curve, params)
    ? curveUnit8(curveId(curve), t)
    : curveUnit8(CURVE_TABLE_ID0, t, [curveTable(curve, params)]);
  return sweepValue(Math.round(from), Math.round(to), unit);
}

// ── PCM levels (driver.md §14.1) ──────────────────────────────────────────
// A voice's level is a right shift of its 8-bit sample, on a 6 dB grid: the
// engine reads the sample through one of eight level pages (the host picks
// the page, drv/tools/pairs-model.mjs levelPage). vel and vol compose into the voice's
// shift; master is a shift of its own that the host adds when it picks the
// page, so it is common to every voice at no cost to the engine.
//
// How far vel + vol may attenuate a voice. Past 4 the sample keeps 3 bits or
// fewer — quantisation noise, not a quieter sample — so the level CLAMPS here
// rather than mutes: vel alone never silences a voice.
// Mirrored by MML_PCM_MAX_SHIFT in drv/68k/mmlispseq.h (the c-gate diffs the
// two slot streams, so they cannot drift apart silently).
export const PCM_MAX_SHIFT = 4;

// Master's own ceiling: 6 steps, -36 dB. `master 12..1` share the bottom rung.
export const PCM_MASTER_MAX_SHIFT = 6;

// Voice shift + master shift at which the voice is MUTED rather than played:
// 7 leaves a single bit of the sample. With `vol 0` and `master 0` it is one of
// the three hard mutes.
export const PCM_TOTAL_MAX_SHIFT = 7;

// ── Duration operand (mmb.md §7.2) ────────────────────────────────────────
const DUR_HOLD = 0x00; // indefinite hold (len=0 note)
const DUR_EXT = 0xff; // extended: u16le follows

// Encode a tick duration to operand bytes. 0 = indefinite hold; 1–254 = one
// byte; 255–65535 = 0xFF followed by u16le. Throws above 65535 (the exporter is
// expected to keep note lengths within one u16, well beyond any musical value).
export function encodeDuration(ticks) {
  const t = Math.round(Number(ticks));
  if (!(t >= 0) || t > 0xffff) {
    throw new RangeError(`duration out of range: ${ticks}`);
  }
  if (t === 0) return [DUR_HOLD];
  if (t <= 0xfe) return [t];
  return [DUR_EXT, t & 0xff, (t >> 8) & 0xff];
}

// Read a duration operand from a byte array (or DataView-like with [] access) at
// `offset`. Returns { ticks, next } where ticks === 0 marks an indefinite hold
// and `next` is the offset just past the operand.
export function readDuration(bytes, offset) {
  const b0 = bytes[offset];
  if (b0 === DUR_HOLD) return { ticks: 0, next: offset + 1 };
  if (b0 === DUR_EXT) {
    const lo = bytes[offset + 1];
    const hi = bytes[offset + 2];
    return { ticks: lo | (hi << 8), next: offset + 3 };
  }
  return { ticks: b0, next: offset + 1 };
}

// ── Tempo (mmb.md §7.5) ───────────────────────────────────────────────────
// Per-frame tick increment in 8.8 fixed point:
// round(bpm × 96 × 256 / (frameHz × 60)). At 60 Hz that is round(bpm × 512/75)
// — 120 → 819, 150 → 1024 (exact); at 50 Hz it is exactly 6/5 of it, which is
// how a PAL-baked score keeps its musical tempo on a 50 Hz frame clock.
export function bpmToTickIncrement(bpm, frameHz = FRAME_HZ_NTSC) {
  return Math.round((Number(bpm) * PPQN * 256) / (frameHz * 60));
}

/** The inverse, for reading a running increment back as a tempo. */
export function tickIncrementToBpm(inc, frameHz = FRAME_HZ_NTSC) {
  return (Number(inc) * frameHz * 60) / (PPQN * 256);
}

// ── The light engine's sample bank (docs/mmb.md §10) ──────────
// One engine image per PCM voice count, each with its own DAC rate. A bank is
// baked for the image its score plays on: every (sample, note) resampled to
// the rate at which that note advances one byte a DAC sample, and padded with
// silence to whole 16-sample blocks so the engine's block edge never cuts a
// shot short. Loops are not unrolled — the sequencer sends loop points as they
// are, rounded to blocks (live/src/driver/pcm-model.js pcmLoopPoints).
// The engine's block size and the bank's entry size are the engine model's
// (live/src/driver/pcm-model.js) and re-exported here, so the format tables and the
// model it describes cannot drift apart.
export { PCM_BLOCK, SAMPLE_ENTRY_SIZE, SAMPLE_FLAG } from "./pcm-model.js";
/** The rate to resample to so `note` advances one byte a sample at `rateHz`. */
export function pcmBakeRateAt(note, rateHz) {
  return rateHz / Math.pow(2, (note - 60) / 12);
}
/** The stamp a bank baked at `rateHz` carries, and what a loader checks. */
export const pcmBankStamp = (rateHz) => Math.round(rateHz) & 0xffff;

// A PCM point a `$slot` gives is milliseconds (language.md §8), which the
// driver takes to the image's bytes with one 16-bit multiply: by the bytes a
// millisecond is at the image's stamp, 8.8 (opcodes.md §7; mmlispseq.c
// slot_value). The preview reads a slot by the same rule.
export const pcmMsK = (stamp) => Math.floor((stamp * 256) / 1000);
export const pcmMsBytes = (ms, stamp) => (Math.max(0, Math.min(0x7fff, Math.round(ms))) * pcmMsK(stamp)) >> 8;
