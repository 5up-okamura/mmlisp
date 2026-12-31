// ---------------------------------------------------------------------------
// The words a score writes (language.md §5, §10, §19): one table, keyed by
// the IR target, which the compiler's keywords and readers, the IR player,
// the export and the editor all read. The FM family's are its own table
// (fm-words.js), taken in here whole. Which machine's parts have a word is
// the parts' (machine/chips/parts.js `words` / `songWords`), not the word's.
//
//   word     the IR target; a word written per operator, controller or slot
//            is its base (FM_TL for FM_TL1, CC for CC74, VAL for VAL3) and
//            wordOf() strips the number
//   kw       the keyword; none: a target no keyword spells (the SSG's
//            mixer, the OPM's noise, which a `:mode` writes)
//   min, max the value's range: clamped, never rounded (clampForTarget)
//   auto     a value outside the range a voice writes for "not set"
//   own      a word a channel body reads by a reader of its own (track.js):
//            a note's own words, the song's tempo and seed, the shuffle,
//            the CSM rate, :mode, :voice, :wave
//   ops      an own word whose reader takes + / * (`:oct+`, `:tempo*`)
//   compiled the compiler reads it on — a note's level into its taps and
//            macros, its gate into the key-off a sweep waits for, a length
//            into every tick after it — so it takes no $slot, the driver's
//            to read; `slot` is the word a slot moves in its place
//   inline   `:word v` in a body writes it (a PARAM_SET, a sweep, + / *)
//   macro    a (macro …) may step it
//   macroOps the + / * a macro's step takes: a base the compiler bakes
//            (:vel's, at the note-on) or the driver's additive pitch bit
//   song     the song's, not a channel's: any track writes it, its sweeps
//            run in slots of their own (driver.md §4)
//   symbols  the value's names, symbol → number
//   list     its value is a list, not a vector a note reads element by
//            element (:snap's classes, :lfo-wave's table, :shuffle's pairs)
//   vector   false: a [ … ] is the value itself, never held for notes
//            (:wave's steps)
//   fractional the value keeps its fraction to the encoder (a rate in Hz,
//            a pan each chip reads at its own resolution)
//   i16      a $slot's value is read as a signed 16-bit offset
//   pcm      "pitch": the pitch words, which a sample voice takes only where
//            its part pitches it; "point": a sample note's range and loop,
//            length tokens in seconds
// ---------------------------------------------------------------------------

import { FM_CHANNEL_WORDS, FM_OP_WORDS } from "./fm-words.js";

const BOTH = { inline: true, macro: true };

const LANGUAGE_WORDS = [
  // A note's own words, read at each key-on (per-note.js)
  { kw: ":oct", word: "OCT", own: true, ops: true, compiled: true, slot: ":semi" },
  { kw: ":len", word: "LEN", own: true, ops: true, compiled: true },
  { kw: ":gate", word: "GATE", own: true, ops: true, compiled: true },
  { kw: ":gate-ratio", word: "GATE_RATIO", own: true, ops: true, compiled: true },
  { kw: ":gate-cut", word: "GATE_CUT", own: true, ops: true, compiled: true },
  { kw: ":vel", word: "VEL", min: 0, max: 15, own: true, ops: true, macro: true, macroOps: "+*", compiled: true, slot: ":vol" },
  // The track's and the song's own
  { kw: ":tempo", word: "TEMPO", own: true, ops: true, compiled: true },
  { kw: ":seed", word: "SEED", own: true, ops: true, compiled: true },
  { kw: ":shuffle", word: "SHUFFLE", own: true, list: true, compiled: true },
  { kw: ":shuffle-base", word: "SHUFFLE_BASE", own: true, ops: true, compiled: true },
  { kw: ":csm-rate", word: "CSM_RATE", own: true, ops: true, compiled: true },
  { kw: ":voice", word: "VOICE", own: true },
  { kw: ":wave", word: "WAVE", own: true, ops: true, macro: true, vector: false },
  // `:mode`'s reader writes its part's mode word (the part's `modes`: the
  // SN76489's NOISE_MODE, the SSG's SSG_MIX, fm8's FM_NOISE …), a number or
  // one of the part's symbols, as any word is written.
  { kw: ":mode", word: "NOISE_MODE", min: 0, max: 7, own: true, ops: true, macro: true },

  // A def-fm's `:key`: the note its voice sounds as written at (60 by
  // default); its notes move by the difference (language.md §9). Not a
  // register: the IR and the driver never see it.
  { kw: ":key", word: "KEY" },

  // Pitch, key and level
  { kw: ":pitch", word: "NOTE_PITCH", min: -32768, max: 32767, ...BOTH, macroOps: "+", i16: true, pcm: "pitch" }, // cents
  { kw: ":semi", word: "NOTE_SEMI", min: -48, max: 48, ...BOTH, macroOps: "+", i16: true, pcm: "pitch" }, // ×100 cents at playback
  { kw: ":snap", word: "SNAP", min: 0, max: 0xfff, ...BOTH, i16: true, list: true, pcm: "pitch", symbols: { none: 0 } }, // pitch-class mask, bit 0 = C
  { kw: ":keyon", word: "KEYON", min: 0, max: 1, macro: true }, // thresholded at >= 0.5; inline, a key-on is a note
  { kw: ":vol", word: "VOL", min: 0, max: 31, ...BOTH },
  { kw: ":master", word: "MASTER", min: 0, max: 31, ...BOTH, song: true },
  { kw: ":pan", word: "PAN", min: -1, max: 1, ...BOTH, fractional: true, symbols: { left: -1, center: 0, right: 1 } },

  // The LFO: the OPN's rate; the OPM's frequency, depths and waveform
  { kw: ":lfo-rate", word: "LFO_RATE", min: 0, max: 8, ...BOTH, song: true },
  { kw: ":lfo-freq", word: "LFO_FREQ", min: 0, max: 255, ...BOTH, song: true },
  { kw: ":lfo-pmd", word: "LFO_PMD", min: 0, max: 127, ...BOTH, song: true },
  { kw: ":lfo-amd", word: "LFO_AMD", min: 0, max: 127, ...BOTH, song: true },
  { kw: ":lfo-wave", word: "LFO_WAVE", min: 0, max: 3, ...BOTH, song: true, list: "lfoTable",
    symbols: { saw: 0, square: 1, triangle: 2, noise: 3 } },
  { kw: ":lfo-sync", word: "LFO_SYNC", min: 0, max: 1, ...BOTH, symbols: { off: 0, on: 1 } },
  // fm8's :mode on the OPM: 0 tone, 1 noise (chips/ym2151.js)
  { word: "FM_NOISE", min: 0, max: 1, macro: true },

  // The PSG family's: the song's noise period, as its chip counts it — the
  // SN76489's tone 3 period, 1-1023 (md); the SSG's and the OPM's 1-31,
  // which their encoders hold it to — and an SSG channel's mixer (0 tone,
  // 1 noise, 2 both, 3 neither: the envelope alone), which a `:mode` macro
  // steps; a pulse's duty in sixteenths (the 2A03's encoder takes the
  // nearest of 2 / 4 / 8 / 12).
  { kw: ":noise-rate", word: "NOISE_RATE", min: 1, max: 1023, ...BOTH, song: true },
  { word: "SSG_MIX", min: 0, max: 3, macro: true }, // (its symbols are the SSG part's :mode, chips/ssg.js)
  { kw: ":duty", word: "DUTY", min: 0, max: 16, ...BOTH },
  // The SSG's hardware envelope: a channel's shape (R13; none the 4-bit
  // level), the song's rate in Hz (note: the writing track's notes), and a
  // channel's moves on the period its notes or rates give, in semitones and
  // in register steps added to it (+ lower).
  { kw: ":env", word: "SSG_ENV", min: -1, max: 15, ...BOTH, symbols: { none: -1 } },
  { kw: ":env-rate", word: "ENV_RATE", min: 0, max: 8000, ...BOTH, song: true, fractional: true, symbols: { note: 0 } },
  { kw: ":env-semi", word: "ENV_SEMI", min: -48, max: 48, ...BOTH },
  { kw: ":env-detune", word: "ENV_DETUNE", min: -1000, max: 1000, ...BOTH },

  // A sample note's points (language.md §16), in SECONDS — the IR's unit
  // (the MMB exporter turns them into the engine's byte offsets): the range
  // it plays and inside it the loop a held loop note repeats. An …_END and an
  // …_LEN both set their span's far bound; the last written wins. The ceiling
  // is what one 32 KB bank holds at the slowest image, 4.89 s at pcm3.
  { kw: ":pcm-start", word: "RANGE_START", min: 0, max: 8, inline: true, pcm: "point" },
  { kw: ":pcm-end", word: "RANGE_END", min: 0, max: 8, inline: true, pcm: "point" },
  { kw: ":pcm-len", word: "RANGE_LEN", min: 0, max: 8, inline: true, pcm: "point" },
  { kw: ":loop-start", word: "LOOP_START", min: 0, max: 8, inline: true, pcm: "point" },
  { kw: ":loop-end", word: "LOOP_END", min: 0, max: 8, inline: true, pcm: "point" },
  { kw: ":loop-len", word: "LOOP_LEN", min: 0, max: 8, inline: true, pcm: "point" },

  // A MIDI channel's (chips/midi.js): a controller CC0–CC127, its pressure,
  // its program, its bank (14 bits: MSB and LSB), its bend's range in
  // semitones.
  { kw: ":cc", word: "CC", min: 0, max: 127, ...BOTH },
  { kw: ":pressure", word: "PRESSURE", min: 0, max: 127, ...BOTH },
  { kw: ":prog", word: "PROG", min: 0, max: 127, ...BOTH },
  { kw: ":bank", word: "BANK", min: 0, max: 16383, ...BOTH },
  { kw: ":bend-range", word: "BEND_RANGE", min: 1, max: 24, ...BOTH },

  // Value slots (def-val) as write targets, VAL0–VAL15: an i16, like the
  // slot; a def-val's `:name` spells it.
  { word: "VAL", min: -32768, max: 32767, ...BOTH, song: true },
];

const fmEntry = (w) => ({ kw: w.kw, word: w.word, min: w.min, max: w.max, ...(w.auto != null ? { auto: w.auto } : {}), ...BOTH, fm: w });

/** Every word, its target its key. */
export const WORDS = new Map([...LANGUAGE_WORDS, ...[...FM_CHANNEL_WORDS, ...FM_OP_WORDS].map(fmEntry)].map((e) => [e.word, e]));

// A word written by number: an operator's (FM_TL1, FM_DT2_1), a
// controller's (CC74), a value slot's (VAL3).
const NUMBERED = new Set(["CC", "VAL", ...FM_OP_WORDS.map((w) => w.word)]);

/** The table's entry for an IR target, or undefined. */
export function wordOf(target) {
  if (typeof target !== "string") return undefined;
  const own = WORDS.get(target);
  if (own && !NUMBERED.has(target)) return own;
  const base = target.replace(/\d+$/, "");
  return base !== target && NUMBERED.has(base) ? WORDS.get(base) : undefined;
}

// A note's macro on a word rides its NOTE_ON under a key of the word's: the
// target lower-cased (fm_tl1, note_semi, val3), and :vel's and :pitch's as
// velMacro and pitchMacro.
const MACRO_KEYS = { VEL: "velMacro", NOTE_PITCH: "pitchMacro" };
const MACRO_KEY_WORDS = Object.fromEntries(Object.entries(MACRO_KEYS).map(([w, k]) => [k, w]));
/** The NOTE_ON arg a macro on `target` rides under. */
export const macroArgKey = (target) => MACRO_KEYS[target] ?? target.toLowerCase();
/** The target a NOTE_ON's macro arg `key` is on. */
export const macroArgTarget = (key) => MACRO_KEY_WORDS[key] ?? key.toUpperCase();

/** A song-wide word: one the song holds, whichever track writes it. */
export const isSongWord = (target) => !!wordOf(target)?.song;

/** A sample note's range or loop point (:pcm-*, :loop-*). */
export const isPcmPoint = (target) => wordOf(target)?.pcm === "point";

/** A target's value range { min, max, auto? }, or null. */
export function rangeOf(target) {
  const w = wordOf(target);
  return w?.min != null ? w : null;
}

/**
 * Clamp a value to the range of its target. Clamp only — never rounds: a
 * value written is the word's step, rounded where it is compiled (a
 * `fractional` word keeps its fraction), as MMLispDRV holds it — so a `+`
 * adds steps alike on every machine; what runs between writes (a sweep, a
 * `*`, a slot) stays float to the register write (_applyParam's set(),
 * _snapMacroOutput, midiToFnumBlock …). Returns v unchanged where the target
 * has no range, and a voice's `auto` as it is.
 *
 * @param {string} target  - IR target (e.g. "FM_TL1", "VEL", "PAN")
 * @param {number} v
 * @returns {number}
 */
export function clampForTarget(target, v) {
  const range = rangeOf(target);
  if (!range || v === range.auto) return v;
  return Math.max(range.min, Math.min(range.max, v));
}
