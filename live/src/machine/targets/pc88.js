// The NEC PC-8801 with Sound Board II: one YM2608 (PC-98's 86 board has no
// ADPCM RAM). No driver: the score is delivered as VGM.
import { ym2608 } from "../chips/ym2608.js";
import { opnFm } from "../chips/opn-fm.js";
import { ssgTone, ssgNoise } from "../chips/ssg.js";
import { rhythmRom } from "../chips/rhythm-rom.js";
import { adpcmB } from "../chips/adpcm-b.js";

const fm = (voice) => ({ chip: "opna", part: opnFm, voice });
// CH3's operator `op` (1-4) as a track of its own: the channel, and which operator.
const fm3op = (op) => ({ ...fm(2), op });
const on = (part, voice, scope) => ({ chip: "opna", part, voice, scope });

// A Mega Drive noise mode, read on the SSG: white0-2 as the nearest noise
// period (the SN76489's 13,983 / 6,991 / 3,496 Hz against the SSG's
// 124,800 Hz / rate); white3 follows sqr3's tone and the periodic modes are
// a sound the SSG does not make.
const periodic = { none: "the SSG makes no periodic noise; set :noise-rate 1-31" };
const NOISE_MODES = {
  white0: { write: ["NOISE_RATE", 9], as: ":noise-rate 9" },
  white1: { write: ["NOISE_RATE", 18], as: ":noise-rate 18" },
  white2: { write: ["NOISE_RATE", 31], as: ":noise-rate 31" },
  white3: { none: "the noise is sqr3 itself; set :noise-rate 1-31" },
  periodic0: periodic, periodic1: periodic, periodic2: periodic, periodic3: periodic,
};

export default {
  name: "pc88",
  system: "PC-8801",
  gd3: "NEC PC-8801", // the VGM tag's full name, where `system` is what the page shows,
  driver: null,
  chips: { opna: ym2608 },
  channels: {
    fm1: fm(0), fm2: fm(1), fm3: fm(2),
    "fm3-1": fm3op(1), "fm3-2": fm3op(2), "fm3-3": fm3op(3), "fm3-4": fm3op(4),
    "fm3-csm": { ...fm(2), words: ["CSM_RATE"], csm: true }, "fm3-csm-rate": { ...fm(2), rateOf: "fm3-csm" },
    fm4: fm(3), fm5: fm(4), fm6: fm(5),
    sqr1: on(ssgTone, 0), sqr2: on(ssgTone, 1), sqr3: on(ssgTone, 2),
    noise: on(ssgNoise, 2), // sqr3 with its mixer on noise
    pcm1: on(adpcmB, 0),
    // The ROM kit: a track for each of its six sounds at most, any of them
    // playing any sound; the sounds are scope lanes 11-16.
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`rhythm${n}`, on(rhythmRom, 0, 11)])),
  },
  // The machine as a conversion fills it (score-port.js): without the
  // board, the PC-8801's own OPN — three FM channels and the SSG (the score
  // still the YM2608's, those channels its).
  options: [
    { key: "sb2", label: "Sound Board II", heads: ["fm4", "fm5", "fm6", "pcm1", "rhythm1", "rhythm2", "rhythm3", "rhythm4", "rhythm5", "rhythm6"], on: true },
  ],
  readsAs: { modes: { "ssg-noise": NOISE_MODES } },
};
