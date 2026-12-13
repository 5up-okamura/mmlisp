// A word written: its value read in its context (a `$slot`, a runtime
// expression), a set, a :snap, a :vel sensitivity, an LFO table, a PCM
// point.

import { parseCurveSpec, makeEvalCtx, compileTimeScalar } from "./curves.js";
import { pushDiag, atomValue, parseNumberLike, nodeSrc } from "./diag.js";
import { targetDiag, canonicalTarget, symbolsOf, isFractional, opSuffix, keywordOf } from "./keywords.js";
import { wordOf } from "../../ir/words.js";
import { lengthTokenSeconds, framesToTicks, resolveLengthNode } from "./length.js";
import { sampleCurveUnit } from "../../ir/curves.js";
import { lookupBound, evalValue, readsSlot } from "../mmlisp-eval.js";

// A sample point's curve with no :from starts at the point where the track
// is (§11), and a `+` / `*` is arithmetic on it — which only the track's
// whole run of events says: the note that hears the write, and the writes
// before it. So writePcmPoint leaves the value out and marks the event
// (`args.now`), and this pass over the track's events fills it in — the
// driver's voice model (pcm-voices.js start / pointParam) in seconds as
// heard: the track's own writes (a sweep where it has got to) laid over the
// def-pcm's points of that note's sample, which are time in the sample and
// so divide by the note's rate (§16). The note is the one that starts where
// the write is, else the one before it, else the first there is. A point the
// compiler does not know — the sample's own end, which it does not read, or
// one a `$slot` wrote — has no value here: E_CURVE_FROM, a `+` / `*` E_PARAM_VALUE.
export function resolvePcmPointNow(events, sampleDefs, diagnostics, trackName) {
  const isPoint = (ev) => /^PARAM_(?:SET|SWEEP|FROM_VAL)$/.test(ev.cmd) && /^(?:RANGE|LOOP)_/.test(ev.args?.target ?? "");
  if (!events.some((ev) => isPoint(ev) && ev.args.now)) return;
  const notes = events.filter((ev) => ev.cmd === "PCM_NOTE_ON");
  const hearing = (tick) => notes.find((n) => n.tick === tick) ?? notes.findLast((n) => n.tick < tick) ?? notes[0];
  const o = {};
  for (const ev of events) {
    if (!isPoint(ev)) continue;
    const { target } = ev.args;
    const at = (w) => {
      if (!w.sweep) return w.value;
      const { tick, from, to, len, curve, params, loop } = w.sweep;
      const u = (ev.tick - tick) / len;
      return from + (to - from) * sampleCurveUnit(curve ?? "linear", loop ? u % 1 : Math.min(1, u), params);
    };
    const pointNow = () => {
      const note = hearing(ev.tick);
      const def = sampleDefs.get(note?.args.sample) ?? {};
      const heard = (sec) => sec / (note?.args.rate || 1);
      const ds = heard(def.startSec ?? 0);
      const rs = o.RANGE_START ? at(o.RANGE_START) : ds;
      const r = o.rKind ? { kind: o.rKind, bound: at(o[`RANGE_${o.rKind}`]) }
        : def.endSec != null ? { kind: "LEN", bound: heard(def.endSec) - ds } : null;
      const re = r ? (r.kind === "END" ? r.bound : rs + r.bound) : null;
      const ls = o.LOOP_START ? at(o.LOOP_START) : def.loopStartSec != null ? heard(def.loopStartSec) : rs;
      const l = o.lKind ? { kind: o.lKind, bound: at(o[`LOOP_${o.lKind}`]) }
        : def.loopEndSec != null ? { kind: "LEN", bound: heard(def.loopEndSec) - (def.loopStartSec != null ? heard(def.loopStartSec) : ds) } : null;
      const le = l ? (l.kind === "END" ? l.bound : ls + l.bound) : re;
      const v = {
        RANGE_START: rs, RANGE_END: re, RANGE_LEN: re === null ? null : re - rs,
        LOOP_START: ls, LOOP_END: le, LOOP_LEN: le === null ? null : le - ls,
      }[target];
      return Number.isFinite(v) ? Math.round(v * 1e9) / 1e9 : null;
    };
    const { now } = ev.args;
    delete ev.args.now;
    const key = ev.cmd === "PARAM_SWEEP" ? "from" : "value";
    if (now && ev.args[key] === undefined) {
      const v = pointNow();
      if (v === null)
        pushDiag(diagnostics, "error", now.op ? "E_PARAM_VALUE" : "E_CURVE_FROM",
          `${now.keyword}${now.op ? " is arithmetic on" : "'s curve with no :from starts at"} the point now, which the compiler does not know here — ` +
            `the sample's own end, or a $slot's value: write ${now.op ? "the point itself" : "its :from"}`,
          ev.src, trackName);
      ev.args[key] = Math.max(0, now.op === "+" ? (v ?? 0) + now.by : now.op === "*" ? (v ?? 0) * now.by : v ?? 0);
    }
    // The write, kept: an …_END or …_LEN is the bound its pair keeps from
    // then on. A slot's value is the driver's (NaN: not known here).
    const known = (k) => (ev.args.dyn?.[k] != null ? NaN : Number(ev.args[k]));
    o[target] = ev.cmd === "PARAM_FROM_VAL" ? { value: NaN }
      : ev.cmd === "PARAM_SET" ? { value: Number(ev.args.value) } : { sweep: {
        tick: ev.tick, from: known("from"), to: known("to"), len: now?.ticks ?? 1,
        curve: ev.args.curve, params: ev.args.params, loop: ev.args.loop,
      } };
    const kind = target.endsWith("_END") ? "END" : target.endsWith("_LEN") ? "LEN" : null;
    if (kind) o[target.startsWith("RANGE_") ? "rKind" : "lKind"] = kind;
  }
}

// A PCM point (`:pcm-start` …) is a length everywhere: the value, a `+`'s
// operand and both ends of a curve (a `*`'s is a number). The IR carries
// SECONDS; the exporter turns them into the engine's byte offsets at the
// image's rate (driver.md §5). A `$slot` is the point itself, in
// milliseconds (§8): the value, or a curve's end. Arithmetic is the
// compiler's, on the point where the track is (resolvePcmPointNow) — the
// driver does not read a point back, so a slot takes no part in it. Events
// go out through `push(cmd, args)`.
export function writePcmPoint(target, keyword, op, valueNode, trackState, push, diagnostics, src, trackName, env = null, vals = null) {
  // A sample part's word, so it reaches here on a sample track (keywords.js wordLacks).
  const t = trackState.target;
  if (trackState.part.points === false) {
    const takers = t.channelNames.filter((h) => t.partOf(h).kind === "sample" && t.partOf(h).points !== false);
    targetDiag(diagnostics, "error",
      `${keyword}: on ${t.name} ${trackState.head} plays the ${trackState.part.label} sounds, which have no range or loop${takers.length ? `; ${takers.join(" or ")} takes it` : ""}`,
      src, trackName);
    return;
  }
  // A part whose loop is its range (the 2A03's DMC, `loopIsRange`).
  if (trackState.part.loopIsRange && target.startsWith("LOOP_")) {
    targetDiag(diagnostics, "warning",
      `${keyword}: the ${trackState.part.label} loops a note's whole range, so it is left out — set :pcm-start / :pcm-end`,
      src, trackName);
    return;
  }
  const secOf = (tok) => lengthTokenSeconds(tok, trackState.currentTempo);
  const rangeCurve = op ? null : parseCurveSpec(valueNode, diagnostics, src, trackName, false, secOf, env);
  if (rangeCurve) {
    // A curve with no :from starts at the point where the track is, which
    // resolvePcmPointNow fills in; `now` is that pass's, and it takes it off.
    const frames = Number(rangeCurve.frames);
    const now = { keyword, ticks: Math.max(1, rangeCurve.lenFrames ? framesToTicks(frames, trackState.currentTempo) : frames) };
    // A part that reads its range at key-on (the ADPCM-B's addresses) has no
    // moving point: the sweep's start is the point.
    if (trackState.part.pointSweeps === false) {
      targetDiag(diagnostics, "warning",
        `${keyword}: the ${trackState.part.label} reads its range at each note's key-on, so a curve is read as its start`,
        src, trackName);
      if (rangeCurve.dyn?.from != null) push("PARAM_FROM_VAL", { target, src: rangeCurve.dyn.from });
      else push("PARAM_SET", { target, value: rangeCurve.from, now });
      return;
    }
    push("PARAM_SWEEP", { target, ...rangeCurve, now });
    return;
  }
  const rawVal = atomValue(valueNode);
  if (readsSlot(valueNode, env)) {
    if (!op && rawVal?.startsWith("$"))
      push("PARAM_FROM_VAL", { target, src: resolveValRef(rawVal, vals, diagnostics, trackName, src) });
    else
      pushDiag(diagnostics, "error", "E_PARAM_VALUE",
        `${keyword} takes a $slot as the point itself, in milliseconds (${opSuffix(keyword).stem} $x): ` +
          `arithmetic on a point is the compiler's, and the driver does not read a point back`,
        src, trackName);
    return;
  }
  if (op && parseCurveSpec(valueNode, null, src, trackName, false, secOf, env)) {
    pushDiag(diagnostics, "error", "E_EVAL_TYPE",
      `${keyword} needs a ${op === "*" ? "number" : "length"}; a curve has no '${op}' form`, src, trackName);
    return;
  }
  // A `*`'s operand is a number; any other value a length (§7.4).
  const v = op === "*"
    ? compileTimeScalar(valueNode, rawVal, op, env, keyword, diagnostics, trackName, src, null)
    : resolveLengthNode(valueNode, trackState, makeEvalCtx(diagnostics, trackName, src), env, keyword, op === "+", true);
  if (v === null) return;
  push("PARAM_SET", op ? { target, now: { keyword, op, by: v } } : { target, value: v });
}

// Resolve a `$name` value/operand to a source id: "$time" (built-in) or a
// declared slot name. Diagnoses unknown names. Returns null if `raw` is not a
// `$` reference.
function resolveValRef(raw, vals, diagnostics, trackName, src) {
  if (typeof raw !== "string" || !raw.startsWith("$")) return null;
  const name = raw.slice(1);
  if (name === "time") return "$time";
  if (vals?.has(name)) return name;
  pushDiag(
    diagnostics,
    "error",
    "E_VAL_UNDEFINED",
    `undefined value: ${raw} (declare with (def-val ${name} …))`,
    src,
    trackName,
  );
  return name; // keep the IR well-formed; player treats a missing slot as 0
}

// The eval ctx of a value position that lowers a `$` reference: the evaluator
// keeps it symbolic as a param-opcode chain (mmlisp-eval.js Runtime), `$<param>`
// naming `target` reads the parameter itself, and a `$name` resolves (and is
// diagnosed) against the declared slots.
export function valueCtx(target, vals, diagnostics, trackName, src, typedDefs = null) {
  return {
    ...makeEvalCtx(diagnostics, trackName, src, typedDefs),
    i16: !!wordOf(target)?.i16,
    isSelf: (name) => target != null && (canonicalTarget(":" + name) === target ||
      (vals?.has(name) && `VAL${vals.get(name).slot}` === target)),
    resolveSlot: (raw) => resolveValRef(raw, vals, diagnostics, trackName, src),
  };
}

// An inline `:semi` write as the IR carries it: the pitch offset in
// semitones, the one state `:pitch` writes in cents. What the compiler knows
// is written as NOTE_PITCH, ×100; a write that reads a slot (`$x` as the
// value, a `+`'s operand, a sweep's end) stays on NOTE_SEMI, and the driver
// takes each slot it reads there ×100 onto the pitch (opcodes.md §7).
export function semiAsPitch(cmd, args) {
  const pitch = { ...args, target: "NOTE_PITCH" };
  if (cmd === "PARAM_SET") return { ...pitch, value: args.value * 100 };
  if (cmd === "PARAM_ADD" && typeof args.delta === "number") return { ...pitch, delta: args.delta * 100 };
  if (cmd === "PARAM_SWEEP") {
    const cents = (k) => (typeof args[k] === "number" ? { [k]: args[k] * 100 } : {});
    const ends = { ...cents("from"), ...cents("to") };
    return { ...(args.dyn?.from != null || args.dyn?.to != null ? args : pitch), ...ends };
  }
  if (cmd === "PARAM_MUL" || cmd === "PARAM_SWEEP_STOP") return pitch; // (a factor has no unit)
  return args;
}

// A value written, as the word holds it: its step, rounded here — MMLispDRV
// holds whole steps, so a `+` adds the same on every machine — but a word
// whose unit is finer than a step (words.js `fractional`).
const wordStep = (target, v) => (isFractional(target) ? v : Math.round(v));

// Emit a runtime value's opcode chain on `target` (language.md §7.1.2): the
// seed, then each term, the parameter itself the accumulator.
function emitRuntime(steps, target, push, diagnostics, trackName, src) {
  const writes = steps.filter((s) => s.op !== "self").length;
  if (writes > 6)
    pushDiag(diagnostics, "warning", "W_EVAL_CHAIN_LONG",
      `expression lowers to ${writes} register writes (language.md §7.1.2)`, src, trackName);
  for (const s of steps) {
    if (s.op === "self") continue;
    if (s.op === "set") push("PARAM_SET", { target, value: wordStep(target, s.val) });
    else if (s.op === "fromval") push("PARAM_FROM_VAL", { target, src: s.ref });
    else if (s.op === "add") {
      const delta = wordStep(target, s.val);
      // A `+` written is steps added where it stands; a fraction of one adds
      // none, and is written as a `+ 0` is: not at all.
      if (delta === 0) {
        if (s.val !== 0) pushDiag(diagnostics, "warning", "W_ADD_NOTHING",
          `${keywordOf(target)}+ ${s.val} adds nothing: the word moves in whole steps, and each write is rounded — add inside one expression, (+ a b), to keep the fraction`,
          src, trackName);
        continue;
      }
      push("PARAM_ADD", { target, delta });
    }
    else if (s.op === "addval") push("PARAM_ADD", { target, delta: { src: s.ref } });
    else if (s.op === "mul") push("PARAM_MUL", { target, factor: s.val });
    else if (s.op === "mulval") push("PARAM_MUL", { target, factor: { src: s.ref } });
  }
}

// Read a value-position node. Every parameter write reads its value here, so
// a literal, a let name, an expression, a curve and a `$` reference mean the
// same thing wherever a value goes. Returns
//   { kind: "none" }            — the word `none`
//   { kind: "scalar", value }   — a number (literal, let name, expression)
//   { kind: "signal", spec }    — a curve, or arithmetic on one
//   { kind: "runtime", steps }  — carries a `$` reference: the opcode chain
//                                 that computes it at run time (+ `node`)
//   { kind: "symbol", value }   — any other bare word, for the position to name
// or null after a diagnostic. `ctx` is a valueCtx where a `$` can lower.
export function readValue(node, env, ctx) {
  if (node?.kind === "atom") {
    const v = node.value;
    if (v === "none") return { kind: "none" };
    if (
      !(typeof v === "string" && v.startsWith("$")) &&
      parseNumberLike(v) === null && lookupBound(env, v) === undefined
    )
      return { kind: "symbol", value: v };
  }
  // A `noise` curve with no :len in a word written inline is one draw
  // (§11.1): a number is what the word reads there.
  const r = evalValue(node, env, { ...ctx, draws: true });
  if (r?.kind === "runtime") r.node = node;
  return r;
}

const atomNode = (value) => ({ kind: "atom", value: String(value) });

// The FDS's `:lfo-wave` (chips/fds.js): its modulation table, 32 of the
// chip's steps — 0, ±1, ±2, ±4, or `reset` (the counter back to 0) — as a
// PARAM_SET carrying them (`table`). Elsewhere `:lfo-wave` is the OPM's
// waveform, which holds a vector as any word does.
const LFO_TABLE_STEPS = new Set(["0", "1", "2", "4", "-1", "-2", "-4", "reset"]);
const LFO_TABLE_LEN = 32;
export function writeLfoTable(sym, op, node, push, diagnostics, src, trackName) {
  const err = (msg, at = src) => pushDiag(diagnostics, "error", "E_PARAM_VALUE", msg, at, trackName);
  if (op) return err(`${sym} is a table; it has no '${op}' form`);
  if (node?.kind !== "list" || node.bracket !== "[]")
    return err(`the FDS's ${sym} is a table of ${LFO_TABLE_LEN} steps: 0, 1, 2, 4, -1, -2, -4 or reset`);
  const items = node.items.filter((n) => n.kind !== "comment");
  const table = [];
  for (const n of items) {
    const v = atomValue(n);
    if (!LFO_TABLE_STEPS.has(String(v))) return err(`a ${sym} step is 0, 1, 2, 4, -1, -2, -4 or reset, not ${v ?? "a list"}`, nodeSrc(n) ?? src);
    table.push(v === "reset" ? "reset" : Number(v));
  }
  if (table.length !== LFO_TABLE_LEN) return err(`the FDS's ${sym} takes ${LFO_TABLE_LEN} steps, not ${table.length}`, nodeSrc(node) ?? src);
  push("PARAM_SET", { target: "LFO_WAVE", table });
}

// Write a hardware parameter from a readValue result. An operator reads the
// parameter itself: `:tl1+ e` is `(+ $tl1 e)` and `:tl1* e` is `(* $tl1 e)`,
// lowered like any other runtime expression (PARAM_ADD / PARAM_MUL).
export function writeParam(target, op, sym, v, push, env, vals, diagnostics, trackName, src) {
  if (!v) return;
  const err = (code, msg) => pushDiag(diagnostics, "error", code, msg, src, trackName);
  // `none` takes off what the word has on it: where the word's value is a
  // thing or none of it (`:env`'s shape; words.js `symbols`), that; else
  // the sweep running on it, the value left where it has got to.
  if (v.kind === "none" && !op && symbolsOf(target).none !== undefined) {
    push("PARAM_SET", { target, value: symbolsOf(target).none });
    return;
  }
  if (v.kind === "none") {
    if (op) err("E_PARAM_VALUE", `${sym} needs a number or a $value, not none`);
    else push("PARAM_SWEEP_STOP", { target });
    return;
  }
  if (v.kind === "symbol") {
    if (!op && Object.hasOwn(symbolsOf(target), v.value))
      push("PARAM_SET", { target, value: symbolsOf(target)[v.value] });
    else
      err("E_PARAM_VALUE",
        `${sym} takes a number, a curve or a $value, not '${v.value}'`);
    return;
  }
  if (v.kind === "signal") {
    if (op)
      err("E_EVAL_TYPE", `${sym} needs a number or a $value; a curve has no '${op}' form`);
    else if (v.spec.steps)
      // A materialized signal⊕signal step vector has no inline PARAM_SWEEP
      // form — it's a macro-only shape.
      err("E_EVAL_SIGNAL_SHAPE",
        `signal arithmetic ${sym} is only valid in a (macro …), not an inline sweep`);
    else push("PARAM_SWEEP", { target, ...v.spec });
    return;
  }
  if (!op && v.kind === "scalar") {
    push("PARAM_SET", { target, value: wordStep(target, v.value) });
    return;
  }
  let steps = v.steps;
  if (op) {
    const operand = v.kind === "scalar" ? atomNode(v.value) : v.node;
    const expr = { kind: "list", bracket: "()", items: [atomNode(op), atomNode("$" + opSuffix(sym).stem.slice(1)), operand] };
    // (`$mode` is the word itself whichever word a track's :mode writes.)
    const ctx = valueCtx(target, vals, diagnostics, trackName, src);
    const self = opSuffix(sym).stem.slice(1);
    const r = evalValue(expr, env, { ...ctx, isSelf: (name) => name === self || ctx.isSelf(name) });
    if (!r) return;
    steps = r.steps;
  }
  emitRuntime(steps, target, push, diagnostics, trackName, src);
}

// A level written on an SSG channel on its envelope (`:env`): the envelope
// is the level there, so a :vol or :vel only silences at 0 — and so on a
// part with no level at all (the 2A03's triangle, `noLevel`). Said once a
// track.
export function warnEnvLevel(trackState, sym, diagnostics, src, trackName) {
  const none = trackState.part?.noLevel;
  if (!(trackState.ssgEnv || none) || trackState.envLevelSaid) return;
  trackState.envLevelSaid = true;
  pushDiag(diagnostics, "warning", "W_TARGET",
    none
      ? `${sym} does not set the level of ${trackState.head}: the ${trackState.part.label} has none (it sounds or is halted; 0 still silences)`
      : `${sym} does not set the level of ${trackState.head} on :env (the envelope is its level; 0 still silences)`,
    src, trackName);
}

// `:snap` (language.md §5.3): a pitch-class mask the channel's pitch writes
// snap down to. Its classes `[0 4 7]` (each folded mod 12, so `(+ root n)`
// transposes) are the mask's spelling: a list is the number it makes, and
// the word is written as any other — `none` is 0, off.
export function writeSnap(sym, op, valueNode, env, vals, push, diagnostics, src, trackName, typedDefs) {
  // The pitch classes are a vector: written, named, or computed — `(+ 2 major)`.
  let v = readValue(valueNode, env, { ...valueCtx("SNAP", vals, diagnostics, trackName, src, typedDefs), vectors: true });
  if (v?.kind === "vector") {
    let mask = 0;
    for (const pc of v.values) {
      if (!Number.isInteger(pc))
        return pushDiag(diagnostics, "error", "E_PARAM_VALUE", `:snap takes whole pitch classes, not ${pc}`, src, trackName);
      mask |= 1 << (((pc % 12) + 12) % 12);
    }
    v = { kind: "scalar", value: mask };
  }
  writeParam("SNAP", op, sym, v, push, env, vals, diagnostics, trackName, src);
}
