// A note's own words read note by note (language.md §5.4): `:vel`, `:oct`
// and the gate (`:gate`, `:gate-ratio`, `:gate-cut`) written a curve or a vector keep the expression, and every
// key-on reads it again — a curve at the note's time, a vector one element a
// key-on, a `noise` curve one draw. What a word holds is a list of terms,
// and its value is their arithmetic (§7.1): the value it was written, then
// each `+` / `*` written after it while it moves (`:vel+ -2`, `v+`, `>`) — a
// number for every element, vectors met from their first. The notes go
// round the result. An absolute number ends the movement.
//
// Every other word holds a vector the same way: `:pan [left right]`, `:tl1
// [30 45]`, `:voice [kick hat]` are the word's value, and a note reads its
// next element; a `+` / `*` written while it holds one is arithmetic on that
// value, element by element. What a key-on reads is written there as the
// word by hand would be — nothing the driver reads anew (keyOnElements,
// startWriting, addWriting). A curve there stays what it is, a sweep in time.
//
// A key-on is `:lfo-sync`'s: a written note, not a tie's or a slur's second
// half (the value stays as the struck note left it), not a rest, not an echo
// or delay tap (a tap is the note's copy). The clock is the written stream:
// `(x N …)` compiles its body once, so every pass reads the first pass's
// values — said once (W_LOOP_BAKES), unless a vector comes round whole.

import { VEL_FINE } from "../../ir/levels.js";
import { sampleCurveUnit } from "../../ir/curves.js";
import { clampForTarget } from "../../ir/ranges.js";
import { pushDiag, atomValue } from "./diag.js";
import { canonicalTarget } from "./keywords.js";
import { framesToTicks, ticksToFrames, resolveCurveHold, denominatorTicks } from "./length.js";
import { evalValue, EvalError, isEvalHead, lookupBound } from "../mmlisp-eval.js";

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
  // The gate is one value written three ways — `:gate` a time, `:gate-ratio` a
  // ratio, `:gate-cut` a time cut off — and holds the one written last (`kind`,
  // `label` on its term). A time a term computes is a note denominator, as a
  // written one; a written vector's lengths are ticks already.
  gate: {
    label: ":gate-ratio",
    get: (s) => (s.defaultGate?.type === "ratio" ? s.defaultGate.value : 1),
    hold: (v) => v,
    set: (s, v, say, term) => {
      if (term.kind) {
        const ticks = term.node === undefined ? v : denominatorTicks(v);
        if (ticks === null) return say("E_GATE_INVALID", `${term.label} takes a length, and reads ${Math.round(v)}, a denominator below 0, here`);
        s.defaultGate = { type: term.kind, value: ticks };
        return;
      }
      if (!(v >= 0 && v <= 1)) say("E_GATE_INVALID", `:gate-ratio takes a ratio 0.0 to 1.0, and reads ${+v.toFixed(3)} here`);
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
  // Refused while it moves (a vector where one value decides …): its own reason,
  // not the old reader's.
  if (!r && probe.at.moved) {
    ctx.diagnostics.push(...said);
    return REFUSED;
  }
  if (!r || !(r.kind === "vector" || (r.kind === "scalar" && probe.at.moved))) return null;
  return {
    node, env, ctx, origin: trackState.tick,
    reads: 0, len: r.kind === "vector" ? r.values.length : 0, timed: !!probe.at.timed, said: false,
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

// Another word ends the movement (`:gate` and `:gate-cut` are not ratios).
export function endMoving(trackState, word) {
  if (trackState.perNote) delete trackState.perNote[word];
}

// A term's value at this key-on — a number, or a vector's numbers; its
// diagnostics said on the first reading.
function readTerm(trackState, term) {
  if (term.node === undefined) {
    if (Array.isArray(term.value)) term.reads++; // a written vector: read as one
    return term.value;
  }
  const ctx = momentCtx(trackState, term.said ? { ...term.ctx, diagnostics: [] } : term.ctx, term.origin, false);
  term.said = true;
  const r = evalValue(term.node, term.env, ctx);
  term.reads++;
  if (!r) return null;
  return r.kind === "vector" ? r.values : r.value;
}

/** A key-on: every moving word takes its value for this note. */
export function keyOnWords(trackState, diagnostics, src, trackName) {
  writeKeyOn(trackState);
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
    // What the word holds is its terms' arithmetic (§7.1: a number for
    // every element, vectors met from their first, the longest's length),
    // and the notes go round it.
    const read = terms.map((term) => readTerm(trackState, term));
    if (read.includes(null)) continue; // the term's reading said why
    const round = Math.max(1, ...read.filter(Array.isArray).map((x) => x.length));
    const k = (terms.count = (terms.count ?? -1) + 1) % round;
    let v = null;
    terms.forEach((term, n) => {
      if (Array.isArray(read[n])) term.len = round;
      const x = Array.isArray(read[n]) ? read[n][k] : read[n];
      if (x === undefined) return; // no element here: the others stand
      v = hold(v === null || term.op === "set" ? x : term.op === "+" ? v + x : v * x, say);
    });
    if (!Number.isFinite(v)) { say("E_EVAL_TYPE", `${WORDS[word].label} reads no number at this note`); continue; }
    set(trackState, v, say, terms[0]);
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
  // Everything read at a key-on, each with its word's label: a note's own
  // word's terms, and every other word's.
  const moving = () => [
    ...Object.entries(trackState.perNote ?? {}).flatMap(([word, terms]) =>
      terms.filter((t) => t.node !== undefined || Array.isArray(t.value)).map((t) => [t, t.label ?? WORDS[word].label])),
    ...[...(trackState.keyOnWrites?.values() ?? [])].flatMap((terms) => terms.map((t) => [t, t.kw])),
    ...(trackState.lenHeld ? [[trackState.lenHeld, ":len"]] : []),
  ];
  const before = new Map(moving().map(([t]) => [t, t.reads])), read = new Map();
  return {
    body() {
      for (const [t, r] of before) read.set(t, t.reads - r);
    },
    say(repeats, diagnostics, src, trackName) {
      if (repeats === 1) return;
      for (const [t, label] of moving()) {
        const n = read.get(t);
        if (!n || t.loopSaid || (!t.timed && n % t.len === 0)) continue;
        t.loopSaid = true;
        pushDiag(diagnostics, "warning", "W_LOOP_BAKES",
          `${label} moves note by note, and the loop plays its body ` +
            `${repeats == null ? "over and over" : `${repeats} times`} with the first pass's values: ` +
            "write the passes out with (for …), or move a $value",
          src, trackName);
      }
    },
  };
}

// ── `:len` ──────────────────────────────────────────────────────────────────

// `:len` holds a curve or a vector as a note's own word does, and what reads
// it is whatever takes its length from it: a note or a rest written without
// one, a `(note …)` without one, a tuplet (one slot for all its notes), an
// echo (one spacing for all its taps). A note that writes its length reads
// nothing, and uses nothing up.

/** `:len` holds `ticks` (a written vector's lengths) or a moving term. */
export function holdLength(trackState, held) {
  if (held === REFUSED) return;
  trackState.lenHeld = Array.isArray(held)
    ? { ticks: held, len: held.length, count: 0, reads: 0, timed: false }
    : { ...held, count: 0 };
}

/** One length written to `:len` ends what it held. */
export function endLength(trackState) {
  trackState.lenHeld = null;
}

/** The length a reader takes: `:len` now, moved on if it holds several. */
export function takeLength(trackState) {
  const h = trackState.lenHeld;
  if (!h) return trackState.defaultLength;
  let ticks = null;
  if (h.ticks) {
    ticks = h.ticks[h.count++ % h.len];
    h.reads++;
  } else {
    const x = readTerm(trackState, h); // null: its reading said why
    const n = Array.isArray(x) ? x[h.count++ % x.length] : x;
    ticks = n === null ? null : Number.isFinite(n) ? denominatorTicks(n) : null;
    if (n !== null && ticks === null && !h.rangeSaid) {
      h.rangeSaid = true;
      pushDiag(h.ctx.diagnostics, "error", "E_LENGTH_INVALID",
        `:len takes a length, and reads ${Number.isFinite(n) ? `${Math.round(n)}, a denominator below 0,` : "no number"} here`,
        h.ctx.src, h.ctx.trackName);
    }
  }
  // The length now is the one read: what follows without reading (a dotted
  // share, a refused form) stands on it.
  if (ticks !== null) trackState.defaultLength = ticks;
  return trackState.defaultLength;
}

// ── A vector on every other word ────────────────────────────────────────────

// The words with a reading of their own: the note's own and `:len`, above.
const OWN = new Set([":vel", ":vel+", ":vel*", ":oct", ":oct+", ":gate", ":gate-ratio", ":gate-cut", ":len"]);
export const isOwnWord = (kw) => OWN.has(kw);

/**
 * The elements a word's value gives one a key-on, as nodes the word's own
 * reader takes — or null when the value is one value. A written `[a b c]` is
 * its items (symbols, lengths and expressions among them); an expression or
 * a `let` name that yields a vector, its numbers. A word whose one value is
 * a list (`listValued`: `:snap`, `:shuffle`, a wave's data) steps through a
 * list of them, `[[0 4 7] [0 3 7]]`.
 */
export function keyOnElements(listValued, node, env, trackState, ctx) {
  if (!node) return null;
  if (node.kind === "list" && node.bracket === "[]") {
    const items = node.items.filter((n) => n.kind !== "comment");
    if (!items.length) return null; // the word's reader says
    if (listValued) return items.every((n) => n.kind === "list" && n.bracket === "[]") ? items : null;
    return items;
  }
  if (listValued) return null;
  const expr = node.kind === "list" ? isEvalHead(atomValue(node.items?.[0])) : lookupBound(env, node.value) !== undefined;
  if (!expr) return null;
  // Read as a probe: nothing drawn, nothing said — the word's reader says
  // what a value that is no vector is.
  const r = evalValue(node, env, momentCtx(trackState, { ...ctx, diagnostics: [] }, trackState.tick, true));
  if (r?.kind !== "vector") return null;
  return r.values.map((v) => ({ kind: "atom", value: String(v), line: node.line, column: node.column, ...(node.file ? { file: node.file } : {}) }));
}

// What a word (`stem`: `:tl1` for `:tl1+` too) holds is a list of terms, as
// a note's own word's: the vector it was written, then each `+` / `*`
// written after it while it holds one.
// `every`: a number written by hand, which stands for every element.
const term = (kw, op, kwNode, elems, env, every = false) =>
  ({ kw, op, kwNode, elems, env, every, len: elems.length, reads: 0, timed: false, last: null });

/** The word holds a vector from here: a note reads its next element. */
export function startWriting(trackState, stem, kwNode, elems, env) {
  const held = (trackState.keyOnWrites ??= new Map());
  held.delete(stem); // written again, it takes its place in the order anew
  held.set(stem, [term(stem, null, kwNode, elems, env)]);
}

/** Does the word hold a vector here? */
export const holdsVector = (trackState, stem) => !!trackState.keyOnWrites?.has(stem);

/** A `+` / `*` on a word that holds a vector: arithmetic on what it holds. */
export function addWriting(trackState, stem, op, kwNode, elems, env, every) {
  trackState.keyOnWrites.get(stem).push(term(stem + op, op, kwNode, elems, env, every));
}

/** A value written to the word itself (not by a key-on's reading) ends its vector. */
export function endWriting(trackState, stem) {
  if (!trackState.writingKeyOn) trackState.keyOnWrites?.delete(stem);
}

const INT = /^-?\d+$/;

// A key-on: each such word is written its value now (`trackState.writeWord`,
// the track's own reading of `:word element` — track.js). What it holds is
// its terms' arithmetic, as a note's own word's; the notes go round it. A
// `+` of numbers is added here, held to the word's range as the write would
// be; any other term (a `*`, a `$slot`, an expression) is written after the
// value, as it was by hand.
function writeKeyOn(trackState) {
  if (!trackState.keyOnWrites?.size) return;
  trackState.writingKeyOn = true;
  try {
    // In the order the vectors were written, as words written by hand are.
    for (const [stem, terms] of [...trackState.keyOnWrites]) {
      const round = Math.max(...terms.filter((t) => !t.every).map((t) => t.elems.length));
      const k = (terms.count = (terms.count ?? -1) + 1) % round;
      let at = null, value = null;
      for (const t of terms) {
        t.reads++;
        if (!t.every) t.len = round;
        const element = t.every ? t.elems[0] : t.elems[k];
        if (!element) continue; // no element here: the others stand
        if (!at) { // the value itself, the word's own vector's or not
          at = terms[0];
          value = element;
        } else if (at === terms[0] && t.op === "+" && stem !== ":shuffle-base" && INT.test(atomValue(value) ?? "") && INT.test(atomValue(element) ?? "")) {
          // (A length's `+` adds a length, not to its denominator: written
          // one after the other, below.)
          value = { ...value, value: String(clampForTarget(canonicalTarget(stem), Number(value.value) + Number(element.value))) };
        } else {
          trackState.writeWord(at, value);
          at = t;
          value = element;
        }
      }
      trackState.writeWord(at, value);
    }
  } finally {
    trackState.writingKeyOn = false;
  }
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
