// Arithmetic model of the generated block renderer, shared by live playback
// and the instruction gate. Timing actions come from the generated image.
import { pcmOp, pcmBankOp, pcmRung, PCM_OP_PORT, PCM_OP_LIMIT, PCM_BANKED_LUT_PAGE,
  PCM_WINDOW, PCM_BANK_SIZE, PCM_SILENCE_ADDR } from "./pcm-layout.js";

export class MultibankModel {
  constructor(gen, rom) {
    this.gen = gen;
    this.rom = rom;
    this.state = new Uint8Array(PCM_OP_LIMIT);
    this.voices = Array.from({ length: gen.cfg.voices }, () => ({ ptr: PCM_SILENCE_ADDR, bank: 0,
      end: 0, wrap: PCM_SILENCE_ADDR, startGen: 0, endGen: 0, start: false, apply: false, park: false, page: 0, out: 0 }));
    this.ring = new Uint8Array(256).fill(128);
    // Each voice's term beside the ring byte, for the editor's oscilloscope
    // (as PcmEngineModel's); the DAC byte is unchanged by it.
    this.voiceRing = Array.from({ length: gen.cfg.voices }, () => new Int8Array(256));
    this.voiceOut = new Int8Array(gen.cfg.voices);
    if (!Number.isInteger(gen.cfg.lead)) throw new Error("banked model needs the image's lead");
    this.target = gen.cfg.lead;
    this.log = [];
    this.slotIndex = 0;
  }
  store(op, value) { if (op < PCM_OP_LIMIT && op !== PCM_OP_PORT) this.state[op] = value; }
  word(at) { return this.state[at] | this.state[at + 1] << 8; }
  slot(pair) {
    const s = this.slotIndex++;
    const output = this.ring[s & 255];
    for (let k = 0; k < this.voiceRing.length; k++) this.voiceOut[k] = this.voiceRing[k][s & 255];
    for (const a of this.gen.actions[s % this.gen.actions.length]) {
      const v = this.voices[a.v], k = a.v;
      switch (a.kind) {
        case "genStart": {
          const g = this.state[pcmOp("START", k)];
          v.start = v.startGen !== g; v.startGen = g;
          break;
        }
        case "genEnd": {
          const g = this.state[pcmOp("RETARGET", k)];
          v.apply = v.endGen !== g; v.endGen = g;
          break;
        }
        case "apply":
          if (v.start || v.apply) {
            v.end = this.word(pcmOp("END", k)); v.wrap = this.word(pcmOp("WRAP", k));
            if (!v.start) this.log.push({ kind: "retarget", v: k, end: v.end, wrap: v.wrap, slot: s });
          }
          break;
        case "start":
          if (v.start) {
            v.ptr = this.word(pcmOp("SRC", k)); v.bank = (k === 2 ? this.state[pcmBankOp(k)] : this.word(pcmBankOp(k)));
            this.log.push({ kind: "start", v: k, src: v.ptr, bank: v.bank, end: v.end, wrap: v.wrap, slot: s });
          }
          break;
        case "level": v.page = this.state[pcmOp("LEVEL", k)] - PCM_BANKED_LUT_PAGE; break;
        case "begin": v.out = this.target; break;
        case "compare": v.park = v.ptr >= v.end; break;
        case "wrap":
          if (v.park) v.ptr = v.wrap;
          if (k === this.gen.cfg.voices - 1) this.target = v.out;
          break;
        case "mix":
          for (let n = 0; n < a.n; n++) {
            const raw = this.rom[v.bank * PCM_BANK_SIZE + v.ptr - PCM_WINDOW] ?? 255;
            const sample = (raw << 24) >> 24;
            const term = pcmRung(sample, v.page);
            this.voiceRing[k][v.out] = term;
            const sum = term + (k ? this.ring[v.out] - 128 : 0);
            this.ring[v.out] = Math.max(-128, Math.min(127, sum)) + 128;
            v.ptr = (v.ptr + 1) & 65535; v.out = (v.out + 1) & 255;
          }
          break;
        default: throw new Error(`unknown model action ${a.kind}`);
      }
    }
    if (pair) this.store(pair[0], pair[1]);
    return output;
  }
}

