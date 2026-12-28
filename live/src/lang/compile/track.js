// A track's body compiled to its events: every form a track writes, one
// at a time, with its tuplets.

import { VEL_FINE } from "../../ir/levels.js";
import { waveSteps, waveData } from "../../ir/ranges.js";
import { wordOf, isPcmPoint } from "../../ir/words.js";
import { compileTimeScalar, makeEvalCtx, readConstNumber, readCount, buildTempoSweep, wordSweep, isConstNumberNode, enterTrackSeeds, writeTrackSeed } from "./curves.js";
import { pushDiag, nodeSrc, atomValue, parseNumberLike, describeNodeToken, pushUnknownDiag } from "./diag.js";
import { pitchToMidi } from "../../ir/pitch.js";
import { opSuffix, targetDiag, canonicalTarget, isPitchWord, pcmRejectsPitch, wordLacks, takesInline, takesMacro, isListWord, isPartList, modesOf, modeWordOf, readMode, symbolsOf, macroKeyword, isBodyWord } from "./keywords.js";
import { isPerNoteLengthAtom, isRestAtom, isNoteAtom, resolveLengthNode, gateInvalid, framesToTicks, isOctShiftAtom, isVelShiftAtom, parseRestLength, parsePerNoteLength, parseLengthToken } from "./length.js";
import { extractMacroStep, macroTargetGroup, clearMacroTarget, parseMacroSpec, macroOpOk, applyMacroEntryToState } from "./macros.js";
import { makeShuffle, emitCsmRateEvent, isPcmModeSymbol, PCM_MODES, noteUserPitchWrites, resolveShuffleTicks, editableContext, emitEditableNote, emitCsmRateNoteHz, shufflePasses, shuffleLoopWarning, dropLoopBreaks, connectAcrossJump, restoreConnectionState, connectionState, emitEchoReplay, emitEvalNote, csmPitchToHz } from "./notes.js";
import { readTapArgs, resolveTaps, tapWordOf } from "./taps.js";
import { warnEnvLevel, readValue, valueCtx, writeSnap, writeLfoTable, writePcmPoint, writeParam, semiAsPitch } from "./params.js";
import { emitWave, waveExpr, waveLeaf, warnWaveLen, waveIndexOf, emitVoice } from "./voices.js";
import { makeEnv, evalScalarValue, lookupBound, readsSlot, evalLet, evalFor, evalIf } from "../mmlisp-eval.js";
import { movingValue, startMoving, writeNumber, setOctave, loopOverWords, keyOnElements, startWriting, addWriting, holdsVector, endWriting, isOwnWord, takeLength, gateKind, isMoving, REFUSED } from "./per-note.js";
import { ALL_CHANNEL_NAMES } from "../../machine/targets.js";

// A written vector of lengths, `[8 4. 24t]`, in ticks — each element read
// as one length is, null where it is none (said); null when the node is no
// such vector. `signed`: lengths a `+` adds, which may be taken away.
function writtenLengths(node, trackState, ctx, env, what, signed = false) {
  if (node?.kind !== "list" || node.bracket !== "[]") return null;
  const elems = node.items.filter((n) => n.kind !== "comment");
  return elems.length ? elems.map((n) => resolveLengthNode(n, trackState, ctx, env, what, signed)) : null;
}

// A tuplet's body with its let / for / if folded: the runs of items between
// them, each with the env it compiles in and the lets that open at it. Each
// is evaluated once, here — a test or a binding may draw, so counting the
// notes and playing them must read the one evaluation. `runs.bad` when one
// did not evaluate (its diagnostic is said).
function tupletRuns(items, env, ctxAt, runs = [], opening = []) {
  let run = [];
  const flush = () => { if (run.length) runs.push({ items: run, env, opens: opening.splice(0) }); run = []; };
  const body = (n) => n.items.slice(2).filter((c) => c.kind !== "comment");
  for (let k = 0; k < items.length; k++) {
    const it = items[k], head = it.kind === "list" && it.bracket === "()" ? atomValue(it.items[0]) : null;
    if (head === "let") {
      flush();
      const e = evalLet(it, env, ctxAt(it));
      if (e) { opening.push(e); tupletRuns(body(it), e, ctxAt, runs, opening); } else runs.bad = true;
    } else if (head === "for") {
      flush();
      const envs = evalFor(it, env, ctxAt(it));
      if (envs) for (const e of envs) tupletRuns(body(it), e, ctxAt, runs, opening); else runs.bad = true;
    } else if (head === "if") {
      flush();
      const branch = evalIf(it, env, ctxAt(it));
      if (branch) tupletRuns(branch, env, ctxAt, runs, opening); else runs.bad = true;
    } else {
      run.push(it);
      if (atomValue(it)?.startsWith(":") && k + 1 < items.length) run.push(items[++k]); // its value is no item
    }
  }
  flush();
  return runs;
}

// Forms a tuplet's body refuses (language.md, Tuplets): time of its own, a
// loop that would replay one pass's shares (the remainder is spread over the
// notes, not the passes) and a jump in or out of the slot.
const TUPLET_REFUSED_FORMS = new Set(["echo", "x", "go", "break"]);

// A number on fm3-csm-rate is a note, its rate in Hz (§15): written, a name
// or an expression, as any number the compiler reads.
const isHzNote = (trackState, node, env) => trackState.isCsmRateTrack && isConstNumberNode(node, env);

// The notes and rests of a tuplet's body, each a share of the slot — the
// shares must be known before the first is played — or -1 when it can't be one.
function tupletNotes(items, diagnostics, trackName, isHz) {
  let n = 0, bad = false;
  const refuse = (msg, node) => {
    pushDiag(diagnostics, "error", "E_UNKNOWN_TUPLET_ELEM", msg, nodeSrc(node), trackName);
    bad = true;
  };
  for (let k = 0; k < items.length; k++) {
    const it = items[k], v = atomValue(it);
    if (it.kind === "list") {
      const head = atomValue(it.items[0]);
      if (TUPLET_REFUSED_FORMS.has(head)) refuse(`(${head} …) cannot go in a tuplet`, it);
      else if (head === "t") n++; // a tuplet in one share
      else if (head === "note") {
        if (it.items.filter((c) => c.kind !== "comment").length === 2) n++;
        else refuse("(note p len): a tuplet's notes and rests take no length — each is an equal share of the :len slot", it);
      }
      else if (isHz(it)) n++;
      continue;
    }
    if (/^:len[+*-]?$/.test(v)) refuse(`${v}: a tuplet divides the :len it starts with`, it);
    else if (/^:shuffle(-base)?$/.test(v)) refuse(`${v}: the grid has to hold through a tuplet's slot — set it before the tuplet`, it);
    else if (v?.startsWith("#")) refuse(`${v}: a tuplet is one slot, with no label inside`, it);
    else if (!v?.startsWith(":") && isHz(it)) n++;
    else if (!v?.startsWith(":") && parseNumberLike(v) !== null) refuse(`${v}: a tuplet takes notes and rests`, it);
    else if (isPerNoteLengthAtom(v) || (isRestAtom(v) && v !== "_")) refuse(`${v}: a tuplet's notes and rests take no length — each is an equal share of the :len slot`, it);
    if (v?.startsWith(":")) k++; // its value is not a note
    else if (v === "_" || isNoteAtom(v)) n++;
  }
  return bad ? -1 : n;
}

/**
 * The channel body compiler.
 * Processes notes, rests, inline modifiers, and structural forms directly
 * from an indexed item list. All state (oct, len, gate, vol) is sticky:
 * modifications persist in trackState across items and across channel forms.
 */
export function compileChannelBody(
  items,
  trackState,
  events,
  diagnostics,
  trackName,
  typedDefs,
  loopCounter,
  vals,
  env = null,
) {
  // Lexical env for compile-time eval: each `let` (§7.2) extends it for the
  // body it wraps.
  const evalEnv = env ?? makeEnv(null);
  const emitHzNote = (node) => {
    const hz = readConstNumber(node, evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs);
    const length = takeLength(trackState);
    if (hz === undefined) trackState.tick += length; // an expression that failed has said why
    else emitEditableNote(trackState, hz, length, events, diagnostics, nodeSrc(node), trackName);
  };
  enterTrackSeeds(trackState, trackName); // the seeds a curve here takes (curves.js)
  // A diagnostic at `src`, for the readers that say their own (per-note.js).
  const say = (src) => (code, msg) => pushDiag(diagnostics, "error", code, msg, src, trackName);
  // What a name written bare switches here: a sample, a wave or an FM voice.
  const isVoiceName = (name) => name != null &&
    ((trackState.isPcmTrack && trackState.sampleDefs?.has(name)) || typedDefs?.waveNames?.has(name) || !!typedDefs?.has(name));
  // A word's vector at a key-on (per-note.js): the word written with one
  // element, as if by hand before the note.
  trackState.writeWord = (w, element) => {
    compileChannelBody([w.kwNode, element], trackState, events, diagnostics, trackName, typedDefs, loopCounter, vals, w.env);
  };
  // A word's vector is said where it is written: each element is read by
  // the word's reader, checking — it says what it would say at a key-on,
  // and writes and changes nothing. An expression, or a `let`'s name for
  // one, waits for its key-on, where what it draws is drawn; a `:voice`'s
  // names are said as written.
  const written = (e) => (e.kind === "atom" ? lookupBound(evalEnv, e.value) === undefined
    : e.kind === "list" && e.bracket === "[]" && e.items.every(written));
  const checkHeld = (kwNode, elems) => {
    if (opSuffix(atomValue(kwNode)).stem === ":voice") return;
    const { writeWord, writingKeyOn, checking } = trackState;
    Object.assign(trackState, { writingKeyOn: true, checking: true });
    try {
      for (const e of elems)
        if (written(e))
          compileChannelBody([kwNode, e], trackState, [], diagnostics, trackName, typedDefs, loopCounter, vals, evalEnv);
    } finally {
      Object.assign(trackState, { writeWord, writingKeyOn, checking });
    }
  };
  let i = 0;
  while (i < items.length) {
    const node = items[i];
    if (!node) {
      i++;
      continue;
    }

    // Skip comments
    if (node.kind === "comment") {
      i++;
      continue;
    }

    // ── Atom items ───────────────────────────────────────────────────────
    if (node.kind === "atom") {
      const val = node.value;

      // Label marker: #name
      if (val.startsWith("#")) {
        const id = val.slice(1);
        if (!id) {
          pushDiag(
            diagnostics,
            "error",
            "E_LABEL_EMPTY",
            "label name must not be empty",
            nodeSrc(node),
            trackName,
          );
        } else {
          // A go to it written in these items is (x …) over the section
          // between (§13): one loop, read by one reader. A counted one's
          // label is its name alone; an endless one's stays the loop's id,
          // which a go elsewhere may name. A count that is no number is
          // left to the go, which says so.
          const j = items.findIndex((n, k) => k > i && n?.kind === "list" && n.bracket === "()"
            && (n.items.length === 2 || n.items.length === 3)
            && atomValue(n.items[0]) === "go" && atomValue(n.items[1]) === id);
          const go = items[j];
          if (go && (go.items.length === 2 || isConstNumberNode(go.items[2], evalEnv))) {
            const loop = { ...go, label: go.items.length === 2 ? node : null, goSrc: nodeSrc(go.items[0]),
              items: [{ ...go.items[0], value: "x" }, ...go.items.slice(2), ...items.slice(i + 1, j)] };
            items = [...items.slice(0, i), loop, ...items.slice(j + 1)];
            continue;
          }
          (trackState.labelPhase ??= new Map()).set(id, { phase: trackState.shufflePhase, shuffle: trackState.shuffle });
          events.push({
            tick: trackState.tick,
            cmd: "MARKER",
            args: { id },
            src: nodeSrc(node),
          });
        }
        i++;
        continue;
      }

      // Bar marker: | — an inspection aid, not a musical event. Records the
      // running tick and a 1-based ordinal so the editor can show a region's
      // span (difference between consecutive bars) and which bar a `|` is. No
      // meter/time-signature concept — songs may change meter freely. Emits
      // nothing to the event stream, so the driver is unaffected.
      if (val === "|") {
        const bars = (trackState.bars ??= []);
        bars.push({
          ordinal: bars.length + 1,
          tick: trackState.tick,
          line: node.line,
          column: node.column,
        });
        i++;
        continue;
      }

      // Inline keyword modifier: :oct N, :len N, :gate N, :vol N, :tl1 30, etc.
      if (val.startsWith(":")) {
        i++;
        // A keyword that exists, on a channel that has no such thing
        // (keywords.js wordLacks): whether it is, said when so.
        const lacking = (irTarget) => {
          const lacks = wordLacks(irTarget, val, trackState);
          if (lacks) pushDiag(diagnostics, "error", lacks.code, lacks.message, nodeSrc(node), trackName);
          return !!lacks;
        };
        if (i < items.length) {
          const rawVal = atomValue(items[i]);
          // A word the compiler reads on (words.js `compiled`) takes no
          // $slot, bare or inside its value: one refusal for all of them.
          const { stem: head, op: headOp } = opSuffix(val);
          const entry = wordOf(canonicalTarget(head));
          if (entry?.compiled && readsSlot(items[i], evalEnv)) {
            pushDiag(diagnostics, "error", "E_VALUE_COMPILE_TIME",
              `${val} is read when the score compiles, and a $slot is the driver's to read` +
                (entry.slot ? `: write ${entry.slot} ${rawVal?.startsWith("$") ? rawVal : "$x"}` : ""),
              nodeSrc(items[i]) ?? nodeSrc(node), trackName);
            i++;
            continue;
          }
          // A word holds a vector, and a note reads its next element; a `+`
          // / `*` while it holds one is arithmetic on it (§5.4). A value
          // written to the word itself ends that.
          if (!trackState.writingKeyOn && !isOwnWord(val)) {
            const { stem, op } = opSuffix(val);
            const target = canonicalTarget(stem);
            // A word the language has not is said now, by its own reader:
            // a vector is not held for a key-on that may never come.
            // (`:voice` has no `+` / `*`: its reader says so.)
            const known = (isBodyWord(stem.slice(1)) || vals?.has(stem.slice(1))) && !(op && stem === ":voice");
            const elems = known && keyOnElements(isListWord(target, trackState.target),
              items[i], evalEnv, trackState, makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs));
            const held = holdsVector(trackState, stem);
            if (elems) {
              const stray = val === ":voice" && elems.find((n) => !isVoiceName(atomValue(n)));
              if (stray)
                pushDiag(diagnostics, "error", "E_VOICE_NAME",
                  `:voice takes the names a track switches by — a def-fm, a def-pcm on a pcm track, a def-wave — not ${describeNodeToken(stray)}`,
                  nodeSrc(stray), trackName);
              else if (!op || held) {
                if (op) addWriting(trackState, stem, op, node, elems, evalEnv);
                else startWriting(trackState, stem, node, elems, evalEnv);
                checkHeld(node, elems);
              } else
                // The value the chip has now is not the compiler's to add to.
                pushDiag(diagnostics, "error", "E_VECTOR_BASE",
                  `${val} [ … ] is arithmetic on the vector ${stem} holds, and it holds none here: ` +
                    `write ${stem} [ … ] first, or the sum itself — ${stem} (${op} 30 [0 5])`,
                  nodeSrc(node), trackName);
              i++;
              continue;
            }
            if (op && held && known) {
              addWriting(trackState, stem, op, node, [items[i]], evalEnv, true);
              checkHeld(node, [items[i]]);
              i++;
              continue;
            }
            endWriting(trackState, stem);
          }
          // A word with a reader of its own that takes + / * reads all
          // three spellings; any other `+` / `*` is a PARAM's (default).
          switch (!headOp || (entry?.own && entry.ops) ? head : val) {
            case ":voice": {
              // The name written bare, as a word: `:voice kick` ≡ `kick`.
              if (isVoiceName(rawVal))
                compileChannelBody([items[i]], trackState, events, diagnostics, trackName, typedDefs, loopCounter, vals, evalEnv);
              else
                pushDiag(diagnostics, "error", "E_VOICE_NAME",
                  `:voice takes the names a track switches by — a def-fm, a def-pcm on a pcm track, a def-wave — not ${describeNodeToken(items[i])}`,
                  nodeSrc(items[i]), trackName);
              break;
            }
            case ":oct": {
              // absolute / +add / *multiply against the running octave base; a
              // curve or a vector moves it note by note (§5.4)
              const { op } = opSuffix(val);
              const ctx = makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs);
              const moving = movingValue(items[i], evalEnv, trackState, ctx);
              if (moving) { startMoving(trackState, "oct", op, moving); break; }
              const raw = compileTimeScalar(
                items[i], rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs,
              );
              if (raw !== null && !Number.isNaN(raw)) {
                writeNumber(trackState, "oct", op, raw);
                setOctave(trackState, Math.round(op === "+" ? trackState.defaultOct + raw : op === "*" ? trackState.defaultOct * raw : raw), say(nodeSrc(node)));
              }
              break;
            }
            case ":seed": {
              // The seed a stochastic curve here takes when it writes none,
              // its draws a stream from here (language.md §11.1). `+` / `*`
              // is on the seed in force: the track's, else the score's.
              const { op } = opSuffix(val);
              const by = readConstNumber(items[i], evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs);
              if (by === undefined) break;
              // (Checking a vector's `+` / `*`: the base is the vector's, at its key-on.)
              if (op && trackState.checking) break;
              const now = trackState.seeds.lut;
              if (op && now == null) {
                pushDiag(diagnostics, "error", "E_PARAM_VALUE",
                  `${val} is on the seed in force, and there is none here: write :seed N first, or def-score :seed`, nodeSrc(node), trackName);
                break;
              }
              const n = by === null ? null : op === "+" ? now + by : op === "*" ? now * by : by;
              if (n === null || !Number.isInteger(n) || n < 0 || n > 0xffffffff)
                pushDiag(diagnostics, "error", "E_PARAM_VALUE",
                  `:seed takes a whole number 0..4294967295, not ${op && n !== null ? `${now} ${op} ${by} = ${n}` : rawVal ?? "that"}`, nodeSrc(node), trackName);
              else if (!trackState.checking) writeTrackSeed(trackState, n);
              break;
            }
            case ":len":
            case ":gate":
            case ":gate-cut":
            case ":gate-ratio": {
              // A note's length and its gate (§7.4): `:len`, `:gate` and
              // `:gate-cut` take a length, `:gate-ratio` a ratio — or a curve or
              // a vector of them, read note by note (§5.4). The gate holds the
              // one written last. `+` adds a length (a ratio to a ratio), which
              // may be one taken away; `*` scales by a number.
              const { stem, op } = opSuffix(val);
              const word = stem === ":len" ? "len" : "gate";
              const kind = { ":len": "ticks", ":gate": "ticks", ":gate-cut": "cut", ":gate-ratio": "ratio" }[stem];
              const ctx = makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs);
              const kindName = { ticks: "time", cut: "time cut off", ratio: "ratio" };
              if (word === "gate" && op && gateKind(trackState) !== kind) {
                const has = gateKind(trackState);
                pushDiag(diagnostics, "error", "E_GATE_INVALID",
                  `${val} is arithmetic on the gate's ${kindName[kind]}, and the gate holds a ${kindName[has]} here: ` +
                    `write ${{ ticks: ":gate", cut: ":gate-cut", ratio: ":gate-ratio" }[has]}${op} …, or ${stem} first`,
                  nodeSrc(node), trackName);
                break;
              }
              // What the term is: lengths in ticks, or numbers (a ratio, a factor).
              const lengths = kind !== "ratio" && op !== "*";
              const label = word === "gate" ? { label: val, ...(kind !== "ratio" && !op ? { kind } : {}) } : {};
              const written = lengths && writtenLengths(items[i], trackState, ctx, evalEnv, val, op === "+");
              if (written) {
                if (!written.includes(null))
                  startMoving(trackState, word, op, { value: written, reads: 0, len: written.length, ctx, ...label });
                break;
              }
              const moving = movingValue(items[i], evalEnv, trackState, ctx);
              if (moving) {
                startMoving(trackState, word, op, moving === REFUSED ? moving : { ...moving, ...label });
                break;
              }
              let x;
              if (lengths) x = resolveLengthNode(items[i], trackState, ctx, evalEnv, val, op === "+");
              else if (op) // a ratio added, or a factor: a number, said by its reader when it is none
                x = compileTimeScalar(items[i], rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs);
              else { // a ratio written: a number, a name or an expression
                x = readConstNumber(items[i], evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs);
                if (x === undefined) x = null; // said
                else if (x === null || !(x >= 0 && x <= 1)) {
                  gateInvalid(diagnostics, val, rawVal ?? "an expression out of range", nodeSrc(node), trackName);
                  x = null;
                }
              }
              if (x === null || Number.isNaN(x)) break;
              const moves = isMoving(trackState, word);
              writeNumber(trackState, word, op, x, ctx);
              if (op && moves) break; // laid over the movement, read note by note
              // The value now, the old one's arithmetic: held to the word's range.
              const now = !op ? 0 : word === "len" ? trackState.defaultLength
                : kind === "ratio" ? (trackState.defaultGate?.value ?? 1) : trackState.defaultGate.value;
              const v = op === "+" ? now + x : op === "*" ? now * x : x;
              if (op && (kind === "ratio" ? !(v >= 0 && v <= 1) : !(v >= 0))) {
                const unit = kind === "ratio" ? "" : " ticks";
                if (kind === "ratio") gateInvalid(diagnostics, val, `${+now.toFixed(3)} ${op} ${x} = ${+v.toFixed(3)}`, nodeSrc(node), trackName);
                else pushDiag(diagnostics, "error", word === "len" ? "E_LENGTH_INVALID" : "E_GATE_INVALID",
                  `${stem} takes a length of 0 or more, not ${now}${unit} ${op} ${x} = ${Math.round(v)}${unit}`, nodeSrc(node), trackName);
                break;
              }
              if (word === "len") trackState.defaultLength = Math.round(v);
              else trackState.defaultGate = { type: kind, value: kind === "ratio" ? v : Math.round(v) };
              break;
            }
            case ":shuffle":
            case ":shuffle-base": {
              // The grid warp (§5.2): `R` (1..99, 50 = straight) is a pair's
              // first share; `[w1 … wN]` a cycle of N steps in those
              // proportions; `none` (or 0) is straight. A change restarts the
              // cycle here.
              if (val === ":shuffle") {
                const bad = (what) => pushDiag(diagnostics, "error", "E_SHUFFLE_INVALID",
                  `:shuffle takes 1..99, a list of step weights [w1 … wN] or none, not ${what}`,
                  nodeSrc(node), trackName);
                const vec = items[i]?.kind === "list" && items[i].bracket === "[]";
                let steps;
                if (rawVal === "none") steps = null;
                else if (vec) {
                  steps = [];
                  for (const it of items[i].items.filter((n) => n.kind !== "comment")) {
                    const w = evalScalarValue(it, evalEnv, makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs));
                    if (w === null) { steps = undefined; break; }
                    if (!(w > 0)) { bad(`a step of ${w}`); steps = undefined; break; }
                    steps.push(w);
                  }
                  if (steps === undefined) break;
                  if (!steps.length) { bad("[]"); break; }
                } else {
                  const n = readConstNumber(items[i], evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs);
                  if (n === undefined) break;
                  if (n === null || n < 0 || n >= 100) { bad(rawVal ?? "that"); break; }
                  steps = n === 0 ? null : [n, 100 - n];
                }
                if (trackState.checking) break;
                trackState.shuffleSteps = steps && steps.some((w) => w !== steps[0]) ? steps : null;
              } else {
                // `+` adds a length to it, `*` scales it by a number.
                const { op } = opSuffix(val);
                const by = op === "*"
                  ? compileTimeScalar(items[i], rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs)
                  : resolveLengthNode(items[i], trackState,
                    makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs), evalEnv, val);
                if (by === null || Number.isNaN(by) || (op && trackState.checking)) break;
                const now = trackState.shuffleBase;
                const b = Math.round(op === "+" ? now + by : op === "*" ? now * by : by);
                if (!(b > 0)) {
                  pushDiag(diagnostics, "error", "E_SHUFFLE_INVALID",
                    `:shuffle-base takes a length above 0, not ${op ? `${now} ${op} ${by} = ${b} ticks` : rawVal ?? "that"}`, nodeSrc(node), trackName);
                  break;
                }
                if (trackState.checking) break;
                trackState.shuffleBase = b;
              }
              trackState.shuffle = trackState.shuffleSteps && trackState.shuffleBase > 0
                ? makeShuffle(trackState.shuffleSteps, trackState.shuffleBase) : null;
              trackState.shufflePhase = 0;
              trackState.shuffleDebt = 0;
              break;
            }
            case ":vel": {
              // per-note velocity (KEY-ON scoped, sticky): absolute / +add /
              // *multiply against the running vel base (default 15).
              const { op } = opSuffix(val);
              warnEnvLevel(trackState, val, diagnostics, nodeSrc(node), trackName);
              // a curve or a vector moves it note by note (§5.4)
              const moving = movingValue(items[i], evalEnv, trackState,
                makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs));
              if (moving) { startMoving(trackState, "vel", op, moving); break; }
              const raw = compileTimeScalar(
                items[i], rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs,
              );
              if (raw !== null && !Number.isNaN(raw)) {
                writeNumber(trackState, "vel", op, raw);
                const cur = trackState.defaultVel ?? 15;
                const next =
                  op === "+" ? cur + raw : op === "*" ? cur * raw : raw;
                // On the driver's grid: eighths of a step (language.md §6).
                trackState.defaultVel = Math.max(0, Math.min(15, Math.round(next * VEL_FINE) / VEL_FINE));
              }
              break;
            }
            case ":csm-rate": {
              if (lacking("CSM_RATE")) break;
              const valueNode = items[i];
              const { op } = opSuffix(val);
              if (!op && rawVal === "none") {
                // No rate: Timer A stops, and stays so — a note does not
                // start it — until the next :csm-rate value.
                if (trackState.checking) break;
                if (!trackState.csmStopped)
                  events.push({ tick: trackState.tick, cmd: "CSM_RATE", args: { run: false }, src: nodeSrc(node) });
                trackState.hasInlineCsmRate = true;
                trackState.csmStopped = true;
                trackState.csmRateNone = true;
                break;
              }
              if (op) {
                // On the rate running here, in Hz.
                const by = compileTimeScalar(valueNode, rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs);
                if (by === null || Number.isNaN(by) || trackState.checking) break;
                emitCsmRateEvent(trackState, events, diagnostics, nodeSrc(node), trackName, { by: { op, n: by } }, true);
                break;
              }
              // Read as any value is (readValue): a number — a name, an
              // expression (§7.1: `(hz a3)`), a noise's one draw — or a curve,
              // a sweep from the rate running when it has no :from. The rate
              // is Timer A's period, worked out here: a $value is not one.
              const v = readValue(valueNode, evalEnv, valueCtx(null, vals, diagnostics, trackName, nodeSrc(node), typedDefs));
              if (!v) break;
              if (v.kind === "scalar") {
                emitCsmRateEvent(trackState, events, diagnostics, nodeSrc(node), trackName, { hz: v.value }, true);
                break;
              }
              if (v.kind === "signal") {
                const sweep = wordSweep(v.spec, undefined,
                  (frames) => framesToTicks(frames, trackState.currentTempo),
                  { sym: ":csm-rate", code: "E_CSM_RATE_INVALID" },
                  diagnostics, nodeSrc(node), trackName);
                if (sweep) emitCsmRateEvent(trackState, events, diagnostics, nodeSrc(node), trackName, sweep, true);
                break;
              }
              pushDiag(diagnostics, "error", "E_CSM_RATE_INVALID",
                `:csm-rate takes Hz, an expression, a curve or none, not ${describeNodeToken(valueNode)}`,
                nodeSrc(node), trackName);
              break;
            }
            case ":tempo": {
              const valueNode = items[i];
              // `none` stops its sweep where it has got to, as on any number
              // (§5.1): the tempo the song plays here, written — `+ 0`.
              const written = opSuffix(val).op;
              const stop = !written && rawVal === "none";
              const op = stop ? "+" : written;
              if (op) {
                // On the tempo the song plays here: what that is is known when
                // every track is compiled (resolveTempoSteps, which keeps `by`
                // until then); lengths here convert at this track's reading.
                const n = stop ? 0 : compileTimeScalar(valueNode, rawVal, op, evalEnv, val, diagnostics, trackName, nodeSrc(node), typedDefs);
                if (n === null || Number.isNaN(n)) break;
                const now = trackState.currentTempo;
                const bpm = op === "+" ? now + n : now * n;
                if (bpm > 0 && !trackState.checking) trackState.currentTempo = bpm;
                events.push({ tick: trackState.tick, cmd: "TEMPO_SET", args: { bpm, by: { op, n } }, src: nodeSrc(node) });
                break;
              }
              // A number is TEMPO_SET; a curve is a TEMPO_SWEEP below.
              const v = readValue(valueNode, evalEnv,
                valueCtx(null, vals, diagnostics, trackName, nodeSrc(node), typedDefs));
              if (!v) break;
              if (v.kind !== "scalar" && v.kind !== "signal") {
                pushDiag(diagnostics, "error", "E_TEMPO_INVALID",
                  ":tempo takes a BPM number or a curve", nodeSrc(node), trackName);
                break;
              }
              const bpm = v.kind === "scalar" ? v.value : null;
              if (bpm !== null && !(bpm > 0)) {
                pushDiag(diagnostics, "error", "E_TEMPO_INVALID",
                  `:tempo must be above 0 BPM, not ${bpm}`, nodeSrc(node), trackName);
                break;
              }
              if (bpm !== null && bpm > 0) {
                if (trackState.checking) break;
                // At tick 0 the song's tempo is the last track's leading one
                // (last writer wins, §5): convert this track's lengths at the
                // tempo that plays, not at the one it wrote.
                trackState.currentTempo =
                  trackState.tick === 0 && trackState.initialBpm != null ? trackState.initialBpm : bpm;
                events.push({
                  tick: trackState.tick,
                  cmd: "TEMPO_SET",
                  args: { bpm },
                  src: nodeSrc(node),
                });
                break;
              }

              const swept = buildTempoSweep(v.spec, trackState.tick, trackState.currentTempo, diagnostics, nodeSrc(node), trackName);
              if (swept && !trackState.checking) {
                trackState.currentTempo = swept.toBpm;
                events.push(swept.event);
              }
              break;
            }
            case ":wave": {
              // A wave expression (language.md §19): folded, an anonymous wave
              // the track names as it would a def-wave; with a $slot, the tree
              // the IR player runs as the slot moves. A bare name is the
              // def-wave itself, as written alone in the body. A number is a
              // wave of that step; `+` / `*` work on the wave the channel
              // has, where the IR player holds it (`expr`: the other side).
              if (lacking("WAVE")) break;
              const valueNode = items[i];
              const { op } = opSuffix(val);
              if (!op && valueNode?.kind === "atom" && trackState.waves?.index.has(valueNode.value)) {
                emitWave(trackState, events, nodeSrc(node), valueNode.value, diagnostics, trackName);
                break;
              }
              trackState.editWaveName = null;
              trackState.voiceName = null; // a wave written out has no name
              const r = waveExpr(valueNode, {
                waveOf: (name, at) => trackState.waves?.dataOf(name, at) ?? null,
                vals, runtime: true, diagnostics, trackName,
              });
              if (!r) break;
              // (One with a $slot: the longest wave its tree reads.)
              const longest = (t) => Math.max(t.data?.length ?? 0, ...(t.args ?? []).map(longest));
              const steps = r.data ?? (r.tree ? { length: longest(r.tree) } : null);
              if (steps) warnWaveLen(trackState, ":wave", steps, nodeSrc(valueNode), diagnostics, trackName);
              const args = r.tree || op
                ? { target: "WAVE", expr: waveLeaf(r) }
                : { target: "WAVE", value: waveIndexOf(trackState.waves, `${trackState.head}@${valueNode.line}:${valueNode.column}`, waveSteps(waveData(r.data ?? r.n))) };
              events.push({ tick: trackState.tick, cmd: op === "+" ? "PARAM_ADD" : op === "*" ? "PARAM_MUL" : "PARAM_SET", args, src: nodeSrc(node) });
              break;
            }
            case ":mode": {
              // The track's mode word (keywords.js modesOf), written as any
              // word is: a number, or one of its modes' symbols. A sample track's
              // is chosen when the score compiles: shot, loop, gate or 0-2.
              const { part, target: machine } = trackState;
              if (!part) break; // a channel the machine has not: said where the track is read
              const src = nodeSrc(node);
              if (part.kind === "sample") {
                const n = headOp ? null : readConstNumber(items[i], evalEnv, diagnostics, trackName, src, typedDefs);
                const mode = isPcmModeSymbol(rawVal) ? rawVal : PCM_MODES[n] ?? null;
                if (mode) { if (!trackState.checking) trackState.pcmMode = mode; }
                else
                  pushDiag(diagnostics, "error", "E_PCM_MODE_INVALID",
                    "a sample track's :mode is chosen when the score compiles: shot, loop or gate (0, 1 or 2)", src, trackName);
                break;
              }
              const word = modeWordOf(trackState);
              const sym = items[i]?.kind === "atom" && !headOp ? readMode(trackState, rawVal) : null;
              const push = (cmd, args) => events.push({ tick: trackState.tick, cmd, args, src });
              if (sym?.word) {
                push("PARAM_SET", { target: sym.word, value: sym.value });
                break;
              }
              if (sym?.none) {
                targetDiag(diagnostics, "error", `${trackState.head} :mode ${rawVal} has no ${machine.name} sound: ${sym.none}`, src, trackName);
                break;
              }
              if (!word) {
                lacking("NOISE_MODE");
                break;
              }
              const v = readValue(items[i], evalEnv, valueCtx(word, vals, diagnostics, trackName, src, typedDefs));
              if (v?.kind === "symbol" && !headOp) {
                const { error } = modesOf(trackState);
                pushDiag(diagnostics, "error", error?.code ?? "E_PARAM_VALUE",
                  error?.message ?? `${val} takes a number or a mode, not '${rawVal}'`, src, trackName);
                break;
              }
              writeParam(word, headOp, val, v, push, evalEnv, vals, diagnostics, trackName, src);
              break;
            }
            default: {
              // Inline hardware param write: :tl1 30, :tl1+ 5, :tl1 $x, ...
              // Absolute literal → PARAM_SET; curve → PARAM_SWEEP; +/* operator
              // or $value → runtime PARAM_ADD/PARAM_MUL/PARAM_FROM_VAL.
              const { stem, op } = opSuffix(val);
              // A def-val's own name writes its slot: score-global, like
              // :tempo, whichever track carries it (§8).
              const valDef = vals?.get(stem.slice(1));
              const target = valDef ? `VAL${valDef.slot}` : canonicalTarget(stem);
              // A word this reads: an inline one, or a macro's alone (:keyon,
              // said below). One with a reader of its own is here only with a
              // + / * that reader does not take (`:voice+`): said.
              const word = wordOf(target);
              if (!valDef && word?.own && op) {
                pushDiag(diagnostics, "error", "E_UNSUPPORTED_TARGET",
                  `${stem} is not a number, so '${op}' has no meaning on it`, nodeSrc(node), trackName);
                break;
              }
              if (!valDef && !(takesInline(target) || (takesMacro(target) && !word.own))) {
                // Unrecognized `:keyword` — a typo or a stray track-header option
                // used mid-body. Fail loudly instead of dropping it silently.
                pushDiag(
                  diagnostics,
                  "error",
                  "E_UNKNOWN_KEYWORD",
                  `unknown inline keyword: ${val}`,
                  nodeSrc(node),
                  trackName,
                );
                break;
              }
              if (
                isPitchWord(target) &&
                pcmRejectsPitch(
                  trackState,
                  val,
                  diagnostics,
                  nodeSrc(node),
                  trackName,
                  target,
                )
              )
                break;
              const lacks = !valDef && wordLacks(target, val, trackState);
              if (lacks) {
                pushDiag(diagnostics, "error", lacks.code, lacks.message, nodeSrc(node), trackName);
                break;
              }
              if (!valDef && !takesInline(target)) {
                // :keyon holds no value: written inline it would be a note, a
                // rest or a tie. (:vel is the note's own word, above.)
                pushDiag(
                  diagnostics,
                  "error",
                  "E_UNSUPPORTED_TARGET",
                  `${val} is a macro's: inline, a key-on is a note`,
                  nodeSrc(node),
                  trackName,
                );
                break;
              }
              const push = (cmd, args) =>
                events.push({
                  tick: trackState.tick,
                  cmd,
                  args: target === "NOTE_SEMI" ? semiAsPitch(cmd, args) : args,
                  src: nodeSrc(node),
                });
              if (target === "SNAP") {
                writeSnap(val, op, items[i], evalEnv, vals, push, diagnostics, nodeSrc(node),
                  trackName, typedDefs);
                break;
              }
              if (!op && rawVal === "none" && symbolsOf(target).none === undefined) {
                // A word with no `none` of its own: its sweep stopped
                // (writeParam), ahead of the readers of a table or a point.
                writeParam(target, op, val, { kind: "none" }, push, evalEnv, vals, diagnostics, trackName, nodeSrc(node));
                break;
              }
              if (target === "LFO_WAVE" && isListWord(target, trackState.target)) {
                writeLfoTable(val, op, items[i], push, diagnostics, nodeSrc(node), trackName);
                break;
              }
              if (isPcmPoint(target)) {
                writePcmPoint(target, val, op, items[i], trackState, push,
                  diagnostics, nodeSrc(node), trackName, evalEnv, vals);
                break;
              }
              const writtenFrom = events.length;
              writeParam(target, op, val, readValue(items[i], evalEnv, valueCtx(target, vals, diagnostics, trackName, nodeSrc(node), typedDefs)), push,
                evalEnv, vals, diagnostics, trackName, nodeSrc(node));
              if (trackState.checking) break;
              if (target === "NOTE_PITCH" || target === "NOTE_SEMI")
                noteUserPitchWrites(trackState, events.slice(writtenFrom));
              if (target === "SSG_ENV")
                trackState.ssgEnv = (events.at(-1)?.args?.value ?? -1) >= 0;
              if (target === "VOL") warnEnvLevel(trackState, val, diagnostics, nodeSrc(node), trackName);
              break;
            }
          }
          i++;
        } else // the body ends on the keyword: nothing for it to hold
          pushDiag(diagnostics, "error", "E_PARAM_VALUE", `${val} has no value`, nodeSrc(node), trackName);
        continue;
      }

      // Octave and velocity shifts: > < o± v±
      if (val === ">" || val === "<" || isOctShiftAtom(val)) {
        const delta = val === ">" ? 1 : val === "<" ? -1
          : (val[1] === "+" ? 1 : -1) * (val.length > 2 ? parseInt(val.slice(2), 10) : 1);
        writeNumber(trackState, "oct", "+", delta);
        setOctave(trackState, trackState.defaultOct + delta, say(nodeSrc(node)));
        i++;
        continue;
      }
      if (isVelShiftAtom(val)) {
        const delta = (val[1] === "+" ? 1 : -1) * (val.length > 2 ? parseInt(val.slice(2), 10) : 1);
        writeNumber(trackState, "vel", "+", delta);
        trackState.defaultVel = Math.max(0, Math.min(15, trackState.defaultVel + delta));
        i++;
        continue;
      }

      // Slur/tie connector: X ~ Y. Marks the next real note as connected to the
      // previous one — same pitch ties (extends), different pitch slurs (a
      // legato NOTE_ON: new pitch, no re-key). The flag attaches to the next
      // real note, skipping state tokens (`c ~ > d`). The connected note keeps
      // its own length, so `~` consumes none.
      // A `~` with no note before it (the track's start, a rest) joins
      // nothing: said, and dropped — the next note strikes.
      if (val === "~") {
        if (trackState.afterNote) {
          trackState.pendingLegato = true;
          trackState.pendingLegatoSrc = nodeSrc(node);
        } else pushDiag(diagnostics, "warning", "W_TIE_NOTHING",
          "~ joins two notes, and no note comes before this one (the track's start or a rest): dropped",
          nodeSrc(node), trackName);
        i++;
        continue;
      }

      // Rest atom: "_", "_4", "_4.", "_14t", "_16f"
      if (isRestAtom(val)) {
        const nominal = val === "_" ? takeLength(trackState) : parseRestLength(val, trackState.defaultLength, trackState.currentTempo);
        const ticks = resolveShuffleTicks(
          nominal,
          trackState, diagnostics, nodeSrc(node), trackName,
        );
        // A rest on the rate source rests the CSM buzz (language.md §15): Timer
        // A stops, CSM stays on, and the next rate (or, with an inline
        // :csm-rate, the next fm3-csm note) starts it again.
        if (
          !trackState.csmStopped &&
          (trackState.isCsmRateTrack ? trackState.glideRamp : trackState.isCsmTrack && trackState.hasInlineCsmRate)
        ) {
          events.push({ tick: trackState.tick, cmd: "CSM_RATE", args: { run: false }, src: nodeSrc(node) });
          trackState.csmStopped = true;
        }
        events.push({
          tick: trackState.tick,
          cmd: "REST",
          args: { length: ticks },
          src: nodeSrc(node),
          ...(trackState.noteAnalysis ? { _edit: editableContext(trackState, nominal) } : {}),
        });
        trackState.tick += ticks;
        // A `~` before the rest joins nothing: said, and dropped, so the
        // note after the rest strikes rather than slur from silence.
        if (trackState.pendingLegato) danglingTie(trackState, diagnostics, trackName, "a rest follows it");
        trackState.afterNote = false;
        trackState.tiedHead = null; // a rest ends the tied group
        trackState.pcmTiedHead = null;
        i++;
        continue;
      }

      // Per-note length atom: c4, e8., f+12t, b-6f, a1/2
      if (isPerNoteLengthAtom(val)) {
        const { noteName, lengthStr } = parsePerNoteLength(val);
        emitEditableNote(trackState, noteName,
          parseLengthToken(lengthStr, trackState.defaultLength, trackState.currentTempo),
          events, diagnostics, nodeSrc(node), trackName);
        i++;
        continue;
      }

      // Bare note: c, d, e, f, g, a, b (with optional + or -)
      if (isNoteAtom(val)) {
        emitEditableNote(trackState, val, takeLength(trackState),
          events, diagnostics, nodeSrc(node), trackName);
        i++;
        continue;
      }

      // Bare identifier: a sample binds on a pcm track, as a voice does on FM
      if (trackState.isPcmTrack && trackState.sampleDefs?.has(val)) {
        endWriting(trackState, ":voice");
        trackState.pcmSampleName = val;
        i++;
        continue;
      }

      // Bare identifier: a def-wave (the wave the channel plays from here). A
      // wave and a voice can share a name: the channel's part says which it is.
      if (typedDefs?.waveNames?.has(val) && (!typedDefs.has(val) || trackState.part?.kind === "wave")) {
        endWriting(trackState, ":voice");
        emitWave(trackState, events, nodeSrc(node), val, diagnostics, trackName);
        i++;
        continue;
      }

      // Bare identifier: a def-fm voice (a voice switch)
      if (typedDefs?.has(val)) {
        endWriting(trackState, ":voice");
        emitVoice(typedDefs.get(val), trackState.tick, events, nodeSrc(node), trackState, val, diagnostics, trackName);
        trackState.voiceName = val; // what a def-mod :voice matches

        i++;
        continue;
      }

      if (isHzNote(trackState, node, evalEnv)) {
        emitHzNote(node);
        i++;
        continue;
      }
      pushUnknownDiag(
        diagnostics,
        "E_UNKNOWN_ATOM",
        "Unknown token",
        node,
        trackName,
      );
      i++;
      continue;
    }

    // ── List items ───────────────────────────────────────────────────────
    if (node.kind === "list") {
      if (node.items.length === 0) {
        pushUnknownDiag(
          diagnostics,
          "E_UNKNOWN_LIST",
          "Unknown list form",
          node,
          trackName,
        );
        i++;
        continue;
      }
      const head = atomValue(node.items[0]);
      if (!head) {
        pushUnknownDiag(
          diagnostics,
          "E_UNKNOWN_LIST",
          "Unknown list form",
          node,
          trackName,
        );
        i++;
        continue;
      }

      // Tuplet: (t elem …) divides one slot among its notes and rests using
      // Bresenham distribution (remainders spread evenly): the current :len,
      // or inside a tuplet that one's next share. The body is an ordinary
      // channel body but for where its notes get a length (takeLength).
      if (head === "t") {
        const elems = node.items.slice(1).filter((ev) => ev?.kind !== "comment");
        const runs = tupletRuns(elems, evalEnv, (it) => valueCtx(null, vals, diagnostics, trackName, nodeSrc(it), typedDefs));
        const counts = runs.map((r) => tupletNotes(r.items, diagnostics, trackName, (it) => isHzNote(trackState, it, r.env)));
        const n = runs.bad || counts.includes(-1) ? -1 : counts.reduce((sum, c) => sum + c, 0);
        if (n === 0) pushDiag(diagnostics, "error", "E_TUPLET_EMPTY", "(t …) needs at least one note or rest", nodeSrc(node), trackName);
        const outer = trackState.tuplet;
        const total = takeLength(trackState);
        if (n > 0) {
          trackState.tuplet = { total, n, acc: 0 };
          for (const r of runs) {
            for (const e of r.opens) e.origin = trackState.tick; // where a curve it names starts (§5.4)
            compileChannelBody(r.items, trackState, events, diagnostics, trackName, typedDefs, loopCounter, vals, r.env);
          }
          trackState.tuplet = outer;
        } else trackState.tick += total; // refused or empty: the rest of the score stays in place
        i++;
        continue;
      }

      // Repeat loop: (x N ...) plays its body N times
      // (break) inside the body emits LOOP_BREAK linked to this loop's id
      if (head === "x") {
        const countNode = node.items[1];
        // (`node.label`: an endless `#label … (go label)`, which has no count.)
        const countValue = node.label ? null
          : readCount(countNode, evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs, { what: "(x N …)'s count", min: 0 });
        if (!node.label && countValue === null) {
          pushDiag(diagnostics, "error", "E_LOOP_COUNT",
            "(x N …) takes its count first: (x 4 c d) — a loop with no end is #a … (go a)", nodeSrc(node), trackName);
          i++;
          continue;
        }
        const maybeCount = countValue === undefined ? 1 : countValue;
        const bodyStart = node.label ? 1 : 2;
        // No passes: nothing of it is written.
        if (maybeCount === 0) {
          i++;
          continue;
        }
        // "(x N)" has a space and parens, so no `#name` can spell it (§13).
        const loopId = node.label ? atomValue(node.label).slice(1) : `(x ${loopCounter.count++})`;
        const savedLoopId = trackState.currentLoopId;
        // Only counted loops support (break); inside an endless one it still
        // binds to the innermost COUNTED loop around it (§13).
        trackState.currentLoopId = maybeCount !== null ? loopId : savedLoopId;
        const loopSrc = nodeSrc(node.items[0]);
        const compileBody = () =>
          compileChannelBody(
            node.items.slice(bodyStart),
            trackState,
            events,
            diagnostics,
            trackName,
            typedDefs,
            loopCounter,
            vals,
            evalEnv,
          );
        const wordsOver = loopOverWords(trackState);
        if (maybeCount !== null) {
          const phaseIn = trackState.shufflePhase;
          const shuffleIn = trackState.shuffle;
          events.push({ tick: trackState.tick, cmd: "LOOP_BEGIN", args: { id: loopId }, src: loopSrc });
          const bodyIdx = events.length;
          compileBody();
          // The loop whose pass is the last one: what follows goes on from it.
          let lastId = loopId;
          let lastCount = maybeCount;
          let lastIn = phaseIn;
          const k = maybeCount > 1 ? shufflePasses(trackState, phaseIn, shuffleIn, events, bodyIdx) : 1;
          if (k === null) shuffleLoopWarning(diagnostics, "(x …) body", loopSrc, trackName);
          if (k > 1) {
            // A body that leaves the shuffle cycle elsewhere plays its next
            // pass on other steps, and the IR holds one body: write the loop
            // k passes to a turn (each compiled again where the last left),
            // and the passes left over after it as a loop of one. The (break)
            // is kept only where the loop's last pass meets it.
            const diagLen = diagnostics.length;
            const turns = Math.floor(maybeCount / k);
            const left = maybeCount % k;
            const firstPasses = turns > 0 ? k : left;
            const passEnds = [events.length];
            for (let n = 1; n < firstPasses; n++) {
              compileBody();
              passEnds.push(events.length);
            }
            wordsOver.body(); // the turn the driver repeats
            const keepInFirst = turns === 0 || left === 0;
            dropLoopBreaks(events, bodyIdx, keepInFirst ? passEnds.at(-2) ?? bodyIdx : events.length, loopId);
            if (!keepInFirst) {
              trackState.loopBreaks?.delete(loopId);
              trackState.loopBreakPhase?.delete(loopId);
            }
            connectAcrossJump(trackState, events, bodyIdx);
            events.push({
              tick: trackState.tick,
              cmd: "LOOP_END",
              args: { id: loopId, repeat: turns > 0 ? turns : 1 },
              src: loopSrc,
            });
            lastCount = turns > 0 ? turns : 1;
            lastIn = trackState.shufflePhase;
            if (turns > 0 && left > 0) {
              lastId = `(x ${loopCounter.count++})`;
              trackState.currentLoopId = lastId;
              lastIn = trackState.shufflePhase;
              lastCount = 1;
              events.push({ tick: trackState.tick, cmd: "LOOP_BEGIN", args: { id: lastId }, src: loopSrc });
              const leftIdx = events.length;
              let lastStart = leftIdx;
              for (let n = 0; n < left; n++) {
                lastStart = events.length;
                compileBody();
              }
              dropLoopBreaks(events, leftIdx, lastStart, lastId);
              events.push({ tick: trackState.tick, cmd: "LOOP_END", args: { id: lastId, repeat: 1 }, src: loopSrc });
            }
            diagnostics.length = diagLen; // the copies repeat the first pass's
            wordsOver.say(turns > 0 ? turns : 1, diagnostics, loopSrc, trackName);
          } else {
            wordsOver.body();
            wordsOver.say(maybeCount, diagnostics, loopSrc, trackName);
            // A `~` ending the body also connects it to the body's head on the
            // passes that loop back.
            connectAcrossJump(trackState, events, bodyIdx);
            events.push({
              tick: trackState.tick,
              cmd: "LOOP_END",
              args: { id: loopId, repeat: maybeCount },
              src: loopSrc,
            });
          }
          trackState.currentLoopId = savedLoopId;
          // With a (break) the last pass never reaches the tail: the loop is
          // left from the break, so the next note connects to what was sounding
          // there (a ~ / glide / tie from the tail would reach a note the
          // player never came from).
          const brk = trackState.loopBreaks?.get(lastId);
          if (brk) {
            restoreConnectionState(trackState, brk);
            trackState.loopBreaks.delete(lastId);
          }
          // The shuffle cycle goes on from where the last pass leaves — from
          // its (break), when it has one. A loop written k passes to a turn
          // comes back each turn; one played as written moves on a pass's
          // shift each pass — or none, when the body sets the shuffle (every
          // pass plays as the first).
          const sh = trackState.shuffle;
          if (sh) {
            const out = trackState.loopBreakPhase?.get(lastId);
            const shift = trackState.shufflePhase - lastIn;
            const phase = sh !== shuffleIn ? out ?? trackState.shufflePhase
              : out != null ? out + shift * (lastCount - 1) : lastIn + shift * lastCount;
            trackState.shufflePhase = ((phase % sh.cycle) + sh.cycle) % sh.cycle;
          }
          trackState.loopBreakPhase?.delete(lastId);
        } else {
          const phaseIn = trackState.shufflePhase;
          const shuffleIn = trackState.shuffle;
          (trackState.labelPhase ??= new Map()).set(loopId, { phase: phaseIn, shuffle: shuffleIn });
          events.push({ tick: trackState.tick, cmd: "MARKER", args: { id: loopId }, src: nodeSrc(node.label) });
          const bodyIdx = events.length;
          compileBody();
          // Off the cycle on the next pass: loop as many passes at a time as
          // it takes to come back.
          const k = shufflePasses(trackState, phaseIn, shuffleIn, events, bodyIdx);
          if (k === null) shuffleLoopWarning(diagnostics, `#${loopId} section`, loopSrc, trackName);
          if (k > 1) {
            const diagLen = diagnostics.length;
            for (let n = 1; n < k; n++) compileBody();
            diagnostics.length = diagLen;
          }
          wordsOver.body();
          wordsOver.say(null, diagnostics, loopSrc, trackName);
          trackState.currentLoopId = savedLoopId;
          events.push({ tick: trackState.tick, cmd: "JUMP", args: { to: loopId }, src: node.goSrc });
        }
        i++;
        continue;
      }

      // Jump: (go label) infinite, (go label N) repeats the #label..go section
      // N times then falls through (same loop as (x N …); see convertCountedJumps).
      if (head === "go") {
        const label = atomValue(node.items[1]);
        if (!label) {
          pushDiag(
            diagnostics,
            "error",
            "E_GO_NO_LABEL",
            "go requires a label",
            nodeSrc(node.items[0]),
            trackName,
          );
          i++;
          continue;
        }
        if (node.items.length < 2 || node.items.length > 3) {
          pushDiag(
            diagnostics,
            "error",
            "E_GO_ARITY",
            "go takes a label and an optional repeat count: (go label [N])",
            nodeSrc(node.items[0]),
            trackName,
          );
          i++;
          continue;
        }
        let repeat = null;
        if (node.items.length === 3) {
          // (Its section is written by now, in another form: a pass at least.)
          repeat = readCount(node.items[2], evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs, { what: "(go label N)'s count", min: 1 }) ?? null;
          if (repeat === null) {
            pushDiag(
              diagnostics,
              "error",
              "E_GO_COUNT",
              "go's repeat count is a number: (go label N)",
              nodeSrc(node.items[0]),
              trackName,
            );
            i++;
            continue;
          }
        }
        // A section that leaves the shuffle cycle elsewhere: its label is
        // in another form (one in these items is (x …), which loops as many
        // passes as it takes to come back), so it cannot be copied here and
        // is flagged.
        const atLabel = trackState.labelPhase?.get(label);
        if (atLabel && atLabel.shuffle === trackState.shuffle && atLabel.phase !== trackState.shufflePhase)
          shuffleLoopWarning(diagnostics, `#${label} section`, nodeSrc(node.items[0]), trackName);
        // A `~` before the jump connects to the label's first note.
        const target = events.findIndex(
          (e) => e.cmd === "MARKER" && e.args?.id === label,
        );
        if (target >= 0) connectAcrossJump(trackState, events, target + 1);
        events.push({
          tick: trackState.tick,
          cmd: "JUMP",
          args: repeat !== null ? { to: label, repeat } : { to: label },
          src: nodeSrc(node.items[0]),
        });
        i++;
        continue;
      }

      // Loop break: (break) — on the final pass of the innermost counted loop,
      // exit here. Id is the current (x …) loop, or null inside a
      // `#label …(go label N)` loop where convertCountedJumps assigns it after
      // the forms merge.
      if (head === "break") {
        if (node.items.length !== 1) {
          pushDiag(
            diagnostics,
            "error",
            "E_BREAK_ARITY",
            "break takes no arguments: (break)",
            nodeSrc(node.items[0]),
            trackName,
          );
          i++;
          continue;
        }
        // The last pass leaves the loop HERE, so what follows the loop is
        // connected to this point, not to the body's tail (see (x N …)).
        if (trackState.currentLoopId) {
          (trackState.loopBreaks ??= new Map()).set(
            trackState.currentLoopId,
            connectionState(trackState),
          );
          (trackState.loopBreakPhase ??= new Map()).set(
            trackState.currentLoopId,
            trackState.shufflePhase,
          );
        }
        events.push({
          tick: trackState.tick,
          cmd: "LOOP_BREAK",
          args: { id: trackState.currentLoopId ?? null },
          src: nodeSrc(node),
        });
        i++;
        continue;
      }

      // Trigger: (trig N) — a music→game sync point. Emits TRIG with an
      // explicit id N, a whole number as any written value is. The ids a
      // reader holds are its own: MMLispDRV's status byte has 0..63, said by
      // the MMB export (opcodes.md §0x42); the log and a MIDI marker any.
      if (head === "trig") {
        const t = node.items.length === 2
          ? readConstNumber(node.items[1], evalEnv, diagnostics, trackName, nodeSrc(node), typedDefs)
          : null;
        if (t == null) {
          pushDiag(
            diagnostics,
            "error",
            "E_TRIG_ARITY",
            "trig takes one id, a number: (trig 3)",
            nodeSrc(node.items[0]),
            trackName,
          );
          i++;
          continue;
        }
        events.push({
          tick: trackState.tick,
          cmd: "TRIG",
          args: { code: Math.round(t) },
          src: nodeSrc(node),
        });
        i++;
        continue;
      }

      // Echo: (echo [N] :vel+|:vel* V [:back B]) — replays the note B back
      // (B=1 = the last) as taps that lengthen the phrase. mucom `\=n1,n2` ≡
      // (echo 1 :vel+ -n2 :back n1).
      // Delay: (delay [N] :vel+|:vel* V :time T) — sticky; every following
      // note gets taps overlaid at +k·T (expandTrackDelays); (delay none) and
      // (delay :vel+ none) clear it. Both read V the same way (readTapArgs).
      if (head === "echo" || head === "delay") {
        const items = node.items.filter((n) => n.kind !== "comment");
        const isDelay = head === "delay";
        // (delay none) ends it; (delay :semi+ none) one word of it, a tap
        // word as it is written (any other is readTapArgs's to refuse).
        const clearWord = isDelay && atomValue(items[2]) === "none" ? tapWordOf(head, atomValue(items[1])) : null;
        if (isDelay && (atomValue(items[1]) === "none" || clearWord)) {
          // A spec is a value: the word is left out of a new one.
          let words = trackState.delaySpec?.words;
          if (clearWord && words) {
            words = { ...words };
            delete words[clearWord.word];
            trackState.delaySpec = { ...trackState.delaySpec, words };
          }
          // A :pan left alone has no count of its own: the delay ends, said.
          const countless = words && trackState.delaySpec.count == null && Object.keys(words).length &&
            Object.values(words).every((w) => w.needsCount);
          if (countless)
            pushDiag(diagnostics, "error", "E_DELAY_ARGS",
              "(delay …): the :pan left has no count of taps — the delay ends here; write (delay N :pan …)", nodeSrc(node), trackName);
          if (!clearWord || !words || !Object.keys(words).length || countless) {
            trackState.delaySpec = null;
            trackState.delayTicks = 0;
          }
          i++;
          continue;
        }
        const tap = readTapArgs(head, items, evalEnv,
          makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs), diagnostics, trackName, nodeSrc(node), trackState.currentTempo);
        // The words must give one count of taps at the spacing: a delay's
        // :time, an echo's last note's length.
        const oneCount = (spacing) => {
          // A tap's :pan is the channel's, so the channel must have one.
          const lacks = tap.spec.words.pan && wordLacks("PAN", ":pan", trackState);
          if (lacks) {
            pushDiag(diagnostics, "error", lacks.code, `(delay …): ${lacks.message}`, nodeSrc(node), trackName);
            return false;
          }
          const r = resolveTaps(tap.spec, spacing, 15);
          if (!r.error) return true;
          pushDiag(diagnostics, "error", isDelay ? "E_DELAY_ARGS" : "E_ECHO_ARGS", `(${head} …): ${r.error}`, nodeSrc(node), trackName);
          return false;
        };
        if (tap && isDelay) {
          const timeNode = tap.optNodes[":time"];
          const ticks = timeNode
            ? resolveLengthNode(timeNode, trackState,
              makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs), evalEnv, "(delay …)'s :time")
            : undefined;
          if (ticks > 0) {
            if (oneCount(ticks)) {
              trackState.delaySpec = tap.spec;
              trackState.delayTicks = ticks;
            }
          } else if (ticks !== null) { // null: the length's diagnostic is said
            pushDiag(diagnostics, "error", "E_DELAY_ARGS",
              "(delay …) needs :time T, the spacing of its taps", nodeSrc(items[0]), trackName);
          }
        } else if (tap && oneCount(trackState.recentNotes?.at(-1)?.nominal ?? 0)) { // spaced by the last note's length
          // mucom's `\=n1`: the note n1 back, of the 9 the history holds.
          const backNode = tap.optNodes[":back"];
          const read = !backNode ? 1
            : readCount(backNode, evalEnv, diagnostics, trackName, nodeSrc(backNode), typedDefs,
              { what: "(echo …)'s :back, among the notes written (9 at most)", min: 1, max: Math.min(9, trackState.recentNotes?.length || 9) });
          if (read === null)
            pushDiag(diagnostics, "error", "E_ECHO_ARGS", "(echo …)'s :back is a number: :back 2", nodeSrc(backNode), trackName);
          const back = read ?? 1;
          // Echo replays a note already written; before the first one it has
          // nothing to play — likely meant as (delay …), which is sticky.
          if (!trackState.recentNotes?.length)
            pushDiag(diagnostics, "warning", "W_ECHO_NO_NOTE",
              "(echo …) replays a note written before it, and there is none yet; " +
                "for an echo on every following note, write (delay … :time T)",
              nodeSrc(items[0]), trackName);
          emitEchoReplay(trackState, events, tap.spec, back, nodeSrc(node));
        }
        i++;
        continue;
      }

      // Glide: (glide <time>) portamento from the previous note;
      // (glide <from-pitch> <time>) sets an explicit start pitch; (glide none) off.
      if (head === "glide") {
        if (
          pcmRejectsPitch(
            trackState,
            "(glide …)",
            diagnostics,
            nodeSrc(node),
            trackName,
          )
        ) {
          i++;
          continue;
        }
        const items = node.items.filter((n) => n.kind !== "comment");
        if (items.length > 3) {
          pushDiag(diagnostics, "error", "E_GLIDE_ARGS",
            "(glide [from] T) takes a start pitch and a length, or none", nodeSrc(items[3]), trackName);
          i++;
          continue;
        }
        const has2 = items.length === 3;
        const timeNode = items[has2 ? 2 : 1];
        // The start: a pitch with its octave (`f5`), or a number — written, a
        // let name or an expression — the note's as (note …) reads one, and
        // the rate in Hz on fm3-csm-rate, where a number is a note.
        let from = null;
        if (has2) {
          const v = atomValue(items[1]);
          if (typeof v === "string" && /^[a-g][+\-]?\d+$/.test(v) && lookupBound(evalEnv, v) === undefined)
            from = trackState.isCsmRateTrack ? csmPitchToHz(v) : pitchToMidi(v);
          else from = readConstNumber(items[1], evalEnv, diagnostics, trackName, nodeSrc(items[1]), typedDefs);
          if (from == null) {
            if (from === null) // not what the evaluator has already said
              pushDiag(diagnostics, "error", "E_GLIDE_ARGS",
                `(glide from T): the start is a pitch with its octave (f5) or a number, ${trackState.isCsmRateTrack ? "the rate in Hz" : "the note's as (note …) reads it"}, not ${describeNodeToken(items[1])}`,
                nodeSrc(items[1]), trackName);
            i++;
            continue;
          }
        }
        // `none` disables glide (off-unification: none = clear a feature).
        const t = !timeNode ? null : atomValue(timeNode) === "none" ? 0 : resolveLengthNode(timeNode, trackState,
          makeEvalCtx(diagnostics, trackName, nodeSrc(node), typedDefs), evalEnv, "(glide …) (or none)");
        if (!timeNode)
          pushDiag(diagnostics, "error", "E_LENGTH_INVALID",
            "(glide …) takes a length or none", nodeSrc(node), trackName);
        // A refused form changes nothing: its start pitch too.
        if (t !== null) {
          if (has2) trackState.glideFrom = from;
          trackState.glide = t;
        }
        i++;
        continue;
      }

      // Macro: (macro :target spec [:target spec …] [:step clk]) inline envelope;
      // (macro none) clears all, (macro :vel none) clears one; bare def names and
      // def references may be mixed in. Runtime within-note envelope.
      if (head === "macro") {
        // A named macro is a snippet, so `(macro pluck :pan …)` arrives as a
        // `(macro …)` nested in this one: it applies first, with its own
        // :step, as it would written on its own.
        const applyMacroForm = (form) => {
        const rest = form.items.slice(1).filter((n) => n.kind !== "comment");
        if (rest.length === 1 && atomValue(rest[0]) === "none") {
          trackState.activeMacros = {};
          return;
        }
        let j = 0;
        // :step is position-free — one per macro applies to every target.
        const macroStep = extractMacroStep(rest, diagnostics, trackName);
        while (j < rest.length) {
          const sym = atomValue(rest[j]);
          const group = macroTargetGroup(rest[j]);
          if (sym === ":step") {
            j += j + 1 < rest.length ? 2 : 1; // consumed above
          } else if (group || sym?.startsWith(":")) {
            if (j + 1 < rest.length) {
              const isClear = atomValue(rest[j + 1]) === "none";
              // Target group [:tl1 :tl2 ...] applies the one spec (or clear)
              // to every keyword — sugar for writing the pair per target.
              for (const groupSym of group ?? [sym]) {
                let { target, op } = macroKeyword(groupSym);
                // A value slot's name (`:name`, language.md §8): its slot, a
                // song word as :master is.
                const valDef = vals?.get(opSuffix(groupSym).stem.slice(1));
                if (valDef) target = `VAL${valDef.slot}`;
                // A `:mode` macro steps the track's mode word (the SSG's
                // mixer, fm8's noise: keywords.js modeWordOf).
                if (target === "NOISE_MODE") target = modeWordOf(trackState) ?? target;
                // A sample track's is its notes' shot / loop / gate, chosen
                // when the score compiles: no macro steps it.
                if (target === "NOISE_MODE" && trackState.part?.kind === "sample") {
                  pushDiag(diagnostics, "error", "E_PCM_MODE_INVALID",
                    `a sample track's :mode is chosen when the score compiles: write :mode shot, loop or gate at the note`, nodeSrc(rest[j]), trackName);
                  continue;
                }
                // A keyword that names no target is a typo, as it is inline
                // (E_UNKNOWN_KEYWORD) — never a macro that silently drops.
                if (!valDef && (!takesMacro(target) || isPartList(target, trackState.target))) {
                  pushDiag(diagnostics, "error", "E_MACRO_TARGET",
                    takesMacro(target)
                      ? `${groupSym} is a table here, which a macro does not step: write ${groupSym} [ … ] at the note`
                      : `${groupSym} is not a macro target (language.md §10 lists them)`,
                    nodeSrc(rest[j]), trackName);
                  continue;
                }
                // A song word's macro moves the song's value while its note
                // sounds; the track's next note without it puts the song's
                // back (language.md §10).
                const lacks = !valDef && wordLacks(target, groupSym, trackState);
                if (lacks) {
                  pushDiag(diagnostics, "error", lacks.code, lacks.message, nodeSrc(rest[j]), trackName);
                  continue;
                }
                if (isClear) {
                  clearMacroTarget(trackState, target);
                  continue;
                }
                const spec = parseMacroSpec(
                  rest[j + 1],
                  target,
                  diagnostics,
                  trackName,
                  !op,
                  evalEnv,
                  macroStep,
                  op === "*",
                  (sym) => {
                    const m = readMode(trackState, sym);
                    return m.word === target ? m.value : null;
                  },
                  trackState.waves,
                );
                if (spec && macroStep) spec.step = macroStep;
                if (target === "WAVE")
                  for (const ix of new Set(spec?.steps ?? []))
                    if (trackState.waves?.[ix]) warnWaveLen(trackState, trackState.waves[ix].name, trackState.waves[ix].data, nodeSrc(rest[j + 1]), diagnostics, trackName);
                if (
                  spec &&
                  op &&
                  !macroOpOk(target, op, groupSym, diagnostics, trackName)
                ) {
                  // +/* misused — diagnostic pushed; drop this entry.
                } else {
                  if (spec && op) spec.op = op;
                  applyMacroEntryToState(trackState, target, spec, {
                    diagnostics,
                    src: nodeSrc(node),
                    trackName,
                    keyword: groupSym,
                  });
                }
              }
              j += 2;
            } else {
              pushDiag(diagnostics, "error", "E_MACRO_VALUE_INVALID",
                `(macro …): ${sym ?? "the target group"} has no value`, nodeSrc(rest[j]), trackName);
              j++;
            }
          } else if (rest[j].kind === "list" && atomValue(rest[j].items?.[0]) === "macro") {
            applyMacroForm(rest[j]);
            j++;
          } else {
            pushDiag(diagnostics, "error", "E_MACRO_VALUE_INVALID",
              `${sym ?? "(…)"} is not a :target, a target group or a named macro`,
              nodeSrc(rest[j]), trackName);
            j++;
          }
        }
        };
        applyMacroForm(node);
        i++;
        continue;
      }

      // Item-position `let` (§7): bind, then compile the body in the extended
      // env, spliced in place so sticky state behaves as if unwrapped.
      if (head === "let") {
        // A binding may carry a `$` (a runtime value, lowered where it is
        // written); with no parameter here, `$<param>` is not a self-read.
        const childEnv = evalLet(
          node,
          evalEnv,
          valueCtx(null, vals, diagnostics, trackName, nodeSrc(node), typedDefs),
        );
        if (childEnv) {
          childEnv.origin = trackState.tick; // where a curve it names starts (§5.4)
          compileChannelBody(
            node.items.slice(2).filter((n) => n.kind !== "comment"),
            trackState,
            events,
            diagnostics,
            trackName,
            typedDefs,
            loopCounter,
            vals,
            childEnv,
          );
        }
        i++;
        continue;
      }

      // Item-position `for` (§7.5): the body compiled once a pass, in place,
      // each pass in its own env — as if every pass were written out.
      if (head === "for") {
        const envs = evalFor(
          node,
          evalEnv,
          valueCtx(null, vals, diagnostics, trackName, nodeSrc(node), typedDefs),
        );
        for (const passEnv of envs ?? []) {
          compileChannelBody(
            node.items.slice(2).filter((n) => n.kind !== "comment"),
            trackState,
            events,
            diagnostics,
            trackName,
            typedDefs,
            loopCounter,
            vals,
            passEnv,
          );
        }
        i++;
        continue;
      }

      // Item-position `if` (§7.6): the chosen branch compiled in place, as if
      // it alone were written; no else and a false test write nothing.
      if (head === "if") {
        const branch = evalIf(
          node,
          evalEnv,
          valueCtx(null, vals, diagnostics, trackName, nodeSrc(node), typedDefs),
        );
        if (branch?.length) {
          compileChannelBody(
            branch,
            trackState,
            events,
            diagnostics,
            trackName,
            typedDefs,
            loopCounter,
            vals,
            evalEnv,
          );
        }
        i++;
        continue;
      }

      // `(note expr [len])` (§7.3): a computed absolute-pitch NOTE_ON.
      if (head === "note") {
        emitEvalNote(node, trackState, events, diagnostics, trackName, typedDefs, evalEnv);
        i++;
        continue;
      }

      if (isHzNote(trackState, node, evalEnv)) {
        emitHzNote(node);
        i++;
        continue;
      }

      if (head && ALL_CHANNEL_NAMES.has(head)) {
        // A def that holds channel forms is a section: written at the top
        // level, not in a track (language.md §9).
        pushDiag(diagnostics, "error", "E_UNKNOWN_LIST",
          `(${head} …) is a channel form, not a track's item; a def that holds channel forms is written at the top level`,
          nodeSrc(node.items[0]), trackName);
        i++;
        continue;
      }
      pushUnknownDiag(
        diagnostics,
        "E_UNKNOWN_LIST",
        "Unknown list form",
        node,
        trackName,
      );
      i++;
      continue;
    }

    pushUnknownDiag(
      diagnostics,
      "E_UNKNOWN_NODE",
      "Unknown channel-body node",
      node,
      trackName,
    );
    i++;
  }
}


// A pending `~` that no note takes up (a rest after it, the track's end):
// said where it was written, and dropped.
export function danglingTie(trackState, diagnostics, trackName, why) {
  pushDiag(diagnostics, "warning", "W_TIE_NOTHING",
    `~ joins two notes, and no note comes after this one (${why}): dropped`,
    trackState.pendingLegatoSrc, trackName);
  trackState.pendingLegato = false;
}
