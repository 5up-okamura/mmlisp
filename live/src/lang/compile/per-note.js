// A note's own words read note by note (language.md §5.4): `:vel`, `:oct`
// and `:gate*` written a curve or a vector keep the expression, and every
// key-on reads it again — a curve at the note's time, a vector one element a
// key-on, a `noise` curve one draw. What a word holds is a list of terms,
// folded in order at each key-on: the value it was written, then each `+` /
// `*` written after it while it moves (`:vel+ -2`, `v+`, `>`). An absolute
// number ends the movement.
//
// A key-on is `:lfo-sync`'s: a written note, not a tie's or a slur's second
// half (the value stays as the struck note left it), not a rest, not an echo
// or delay tap (a tap is the note's copy). The clock is the written stream:
// `(x N …)` compiles its body once, so every pass reads the first pass's
// values — said once (W_LOOP_BAKES), unless a vector comes round whole.

import { VEL_FINE } from "../../ir/levels.js";
import { sampleCurveUnit } from "../../ir/curves.js";
import { pushDiag } from "./diag.js";
import { framesToTicks, ticksToFrames, resolveCurveHold } from "./length.js";
import { evalValue, EvalError } from "../mmlisp-eval.js";

// The words, each its label, its value now, how a value is held at each
// step of the fold — as each write is held when nothing moves (track.js:
// `:vel+` and `v+` clamp to 0–15, `>` stops at octave 0) — and how it lands.
const WORDS = {
  vel: {
    label: ":vel",
    get: (s) => s.defaultVel ?? 15,
    hold: (v) => Math.max(0, Math.min(15, v)),
    // On the driver's grid: eighths of a step (§6), clamped as an inline :vel.
    set: (s, v) => { s.defaultVel = Math.max(0, Math.min(15, Math.round(v * VEL_FINE) / VEL_FINE)); },
  },
  oct: {
    label: ":oct",
    get: (s) => s.defaultOct,
    hold: (v, say) => {
      if (v < 0) say("E_NOTE_RANGE", `octave ${Math.round(v)} is below 0: c0 is the lowest note`);
      return Math.max(0, v);
    },
    set: (s, v) => { s.defaultOct = Math.round(v); },
  },
  gate: {
    label: ":gate*",
    get: (s) => (s.defaultGate?.type === "ratio" ? s.defaultGate.value : 1),
    hold: (v) => v,
    set: (s, v, say) => {
      if (!(v >= 0 && v <= 1)) say("E_GATE_INVALID", `:gate* takes a ratio 0.0 to 1.0, and reads ${+v.toFixed(3)} here`);
      s.defaultGate = { type: "ratio", value: Math.max(0, Math.min(1, v)) };
    },
  },
};

// The octave a :oct, an o± or a > / < leaves: below 0 there is no note to
// play (c0 is MIDI 12, the lowest a note names), as past the top a note is
// out of MIDI's range — E_NOTE_RANGE either way, the octave held at 0.
export function setOctave(trackState, oct, say) {
  if (oct < 0) say("E_NOTE_RANGE", `octave ${oct} is below 0: c0 is the lowest note`);
  trackState.defaultOct = Math.max(0, oct);
}

// A curve's value `elapsed` ticks after its start, on the track's tempo: a
// one-shot holds its end, a loop goes round. The same reading as a sweep's
// (ir-player-words _sweepAt), on the compile's clock.
function sampler(trackState) {
  return (spec, elapsed) => {
    const bpm = trackState.currentTempo;
    if (spec.stages) throw new EvalError("E_EVAL_TYPE", "a macro's stages run within a note: write them in a (macro …)");
    if (spec.dyn) throw new EvalError("E_EVAL_TYPE", "a curve with $ ends is read on the driver; a note's word is read when the score compiles");
    if (Array.isArray(spec.steps)) {
      // Two curves combined: one value a frame (curves.js materialize).
      const n = spec.steps.length, f = ticksToFrames(elapsed, bpm) || 0;
      const li = spec.loopIndex;
      const k = f < n ? f : li != null && n > li ? li + ((f - li) % (n - li)) : n - 1;
      return Number(spec.steps[k] ?? spec.steps.findLast((v) => v != null) ?? 0);
    }
    if (spec.from === undefined) throw new EvalError("E_CURVE_FROM", "a curve a note reads needs its :from");
    const s = resolveCurveHold({ ...spec }, bpm);
    const wait = s.waitTicks ?? (s.waitFrames != null ? framesToTicks(s.waitFrames, bpm) : 0);
    if (elapsed < wait) return Number(s.from);
    const len = s.lenFrames ? framesToTicks(s.frames, bpm) : Number(s.frames);
    const t = len > 0 ? (elapsed - wait) / len : 1;
    const phase = s.loop ? t - Math.floor(t) : Math.min(1, t);
    return s.from + (s.to - s.from) * sampleCurveUnit(s.curve, phase, s.params);
  };
}

// The reading context of a term at a moment.
function momentCtx(trackState, base, origin, probe) {
  return {
    ...base,
    vectors: true,
    at: { tick: trackState.tick, origin, probe, moved: false, sample: sampler(trackState) },
  };
}

// A value that would move and is refused: its diagnostic is said.
export const REFUSED = Object.freeze({ refused: true });

/**
 * A word's value if it moves note by note: the term to keep, or null when it
 * is a value of the old kind (a number now, or what the word's own reader
 * refuses — it says why). Read once as a probe, drawing nothing and saying
 * nothing; the key-ons read it for real.
 */
export function movingValue(node, env, trackState, ctx) {
  if (node?.kind !== "list" && !(node?.kind === "atom" && env)) return null;
  const said = [];
  const probe = momentCtx(trackState, { ...ctx, diagnostics: said }, trackState.tick, true);
  const r = evalValue(node, env, probe);
  // Refused while it moves (two vectors of two lengths …): its own reason,
  // not the old reader's.
  if (!r && probe.at.moved) {
    ctx.diagnostics.push(...said);
    return REFUSED;
  }
  if (!r || !(r.kind === "vector" || (r.kind === "scalar" && probe.at.moved))) return null;
  return {
    node, env, ctx, origin: trackState.tick,
    count: 0, reads: 0, len: r.kind === "vector" ? r.values.length : 0, timed: !!probe.at.timed, said: false,
  };
}

// The word moves: `op` null replaces what it holds, `+` / `*` lays the term
// over it (over its value now when it held a number).
export function startMoving(trackState, word, op, term) {
  if (term === REFUSED) return;
  const held = (trackState.perNote ??= {});
  (trackState.perNoteSaid ??= new Set()).delete(word); // a new movement may be refused anew
  if (!op) held[word] = [{ ...term, op: "set" }];
  else (held[word] ??= [{ op: "set", value: WORDS[word].get(trackState) }]).push({ ...term, op });
}

// A number written to the word: relative, it is laid over the movement;
// absolute, it ends it.
export function writeNumber(trackState, word, op, value) {
  const terms = trackState.perNote?.[word];
  if (!terms) return;
  // Each shift stays a term of its own: the fold holds the value at every
  // step, as the writes are held one by one when nothing moves.
  if (op) terms.push({ op, value });
  else delete trackState.perNote[word];
}

// Another word ends the movement (`:gate` and `:gate-` are not ratios).
export function endMoving(trackState, word) {
  if (trackState.perNote) delete trackState.perNote[word];
}

// A term's value at this key-on; its diagnostics said on the first reading.
function readTerm(trackState, term) {
  if (term.node === undefined) return term.value;
  const ctx = momentCtx(trackState, term.said ? { ...term.ctx, diagnostics: [] } : term.ctx, term.origin, false);
  term.said = true;
  const r = evalValue(term.node, term.env, ctx);
  term.reads++;
  if (!r) return null;
  const k = term.count++;
  return r.kind === "vector" ? r.values[k % r.values.length] : r.value;
}

/** A key-on: every moving word takes its value for this note. */
export function keyOnWords(trackState, diagnostics, src, trackName) {
  const held = trackState.perNote;
  if (!held) return;
  const said = (trackState.perNoteSaid ??= new Set());
  for (const [word, terms] of Object.entries(held)) {
    // A value out of range is said once a movement, not at every note.
    const say = (code, msg) => {
      if (said.has(word)) return;
      said.add(word);
      pushDiag(diagnostics, "error", code, msg, src, trackName);
    };
    const { hold, set } = WORDS[word];
    let v = null;
    for (const term of terms) {
      const x = readTerm(trackState, term);
      if (x === null) { v = null; break; }
      v = hold(term.op === "set" ? x : term.op === "+" ? v + x : v * x, say);
    }
    if (v === null) continue; // the term's reading said why
    if (!Number.isFinite(v)) { say("E_EVAL_TYPE", `${WORDS[word].label} reads no number at this note`); continue; }
    set(trackState, v, say);
  }
}

/**
 * A loop's body about to compile. `body()` marks where what the driver
 * repeats ends (after the passes compiled as one turn); `say(repeats)` then
 * says, for each word written before the loop and read in that body, that
 * every turn reads the first turn's values — unless what it read is a
 * vector that comes round whole each turn. `repeats` 1 bakes nothing; null
 * is a loop forever.
 */
export function loopOverWords(trackState) {
  const before = new Map(), read = new Map();
  for (const terms of Object.values(trackState.perNote ?? {}))
    for (const t of terms) if (t.node !== undefined) before.set(t, t.reads);
  return {
    body() {
      for (const [t, r] of before) read.set(t, t.reads - r);
    },
    say(repeats, diagnostics, src, trackName) {
      if (repeats === 1) return;
      for (const [word, terms] of Object.entries(trackState.perNote ?? {})) {
        for (const t of terms) {
          const n = read.get(t);
          if (!n || t.loopSaid || (!t.timed && n % t.len === 0)) continue;
          t.loopSaid = true;
          pushDiag(diagnostics, "warning", "W_LOOP_BAKES",
            `${WORDS[word].label} moves note by note, and the loop plays its body ` +
              `${repeats == null ? "over and over" : `${repeats} times`} with the first pass's values: ` +
              "write the passes out with (for …), or move a $value",
            src, trackName);
        }
      }
    },
  };
}

/**
 * `(note …)`'s pitch, read at this note: a curve a `let` names is its value
 * at the note's time. One written in the note itself would start there and
 * play its first value every time, so it is refused, saying where it goes.
 */
export function noteMomentCtx(trackState, ctx) {
  const c = momentCtx(trackState, ctx, trackState.tick, false);
  c.vectors = false;
  c.at.literalCurve = "a curve in (note …) — written there, or named by a let inside it — starts at the note, so every note would play its first value: " +
    "name it with a let before the notes — (let [line (sin 0..12 :len 1/1)] … (note (+ 60 line)) …) — and each note reads it at its own time";
  return c;
}
