// The taps of (echo …) and (delay …) (language.md §12): what each tap of a
// note changes, read from `[N] :word V …` the same way for every word.
//
// A word's V is a per-tap step — a number, with N taps (tap k is the note's
// value + k·V, or · V^k for a `*` word); the taps themselves, `[a b c]`; or
// an envelope, a curve read at each tap's time, its taps its :len ÷ the
// spacing. Every word written must give one count of taps.

import { sampleCurveUnit } from "../../ir/curves.js";
import { clampForTarget } from "../../ir/words.js";
import { readConstNumber, readCount, isConstNumberNode, requireCurveFrom } from "./curves.js";
import { pushDiag, atomValue, parseNumberLike } from "./diag.js";
import { symbolsOf } from "./keywords.js";
import { framesToTicks, resolveCurveHold } from "./length.js";
import { evalValue } from "../mmlisp-eval.js";

// The words a tap takes: what it changes and how V combines with the note's.
// `:pan` sets the channel, so only (delay …), which writes it back, takes it.
const TAP_WORDS = {
  ":vel+": { word: "vel", mode: "add" },
  ":vel*": { word: "vel", mode: "mul" },
  ":semi+": { word: "semi", mode: "add" },
  ":gate*": { word: "gate", mode: "mul" },
  ":pan": { word: "pan", mode: "set", delayOnly: true },
};
const OPTIONS = { echo: new Set([":back"]), delay: new Set([":time"]) };

/** A tap word as a form takes it (its entry), or null: `:pan` is a delay's alone. */
export const tapWordOf = (form, kw) => {
  const w = Object.hasOwn(TAP_WORDS, kw ?? "") ? TAP_WORDS[kw] : null;
  return w && (form === "delay" || !w.delayOnly) ? w : null;
};

const wordsFor = (form) =>
  Object.keys(TAP_WORDS).filter((k) => form === "delay" || !TAP_WORDS[k].delayOnly).join(" ");

/**
 * The shared arguments: `[N]`, then `:word V` pairs and the form's options.
 * `bpm` is the tempo there (an envelope's frame length in ticks).
 * Returns { spec: { count, words: { vel, semi, gate, pan } }, opts, optNodes }
 * or null after a diagnostic.
 */
export function readTapArgs(form, items, env, ctx, diagnostics, trackName, src, bpm) {
  const code = form === "echo" ? "E_ECHO" : "E_DELAY";
  const fail = (suffix, msg) => {
    pushDiag(diagnostics, "error", `${code}_${suffix}`, msg, src, trackName);
    return null;
  };
  let j = 1;
  const count = readCount(items[j], env, diagnostics, trackName, src, ctx.typedDefs ?? null, { what: `(${form} N …)'s count`, min: 0 });
  if (count === undefined) return null; // the evaluator has said why
  if (count !== null) j++;
  const words = {}, opts = {}, optNodes = {};
  for (; j < items.length; j += 2) {
    const kw = atomValue(items[j]);
    if (OPTIONS[form].has(kw)) {
      opts[kw] = atomValue(items[j + 1]);
      optNodes[kw] = items[j + 1];
      continue;
    }
    const w = tapWordOf(form, kw);
    if (!w)
      return fail("TARGET", `(${form} …) writes ${wordsFor(form)} per tap, not ${kw ?? "nothing"}`);
    if (words[w.word]) return fail("ARGS", `(${form} …) writes ${w.word === "vel" ? ":vel+ or :vel*" : kw} once`);
    const vNode = items[j + 1];
    if (!vNode) return fail("ARGS", `(${form} …) needs a value after ${kw}`);
    const spec = readTapValue(w, kw, vNode, count, env, ctx, form, fail, diagnostics, trackName, src, bpm);
    if (!spec) return null;
    words[w.word] = spec;
  }
  if (!Object.keys(words).length) return fail("TARGET", `(${form} …) writes ${wordsFor(form)} per tap`);
  if (Object.values(words).every((w) => w.needsCount))
    return fail("ARGS", `(${form} …): a :pan for every tap needs the tap count first — (${form} 3 :pan right …)`);
  return { spec: { count, words }, opts, optNodes };
}

// One word's V: a list, a curve or a per-tap step.
function readTapValue(w, kw, vNode, count, env, ctx, form, fail, diagnostics, trackName, src, bpm) {
  const { mode } = w;
  // A pan's symbols (left, center, right) are words of the tap, not values
  // the evaluator has: a vector that writes one is read here, numbers beside
  // them. Every other vector is the evaluator's, as anywhere (§7.1).
  const panWord = (n) => (w.word === "pan" && n?.kind === "atom" && Object.hasOwn(symbolsOf("PAN"), n.value) ? symbolsOf("PAN")[n.value] : null);
  if (vNode.kind === "list" && vNode.bracket === "[]" && vNode.items.some((n) => panWord(n) !== null)) {
    const list = vNode.items.filter((n) => n.kind !== "comment").map((n) => panWord(n) ?? parseNumberLike(atomValue(n)));
    if (list.some((v) => v === null))
      return fail("ARGS", `(${form} …): a :pan vector holds left, center, right or numbers`);
    if (count !== null && count !== list.length)
      return fail("ARGS", `(${form} …): ${kw} gives ${list.length} taps, the count ${count}`);
    return { mode, type: "list", list };
  }
  const pan = panWord(vNode);
  if (pan !== null) return { mode, type: "param", by: pan, needsCount: count === null };
  const r = evalValue(vNode, env, { ...ctx, vectors: true });
  if (!r) return null;
  if (r.kind === "vector") { // `(+ 48 min7)`: the taps, as a written [ … ]
    if (count !== null && count !== r.values.length)
      return fail("ARGS", `(${form} …): ${kw} gives ${r.values.length} taps, the count ${count}`);
    return { mode, type: "list", list: r.values };
  }
  if (r.kind === "signal") {
    if (r.spec.steps || r.spec.stages) return fail("ARGS", `(${form} …): the envelope is one curve`);
    requireCurveFrom(r.spec, diagnostics, trackName, `(${form} …)`, src);
    // Its :len in ticks, as the spacing is: a frame length at the tempo here.
    const spec = resolveCurveHold({ ...r.spec }, bpm);
    return { mode, type: "curve", ...spec, frames: spec.lenFrames ? framesToTicks(spec.frames, bpm) : spec.frames };
  }
  if (r.kind !== "scalar") return fail("ARGS", `(${form} …): ${kw} takes a number, a vector or a curve`);
  if (w.word === "pan") return { mode, type: "param", by: r.value, needsCount: count === null };
  if (count === null)
    return fail("ARGS", `(${form} …): a per-tap step needs the tap count first — (${form} 3 ${kw} ${r.value}…)`);
  return { mode, type: "param", by: r.value };
}

// The taps a word gives, each its operand (tap k = 1…).
function operands(spec, count, spacing) {
  if (spec.type === "list") return spec.list;
  if (spec.type === "curve") {
    const { from = 0, to = 0, frames = 0, curve = "linear", params } = spec;
    const n = Math.floor(frames / spacing);
    return Array.from({ length: n }, (_, k) => from + (to - from) * sampleCurveUnit(curve, (k + 1) / n, params));
  }
  const by = spec.by ?? 0;
  return Array.from({ length: count ?? 0 }, (_, k) =>
    spec.mode === "set" ? by : spec.mode === "mul" ? Math.pow(by, k + 1) : by * (k + 1));
}

/**
 * The taps of one note: [{ vel, semi, gate, pan }] — `vel` the tap's
 * velocity from the note's `srcVel`, `semi` semitones from its pitch, `gate`
 * a ratio of its sounding length, `pan` the channel's — each only where its
 * word is written. `{ error }` when the words give two counts of taps.
 */
export function resolveTaps(spec, spacing, srcVel) {
  if (!spec || !(spacing > 0)) return [];
  const lists = Object.entries(spec.words).map(([word, s]) => [word, s, operands(s, spec.count, spacing)]);
  const counts = new Set(lists.filter(([, s]) => s.type !== "param" || !s.needsCount).map(([, , ops]) => ops.length));
  if (spec.count != null) counts.add(spec.count); // a written N is a count like the rest
  if (counts.size > 1)
    return { error: `the words give ${[...counts].join(" and ")} taps: each must give one count (a vector its length, a curve its :len ÷ the spacing, a number the count N)` };
  const n = [...counts][0] ?? spec.count ?? 0;
  return Array.from({ length: n }, (_, k) => {
    const tap = {};
    for (const [word, s, ops] of lists) {
      const v = s.needsCount ? s.by : ops[k];
      if (word === "vel") tap.vel = clampForTarget("VEL", s.mode === "mul" ? srcVel * v : srcVel + v);
      else if (word === "semi") tap.semi = Math.round(v);
      else if (word === "gate") tap.gate = Math.max(0, v);
      else tap.pan = Math.max(-1, Math.min(1, v));
    }
    return tap;
  });
}
