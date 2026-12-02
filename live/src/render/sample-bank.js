// A score's samples baked for its machine, as its sample part bakes them
// (chips/parts.js `bank`). Live's play and exports and the MCP server's render
// all bake here, so a machine plays its samples the same through each:
//   "adpcm"  the YM2608's ADPCM-B RAM image (chips/adpcm-b.js)
//   "pcm8"   the X68000's PCM8 voices, mixed into the MSM6258 (chips/msm6258.js)
//   "frames" frames the player writes as the chip's own registers (the PC
//            Engine's DDA, the 2A03's DMC), baked as PCM8's are
//   "mmb"    the Mega Drive's soft-mix bank, as an .mmb ships it
import { bakeAdpcmB } from "../machine/chips/adpcm-b.js";
import { bakePcm8 } from "../machine/chips/msm6258.js";
import { encodeMmb, collectPcmUsage } from "../driver/export-mmb.js";

/**
 * The samples `ir` plays that are read from a file, as [{ def, path }] — what
 * a host reads and decodes for the bake. Only what the score plays: importing
 * a kit declares every sample in it, and every bake leaves the unplayed ones
 * out. `played` narrows it further (one sample tried alone).
 */
export function playedSampleFiles(ir, played = collectPcmUsage(ir)) {
  return (ir?.metadata?.samples ?? [])
    .filter((def) => def?.name && played.has(def.name) && (def.resolvedFile || def.file))
    .map((def) => ({ def, path: def.resolvedFile || def.file }));
}

/**
 * One def's sample off its decoded file ({ data, sampleRate }), as the bake
 * takes it: { data, baseRate }, or null for an empty one. A def may slice one
 * file into many samples (`:offset` / `:frames`, in the file's frames) — how
 * an imported instrument bank becomes many defs off one wav; the loop points
 * are the bake's, off the IR. A slice is a copy, never a view: a view posted
 * to the worklet would ship the whole bank once per def. `warn(message)`
 * hears of a slice the file does not hold.
 */
export function sliceSample(decoded, def, warn = () => {}) {
  const total = decoded.data.length;
  const offset = Number.isFinite(def.offset) ? Math.max(0, def.offset) : 0;
  const want = Number.isFinite(def.frames) ? Math.max(0, def.frames) : total - offset;
  const baseRate = Number(def.rate) || decoded.sampleRate;
  if (offset === 0 && want >= total) return { data: decoded.data, baseRate }; // the whole file
  if (want === 0) return null;
  // A slice past the file's end most often means the wav is not the one the
  // defs were written for (an older bank of the same name).
  const of = `${def.file ?? "its file"} (${total} frames)`;
  const ask = "is that wav the one this score was written for?";
  if (offset >= total) {
    warn(`sample "${def.name}": :offset ${offset} is past the end of ${of} — silent; ${ask}`);
    return null;
  }
  if (offset + want > total)
    warn(`sample "${def.name}": :offset ${offset} + :frames ${want} exceeds ${of} — clamped to ${total - offset}; ${ask}`);
  return { data: decoded.data.slice(offset, Math.min(total, offset + want)), baseRate };
}

/** How the machine bakes its samples, or null for one with no sample bank. */
export function sampleBankKind(target) {
  return target.parts.find((p) => p.bank)?.bank ?? null;
}

/** Whether `ir` has samples to bake: the Mega Drive's bank only with :pcm-voices. */
export function hasSampleBank(ir, target) {
  const kind = sampleBankKind(target);
  return kind !== null && (kind !== "mmb" || (ir.metadata?.pcmVoices ?? 0) > 0);
}

/**
 * Bake `ir`'s samples from their decoded files (`blobs`: { name: { data,
 * baseRate } }). Returns { kind, bake, pcm, warnings }: `bake` the kind's own
 * result (what the IR player and the worklet take), `pcm` the bundle the WAV
 * and VGM exports take ({ adpcm } | { pcm8 } | { frames } | { bank, entryIds,
 * pcmVoices, frameHz }), null when nothing sounds.
 */
export function bakeSampleBank(ir, blobs, target) {
  const kind = sampleBankKind(target);
  if (kind === "adpcm") {
    const bake = bakeAdpcmB(ir, blobs, target);
    return { kind, bake, pcm: bake.image.length ? { adpcm: bake } : null, warnings: bake.warnings };
  }
  if (kind === "pcm8" || kind === "frames") {
    const bake = bakePcm8(ir, blobs);
    return { kind, bake, pcm: Object.keys(bake.entries).length ? { [kind]: bake } : null, warnings: bake.warnings };
  }
  const pcmVoices = ir.metadata?.pcmVoices ?? 0;
  if (kind !== "mmb" || !pcmVoices || !blobs) return { kind, bake: null, pcm: null, warnings: [] };
  const { sampleBank, pcmEntryIds } = encodeMmb(ir, { samples: blobs, dedup: false }); // the bank only
  const frameHz = ir.metadata?.frameHz ?? 60;
  const pcm = sampleBank ? { bank: sampleBank, entryIds: pcmEntryIds ?? {}, pcmVoices, frameHz } : null;
  return { kind, bake: pcm, pcm, warnings: [] };
}
