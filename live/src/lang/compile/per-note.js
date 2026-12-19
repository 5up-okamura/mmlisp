// A note's own words read note by note (language.md §5.4): `:vel`, `:oct`,
// the gate (`:gate`, `:gate-ratio`, `:gate-cut`) and `:len` written a curve
// or a vector keep the expression, and every key-on — for `:len`, whatever
// takes a length — reads it again — a curve at the note's time, a vector one element a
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
// Both are one holder (`trackState.held`): a word's terms under its name —
// a note's own word's (`vel`, `gate` …), whose readings fold to the track's
// state, or another word's keyword (`:tl1`), whose readings are written.
//
// A key-on is `:lfo-sync`'s: a written note, not a tie's or a slur's second
// half (the value stays as the struck note left it), not a rest, not an echo
// or delay tap (a tap is the note's copy). The clock is the written stream:
// `(x N …)` compiles its body once, so every pass reads the first pass's
// values — said once (W_LOOP_BAKES), unless a vector comes round whole.

import { VEL_FINE } from "../../ir/levels.js";
import { sampleCurveUnit } from "../../ir/curves.js";
import { clampForTarget, isPcmPoint } from "../../ir/words.js";
import { pushDiag, atomValue } from "./diag.js";
import { canonicalTarget, opSuffix } from "./keywords.js";
import { framesToTicks, ticksToFrames, resolveCurveHold, denominatorTicks, WHOLE_TICKS } from "./length.js";
import { evalValue, EvalError, isEvalHead, lookupBound } from "../mmlisp-eval.js";

// The words, each its label, its value now as the term a `+` / `*` lays
// itself over, how a value is held at each step of the fold — as each write
// is held when nothing moves (track.js: `:vel+` and `v+` clamp to 0–15, `>`
// stops at octave 0) — and how it lands. `ticks(terms)`: the word holds a
// length, in ticks — a term a curve or an expression gives is note
// denominators, taken to ticks as it is read (a `*`'s is a factor). `len`
// is read by what takes a length (takeLength), the others at a key-on.
const WORDS = {
  vel: {
    label: ":vel",
    now: (s) => ({ value: s.defaultVel ?? 15 }),
    hold: (v) => Math.max(0, Math.min(15, v)),
    // On the driver's grid: eighths of a step (§6), clamped as an inline :vel.
    set: (s, v) => { s.defaultVel = Math.max(0, Math.min(15, Math.round(v * VEL_FINE) / VEL_FINE)); },
  },
  oct: {
    label: ":oct",
    now: (s) => ({ value: s.defaultOct }),
    hold: (v, say) => {
      if (v < 0) say("E_NOTE_RANGE", `octave ${Math.round(v)} is below 0: c0 is the lowest note`);
      return Math.max(0, v);
    },
    set: (s, v) => { s.defaultOct = Math.round(v); },
  },
  // The gate is one value written three ways — `:gate` a time, `:gate-ratio` a
  // ratio, `:gate-cut` a time cut off — and holds the one written last (`kind`,
  // `label` on its first term; a ratio has no kind).
  gate: {
    label: ":gate-ratio",
    invalid: "E_GATE_INVALID",
    now: (s) => (s.defaultGate && s.defaultGate.type !== "ratio"
      ? { value: s.defaultGate.value, kind: s.defaultGate.type, label: s.defaultGate.type === "cut" ? ":gate-cut" : ":gate" }
      : { value: s.defaultGate?.value ?? 1 }),
    ticks: (terms) => !!terms[0].kind,
    hold: (v) => v,
    set: (s, v, say, term) => {
      if (term.kind) {
        if (v < 0) return say("E_GATE_INVALID", `${term.label} takes a length, and reads ${Math.round(v)} ticks here`);
        s.defaultGate = { type: term.kind, value: Math.round(v) };
        return;
      }
      if (!(v >= 0 && v <= 1)) say("E_GATE_INVALID", `:gate-ratio takes a ratio 0.0 to 1.0, and reads ${+v.toFixed(3)} here`);
      s.defaultGate = { type: "ratio", value: Math.max(0, Math.min(1, v)) };
    },
  },
  len: {
    label: ":len",
    invalid: "E_LENGTH_INVALID",
    now: (s) => ({ value: s.defaultLength }),
    ticks: () => true,
    hold: (v) => v,
    set: (s, v, say) => {
      if (v < 0) return say("E_LENGTH_INVALID", `:len takes a length, and reads ${Math.round(v)} ticks here`);
      s.defaultLength = Math.round(v);
    },
  },
};

// The kind of value the gate holds here: "ticks", "cut" or "ratio" — what
// a `+` / `*` on it must be spelled for (`:gate+`, `:gate-cut+`, `:gate-ratio+`).
export function gateKind(trackState) {
  const terms = trackState.held?.get("gate");
  return terms ? terms[0].kind ?? "ratio" : trackState.defaultGate?.type ?? "ratio";
}

// The octave a :oct, an o± or a > / < leaves: below 0 there is no note to
// play (c0 is MIDI 12, the lowest a note names), as past the top a note is
// out of MIDI's range — E_NOTE_RANGE either way, the octave held at 0.
export function setOctave(trackState, oct, say) {
  if (oct < 0) say("E_NOTE_RANGE", `octave ${oct} is below 0: c0 is the lowest note`);
  trackState.defaultOct = Math.max(0, oct);
}

// A curve's value `elapsed` ticks after its start, on the track's tempo: a
// one-shot holds its end, a loop goes round. The same reading as a sweep's
// (ir-player-words _sweepAt), on the compile's clock. One with no :from
// starts at the word's value where it was written (`at.from`, §5.1), when it
// is the word's whole value (`whole`: not arithmetic's operand).
function sampler(trackState, at) {
  return (spec, elapsed, whole) => {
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
    if (spec.from === undefined) {
      if (at.probe) return 0; // (the reading says)
      if (!whole) throw new EvalError("E_CURVE_FROM", "arithmetic on a curve needs its :from");
      if (at.from?.value == null) throw new EvalError("E_CURVE_FROM", `a curve ${at.from?.why ?? "a note reads"} needs its :from`);
      spec = { ...spec, from: at.from.value };
    }
    const s = resolveCurveHold({ ...spec }, bpm);
    const wait = s.waitTicks ?? (s.waitFrames != null ? framesToTicks(s.waitFrames, bpm) : 0);
    if (elapsed < wait) return Number(s.from);
    const len = s.lenFrames ? framesToTicks(s.frames, bpm) : Number(s.frames);
    const t = len > 0 ? (elapsed - wait) / len : 1;
    const phase = s.loop ? t - Math.floor(t) : Math.min(1, t);
    return s.from + (s.to - s.from) * sampleCurveUnit(s.curve, phase, s.params);
  };
}

// The reading context of a term at a moment: `term`'s, which gives a curve
// with no :from its start (curveFrom), and the depth its whole value is read
// at (a vector's elements one in).
function momentCtx(trackState, base, origin, probe, term = null) {
  const at = {
    tick: trackState.tick, origin, probe, moved: false,
    from: term?.from, whole: term?.node?.kind === "list" && term.node.bracket === "[]" ? 1 : 0,
  };
  at.sample = sampler(trackState, at);
  return { ...base, vectors: true, at };
}

// Where a curve with no :from written to the word starts: its value now, in
// the curve's terms (a length's a note denominator) — or why there is none:
// a `+` / `*` term's curve is laid over that value, and a gate curve of
// another kind than the gate holds has no value of its kind to start at.
function curveFrom(trackState, word, op, term) {
  if (op) return { why: `in ${WORDS[word].label}${op}` };
  const now = WORDS[word].now(trackState);
  if (word === "gate" && (now.kind ?? null) !== (term.kind ?? null))
    return { why: `in ${term.label} on a gate that holds ${now.kind ? "a length" : "a ratio"}` };
  if (!WORDS[word].ticks?.([term])) return { value: now.value };
  return now.value > 0 ? { value: WHOLE_TICKS / now.value } : { why: `in ${term.label ?? WORDS[word].label} after a length of 0` };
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
  const held = (trackState.held ??= new Map());
  (trackState.perNoteSaid ??= new Set()).delete(word); // a new movement may be refused anew
  term = { ...term, from: curveFrom(trackState, word, op, term) };
  if (!op) held.set(word, [{ ...term, op: "set" }]);
  else {
    if (!held.has(word)) held.set(word, [{ op: "set", ...WORDS[word].now(trackState) }]);
    held.get(word).push({ ...term, op });
  }
}

/** Does the word move here? */
export const isMoving = (trackState, word) => !!trackState.held?.has(word);

// A number written to the word: relative, it is laid over the movement;
// absolute, it ends it. (A length word's number is in ticks.)
export function writeNumber(trackState, word, op, value, ctx) {
  const terms = trackState.held?.get(word);
  if (!terms) return;
  // Each shift stays a term of its own: the fold holds the value at every
  // step, as the writes are held one by one when nothing moves.
  if (op) terms.push({ op, value, ctx });
  else trackState.held.delete(word);
}

// A term's value at this key-on — a number, or a vector's numbers; its
// diagnostics said on the first reading.
function readTerm(trackState, term) {
  if (term.node === undefined) {
    if (Array.isArray(term.value)) term.reads++; // a written vector: read as one
    return term.value;
  }
  const ctx = momentCtx(trackState, term.said ? { ...term.ctx, diagnostics: [] } : term.ctx, term.origin, false, term);
  term.said = true;
  const r = evalValue(term.node, term.env, ctx);
  term.reads++;
  if (!r) return null;
  return r.kind === "vector" ? r.values : r.value;
}

// The word's value at this reading: its terms' arithmetic (§7.1: a number
// for every element, vectors met from their first, the longest's length),
// which the readings go round — or null, said.
function foldWord(trackState, word, terms, say) {
  const { hold, ticks, label, invalid } = WORDS[word];
  const lengths = ticks?.(terms);
  const read = terms.map((term) => readTerm(trackState, term));
  if (read.includes(null)) return null; // the term's reading said why
  const round = Math.max(1, ...read.filter(Array.isArray).map((x) => x.length));
  const k = (terms.count = (terms.count ?? -1) + 1) % round;
  let v = null;
  for (const [n, term] of terms.entries()) {
    if (Array.isArray(read[n])) term.len = round;
    let x = Array.isArray(read[n]) ? read[n][k] : read[n];
    if (x === undefined) continue; // no element here: the others stand
    // A length a curve or an expression gives is a note denominator.
    if (lengths && term.node !== undefined && term.op !== "*" && Number.isFinite(x)) {
      const t = denominatorTicks(x, term.op === "+");
      if (t === null) {
        say(invalid, `${term.label ?? label} takes a length, and reads ${Math.round(x)}, a denominator below 0, here`);
        return null;
      }
      x = t;
    }
    v = hold(v === null || term.op === "set" ? x : term.op === "+" ? v + x : v * x, say);
  }
  if (!Number.isFinite(v)) {
    say("E_EVAL_TYPE", `${label} reads no number here`);
    return null;
  }
  return v;
}

// A value out of range is said once a movement, not at every reading.
function sayer(trackState, word, diagnostics, src, trackName) {
  const said = (trackState.perNoteSaid ??= new Set());
  return (code, msg) => {
    if (said.has(word)) return;
    said.add(word);
    pushDiag(diagnostics, "error", code, msg, src, trackName);
  };
}

/** A key-on: every moving word takes its value for this note. */
export function keyOnWords(trackState, diagnostics, src, trackName) {
  writeKeyOn(trackState);
  for (const [word, terms] of [...(trackState.held ?? [])]) {
    if (!WORDS[word] || word === "len") continue; // (`:len` is read by what takes a length: takeLength)
    const say = sayer(trackState, word, diagnostics, src, trackName);
    const v = foldWord(trackState, word, terms, say);
    if (v !== null) WORDS[word].set(trackState, v, say, terms[0]);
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
  // word's terms that move (a number laid over them is read as it is), and
  // every other word's.
  const moving = () => [...(trackState.held ?? [])].flatMap(([word, terms]) => WORDS[word]
    ? terms.filter((t) => t.node !== undefined || Array.isArray(t.value)).map((t) => [t, t.label ?? WORDS[word].label])
    : terms.map((t) => [t, t.kw]));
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

// `:len` moves as a note's own word does (WORDS.len), and what reads it is
// whatever takes its length from it: a note or a rest written without one, a
// `(note …)` without one, a tuplet (one slot for all its notes), an echo (one
// spacing for all its taps). A note that writes its length reads nothing, and
// uses nothing up.

/**
 * The length a reader takes: `:len` now, moved on if it moves — or, in a
 * tuplet, its next share of the slot (the remainder spread evenly), which is
 * what makes a note, a rest, a computed note and a tuplet inside alike there.
 */
export function takeLength(trackState) {
  const t = trackState.tuplet;
  if (t) {
    t.acc += t.total;
    const share = Math.floor(t.acc / t.n);
    t.acc -= share * t.n;
    return share;
  }
  const terms = trackState.held?.get("len");
  if (terms) {
    // (Said where the terms were written: a reader has no place of its own.)
    const ctx = terms.findLast((t) => t.ctx)?.ctx;
    const say = ctx ? sayer(trackState, "len", ctx.diagnostics, ctx.src, ctx.trackName) : () => {};
    const v = foldWord(trackState, "len", terms, say);
    // The length now is the one read: what follows without reading (a
    // dotted share, a refused form) stands on it.
    if (v !== null) WORDS.len.set(trackState, v, say);
  }
  return trackState.defaultLength;
}

// ── A vector on every other word ────────────────────────────────────────────

// The words with a reading of their own (WORDS, above), each with its `+` and `*`.
const OWN = new Set([":vel", ":oct", ":gate", ":gate-ratio", ":gate-cut", ":len"]);
export const isOwnWord = (kw) => OWN.has(opSuffix(kw).stem);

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
  const held = (trackState.held ??= new Map());
  held.delete(stem); // written again, it takes its place in the order anew
  held.set(stem, [term(stem, null, kwNode, elems, env)]);
}

/** Does the word hold a vector here? */
export const holdsVector = (trackState, stem) => !!trackState.held?.has(stem);

/** A `+` / `*` on a word that holds a vector: arithmetic on what it holds. */
export function addWriting(trackState, stem, op, kwNode, elems, env, every) {
  trackState.held.get(stem).push(term(stem + op, op, kwNode, elems, env, every));
}

/** A value written to the word itself (not by a key-on's reading) ends its vector. */
export function endWriting(trackState, stem) {
  if (!trackState.writingKeyOn) trackState.held?.delete(stem);
}

const INT = /^-?\d+$/;
// A word whose value is a length: a number there is a note denominator.
const isLength = (stem) => stem === ":shuffle-base" || isPcmPoint(canonicalTarget(stem));

// A key-on: each such word is written its value now (`trackState.writeWord`,
// the track's own reading of `:word element` — track.js). What it holds is
// its terms' arithmetic, as a note's own word's; the notes go round it. A
// `+` of numbers is added here, held to the word's range as the write would
// be; any other term (a `*`, a `$slot`, an expression) is written after the
// value, as it was by hand.
function writeKeyOn(trackState) {
  const words = [...(trackState.held ?? [])].filter(([stem]) => !WORDS[stem]);
  if (!words.length) return;
  trackState.writingKeyOn = true;
  try {
    // In the order the vectors were written, as words written by hand are.
    for (const [stem, terms] of words) {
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
        } else if (at === terms[0] && t.op === "+" && !isLength(stem) && INT.test(atomValue(value) ?? "") && INT.test(atomValue(element) ?? "")) {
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
