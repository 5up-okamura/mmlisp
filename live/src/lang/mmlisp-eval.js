// ---------------------------------------------------------------------------
// Compile-time evaluator
//
// The channel body is an implicit quasiquote: bare atoms are literal note/
// directive data, and a `()` form whose head is an eval builtin is *computed*
// at compile time. This module is that computation. It is invoked in-walk from
// compileChannelBody (mmlisp2ir.js) at value positions, so it sees track state
// and the lexical `let` environment.
//
// A value is a scalar, a signal (a curve kept symbolic) or a runtime value (a
// `$slot`-bearing expression kept symbolic as the param-opcode chain that
// computes it on the driver). The builtins are `+ - * /`, `min max abs round
// floor mod`, the comparisons and `not`, the curves (via ctx), `let` and `if`;
// docs/language.md §7, rationale in
// .claude/memory/language-open.md §2.
// ---------------------------------------------------------------------------

import { sampleCurveUnit, createSeededRng, STOCHASTIC_LUT_SEED } from "../ir/curves.js";
import { pitchToMidi } from "../ir/pitch.js";

const MAX_DEPTH = 32; // eval nesting guard, independent of def-expansion depth

// A thrown evaluation failure. Caught at the value-position boundary
// (evalScalarValue) and turned into one diagnostic; keeps evalNode recursion
// free of result-plumbing.
export class EvalError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Lexical environment: a scope chain of name → value bindings. Each `let`
// (language.md §7.2) pushes a child scope onto it.
export function makeEnv(parent = null) {
  return { bindings: new Map(), parent };
}

function envLookup(env, name) {
  return envFrame(env, name)?.bindings.get(name);
}

// The frame that binds `name`: an item-position `let`'s frame carries the
// tick it is written at (`origin`), where a curve it names starts (§7.2).
function envFrame(env, name) {
  for (let e = env; e; e = e.parent) {
    if (e.bindings.has(name)) return e;
  }
  return null;
}

// ── Value model ──────────────────────────────────────────────────────────
// An eval value is a scalar (JS double), a signal (a curve/stages/steps spec
// object — the very object parseCurveSpec produces, kept symbolic so LUTs stay
// byte-identical), or a Runtime. Signals are opaque here except
// through ctx.foldSignal (owned by mmlisp2ir.js).
//
// A Runtime is a value that carries a `$` reference, so it is not known until
// the driver runs (language.md §7.1.2). It stays symbolic as the chain of
// param opcodes that computes it, the written parameter itself being the
// accumulator: a seed — `set` (PARAM_SET), `fromval` (PARAM_FROM_VAL) or
// `self` (the parameter's current value) — then `add`/`mul` constants and
// `addval`/`mulval` slots. `ref` is set on a bare `$slot`, the only runtime
// operand an ADD/MUL can take. The driver gains no evaluator: this is the
// whole of what it runs.
class Runtime {
  constructor(steps, ref = null) {
    this.steps = steps;
    this.ref = ref;
  }
}
const isRuntime = (v) => v instanceof Runtime;
// A vector — `[15 9 12 9]` — is a JS array of numbers: a value only where the
// position takes several (ctx.vectors), arithmetic on it elementwise (§7.1).
const isVector = (v) => Array.isArray(v);
const isSignal = (v) => v !== null && typeof v === "object" && !isRuntime(v) && !isVector(v);
const VECTOR_HERE = "a vector goes where a word takes several values — a let, (for [n …]), :vel, a macro — not here";

// A curve read at a moment (ctx.at, §5.4): where a note's word reads its
// value, a curve is its value at the note's time — counted from where it is
// written, or from the `let` that names it — and a `noise` curve one draw. A
// probe (the word's first reading, to tell a value that moves) draws nothing.
function curveAt(spec, frame, ctx) {
  const at = ctx.at;
  at.moved = at.timed = true; // a curve moves with time; a vector only by key-on
  if (spec.curve === "noise" && !spec.steps && !spec.stages)
    return at.probe ? Number(spec.from ?? 0) : drawNoise(spec, ctx);
  // In (note …), a curve with no let of its own in the note stream would
  // start at the note: refused (per-note.js noteMomentCtx).
  if (frame?.origin === undefined && at.literalCurve) throw new EvalError("E_EVAL_TYPE", at.literalCurve);
  const origin = frame?.origin ?? at.origin;
  // (The word's whole value — not an operand — at the term's own depth.)
  return at.sample(spec, Math.max(0, at.tick - origin), ctx.depth === (at.whole ?? 0));
}
// ── Affine arithmetic (scalar ⊕ signal stays symbolic) ─────────────────────
// A running accumulator is either a scalar (spec === null → value = k) or an
// affine transform of one signal (value = coeff·sample + offset). Only the four
// affine operators reach here; `min`/`max`/etc. reject signals.
function affineStart(v) {
  requireFrom(v);
  return isSignal(v) ? { spec: v, coeff: 1, offset: 0 } : { spec: null, offset: v, coeff: 0 };
}

// A curve with no :from starts where its parameter is at run time (§11), a
// value arithmetic cannot know — shifting or scaling it needs the :from. A
// curve with `$` ends, or a scaled macro, is read at run time too.
function requireFrom(v) {
  if (!isSignal(v)) return;
  if (!v.steps && !v.stages && v.from === undefined)
    throw new EvalError("E_CURVE_FROM", "arithmetic on a curve needs its :from");
  if (v.dyn)
    throw new EvalError("E_EVAL_NOT_LOWERABLE", "arithmetic on a curve with $ ends has no lowering");
  if (v.scale)
    throw new EvalError("E_EVAL_NOT_LOWERABLE",
      "a scaled macro (* signal $slot) takes no further arithmetic");
}

// ── Signal ⊕ signal materialization ────────────────────────────────────────
// Two signals combined by `+ - * /` cannot stay symbolic, so they are sampled
// pointwise (mirroring the export-mmb.js curve sampling) into a float `steps`
// spec. What lowers: curve⊕curve, a frame `:len` (Nf / Nms), a common frame
// `:step`; each harder case is a specific error. Round/clamp is deferred to the binding
// site (values stay float here).
function gcd(a, b) { while (b) { [a, b] = [b, a % b]; } return a; }
function lcm(a, b) { return (a / gcd(a, b)) * b; }

function combineOp(op, va, vb) {
  if (op === "+") return va + vb;
  if (op === "-") return va - vb;
  if (op === "*") return va * vb;
  if (vb === 0) throw new EvalError("E_EVAL_DIV_ZERO", "division by zero in signal arithmetic");
  return va / vb;
}

// Sample one signal into { values: float[], loop, period }. Curves only.
function sampleSignal(spec, stepFrames) {
  if (spec.steps) {
    throw new EvalError(
      "E_EVAL_SIGNAL_SHAPE",
      "step-vector operands in signal arithmetic are not supported yet",
    );
  }
  if (!spec.lenFrames) {
    throw new EvalError(
      "E_EVAL_NOT_LOWERABLE",
      "signal arithmetic needs a frame-based :len (e.g. :len 8f)",
    );
  }
  if (spec.waitFrames || spec.waitKeyOff) {
    throw new EvalError(
      "E_EVAL_SIGNAL_HOLD",
      ":wait prefixes are not supported in signal arithmetic",
    );
  }
  const from = Number(spec.from ?? 0);
  const to = Number(spec.to ?? 0);
  const baseFrames = Math.max(1, Math.round(Number(spec.frames ?? 1)));
  const at = (phase) => from + (to - from) * sampleCurveUnit(spec.curve, phase, spec.params);
  if (spec.loop) {
    const period = Math.max(1, Math.round(baseFrames / stepFrames));
    const values = Array.from({ length: period }, (_, i) => at((i * stepFrames) / baseFrames));
    return { values, loop: true, period };
  }
  const n = Math.max(1, Math.ceil(baseFrames / stepFrames));
  const values = Array.from({ length: n }, (_, i) =>
    at(baseFrames <= 1 ? 1 : Math.min(1, (i * stepFrames) / (baseFrames - 1))),
  );
  return { values, loop: false };
}

function materializeSignals(op, aSpec, bSpec, ctx) {
  const stepFrames = ctx.stepFrames;
  if (!(stepFrames > 0)) {
    throw new EvalError(
      "E_EVAL_SIGNAL_STEP",
      "signal arithmetic needs a frame :step (a tick :step is not lowered yet)",
    );
  }
  const a = sampleSignal(aSpec, stepFrames);
  const b = sampleSignal(bSpec, stepFrames);
  if (a.loop !== b.loop) {
    throw new EvalError(
      "E_EVAL_SIGNAL_SHAPE",
      "cannot combine a looping and a one-shot signal",
    );
  }
  let steps;
  let loopIndex = null;
  if (a.loop) {
    const period = lcm(a.period, b.period);
    if (period > 255) {
      throw new EvalError("E_EVAL_SIGNAL_LEN", `combined loop period ${period} exceeds 255 steps`);
    }
    steps = Array.from({ length: period }, (_, i) =>
      combineOp(op, a.values[i % a.period], b.values[i % b.period]),
    );
    loopIndex = 0;
  } else {
    const len = Math.max(a.values.length, b.values.length);
    const last = (v) => v[v.length - 1];
    steps = Array.from({ length: len }, (_, i) =>
      combineOp(
        op,
        i < a.values.length ? a.values[i] : last(a.values),
        i < b.values.length ? b.values[i] : last(b.values),
      ),
    );
  }
  return { steps, loopIndex, releaseIndex: null };
}

function affineCombine(op, acc, x, ctx) {
  requireFrom(x);
  const accScalar = acc.spec === null;
  const xSignal = isSignal(x);
  if (accScalar && !xSignal) {
    // scalar ⊕ scalar
    let k;
    if (op === "+") k = acc.offset + x;
    else if (op === "-") k = acc.offset - x;
    else if (op === "*") k = acc.offset * x;
    else {
      if (x === 0) throw new EvalError("E_EVAL_DIV_ZERO", "division by zero");
      k = acc.offset / x;
    }
    return { spec: null, offset: k, coeff: 0 };
  }
  if (!accScalar && !xSignal) {
    // signal ⊕ scalar — affine
    if (op === "+") return { ...acc, offset: acc.offset + x };
    if (op === "-") return { ...acc, offset: acc.offset - x };
    if (op === "*") return { spec: acc.spec, coeff: acc.coeff * x, offset: acc.offset * x };
    if (x === 0) throw new EvalError("E_EVAL_DIV_ZERO", "division by zero");
    return { spec: acc.spec, coeff: acc.coeff / x, offset: acc.offset / x };
  }
  if (accScalar && xSignal) {
    // scalar ⊕ signal
    if (op === "+") return { spec: x, coeff: 1, offset: acc.offset };
    if (op === "-") return { spec: x, coeff: -1, offset: acc.offset }; // k − sample
    if (op === "*") return { spec: x, coeff: acc.offset, offset: 0 };
    throw new EvalError(
      "E_EVAL_SIGNAL_NONAFFINE",
      "cannot divide by a signal (result is non-affine)",
    );
  }
  // signal ⊕ signal — finalize acc's affine into a concrete curve, then
  // materialize the two signals pointwise into a float `steps` signal.
  const aSpec =
    acc.coeff === 1 && acc.offset === 0
      ? acc.spec
      : ctx.foldSignal(acc.spec, (v) => acc.coeff * v + acc.offset);
  const materialized = materializeSignals(op, aSpec, x, ctx);
  return { spec: materialized, coeff: 1, offset: 0 };
}

function affineFinish(acc, ctx) {
  if (acc.spec === null) return acc.offset; // pure scalar
  if (acc.coeff === 1 && acc.offset === 0) return acc.spec; // untouched — byte-identical
  // Fold the affine transform into the signal's value axis. ctx.foldSignal
  // leaves the time axis (rate/len/step) alone and does not clamp — clamping
  // happens once at the binding site.
  return ctx.foldSignal(acc.spec, (v) => acc.coeff * v + acc.offset);
}

// ── Runtime arithmetic (language.md §7.1.2) ────────────────────────────────
// One binary op with a Runtime operand, extending the accumulator chain; the
// shapes with no opcode are E_EVAL_NOT_LOWERABLE (the honest list). A signal
// times a bare slot is the scaled macro (§7.0): the signal, read with that
// slot as a live depth.
const NOT_LOWERABLE = (msg) => new EvalError("E_EVAL_NOT_LOWERABLE", msg);

function rtChain(x) {
  return isRuntime(x) ? x : new Runtime([{ op: "set", val: x }]);
}

function rtScale(chain, k) {
  if (k === 1) return chain;
  if (k < 0) throw NOT_LOWERABLE("multiply by a negative constant (PARAM_MUL factor is unsigned 8.8)");
  const s = chain.steps;
  if (s.length === 1 && s[0].op === "set") return new Runtime([{ op: "set", val: s[0].val * k }]);
  return new Runtime([...s, { op: "mul", val: k }]);
}

function rtAppend(chain, term) {
  if (term.const !== undefined) {
    if (term.const === 0) return chain;
    const s = chain.steps;
    const last = s.at(-1);
    if ((s.length === 1 && last.op === "set") || last.op === "add")
      return new Runtime([...s.slice(0, -1), { op: last.op, val: last.val + term.const }]);
    return new Runtime([...s, { op: "add", val: term.const }]);
  }
  return new Runtime([...chain.steps, { op: "addval", ref: term.slot }]);
}

function rtMulval(chain, ref, ctx) {
  if (ctx.i16)
    throw NOT_LOWERABLE(`multiply by a $value on ${ctx.i16} is not sign-correct: its value is a signed 16-bit one`);
  return new Runtime([...chain.steps, { op: "mulval", ref }]);
}

function runtimeBinary(op, a, b, ctx) {
  if (isSignal(a) || isSignal(b)) {
    const [sig, other] = isSignal(a) ? [a, b] : [b, a];
    if (op === "*" && isRuntime(other) && other.ref !== null) {
      requireFrom(sig);
      return { ...sig, scale: other.ref };
    }
    throw NOT_LOWERABLE("a curve with a $value has no lowering but the scaled macro (* signal $slot)");
  }
  const bare = (x) => (isRuntime(x) && x.ref !== null ? x.ref : null);
  const num = (x) => (isRuntime(x) ? null : x);
  // A macro is baked per note: its only runtime read is the scaled macro. A
  // number times a bare slot is that form with no signal to scale.
  if (ctx.macro) {
    if (op === "*" && ((num(a) !== null && bare(b) !== null) || (num(b) !== null && bare(a) !== null)))
      throw new EvalError("E_EVAL_TYPE",
        "a scaled macro `(* signal $slot)` needs a signal operand (a curve/LFO), not a scalar");
    throw NOT_LOWERABLE("a macro reads a $value only as a scaled macro (* signal $slot)");
  }
  const ca = num(a), cb = num(b);
  if (op === "*") {
    if (ca !== null) return rtScale(rtChain(b), ca);
    if (cb !== null) return rtScale(rtChain(a), cb);
    if (bare(b) !== null) return rtMulval(a, bare(b), ctx);
    if (bare(a) !== null) return rtMulval(b, bare(a), ctx);
    throw NOT_LOWERABLE("product of two runtime sub-expressions needs a temporary the driver does not have");
  }
  if (op === "/") {
    if (cb === 0) throw new EvalError("E_EVAL_DIV_ZERO", "division by zero");
    if (cb !== null) return rtScale(rtChain(a), 1 / cb);
    throw NOT_LOWERABLE("divide by a runtime value has no opcode");
  }
  if (op === "+") {
    const term = (x) => (num(x) !== null ? { const: x } : bare(x) !== null ? { slot: bare(x) } : null);
    const tb = term(b);
    if (tb) return rtAppend(rtChain(a), tb);
    const ta = term(a);
    if (ta) return rtAppend(rtChain(b), ta);
    throw NOT_LOWERABLE("sum of two runtime sub-expressions needs a temporary the driver does not have");
  }
  // op === "-"
  if (cb !== null) return rtAppend(rtChain(a), { const: -cb });
  if (bare(b) !== null)
    throw NOT_LOWERABLE("subtract a runtime value has no SUB_VAL opcode (invert the slot's range instead)");
  throw NOT_LOWERABLE("subtract-from a runtime value requires negation (not lowerable)");
}

// A left-to-right chain with a Runtime in it: `(+ a b c)` is `(+ (+ a b) c)`.
// Pairs with no Runtime (a signal and a number before the `$`) combine as
// usual.
function runtimeFold(op, args, ctx) {
  if (args.length === 1) {
    if (op === "+" || op === "*") return args[0];
    throw NOT_LOWERABLE(`unary ${op} of a runtime value requires negation (not lowerable)`);
  }
  let acc = args[0];
  for (const x of args.slice(1)) {
    acc =
      isRuntime(acc) || isRuntime(x) || (acc?.scale && isSignal(acc))
        ? runtimeBinary(op, acc, x, ctx)
        : affineFinish(affineCombine(op, affineStart(acc), x, ctx), ctx);
  }
  return acc;
}

// ── Builtin registry ───────────────────────────────────────────────────────
// One entry per evaluable head. `arity` is [min, max] (max null = variadic).
// `apply(args, ctx)` receives already-evaluated operands (scalar or signal) and
// returns a value. This Map is the single source of truth for both dispatch and
// the reserved-name check in collectDefs.
const BUILTINS = new Map();

// A `noise` curve where a number is needed draws one value of its range
// (language.md §11.1): the seed's stream advances with every draw, in compile
// order, so two draws differ and the same score always draws the same. The
// streams are the compile's (ctx.drawStreams, one Map per compileScore); the
// other stochastic curves are movement, and stay curves.
// A `noise` with a :len is movement like the others: the draw is the one
// written with none.
const isDraw = (v) => isSignal(v) && v.curve === "noise" && !(v.frames > 0);
// A curve's :seed put there by the track or the score, not written on the
// curve (curves.js seedOf): its table is that seed's, but a draw comes from
// the track's own stream. A symbol key: copied with the params, never in the IR.
export const SEED_DEFAULT = Symbol("seed from the track or the score");
// The stream a draw advances (ctx.seeds, curves.js): the track's own — its
// curve's `:seed N` stream N there, else the track's current one — so an
// edit on one track moves no other track's draws.
function drawNoise(spec, ctx) {
  const p = spec.params;
  const own = p?.seed != null && !p[SEED_DEFAULT];
  const seed = (own ? p.seed : ctx.seeds?.streamSeed ?? STOCHASTIC_LUT_SEED) >>> 0;
  const key = own ? `${ctx.seeds?.track ?? "score"}|seed:${seed}` : ctx.seeds?.stream ?? `score|seed:${seed}`;
  const streams = ctx.drawStreams ?? (ctx.drawStreams = new Map());
  let rng = streams.get(key);
  if (!rng) streams.set(key, (rng = createSeededRng(seed)));
  const from = Number(spec.from ?? 0), to = Number(spec.to ?? 0);
  return from + (to - from) * rng();
}

const scalarsOnly = (name, args, ctx) =>
  args.map((a) => {
    if (isVector(a)) throw new EvalError("E_EVAL_TYPE", `(${name} …) takes a number, not a vector`);
    if (isRuntime(a))
      throw NOT_LOWERABLE(`${name} with a runtime value has no param-opcode lowering`);
    if (isSignal(a)) {
      if (isDraw(a)) return drawNoise(a, ctx); // (round (noise …)): a draw, rounded
      throw new EvalError(
        "E_EVAL_SIGNAL_NONAFFINE",
        `(${name} …) is not defined on a signal`,
      );
    }
    return a;
  });

// Affine operators: fold a left-to-right chain, tracking one signal affinely
// (or materializing when two signals meet — affineCombine handles both).
const affineOp = (op, seed) => (args, ctx) => {
  if (args.some(isRuntime)) return runtimeFold(op, args, ctx);
  let acc = seed !== undefined ? affineStart(seed) : affineStart(args[0]);
  const rest = seed !== undefined ? args : args.slice(1);
  for (const x of rest) acc = affineCombine(op, acc, x, ctx);
  return affineFinish(acc, ctx);
};

BUILTINS.set("+", { arity: [0, null], apply: affineOp("+", 0) });
BUILTINS.set("*", { arity: [0, null], apply: affineOp("*", 1) });
BUILTINS.set("-", {
  arity: [1, null],
  apply: (args, ctx) =>
    args.length === 1 && !isRuntime(args[0])
      ? affineFinish(affineCombine("-", affineStart(0), args[0], ctx), ctx) // negate
      : affineOp("-")(args, ctx),
});
BUILTINS.set("/", {
  arity: [1, null],
  apply: (args, ctx) =>
    args.length === 1 && !isRuntime(args[0])
      ? affineFinish(affineCombine("/", affineStart(1), args[0], ctx), ctx) // reciprocal
      : affineOp("/")(args, ctx),
});
// `(midi c+4)` — a note name with its octave, as a MIDI number (C4 = 60);
// `(hz a4)` — the same note's frequency (A4 = 440), or a MIDI number's
// (`(hz 69)`, `(hz (+ 60 (noise 0..12)))`). The one place a note name is a
// number: the octave is written, so the value is the same wherever it is.
// These take their operand unevaluated (`raw`): a note name is not a number
// anywhere else (looksLikeMusicToken).
const NOTE_NAME = /^[a-g][+-]?\d+$/i;
const noteOperand = (node, head) => {
  if (node?.kind === "atom" && NOTE_NAME.test(node.value)) return pitchToMidi(node.value);
  if (head === "midi")
    throw new EvalError("E_EVAL_OPERAND", `(midi …) takes a note name with its octave (c4, f+3, b-5), not '${node?.value ?? "a list"}'`);
  return null;
};
BUILTINS.set("midi", { arity: [1, 1], raw: (ops) => noteOperand(ops[0], "midi") });
BUILTINS.set("hz", {
  arity: [1, 1],
  raw: (ops, env, ctx) => {
    let m = noteOperand(ops[0], "hz");
    if (m === null) m = scalarsOnly("hz", [evalNode(ops[0], env, { ...ctx, depth: ctx.depth + 1 })], ctx)[0];
    return 440 * 2 ** ((m - 69) / 12);
  },
});
BUILTINS.set("min", { arity: [1, null], apply: (a, c, n) => Math.min(...scalarsOnly(n, a, c)) });
BUILTINS.set("max", { arity: [1, null], apply: (a, c, n) => Math.max(...scalarsOnly(n, a, c)) });
BUILTINS.set("abs", { arity: [1, 1], apply: (a, c, n) => Math.abs(scalarsOnly(n, a, c)[0]) });
BUILTINS.set("round", { arity: [1, 1], apply: (a, c, n) => Math.round(scalarsOnly(n, a, c)[0]) });
BUILTINS.set("floor", { arity: [1, 1], apply: (a, c, n) => Math.floor(scalarsOnly(n, a, c)[0]) });
// Floored: the result takes the divisor's sign, so a count running down or a
// negative offset still lands in 0..n-1.
BUILTINS.set("mod", {
  arity: [2, 2],
  apply: (a, _c, n) => {
    const [x, m] = scalarsOnly(n, a);
    if (m === 0) throw new EvalError("E_EVAL_DIV_ZERO", "mod by zero");
    return x - m * Math.floor(x / m);
  },
});

// Comparisons and `not` give 1 or 0 — a number, as every value is — and
// `if` (§7.6) takes any non-zero as true. They decide at compile time, so a
// `$` value, known only on the driver, is E_EVAL_TYPE: the driver never branches.
const decided = (name, args, ctx) => {
  args = args.map((a) => (isDraw(a) ? drawNoise(a, ctx) : a)); // (> (noise 0..1) 0.5): a draw
  for (const a of args) {
    if (isRuntime(a))
      throw new EvalError("E_EVAL_TYPE", `(${name} …) decides at compile time; a $value is read at run time`);
    if (isSignal(a)) throw new EvalError("E_EVAL_TYPE", `(${name} …) needs numbers, not a curve`);
    if (isVector(a)) throw new EvalError("E_EVAL_TYPE", `(${name} …) decides one thing, not a vector`);
  }
  return args;
};
const compare = (test) => (a, c, n) => {
  a = decided(n, a, c);
  for (let k = 1; k < a.length; k++) if (!test(a[k - 1], a[k])) return 0;
  return 1;
};
BUILTINS.set("=", { arity: [2, null], apply: compare((x, y) => x === y) });
BUILTINS.set("<", { arity: [2, null], apply: compare((x, y) => x < y) });
BUILTINS.set(">", { arity: [2, null], apply: compare((x, y) => x > y) });
BUILTINS.set("<=", { arity: [2, null], apply: compare((x, y) => x <= y) });
BUILTINS.set(">=", { arity: [2, null], apply: compare((x, y) => x >= y) });
BUILTINS.set("not", { arity: [1, 1], apply: (a, c, n) => (decided(n, a, c)[0] === 0 ? 1 : 0) });

// A builtin over vectors, element by element (§7.1): a number stands for
// every element, vectors meet from their first — and where one has no
// element the others' stand as they are, so the result is the longest's
// length. A comparison decides one thing at compile time, so it takes no
// vector.
const DECIDING = new Set(["=", "<", ">", "<=", ">=", "not"]);
function applyElementwise(builtin, args, ctx, head) {
  args = args.map((a) => (isDraw(a) ? drawNoise(a, ctx) : a)); // (+ chord (noise 0..2)): a number
  if (DECIDING.has(head)) throw new EvalError("E_EVAL_TYPE", `(${head} …) decides one thing, not a vector`);
  if (args.some((a) => isRuntime(a) || isSignal(a)))
    throw new EvalError("E_EVAL_TYPE", `(${head} …) over a vector takes numbers: a vector holds numbers, not a ${args.some(isRuntime) ? "$value" : "curve"}`);
  const length = Math.max(...args.filter(isVector).map((a) => a.length));
  return Array.from({ length }, (_, k) => {
    const here = args.filter((a) => !isVector(a) || k < a.length).map((a) => (isVector(a) ? a[k] : a));
    // One value alone where several were written: it passes, (- x) not taken.
    return here.length === 1 && args.length > 1 ? here[0] : builtin.apply(here, ctx, head);
  });
}

// Value-producing heads that dispatch to the evaluator in value positions:
// the builtins plus the `let` and `if` special forms (§7.2, §7.6).
const VALUE_HEADS = new Set([...BUILTINS.keys(), "let", "if"]);

// Heads that also read as eval forms elsewhere (item/length positions) —
// reserved so a def cannot shadow them. `note` and `for` are item-only
// (§7.3, §7.5); `ticks`/`frames` are length-only bridges (§7.4); they are
// handled in mmlisp2ir.js, but naming a def after them is still `E_DEF_RESERVED`.
const RESERVED_HEADS = new Set([...VALUE_HEADS, "note", "for", "ticks", "frames"]);

/** True when `name` dispatches to the evaluator in a value position (arithmetic
 *  builtins + `let`). Curve names are handled separately (via ctx). */
export function isEvalHead(name) {
  return typeof name === "string" && VALUE_HEADS.has(name);
}

/** True when `name` is any reserved eval head (for the `E_DEF_RESERVED` check). */
export function isReservedHead(name) {
  return typeof name === "string" && RESERVED_HEADS.has(name);
}

const atomVal = (n) =>
  n && (n.kind === "atom" || n.kind === "string") ? n.value : null;

// A `let` form's bindings, `[name expr …]`: the [name, expr] node pairs, in
// order. Shared with mmlisp2ir.js's def expansion, the one other reader of the
// shape. Throws E_LET_BINDING when the vector is missing or uneven.
export function letPairs(bindingNode) {
  if (!bindingNode || bindingNode.kind !== "list" || bindingNode.bracket !== "[]") {
    throw new EvalError("E_LET_BINDING", "let binds as [name expr …], e.g. (let [root 60] …)");
  }
  const flat = bindingNode.items.filter((n) => n.kind !== "comment");
  if (flat.length % 2 !== 0) {
    throw new EvalError("E_LET_BINDING", "let's [name expr …] needs an expr for every name");
  }
  const pairs = [];
  for (let k = 0; k < flat.length; k += 2) pairs.push([flat[k], flat[k + 1]]);
  return pairs;
}

// A binding's name, checked: a symbol that is not a note-stream token
// (ctx.isNoteStreamToken → E_LET_NAME) and not a def/paramDef name
// (ctx.isDefName → E_LET_SHADOWS_DEF). `form` names the head in messages.
function bindName(node, ctx, form) {
  const name = atomVal(node);
  if (!name || node.kind !== "atom") {
    throw new EvalError("E_LET_NAME", `${form} binding name must be a symbol`);
  }
  if (ctx.isNoteStreamToken && ctx.isNoteStreamToken(name)) {
    throw new EvalError("E_LET_NAME", `${form} name '${name}' collides with a note/length token`);
  }
  if (ctx.isDefName && ctx.isDefName(name)) {
    throw new EvalError("E_LET_SHADOWS_DEF", `${form} name '${name}' shadows a def`);
  }
  return name;
}

// Bind a `let` form's `[name expr …]` vector sequentially (let*) into a fresh
// child env. Values evaluate in the growing env and may be scalars or
// signals. Throws EvalError on any problem.
function bindLet(items, env, ctx) {
  const child = makeEnv(env);
  for (const pair of letPairs(items[1])) {
    const name = bindName(pair[0], ctx, "let");
    // A let binds a vector as it binds a number, and a curve as a curve:
    // where the name is read decides — its value at that moment, a `noise`
    // one draw a use — whichever position the let itself is written in.
    const value = evalNode(pair[1], child, { ...ctx, depth: ctx.depth + 1, vectors: true, draws: false, at: undefined });
    child.bindings.set(name, value);
  }
  return child;
}

/**
 * Item-position `let`: bind the form's declarations and return the extended env
 * for the body walk, or null after pushing a diagnostic. (The body is compiled
 * in place by the caller — mmlisp2ir.js.)
 */
export function evalLet(node, env, ctx) {
  const items = (node.items || []).filter((n) => n.kind !== "comment");
  try {
    return bindLet(items, env ?? makeEnv(null), { ...ctx, depth: 0 });
  } catch (e) {
    if (e instanceof EvalError) {
      ctx.pushDiag(ctx.diagnostics, "error", e.code, e.message, ctx.src, ctx.trackName);
      return null;
    }
    throw e;
  }
}

// `(for [name values …] body…)` (§7.5): the env of every pass, in order. A
// name's values are `A..B` — integers, both ends included, either direction —
// or a `[…]` of numbers, names and expressions; several pairs nest, the first
// outermost, and a later pair's values see the earlier names. Every value is
// a number: a `$` reads at run time and a curve is not a count, so both are
// E_EVAL_TYPE. More than FOR_MAX passes is E_FOR_COUNT.
const FOR_MAX = 4096;
const INT_RANGE_RE = /^(-?\d+)\.\.(-?\d+)$/;
function forValues(node, env, ctx) {
  const range = node.kind === "atom" ? INT_RANGE_RE.exec(node.value) : null;
  if (range) {
    const a = Number(range[1]), b = Number(range[2]), d = a <= b ? 1 : -1;
    if (Math.abs(b - a) + 1 > FOR_MAX) throw new EvalError("E_FOR_COUNT", `for: more than ${FOR_MAX} passes`);
    return Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => a + k * d);
  }
  if (node.kind === "list" && node.bracket === "[]") {
    return node.items.filter((n) => n.kind !== "comment").map((n) => {
      const v = evalNode(n, env, { ...ctx, depth: ctx.depth + 1, draws: true }); // [60 (noise 60..72)]: a draw
      if (typeof v !== "number") {
        throw new EvalError("E_EVAL_TYPE", isRuntime(v)
          ? "for: a $value is read at run time, so it cannot pick the passes"
          : "for: a value must be a number, not a curve");
      }
      return v;
    });
  }
  // An expression or a name that yields a vector: `(+ 60 chord)`, `scale`.
  const named = node.kind === "atom" && envFrame(env, node.value);
  if (named || (node.kind === "list" && node.bracket === "()")) {
    const v = evalNode(node, env, { ...ctx, depth: ctx.depth + 1, vectors: true, draws: true });
    if (isVector(v)) {
      if (v.length > FOR_MAX) throw new EvalError("E_FOR_COUNT", `for: more than ${FOR_MAX} passes`);
      return v;
    }
    if (isRuntime(v)) throw new EvalError("E_EVAL_TYPE", "for: a $value is read at run time, so it cannot pick the passes");
    if (isSignal(v)) throw new EvalError("E_EVAL_TYPE", "for: a curve is not a list of numbers");
  }
  throw new EvalError("E_FOR_VALUES", "for takes a name's values as A..B (integers), [v …] or an expression that yields a vector, e.g. (for [i 0..7] …)");
}
function forEnvs(pairs, env, ctx) {
  if (!pairs.length) return [env];
  const [[nameNode, valuesNode], ...rest] = pairs;
  const name = bindName(nameNode, ctx, "for");
  const out = [];
  for (const v of forValues(valuesNode, env, ctx)) {
    const child = makeEnv(env);
    child.bindings.set(name, v);
    for (const e of forEnvs(rest, child, ctx)) {
      out.push(e);
      if (out.length > FOR_MAX) throw new EvalError("E_FOR_COUNT", `for: more than ${FOR_MAX} passes`);
    }
  }
  return out;
}

/**
 * Item-position `for`: the env of every pass, in order, for the caller to
 * compile the body in (mmlisp2ir.js) — or null after pushing a diagnostic.
 */
export function evalFor(node, env, ctx) {
  const items = (node.items || []).filter((n) => n.kind !== "comment");
  try {
    let pairs;
    try { pairs = letPairs(items[1]); } catch (e) {
      throw new EvalError("E_FOR_VALUES", "for binds as [name values …], e.g. (for [i 0..7] …)");
    }
    if (!pairs.length) throw new EvalError("E_FOR_VALUES", "for needs a name and its values, e.g. (for [i 0..7] …)");
    return forEnvs(pairs, env ?? makeEnv(null), { ...ctx, depth: 0 });
  } catch (e) {
    if (e instanceof EvalError) {
      ctx.pushDiag(ctx.diagnostics, "error", e.code, e.message, ctx.src, ctx.trackName);
      return null;
    }
    throw e;
  }
}

// An `if`'s test, decided now: true when it is a non-zero number.
function ifTest(node, env, ctx) {
  const v = evalNode(node, env, { ...ctx, depth: ctx.depth + 1, draws: true });
  return decided("if", [v], ctx)[0] !== 0;
}

/**
 * Item-position `(if test then [else])` (§7.6): the branch to compile in place
 * (mmlisp2ir.js) — an empty list when the test fails with no else — or null
 * after pushing a diagnostic.
 */
export function evalIf(node, env, ctx) {
  const items = (node.items || []).filter((n) => n.kind !== "comment");
  try {
    if (items.length < 3 || items.length > 4) {
      throw new EvalError("E_EVAL_ARITY", "if takes a test, a then and an optional else: (if test then [else])");
    }
    if (ifTest(items[1], env ?? makeEnv(null), { ...ctx, depth: 0 })) return [items[2]];
    return items.length === 4 ? [items[3]] : [];
  } catch (e) {
    if (e instanceof EvalError) {
      ctx.pushDiag(ctx.diagnostics, "error", e.code, e.message, ctx.src, ctx.trackName);
      return null;
    }
    throw e;
  }
}

// A length-grammar smell test: reject note/length/rest atoms as arithmetic
// operands (no implicit note→number coercion). The
// authoritative note-stream predicates live in mmlisp2ir.js and reach the
// evaluator via ctx.isNoteStreamToken for `let` name validation.
function looksLikeMusicToken(s) {
  return /^[_<>]|^[a-g][+-]?(\d|\/|\.|t$|f$)|^[ov][+-]/.test(s);
}

// ── The evaluator ────────────────────────────────────────────────────────
// Returns a scalar (JS double) or a signal (spec object). Floats are legal
// throughout; integerization happens only at the binding site.
// Curve heads are resolved through ctx.parseCurve — the evaluator
// stays free of curve internals. Throws EvalError on failure.
function evalNode(node, env, ctx) {
  if (ctx.depth > MAX_DEPTH) {
    throw new EvalError("E_EVAL_DEPTH", "eval nesting too deep");
  }

  if (!node) throw new EvalError("E_EVAL_OPERAND", "missing operand");

  if (node.kind === "atom" || node.kind === "string") {
    const v = node.value;
    if (node.kind === "string") {
      throw new EvalError("E_EVAL_OPERAND", `string is not a number: "${v}"`);
    }
    // Numeric literal.
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v)) return Number(v);
    // Runtime value reference: a Runtime where the position lowers one
    // (ctx.resolveSlot), else an error rather than a mis-fold. `$<param>`
    // naming the parameter being written reads that parameter (self).
    if (v.startsWith("$")) {
      if (!ctx.resolveSlot) {
        throw new EvalError(
          "E_EVAL_NOT_LOWERABLE",
          `runtime value ${v} cannot be used in a compile-time expression`,
        );
      }
      const name = v.slice(1);
      if (name !== "time" && ctx.isSelf?.(name)) return new Runtime([{ op: "self" }]);
      const ref = ctx.resolveSlot(v);
      return new Runtime([{ op: "fromval", ref }], ref);
    }
    // A `let`-bound name.
    const frame = envFrame(env, v);
    if (frame) {
      const bound = frame.bindings.get(v);
      if (isVector(bound) && ctx.at) ctx.at.moved = true;
      if (isSignal(bound) && ctx.at) return curveAt(bound, frame, ctx);
      if (isDraw(bound) && ctx.draws) return drawNoise(bound, ctx); // a let's noise draws at each use
      return bound;
    }
    if (looksLikeMusicToken(v)) {
      throw new EvalError(
        "E_EVAL_OPERAND",
        `note/length token '${v}' is not a number`,
      );
    }
    throw new EvalError("E_EVAL_OPERAND", `unbound name '${v}'`);
  }

  if (node.kind === "list") {
    const items = node.items.filter((n) => n.kind !== "comment");
    const head = items[0] && items[0].kind === "atom" ? items[0].value : null;

    // `let` in a value/expression position: bind, then evaluate a single body
    // expression in the extended env (§7.2).
    if (head === "let") {
      const child = bindLet(items, env, ctx);
      const body = items.slice(2);
      if (body.length !== 1) {
        throw new EvalError(
          "E_EVAL_ARITY",
          "let in a value position takes exactly one body expression",
        );
      }
      return evalNode(body[0], child, { ...ctx, depth: ctx.depth + 1 });
    }

    // `if` in a value position: the else is required (a value is always
    // produced), and only the chosen branch is evaluated (§7.6).
    if (head === "if") {
      if (items.length !== 4) {
        throw new EvalError("E_EVAL_ARITY", "if in a value position takes a test, a then and an else");
      }
      const pick = ifTest(items[1], env, ctx) ? items[2] : items[3];
      return evalNode(pick, env, { ...ctx, depth: ctx.depth + 1 });
    }

    // `[a b c]` → a vector, its elements numbers.
    if (node.bracket === "[]") {
      if (ctx.at) ctx.at.moved = true;
      const out = items.map((n) => evalNode(n, env, { ...ctx, depth: ctx.depth + 1, draws: true }));
      if (!out.length) throw new EvalError("E_EVAL_TYPE", "a vector holds at least one number");
      if (!out.every((x) => typeof x === "number" && Number.isFinite(x)))
        throw new EvalError("E_EVAL_TYPE", "a vector holds numbers");
      return out;
    }

    // Curve head → a symbolic signal (delegated to parseCurveSpec via ctx).
    if (head && ctx.curveNames && ctx.curveNames.has(head)) {
      const spec = ctx.parseCurve(node, env);
      if (!spec) {
        throw new EvalError("E_EVAL_UNKNOWN_HEAD", `bad curve '${head}'`);
      }
      if (ctx.at) return curveAt(spec, null, ctx);
      return isDraw(spec) && ctx.draws ? drawNoise(spec, ctx) : spec;
    }

    const builtin = head && BUILTINS.get(head);
    if (!builtin) {
      throw new EvalError(
        "E_EVAL_UNKNOWN_HEAD",
        head === "for" || head === "note"
          ? `'${head}' writes notes, so it goes in the note stream, not in a value`
          : `unknown function '${head ?? ""}' (not a curve or an expression)`,
      );
    }
    const operands = items.slice(1);
    const [amin, amax] = builtin.arity;
    if (operands.length < amin || (amax !== null && operands.length > amax)) {
      throw new EvalError(
        "E_EVAL_ARITY",
        `(${head} …) arity: expected ${amax === null ? `≥ ${amin}` : amin === amax ? amin : `${amin}..${amax}`}, got ${operands.length}`,
      );
    }
    if (builtin.raw) return builtin.raw(operands, env, ctx);
    const args = operands.map((n) =>
      evalNode(n, env, { ...ctx, depth: ctx.depth + 1 }),
    );
    // `(max chord)`: one vector's greatest element — given several values,
    // min and max go element by element as the rest do.
    if ((head === "min" || head === "max") && args.length === 1 && isVector(args[0]))
      return Math[head](...args[0]);
    return args.some(isVector) ? applyElementwise(builtin, args, ctx, head) : builtin.apply(args, ctx, head);
  }

  throw new EvalError("E_EVAL_OPERAND", "unrecognized node");
}

/**
 * Value-position entry point. `node` is a `()` form already known to be an eval
 * builtin (the caller checks `isEvalHead`). Returns a discriminated result —
 * `{kind:"scalar", value}` or `{kind:"signal", spec}` — or null after pushing
 * one diagnostic on failure.
 *
 * @param {object} node   the `()` form
 * @param {object} env    lexical environment (makeEnv chain)
 * @param {{ pushDiag, diagnostics, trackName, src, parseCurve, curveNames,
 *           foldSignal }} ctx
 */
export function evalValue(node, env, ctx) {
  try {
    const r = evalNode(node, env ?? makeEnv(null), { ...ctx, depth: 0 });
    // A vector inside is arithmetic's (`(max chord)` is a number); one that
    // is the value goes only where the position takes several.
    if (isVector(r) && !ctx.vectors) throw new EvalError("E_EVAL_TYPE", VECTOR_HERE);
    if (isRuntime(r)) return { kind: "runtime", steps: r.steps };
    if (isVector(r)) return { kind: "vector", values: r };
    return isSignal(r) ? { kind: "signal", spec: r } : { kind: "scalar", value: r };
  } catch (e) {
    if (e instanceof EvalError) {
      ctx.pushDiag(ctx.diagnostics, "error", e.code, e.message, ctx.src, ctx.trackName);
      return null;
    }
    throw e;
  }
}

/**
 * Scalar-only value position (e.g. length bridges). Returns the
 * number, or null after a diagnostic — a signal result is `E_EVAL_TYPE`.
 */
export function evalScalarValue(node, env, ctx) {
  const r = evalValue(node, env, { ...ctx, draws: true });
  if (r === null) return null;
  if (r.kind === "runtime" || r.kind === "vector") {
    ctx.pushDiag(ctx.diagnostics, "error", "E_EVAL_TYPE",
      `expected a number here, got a ${r.kind === "vector" ? "vector" : "$value"}`, ctx.src, ctx.trackName);
    return null;
  }
  if (r.kind === "signal") {
    if (isDraw(r.spec)) return drawNoise(r.spec, ctx); // a number is needed: one draw
    ctx.pushDiag(
      ctx.diagnostics,
      "error",
      "E_EVAL_TYPE",
      "expected a number here, got a signal (curve)",
      ctx.src,
      ctx.trackName,
    );
    return null;
  }
  return r.value;
}

/** Look up a `let`-bound name in a value position (bare atom). Returns the
 *  bound value (scalar or signal) or undefined. */
export function lookupBound(env, name) {
  return env ? envLookup(env, name) : undefined;
}

// Whether a value written here reads a `$slot`: a `$name` in it, or a `let`
// name bound to one.
export function readsSlot(node, env) {
  if (node?.kind === "list") return node.items.some((n) => readsSlot(n, env));
  if (node?.kind !== "atom" || typeof node.value !== "string") return false;
  return node.value.startsWith("$") || isRuntime(lookupBound(env, node.value));
}

/**
 * Length-position bridge (§7.4): resolve `(ticks expr)` / `(frames expr)` to a
 * unit-tagged non-negative integer. Returns `{unit:"tick"|"frame", value}` for
 * those heads, or null for any other node (the caller then uses the normal
 * length-token parser). Diagnostics: a non-scalar or unknown head errors.
 */
export function evalLengthValue(node, env, ctx) {
  if (!node || node.kind !== "list" || node.bracket !== "()") return null;
  const items = node.items.filter((n) => n.kind !== "comment");
  const head = atomVal(items[0]);
  if (head !== "ticks" && head !== "frames") return null;
  try {
    if (items.length !== 2) {
      throw new EvalError("E_EVAL_ARITY", `(${head} expr) takes one argument`);
    }
    const v = evalNode(items[1], env ?? makeEnv(null), { ...ctx, depth: 0, draws: true });
    if (isVector(v)) throw new EvalError("E_EVAL_TYPE", `(${head} …) needs a number, got a vector`);
    if (isSignal(v) || isRuntime(v)) {
      throw new EvalError("E_EVAL_TYPE", `(${head} …) needs a number, got a ${isRuntime(v) ? "$value" : "signal"}`);
    }
    return { unit: head === "frames" ? "frame" : "tick", value: Math.max(0, Math.round(v)) };
  } catch (e) {
    if (e instanceof EvalError) {
      ctx.pushDiag(ctx.diagnostics, "error", e.code, e.message, ctx.src, ctx.trackName);
      return { unit: "error", value: 0 };
    }
    throw e;
  }
}
