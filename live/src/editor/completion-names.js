// The words the editor's completion offers: form heads after `(`, keyword
// params after `:`, and `:mode` values. Kept apart from the page so
// `check:reference` can hold every one of them to an entry in reference.js —
// a name the completion offers is a name the reference explains.

// After '(' — the def heads, the forms, the compile-time eval heads (§7), the
// curves (§11) and the def-pcm :fx effects (§16).
import { SAMPLE_MODES } from "../machine/chips/parts.js";
import { ALL_CHANNEL_NAMES, partsWithWord } from "../machine/targets.js";
import { FM_CHANNEL_WORDS, opWords } from "../ir/fm-words.js";
import { WORDS } from "../ir/words.js";

export const AC_FORMS = [
  'def', 'def-val', 'def-fm', 'def-pcm', 'def-wave', 'def-se', 'def-score', 'def-mod', 'import',
  't', 'x', 'go', 'break', 'trig',
  'echo', 'delay', 'glide', 'macro', 'wait',
  'let', 'for', 'if', 'note', 'ticks', 'frames',
  'min', 'max', 'abs', 'round', 'floor', 'mod', 'not', 'midi', 'hz',
  'linear',
  'ease-in', 'ease-out', 'ease-inout',
  ...['sine', 'quad', 'cubic', 'quart', 'quint', 'expo', 'circ', 'back', 'elastic', 'bounce']
    .flatMap((k) => [`ease-in-${k}`, `ease-out-${k}`, `ease-inout-${k}`]),
  'sin', 'triangle', 'square', 'saw', 'ramp',
  'noise', 'pink', 'perlin', 'brown',
  'gain', 'normalize', 'comp', 'limit', 'crush', 'hpf', 'lpf', 'drive', 'fade', 'reverb',
];

export const AC_TRACKS = [
  ...ALL_CHANNEL_NAMES, // every target's (targets/)
];

// The words (ir/words.js): every keyword the table spells — a controller
// as `:ccN` is its reference's — and the FM family's, the channel's and
// each operator's (1–4) some part has (the OPLL's own words on its two).
const WORD_KEYWORDS = [
  ...[...WORDS.values()].filter((w) => w.kw && !w.fm && w.word !== "CC").map((w) => w.kw),
  ...[...FM_CHANNEL_WORDS, ...opWords()].filter((w) => partsWithWord(w.word).length).map((w) => w.kw),
];

// After ':' — the words, their + / * where a score writes them most, and
// the keys of the forms (def-score, the track head, echo / delay, macro,
// def-val, def-mod, import, def-fm, def-pcm, :fx, the curves).
export const AC_PARAMS = [
  ...WORD_KEYWORDS,
  ':oct+', ':vel+', ':vel*', ':pitch+', ':semi+',
  ':title', ':composer', ':author', ':pcm-voices', ':target',
  ':prio',
  ':back', ':time', ':step', ':unit', ':public', ':ch',
  ':over',
  ':file', ':rate', ':offset', ':frames',
  ':fx', ':db', ':peak', ':threshold', ':ratio', ':attack', ':release',
  ':knee', ':makeup', ':ceiling', ':bits', ':at', ':curve',
  ':size', ':damp', ':mix', ':predelay', ':tail',
  ':from', ':to', ':phase', ':wait', ':skew', ':hold', ':jitter',
  ':beta', ':octaves', ':lacunarity', ':persistence', ':leak',
];

export const AC_MODE_VALUES = SAMPLE_MODES;
