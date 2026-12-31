// ---------------------------------------------------------------------------
// Target profiles: what one machine's sound hardware is, for the toolchain.
//
// Three layers (docs/language.md §19):
//   parts   chips/parts.js — one kind of sound and the language it brings:
//           its words, its :mode symbols, its rules
//   chips   chips/ym2612.js … — a clock, the parts, the encoders, the VGM
//           header block
//   targets targets/md.js … — the chips, the channel table (score name →
//           chip, part, physical voice), and the readings of another
//           machine's words
//
// The compiler asks a target three things: what part a channel is, whether
// a word is the machine's, and what the parts' rules say. The Mega Drive
// (`md`) is the default and the only target with a driver of its own
// (MMLispDRV); the others are delivered as VGM (docs/roadmap.md).
// ---------------------------------------------------------------------------

import md from "./targets/md.js";
import pc88 from "./targets/pc88.js";
import x68k from "./targets/x68k.js";
import msx from "./targets/msx.js";
import pce from "./targets/pce.js";
import fc from "./targets/fc.js";
import gb from "./targets/gb.js";
import midi from "./targets/midi.js";
import { opllRomVoices } from "./chips/ym2413.js";

const SCOPE_BASE = { fm: 0, tone: 6, noise: 6, sample: 10, wave: 10, midi: 0 };

function profile(def) {
  // A register write names its chip by the worklet's port (chips/ `vgm.ports`:
  // the YM's 0 and 1, the SN76489's 2 …): two chips of one target on one port
  // would play each other's writes.
  const portOwner = new Map();
  for (const chip of Object.values(def.chips))
    for (const port of Object.keys(chip.vgm?.ports ?? {})) {
      if (portOwner.has(port))
        throw new Error(`targets/${def.name}: the ${portOwner.get(port)} and the ${chip.chip} both write port ${port}`);
      portOwner.set(port, chip.chip);
    }
  const heads = Object.keys(def.channels);
  const parts = [...new Set(heads.map((h) => def.channels[h].part))];
  return {
    ...def,
    // Whose the machine's sound is: "chips", its own (Live's worklet, the
    // WAV, the VGM), or "midi", a MIDI output's — a port, or the GM SoundFont
    // in the page, which its WAV renders on; no VGM, no video, no voices or
    // samples of its own to import.
    sound: def.sound ?? "chips",
    channelNames: heads,
    parts,
    // How far the toolchain has the target: every chip encoded (the register
    // log, the VGM), every chip emulated (Play, the WAV).
    encodes: Object.values(def.chips).every((c) => c.encoder),
    plays: Object.values(def.chips).every((c) => c.encoder && c.emulator),
    partOf: (head) => def.channels[head]?.part ?? null,
    chipOf: (head) => def.chips[def.channels[head]?.chip] ?? null,
    headsOf: (partName) => heads.filter((h) => def.channels[h].part.name === partName),
    // A chip's channels, in the table's order (an importer's channel n of it).
    headsOfChip: (chip) => heads.filter((h) => def.channels[h].chip === chip),
    headsOfKind: (kind) => heads.filter((h) => def.channels[h].part.kind === kind),
    hasPart: (partName) => parts.some((p) => p.name === partName),
    /** The physical voice `head` plays on, as a key two heads can be compared by. */
    voiceKey(head) {
      const c = def.channels[head];
      return c ? `${c.chip}:${c.part.unit ?? c.part.name}:${c.voice}` : null;
    },
    // What a conversion may fill on it (targets/*.js `options`: a
    // cartridge, a board, a driver's voices), each with the channels it adds.
    options: (def.options ?? []).map((o) => ({ ...o, heads: o.heads ?? heads.filter((h) => def.channels[h].chip === o.chip) })),
    /** Whether the machine has `word`: a channel of it takes it. */
    hasWord(word) {
      return heads.some((h) => this.channelHas(h, word));
    },
    /**
     * Whether channel `head` takes `word`: its part's (a song word too), or
     * its entry's own (`words`: fm3-csm's :csm-rate). `:mode` (NOISE_MODE)
     * is a channel's with modes, its entry's or its part's, or a sample
     * part's (shot / loop / gate).
     */
    channelHas(head, word) {
      const c = def.channels[head];
      if (!c) return false;
      if (word === "NOISE_MODE") return c.part.kind === "sample" || Object.keys(c.modes ?? c.part.modes ?? {}).length > 0;
      return !!(c.part.words(word) || c.part.songWords?.(word) || c.words?.includes(word));
    },
    /**
     * The oscilloscope lane `head` sounds on, in the synths' layout
     * (synth-*.js SCOPE_LANES): FM channel n at n, the PSG's channel n at
     * 6 + n, sample voice n (or wave channel n) at 10 + n — or the channel table's `scope` where
     * a synth puts it elsewhere. A part of several sounds (the ROM rhythm)
     * has its first sound's lane, the rest after it.
     */
    scopeLane(head) {
      const c = def.channels[head];
      if (!c) return null;
      return c.scope ?? SCOPE_BASE[c.part.kind] + c.voice;
    },
    /** The chip of the first part of `kind` (fm, tone, noise, sample), or null. */
    chipForKind(kind) {
      const head = heads.find((h) => def.channels[h].part.kind === kind);
      return head ? def.chips[def.channels[head].chip] : null;
    },
    /** The chip whose part `partName` is, or null: its clock and encoders. */
    chipFor(partName) {
      const head = heads.find((h) => def.channels[h].part.name === partName);
      return head ? def.chips[def.channels[head].chip] : null;
    },
  };
}

const DEFS = { md, pc88, x68k, msx, pce, fc, gb, midi };
export const TARGETS = Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, profile(d)]));
export const DEFAULT_TARGET = "md";
// The melodic kinds of part: a track of one can be written on a channel of
// any (a conversion, a snippet on another machine).
export const MELODIC_KINDS = ["fm", "tone", "wave"];
/** The machines a score can be converted between: every one of chips (General MIDI's is its own road). */
export const PORT_TARGETS = Object.keys(TARGETS).filter((t) => TARGETS[t].sound === "chips");

/**
 * `name`'s machine as a conversion fills it: its channels less those of the
 * options turned off (`chosen`: key → on; an option not given its `on`) —
 * a profile of its own, every channel left one a conversion may place a
 * part on. The machine itself when nothing is off.
 */
const configuredCache = new Map();
export function configuredTarget(name, chosen = {}) {
  const t = TARGETS[name];
  if (!t) return null;
  const off = new Set(t.options.filter((o) => !(chosen[o.key] ?? o.on)).flatMap((o) => o.heads));
  if (!off.size) return t;
  const key = `${name}:${[...off].join(",")}`;
  if (!configuredCache.has(key)) {
    const def = DEFS[name];
    configuredCache.set(key, profile({ ...def, channels: Object.fromEntries(Object.entries(def.channels).filter(([h]) => !off.has(h))) }));
  }
  return configuredCache.get(key);
}

/** Why `target` cannot `play` or `encode` yet, or null when it can. */
export function notYet(target, what) {
  if (what === "play" ? target.plays : target.encodes) return null;
  const missing = Object.values(target.chips)
    .filter((c) => !c.encoder || (what === "play" && !c.emulator))
    .map((c) => `the ${c.chip.toUpperCase()}'s ${c.encoder ? "emulator" : "register encoder"}`);
  return `the ${target.system} (:target ${target.name}) compiles, but ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not built yet`;
}

// The tone lanes: the IR player's (and the page's) channels with a pitch
// and a level and nothing else to them — the PSG's three tones at 0-2, its
// noise at 3 (the SSG's is a tone channel's mixer, the encoder's to map),
// the wave channels from 4 — or where the part puts its channel
// (`toneLane`: the PC Engine's two pitched noises, after its waves).
const TONE_LANE_BASE = { tone: 0, noise: 3, wave: 4 };

/** The tone lane of a channel table entry, or null for a part with none (FM, a sample). */
export function toneLaneOf(c) {
  if (c?.part.toneLane) return c.part.toneLane(c);
  const base = TONE_LANE_BASE[c?.part.kind];
  return base == null ? null : c.part.kind === "noise" ? base : base + c.voice;
}

/**
 * The profile for `name` (a score's `:target`), or the Mega Drive's; with
 * `machine` (its `options`, key → on), as a conversion or an import fills
 * it (configuredTarget).
 */
export function targetProfile(name, machine = null) {
  const t = TARGETS[name ?? DEFAULT_TARGET] ?? TARGETS[DEFAULT_TARGET];
  return machine ? configuredTarget(t.name, machine) : t;
}

// What a machine offers, for whatever lists names (the completion, the Library,
// the MCP server). The parts decide, so a new target needs nothing here.

/**
 * The names a score on `target` can use with no def and no import, as the
 * compiler resolves them: its FM part's init-fm and ROM voices, a rhythm kit's
 * roles. { name, kind: 'voice' | 'sample', builtin, from, about }; a ROM voice read
 * off the OPLL by a chip with no ROM of its own is from 'ROM 4-op'.
 */
export function builtinNames(target) {
  const fm = target.parts.find((p) => p.kind === "fm");
  const voices = !fm ? [] : [
    { name: "init-fm", kind: "voice", builtin: true, from: "built-in", about: "The blank voice: a sine" },
    ...[...opllRomVoices(fm).keys()].map((name) => ({ name, kind: "voice", builtin: true, from: fm.rom ? "ROM" : "ROM 4-op", about: `${fm.rom ? fm.label : "The OPLL"}'s ROM voice` })),
  ];
  // A MIDI channel's instruments, by name (chips/midi.js programNames).
  const programs = target.parts.filter((p) => p.programNames).flatMap((p) => p.programNames.map((name) =>
    ({ name, kind: "voice", builtin: true, from: "GM", about: `GM program ${p.programOf(name)}` })));
  const kit = target.parts.filter((p) => p.kit).flatMap((p) =>
    Object.entries(p.kit).map(([name, sound]) => ({ name, kind: "sample", builtin: true, from: "ROM", about: `${p.label}: ${sound.toUpperCase()}` })));
  return [...voices, ...programs, ...kit];
}

/**
 * What a preset's `kind` ('fm', 'pcm', 'wave') is short of on `target`, as a
 * mark to show beside it, or null: it is offered all the same, and plays what
 * it can (language.md §19).
 */
export function assetMark(target, kind) {
  const has = (test) => target.parts.some(test);
  if (kind === "fm") return !has((p) => p.kind === "fm") ? "no FM" : target.hasWord("FM_ALG") ? null : "4-op";
  if (kind === "pcm") return has((p) => p.kind === "sample" && !p.kit) ? null : "no PCM";
  if (kind === "wave") return has((p) => p.kind === "wave") ? null : "no wave";
  return null;
}

/** The targets (their names) that have every one of `heads`, channel names. */
export function targetsWith(heads) {
  return Object.entries(TARGETS).filter(([, t]) => heads.every((h) => t.channelNames.includes(h))).map(([name]) => name);
}

// Every part some target has: a word one of them claims is a target's own,
// and a target without it does not have the word.
const ALL_PARTS = [...new Set(Object.values(TARGETS).flatMap((t) => t.parts))];

/**
 * Who takes `word` on `target`, else on any target: the parts every channel
 * of which takes it, by label, and the channels that take it alone (fm8's
 * :mode, fm3-csm's :csm-rate); null when no channel does — the portable
 * core's, every channel's.
 */
const ownersCache = new Map();
export function wordOwners(word, target = null) {
  if (!target && ownersCache.has(word)) return ownersCache.get(word);
  const labels = new Set(), heads = new Set();
  for (const t of target ? [target] : Object.values(TARGETS))
    for (const h of t.channelNames) {
      if (!t.channelHas(h, word)) continue;
      const p = t.partOf(h);
      if (t.headsOf(p.name).every((x) => t.channelHas(x, word))) labels.add(p.label);
      else heads.add(h);
    }
  const owners = labels.size || heads.size ? { labels: [...labels], heads: [...heads] } : null;
  if (!target) ownersCache.set(word, owners);
  return owners;
}

/** The parts that claim `word`, or [] when it is the portable core's. */
export function partsWithWord(word) {
  return ALL_PARTS.filter((p) => p.words(word) || p.songWords?.(word));
}

/** How many tone lanes the most of any target has: the PSG's four at least. */
export const TONE_LANES = Math.max(4, ...Object.values(TARGETS).flatMap((t) =>
  Object.values(t.channels).map((c) => (toneLaneOf(c) ?? -1) + 1)));

/** Every channel name some target has. */
export const ALL_CHANNEL_NAMES = new Set(Object.values(TARGETS).flatMap((t) => t.channelNames));

/** What a diagnostic calls the parts that read a def-score `key`. */
export function partsWithSetting(key) {
  return [...new Set(ALL_PARTS.filter((p) => p.settings?.includes(key)).map((p) => p.label))].join(" / ");
}
