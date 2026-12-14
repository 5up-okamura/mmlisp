// The IR's waves and values: a wave's steps as a chip takes them, a note
// snapped to a mask, a value as a slot holds it. What a word may hold is
// its entry's (words.js).

// A def-wave's form (language.md §19, ir.md §2.3): its steps — 32, or 64
// (the FDS's memory; `lens`), a curve sampled at 32 — and their signed
// range, which a chip of fewer bits reads down.
export const WAVE = { len: 32, lens: [32, 64], min: -128, max: 127, bits: 8 };

// A wave expression (language.md §19), as the compiler folds it and the IR
// player runs what is left (ir.md, a WAVE's `expr`): a tree of { n } (a
// number), { data } (a wave's steps), { val } (a value slot's name) and
// { op: "+" | "-" | "*" | "/", args }, its ops taken step by step across a
// wave and a number alike. Its value, at the slots `valOf` reads: a number,
// or a wave's steps (unrounded).
export function waveEval(t, valOf) {
  if (t.n != null) return t.n;
  if (t.data) return t.data;
  if (t.val != null) return valOf(t.val);
  return waveCombine(t.op, t.args.map((a) => waveEval(a, valOf)));
}

/** The value slots a wave expression's tree reads. */
export function waveSlots(t, out = new Set()) {
  if (t.val != null) out.add(t.val);
  for (const a of t.args ?? []) waveSlots(a, out);
  return out;
}

/**
 * `op` over numbers and waves' steps, step by step: a wave if any is one, as
 * long as the longest — a shorter wave's steps each held (32 against 64,
 * each step twice), never interpolated.
 */
export function waveCombine(op, xs) {
  const len = Math.max(WAVE.len, ...xs.filter(Array.isArray).map((x) => x.length));
  const at = (x, i) => (Array.isArray(x) ? x[Math.floor((i * x.length) / len)] : x);
  const step = (i) => {
    let acc = at(xs[0], i);
    if (xs.length === 1) return op === "-" ? -acc : op === "/" ? 1 / acc : acc;
    for (let k = 1; k < xs.length; k++) {
      const v = at(xs[k], i);
      acc = op === "+" ? acc + v : op === "-" ? acc - v : op === "*" ? acc * v : acc / v;
    }
    return acc;
  };
  return xs.some(Array.isArray) ? Array.from({ length: len }, (_, i) => step(i)) : step(0);
}

/** The wave a channel plays until its track names one: a square. */
export const squareWave = (len = WAVE.len) => Array.from({ length: len }, (_, i) => (i < len / 2 ? WAVE.max : WAVE.min));

/** A wave expression's value as a wave: a number alone is every step. */
export const waveData = (v) => (Array.isArray(v) ? v : new Array(WAVE.len).fill(v));

/** A wave's steps as a chip takes them: whole, in range (a step that is not a number, 0). */
export function waveSteps(data) {
  return data.map((v) => (Number.isFinite(v) ? Math.max(WAVE.min, Math.min(WAVE.max, Math.round(v))) : v > 0 ? WAVE.max : v < 0 ? WAVE.min : 0));
}

/**
 * `:snap` (language.md §5.3): the integer semitone a channel is about to
 * write, moved DOWN to the nearest pitch class whose bit is set in `mask`
 * (bit 0 = C). Mask 0 means off. Runs before the cent offset is added, so a
 * vibrato or glide rides the snapped note. Mirrors snap_note in mmlispseq.c.
 */
export function snapNote(note, mask) {
  const m = mask & 0xfff;
  if (!m) return note;
  for (let n = note, i = 0; i < 12; n--, i++) {
    if (m & (1 << (((n % 12) + 12) % 12))) return n;
  }
  return note;
}

/**
 * Coerce a host-written dynamic value (`def-val` slot) to what a driver slot
 * holds: a rounded i16. `def-val`'s `:from`/`:to` bound the live slider, not
 * the slot — a value is bounded where it is *used*, per target, by the clamps
 * both the preview and MMLispDRV apply. Returns `null` for a non-finite input,
 * which both players treat as "ignore this write".
 *
 * @param {number|string} value
 * @returns {number|null}
 */
export function toSlotValue(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return null;
  return n < -32768 ? -32768 : n > 32767 ? 32767 : n;
}

// The passes a counted loop's stream holds (opcodes.md LOOP_BEGIN: a byte).
// The language counts past it — the preview and the other machines play any
// count — so the MMB export says a longer one, and an import folds no further.
export const LOOP_COUNT_MAX = 255;
