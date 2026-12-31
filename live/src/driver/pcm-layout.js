// The PCM engine's bank, state block and rung arithmetic (drv/engine/
// config.mjs PCMN_L, lut.mjs; mmb.md §10): what both engine models —
// pcm-model.js's and the banked one's, pcm-banked-model.js — and every reader
// of a bank go by. pcm-model.js hands the bank's out again.

// ── The bank ───────────────────────────────────────────────────────────────
/** Where the Z80 sees the bank: a voice's pointer, END and WRAP are addresses here. */
export const PCM_WINDOW = 0x8000;
/** A bank's bytes: the window's 32 KiB. */
export const PCM_BANK_SIZE = 0x8000;
/** The bytes of a bank that hold data: all but its top page, kept silent (mmb.md §10). */
export const PCM_BANK_DATA = PCM_BANK_SIZE - 0x100;
/** Where a parked voice reads: the bank's top page, which the exporter keeps silent. */
export const PCM_SILENCE_ADDR = PCM_WINDOW + PCM_BANK_DATA;
/** The bank a blob at image offset `base` is in, and its address in the window. */
export const pcmBankOf = (base) => Math.floor(base / PCM_BANK_SIZE);
export const pcmWindowAddr = (base) => PCM_WINDOW + (base % PCM_BANK_SIZE);
/** The largest image: the 4 MiB cartridge aperture. */
export const PCM_IMAGE_MAX = 0x400000;

// ── The state block ────────────────────────────────────────────────────────
const STRIDE = 9;
const OP = { LEVEL: 0x01, SRC: 0x02, END: 0x04, WRAP: 0x06, START: 0x08, RETARGET: 0x09 };
/** The pair op of a voice's field: `pcmOp("END", 1)` is voice 1's END_LO. */
export const pcmOp = (name, v) => OP[name] + STRIDE * v;
/** The op of a voice's field in the engine's live copy of the block. */
const LIVE = { END: 0x22, WRAP: 0x24, LAST_START: 0x26, LAST_END: 0x27, PARK: 0x28,
  START_MASK: 0x29, APPLY_MASK: 0x2a };
export const pcmLiveOp = (name, v) => LIVE[name] + STRIDE * v;
/** A pair's op $20 is PORT; the ops below PCM_OP_LIMIT but it are STOREs into the block. */
export const PCM_OP_PORT = 0x20;
export const PCM_OP_LIMIT = 0x22;
/** The banked engine's op of voice `v`'s bank (a word; voice 2's a byte). */
export const pcmBankOp = (v) => (v === 2 ? 0x21 : 0x1c + 2 * v);

/** The rung pages: page 0 silence, 7 unity, 6 dB a page. */
export const PCM_RUNG_PAGES = 8;
/** The signed value rung page `page` makes of signed sample `s`. */
export const pcmRung = (s, page) => (page <= 0 ? 0 : s >> (PCM_RUNG_PAGES - 1 - page));
/** The banked image's first rung page (drv/tools/emit-banked.mjs). */
export const PCM_BANKED_LUT_PAGE = 0x13;
