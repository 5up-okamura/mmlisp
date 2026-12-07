// The words a score writes, as the compiler knows them: which targets a
// macro, a set or an inline sweep takes, a keyword's IR target and back,
// PCM's and the song's own words, a target or a track that lacks one.

import { pushDiag } from "./diag.js";
import { FM_CHANNEL_WORDS, opWords, FM_OP_WORDS } from "../../ir/fm-words.js";
import { WORDS, wordOf, isSongWord } from "../../ir/words.js";
import { NAMED_CC } from "../../machine/chips/midi.js";
import { partsWithWord, wordOwners } from "../../machine/targets.js";

// A target a score writes: the table's (ir/words.js), but a MIDI
// controller a word of the language writes, which is that word's (namedCc).
const entryOf = (t) => (namedCc(t) ? undefined : wordOf(t));

// What a (macro …) may step: a word's that says so, a value slot.
export const takesMacro = (t) => !!entryOf(t)?.macro;
// A word whose value is a list: on every machine (`list: true`), or on one a
// part of which has the flag `list` names (`:lfo-wave` is the FDS's table of
// steps there, a waveform on the OPM).
export const isListWord = (t, machine) => wordOf(t)?.list === true || isPartList(t, machine);
// A word that is a list on this machine only, a part's (the FDS's table): a
// macro steps the word's numbers, which this machine's value is not.
export const isPartList = (t, machine) => {
  const l = wordOf(t)?.list;
  return typeof l === "string" && !!machine?.parts?.some((p) => p[l]);
};
// A track's `:mode`: its channel's own modes (x68k fm8's), else its part's
// (chips/parts.js) — each symbol the [word, value] it writes, every symbol
// one word — and what a symbol it has not is.
export function modesOf(trackState) {
  const own = trackState.target?.channels?.[trackState.head];
  const from = own?.modes ? own : trackState.part;
  return { modes: from?.modes ?? {}, error: from?.modeError ?? null };
}
// The word a track's `:mode` writes: its modes' one word, or null (none).
export const modeWordOf = (trackState) => Object.values(modesOf(trackState).modes)[0]?.[0] ?? null;
// A `:mode` symbol on a track, read one way inline and in a macro: its
// modes' value; another machine's symbol the machine reads as one of its
// own (`as`, said), or has no sound for (`none`); else `error`, the part's.
export function readMode(trackState, sym) {
  const { modes, error } = modesOf(trackState);
  if (Object.hasOwn(modes, sym)) return { word: modes[sym][0], value: modes[sym][1] };
  const reading = trackState.target?.readsAs?.modes?.[trackState.part?.name]?.[sym];
  if (reading?.write) return { word: reading.write[0], value: reading.write[1], as: reading.as };
  if (reading) return { none: reading.none };
  return { error };
}
// What an inline `:word v` writes as a PARAM: every word with no reader of
// its own but :keyon (it holds no value: inline, a key-on is a note).
export const takesInline = (t) => !!entryOf(t)?.inline;
// A word with a value — one a macro or an inline write takes.
export const isParamWord = (t) => takesMacro(t) || takesInline(t);
// The pitch words: a sample voice takes them only where its part pitches it.
export const isPitchWord = (t) => wordOf(t)?.pcm === "pitch";
// A word's own symbols (`left`, `none`, `saw` …), symbol → number.
export const symbolsOf = (t) => wordOf(t)?.symbols ?? {};

// An operator's velocity sensitivity, `:vel1`–`:vel4` (language.md §6):
// 0–15 of the note's velocity offset, a word as any operator word; a voice
// writes its four after its registers.
export const VEL_SENS_TARGETS = new Set(opWords(FM_OP_WORDS.filter((w) => w.level)).map((w) => w.word));
const VEL_SENS_KEYWORDS = new Set(opWords(FM_OP_WORDS.filter((w) => w.level)).map((w) => w.kw));

// Does the score write a velocity sensitivity anywhere — in a voice, inline,
// or in a snippet or effect it defines or imports? Then every voice states all
// four (resolveVoices), so a voice change also resets what the voice before it
// set. A score that never writes one emits none and plays exactly as before.
export function writesVelSens(...roots) {
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== "object" || seen.has(n)) return false;
    seen.add(n);
    if (n.kind === "atom") return VEL_SENS_KEYWORDS.has(n.value);
    if (n instanceof Map) {
      for (const v of n.values()) if (walk(v)) return true;
      return false;
    }
    return (Array.isArray(n) ? n : Object.values(n)).some(walk);
  };
  return roots.some(walk);
}

// What a (macro …) can drive on a pcm track: a retrigger (`:keyon` plays the
// blob again from its start — a roll), the voice's level, the pitch words
// where its part pitches the voice, and the words its part writes while a
// voice sounds (parts.js `macros`); a song word, the song's (language.md §10).
export const PCM_MACRO_TARGETS = new Set(["KEYON", "VEL", "VOL"]);
export const pcmTakesMacro = (trackState, irTarget) =>
  PCM_MACRO_TARGETS.has(irTarget) || isPitchWord(irTarget) || isSongWord(irTarget) ||
  !!(trackState?.part?.macros ?? trackState?.part?.words)?.(irTarget);
// A part that pitches its voice (parts.js `pitch`) takes the pitch words
// but :snap, and their macros.
export const pcmTakesPitch = (trackState, irTarget) => !!trackState?.part?.pitch && irTarget !== "SNAP";

// A PCM voice has no pitch step. The engine advances its pointer one byte
// a sample and nothing else, so a note picks a BAKED blob and that is the whole
// pitch mechanism. Every runtime pitch move — cents, semitones, glide, a
// (macro :pitch …) vibrato — has no hardware to land on; reject it rather than
// drop it silently (.claude/memory/pcm.md).
export function pcmRejectsPitch(trackState, what, diagnostics, src, trackName, irTarget = "NOTE_PITCH") {
  if (!trackState?.isPcmTrack || pcmTakesPitch(trackState, irTarget)) return false;
  pushDiag(
    diagnostics ?? [],
    "error",
    "E_PCM_NO_PITCH",
    `${what} has no effect on a pcm track: a PCM voice plays its baked blob and cannot bend`,
    src ?? { line: 1, column: 1 },
    trackName,
  );
  return true;
}

// The language's word for "this target has no such thing": a feature that
// would change what is heard is an error, a setting with no meaning here a
// warning (docs/roadmap.md, the pc88 item).
export function targetDiag(diagnostics, severity, message, src, track) {
  pushDiag(diagnostics, severity, severity === "error" ? "E_TARGET" : "W_TARGET", message, src, track);
}
// Who takes a word, as a diagnostic names them: the parts by label, the
// channels that take it alone by name (machine/targets.js wordOwners).
const possessive = (s) => `${s}${s.endsWith("s") ? "'" : "'s"}`;
const ownersText = ({ labels, heads }) =>
  [labels.length && possessive(`the ${labels.join(" / ")}`), heads.length && possessive(heads.join(" / "))].filter(Boolean).join(" and ");
// A write target no channel of this machine takes: why, or null. A word is
// a part's when one claims it (chips/parts.js), or a channel's own (fm3-csm's
// :csm-rate); the rest are on every target.
export function targetLacks(irTarget, sym, target) {
  if (target.hasWord(irTarget)) return null;
  const owners = wordOwners(irTarget);
  if (!owners) return null;
  const hint = target.hints?.[irTarget];
  return `${sym} is ${ownersText(owners)}; the ${target.system} has none${hint ? ` — ${hint}` : ""}`;
}
// A word a track's channel lacks, said one way for every word, inline or a
// macro's: the machine has none (E_TARGET), or another of its channels has
// it (E_UNSUPPORTED_TARGET: `:tl1` on sqr1) — {code, message}, or null. A
// song-wide word is any track's.
export function wordLacks(irTarget, sym, trackState) {
  const { part, head, target } = trackState;
  const none = targetLacks(irTarget, sym, target);
  if (none) return { code: "E_TARGET", message: none };
  if (!part || isSongWord(irTarget) || target.channelHas(head, irTarget)) return null;
  const owners = wordOwners(irTarget, target);
  if (!owners) return null;
  const hint = part.hints?.[irTarget];
  return {
    code: "E_UNSUPPORTED_TARGET",
    message: `${sym} is ${ownersText(owners)}; ${head} (${part.label}) has no such thing${hint ? ` — ${hint}` : ""}`,
  };
}

// A MIDI controller a word of the language writes (chips/midi.js NAMED_CC):
// `:cc7` is `:vol`'s, said so.
export function namedCc(target) {
  const n = /^CC(\d+)$/.exec(target ?? "")?.[1];
  const word = n != null ? NAMED_CC[n] : null;
  return word ? `:cc${n} is ${word}'s: CC${n} is written by it (language.md §19)` : null;
}

// A macro's + and * need a base the driver does not read each frame: :vel's is
// the note's velocity, baked here at its note-on, so it takes both. The pitch
// offset is the macro descriptor's one additive bit (mmb.md), composed by the
// driver, so :pitch and :semi take +; * on a signed offset means nothing. Any
// other target would have the driver read the live register at every macro
// frame, so a macro there writes values only (inline `:tl1+` is one write).
export const macroOps = (t) => wordOf(t)?.macroOps ?? "";

// Split a trailing arithmetic operator off a keyword/atom:
// "vel*" -> { stem: "vel", op: "*" }, "oct+" -> {stem:"oct", op:"+"}, "vel" -> {stem, op:null}.
// Only `+` (add to base) and `*` (multiply base) are operators; no `-`/`/`.
export function opSuffix(sym) {
  const last = sym.length > 1 ? sym[sym.length - 1] : "";
  return last === "*" || last === "+"
    ? { stem: sym.slice(0, -1), op: last }
    : { stem: sym, op: null };
}

// Split a macro keyword into its canonical target and the arithmetic operator:
// `:vel*` -> { target: "VEL", op: "*" }, `:vel+` -> op "+", `:vel` -> op null.
export function macroKeyword(sym) {
  const { stem, op } = opSuffix(sym);
  return { target: canonicalTarget(stem), op };
}

// A word whose value keeps its fraction to the encoder.
export const isFractional = (t) => !!wordOf(t)?.fractional;

// A word a channel body reads (track.js): one with a reader of its own or
// a value, whose `[ … ]` is a vector its notes read (`:wave`'s is the wave).
export function isBodyWord(name) {
  const w = entryOf(canonicalTarget(":" + name));
  return !!w && w.vector !== false && (w.own || w.macro || w.inline);
}

// A name a def-val may not take: `:name` writes its slot, so a name a body
// or a channel form's head already reads as a `:keyword` — a body word,
// `:wave`, `:prio` — would be two things at once, as `time` is the built-in
// `$time` and `step` a macro's own key.
const NOT_VALUE_NAMES = new Set(["wave", "prio", "time", "step"]);
export const isReservedName = (name) => isBodyWord(name) || NOT_VALUE_NAMES.has(name);

// Keyword → IR target (canonicalTarget): the table's spellings, an FM
// operator's with its number, where some part has it (the OPLL's own words
// on its two operators only).
const TARGET_KEYWORDS = new Map([
  ...[...WORDS.values()].filter((w) => w.kw && !w.fm && w.word !== "CC").map((w) => [w.kw, w.word]),
  ...[...FM_CHANNEL_WORDS, ...opWords()].filter((w) => partsWithWord(w.word).length).map((w) => [w.kw, w.word]),
]);

// The keyword a canonical target is written as (FM_SSG1 → :ssg1, CC74 → :cc74).
const KEYWORD_OF = new Map([...TARGET_KEYWORDS].map(([kw, t]) => [t, kw]));
export function keywordOf(target) {
  return KEYWORD_OF.get(target) ?? `:${target.toLowerCase().replace(/_/g, "-")}`;
}

// A keyword's IR target, or null: a word has one spelling, a controller
// its number (`:cc74` CC74).
const CC_KEYWORD = /^:cc(\d|[1-9]\d|1[01]\d|12[0-7])$/;
export function canonicalTarget(symbol) {
  return TARGET_KEYWORDS.get(symbol) ?? (CC_KEYWORD.test(symbol ?? "") ? `CC${symbol.slice(3)}` : null);
}
