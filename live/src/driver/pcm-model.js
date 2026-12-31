// ---------------------------------------------------------------------------
// The MMLispDRV light PCM engine, as a state machine
// (docs/driver.md §5.3, §14.3).
//
// ONE model of what the Z80 image does with its PCM voices, slot by slot:
// the block edge's six pieces at each voice's own phase, the mix through the
// rung pages and the saturating add, the ring with its fixed lead, and the
// expander's STORE arm at the image's own step slots. Three consumers read it:
// the engine gate (drv/tools/engine-gate.mjs) as the VALUE reference the Z80
// is graded against, the reference driver (drv-player.js) as the DAC feed, and
// the browser's worklet so the live editor sounds like the driver
// (driver.md §14.3).
//
// It depends on nothing — no DOM, no audio, no driver-side module — so the
// browser can import it as it is. The tables are computed here from the
// arithmetic (a rung is `s >> r`, the add saturates at the signed byte), not
// read from the image; the gate checks separately that the image's tables are
// the same arithmetic.
//
// Addresses are the engine's: a voice's pointer, END and WRAP are Z80 window
// addresses ($8000 + bank offset), and a LEVEL byte is an absolute page
// (`lutPage + k`, k = 0 silence .. 7 unity).
// ---------------------------------------------------------------------------

import { engineImage } from "./engine-images.js";
import { bankedEngineImage } from "./engine-banked-images.js";
import { MultibankModel } from "./pcm-banked-model.js";
import { pcmOp, pcmLiveOp as live, pcmBankOp, pcmRung, PCM_OP_PORT, PCM_RUNG_PAGES } from "./pcm-layout.js";
import { PCM_WINDOW, PCM_BANK_SIZE, PCM_BANK_DATA, PCM_SILENCE_ADDR, PCM_IMAGE_MAX, pcmBankOf, pcmWindowAddr } from "./pcm-layout.js";
export { pcmOp, pcmRung, PCM_WINDOW, PCM_BANK_SIZE, PCM_BANK_DATA, PCM_SILENCE_ADDR, PCM_IMAGE_MAX, pcmBankOf, pcmWindowAddr };
import { PCM_START, PCM_START_BANKED, PCM_VOL, PCM_RETARGET, PCM_MASTER } from "./slot-builder.js";

/**
 * The engine image a bank plays on: the multi-bank engine's for a bank of
 * several, the single-bank one's otherwise.
 */
export const pcmEngineImage = (multibank, voices, frameHz = 60) =>
  (multibank ? bankedEngineImage(Math.max(1, voices), frameHz) : engineImage(voices, frameHz));
/**
 * The most source frames of a sample played at `hz` whose baked blob fits one
 * bank's data, at `voices`: at the banked engine's rate — a blob past one
 * bank means a library past one bank, which the export bakes multi-bank.
 */
export const blobFitFrames = (hz, voices) =>
  Math.floor(((PCM_BANK_DATA - 16) * hz) / bankedEngineImage(voices, 60).rateHz);

export const PCM_BLOCK = 16;
/** The DAC byte for silence. */
export const PCM_SILENCE_BYTE = 0x80;

// ── The arithmetic ─────────────────────────────────────────────────────────
const signed = (b) => ((b & 0xff) << 24) >> 24;
/** The rung page a total attenuation shift names; past −36 dB is silence. */
export const pcmPageOfShift = (shift) => (shift > PCM_RUNG_PAGES - 2 ? 0 : PCM_RUNG_PAGES - 1 - shift);
const sat = (x) => (x > 127 ? 127 : x < -128 ? -128 : x);

// ── The loop and shot contracts (driver.md §5.3) ───────────────────────────
//
// The voice wraps at the last block edge before it would read past END+15,
// so END is the last byte to play, plus one, less a block. Blobs are padded to
// a multiple of 16 bytes by the exporter, so a shot plays every byte.

/** A shot of `len` bytes at window address `src`: play it once and park. */
export function pcmShotPoints(src, len) {
  return { end: (src + len - PCM_BLOCK) & 0xffff, wrap: PCM_SILENCE_ADDR };
}

/**
 * A shot over [ls, le) in baked bytes of a `len`-byte blob at `src`: the
 * note's range (`:pcm-start` / `:pcm-end`) played once. It is widened to
 * whole blocks, never narrowed — the start down, the end up — so a shot plays
 * at least its range, and the whole blob when the range is the whole sample
 * (`le` = the unpadded length rounds up to the padded one):
 *
 *   ls' = 16·floor(ls/16), within 0..len−16
 *   le' = 16·ceil(le/16), within ls'+16..len
 *
 * `start` is the window address the voice STARTs at.
 */
export function pcmRangePoints(src, len, ls, le) {
  const ls2 = Math.min(len - PCM_BLOCK, Math.floor(Math.max(0, ls) / PCM_BLOCK) * PCM_BLOCK);
  const le2 = Math.max(ls2 + PCM_BLOCK,
    Math.min(len, Math.ceil(Math.max(0, le) / PCM_BLOCK) * PCM_BLOCK));
  return { start: (src + ls2) & 0xffff, end: (src + le2 - PCM_BLOCK) & 0xffff,
    wrap: PCM_SILENCE_ADDR };
}

/**
 * What a note plays, from its four points in baked bytes of a `len`-byte
 * blob at `src` (language.md §16): the range [rs, re) and, inside it, the
 * loop [ls, le). They are clamped to rs ≤ ls ≤ le ≤ re within the blob. A
 * shot — and a loop note once released — plays the range once
 * (pcmRangePoints). A held loop note starts at the range's start, plays on to
 * the loop's end and wraps to the loop's start (pcmLoopPoints); its release
 * moves END to the range's end, which is the shot's END.
 */
export function pcmNotePoints(src, len, rs, re, ls, le, looping) {
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const RS = clamp(rs, 0, len), RE = clamp(re, RS, len);
  if (!looping) return pcmRangePoints(src, len, RS, RE);
  const LS = clamp(ls, RS, RE), LE = clamp(le, LS, RE);
  const lp = pcmLoopPoints(src, len, LS, LE);
  const s0 = Math.min(Math.floor(RS / PCM_BLOCK) * PCM_BLOCK, lp.loopStart);
  return { start: (src + s0) & 0xffff, end: lp.end, wrap: lp.wrap };
}

/**
 * A loop over [ls, le) in baked bytes of a `len`-byte blob at `src`, rounded
 * so every pass plays [ls', le'), whole blocks, after a first pass that runs
 * from the note's start up to le':
 *
 *   le' = 16·round(le/16), within 16..len
 *   ls' = le' − 16·max(1, round((le − ls)/16)), at least 0
 *
 * `round` is half-up (`(x + 8) >> 4`), the same in the C twin.
 */
export function pcmLoopPoints(src, len, ls, le) {
  const r16 = (x) => Math.floor((Math.max(0, x) + 8) / PCM_BLOCK) * PCM_BLOCK;
  const le2 = Math.max(PCM_BLOCK, Math.min(len, r16(le)));
  const ls2 = Math.max(0, le2 - Math.max(PCM_BLOCK, r16(le - ls)));
  return { end: (src + le2 - PCM_BLOCK) & 0xffff, wrap: (src + ls2) & 0xffff,
    loopStart: ls2, loopEnd: le2 };
}

// ── The engine ─────────────────────────────────────────────────────────────
export class PcmEngineModel {
  /**
   * @param image  an engine image descriptor (live/src/driver/engine-images.js):
   *               voices, lead, blockSamples, voiceOffsets, lightAt,
   *               lapSamples, xpSlots, lutPage
   * @param bank   the 32 KB sample bank the window shows (signed bytes)
   * @param opts.saturate  false builds the gate's VALUE negative (a wrapping add)
   */
  constructor(image, bank, { saturate = true } = {}) {
    this.img = image;
    this.bank = bank;
    this.saturate = saturate;
    this.state = new Uint8Array(0x40);
    this.ring = new Uint8Array(256).fill(PCM_SILENCE_BYTE);
    // Each voice's own term of the mix (signed, after its rung), kept in the
    // ring's slots beside the byte they sum to — for the editor's oscilloscope,
    // one trace a PCM track. The engine has no such thing; the DAC byte is
    // unchanged by it. Every voice writes every slot each lap, as the ring is
    // written, so a slot read is always this lap's.
    this.voiceRing = Array.from({ length: image.voices }, () => new Int8Array(256));
    /** The terms behind the byte the last slot returned, one a voice. */
    this.voiceOut = new Int8Array(image.voices);
    this.slotIndex = 0;
    this.xp = new Set(image.xpSlots);
    this.ptr = [];
    this.page = [];                          // the mix's own operand: an absolute page
    for (let v = 0; v < image.voices; v++) {
      this.ptr.push(PCM_SILENCE_ADDR);
      this.page.push(image.lutPage);
      this.state[pcmOp("LEVEL", v)] = image.lutPage;
      this.put16(live("END", v), 0);
      this.put16(live("WRAP", v), PCM_SILENCE_ADDR);
    }
    /** What the edge applied, for a caller that checks intent: {slot, v, kind, ...}. */
    this.log = [];
  }

  get16(at) { return this.state[at] | (this.state[at + 1] << 8); }
  put16(at, x) { this.state[at] = x & 0xff; this.state[at + 1] = (x >> 8) & 0xff; }

  /** The expander's STORE arm: `(PCM_STATE + op) := val`. PORT and RAW are not PCM. */
  store(op, val) {
    if (op < PCM_OP_PORT) this.state[op] = val & 0xff;
  }

  /**
   * One engine slot. Returns the byte this slot writes to the DAC (it is
   * written first, before any of the slot's work). `pair`, when this slot is
   * one of the image's expander A-slots, is the `[op, val]` the expander
   * consumed — applied after the slot's edge pieces, as the Z80 orders them.
   */
  slot(pair = null) {
    const img = this.img, s = this.slotIndex++;
    const out = this.ring[s & 0xff];
    for (let v = 0; v < img.voices; v++) this.voiceOut[v] = this.voiceRing[v][s & 0xff];
    const B = img.blockSamples;
    const b = (s + img.lead) % B;
    const V = img.voices;
    const bv = (v) => (((b - img.voiceOffsets[v]) % B) + B) % B;
    for (let v = 0; v < V; v++) if (bv(v) === 0) this.pieceStart(s, v);
    this.ring[(s + img.lead) & 0xff] = this.mix((s + img.lead) & 0xff);
    const [pSG, pEG, pAP] = img.lightAt;
    for (let v = 0; v < V; v++) {
      const p = bv(v);
      if (p === pSG) this.pieceGen(v, "START", "LAST_START", "START_MASK");
      if (p === pEG) this.pieceGen(v, "RETARGET", "LAST_END", "APPLY_MASK");
      if (p === pAP) this.pieceApply(s, v);
      if (p === B - 2) this.pieceCompare(v);
      if (p === B - 1) this.pieceWrap(v);
    }
    if (pair && this.xp.has(s % img.lapSamples)) this.store(pair[0], pair[1]);
    return out;
  }

  /** The byte the voices sum to for ring slot `at` (each term kept there too). */
  mix(at) {
    let acc = 0;
    for (let v = 0; v < this.img.voices; v++) {
      const a = this.ptr[v];
      if (a < PCM_WINDOW) throw new Error(`voice ${v} reads Z80 RAM at $${a.toString(16)}`);
      const x = signed(this.bank[a - PCM_WINDOW]);
      const t = pcmRung(x, this.page[v] - this.img.lutPage);
      this.voiceRing[v][at] = t;
      acc = v === 0 ? t : this.saturate ? sat(acc + t) : signed(acc + t);
      this.ptr[v] = (a + 1) & 0xffff;
    }
    return (acc + 128) & 0xff;
  }

  pieceGen(v, gen, last, mask) {
    const g = this.state[pcmOp(gen, v)];
    this.state[live(mask, v)] = g !== this.state[live(last, v)] ? 0xff : 0;
    this.state[live(last, v)] = g;
  }

  pieceApply(s, v) {
    if (!(this.state[live("APPLY_MASK", v)] | this.state[live("START_MASK", v)])) return;
    const end = this.get16(pcmOp("END", v)), wrap = this.get16(pcmOp("WRAP", v));
    this.put16(live("END", v), end);
    this.put16(live("WRAP", v), wrap);
    this.state[live("APPLY_MASK", v)] = 0;
    this.log.push({ slot: s, v, kind: this.state[live("START_MASK", v)] ? "start-apply" : "retarget", end, wrap });
  }

  pieceCompare(v) {
    this.state[live("PARK", v)] = this.ptr[v] >= this.get16(live("END", v)) ? 0xff : 0;
  }

  pieceWrap(v) {
    this.page[v] = this.state[pcmOp("LEVEL", v)];
    if (this.state[live("PARK", v)]) this.ptr[v] = this.get16(live("WRAP", v));
  }

  pieceStart(s, v) {
    if (!this.state[live("START_MASK", v)]) return;
    this.ptr[v] = this.get16(pcmOp("SRC", v));
    this.state[live("START_MASK", v)] = 0;
    this.log.push({ slot: s, v, kind: "start", src: this.ptr[v] });
  }
}

// ── The operator engine ───────────────────────────────────────────────────
// The operator image (drv/engine, the operator profile): the same voices and
// the same edge, but no DAC — a voice's byte goes through its level page to
// two TL registers, the held operators of one FM channel. A held operator
// puts out 255 × 2^(−TL/8), so a page gives the TL nearest the level wanted:
// pages 0..7 a voice on two operators (the positive reads the page at the
// byte, the negative at its complement; 0 silence, 7 − r the 6 dB rung r),
// pages 8..11 a voice on one (the sample on a bias of half the scale; 8 the
// bias alone, 11 − r the rung r with the bias where it is).
const OP_PAGES = 12, OP_PAIR_PAGES = 8;
/** The TL of an operator that is off. */
export const PCM_OP_TL_OFF = 127;
const opLevel = (tl) => 255 * 2 ** (-tl / 8);
const opTlNearest = (target) => {
  let best = PCM_OP_TL_OFF;
  for (let tl = 0; tl < PCM_OP_TL_OFF; tl++)
    if (Math.abs(opLevel(tl) - target) < Math.abs(opLevel(best) - target)) best = tl;
  return best;
};
/** The TL level page `page` (0..11) gives at index `b`, a signed byte. */
export function pcmOpTl(b, page) {
  const s = signed(b);
  if (page < OP_PAIR_PAGES) {
    if (page <= 0 || s <= 0) return PCM_OP_TL_OFF;
    return Math.min(PCM_OP_TL_OFF, opTlNearest((255 * s) / 128) + 8 * (OP_PAIR_PAGES - 1 - page));
  }
  if (page === OP_PAIR_PAGES) return opTlNearest(255 / 2);
  return opTlNearest(255 / 2 + (s / 128) * (255 / 2 - 1) * 2 ** -(OP_PAGES - 1 - page));
}
const OP_TL = new Uint8Array(OP_PAGES * 256);
for (let p = 0; p < OP_PAGES; p++) for (let b = 0; b < 256; b++) OP_TL[p * 256 + b] = pcmOpTl(b, p);

export class PcmOpsModel extends PcmEngineModel {
  constructor(image, bank) {
    super(image, bank);
    /** The two TLs each voice wrote in the last slot. */
    this.tl = Array.from({ length: image.voices }, () => [PCM_OP_TL_OFF, PCM_OP_TL_OFF]);
  }

  /**
   * One engine slot: the mix first — it is the output — then the edge pieces,
   * START with WRAP after the block's last mix. Returns `tl`.
   */
  slot(pair = null) {
    const img = this.img, s = this.slotIndex++;
    const B = img.blockSamples, b = (s + img.lead) % B, V = img.voices;
    for (let v = 0; v < V; v++) {
      const a = this.ptr[v];
      if (a < PCM_WINDOW) throw new Error(`voice ${v} reads Z80 RAM at $${a.toString(16)}`);
      const x = this.bank[a - PCM_WINDOW], at = (this.page[v] - img.lutPage) * 256;
      this.tl[v][0] = OP_TL[at + x];
      this.tl[v][1] = OP_TL[at + (x ^ 0xff)];
      this.ptr[v] = (a + 1) & 0xffff;
    }
    const [pSG, pEG, pAP] = img.lightAt;
    for (let v = 0; v < V; v++) {
      const p = (((b - img.voiceOffsets[v]) % B) + B) % B;
      if (p === pSG) this.pieceGen(v, "START", "LAST_START", "START_MASK");
      if (p === pEG) this.pieceGen(v, "RETARGET", "LAST_END", "APPLY_MASK");
      if (p === pAP) this.pieceApply(s, v);
      if (p === B - 2) this.pieceCompare(v);
      if (p === B - 1) { this.pieceWrap(v); this.pieceStart(s, v); }
    }
    if (pair && this.xp.has(s % img.lapSamples)) this.store(pair[0], pair[1]);
    return this.tl;
  }
}

// ── The engine driven by COMMANDS ─────────────────────────────────────────
// What a live player needs: the slot-format PCM commands (driver.md §6.3)
// applied the way the host converter would put them on the wire — the level
// page with the master folded in, the staged bytes, then the generation — but
// at once, not through the pair page (a block of delay is nothing to the ear),
// and one DAC byte out per engine sample. drv-player's live feed and the
// browser worklet both run this, so an IR preview and a driver preview are the
// same engine with the same bank.

export class PcmLiveEngine {
  constructor(image, bank) {
    this.model = image.multibank
      ? new MultibankModel({ actions: image.actions, cfg: { voices: image.voices, lead: image.lead } }, bank)
      : new PcmEngineModel(image, bank);
    this.img = image;
    this.masterShift = 0;
    this.shiftByte = new Array(image.voices).fill(0);
    this.started = new Array(image.voices).fill(false);
  }

  page(shiftByte) {
    return this.img.lutPage + (shiftByte >= 8 ? 0 : pcmPageOfShift(shiftByte + this.masterShift));
  }

  /** One command, as an array of bytes (START / VOL / RETARGET / MASTER). */
  apply(c) {
    const m = this.model, V = this.img.voices;
    const put16 = (name, vi, x) => { m.store(pcmOp(name, vi), x & 0xff); m.store(pcmOp(name, vi) + 1, (x >> 8) & 0xff); };
    const w = (k) => c[k] | (c[k + 1] << 8);
    const bump = (name, vi) => { const op = pcmOp(name, vi); m.store(op, (m.state[op] + 1) & 0xff); };
    if ((c[0] === PCM_START || c[0] === PCM_START_BANKED) && c[1] < V) {
      if (c[0] === PCM_START_BANKED && c[1] === 2 && w(9) > 127) throw new RangeError("PCM bank exceeds the 4 MiB aperture");
      this.started[c[1]] = true;
      this.shiftByte[c[1]] = c[2];
      m.store(pcmOp("LEVEL", c[1]), this.page(c[2]));
      put16("SRC", c[1], w(3)); put16("END", c[1], w(5)); put16("WRAP", c[1], w(7));
      if (c[0] === PCM_START_BANKED) { m.store(pcmBankOp(c[1]), c[9]); if (c[1] !== 2) m.store(pcmBankOp(c[1])+1, c[10]); }
      bump("START", c[1]);
    } else if (c[0] === PCM_RETARGET && c[1] < V) {
      put16("END", c[1], w(2)); put16("WRAP", c[1], w(4));
      bump("RETARGET", c[1]);
    } else if (c[0] === PCM_VOL && c[1] < V) {
      this.shiftByte[c[1]] = c[2];
      m.store(pcmOp("LEVEL", c[1]), this.page(c[2]));
    } else if (c[0] === PCM_MASTER) {
      this.masterShift = c[1];
      for (let vi = 0; vi < V; vi++)
        if (this.started[vi]) m.store(pcmOp("LEVEL", vi), this.page(this.shiftByte[vi]));
    }
  }

  /** The next DAC byte (biased, 0x80 = silence). */
  next() {
    return this.model.slot(null);
  }

  /** Each voice's term of the byte next() last returned (signed), for the
   * editor's oscilloscope. */
  get voiceOut() {
    return this.model.voiceOut;
  }
}

// ── The sample bank's directory (mmb.md §10) ──────────────────────────────
// {stamp, entries[id] = {hasRange, base, len, srcFrames, rangeStart, rangeEnd,
// loopStart, loopEnd, loopStartSet, loopEndSet}}: `base` is the blob's offset
// in the bank, so its window address is
// PCM_WINDOW + (base % PCM_BANK_SIZE), in bank bankBase + base / PCM_BANK_SIZE. A loop point the def did
// not set follows the range (…Set false).
export const SAMPLE_ENTRY_SIZE = 24;
/** Where entry `i` is in the directory. */
export const sampleEntryAt = (i) => 4 + i * SAMPLE_ENTRY_SIZE;
export const SAMPLE_FLAG = { range: 1 << 0, loopStart: 1 << 1, loopEnd: 1 << 2 };
export function parsePcmBank(bank) {
  const u16 = (o) => bank[o] | (bank[o + 1] << 8);
  const u32 = (o) => (bank[o] | (bank[o + 1] << 8) | (bank[o + 2] << 16) | (bank[o + 3] << 24)) >>> 0;
  const n = u16(0);
  const multibank = (u16(2) & 0x8000) !== 0;
  const blobBase = multibank ? PCM_BANK_SIZE : 4 + n * SAMPLE_ENTRY_SIZE;
  if (bank.length < 4 || n > 256 || 4 + n * SAMPLE_ENTRY_SIZE > bank.length)
    throw new RangeError("invalid PCM sample directory");
  if (multibank && ((bank.length % PCM_BANK_SIZE) || bank.length > PCM_IMAGE_MAX))
    throw new RangeError("banked PCM image must contain whole 32 KiB banks");
  const entries = [];
  for (let i = 0; i < n; i++) {
    const e = 4 + i * SAMPLE_ENTRY_SIZE;
    const flags = bank[e + 1];
    const base = blobBase + u32(e + 4), len = u32(e + 8);
    if (multibank && bank[e] !== i) throw new RangeError("invalid banked PCM entry id");
    if (multibank && (!len || len > PCM_BANK_DATA || (len % PCM_BLOCK) ||
        (base % PCM_BANK_SIZE) + len > PCM_BANK_DATA || base + len > bank.length))
      throw new RangeError("PCM blob crosses a bank or the image boundary");
    entries[bank[e]] = {
      hasRange: (flags & SAMPLE_FLAG.range) !== 0,
      base: blobBase + u32(e + 4),
      len: u32(e + 8),
      srcFrames: u32(e + 12),
      rangeStart: u16(e + 16),
      rangeEnd: u16(e + 18),
      loopStart: u16(e + 20),
      loopEnd: u16(e + 22),
      loopStartSet: (flags & SAMPLE_FLAG.loopStart) !== 0,
      loopEndSet: (flags & SAMPLE_FLAG.loopEnd) !== 0,
    };
  }
  return { stamp: u16(2) & 0x7fff, entries, multibank };
}

/**
 * A point (:pcm-* / :loop-*) as the wire holds it: the IR's seconds as a
 * byte offset into the playing blob — the engine plays one byte a sample, so
 * one multiply by the image's rate — held to the bank's data.
 */
export const pcmPointBytes = (sec, rateHz) =>
  Math.max(0, Math.min(PCM_BANK_DATA, Math.round(Number(sec ?? 0) * rateHz)));
