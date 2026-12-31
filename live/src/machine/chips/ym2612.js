// The YM2612 (OPN2): six FM channels, the sixth also the DAC the Mega
// Drive's PCM is mixed into.
import { opnFm, opnFmEncoder } from "./opn-fm.js";
import { dacMix } from "./dac-mix.js";

export const ym2612 = {
  chip: "ym2612",
  clock: 7670454, // NTSC: the 53.693175 MHz master / 7
  // The F-number formula's clock / 144, as the driver's pitch tables are
  // generated from it (rounded: 53,267 Hz).
  fnumRate: 53267,
  parts: [opnFm, dacMix],
  encoder: true, // ir-player writes its registers
  emulator: true, // Nuked-OPN2 plays them (synth-md.js)
  fmEncoder() {
    return opnFmEncoder(this.fnumRate, this.clock);
  },
  // The header's clock offset; the commands the worklet's ports 0 and 1
  // become; its DAC's bytes — the data block's type, the write that turns the
  // DAC on ($2B), the command that seeks the block and the one that plays a
  // byte and waits n samples (0x80 + n).
  vgm: { clock: 0x2c, ports: { 0: { cmd: 0x52, addr: true }, 1: { cmd: 0x53, addr: true } },
    dac: { block: 0x00, on: { port: 0, addr: 0x2b, data: 0x80 }, seek: 0xe0, byte: 0x80 } },
};
