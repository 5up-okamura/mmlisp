import { bankedEngineImage } from "./engine-banked-images.js";
// ---------------------------------------------------------------------------
// MMB v0.5 export
//
// Lowers compiled IR (docs/ir.md) into the MMB binary container (docs/mmb.md,
// docs/opcodes.md) the 68000 sequencer reads in place. Follows the
// export-vgm.js pattern: pure function, IR in → Uint8Array out, plus a
// diagnostics list for everything the stream cannot carry as written (a
// slot-fed curve param baked to its init, a macro it cannot lower) so the
// caller can warn instead of silently degrading. What the driver would play
// otherwise than written is an error, and an error is no file: it throws.
//
// Key lowerings (see docs/opcodes.md):
// - Time: tick-stamped IR events → delta/duration stream. NOTE_ON/REST/TIE/
//   PCM_NOTE_ON advance the clock; clock gaps (e.g. notes dropped by :prio
//   flattening) are filled with synthesized RESTs.
// - vel/gate: NOTE_ON carries {note, dur}; vel and gate become
//   sticky track state via PARAM_SET VEL / PARAM_SET GATE (gate in eighths of
//   dur). A gate that is not an exact eighth uses NOTE_ON_EX with an absolute
//   tick gate.
// - Pitch: note names → u8 MIDI at compile time (pitchToMidi).
// - Tempo: BPM → 8.8 tick increment (bpmToTickIncrement); BPM is metadata.
// - Sweep lengths: IR tick lengths → frames (at the score's frame rate) at the
//   tempo active at the event's tick (ir/timing.js songTempo; an effect's part on its own).
// ---------------------------------------------------------------------------

import {
  MAGIC,
  VERSION_MAJOR,
  VERSION_MINOR,
  HEADER_SIZE,
  SECTION_ID,
  SECTION_FLAG,
  TRACK_FLAG,
  MAX_TRACKS,
  TRIG_ID_MAX,
  OPCODE,
  TARGET_ID,
  targetWidth,
  curveId,
  CURVE_ID,
  curveComputed,
  curveTable,
  CURVE_TABLE_ID0,
  CURVE_TABLE_MAX,
  resolveChannelId,
  encodeDuration,
  bpmToTickIncrement,
  pcmBakeRateAt,
  pcmBankStamp,
  PCM_BLOCK,
  SAMPLE_FLAG,
  HEADER_PCM_VOICES_SHIFT,
  HEADER_FLAG,
  VAL_SLOTS,
  CONTROL_STACK,
  MACRO_BINDS,
  TABLE_ENTRIES,
} from "./mmb.js";
import { pitchToMidi, YM2612_MASTER_CLOCK } from "../ir/pitch.js";
import { LOOP_COUNT_MAX } from "../ir/ranges.js";
import { clampForTarget } from "../ir/words.js";
import { sampleCurveUnit } from "../ir/curves.js";
import { FRAME_HZ_NTSC, FRAME_HZ_PAL, songTempo, tempoMap } from "../ir/timing.js";
import { VEL_FINE, VEL_FINE_MAX } from "../ir/levels.js";

// The PCM point targets (:loop-* and :pcm-*), and the largest byte offset one
// can name: the bank's usable window (the top page is the silence a parked
// voice reads).
const PCM_LOOP_TARGETS = new Set(["LOOP_START", "LOOP_END", "LOOP_LEN",
  "RANGE_START", "RANGE_END", "RANGE_LEN"]);
const PCM_LOOP_MAX = 0x7f00;
import { dedupEventStream } from "./mmb-dedup.js";
import { planVoices, VOICE_TARGETS } from "./mmb-voices.js";
import { engineImage } from "./engine-images.js";
import { applySampleEffects, quantizeS8 } from "../audio/sample-fx.js";

// NOTE_ON macro spec key → target name (opcodes.md §7). Most keys uppercase
// directly (vol→VOL, fm_tl1→FM_TL1, note_semi→NOTE_SEMI); velMacro/pitchMacro
// are the two irregular ones.
function macroKeyToTarget(key) {
  if (key === "velMacro") return "VEL";
  if (key === "pitchMacro") return "NOTE_PITCH";
  return key.toUpperCase();
}

// NOTE_ON macro spec keys — snapshotted per note; the exporter diffs them into
// sticky MACRO_SET / MACRO_CLEAR (driver.md §13.1). Unlowered forms still warn.
export const MACRO_ARG_KEYS = new Set([
  "pitchMacro",
  "velMacro",
  "note_semi",
  "keyon",
  "pan",
  "noise_mode",
  "noise_rate",
  "snap",
  "lfo_sync",
  "vol",
  "master",
  "lfo_rate",
  ...Array.from({ length: 16 }, (_, i) => `val${i}`), // a def-val's :name
  "fm_alg",
  "fm_fb",
  "fm_ams",
  "fm_fms",
  ...[1, 2, 3, 4].flatMap((op) => [
    `fm_tl${op}`,
    `fm_ar${op}`,
    `fm_dr${op}`,
    `fm_sr${op}`,
    `fm_rr${op}`,
    `fm_sl${op}`,
    `fm_ml${op}`,
    `fm_dt${op}`,
    `fm_ks${op}`,
    `fm_amen${op}`,
    `fm_ssg${op}`,
  ]),
]);

// ── Loop-invariant VOICE_SET hoist ─────────────────────────────────────────
// mucom-style scores carry the voice at the loop head (`#loop @psg003`), so every
// iteration re-applies the same 29 registers. Change-only suppression drops all of
// those chip writes, but the sequencer still walks the whole entry against its
// shadow on every pass, for every track that does it (driver.md §10.1).
//
// When the loop body cannot disturb the channel's voiced state, that VOICE_SET can
// be emitted BEFORE the marker: pass 1 still applies it and the backward JUMP lands
// after it. MARKER itself writes no register, so moving a VOICE_SET across it
// cannot reorder any chip write — the register trace is unchanged, which is what
// the drv gate asserts.
//
// Returns Map<trackIndex, Map<markerEventIndex, voiceEmitEventIndex>>.
export function planLoopHoists(ir, plans) {
  const hoists = new Map();
  const tracks = ir.tracks ?? [];
  for (let ti = 0; ti < tracks.length; ti++) {
    const plan = plans.get(ti);
    if (!plan) continue;
    const events = tracks[ti].events ?? [];

    // First occurrence wins, matching the encoder's markerOffsets.
    const markerAt = new Map();
    events.forEach((ev, i) => {
      if (ev.cmd !== "MARKER") return;
      const id = ev.args?.id;
      if (id == null || markerAt.has(id)) return;
      markerAt.set(id, i);
    });

    const candidates = new Map(); // marker event index → voice emit event index
    const rejected = new Set();
    const motion = voicedMotion(events);
    for (let j = 0; j < events.length; j++) {
      const ev = events[j];
      if (ev.cmd !== "JUMP") continue;
      const m = markerAt.get(ev.args?.to);
      if (m === undefined || m >= j) continue; // backward jumps only
      // The VOICE_SET has to sit immediately after the marker at the same tick:
      // with anything in between, hoisting would reorder that event's writes.
      const v = m + 1;
      if (!plan.emit.has(v) || events[v]?.tick !== events[m].tick) continue;
      // A macro tail from before the loop may still be writing a voiced
      // register when iteration 2 comes round: the head VOICE_SET stays.
      if (motion[m] || voicedStateDisturbed(events, m + 1, j, plan, v)) rejected.add(m);
      else candidates.set(m, v);
    }
    for (const m of rejected) candidates.delete(m); // any dirty path un-hoists
    if (candidates.size) hoists.set(ti, candidates);
  }
  return hoists;
}

// ── Repeated VOICE_SET elision ──────────────────────────────────────────────
// A snippet that carries its voice — `(def hh voice c)` played `hh hh hh` —
// re-applies the same entry at every note. Change-only suppression already
// keeps those writes off the chip, but each one is 2 stream bytes and a walk of
// the 29-byte entry against the shadow on the 68000. A VOICE_SET is dropped when
// the channel is known to hold that voice already: the same track set the same
// entry last, and nothing since could have moved a voiced register — nor a
// macro tail from before it (voicedMotion).
//
// "Known" is conservative. No control flow between the two (a marker, a jump or
// a counted loop's edge: arriving from elsewhere, the state is not the linear
// one); the channel is this track's alone in the song (CH3's group, a :prio
// layer and fm6 beside PCM are left alone). An effect over the channel is fine:
// it plays over a ghost and the restore puts the part's voice back (driver.md
// §2.5). The register trace is unchanged — the ab-gate asserts it.
//
// Returns Map<trackIndex, Set<voiceEmitEventIndex>> of the VOICE_SETs to drop.
const VOICE_FLOW_CMDS = new Set(["MARKER", "JUMP", "LOOP_BEGIN", "LOOP_END", "LOOP_BREAK"]);
export function planVoiceRepeats(ir, plans) {
  const tracks = ir.tracks ?? [];
  const channelOf = (t) => t.scoreChannel ?? t.channel;
  const songTracksOn = new Map(); // channel → song tracks on it
  for (const t of tracks) {
    if (t.se) continue;
    const ch = channelOf(t);
    songTracksOn.set(ch, (songTracksOn.get(ch) ?? 0) + 1);
  }
  const hasPcm = tracks.some((t) => /^pcm/.test(channelOf(t) ?? ""));
  const elide = new Map();
  for (let ti = 0; ti < tracks.length; ti++) {
    const plan = plans.get(ti);
    if (!plan) continue;
    const t = tracks[ti];
    const ch = channelOf(t) ?? "";
    if (/^fm3/.test(ch) || (ch === "fm6" && hasPcm)) continue;
    if (!t.se && songTracksOn.get(ch) !== 1) continue;
    const events = t.events ?? [];
    const emits = [...plan.emit.keys()].sort((x, y) => x - y);
    const motion = voicedMotion(events);
    const drop = new Set();
    for (let k = 1; k < emits.length; k++) {
      const prev = emits[k - 1], at = emits[k];
      if (plan.emit.get(prev) !== plan.emit.get(at) || motion[at]) continue;
      let flow = false;
      for (let e = prev + 1; e < at && !flow; e++) flow = VOICE_FLOW_CMDS.has(events[e].cmd);
      if (flow || voicedStateDisturbed(events, prev + 1, at - 1, plan, null)) continue;
      drop.add(at);
    }
    if (drop.size) elide.set(ti, drop);
  }
  return elide;
}

// Is a voiced register possibly still being written when event i is reached,
// by a macro begun on an earlier note? A macro on an op param / ALG / FB keeps
// its slot writing after the note, for a length that is not a compile-time
// fact, which makes a later VOICE_SET's write real again — so neither the
// hoist nor the repeat elision may remove one past it. Conservative: taken as
// live for the rest of the track. (A sweep needs no such scan: the next
// VOICE_SET ends it, driver.md §10.) Returns motion[i] for every event index.
function voicedMotion(events) {
  const motion = new Array(events.length);
  let macro = false;
  for (let i = 0; i < events.length; i++) {
    motion[i] = macro;
    const ev = events[i];
    if (ev.cmd !== "NOTE_ON") continue;
    for (const key of Object.keys(ev.args ?? {})) {
      if (MACRO_ARG_KEYS.has(key) && VOICE_TARGETS.has(macroKeyToTarget(key))) macro = true;
    }
  }
  return motion;
}

// Can anything in events[from..to] leave the channel's voiced registers different
// from what the loop-head VOICE_SET left them? Conservative: unknown means yes.
function voicedStateDisturbed(events, from, to, plan, hoistedEmit) {
  for (let k = from; k <= to && k < events.length; k++) {
    const ev = events[k];
    if (plan.drop.has(k)) {
      // Coalesced burst member. Only a *second* voice change matters: then
      // iteration 2 does need the head VOICE_SET back.
      if (plan.emit.has(k) && k !== hoistedEmit) return true;
      continue;
    }
    const a = ev.args ?? {};
    switch (ev.cmd) {
      case "PARAM_SET":
      case "PARAM_ADD":
      case "PARAM_MUL":
      case "PARAM_FROM_VAL":
      case "PARAM_SWEEP":
      case "PARAM_SWEEP_STOP":
        if (VOICE_TARGETS.has(a.target)) return true;
        break;
      case "NOTE_ON":
        // A macro on an op param keeps writing that register and where it stops
        // is not a compile-time fact, so treat its presence as disturbed.
        for (const key of Object.keys(a)) {
          if (MACRO_ARG_KEYS.has(key) && VOICE_TARGETS.has(macroKeyToTarget(key))) {
            return true;
          }
        }
        break;
      default:
        break;
    }
  }
  return false;
}

// ── Small byte-writer over a growable array ───────────────────────────────
class Writer {
  constructor() {
    this.bytes = [];
  }
  get length() {
    return this.bytes.length;
  }
  u8(v) {
    this.bytes.push(v & 0xff);
  }
  u16(v) {
    this.bytes.push(v & 0xff, (v >> 8) & 0xff);
  }
  u32(v) {
    this.bytes.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  }
  i8(v) {
    this.bytes.push(v & 0xff);
  }
  i16(v) {
    this.bytes.push(v & 0xff, (v >> 8) & 0xff);
  }
  raw(arr) {
    for (const b of arr) this.bytes.push(b & 0xff);
  }
  patchU16(at, v) {
    this.bytes[at] = v & 0xff;
    this.bytes[at + 1] = (v >> 8) & 0xff;
  }
  align2() {
    if (this.bytes.length % 2) this.bytes.push(0);
  }
}

function ticksToFrames(ticks, bpm, frameHz) {
  // frames = ticks × secsPerTick × frameHz = ticks × frameHz × 60 / (bpm × 96)
  return Math.max(1, Math.round((Number(ticks) * frameHz * 60) / (bpm * 96)));
}

// Timer A period from Hz (same formula as chips/opn-fm.js timerAOf).
function hzToTimerA(hz) {
  const safeHz = Math.max(52, Math.min(53270, Number(hz) || 52));
  const ta = Math.round(1024 - YM2612_MASTER_CLOCK / (144 * safeHz));
  return Math.max(0, Math.min(1023, ta));
}

function midiNote(pitch) {
  const midi = Math.round(pitchToMidi(pitch ?? "c4"));
  return Math.max(0, Math.min(127, midi));
}

/**
 * Encode compiled IR into an MMB v0.5 byte stream.
 *
 * @param {object} ir - compiled IR (compileMMLisp().ir)
 * @param {{ compilerVersion?: string,
 *           samples?: Record<string, { data: Float32Array,
 *             baseRate?: number }> }} [opts]
 *   `samples` supplies each sample's decoded mono slice (-1..1, at baseRate)
 *   keyed by sample name; the bank applies the def's `:fx` chain, bakes
 *   and quantizes it. When given (and PCM events exist) a SAMPLE_BANK section
 *   is emitted.
 * @returns {{ bytes: Uint8Array, diagnostics: Array<{severity, code, message, track?}> }}
 * @throws {RangeError} when the event stream overflows the u16 offset space
 *   (one 32KB bank window; mmb.md §12).
 * @throws {Error} when the score has an export error (a loop past the
 *   driver's count, a note with no baked sample …): every error's message,
 *   and `diagnostics` on the error.
 */
// A (break) in a repeat-1 loop: its only pass is its last, so it always exits
// there and nothing between it and the LOOP_END can ever play. The loop itself
// is not emitted (repeat 1 needs none), so a LOOP_BREAK there would act on the
// enclosing loop instead — drop the break and its dead tail from the IR before
// anything plans on it. IR ticks are pass-1 ticks, so everything after the
// tail moves earlier by the tail's length, as the player's expansion does.
function dropRepeatOneBreakTails(ir) {
  const tracks = (ir.tracks ?? []).map((t) => {
    const events = t.events ?? [];
    const single = new Set(
      events.filter((e) => e.cmd === "LOOP_END" && (e.args?.repeat ?? 1) < 2).map((e) => e.args?.id),
    );
    if (!single.size) return t;
    const kept = [];
    let dead = null; // { id, tick } of the break whose tail is being dropped
    let shift = 0;
    for (const e of events) {
      if (dead !== null) {
        if (e.cmd !== "LOOP_END" || e.args?.id !== dead.id) continue;
        shift += e.tick - dead.tick;
        dead = null;
      } else if (e.cmd === "LOOP_BREAK" && single.has(e.args?.id)) {
        dead = { id: e.args.id, tick: e.tick };
        continue;
      }
      kept.push(shift ? { ...e, tick: e.tick - shift } : e);
    }
    return { ...t, events: kept };
  });
  return { ...ir, tracks };
}

const scoreFrameHz = (ir) => (ir.metadata?.frameHz === FRAME_HZ_PAL ? FRAME_HZ_PAL : FRAME_HZ_NTSC);

// A score's sample bank: the image it is baked for, its plan (the entries a
// PCM_NOTE_ON names) and, for a score with a bank of its own, the bank. The
// export's first step and all the preview needs (`encodeSampleBank`) — so a
// limit of the event stream is never the bank's. `diagnostics` is the list the
// plan's later lookups (`idFor`) keep writing to: the export takes it as its own.
function scoreBank(ir, opts, frameHz, multibank = !!opts.multibank, auto = false) {
  const diagnostics = [];
  const diag = (severity, code, message, track = null) =>
    diagnostics.push({ severity, code, message, ...(track ? { track } : {}) });
  // THE ENGINE IMAGE (docs/driver.md §5): one per PCM voice count,
  // each with its own DAC rate. The score's count is `metadata.pcmVoices` when
  // the compiler states it, otherwise the highest pcmN channel it uses — and
  // the bank is baked at that image's rate.
  const pcmVoices = scorePcmVoices(ir);
  const rateHz = (multibank ? bankedEngineImage(Math.max(1, pcmVoices), frameHz) : engineImage(pcmVoices, frameHz)).rateHz;
  // The single-bank bake below overflowed and came back here as multi-bank:
  // say so, and at what rate — a one-voice song drops from 14.4 to 10.1 kHz.
  if (auto)
    diag("info", "I_MMB_MULTIBANK",
      `sample bank exceeds one 32 KB bank; exported as multi-bank PCM, baked at ${Math.round(rateHz)} Hz (docs/pcm-multibank.md)`);
  // A BUNDLE (drv/tools/bundle.mjs) hands every score the same builder, so N
  // songs plan into one bank and this score emits none of its own. The bank is
  // baked at one image's rate and a score names its image by its voice count,
  // so every score in a bundle must agree with the builder — the bundle raises
  // each score's count to the bundle's, and this is the check behind it.
  let bankPlan = null;
  if (opts.bankBuilder) {
    if (opts.bankBuilder.rateHz !== rateHz) {
      diag("error", "E_MMB_BANK_RATE",
        `score is baked for the ${pcmVoices}-voice image (${rateHz} Hz) but the shared bank is `
          + `${opts.bankBuilder.rateHz} Hz; every score in a bundle needs the same PCM voice count`);
    }
    if (opts.samples) bankPlan = opts.bankBuilder.plan(ir, opts.samples, diag, collectPcmUsage(ir));
  } else if (opts.samples) {
    bankPlan = buildSampleBank(ir, opts.samples, diag, collectPcmUsage(ir), rateHz);
  }
  const usesPcm = (ir.tracks ?? []).some((t) =>
    (t.events ?? []).some((e) => e.cmd === "PCM_NOTE_ON"),
  );
  // A bundled score's bank is finished once, by the bundle, after every score
  // has planned into it: nothing of its own here.
  let sampleBank = null;
  if (usesPcm && opts.samples && !opts.bankBuilder) {
    // The bank is its own window too: `pcm_note_on` reads the low u16 of an
    // entry's offset and addresses blobs from the window base, so anything past
    // 32KB wraps and plays another sample's bytes. Same wall as the MMB, and
    // the same reserved way out (WIDE_OFFSETS, mmb.md §12) — refuse rather than
    // ship a ROM that plays garbage. A mucom bank import is the usual way to
    // hit it: trim `:frames`, drop unused samples, or lower `:rate`.
    //
    // THE BANK IS A WHOLE 32 KB, AND ITS TOP PAGE IS SILENCE (mmb.md §10). A
    // PCM voice parks at window $FF00 when its sample ends and reads from there
    // until the next start (driver.md §5.3), so bank offset $7F00..
    // $7FFF must be zero (the bank holds signed bytes; 0 is silence) — whatever
    // rescomp happens to place after the blob in ROM is not. That is why the
    // payload may reach $7F00 only, and why the file is padded to $8000.
    const SILENCE_PAGE = 0x7f00;
    if (multibank) {
      sampleBank = packBankedSamples(Uint8Array.from(bankPlan.bytes));
    } else if (bankPlan.bytes.length > SILENCE_PAGE) {
      if (opts.multibank !== false) return scoreBank(ir, opts, frameHz, true, true);
      throw new RangeError(
        `sample bank is ${bankPlan.bytes.length} bytes; exceeds the ${SILENCE_PAGE} bytes ` +
          `below the 32KB window's silence page by ${bankPlan.bytes.length - SILENCE_PAGE}`,
      );
    } else {
      sampleBank = new Uint8Array(0x8000);
      sampleBank.set(bankPlan.bytes, 0);
    }
  }
  return { pcmVoices, multibank, rateHz, bankPlan, sampleBank, usesPcm, diagnostics };
}

/**
 * The score's sample bank alone — what the preview plays its PCM from. The
 * same bake an export does, without the event stream.
 * @returns {{ sampleBank: Uint8Array | null, pcmEntryIds: Record<string, number> | null }}
 */
export function encodeSampleBank(ir, samples) {
  const { sampleBank, bankPlan } = scoreBank(dropRepeatOneBreakTails(ir), { samples }, scoreFrameHz(ir));
  return { sampleBank, pcmEntryIds: bankPlan ? bankPlan.entryIds : null };
}

export function encodeMmb(ir, opts = {}) {
  // MMB is MMLispDRV's, the Mega Drive's driver; another target's score is
  // delivered as VGM (docs/roadmap.md).
  const target = ir.metadata?.target;
  if (target && target !== "md")
    throw new Error(`MMB is the Mega Drive driver's format; a :target ${target} score exports as VGM`);
  ir = dropRepeatOneBreakTails(ir);

  // The video standard this score was COMPILED for (driver.md §3.3). Everything
  // counted in frames — the tempo increment, macro and sweep lengths — is baked
  // for it, and the header carries it so a loader can refuse a PAL score on an
  // NTSC machine. It comes from the IR, not from an option: `Nf` note lengths
  // are already ticks by now, so baking for a clock the compile did not target
  // would silently retime them.
  const frameHz = scoreFrameHz(ir);

  // Sweep and tempo lengths go ticks → frames at the song's tempo at the
  // event's tick (ir/timing.js songTempo).
  const { bpmAt } = songTempo(ir.tracks, frameHz);
  const valSlots = new Map(
    (ir.metadata?.vals ?? []).map((v) => [v.name, v.slot]),
  );
  // The sample bank is PLANNED first, before the event stream, because baking
  // splits one sample into several entries and PCM_NOTE_ON has to name the one
  // its note belongs to (driver.md §14.2). `sampleIds` survives for diagnostics
  // — it is what tells a bad `:sample` name from a note the plan skipped.
  const { pcmVoices, multibank, rateHz, bankPlan, sampleBank, usesPcm, diagnostics } = scoreBank(ir, opts, frameHz);
  const diag = (severity, code, message, track = null) =>
    diagnostics.push({ severity, code, message, ...(track ? { track } : {}) });
  const sampleIds = new Map(
    (ir.metadata?.samples ?? []).map((s, i) => [s.name, i]),
  );

  // THE PCM POINTS travel as seconds in the IR and as byte offsets into
  // the playing blob on the wire. The engine plays one byte a sample, so the
  // conversion is one multiply by the image's rate — no per-sample knowledge,
  // and the result is at most the usable window, so it fits i16.
  const targetValue = (target, v) =>
    PCM_LOOP_TARGETS.has(target)
      ? Math.max(0, Math.min(PCM_LOOP_MAX, Math.round(Number(v ?? 0) * rateHz)))
      : Math.round(clampForTarget(target, Number(v ?? 0)));

  // A sweep's curve as the stream's byte (opcodes.md §8): a computed shape's
  // id, else 8 + its table's index in CURVE_TABLE, a table a content. A
  // slot-fed :rate moves the curve as it plays, which no table holds: the
  // table is the curve at :rate 1, said once a curve.
  const curveTables = new Map();
  const lowered = new Set();
  const sweepCurve = (a, trackLabel) => {
    if (curveComputed(a.curve, a.params)) return curveId(a.curve);
    if (a.dyn?.rate != null && !lowered.has(a.curve)) {
      lowered.add(a.curve);
      diag("warning", "W_MMB_CURVE_LOWERED",
        `a sweep on ${a.curve} with a :rate from a slot: the driver plays it at :rate 1`, trackLabel);
    }
    const table = curveTable(a.curve, a.params);
    const key = table.join(",");
    if (!curveTables.has(key)) {
      if (curveTables.size >= CURVE_TABLE_MAX)
        throw new RangeError(`the score's sweeps have more than ${CURVE_TABLE_MAX} curves of their own`);
      curveTables.set(key, { index: curveTables.size, table });
    }
    return CURVE_TABLE_ID0 + curveTables.get(key).index;
  };

  // Resolve a dynamic-value source name to a slot id (0xFF = $time).
  const slotId = (src, trackLabel) => {
    if (src === "$time") return 0xff;
    if (valSlots.has(src)) return valSlots.get(src) & 0xff;
    diag(
      "warning",
      "W_MMB_UNKNOWN_SLOT",
      `unknown value slot "${src}"; event skipped`,
      trackLabel,
    );
    return null;
  };

  // ── Macro registry (MACRO_TABLE §0x0007) ────────────────────────────────
  // Every distinct lowered macro is interned once and referenced by id from
  // MACRO_SET. Lowers the `steps`, `curve`, and `stages` forms onto i8 targets
  // that ride the PARAM_SET apply path; curve/stages are pre-sampled at the
  // :step clock (driver.md §13). NOTE_PITCH carries i16 values (flags bit0);
  // NOTE_SEMI and KEYON are macro-only targets the driver resolves itself. A
  // slot-fed curve param is baked to the slot's init (W_MMB_DYN_BAKED).
  const macroRegistry = new Map(); // canonical key → { id, target, flags, step, loopStart, release, values }

  // The :step clock: frames (default 1f), or ticks of the note's track (flags
  // bit3, driver.md §13.2) — a tick-clocked macro's lengths are ticks too
  // (mmlisp2ir resolveMacroLen), so the units below are the clock's own.
  const macroStep = (spec, target, trackLabel) => {
    const tick = spec.step?.unit === "tick";
    const v = spec.step?.unit ? Number(spec.step.value) : 1;
    if (v > 255)
      diag("warning", "W_MMB_MACRO_STEP_LONG",
        `${target} macro :step of ${v} ${tick ? "ticks" : "frames"} cut to 255`, trackLabel);
    return { step: Math.max(1, Math.min(255, Math.round(v))), tick };
  };

  // The score's velocity on the wire: eighths of a step, like a :vel macro's
  // samples (driver.md §7.1) — an authored vel is a whole step, a delay tap's
  // computed one need not be.
  const velOnWire = (v) =>
    Math.max(0, Math.min(VEL_FINE_MAX, Math.round(clampForTarget("VEL", Number(v ?? 15)) * VEL_FINE)));

  // One macro sample on the wire: the target's integer, clamped. A :vel
  // sample is in eighths of a step (driver.md §7.1) — the level tables are
  // that fine, so a fade is not cut to the 16 score steps.
  const macroSample = (target, v) =>
    target === "VEL" ? velOnWire(v) : clampForTarget(target, Math.round(v));

  // Sample one curve into an integer value array, clamped to the target.
  const sampleCurveValues = (spec, target, count, phaseAt) => {
    const from = Number(spec.from ?? 0);
    const to = Number(spec.to ?? 0);
    const out = [];
    for (let i = 0; i < count; i++) {
      const unit = sampleCurveUnit(spec.curve ?? "linear", phaseAt(i), spec.params);
      out.push(macroSample(target, from + (to - from) * unit));
    }
    return out;
  };

  // Lower one IR macro spec → { flags, step, loopStart, release, values } | null.
  const lowerMacro = (spec, target, trackLabel) => {
    const { step, tick } = macroStep(spec, target, trackLabel);
    const lowered = lowerMacroOn(spec, target, trackLabel, step, tick);
    return lowered && { ...lowered, tick };
  };

  // A slot-fed curve param the driver does not read at note-on is baked to the
  // slot's init (language.md §10): what the preview plays while the slot stays
  // there. A `:len` slot counts in its own `:unit`, put on the macro's clock at
  // the score's opening tempo.
  const valsByName = new Map((ir.metadata?.vals ?? []).map((v) => [v.name, v]));
  const bakeDyn = (o, tick, label) => {
    if (!o?.dyn) return o;
    const d = o.dyn;
    const init = (n) => Number(valsByName.get(n)?.init ?? 0);
    const out = { ...o };
    delete out.dyn;
    if (d.from != null) out.from = init(d.from);
    if (d.to != null) out.to = init(d.to);
    if (d.rate != null) out.params = { ...(o.params ?? {}), rate: init(d.rate) };
    if (d.len != null) {
      const n = Math.max(1, init(d.len));
      const inTicks = valsByName.get(d.len)?.unit === "tick";
      const bpm = bpmAt(0);
      out.frames = tick
        ? (inTicks ? n : Math.max(1, Math.round((n * bpm * 96) / (frameHz * 60))))
        : (inTicks ? ticksToFrames(n, bpm, frameHz) : n);
      out.lenFrames = !tick;
    }
    diag("warning", "W_MMB_DYN_BAKED",
      "a slot-fed curve param is baked to the slot's init on MMB (only an inline sweep's :from/:to are read live)", label);
    return out;
  };

  // A curve length in the clock's units: frames, or ticks for a tick clock
  // (lenFrames then false). Null when it is not in them — no :len.
  const clockLen = (o, tick) =>
    o.frames == null || !!o.lenFrames === tick ? null : Math.max(1, Math.round(Number(o.frames)));

  const lowerMacroOn = (spec, target, trackLabel, step, tick) => {
    const skip = (why) => {
      diag("warning", "W_MMB_MACRO_SKIPPED", `${target} macro ${why}; dropped`, trackLabel);
      return null;
    };
    spec = bakeDyn(spec, tick, trackLabel);
    if (spec.type === "stages")
      spec = { ...spec, stages: (spec.stages ?? []).map((st) => bakeDyn(st, tick, trackLabel)) };

    if (spec.type === "steps") {
      // Round + clamp at the binding site (§2.2): a no-op for the integer step
      // vectors the parser already clamps, and the quantization point for the
      // float values a signal⊕signal materialization produces. Hold sentinels
      // (null) pass through untouched.
      const values = (spec.steps ?? []).map((v) =>
        v == null ? null : macroSample(target, v),
      );
      if (values.length === 0) return null;
      if (values.length > 255) return skip(`has ${values.length} steps, over the 255 a macro holds`);
      return {
        step,
        loopStart: spec.loopIndex == null ? 0xff : spec.loopIndex,
        release: spec.releaseIndex == null ? 0xff : spec.releaseIndex,
        values,
      };
    }

    if (spec.type === "curve") {
      // Tick/Nf `:len` is resolved to a frame count upstream (mmlisp2ir
      // resolveMacroLen); a curve reaching here without one has no `:len`.
      const baseFrames = clockLen(spec, tick);
      if (baseFrames == null) return skip("requires a :len");
      // `:wait N` (docs §11) is a pre-delay: hold the base value for waitFrames
      // (as `null` hold-sentinel steps) before the curve, so it lowers to the
      // same value blob shape the player/driver already skip. `:wait key-off` on
      // a single curve has no MMB form (release is a stages concept).
      if (spec.waitKeyOff)
        return skip("(:wait key-off) on a single curve is not lowered; use stages");
      const wait = tick ? spec.waitTicks : spec.waitFrames;
      const waitSteps = Math.min(254, Math.max(0, Math.round(Number(wait ?? 0) / step)));
      const hold = Array.from({ length: waitSteps }, () => null);
      const room = 255 - waitSteps;
      // A curve is pre-sampled every `step` frames (driver.md §13). A loop curve
      // fills the sustain region (one period, cycled); a one-shot fills the
      // attack region and holds its last value. A wait prefix shifts loopStart
      // past the hold steps so the loop replays only the curve.
      // Past 255 steps a macro cannot hold the curve: it is cut, and said so.
      const want = Math.round(baseFrames / step) + (spec.loop ? 0 : 1);
      if (want > room)
        diag("warning", "W_MMB_MACRO_TRUNCATED",
          `${target} macro curve needs ${want} steps; cut to ${room} (raise :step)`, trackLabel);
      if (spec.loop) {
        const period = Math.max(1, Math.min(room, Math.round(baseFrames / step)));
        const values = sampleCurveValues(spec, target, period, (i) => (i * step) / baseFrames);
        return { step, loopStart: waitSteps, release: 0xff, values: [...hold, ...values] };
      }
      const n = Math.max(1, Math.min(room, Math.ceil(baseFrames / step)));
      const values = sampleCurveValues(spec, target, n, (i) =>
        baseFrames <= 1 ? 1 : Math.min(1, (i * step) / (baseFrames - 1)),
      );
      return { step, loopStart: 0xff, release: 0xff, values: [...hold, ...values] };
    }

    if (spec.type === "stages") return lowerStages(spec, target, trackLabel, step, skip, tick);

    return skip(`(${spec?.type ?? "?"}) has no lowering`);
  };

  // Multi-stage: concatenate each stage's samples, as ir-player sequences them.
  // `(wait N)` → hold-sentinel steps; `(wait key-off)` marks the release
  // boundary; a looping stage marks the sustain loop start and runs until
  // key-off, so the stage after it is the release even without a
  // `(wait key-off)`. A wait on a curve stage is its pre-delay: the holds, then
  // the curve.
  const lowerStages = (spec, target, trackLabel, step, skip, tick) => {
    const values = [];
    let loopStart = 0xff;
    let release = 0xff;
    let afterLoop = false;
    let relTo = null; // a release from where the macro is (flags bit4): its end
    for (const stage of spec.stages ?? []) {
      if (stage.waitKeyOff) {
        if (release === 0xff) release = values.length;
        afterLoop = false;
      } else if (stage.waitFrames != null || stage.waitTicks != null) {
        const units = Math.max(0, Number((tick ? stage.waitTicks : stage.waitFrames) ?? 0));
        for (let f = 0; f < units; f += step) values.push(null); // hold sentinel
      }
      if (!stage.curve) continue;
      if (afterLoop && release === 0xff) release = values.length;
      const baseFrames = clockLen(stage, tick);
      if (baseFrames == null) return skip("stage has no :len on the macro's clock");
      if (stage.fromNow) {
        // The release starts where the macro is at the key-off, which the
        // driver reads: each step is the share still to go of the way from
        // that value to :to (mmb.md §15) — r/128 on an i8 macro, r/32768 on
        // an i16 one; most at the start, 0 at the end.
        if (release === 0xff) release = values.length;
        const n = Math.max(1, Math.ceil(baseFrames / step));
        const one = stage.fromNow; // 128, or 32768 on the i16 :pitch
        for (let i = 0; i < n; i++) {
          const u = sampleCurveUnit(stage.curve ?? "linear", baseFrames <= 1 ? 1 : Math.min(1, (i * step) / (baseFrames - 1)), stage.params);
          values.push(Math.max(0, Math.min(one - 1, Math.round((1 - u) * one))));
        }
        relTo = macroSample(target, Number(stage.to ?? 0));
      } else if (stage.loop) {
        loopStart = values.length;
        afterLoop = true;
        const period = Math.max(1, Math.round(baseFrames / step));
        values.push(...sampleCurveValues(stage, target, period, (i) => (i * step) / baseFrames));
      } else {
        const n = Math.max(1, Math.ceil(baseFrames / step));
        values.push(
          ...sampleCurveValues(stage, target, n, (i) =>
            baseFrames <= 1 ? 1 : Math.min(1, (i * step) / (baseFrames - 1)),
          ),
        );
      }
    }
    if (values.length === 0) return null;
    if (values.length > 255) return skip(`has ${values.length} steps, over the 255 a macro holds (raise :step)`);
    return { step, loopStart, release, values, ...(relTo != null ? { relTo } : {}) };
  };

  const internMacro = (spec, target, trackLabel) => {
    if (!spec || typeof spec !== "object") return null;
    const lowered = lowerMacro(spec, target, trackLabel);
    if (!lowered) return null;
    // Scaled macro (mmb.md §15, driver.md §13.2): a value slot is a per-frame depth
    // knob; the driver writes `(sample × slot) >> 8`. The slot id rides one byte
    // appended after this macro's value blob (descriptor stays 8 bytes), gated
    // by flags bit2. An unknown slot degrades to a plain (override) macro.
    const scaleSlot = spec.scale != null ? slotId(spec.scale, trackLabel) : null;
    // bit0 = i16 values (cents); bit1 = additive (`:pitch+`/`:semi+` — the driver
    // composes each sample with the channel's live pitch offset, driver.md §8);
    // bit2 = scaled (mmb.md §15). The intern key folds in `flags` + the scale slot, so
    // additive/override/scaled and distinct slots intern separately.
    // bit3 = the :step clock is the note's track ticks (driver.md §13.2).
    // bit4 = the release starts from where the macro is (mmb.md §15).
    const flags =
      (targetWidth(TARGET_ID[target]) === 2 ? 1 : 0) |
      (spec.add ? 2 : 0) |
      (scaleSlot != null ? 4 : 0) |
      (lowered.tick ? 8 : 0) |
      (lowered.relTo != null ? 16 : 0);
    const key = `${target}|${flags}|${scaleSlot ?? ""}|${lowered.relTo ?? ""}|${lowered.step}|${lowered.loopStart}|${lowered.release}|${lowered.values
      .map((v) => (v == null ? "_" : v))
      .join(",")}`;
    const hit = macroRegistry.get(key);
    if (hit) return hit.id;
    const id = macroRegistry.size;
    const { tick: _tick, ...fields } = lowered;
    macroRegistry.set(key, { id, target, flags, scaleSlot, ...fields });
    return id;
  };

  // ── EVENT_STREAM + per-track layout ─────────────────────────────────────
  const stream = new Writer();
  const trackEntries = []; // { trackId, channelId, flags, eventOffset }
  const evBounds = []; // { offset, cmd, track } — one per emitted event (dedup)

  // VOICE_TABLE coalescing (driver.md §10): fold full-voice PARAM_SET bursts
  // into deduplicated 29-byte entries + VOICE_SET. Plans are keyed by track
  // index; a null plan means the track has no coalescable voice. ON by default;
  // pass opts.voiceCoalesce === false to force the raw PARAM_SET burst.
  const voices = opts.voiceCoalesce !== false ? planVoices(ir) : { table: [], plans: new Map() };
  // Which loop-head VOICE_SETs move above their marker (see planLoopHoists).
  // opts.loopHoist === false keeps them in the loop body — an A/B switch for
  // proving the move leaves the register trace alone.
  const loopHoists =
    opts.loopHoist === false ? new Map() : planLoopHoists(ir, voices.plans);
  // Which VOICE_SETs repeat the voice the channel already holds (see
  // planVoiceRepeats). opts.voiceRepeat === false keeps them — the same A/B
  // switch as the hoist's.
  const voiceRepeats =
    opts.voiceRepeat === false ? new Map() : planVoiceRepeats(ir, voices.plans);

  for (const track of ir.tracks ?? []) {
    const trackSeq = trackEntries.length; // this track's index (pushed at tail)
    // The clock its lengths are on: the song's, or an effect's part's own.
    const trackBpmAt = track.se ? tempoMap(track.events ?? [], frameHz).bpmAt : (tick) => bpmAt(tick, track);
    const vplan = voices.plans.get(trackSeq) ?? null;
    const hoistAt = loopHoists.get(trackSeq) ?? null; // marker idx → voice emit idx
    const hoisted = new Set(); // voice emit indices already written before a marker
    const repeated = voiceRepeats.get(trackSeq) ?? null; // voice emit indices to drop
    const label = track.scoreChannel ?? track.channel ?? String(track.id);
    const channelId = resolveChannelId(track.scoreChannel ?? track.channel);
    if (channelId === null) {
      diag(
        "warning",
        "W_MMB_UNKNOWN_CHANNEL",
        `unknown channel "${track.scoreChannel}"; track skipped`,
        label,
      );
      continue;
    }

    const eventOffset = stream.length;
    let flags = 0;
    if (
      track.scoreChannel === "fm3-csm" ||
      track.scoreChannel === "fm3-csm-rate"
    ) {
      flags |= TRACK_FLAG.isCsm;
    }
    if (channelId >= 16 && channelId <= 19) flags |= TRACK_FLAG.isFm3Op;
    if (track.se) flags |= TRACK_FLAG.isSe;

    // Per-track encoder state.
    let clock = 0; // running tick position of the stream
    let velState = VEL_FINE_MAX; // sticky VEL (opcodes.md §4), in eighths
    let gateState = 8; // sticky GATE in eighths of dur
    const activeMacros = new Map(); // sticky active macro per target id (driver.md §13.1)
    const markerOffsets = new Map(); // marker string id → stream offset
    const markerState = new Map(); // marker id → sticky {gate,macros} snapshot
    const jumpFixups = []; // { at, to } forward-marker patches
    const breakFixups = new Map(); // loop id → [patch offsets]
    // Counted loops are control flow the linear pass must account for: pass 2+
    // enters the body carrying the TAIL's sticky state, and a (break) exits with
    // the state at the break, not the tail's. loop id → { entry, breaks }.
    const loopState = new Map();
    // Markers this track jumps back to. Known before the linear pass because a
    // loop target has to invalidate the sticky VEL tracking when it is emitted
    // — see the MARKER case.
    const jumpTargets = new Set(
      (track.events ?? []).filter((e) => e.cmd === "JUMP").map((e) => e.args?.to),
    );

    // A rest's opcode. The fm3-csm-rate track shares CH3 with the formant
    // track and plays no note of its own: its time passes as TIE, which only
    // waits, for a REST would key CH3 off — the formant's note and its macros
    // with it (driver.md §9). Its rests that rest the buzz are CSM_RATE's gate
    // form, not this.
    const restOp = track.scoreChannel === "fm3-csm-rate" ? OPCODE.TIE : OPCODE.REST;
    // Synthesize RESTs for clock gaps (e.g. notes dropped by :prio layers).
    const syncClock = (tick) => {
      const t = tick ?? clock;
      if (t > clock) {
        stream.u8(restOp);
        stream.raw(encodeDuration(t - clock));
        clock = t;
      } else if (t < clock) {
        diag(
          "warning",
          "W_MMB_TICK_REGRESSION",
          `event at tick ${t} behind stream clock ${clock}; emitted at ${clock}`,
          label,
        );
      }
    };

    const emitParamState = (targetId, value) => {
      stream.u8(OPCODE.PARAM_SET);
      stream.u8(targetId);
      stream.i8(value);
    };

    const events = track.events ?? [];
    // A TRACK IS ONE VOICE. Where the IR overlaps timed events on it — a
    // `(delay …)` tap longer than the gap to the next one, a `:prio` layer's
    // note over a lower layer's rest — the editor plays the later event and
    // cuts the earlier one short. The stream does the same: a duration is
    // clipped at the next timed event, and one that starts on the same tick as
    // the next is dropped (the later one sounds). Unclipped, the stream clock
    // would run past the next event and push everything after it late.
    const TIMED = new Set(["NOTE_ON", "REST", "TIE", "PCM_NOTE_ON"]);
    const nextTimed = new Array(events.length).fill(Infinity);
    for (let i = events.length - 1, next = Infinity; i >= 0; i--) {
      nextTimed[i] = next;
      if (TIMED.has(events[i].cmd)) next = events[i].tick;
    }
    // Silent sticky state (GATE, macro binds): nothing reaches a register until
    // the next note, so it can be re-asserted at a loop edge without disturbing
    // a note still sounding. VEL is not — it recomposes carrier TL at once
    // (driver.md §7.1) — so loop edges invalidate its tracking instead.
    const silentState = () => ({ gateState, activeMacros: new Map(activeMacros) });
    const sameSilent = (x, y) =>
      x.gateState === y.gateState &&
      x.activeMacros.size === y.activeMacros.size &&
      [...x.activeMacros].every(([t, id]) => y.activeMacros.get(t) === id);
    // Emit whatever brings the stream's silent state to `snap` (only what drifted).
    const assertSilent = (snap) => {
      for (const target of [...activeMacros.keys()]) {
        if (!snap.activeMacros.has(target)) {
          stream.u8(OPCODE.MACRO_CLEAR);
          stream.u8(TARGET_ID[target]);
          activeMacros.delete(target);
        }
      }
      for (const [target, id] of snap.activeMacros) {
        if (activeMacros.get(target) !== id) {
          stream.u8(OPCODE.MACRO_SET);
          stream.u8(id);
          activeMacros.set(target, id);
        }
      }
      if (gateState !== snap.gateState) {
        emitParamState(TARGET_ID.GATE, snap.gateState);
        gateState = snap.gateState;
      }
    };
    // Diff a note's snapshotted macros into sticky MACRO_SET / CLEAR.
    const syncMacros = (a) => {
      const desired = new Map(); // target → macro_id
      for (const key of Object.keys(a)) {
        if (!MACRO_ARG_KEYS.has(key)) continue;
        const id = internMacro(a[key], macroKeyToTarget(key), label);
        if (id != null) desired.set(macroKeyToTarget(key), id);
      }
      for (const target of [...activeMacros.keys()]) {
        if (!desired.has(target)) {
          stream.u8(OPCODE.MACRO_CLEAR);
          stream.u8(TARGET_ID[target]);
          activeMacros.delete(target);
        }
      }
      for (const [target, id] of desired) {
        if (activeMacros.get(target) !== id) {
          stream.u8(OPCODE.MACRO_SET);
          stream.u8(id);
          activeMacros.set(target, id);
        }
      }
      // An error, so no file: the driver leaves a further target unbound.
      if (desired.size > MACRO_BINDS && !bindsSaid) {
        bindsSaid = true;
        diag("error", "E_MMB_MACRO_BINDS",
          `${desired.size} macros on one note: the driver holds ${MACRO_BINDS} a channel`, label);
      }
    };
    let loopDepth = 0, bindsSaid = false;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      let a = ev.args ?? {};
      if (TIMED.has(ev.cmd) && (a.length ?? 0) > 0 && nextTimed[i] < ev.tick + a.length
        && nextTimed[i] >= ev.tick) {
        const room = nextTimed[i] - ev.tick;
        if (room === 0) continue;
        a = { ...a, length: room };
        if (a.gate != null && a.gate >= room) delete a.gate;
      }
      // Voice coalescing: a full-voice PARAM_SET burst folds into one VOICE_SET
      // emitted at its first voice param; the rest of the burst is dropped.
      if (vplan && vplan.drop.has(i)) {
        if (vplan.emit.has(i) && !hoisted.has(i) && !repeated?.has(i)) {
          syncClock(ev.tick);
          evBounds.push({ offset: stream.length, cmd: "VOICE_SET", track: trackSeq });
          stream.u8(OPCODE.VOICE_SET);
          stream.u8(vplan.emit.get(i));
        }
        continue;
      }
      // Loop-invariant VOICE_SET: emit it ahead of the marker it followed, so the
      // backward JUMP lands past it and iterations 2+ skip the whole re-apply.
      if (hoistAt?.has(i)) {
        const hv = hoistAt.get(i);
        syncClock(ev.tick);
        evBounds.push({ offset: stream.length, cmd: "VOICE_SET", track: trackSeq });
        stream.u8(OPCODE.VOICE_SET);
        stream.u8(vplan.emit.get(hv));
        hoisted.add(hv);
      }
      evBounds.push({ offset: stream.length, cmd: ev.cmd, track: trackSeq });
      switch (ev.cmd) {
        case "NOTE_ON": {
          syncClock(ev.tick);
          syncMacros(a);
          const vel = velOnWire(a.vel);
          if (vel !== velState) {
            emitParamState(TARGET_ID.VEL, vel);
            velState = vel;
          }
          const length = a.length ?? 0;
          const note = midiNote(a.pitch);
          // Gate lowering: absent = full (8/8). An exact eighth updates the
          // sticky GATE state; anything else (incl. gate 0 hold) rides this
          // note as a NOTE_ON_EX absolute gate.
          let exGate = null;
          if (length > 0 && a.gate !== undefined) {
            const g = a.gate;
            if (g === 0) {
              exGate = 0;
            } else if (g <= length && (g * 8) % length === 0) {
              // GATE holds 0..8 eighths (opcodes.md §4): a gate past the note's
              // dur — one reaching through a tie — rides NOTE_ON_EX instead.
              const eighths = (g * 8) / length;
              if (eighths !== gateState) {
                emitParamState(TARGET_ID.GATE, eighths);
                gateState = eighths;
              }
            } else {
              exGate = g;
            }
          } else if (a.gate === undefined && gateState !== 8) {
            emitParamState(TARGET_ID.GATE, 8);
            gateState = 8;
          }
          // NOTE_ON_EX flags (opcodes.md §5.1), fields in bit order: bit1 = an
          // absolute gate, bit3 = legato (slur — no field, no re-key).
          let noteFlags = 0;
          if (exGate !== null) noteFlags |= 0b0010;
          if (a.legato) noteFlags |= 0b1000;
          if (noteFlags) {
            stream.u8(OPCODE.NOTE_ON_EX);
            stream.u8(noteFlags);
            stream.u8(note);
            stream.raw(encodeDuration(length));
            if (noteFlags & 0b0010) stream.raw(encodeDuration(exGate));
          } else {
            stream.u8(OPCODE.NOTE_ON);
            stream.u8(note);
            stream.raw(encodeDuration(length));
          }
          clock += length;
          break;
        }
        case "REST":
        case "TIE": {
          syncClock(ev.tick);
          const length = a.length ?? 0;
          stream.u8(ev.cmd === "REST" ? restOp : OPCODE.TIE);
          stream.raw(encodeDuration(length));
          clock += length;
          break;
        }
        case "LOOP_BEGIN": {
          syncClock(ev.tick);
          // Count lives on LOOP_BEGIN in MMB; find the matching LOOP_END.
          let repeat = null;
          for (let j = i + 1; j < events.length; j++) {
            if (events[j].cmd === "LOOP_END" && events[j].args?.id === a.id) {
              repeat = events[j].args?.repeat ?? 1;
              break;
            }
          }
          if (repeat === null) {
            diag(
              "warning",
              "W_MMB_LOOP_UNMATCHED",
              `LOOP_BEGIN ${a.id} has no LOOP_END; emitted as pass-through`,
              label,
            );
            break;
          }
          if (repeat > LOOP_COUNT_MAX) {
            // An error, so no file (the exit below): 255 passes would be a
            // shorter track. Clamped only to read on for the score's other errors.
            diag(
              "error",
              "E_MMB_LOOP_COUNT",
              `a loop of ${repeat} passes: the driver counts ${LOOP_COUNT_MAX} — write it as two loops, or one inside another`,
              label,
            );
            repeat = LOOP_COUNT_MAX;
          }
          // repeat 1 = body plays once — no loop needed; the matching LOOP_END
          // is dropped by the same rule, and a break's dead tail never got
          // here (dropRepeatOneBreakTails).
          if (repeat >= 2) {
            // An error, so no file: the driver passes over a loop its stack
            // has no entry for, and that loop's end then counts the one around it.
            if (++loopDepth === CONTROL_STACK + 1)
              diag("error", "E_MMB_LOOP_DEPTH",
                `loops ${loopDepth} deep: the driver holds ${CONTROL_STACK} open at once`, label);
            stream.u8(OPCODE.LOOP_BEGIN);
            stream.u8(repeat);
            // Pass 2+ re-enters here with the tail's VEL: the body re-asserts
            // its own at the note that needs it (as at a JUMP target).
            loopState.set(a.id, { entry: silentState(), breaks: [] });
            velState = null;
          }
          break;
        }
        case "LOOP_END": {
          syncClock(ev.tick);
          const ls = loopState.get(a.id);
          if (ls) {
            // Back to the body's entry state before looping, so every pass
            // replays pass 1. The last pass falls through with it too, which
            // the encoder's state now records.
            assertSilent(ls.entry);
          }
          if ((a.repeat ?? 1) >= 2) {
            stream.u8(OPCODE.LOOP_END);
            loopDepth--;
          }
          // Resolve pending (break) skips for this loop (to just past LOOP_END).
          for (const at of breakFixups.get(a.id) ?? []) {
            stream.patchU16(at, stream.length - (at + 2));
          }
          breakFixups.delete(a.id);
          if (ls) {
            // Join point: a (break) lands here with the state it left with. Pin
            // the silent state explicitly where the paths disagree, and drop
            // VEL tracking so the next note re-asserts it.
            const here = silentState();
            if (ls.breaks.some((b) => !sameSilent(b, here))) {
              gateState = null;
              activeMacros.clear();
              for (const b of ls.breaks)
                for (const t of b.activeMacros.keys()) if (!here.activeMacros.has(t)) {
                  stream.u8(OPCODE.MACRO_CLEAR);
                  stream.u8(TARGET_ID[t]);
                }
              assertSilent(here);
            }
            if (ls.breaks.some((b) => b.velState !== velState)) velState = null;
            loopState.delete(a.id);
          }
          break;
        }
        case "LOOP_BREAK": {
          syncClock(ev.tick);
          if (a.id == null) break; // authored outside a counted loop — inert
          loopState.get(a.id)?.breaks.push({ ...silentState(), velState });
          stream.u8(OPCODE.LOOP_BREAK);
          const at = stream.length;
          evBounds[evBounds.length - 1].skipAt = at; // the dedup pass relinks it
          stream.u16(0); // patched at the matching LOOP_END
          if (!breakFixups.has(a.id)) breakFixups.set(a.id, []);
          breakFixups.get(a.id).push(at);
          break;
        }
        case "TRIG":
          // `(trig N)` writes the track's trig status byte for the game to
          // read (opcodes.md §0x42).
          // The byte holds an id of 0..63 under its firing counter: a
          // longer one would reach the game as another cue.
          if (!(a.code >= 0 && a.code <= TRIG_ID_MAX))
            diag("error", "E_MMB_TRIG_ID",
              `(trig ${a.code}): the driver's status byte holds an id of 0..${TRIG_ID_MAX}`, label);
          syncClock(ev.tick);
          stream.u8(OPCODE.TRIG);
          stream.u8(a.code & TRIG_ID_MAX);
          break;
        case "MARKER": {
          syncClock(ev.tick);
          // A LABEL emits nothing. JUMP carries a resolved offset and the
          // driver never searches markers, so the label's only job is to BE
          // that offset — recorded here, costing no stream bytes.
          markerOffsets.set(a.id, stream.length);
          // Snapshot the sticky state entering this marker. A backward JUMP here
          // restores it (below) so iterations 2+ start from the same state as
          // iteration 1 — the linear encoder omits opcodes whose value already
          // matched the state at the marker, but the loop tail leaves a
          // different state, which would otherwise bleed into the loop body.
          //
          // VEL is deliberately NOT in that snapshot. Restoring it happens at
          // the JUMP, i.e. while the previous iteration's last note may still be
          // sounding. The driver once recomposed carrier TL on PARAM_SET VEL, so
          // a loop whose marker sits at the top of the track restored the
          // encoder's *initial* vel 15 into a note held across the loop: +21.8
          // dB on a sustained chord — the loop-point blast. The stream's VEL is
          // now only stored until the next note-on (driver.md §7.1), and the
          // exclusion stays so the body never leans on state from before the
          // marker.
          //
          // Instead a loop target invalidates the tracking, so the body
          // re-asserts its own velocity at the note that needs it and depends on
          // nothing established before the marker. Same bytes, no level event on
          // a sounding note.
          markerState.set(a.id, {
            gateState,
            activeMacros: new Map(activeMacros),
          });
          if (jumpTargets.has(a.id)) velState = null;
          break;
        }
        case "JUMP": {
          syncClock(ev.tick);
          // Backward loop: re-establish the sticky state the loop body assumes
          // (the snapshot at its target marker) before jumping, so every
          // iteration replays identically. Emitted only for state that drifted.
          const snap = markerState.get(a.to);
          if (snap) {
            for (const target of [...activeMacros.keys()]) {
              if (snap.activeMacros.get(target) !== activeMacros.get(target)) {
                if (!snap.activeMacros.has(target)) {
                  stream.u8(OPCODE.MACRO_CLEAR);
                  stream.u8(TARGET_ID[target]);
                  activeMacros.delete(target);
                }
              }
            }
            for (const [target, id] of snap.activeMacros) {
              if (activeMacros.get(target) !== id) {
                stream.u8(OPCODE.MACRO_SET);
                stream.u8(id);
                activeMacros.set(target, id);
              }
            }
            // VEL is not restored here — the loop body re-asserts it (see the
            // MARKER case). GATE and the macro binds are silent state: nothing
            // reaches a register until the next note, so restoring them at the
            // jump cannot disturb one that is still sounding.
            if (gateState !== snap.gateState) {
              emitParamState(TARGET_ID.GATE, snap.gateState);
              gateState = snap.gateState;
            }
          }
          stream.u8(OPCODE.JUMP);
          if (markerOffsets.has(a.to)) {
            stream.u16(markerOffsets.get(a.to)); // backward: resolved now
            flags |= TRACK_FLAG.hasLoop;
          } else {
            jumpFixups.push({ at: stream.length, to: a.to });
            stream.u16(0);
          }
          break;
        }
        case "PARAM_SET": {
          syncClock(ev.tick);
          const id = TARGET_ID[a.target];
          if (id === undefined) {
            diag(
              "warning",
              "W_MMB_UNKNOWN_TARGET",
              `PARAM_SET target ${a.target} has no MMB id; dropped`,
              label,
            );
            break;
          }
          const value = targetValue(a.target, a.value);
          stream.u8(OPCODE.PARAM_SET);
          stream.u8(id);
          if (targetWidth(id) === 2) stream.i16(value);
          else stream.i8(value);
          break;
        }
        case "PARAM_ADD":
        case "PARAM_MUL": {
          syncClock(ev.tick);
          const id = TARGET_ID[a.target];
          if (id === undefined) {
            diag(
              "warning",
              "W_MMB_UNKNOWN_TARGET",
              `${ev.cmd} target ${a.target} has no MMB id; dropped`,
              label,
            );
            break;
          }
          const operand = ev.cmd === "PARAM_ADD" ? a.delta : a.factor;
          if (operand && typeof operand === "object" && "src" in operand) {
            const slot = slotId(operand.src, label);
            if (slot === null) break;
            stream.u8(
              ev.cmd === "PARAM_ADD" ? OPCODE.PARAM_ADD_VAL : OPCODE.PARAM_MUL_VAL,
            );
            stream.u8(id);
            stream.u8(slot);
          } else if (ev.cmd === "PARAM_ADD") {
            // A delta past the operand's width goes as several: the driver
            // clamps each write, so their sum lands where the one add would.
            const wide = targetWidth(id) === 2;
            const [lo, hi] = wide ? [-0x8000, 0x7fff] : [-0x80, 0x7f];
            let delta = Math.round(Number(operand) || 0);
            do {
              const part = Math.max(lo, Math.min(hi, delta));
              stream.u8(OPCODE.PARAM_ADD);
              stream.u8(id);
              if (wide) stream.i16(part);
              else stream.i8(part);
              delta -= part;
            } while (delta);
          } else {
            // factor → unsigned 8.8 (0x0100 = ×1.0)
            const factor = Math.max(
              0,
              Math.min(0xffff, Math.round((Number(operand) || 0) * 256)),
            );
            stream.u8(OPCODE.PARAM_MUL);
            stream.u8(id);
            stream.u16(factor);
          }
          break;
        }
        case "PARAM_FROM_VAL": {
          syncClock(ev.tick);
          const id = TARGET_ID[a.target];
          if (id === undefined) {
            diag(
              "warning",
              "W_MMB_UNKNOWN_TARGET",
              `PARAM_FROM_VAL target ${a.target} has no MMB id; dropped`,
              label,
            );
            break;
          }
          const slot = slotId(a.src, label);
          if (slot === null) break;
          stream.u8(OPCODE.PARAM_FROM_VAL);
          stream.u8(id);
          stream.u8(slot);
          break;
        }
        case "PARAM_SWEEP": {
          syncClock(ev.tick);
          const id = TARGET_ID[a.target];
          if (id === undefined) {
            diag(
              "warning",
              "W_MMB_UNKNOWN_TARGET",
              `PARAM_SWEEP target ${a.target} has no MMB id; dropped`,
              label,
            );
            break;
          }
          // Dynamic endpoints (opcodes.md §6, note-on tier): the `flags` byte
          // marks from/to as slot ids (bit1/bit2); the field then holds the slot
          // id in its low byte, and the driver reads the slot at sweep-dispatch
          // time (drv-player _startSweep, mmlispseq.c). A slot-fed `:len` is
          // baked to the slot's init and a `:rate` has no field (warned below).
          // The ends as written, i16 (opcodes.md §6): the driver clamps a
          // value where it writes it, as it does a slot-fed end's, so a sweep
          // to past the range arrives at the range's end early — not slowed
          // to reach it on its last frame.
          const end = (v) => PCM_LOOP_TARGETS.has(a.target)
            ? targetValue(a.target, v)
            : Math.max(-32768, Math.min(32767, Math.round(Number(v ?? 0))));
          let from = end(a.from);
          let to = end(a.to);
          let flags = a.loop ? 1 : 0;
          // No :from (and no slot-fed one): bit3, start where the parameter
          // is now — the driver reads it at dispatch (language.md §11).
          if (a.from == null && a.dyn?.from == null) {
            flags |= 8;
            from = 0;
          }
          if (a.dyn?.from != null) {
            const sid = slotId(a.dyn.from, label);
            if (sid != null) {
              flags |= 2;
              from = sid;
            }
          }
          if (a.dyn?.to != null) {
            const sid = slotId(a.dyn.to, label);
            if (sid != null) {
              flags |= 4;
              to = sid;
            }
          }
          // A slot-fed :len bakes to the slot's init, in its own :unit; a
          // :rate has no field in PARAM_SWEEP, slot-fed or not.
          let lenSrc = a;
          if (a.dyn?.len != null) {
            const v = valsByName.get(a.dyn.len);
            lenSrc = { frames: Math.max(1, Number(v?.init ?? 1)), lenFrames: v?.unit !== "tick" };
          }
          if (a.dyn?.rate != null || a.dyn?.len != null) {
            diag(
              "warning",
              "W_MMB_DYN_SWEEP_BAKED",
              `dynamic sweep :len baked to the slot's init (:from/:to are slot-fed)`,
              label,
            );
          }
          const frames = lenSrc.lenFrames
            ? Math.max(1, Math.round(Number(lenSrc.frames ?? 1)))
            : ticksToFrames(lenSrc.frames ?? 1, trackBpmAt(ev.tick ?? 0), frameHz);
          stream.u8(OPCODE.PARAM_SWEEP);
          stream.u8(id);
          stream.u8(sweepCurve(a, label));
          stream.u8(flags);
          stream.i16(Math.round(Number(from ?? 0)));
          stream.i16(Math.round(Number(to ?? 0)));
          stream.u16(Math.min(0xffff, frames));
          break;
        }
        case "PARAM_SWEEP_STOP": {
          syncClock(ev.tick);
          const id = TARGET_ID[a.target];
          if (id === undefined) break;
          stream.u8(OPCODE.PARAM_SWEEP_STOP);
          stream.u8(id);
          break;
        }
        case "TEMPO_SET": {
          syncClock(ev.tick);
          stream.u8(OPCODE.TEMPO_SET);
          stream.u16(bpmToTickIncrement(a.bpm ?? 120, frameHz));
          break;
        }
        case "TEMPO_SWEEP": {
          syncClock(ev.tick);
          const from = Number(a.from ?? 120);
          const to = Number(a.to ?? from);
          // Convert the tick length to frames at the average tempo — the driver
          // interpolates the increment linearly, so the average preserves the
          // sweep's musical length.
          const avg = Math.max(1, (from + to) / 2);
          const frames = ticksToFrames(a.len ?? 1, avg, frameHz);
          stream.u8(OPCODE.TEMPO_SWEEP);
          stream.u16(bpmToTickIncrement(from, frameHz));
          stream.u16(bpmToTickIncrement(to, frameHz));
          stream.u16(Math.min(0xffff, frames));
          stream.u8(sweepCurve(a, label));
          break;
        }
        case "CSM_ON": {
          syncClock(ev.tick);
          stream.u8(OPCODE.CSM_ON);
          break;
        }
        case "CSM_OFF": {
          syncClock(ev.tick);
          stream.u8(OPCODE.CSM_OFF);
          break;
        }
        case "CSM_RATE": {
          syncClock(ev.tick);
          stream.u8(OPCODE.CSM_RATE);
          if (a.run !== undefined) {
            stream.u8(a.run ? 6 : 2); // flags: gate form, bit2 = run
          } else if (a.hz !== undefined) {
            stream.u8(0); // flags: const form
            stream.u16(hzToTimerA(a.hz));
          } else {
            stream.u8(1); // flags: swept form
            stream.u16(hzToTimerA(a.from));
            stream.u16(hzToTimerA(a.to));
            stream.u16(
              Math.min(
                0xffff,
                ticksToFrames(a.len ?? 1, trackBpmAt(ev.tick ?? 0), frameHz),
              ),
            );
            stream.u8(sweepCurve(a, label));
          }
          break;
        }
        case "FM3_MODE": {
          syncClock(ev.tick);
          stream.u8(OPCODE.FM3_MODE);
          stream.u8(a.mode === "op" ? 1 : a.mode === "csm" ? 2 : a.mode === "csm-op" ? 3 : 0);
          break;
        }
        case "FM3_OP_PITCH": {
          syncClock(ev.tick);
          stream.u8(OPCODE.FM3_OP_PITCH);
          stream.u8(a.op ?? 1);
          stream.u8(midiNote(a.pitch));
          break;
        }
        case "PCM_NOTE_ON": {
          syncClock(ev.tick);
          const sampleId = bankPlan
            ? bankPlan.idFor(a.sample, midiNote(a.pitch))
            : sampleIds.get(a.sample);
          if (sampleId === undefined) {
            diag(
              "warning",
              "W_MMB_UNKNOWN_SAMPLE",
              `PCM sample "${a.sample}" not in metadata.samples; note dropped as REST`,
              label,
            );
            stream.u8(OPCODE.REST);
            stream.raw(encodeDuration(a.length ?? 0));
            clock += a.length ?? 0;
            break;
          }
          const vel = velOnWire(a.vel);
          if (vel !== velState) {
            emitParamState(TARGET_ID.VEL, vel);
            velState = vel;
          }
          syncMacros(a);
          stream.u8(OPCODE.PCM_NOTE_ON);
          stream.u8(sampleId);
          // Bit 7: the note loops (`:mode loop`). The entry already carries
          // the pitch; the low bits only name it.
          stream.u8((midiNote(a.pitch) & 0x7f) | (a.mode === "loop" ? 0x80 : 0));
          // A loop note's release, a gate note's cut — and a shot's key-off,
          // when its macros listen for one (the compiler emits it then) — is
          // a PCM_NOTE_OFF (a gate note's a PCM_NOTE_CUT) at its gate. A gate
          // shorter than the note has to END the note's dur there, or the off
          // waits for the note's end; the rest of the length becomes the REST
          // the next event's syncClock writes.
          // (its level's macros are what listen at a key-off: compile/notes.js pushPcmNote)
          const keysOff = a.mode === "loop" || a.mode === "gate" || ["keyon", "velMacro", "vol"].some((k) => a[k]);
          const gated = keysOff && a.gate > 0 && a.gate < (a.length ?? 0);
          const dur = gated ? a.gate : a.length ?? 0;
          stream.raw(encodeDuration(dur));
          clock += dur;
          break;
        }
        case "PCM_NOTE_OFF": {
          syncClock(ev.tick);
          stream.u8(ev.args?.mode === "gate" ? OPCODE.PCM_NOTE_CUT : OPCODE.PCM_NOTE_OFF);
          break;
        }
        default:
          diag(
            "warning",
            "W_MMB_UNKNOWN_CMD",
            `IR command ${ev.cmd} has no MMB lowering; dropped`,
            label,
          );
          break;
      }
    }

    // Unresolved forward JUMPs (targets validated upstream; belt and braces).
    for (const fx of jumpFixups) {
      if (markerOffsets.has(fx.to)) {
        stream.patchU16(fx.at, markerOffsets.get(fx.to));
      } else {
        diag(
          "warning",
          "W_MMB_JUMP_UNRESOLVED",
          `JUMP to unknown marker "${fx.to}"; dest left at 0`,
          label,
        );
      }
    }
    for (const [id, ats] of breakFixups) {
      // repeat-1 loops drop their LOOP_END, leaving break fixups dangling.
      for (const at of ats) stream.patchU16(at, 0);
      diag(
        "warning",
        "W_MMB_BREAK_UNRESOLVED",
        `LOOP_BREAK for loop ${id} has no emitted LOOP_END; skip = 0`,
        label,
      );
    }

    evBounds.push({ offset: stream.length, cmd: "END_OF_TRACK", track: trackSeq });
    stream.u8(OPCODE.END_OF_TRACK);
    trackEntries.push({
      trackId: track.id ?? trackEntries.length,
      channelId,
      flags,
      eventOffset,
      se: track.se ?? null,
    });
  }
  if (trackEntries.length > MAX_TRACKS)
    diag("error", "E_MMB_TRACKS",
      `${trackEntries.length} tracks; the driver holds ${MAX_TRACKS} (a song's 16 and its effects' parts)`);

  // ── CALL/RET dedup (opcodes.md §5.2): factor repeated event runs. Pure
  // encode transform — trackEntries.eventOffset and JUMP dests are relinked in
  // place; the register trace is unchanged (verified by the ab-compare gate).
  let eventBytes = stream.bytes;
  if (opts.dedup !== false) {
    const d = dedupEventStream(eventBytes, evBounds, trackEntries, OPCODE);
    eventBytes = d.bytes;
  }

  // ── Sections ─────────────────────────────────────────────────────────────
  const sections = [];

  const trackTable = new Writer();
  trackTable.u16(trackEntries.length);
  for (const t of trackEntries) {
    trackTable.u8(t.trackId);
    trackTable.u8(t.channelId);
    trackTable.u8(t.flags);
    trackTable.u16(t.eventOffset);
  }
  sections.push({
    id: SECTION_ID.TRACK_TABLE,
    flags: SECTION_FLAG.REQUIRED,
    payload: trackTable.bytes,
  });
  sections.push({
    id: SECTION_ID.EVENT_STREAM,
    flags: SECTION_FLAG.REQUIRED,
    payload: eventBytes,
  });

  const metadata = new Writer();
  const putMeta = (key, value) => {
    const k = new TextEncoder().encode(key);
    const v = new TextEncoder().encode(String(value));
    metadata.u8(k.length);
    metadata.raw(k);
    metadata.u16(v.length);
    metadata.raw(v);
  };
  putMeta("title", ir.metadata?.title ?? "untitled");
  putMeta("composer", ir.metadata?.composer ?? "");
  putMeta("author", ir.metadata?.author ?? "");
  putMeta("compiler_version", opts.compilerVersion ?? "mmlisp v0.7");
  putMeta("bpm", bpmAt(0));
  // The host's names for the slots it may write: the `:public` ones only.
  for (const v of ir.metadata?.vals ?? []) if (v.public) putMeta(`val_${v.slot}`, v.name);
  sections.push({
    id: SECTION_ID.METADATA,
    flags: SECTION_FLAG.REQUIRED,
    payload: metadata.bytes,
  });

  // SAMPLE_BANK is NOT an MMB section — the PCM blobs live in their own ROM
  // resource, read through the Z80's bank window (docs/mmb.md §10, driver.md
  // §5.4), so the control MMB stays small. buildSampleBank returns the whole bank image
  // (entry table + blobs); the host loads it into a bank and publishes its
  // number. The MMB references samples by id (PCM_NOTE_ON) as before.
  if (usesPcm && !opts.samples) {
    diag(
      "warning",
      "W_MMB_NO_SAMPLE_BANK",
      "PCM events present but no sample blobs supplied (opts.samples); SAMPLE_BANK omitted",
    );
  }

  if (voices.table.length > TABLE_ENTRIES)
    diag("error", "E_MMB_VOICE_ENTRIES", `${voices.table.length} voices; the id byte holds ${TABLE_ENTRIES}`);
  if (macroRegistry.size > TABLE_ENTRIES)
    diag("error", "E_MMB_MACRO_ENTRIES", `${macroRegistry.size} macros; the id byte holds ${TABLE_ENTRIES}`);
  if (voices.table.length > 0) {
    const vt = new Writer();
    vt.u16(voices.table.length);
    for (const entry of voices.table) for (const b of entry) vt.u8(b);
    sections.push({ id: SECTION_ID.VOICE_TABLE, flags: 0, payload: vt.bytes });
  }

  const vals = ir.metadata?.vals ?? [];
  if (vals.length > 0) {
    const valTable = new Writer();
    valTable.u16(Math.min(VAL_SLOTS, vals.length));
    for (const v of vals.slice(0, VAL_SLOTS)) valTable.i16(Math.round(v.init ?? 0));
    if (vals.length > VAL_SLOTS)
      diag("error", "E_MMB_VAL_COUNT", `${vals.length} def-val slots; the driver holds ${VAL_SLOTS}`);
    sections.push({ id: SECTION_ID.VAL_TABLE, flags: 0, payload: valTable.bytes });
  }

  // SE_TABLE (mmb.md §16): an effect's number → its parts, which the compiler
  // lays out as consecutive tracks after the song's.
  const seParts = trackEntries.filter((t) => t.se);
  if (seParts.length > 0) {
    const count = Math.max(...seParts.map((t) => t.se.index)) + 1;
    const seTable = new Writer();
    seTable.u8(count);
    for (let i = 0; i < count; i++) {
      const parts = seParts.filter((t) => t.se.index === i);
      seTable.u8(parts[0]?.se.prio ?? 0);
      seTable.u8(parts[0]?.trackId ?? 0);
      seTable.u8(parts.length);
    }
    sections.push({ id: SECTION_ID.SE_TABLE, flags: 0, payload: seTable.bytes });
  }

  // MACRO_TABLE (mmb.md §15): interned macro descriptors + value blobs.
  if (macroRegistry.size > 0) {
    sections.push({
      id: SECTION_ID.MACRO_TABLE,
      flags: 0,
      payload: buildMacroTable(macroRegistry),
    });
  }

  // CURVE_TABLE (opcodes.md §8.2): count u16, then count × 256 unit bytes.
  if (curveTables.size > 0) {
    const ct = new Writer();
    ct.u16(curveTables.size);
    for (const { table } of curveTables.values()) ct.raw(table);
    sections.push({ id: SECTION_ID.CURVE_TABLE, flags: 0, payload: ct.bytes });
  }

  // ── Assemble file: header + directory (ascending id) + sections ─────────
  sections.sort((a, b) => a.id - b.id);
  const file = new Writer();
  file.raw(MAGIC);
  file.u8(VERSION_MAJOR);
  file.u8(VERSION_MINOR);
  // flags: no WIDE_OFFSETS; PAL_TIMEBASE when this score's frame-counted
  // numbers were baked for 50 Hz; bits 2-3 the PCM voice count
  file.u16(
    ((pcmVoices & 3) << HEADER_PCM_VOICES_SHIFT) |
      (multibank ? HEADER_FLAG.MULTIBANK_PCM : 0) |
      (frameHz === FRAME_HZ_PAL ? HEADER_FLAG.PAL_TIMEBASE : 0),
  );
  file.u16(sections.length);
  file.u16(HEADER_SIZE);

  const dirStart = file.length;
  for (const s of sections) {
    file.u16(s.id);
    file.u16(s.flags);
    file.u32(0); // offset — patched below
    file.u32(s.payload.length);
  }
  sections.forEach((s, i) => {
    file.align2();
    const at = dirStart + i * 12 + 4;
    const off = file.length;
    file.bytes[at] = off & 0xff;
    file.bytes[at + 1] = (off >> 8) & 0xff;
    file.bytes[at + 2] = (off >> 16) & 0xff;
    file.bytes[at + 3] = (off >> 24) & 0xff;
    file.raw(s.payload);
  });

  // AN ERROR IS NO FILE. Every error above is a score the driver would play
  // otherwise than written (a shorter loop, another note's sample), so none
  // of them hands bytes back: thrown as a size limit is, all of them at once,
  // with the diagnostics for a caller that lists them.
  const errors = diagnostics.filter((d) => d.severity === "error");
  if (errors.length)
    throw Object.assign(new Error(errors.map((d) => d.message).join("; ")), { diagnostics });

  // The whole MMB must fit one 32KB bank window (mmb.md §12);
  // WIDE_OFFSETS multi-bank streaming is reserved, not implemented.
  if (file.length > 0x8000) {
    throw new RangeError(
      `MMB file is ${file.length} bytes; exceeds the 32KB bank window`,
    );
  }

  return {
    bytes: new Uint8Array(file.bytes),
    sampleBank,
    pcmEntryIds: bankPlan ? bankPlan.entryIds : null,
    diagnostics,
  };
}

// SAMPLE_BANK (mmb.md §10): entry table + raw 8-bit signed PCM blobs.
// MACRO_TABLE payload (mmb.md §15): entry_count u16, then entry_count × 8-byte
// descriptors {target, flags, step, loop_start, release, count, blob_offset u16},
// then the value blobs (i8, or i16 when flags bit0), byte-packed. Hold sentinel
// 0x80 / 0x8000 marks a `_` (advance, write nothing). A scaled macro (flags
// bit2) appends one slot-id byte immediately after its values — the descriptor
// stays 8 bytes; the reader finds the slot at `blob_offset + count × width`.
function buildMacroTable(registry) {
  const entries = [...registry.values()].sort((a, b) => a.id - b.id);
  const desc = new Writer();
  const blob = new Writer();
  desc.u16(entries.length);
  const offsets = [];
  let off = 0;
  for (const e of entries) {
    offsets.push(off);
    const width = e.flags & 1 ? 2 : 1;
    off += e.values.length * width + (e.flags & 4 ? 1 : 0) + (e.flags & 16 ? width : 0);
  }
  entries.forEach((e, i) => {
    desc.u8(TARGET_ID[e.target]);
    desc.u8(e.flags);
    desc.u8(e.step);
    desc.u8(e.loopStart);
    desc.u8(e.release);
    desc.u8(e.values.length);
    desc.u16(offsets[i]);
  });
  for (const e of entries) {
    for (const v of e.values) {
      // A real value may never BE the hold sentinel. `_` encodes as 0x8000 /
      // 0x80, and both players decode that as "advance, write nothing" — so a
      // macro whose value reaches the bottom of its range (NOTE_PITCH's is
      // -32768, exactly the i16 sentinel) would silently stop writing instead
      // of holding its floor, and no diagnostic could see it. One step of the
      // target's own resolution is inaudible; a dropped write is not.
      if (e.flags & 1) blob.u16(v == null ? 0x8000 : (v === -32768 ? 0x8001 : v & 0xffff));
      else blob.u8(v == null ? 0x80 : (v === -128 ? 0x81 : v & 0xff));
    }
    if (e.flags & 4) blob.u8(e.scaleSlot & 0xff); // scaled: appended slot id
    if (e.flags & 16) { // a release from where the macro is: its :to
      if (e.flags & 1) blob.u16(e.relTo & 0xffff);
      else blob.u8(e.relTo & 0xff);
    }
  }
  return [...desc.bytes, ...blob.bytes];
}

/** The PCM voice count a score plays with: the compiler states it on every IR. */
export function scorePcmVoices(ir) {
  return ir.metadata?.pcmVoices ?? 0;
}

// ── Pitch baking (driver.md §14.2) ─────────────────────────────────────────
// Which notes each PCM sample is actually played at: every one gets its own
// blob, baked at the engine image's rate.
export function collectPcmUsage(ir) {
  const use = new Map(); // sample name -> Set<midi note>
  for (const track of ir.tracks ?? []) {
    for (const ev of track.events ?? []) {
      if (ev.cmd !== "PCM_NOTE_ON") continue;
      const a = ev.args ?? {};
      const n = midiNote(a.pitch);
      if (!use.has(a.sample)) use.set(a.sample, new Set());
      use.get(a.sample).add(n);
    }
  }
  return use;
}

// Linear resample of a float sample from `from` Hz to `to` Hz, quantized to
// signed 8-bit on the way out — the ONE quantize a bank byte goes through, so
// the resample works on the full-precision (post-effect) signal. Linear and
// not nearest-neighbour on purpose: this runs once, at build time, where the
// better filter is free — the mixer's own nearest-neighbour step is what baking
// REMOVES, so the baked copy should not carry its artefacts forward.
function resampleS8(data, from, to) {
  const ratio = from / to;
  const outLen = Math.max(1, Math.round(data.length / ratio));
  const out = new Int8Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const i1 = i0 + 1 < data.length ? i0 + 1 : i0;
    const f = x - i0;
    out[i] = quantizeS8(data[i0] + (data[i1] - data[i0]) * f);
  }
  return out;
}

// A fade inside the loop is baked into the bytes the loop repeats, so every
// pass of the loop replays it — almost never what was meant.
function warnFadeOverLoop(s, durSec, diag) {
  const ls = s.loopStartSec ?? s.startSec ?? 0;
  const le = s.loopEndSec ?? s.endSec ?? durSec;
  for (const fx of s.fx ?? []) {
    if (fx.type !== "fade") continue;
    const at = fx.at ?? Math.max(0, durSec - fx.len);
    if (at < le && at + fx.len > ls) {
      diag("warning", "W_SAMPLE_FX_FADE_LOOP",
        `sample "${s.name}": its fade (${Math.round(at * 1000)}ms+${Math.round(fx.len * 1000)}ms) `
          + `overlaps the loop, which repeats it`);
    }
  }
}

/** Silence to whole engine blocks: a shot's last block is played, never cut. */
function padBlock(bytes) {
  const n = Math.max(PCM_BLOCK, Math.ceil(bytes.length / PCM_BLOCK) * PCM_BLOCK);
  if (n === bytes.length) return bytes;
  const out = new Int8Array(n);
  out.set(bytes, 0);
  return out;
}

// ── The bank builder ────────────────────────────────────────────────────────
// One builder is one bank. A single score plans into a fresh builder and
// finishes it (buildSampleBank, below); a BUNDLE of scores
// (drv/tools/bundle.mjs) plans every score into the same builder and finishes
// once, so N songs share one 32 KB bank — the expensive half of a game's
// sound, in ROM once and re-published on every load instead of duplicated per
// song. Entry ids are handed out as scores plan, so a score's ids are final the
// moment its stream is encoded, whatever plans after it.
//
// `dedup` collapses entries that are the same bytes, flags and loop points —
// a sample two songs both play at the same note is one entry, not two. It is
// on for a bundle and OFF for a single score, whose bank stays byte-for-byte
// what it was before the builder existed.
export function createSampleBankBuilder(rateHz, { dedup = false } = {}) {
  const blobBytes = [];
  const rows = [];                 // one per ENTRY, in id order
  const rowByKey = new Map();      // dedup: content key -> entry id
  // Blob dedup. Two pitch classes of the same sample can resample to the same
  // bytes (a short one-shot, adjacent semitones), and so can two samples that
  // were the same file. Hash first, then compare — a collision must not silently
  // alias two different blobs together.
  const pool = new Map();          // hash -> [{ off, len, bytes }]
  const intern = (bytes) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) h = ((h ^ (bytes[i] & 0xff)) * 0x01000193) >>> 0;
    const key = `${bytes.length}:${h}`;
    for (const c of pool.get(key) ?? []) {
      let same = true;
      for (let i = 0; i < bytes.length; i++) {
        if ((c.bytes[i] & 0xff) !== (bytes[i] & 0xff)) { same = false; break; }
      }
      if (same) return c.off;
    }
    const off = blobBytes.length;
    for (const b of bytes) blobBytes.push(b & 0xff);
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key).push({ off, len: bytes.length, bytes });
    return off;
  };
  const push = (row) => {
    if (dedup) {
      const key = `${row.off}|${row.len}|${row.flags}|${row.rangeStart}|${row.rangeEnd}|${row.loopStart}|${row.loopEnd}|${row.srcFrames}`;
      const had = rowByKey.get(key);
      if (had !== undefined) return had;
      rows.push(row);
      rowByKey.set(key, rows.length - 1);
      return rows.length - 1;
    }
    rows.push(row);
    return rows.length - 1;
  };

  return {
    rateHz,
    get blobLength() { return blobBytes.length; },

    /** Plan one score's entries. Returns that score's `{ entryIds, idFor }`. */
    plan(ir, blobs, diag, usage = new Map()) {
      const samples = ir.metadata?.samples ?? [];
      const entryIdFor = new Map();    // `${name}|${note}` -> entry id
      const fallbackFor = new Map();   // name -> entry id, for notes with no plan
      let bakedEntries = 0, bakedBlobBytes = 0, bakedSources = 0, bakedSourceBytes = 0;

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const notes = [...(usage.get(s.name) ?? [])].sort((x, y) => x - y);
        // A DEF THAT NO NOTE PLAYS COSTS NO BYTES. Importing a kit brings in every
        // def it declares, and a score uses a handful — so the bank is built from
        // what the score PLAYS, not from what it can name. Without this a 22-sample
        // kit import is 113 KB of bank for a two-sound beat.
        if (notes.length === 0) {
          const empty = padBlock(new Uint8Array(0));
          fallbackFor.set(s.name, push({
            flags: 0, off: intern(empty), len: empty.length, srcFrames: 0,
            rangeStart: 0, rangeEnd: 0, loopStart: 0, loopEnd: 0,
          }));
          continue;
        }
        const blob = blobs[s.name];
        if (!blob) {
          diag(
            "warning",
            "W_MMB_SAMPLE_BLOB_MISSING",
            `no blob supplied for sample "${s.name}"; empty entry`,
          );
        }
        // The def's points are SECONDS in the sample's own time (§16): the
        // range (:pcm-*) and the loop inside it (:loop-*). Either bound of the
        // range alone is a range: a missing start is the sample's start, a
        // missing end its end. A loop point the def leaves out follows the
        // range.
        const { startSec, endSec, loopStartSec, loopEndSec } = s;
        const hasRange = startSec != null || endSec != null;
        const hasPoints = hasRange || loopStartSec != null || loopEndSec != null;
        const rate = blob?.baseRate ?? s.rate ?? 13000;
        // The def's `:fx` chain, at the sample's own rate: its times are
        // the sample's own time, like the loop points (sample-fx.js).
        const data = blob?.data?.length
          ? applySampleEffects(blob.data, rate, s.fx, (code, msg) =>
              diag("warning", code, `sample "${s.name}": ${msg}`))
          : new Float32Array(0);
        if (hasPoints && data.length > 0) warnFadeOverLoop(s, data.length / rate, diag);

        if (data.length === 0) {
          fallbackFor.set(s.name, push({
            flags: 0, off: intern(padBlock(data)), len: padBlock(data).length, srcFrames: data.length,
            rangeStart: 0, rangeEnd: 0, loopStart: 0, loopEnd: 0,
          }));
          continue;
        }

        // ONE BLOB PER NOTE. The engine has no resampler and no octave step
        // (docs/driver.md §14.2): every note it plays is a blob of its own,
        // resampled so that note advances one byte a sample at the image's rate.
        // The hash pool collapses whatever is genuinely identical.
        //
        // A LOOP IS NOT UNROLLED. The points are mapped through the same ratio
        // and carried unrounded; the sequencer rounds them to whole blocks when
        // it sends them, because the block is the engine's and the rounding has
        // to be one function in one place (pcm-model.js pcmNotePoints).
        bakedSources++;
        bakedSourceBytes += data.length;
        for (const n of notes) {
          const to = pcmBakeRateAt(n, rateHz);
          const raw = resampleS8(data, rate, to);
          // Every entry carries a range, which a shot plays once, and a loop
          // inside it, which a held loop note repeats (`:mode`, PCM_NOTE_ON's
          // note bit 7): a def with no range has the whole sample, a def with
          // no loop the range. The flags record which points the def set.
          //
          // A blob baked for note n plays `to` bytes a second, so a time in the
          // sample maps to a byte offset with one multiply — the same one the
          // track's point targets use, which is why the def and the track agree
          // at C4 and part company exactly as much as the note transposes.
          const at = (sec) => Math.min(raw.length, Math.max(0, Math.round(sec * to)));
          let flags = 0;
          let rs = 0, re = raw.length;
          if (hasRange) {
            rs = at(startSec ?? 0);
            re = endSec == null ? raw.length : at(endSec);
            if (re <= rs) {
              diag("warning", "W_MMB_BAKE_RANGE_EMPTY",
                `sample "${s.name}" has a range that resampled to ${re - rs} bytes `
                  + `at note ${n}; the note plays the whole sample`);
              rs = 0; re = raw.length;
            } else flags |= SAMPLE_FLAG.range;
          }
          let ls = loopStartSec == null ? rs : Math.min(re, Math.max(rs, at(loopStartSec)));
          let le = loopEndSec == null ? re : Math.min(re, Math.max(rs, at(loopEndSec)));
          if (le <= ls) {
            if (loopStartSec != null || loopEndSec != null)
              diag("warning", "W_MMB_BAKE_LOOP_EMPTY",
                `sample "${s.name}" has a loop that resampled to ${le - ls} bytes `
                  + `at note ${n}; a loop note loops the whole range`);
            ls = rs; le = re;
          } else {
            if (loopStartSec != null) flags |= SAMPLE_FLAG.loopStart;
            if (loopEndSec != null) flags |= SAMPLE_FLAG.loopEnd;
          }
          const bytes = padBlock(raw);
          const before = blobBytes.length;
          const off = intern(bytes);
          bakedBlobBytes += blobBytes.length - before;   // dedup hits cost nothing
          bakedEntries++;
          entryIdFor.set(`${s.name}|${n}`, push({
            flags, off, len: bytes.length, srcFrames: data.length,
            rangeStart: rs, rangeEnd: re, loopStart: ls, loopEnd: le,
          }));
        }
        // NO unbaked fallback entry. Every note this sample is played at came from
        // the same walk that built the plan, so a miss is impossible without a
        // change to the grouping above — and keeping one would carry a second full
        // copy of the blob for a case that cannot arise. A miss falls back to the
        // sample's lowest baked entry and says so.
      }

      // What baking cost, in the one unit that can run out. Reported rather than
      // silent: a sample played at many notes multiplies its blob, and the bank has
      // to fit one 32KB window (§12). Nothing here decides anything — it is the
      // number a composer needs to see before the window refuses the song.
      if (bakedBlobBytes > 0) {
        diag(
          "info",
          "I_MMB_BAKE_COST",
          `pitch baking: ${bakedEntries} entries from ${bakedSources} samples, ` +
            `${bakedBlobBytes} B of blobs (unbaked they were ${bakedSourceBytes} B)`,
        );
      }

      return {
        // `${name}|${midi}` -> entry id: what a live player (ir-player via the
        // worklet) looks a note up by, the same map idFor reads.
        entryIds: Object.fromEntries(entryIdFor),
        idFor: (name, note) => {
          const id = entryIdFor.get(`${name}|${note}`);
          if (id !== undefined) return id;
          // A NOTE THAT REACHES A NON-BAKED ENTRY CANNOT BE PLAYED IN TUNE. The
          // engine has no resampler: a voice plays one byte a sample (driver.md
          // §5.3), so a note sounds at the pitch its entry was baked for
          // (mmb.md §10.1) and says nothing about it. Both paths below hand back
          // an entry baked for another note, so both are errors.
          const fb = fallbackFor.get(name);
          if (fb !== undefined) {
            diag("error", "E_MMB_UNBAKED_NOTE",
              `sample "${name}" is played at note ${note} but has no baked entry for it `
                + `(the sample has no usable data, or its loop resampled to nothing) — `
                + `the mixer has no resampler and cannot pitch it`);
            return fb;
          }
          const any = [...entryIdFor.entries()].find(([k]) => k.startsWith(`${name}|`));
          if (any) {
            diag("warning", "W_MMB_BAKE_MISS",
              `sample "${name}" note ${note} has no baked entry; using its anchor`);
            return any[1];
          }
          return undefined;
        },
      };
    },

    /** Write the entry table and return the bank image (table + blobs). */
    finish(diag) {
      const entries = new Writer();
      if (rows.length > TABLE_ENTRIES) {
        diag("error", "E_MMB_SAMPLE_ENTRIES",
          `${rows.length} sample entries; the id byte holds ${TABLE_ENTRIES}`);
      }
      entries.u16(rows.length);
      entries.u16(pcmBankStamp(rateHz));   // the image rate the blobs are baked for
      rows.forEach((r, id) => {
        entries.u8(id);
        entries.u8(r.flags);
        entries.u16(0);                     // reserved
        entries.u32(r.off);
        entries.u32(r.len);
        entries.u32(r.srcFrames);
        entries.u16(r.rangeStart);
        entries.u16(r.rangeEnd);
        entries.u16(r.loopStart);
        entries.u16(r.loopEnd);
      });
      return { bytes: [...entries.bytes, ...blobBytes], entryCount: rows.length };
    },
  };
}

/** The bank for ONE score: plan it, finish it. */
function buildSampleBank(ir, blobs, diag, usage = new Map(), rateHz) {
  const builder = createSampleBankBuilder(rateHz);
  const plan = builder.plan(ir, blobs, diag, usage);
  const { bytes } = builder.finish(diag);
  return { bytes, entryIds: plan.entryIds, idFor: plan.idFor };
}

/**
 * One sample baked at one note, as a whole bank — the editor's keyboard
 * audition of the def under the cursor. The same bake an export does, so the
 * key sounds what the song will.
 * @returns {{ sampleBank: Uint8Array, entryIds: Record<string, number> }}
 */
export function bakeAuditionBank(ir, blobs, name, midi) {
  const rateHz = engineImage(scorePcmVoices(ir), ir.metadata?.frameHz).rateHz;
  const { bytes, entryIds } = buildSampleBank(ir, blobs, () => {}, new Map([[name, new Set([midi])]]), rateHz);
  if (bytes.length > 0x7f00) throw new RangeError(`sample bank is ${bytes.length} bytes at this note; the window holds 32512`);
  const sampleBank = new Uint8Array(0x8000);
  sampleBank.set(bytes, 0);
  return { sampleBank, entryIds };
}


/**
 * The same audition as one blob, for a player outside the engine — the keys
 * during playback, when the engine is the song's (mmb.md §10 entry layout).
 * @returns {{ data: Int8Array, rateHz: number, range: [number, number] | null,
 *   loop: [number, number] | null }} byte offsets into `data`
 */
export function bakeAuditionBlob(ir, blobs, name, midi) {
  const { sampleBank, entryIds } = bakeAuditionBank(ir, blobs, name, midi);
  const v = new DataView(sampleBank.buffer);
  const n = v.getUint16(0, true);
  const tableEnd = 4 + n * 24;
  const id = Object.values(entryIds)[0] ?? 0;
  let at = 4;
  for (let i = 0; i < n; i++) if (sampleBank[4 + i * 24] === id) at = 4 + i * 24;
  const flags = sampleBank[at + 1];
  const off = v.getUint32(at + 4, true), len = v.getUint32(at + 8, true);
  const u16 = (k) => v.getUint16(at + k, true);
  return {
    data: new Int8Array(sampleBank.buffer, tableEnd + off, len),
    rateHz: engineImage(scorePcmVoices(ir), ir.metadata?.frameHz).rateHz,
    range: flags & 1 ? [u16(0x10), u16(0x12)] : null,
    loop: flags & 6 ? [u16(0x14), u16(0x16)] : null,
  };
}

/** Banked .smp: directory in bank 0, blobs in whole 32 KiB banks.
 * Stamp bit 15 distinguishes it; entry offsets are relative to bank 1.
 * Every bank reserves its final 256 bytes as silence. */
export function packBankedSamples(flat) {
  const view = new DataView(flat.buffer, flat.byteOffset, flat.byteLength);
  const n = view.getUint16(0, true), tableEnd = 4 + n * 24;
  if (n > 256 || tableEnd > flat.length) throw new RangeError("invalid sample directory");
  const rows = [], shared = new Map();
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const at = 4 + i * 24, off = view.getUint32(at + 4, true), len = view.getUint32(at + 8, true);
    if (!len || len > 0x7f00 || len % 16 || tableEnd + off + len > flat.length)
      throw new RangeError("each baked PCM blob must fit below a bank's silence page (32512 bytes)");
    const key = `${off}:${len}`;
    let blob = shared.get(key);
    if (blob === undefined) {
      if ((cursor & 0x7fff) + len > 0x7f00) cursor = (cursor + 0x7fff) & ~0x7fff;
      blob = { off, len, dst: cursor };
      cursor += len; shared.set(key, blob);
    }
    rows.push({at, blob});
  }
  const blobs = [...shared.values()], bins = [], packed = new Map();
  for (const blob of [...blobs].sort((a,b) => b.len-a.len)) {
    let index = bins.findIndex(used => used + blob.len <= 0x7f00);
    if (index < 0) { index = bins.length; bins.push(0); }
    packed.set(blob, index * 0x8000 + bins[index]);
    bins[index] += blob.len;
  }
  // Keep the original offsets unless filling earlier banks saves a whole bank.
  const originalBanks = Math.ceil(cursor / 0x8000);
  if (bins.length < originalBanks)
    for (const blob of blobs) blob.dst = packed.get(blob);
  const size = 0x8000 + Math.min(originalBanks, bins.length) * 0x8000;
  if (size > 0x400000) throw new RangeError("PCM bank image exceeds the 4 MiB cartridge aperture");
  const bank = new Uint8Array(size), out = new DataView(bank.buffer);
  bank.set(flat.subarray(0, tableEnd));
  out.setUint16(2, view.getUint16(2, true) | 0x8000, true);
  for (const r of rows) out.setUint32(r.at + 4, r.blob.dst, true);
  for (const blob of blobs)
    bank.set(flat.subarray(tableEnd + blob.off, tableEnd + blob.off + blob.len), 0x8000 + blob.dst);
  return bank;
}
