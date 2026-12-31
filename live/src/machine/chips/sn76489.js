// The SN76489 (the Mega Drive's PSG): three square tones and a noise, one
// write port, a byte stream.
import { NO_WORDS, words } from "./parts.js";
import { psgPeriodOf, noteCents } from "../../ir/pitch.js";

// noise :mode → its control bits FB | NF (bits 2-0): white = FB 1, periodic
// FB 0; NF 0-2 a fixed shift rate, 3 tracking sqr3's tone.
export const NOISE_MODE_MAP = {
  white0: 0b1_00, // 4
  white1: 0b1_01, // 5
  white2: 0b1_10, // 6
  white3: 0b1_11, // 7
  periodic0: 0b0_00, // 0
  periodic1: 0b0_01, // 1
  periodic2: 0b0_10, // 2
  periodic3: 0b0_11, // 3
};

const PSG_LEVEL = { stepDb: 2, steps: 16 }; // the attenuator, 0 loud .. 15 off
// The song's noise period: tone 3's, which the noise shifts at in white3 /
// periodic3 — the one register sqr3's notes write, the later write heard.
const SONG_WORDS = words("NOISE_RATE");

// Its 10-bit period at 3.58 MHz / 32 reaches 109 Hz: A2 (machine/note-ranges.js).
export const snSqr = { name: "sqr", label: "SN76489 tone", unit: "psg", kind: "tone", level: PSG_LEVEL, words: NO_WORDS, songWords: SONG_WORDS };

export const snNoise = {
  name: "noise",
  label: "SN76489 noise",
  unit: "psg", // the PSG's fourth channel
  kind: "noise",
  level: PSG_LEVEL,
  words: words("NOISE_MODE"),
  songWords: SONG_WORDS,
  modes: Object.fromEntries(Object.entries(NOISE_MODE_MAP).map(([k, v]) => [k, ["NOISE_MODE", v]])),
  modeError: { code: "E_NOISE_MODE_INVALID", message: "noise :mode must be white0-3 or periodic0-3" },
  // Nothing in the score wrote it, so it has no src (a src would light the
  // track form up as the playhead).
  init: [{ target: "NOISE_MODE", value: NOISE_MODE_MAP.white0 }],
};

// A write is [port, addr, data]; port 2 is the PSG in the worklet protocol.
export const sn76489 = {
  chip: "sn76489",
  clock: 3579545, // NTSC: the master / 15
  parts: [snSqr, snNoise],
  encoder: true,
  emulator: true, // Nuked-PSG
  // VGM: the header's clock offset and the chip as the Mega Drive wires it
  // (white-noise feedback taps 0x0009, a 16-bit shift register, no flags);
  // the command a write on the worklet's port 2 becomes, one data byte.
  vgm: { clock: 0x0c, header: [[0x28, 2, 0x0009], [0x2a, 1, 16], [0x2b, 1, 0]], ports: { 2: { cmd: 0x50, addr: false } } },
  settle: settlePsg,
  // The IR player's PSG: stateless, so the chip is its own encoder.
  psgEncoder() { return this; },
  // A pitch's period — every tone encoder's period(hz, midi), the pitch
  // given both ways. This chip is the driver's, so it goes by the note: the
  // driver's integer rule (driver.md §8, ir/pitch.js psgPeriodOf), and the
  // IR preview plays the driver's periods.
  period(_hz, midi) {
    return psgPeriodOf(...noteCents(midi), this.clock);
  },
  // Attenuation 0 (loud) .. 15 (silent): latch | ch | r=1 | att.
  att(ch, att) {
    return [[2, 0, 0x80 | ((ch & 0x03) << 5) | 0x10 | (att & 0x0f)]];
  },
  // Tone period: the latch byte carries its low 4 bits, the data byte the
  // high 6.
  tone(ch, period) {
    return [
      [2, 0, 0x80 | ((ch & 0x03) << 5) | (period & 0x0f)],
      [2, 0, (period >> 4) & 0x3f],
    ];
  },
  // The song's NOISE_RATE: tone 3's period as written, 1..1023 — a register
  // sqr3's notes write too (`noiseRateIsTone`, the IR player's order).
  noiseRateIsTone: true,
  noiseRate(rate) {
    return this.tone(2, Math.max(1, Math.min(1023, Math.round(rate))));
  },
  // Noise control (channel 3): FB + NF, the 0–7 NOISE_MODE value.
  noise(mode) {
    return [[2, 0, 0x80 | (0x03 << 5) | (mode & 0x07)]];
  },
};

// A seek's state (chips/settle.js): the byte stream as its eight registers —
// a latch byte (bit 7) picks one and sets its low bits, a data byte the
// tone's top six (a level's or the noise's own, on the others) — each
// written once, the one the run left latched last so a data byte after
// the seek lands where it would have. A register the run never wrote stays
// unwritten (the noise's write restarts its shift register).
function settlePsg(writes) {
  const regs = new Map(); // r (ch·2 + 1 for a level) → value
  let r = 0;
  for (const { data } of writes) {
    if (data & 0x80) {
      r = (data >> 4) & 7;
      regs.set(r, r & 1 || r === 6 ? data & 0x0f : ((regs.get(r) ?? 0) & 0x3f0) | (data & 0x0f));
    } else regs.set(r, r & 1 || r === 6 ? data & 0x0f : ((data & 0x3f) << 4) | ((regs.get(r) ?? 0) & 0x0f));
  }
  const out = [];
  const put = (q, v) => {
    out.push([2, 0, 0x80 | (q << 4) | (v & 0x0f)]);
    if (!(q & 1) && q !== 6) out.push([2, 0, (v >> 4) & 0x3f]);
  };
  for (const [q, v] of regs) if (q !== r) put(q, v);
  if (regs.has(r)) put(r, regs.get(r));
  return out;
}

// The noise's shift rate: the clock / 16 over a period — tone 3's in white3 /
// periodic3, and 16, 32, 64 in white0-2 (13,983, 6,991 and 3,496 Hz).
export const SN_NOISE_CLOCK = sn76489.clock / 16;
export const SN_WHITE_HZ = [16, 32, 64].map((n) => Math.round(SN_NOISE_CLOCK / n));
/** The white noise (0-2) nearest `hz`. */
export const nearestWhite = (hz) => SN_WHITE_HZ.reduce((b, w, i) => (Math.abs(Math.log(w / hz)) < Math.abs(Math.log(SN_WHITE_HZ[b] / hz)) ? i : b), 0);
