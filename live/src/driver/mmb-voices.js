// ---------------------------------------------------------------------------
// Encode-time VOICE_TABLE coalescing (driver.md §10, mmb.md §11).
//
// A full FM voice change compiles to a same-tick burst of ~38 PARAM_SETs
// (~90 stream bytes). This pass folds each such burst into one deduplicated
// 29-byte VOICE_TABLE entry + a 2-byte VOICE_SET (0x14); the IR is unchanged.
//
// Pure encode transform: VOICE_SET must produce the same register STATE as the
// burst it replaces. The entry is built from an op shadow tracked across the
// stream, so registers the burst would leave untouched (e.g. $90/SSG when a
// voice def omits it) are written with their current value — a no-op in state
// terms. The ab-compare gate (ir-player vs drv-player) is the safety net.
// ---------------------------------------------------------------------------

import { encode30, encode60, encode80, encodeB0 } from "../machine/chips/opn-regs.js";
import { opnFm } from "../machine/chips/opn-fm.js";
import { clampForTarget } from "../ir/words.js";
import { FM_CHANNEL_WORDS, opWords } from "../ir/fm-words.js";

// A voice entry's words, from the FM words' table (ir/fm-words.js): the OPN
// part's operator words that are a register's (not the velocity sensitivity,
// which is composed into the level) and the channel's $B0 pair. Each is
// { word, op?, field, init }: the shadow's field and the value the driver
// powers on with.
const ENTRY_WORDS = [
  ...opWords().filter((w) => opnFm.words(w.word) && !w.level),
  ...FM_CHANNEL_WORDS.filter((w) => w.reg === "alg"),
];
const ENTRY_WORD_OF = new Map(ENTRY_WORDS.map((w) => [w.word, w]));

// Every target that belongs to a voice (folded into the entry and dropped
// from the stream when a burst coalesces). Exported because "does this event
// disturb the voiced register state?" is the question the loop-invariant
// VOICE_SET hoist in export-mmb.js has to answer.
export const VOICE_TARGETS = new Set(ENTRY_WORD_OF.keys());

// The targets that mark a same-tick PARAM_SET run as a full voice: all of
// them but SSG-EG and AM, which a run may leave out (folded from the shadow).
const OPTIONAL = /^FM_(SSG|AMEN)[1-4]$/;
const CORE_TARGETS = [...VOICE_TARGETS].filter((t) => !OPTIONAL.test(t));

// The driver's power-on shadow: each word's init, under its field.
function makeShadow() {
  const sh = { ops: Array.from({ length: 4 }, () => ({})) };
  for (const w of ENTRY_WORDS) (w.op ? sh.ops[w.op - 1] : sh)[w.field] = w.init;
  return sh;
}

// Store a PARAM_SET value into the shadow, clamped exactly as the exporter's
// PARAM_SET path does (Math.round(clampForTarget(…))) so the entry matches the
// bytes the burst would have written.
function applyToShadow(sh, target, value) {
  const w = ENTRY_WORD_OF.get(target);
  (w.op ? sh.ops[w.op - 1] : sh)[w.field] = Math.round(clampForTarget(target, value));
}

// 29-byte entry in register-write order (mmb.md §11): $30/$40/$50/$60/$70/$80/$90
// × 4 ops (op1..op4), then $B0.
function entryFromShadow(sh) {
  const b = new Array(29);
  for (let op = 0; op < 4; op++) {
    const o = sh.ops[op];
    b[0 + op] = encode30(o);
    b[4 + op] = o.tl & 0x7f;
    b[8 + op] = ((o.rs & 0x03) << 6) | (o.ar & 0x1f);
    b[12 + op] = encode60(o);
    b[16 + op] = o.d2r & 0x1f;
    b[20 + op] = encode80(o);
    b[24 + op] = o.ssg & 0x0f;
  }
  b[28] = encodeB0(sh); // $B0 (FB/ALG)
  return b;
}

/**
 * Plan the VOICE_TABLE for a whole song.
 * @returns {{ table: number[][], plans: Map<number, {emit: Map<number, number>, drop: Set<number>}> }}
 *   table: deduplicated 29-byte entries; plans[trackIdx].emit maps a burst's
 *   first event index → voice id, .drop is every voice-param index to skip.
 */
export function planVoices(ir) {
  const table = [];
  const keyToId = new Map();
  const plans = new Map();

  const internEntry = (bytes) => {
    const key = bytes.join(",");
    let id = keyToId.get(key);
    if (id === undefined) {
      id = table.length;
      keyToId.set(key, id);
      table.push(bytes);
    }
    return id;
  };

  const tracks = ir.tracks ?? [];
  for (let ti = 0; ti < tracks.length; ti++) {
    const events = tracks[ti].events ?? [];
    const emit = new Map();
    const drop = new Set();
    const sh = makeShadow();

    let i = 0;
    while (i < events.length) {
      const ev = events[i];
      if (ev.cmd !== "PARAM_SET") { i++; continue; }
      // Gather the maximal same-tick PARAM_SET run.
      const tick = ev.tick;
      let j = i;
      const runTargets = new Set();
      const voiceIdx = [];
      while (j < events.length && events[j].cmd === "PARAM_SET" && events[j].tick === tick) {
        const t = events[j].args?.target;
        runTargets.add(t);
        if (VOICE_TARGETS.has(t)) {
          applyToShadow(sh, t, events[j].args?.value ?? 0);
          voiceIdx.push(j);
        }
        j++;
      }
      // Is the full core voice present in this run?
      let full = true;
      for (const t of CORE_TARGETS) if (!runTargets.has(t)) { full = false; break; }
      if (full) {
        const id = internEntry(entryFromShadow(sh));
        emit.set(voiceIdx[0], id); // VOICE_SET replaces the burst at its first voice param
        for (const k of voiceIdx) drop.add(k);
      }
      i = j;
    }

    if (emit.size) plans.set(ti, { emit, drop });
  }

  return { table, plans };
}
