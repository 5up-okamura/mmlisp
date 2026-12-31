// The synth cores (synth-*.js; their contract is synth-md.js's header), by
// target name: the worklet plays a score's writes on its target's, and the
// WAV export renders through the same one. A machine's synth is registered
// here, once.
import { DEFAULT_TARGET } from "../machine/targets.js";
import { MegaDriveSynth, SCOPE_CHANNELS } from "./synth-md.js";
import { Pc88Synth, SCOPE_LANES as PC88_SCOPE_LANES } from "./synth-pc88.js";
import { X68kSynth, SCOPE_LANES as X68K_SCOPE_LANES } from "./synth-x68k.js";
import { MsxSynth, SCOPE_LANES as MSX_SCOPE_LANES } from "./synth-msx.js";
import { PceSynth, SCOPE_LANES as PCE_SCOPE_LANES } from "./synth-pce.js";
import { FcSynth, SCOPE_LANES as FC_SCOPE_LANES } from "./synth-fc.js";
import { GbSynth, SCOPE_LANES as GB_SCOPE_LANES } from "./synth-gb.js";
import { MidiSynth } from "./synth-midi.js";

export const SYNTHS = { md: MegaDriveSynth, pc88: Pc88Synth, x68k: X68kSynth, msx: MsxSynth, pce: PceSynth, fc: FcSynth, gb: GbSynth, midi: MidiSynth };

/** The synth for `name` (a target's; the default target's when it names none). */
export function synthFor(name = DEFAULT_TARGET) {
  if (!SYNTHS[name]) throw new Error(`no synth for :target ${name}`);
  return SYNTHS[name];
}
export { DEFAULT_TARGET };

// The most scope lanes a synth posts.
export const SCOPE_MAX = Math.max(SCOPE_CHANNELS, PC88_SCOPE_LANES, X68K_SCOPE_LANES, MSX_SCOPE_LANES, PCE_SCOPE_LANES, FC_SCOPE_LANES, GB_SCOPE_LANES);
