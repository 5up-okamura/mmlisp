// Curves and the evaluation context: a curve spec parsed, its values
// folded, the compile's seeded draw streams, a constant read at compile
// time, a tempo sweep from a curve, a macro's curve as steps.

import { sampleCurveUnit, STOCHASTIC_LUT_SEED } from "../../ir/curves.js";
import { parseNumberLike, atomValue, pushDiag, parseIntLike, nodeSrc } from "./diag.js";
import { parseRangeToken, parseLengthToken, isFrameToken, resolveCurveHold, isNoteStreamToken, framesToTicks, parseStepToken, resolveMacroLen } from "./length.js";
import { lookupBound, isEvalHead, evalScalarValue, evalLengthValue, evalValue, SEED_DEFAULT } from "../mmlisp-eval.js";

const STOCHASTIC_CURVE_NAMES = new Set(["noise", "pink", "perlin", "brown"]);

// Curve function names recognized in inline curve specs (PARAM_SWEEP authoring)
export const CURVE_NAMES = new Set([
  "linear",
  "ease-in",
  "ease-out",
  "ease-inout",
  "ease-in-sine",
  "ease-out-sine",
  "ease-inout-sine",
  "ease-in-quad",
  "ease-out-quad",
  "ease-inout-quad",
  "ease-in-cubic",
  "ease-out-cubic",
  "ease-inout-cubic",
  "ease-in-quart",
  "ease-out-quart",
  "ease-inout-quart",
  "ease-in-quint",
  "ease-out-quint",
  "ease-inout-quint",
  "ease-in-expo",
  "ease-out-expo",
  "ease-inout-expo",
  "ease-in-circ",
  "ease-out-circ",
  "ease-inout-circ",
  "ease-in-back",
  "ease-out-back",
  "ease-inout-back",
  "ease-in-elastic",
  "ease-out-elastic",
  "ease-inout-elastic",
  "ease-in-bounce",
  "ease-out-bounce",
  "ease-inout-bounce",
  "sin",
  "triangle",
  "square",
  "saw",
  "ramp",
  "noise",
  "pink",
  "perlin",
  "brown",
]);

// Loop waveforms produce PARAM_SWEEP with loop:true; easing/linear produce loop:false
export const LOOP_CURVE_NAMES = new Set([
  "sin",
  "triangle",
  "square",
  "saw",
  "ramp",
  "noise",
  "pink",
  "perlin",
  "brown",
]);

// A compile-time number in a value position (language.md §7.1): a literal, a
// `let` name, or an expression — `(+ 1 2)`, `(midi c4)`, a `noise` draw. The
// one reader for every count, id, option, ratio and level that resolves at
// compile time, so no position takes literals only. isConstNumberNode says
// whether a node is one (an optional positional asks first); readConstNumber
// returns the number, null when the node is not one (the caller says what the
// position takes), or undefined when an expression failed (the evaluator has
// said why).
export function isConstNumberNode(node, env) {
  if (!node) return false;
  if (node.kind === "atom")
    return parseNumberLike(node.value) !== null || typeof lookupBound(env, node.value) === "number";
  const head = atomValue(node.items?.[0]);
  return node.kind === "list" && node.bracket === "()" && (isEvalHead(head) || head === "noise");
}
// A count — a loop's passes, a tap form's taps, an echo's :back — is a
// whole number in `min`..`max`: a fraction is rounded as any written value
// is, one out of range is said (W_COUNT) and plays as the nearest that is
// in it. null: not a number; undefined: the evaluator has said why.
export function readCount(node, env, diagnostics, trackName, src, typedDefs, { what, min, max = Infinity }) {
  const v = readConstNumber(node, env, diagnostics, trackName, src, typedDefs);
  if (v == null) return v;
  const n = Math.round(v), fit = Math.max(min, Math.min(max, n));
  if (fit !== n)
    pushDiag(diagnostics, "warning", "W_COUNT",
      `${what} is ${max === Infinity ? `${min} or more` : `${min}..${max}`}: ${n} plays as ${fit}`, src, trackName);
  return fit;
}
export function readConstNumber(node, env, diagnostics, trackName, src, typedDefs = null) {
  if (!isConstNumberNode(node, env)) return null;
  if (node.kind === "atom") {
    const n = parseNumberLike(node.value);
    return n !== null ? n : lookupBound(env, node.value);
  }
  return evalScalarValue(node, env, makeEvalCtx(diagnostics, trackName, src, typedDefs)) ?? undefined;
}

// A word the compiler reads (`:oct`, `:vel`, a `+` on the tempo …) as one
// number: a number, a let-bound name or an expression. (A `$slot` is refused
// before its reader, track.js.) Written or computed, it is the number: the
// word's reader rounds it to its step (`:oct` a whole octave, `:vel` an
// eighth).
export function compileTimeScalar(node, raw, op, evalEnv, keyword, diagnostics, trackName, src, typedDefs) {
  if (node?.kind === "list") {
    const head = atomValue(node.items?.[0]);
    if (isConstNumberNode(node, evalEnv)) {
      return evalScalarValue(node, evalEnv, makeEvalCtx(diagnostics, trackName, src, typedDefs));
    }
    pushDiag(diagnostics, "error", "E_VALUE_COMPILE_TIME",
      `${keyword} takes a number or an expression, not (${head ?? ""} …) — use a (macro …) for motion`,
      src, trackName);
    return null;
  }
  const bound = lookupBound(evalEnv, raw);
  if (typeof bound === "number") return bound;
  const v = parseNumberLike(raw);
  if (v !== null && !Number.isNaN(v)) return v;
  pushDiag(diagnostics, "error", "E_VALUE_COMPILE_TIME", `${keyword} takes a number, not ${raw}`, src, trackName);
  return null;
}

export function exprHasValRef(node) {
  if (node?.kind === "atom")
    return typeof node.value === "string" && node.value.startsWith("$");
  if (node?.kind === "list") return node.items.some(exprHasValRef);
  return false;
}

// A curve that is not an inline sweep has no current value to start from —
// a macro's table is baked per note, a delay's envelope is laid out at
// compile time — so its :from must be written (§11).
export function requireCurveFrom(spec, diagnostics, trackName, where, src = null) {
  if (spec && !spec.steps && !spec.stages && spec.from === undefined && diagnostics)
    pushDiag(diagnostics, "error", "E_CURVE_FROM",
      `a curve in ${where} needs its :from (only an inline sweep starts from the current value)`,
      src, trackName);
}

// How each curve param reads a number (curveParamToken); `:from` / `:to` are
// numbers, or lengths on a PCM point. The keys a bare `$slot` feeds (§8).
const CURVE_PARAM_KIND = {
  ":len": "length", ":hold": "length", ":wait": "length",
  ":phase": "int", ":duty": "int", ":skew": "int", ":octaves": "int", ":seed": "int",
  ":rate": "number", ":jitter": "number", ":beta": "number", ":lacunarity": "number",
  ":persistence": "number", ":leak": "number",
};
const CURVE_DYN_KEYS = new Set([":from", ":to", ":len", ":rate"]);

// A curve parameter's value (language.md §11) as the token its reader takes.
// An atom is itself — a literal, or a bare `$slot` the caller records as a
// dynamic source — unless it is a `let` name; a `let` name or an expression is
// evaluated at compile time and its number written back as the token the same
// bare number would be. `kind` is how the param reads a number: "int" and
// "length" round it (a length's number is a note denominator, §7.4, and a
// `(ticks …)` / `(frames …)` bridge becomes an `Nt` / `Nf` token); "number"
// keeps it. A `$` inside an expression is an error: the driver reads one slot
// as-is, so a curve param takes a bare `$slot` or a compile-time value.
// Returns the token (null when there is none), or undefined after a diagnostic.
export function curveParamToken(node, env, kind, key, head, dynOk, diagnostics, src, trackName) {
  if (!node) return null;
  const err = (code, msg) => {
    if (diagnostics) pushDiag(diagnostics, "error", code, msg, src, trackName);
  };
  const runtime = () =>
    err("E_CURVE_PARAM_RUNTIME",
      `curve param ${key} on ${head} takes ${dynOk ? "one bare slot ($v) or " : ""}a compile-time value, ` +
      `not ${dynOk ? "an expression with a $" : "a $slot"} — the driver reads ${dynOk ? "one slot as-is" : "no slot here"}`);
  if (node.kind === "atom" && !(env && lookupBound(env, node.value) !== undefined))
    return node.value.startsWith("$") && !dynOk ? runtime() : node.value;
  if (node.kind === "atom" || (node.kind === "list" && node.bracket === "()")) {
    if (exprHasValRef(node)) return runtime();
    const ctx = {
      ...makeEvalCtx(diagnostics ?? [], trackName, src),
      resolveSlot: (raw) => slotRef(raw, diagnostics, trackName, src), // a let name bound to a `$` expression
    };
    if (kind === "length") {
      const lv = evalLengthValue(node, env, ctx);
      if (lv) return lv.unit === "error" ? undefined : `${lv.value}${lv.unit === "frame" ? "f" : "t"}`;
    }
    const r = evalValue(node, env, { ...ctx, draws: true }); // a `noise` there is one draw
    if (!r) return undefined;
    if (r.kind === "runtime") return runtime();
    if (r.kind === "signal")
      return err("E_EVAL_TYPE", `curve param ${key} on ${head} takes a number, not a curve`);
    return String(kind === "number" ? r.value : Math.round(r.value));
  }
  return null;
}

/**
 * Parse an inline curve spec node, e.g. (ease-out :from 28 :to 20 :len 8).
 * Returns a PARAM_SWEEP args object or null if the node is not a curve form.
 */
export function parseCurveSpec(
  node,
  diagnostics = null,
  src = null,
  trackName = null,
  requireCurve = false,
  // How a value in `:from` / `:to` is read. The PCM range points pass a
  // length-token reader here, so `(linear :from 16 :to 64)` sweeps a 16th
  // note down to a 64th instead of the bare numbers 16 and 64.
  scalar = null,
  // The lexical `let` env, so a param can name a binding (§7.2).
  env = null,
) {
  const readScalar = scalar ?? parseNumberLike;
  if (!node || node.kind !== "list" || !node.items || node.items.length === 0)
    return null;
  const head = atomValue(node.items[0]);
  if (!CURVE_NAMES.has(head)) {
    // A `(...)` in a value position must be a curve; an unknown head is a typo
    // (e.g. the literal word `curve`, or a misspelled easing name) — flag it
    // instead of silently falling through to a literal/zero. `[...]` step
    // vectors and non-list values are left to their own parsers.
    if (requireCurve && node.bracket === "()" && diagnostics) {
      pushDiag(
        diagnostics,
        "error",
        "E_EVAL_UNKNOWN_HEAD",
        `unknown function '${head ?? ""}' (not a curve or an expression)`,
        src ?? nodeSrc(node),
        trackName,
      );
    }
    return null;
  }

  let from;
  let to;
  let frames;
  let lenFrames = false; // :len given as Nf (frames) vs ticks (note-length / Nt)
  let waitTicks = null;
  let waitFrames = null;
  let waitKeyOff = false;
  let loopMode = null; // :mode loop / shot; null = the curve's own (§11)
  let holdLen = null; // :hold as written: { n, frames }
  const params = {};
  let hasParams = false;
  // Dynamic curve params: $name in :from/:to/:rate/:len records a runtime
  // slot source here (with a placeholder static value); the player resolves
  // it at note-on — a `:len` by the slot's def-val :unit.
  const dyn = {};
  let hasDyn = false;
  const dynSrc = (v) => slotRef(v, diagnostics, trackName, src ?? nodeSrc(node));

  const COMMON_PARAM_KEYS = new Set([":phase", ":rate", ":wait"]);
  const LOOP_WAVE_PARAM_KEYS = new Set([":duty", ":skew"]);
  const STOCHASTIC_PARAM_KEYS = new Set([
    ":hold",
    ":jitter",
    ":beta",
    ":octaves",
    ":lacunarity",
    ":persistence",
    ":leak",
    ":seed",
  ]);
  const STOCHASTIC_CURVES = STOCHASTIC_CURVE_NAMES;
  const LOOP_WAVE_CURVES = new Set([
    "sin",
    "triangle",
    "square",
    "saw",
    "ramp",
  ]);

  const supportsParamKey = (curveName, key) => {
    if (COMMON_PARAM_KEYS.has(key)) return true;
    if (LOOP_WAVE_PARAM_KEYS.has(key)) return LOOP_WAVE_CURVES.has(curveName);
    if (!STOCHASTIC_PARAM_KEYS.has(key)) return false;
    if (!STOCHASTIC_CURVES.has(curveName)) return false;
    if (key === ":seed") return true; // all four stochastic curves
    if (key === ":beta") return curveName === "pink";
    if (key === ":octaves" || key === ":lacunarity" || key === ":persistence") {
      return curveName === "perlin";
    }
    if (key === ":leak") return curveName === "brown";
    return true;
  };

  const clampNum = (n, min, max) => Math.max(min, Math.min(max, n));
  const clampWithWarning = (n, min, max, key) => {
    const clamped = clampNum(n, min, max);
    if (
      diagnostics &&
      Number.isFinite(n) &&
      Number.isFinite(clamped) &&
      clamped !== n
    ) {
      pushDiag(
        diagnostics,
        "warning",
        "W_CURVE_PARAM_CLAMPED",
        `curve param ${key} out of range (${min}..${max}); clamped: ${n} -> ${clamped}`,
        src ?? nodeSrc(node),
        trackName,
      );
    }
    return clamped;
  };
  // A value that does not read is dropped, as before — but said, so a typo
  // in a curve param is not silent.
  const badParam = (key, v) => {
    if (diagnostics)
      pushDiag(diagnostics, "warning", "W_CURVE_PARAM_INVALID",
        `curve param ${key} on ${head} does not read as a number: ${v ?? "nothing"}; ignored`,
        src ?? nodeSrc(node), trackName);
  };
  const setParam = (key, value) => {
    params[key] = value;
    hasParams = true;
  };

  let rangeUsed = false; // positional `A..B` seen (conflicts with :from/:to)
  const items = node.items.filter((n) => n.kind !== "comment"); // not elements
  for (let j = 1; j < items.length; j++) {
    const k = atomValue(items[j]);
    // Positional range sugar: `(sin -1..1 :rate 6 :len 4)` sets from/to.
    const range = parseRangeToken(k);
    if (range && scalar) {
      if (diagnostics) {
        pushDiag(
          diagnostics,
          "error",
          "E_CURVE_RANGE_MALFORMED",
          `${k}: this curve's ends are lengths — write :from and :to`,
          src ?? nodeSrc(node),
          trackName,
        );
      }
      continue;
    }
    if (range) {
      if (rangeUsed || from !== undefined || to !== undefined) {
        if (diagnostics) {
          pushDiag(
            diagnostics,
            "error",
            "E_CURVE_RANGE_CONFLICT",
            `curve range ${k} conflicts with another range or :from/:to`,
            src ?? nodeSrc(node),
            trackName,
          );
        }
      } else {
        from = range.from;
        to = range.to;
        rangeUsed = true;
      }
      continue;
    }
    // A `..`-bearing token that is not a clean range is a range typo (no other
    // token contains `..`); flag it instead of silently ignoring it.
    if (typeof k === "string" && k.includes("..")) {
      if (diagnostics) {
        pushDiag(
          diagnostics,
          "error",
          "E_CURVE_RANGE_MALFORMED",
          `malformed range '${k}' (expected A..B, two numbers; a name or an expression goes in :from / :to)`,
          src ?? nodeSrc(node),
          trackName,
        );
      }
      continue;
    }
    if (k === ":mode") {
      // `:mode loop` cycles any curve (forward) — an easing curve as a
      // cycling sustain stage; `:mode shot` plays a loop wave once.
      const m = atomValue(items[j + 1]);
      if (m === "loop" || m === "shot") loopMode = m === "loop";
      else if (diagnostics)
        pushDiag(diagnostics, "error", "E_CURVE_MODE",
          `curve :mode takes loop or shot, not ${m ?? "nothing"}`,
          src ?? nodeSrc(node), trackName);
      j++;
      continue;
    }
    if (k && k.startsWith(":") && j + 1 >= items.length) {
      // Every curve param takes a value; a trailing keyword has none.
      if (diagnostics)
        pushDiag(diagnostics, "error", "E_CURVE_PARAM_UNKNOWN",
          `curve param ${k} on ${head} has no value`, src ?? nodeSrc(node), trackName);
      continue;
    }
    if (k && k.startsWith(":") && j + 1 < items.length) {
      if ((k === ":from" || k === ":to") && rangeUsed) {
        if (diagnostics) {
          pushDiag(
            diagnostics,
            "error",
            "E_CURVE_RANGE_CONFLICT",
            `${k} conflicts with the positional range on curve ${head}`,
            src ?? nodeSrc(node),
            trackName,
          );
        }
        j++;
        continue;
      }
      if (
        !supportsParamKey(head, k) &&
        k !== ":from" &&
        k !== ":to" &&
        k !== ":len"
      ) {
        if (diagnostics) {
          pushDiag(
            diagnostics,
            "error",
            "E_CURVE_PARAM_UNKNOWN",
            `unknown curve param ${k} for curve ${head}`,
            src ?? nodeSrc(node),
            trackName,
          );
        }
        j++;
        continue;
      }
      const v = curveParamToken(
        items[j + 1], env, CURVE_PARAM_KIND[k] ?? (scalar ? "length" : "number"), k, head,
        CURVE_DYN_KEYS.has(k), diagnostics, src ?? nodeSrc(node), trackName);
      if (v === undefined) {
        j++;
        continue;
      }
      switch (k) {
        case ":from": {
          const s = dynSrc(v);
          if (s) {
            from = 0;
            dyn.from = s;
            hasDyn = true;
          } else {
            from = readScalar(v);
            if (from === null) badParam(k, v);
          }
          break;
        }
        case ":to": {
          const s = dynSrc(v);
          if (s) {
            to = 0;
            dyn.to = s;
            hasDyn = true;
          } else {
            to = readScalar(v);
            if (to === null) badParam(k, v);
          }
          break;
        }
        case ":len": {
          const s = dynSrc(v);
          if (s) {
            // Dynamic length: unit comes from the slot's def-val :unit; the
            // player resolves the frame/tick interpretation at note-on.
            frames = 1;
            dyn.len = s;
            hasDyn = true;
          } else {
            frames = parseLengthToken(v, null);
            lenFrames = isFrameToken(v); // Nf / Nms is an absolute frame count, not ticks
            if (frames === null) badParam(k, v);
          }
          break;
        }
        case ":wait":
          if (v === "key-off") {
            waitKeyOff = true;
          } else if (isFrameToken(v)) {
            // Nf / Nms is a wall-clock frame count, as a stage `(wait Nf)` is.
            waitFrames = parseLengthToken(v, null);
          } else {
            const t = parseLengthToken(v, null);
            if (t !== null) waitTicks = t;
            else if (diagnostics)
              pushDiag(diagnostics, "warning", "W_WAIT_INVALID",
                `:wait takes a length or key-off, not ${v ?? "nothing"}; the curve does not wait`,
                src ?? nodeSrc(node), trackName);
          }
          break;
        case ":phase": {
          const n = parseIntLike(v);
          if (n !== null)
            setParam("phase", clampWithWarning(n, 0, 255, ":phase"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":rate": {
          const s = dynSrc(v);
          if (s) {
            setParam("rate", 1);
            dyn.rate = s;
            hasDyn = true;
            break;
          }
          const n = parseNumberLike(v);
          if (n !== null)
            setParam(
              "rate",
              // 0 = freeze (no phase advance); matches the player's rate >= 0.
              clampWithWarning(n, 0, Number.MAX_VALUE, ":rate"),
            );
          if (n === null) badParam(k, v);
          break;
        }
        case ":duty": {
          const n = parseIntLike(v);
          if (n !== null)
            setParam("duty", clampWithWarning(n, 1, 255, ":duty"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":skew": {
          const n = parseIntLike(v);
          if (n !== null)
            setParam("skew", clampWithWarning(n, -127, 127, ":skew"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":hold": {
          // A length (§4): `Nf` / `Nms` frames, else ticks. Becomes a share
          // of :len (resolveCurveHold) once both are known in one unit.
          const isFrames = isFrameToken(v);
          const n = parseLengthToken(v, null);
          if (n > 0) holdLen = { n, frames: isFrames };
          else if (diagnostics)
            pushDiag(diagnostics, "error", "E_CURVE_HOLD",
              `:hold takes a length (8, 16., 3f, 40ms): got ${v}`, src ?? nodeSrc(node), trackName);
          break;
        }
        case ":jitter": {
          const n = parseNumberLike(v);
          if (n !== null)
            setParam("jitter", clampWithWarning(n, 0, 1, ":jitter"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":beta": {
          const n = parseNumberLike(v);
          if (n !== null)
            setParam(
              "beta",
              clampWithWarning(n, 0.0001, Number.MAX_VALUE, ":beta"),
            );
          if (n === null) badParam(k, v);
          break;
        }
        case ":octaves": {
          const n = parseIntLike(v);
          if (n !== null)
            setParam("octaves", clampWithWarning(n, 1, 8, ":octaves"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":lacunarity": {
          const n = parseNumberLike(v);
          if (n !== null)
            setParam(
              "lacunarity",
              clampWithWarning(n, 0.0001, Number.MAX_VALUE, ":lacunarity"),
            );
          if (n === null) badParam(k, v);
          break;
        }
        case ":persistence": {
          const n = parseNumberLike(v);
          if (n !== null)
            setParam(
              "persistence",
              clampWithWarning(n, 0.0001, Number.MAX_VALUE, ":persistence"),
            );
          if (n === null) badParam(k, v);
          break;
        }
        case ":leak": {
          const n = parseNumberLike(v);
          if (n !== null)
            setParam("leak", clampWithWarning(n, 0, 0.9999, ":leak"));
          if (n === null) badParam(k, v);
          break;
        }
        case ":seed": {
          // u32 seed for stochastic LUT regeneration (compile-time; default
          // 0xDEAD keeps seedless sources byte-identical). Independent
          // statistical sequence, unlike :phase (a shift of the same table).
          const n = parseIntLike(v);
          if (n !== null) setParam("seed", clampWithWarning(n, 0, 0xffffffff, ":seed"));
          if (n === null) badParam(k, v);
          break;
        }
      }
      j++;
      continue;
    }
    // Every other element of a curve form reads as nothing: the ends are a
    // range or :from/:to, and every option is written as `:key value`, so a
    // bare token here is a param written without its keyword — the seed of
    // `(noise -12..12 3)` would never apply. Say so rather than drop it.
    if (diagnostics)
      pushDiag(diagnostics, "error", "E_CURVE_STRAY_VALUE",
        `curve ${head}: ${k ?? "a value"} is not a param — the ends are A..B (or :from / :to), and every option is written :key value, e.g. ${STOCHASTIC_CURVES.has(head) ? ":seed 3" : ":len 4"}`,
        src ?? nodeSrc(node), trackName);
  }

  const spec = {
    curve: head,
    to: to ?? 0,
    loop: loopMode ?? LOOP_CURVE_NAMES.has(head),
  };
  if (from !== null && from !== undefined) spec.from = from;
  if (frames !== null && frames !== undefined) spec.frames = frames;
  if (lenFrames) spec.lenFrames = true;
  if (waitTicks !== null) spec.waitTicks = waitTicks;
  if (waitFrames !== null) spec.waitFrames = waitFrames;
  if (waitKeyOff) spec.waitKeyOff = true;
  if (seedOf(head, params)) hasParams = true;
  if (hasParams) spec.params = params;
  if (hasDyn) spec.dyn = dyn;
  if (holdLen) {
    // The hold is a share of :len, so it needs a literal one (§11).
    if (!(spec.frames > 0) || dyn.len) {
      if (diagnostics)
        pushDiag(diagnostics, "error", "E_CURVE_HOLD",
          dyn.len ? ":hold needs a literal :len, not a $slot" : ":hold needs a :len",
          src ?? nodeSrc(node), trackName);
    } else {
      spec.holdLen = holdLen;
      resolveCurveHold(spec, null);
    }
  }
  return spec;
}

// `fn` on every value a curve spec carries — a vector's steps, a curve's
// from and to, an envelope's stages' — nulls kept: the affine value-axis fold
// of the evaluator's signals and of a macro's `+` / `*`. A macro's spec names
// its kind (`type`); a parseCurveSpec output is type-less, told by its fields.
export function mapSpecValues(spec, fn) {
  if (!spec) return spec;
  const s = (v) => (v === null || v === undefined ? v : fn(v));
  const kind = spec.type ?? (Array.isArray(spec.steps) ? "steps" : Array.isArray(spec.stages) ? "stages" : "curve");
  if (kind === "steps") return { ...spec, steps: (spec.steps || []).map(s) };
  if (kind === "curve") return { ...spec, from: s(spec.from ?? 0), to: s(spec.to ?? 0) };
  if (kind === "stages") {
    return {
      ...spec,
      stages: (spec.stages || []).map((st) =>
        st && st.from !== undefined
          ? { ...st, from: s(st.from), to: s(st.to ?? 0) }
          : st?.fromNow // a release from where the level is: its end alone
            ? { ...st, to: s(st.to ?? 0) }
            : st,
      ),
    };
  }
  return spec;
}

// The compile's `noise` draw streams (mmlisp-eval drawNoise): a score always
// draws the same, from the top.
let drawStreams = new Map();

// The seeds a curve takes when it writes none (language.md §11.1), the
// nearest written: the track's `:seed`, else the score's `(def-score :seed)`.
// That seed is a stochastic curve's table (`lut`, null: the curve's own
// default) — a table is not a stream, so it is the same however the score is
// edited, and a seed a channel would bake a table a channel. A draw is a
// stream in compile order: with no seed written on the track, it is the
// channel's own (the score's seed and the channel's name), so an edit on one
// track moves no other's draws; a track's `:seed N` starts stream N over.
//
// Every stream is a track's: `track` is its key (`fm1:8`, a :prio layer's
// own, `se:hit:fm1`), "score" outside the tracks (the voices, the mods).
let scoreSeed = null;
let seeds = null;
function trackSeeds(track) {
  const base = String(scoreSeed ?? STOCHASTIC_LUT_SEED) + ":" + track;
  let h = 0x811c9dc5; // FNV-1a
  for (let k = 0; k < base.length; k++) h = Math.imul(h ^ base.charCodeAt(k), 0x01000193);
  return { track, lut: scoreSeed, stream: `${track}|default`, streamSeed: h >>> 0 };
}
export function resetDrawStreams(seed = null) {
  drawStreams = new Map();
  scoreSeed = seed;
  seeds = trackSeeds("score");
}

// The score's def-vals, for every place a `$name` is written (a word's value,
// a curve's param, a macro's depth): one reader, slotRef.
let scoreVals = null;
export function enterScoreVals(vals) {
  scoreVals = vals;
}
// A `$name` as the slot it names (`$time` the built-in clock), an undeclared
// one said. Null when `raw` is not a `$` reference.
export function slotRef(raw, diagnostics, trackName, src) {
  if (typeof raw !== "string" || !raw.startsWith("$")) return null;
  const name = raw.slice(1);
  if (name === "time") return "$time";
  if (!scoreVals?.has(name) && diagnostics)
    pushDiag(diagnostics, "error", "E_VAL_UNDEFINED",
      `undefined value: ${raw} (declare with (def-val ${name} …))`, src, trackName);
  return name; // keep the IR well-formed; a player reads a missing slot as 0
}
// A track's body compiles from here: its seeds are the ones curves take.
export function enterTrackSeeds(trackState, track) {
  seeds = trackState.seeds ??= trackSeeds(track);
}
// Out of the tracks again (the def-mods): the score's.
export function enterScoreSeeds() {
  seeds = trackSeeds("score");
}
// `:seed N` on a track: the seed from here, its stream from its start.
export function writeTrackSeed(trackState, n) {
  const seed = n >>> 0, { track } = trackState.seeds;
  trackState.seeds = { track, lut: seed, stream: `${track}|seed:${seed}`, streamSeed: seed };
  drawStreams.delete(trackState.seeds.stream);
  seeds = trackState.seeds;
}
// A stochastic curve that writes no :seed takes the track's or the score's.
function seedOf(head, params) {
  if (params.seed != null || seeds?.lut == null || !STOCHASTIC_CURVE_NAMES.has(head)) return false;
  params.seed = seeds.lut;
  params[SEED_DEFAULT] = true;
  return true;
}

// Build the context the compile-time evaluator needs (mmlisp-eval.js): the
// diagnostic sink, and callbacks that keep curve internals inside this module —
// `parseCurve` (a curve head → symbolic signal) and `mapSpecValues` (affine
// value-axis fold). Curve names are the set the evaluator dispatches signals on.
export function makeEvalCtx(diagnostics, trackName, src, typedDefs = null, stepFrames = 1) {
  return {
    pushDiag,
    diagnostics,
    // Read when used: a context outlives the track it was made in only as
    // a note's term (per-note.js), which reads in its own track.
    get drawStreams() { return drawStreams; },
    get seeds() { return seeds; },
    trackName,
    src,
    curveNames: CURVE_NAMES,
    parseCurve: (n, env) => parseCurveSpec(n, diagnostics, nodeSrc(n), trackName, false, null, env),
    foldSignal: mapSpecValues,
    isNoteStreamToken,
    // A voice or a sample (the samples ride on the voice map, set once the
    // defs are merged); snippet names are caught at expansion (expandNode).
    isDefName: (n) => !!typedDefs && (typedDefs.has(n) || !!typedDefs.sampleNames?.has(n) || !!typedDefs.waveNames?.has(n)),
    stepFrames, // frame :step for signal⊕signal materialization (0 = tick, unsupported)
  };
}

// Frame count of a macro :step for materialization; a frame step passes through,
// a tick step is not lowerable yet (0 → E_EVAL_SIGNAL_STEP), default is 1f.
export function macroStepFramesForEval(step) {
  if (step?.unit === "frame") return step.value;
  if (step?.unit === "tick") return 0;
  return 1;
}

// A curve's :wait, carried on an inline sweep's event until placeSweepWaits
// (layers.js) puts the event where it starts.
export function sweepWait({ waitTicks, waitFrames, waitKeyOff }) {
  return {
    ...(waitTicks != null && { waitTicks }),
    ...(waitFrames != null && { waitFrames }),
    ...(waitKeyOff && { waitKeyOff }),
  };
}

// A sweep of a word the compiler reads ahead of the driver (`:tempo`,
// `:csm-rate`): a curve as read (readValue's signal, parseCurveSpec's spec)
// as { from, to, len, curve, params, wait }, `len` in ticks. A curve with no
// :from starts at the word's value where the sweep starts (§5.1), which is
// known when its :wait is placed and every write before it is: the sweep is
// marked `fromNow`, and the word's pass fills its `from` (resolveTempoSteps,
// resolveCsmRateNow). `now` is the track's reading here, for a length that
// converts by the sweep's ends, or undefined. `ticks(frames, from, to)` turns
// an `Nf` / `Nms` length into ticks as the word's sweep plays them. Null,
// said with `code`, when it is not a sweep.
export function wordSweep(spec, now, ticks, { sym, code }, diagnostics, src, trackName) {
  const err = (message) => (pushDiag(diagnostics, "error", code, message, src, trackName), null);
  // Signal arithmetic's steps are a macro's shape (params.js writeParam).
  if (spec.steps) return err(`signal arithmetic ${sym} is only valid in a (macro …), not an inline sweep`);
  const given = parseNumberLike(String(spec.from ?? ""));
  const from = given ?? now;
  const to = parseNumberLike(String(spec.to ?? ""));
  const frames = Number(spec.frames);
  const len = Number.isFinite(frames) && frames > 0 ? (spec.lenFrames ? ticks(frames, from, to) : frames) : null;
  if ((given === null || Number.isFinite(from)) && to !== null && Number.isFinite(to) && len > 0)
  {
    const wait = sweepWait(spec);
    // A :hold in the other unit than :len, as its share of the length (length.js
    // resolveCurveHold, which a hold in :len's unit went through as it was read).
    const h = spec.holdLen;
    const params = h ? { ...(spec.params ?? {}), hold: (h.frames ? ticks(h.n, from, to) : h.n) / len } : spec.params;
    return { from, to, len, curve: spec.curve, params, ...wait, ...(given === null && { fromNow: true }) };
  }
  return err(`invalid ${sym} curve; expected (<curve> :from N :to M :len L), :from the value now when left out`);
}

// A TEMPO_SWEEP from a curve as read, inline `:tempo`'s: `nowBpm` the tempo
// here. Its `len` is ticks, which the player and the exporter turn into
// frames at the sweep's average tempo — so an `Nf` / `Nms` length converts
// at that tempo, and keeps its frame count. `{ event, toBpm }`, or null, said.
export function buildTempoSweep(spec, tick, nowBpm, diagnostics, src, trackName) {
  const sweep = wordSweep(spec, nowBpm,
    (frames, from, to) => (from > 0 && to > 0 ? framesToTicks(frames, (from + to) / 2) : frames),
    { sym: ":tempo", code: "E_TEMPO_INVALID" }, diagnostics, src, trackName);
  if (!sweep) return null;
  if (!(sweep.from > 0 && sweep.to > 0)) {
    pushDiag(diagnostics, "error", "E_TEMPO_INVALID", `a :tempo sweep runs between tempos above 0 BPM, not ${sweep.from} to ${sweep.to}`, src, trackName);
    return null;
  }
  return { event: { tick, cmd: "TEMPO_SWEEP", args: sweep, src }, toBpm: sweep.to };
}

/**
 * A macro's curve as the steps it plays (the vector editor's view of it,
 * edit-tools.js vectorAt): `node` a curve form, `step` its macro's :step token
 * (1f when unwritten), `bpm` the tempo its lengths are read at. One value per
 * step, unrounded — a loop curve's one cycle — or null when the curve is not
 * one the steps stand for (no :from, a $value, a :wait, no length). `from`
 * stands in for a :from the curve leaves out.
 */
export function macroCurveSteps(node, { step = null, bpm = 120, from = null } = {}) {
  // Read alone, a param that names a def or a let (`:to top`) has no value:
  // any word the curve could not read means its steps are not these.
  const said = [];
  const spec = parseCurveSpec(node, said);
  // A release stage may leave :from out: it starts where the macro is
  // (`from`, the stage before it's last value).
  if (spec && spec.from == null && from != null) spec.from = from;
  if (!spec || said.length || spec.from == null || spec.dyn || spec.waitTicks != null || spec.waitFrames != null || spec.waitKeyOff)
    return null;
  const clock = (step != null ? parseStepToken(step) : null) ?? { unit: "frame", value: 1 };
  const lens = resolveMacroLen({ type: "curve", ...spec, step: clock }, bpm);
  const base = lens.frames;
  if (!(base > 0) || !(clock.value > 0)) return null;
  const at = (phase) => spec.from + (spec.to - spec.from) * sampleCurveUnit(spec.curve, phase, spec.params);
  if (![spec.from, spec.to].every(Number.isFinite)) return null;
  if (spec.loop) {
    const period = Math.max(1, Math.round(base / clock.value));
    return { values: Array.from({ length: period }, (_, i) => at((i * clock.value) / base)), loop: true };
  }
  const n = Math.max(1, Math.ceil(base / clock.value));
  return { values: Array.from({ length: n }, (_, i) => at(base <= 1 ? 1 : Math.min(1, (i * clock.value) / (base - 1)))), loop: false };
}
