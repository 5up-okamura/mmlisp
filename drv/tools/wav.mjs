// WAV loading for the node toolchain: the file decoded to mono float (-1..1)
// at its own rate, the form the bank builder takes (export-mmb.js): it runs
// the def's `:fx` chain, bakes each note and quantizes to 8-bit once. The
// decoder is the browser's too (live/src/audio/wav-decode.js), so both build the
// same bank.
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeWav } from "../../live/src/audio/wav-decode.js";
import { bakeSampleBank, sampleBankKind, playedSampleFiles, sliceSample } from "../../live/src/render/sample-bank.js";

// Returns { data: Float32Array (mono, -1..1), sampleRate }.
export function loadWav(path) {
  try {
    return decodeWav(readFileSync(path));
  } catch (e) {
    throw new Error(`${path}: ${e.message}`);
  }
}

// One decode per file, shared by every def that slices it: an imported
// instrument bank is one WAV that a dozen defs cut up, and re-reading it per
// def is both slow and pointless.
const wavCache = new Map();
// A sample of a file imported from the repository root (`presets/…`,
// language.md §9.2) resolves relative to it, not to the working directory.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
function loadWavCached(path) {
  let wav = wavCache.get(path);
  if (!wav) {
    const rooted = !existsSync(path) && !isAbsolute(path) ? resolve(REPO_ROOT, path) : null;
    wav = loadWav(rooted && existsSync(rooted) ? rooted : path);
    wavCache.set(path, wav);
  }
  return wav;
}

// The samples `ir` plays, read and cut as the bake takes them (sample-bank.js:
// playedSampleFiles, sliceSample) — encodeMmb's `opts.samples`, bakeSampleBank's
// blobs. `diagnostics`, when given, collects {severity, message} the caller
// prints. A file that cannot be read stops a build; with `skipUnreadable` it
// is a warning and the rest are read (a render says what it left out).
export function loadSamplesForIr(ir, diagnostics = null, { skipUnreadable = false } = {}) {
  const warn = (message) => {
    if (diagnostics) diagnostics.push({ severity: "warning", message });
    else console.warn(`wav: ${message}`);
  };
  const samples = {};
  for (const { def, path } of playedSampleFiles(ir)) {
    let wav;
    try {
      wav = loadWavCached(path);
    } catch (e) {
      if (!skipUnreadable) throw e;
      warn(`sample "${def.name}" was not read: ${e.message}`);
      continue;
    }
    const blob = sliceSample(wav, def, warn);
    if (blob) samples[def.name] = blob;
  }
  return samples;
}

/**
 * The sample images a VGM target's chips play from, baked as Live does for
 * Play and File > Export > VGM (live/src/render/sample-bank.js): the YM2608's
 * ADPCM-B RAM (`adpcm`), or the samples as frames (`frames`: PCM8's, the PC
 * Engine's DDA, the 2A03's DMC). Each null where the target has no such part
 * or the score names no sample file.
 */
export function bakedChipSamples(ir, target) {
  const kind = sampleBankKind(target);
  if (!(ir.metadata?.samples ?? []).some((s) => s.file) || !kind || kind === "mmb") return { adpcm: null, frames: null };
  const { bake } = bakeSampleBank(ir, loadSamplesForIr(ir), target);
  return kind === "adpcm" ? { adpcm: bake, frames: null } : { adpcm: null, frames: bake };
}
