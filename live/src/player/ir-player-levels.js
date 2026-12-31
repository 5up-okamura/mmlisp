// A voice's level (_lv: vel, the fader, a note's :vel / :vol macros, the
// panel's hand) composed where it is written; its pitch (_pt: the note, its
// :pitch offset, a note's :pitch / :semi macros); and a track's note — its
// gate, its close, its :keyon retriggers — one path for every voice.
//
// A part of IRPlayer (ir-player.js), its methods mixed into the class there:
// `this` is the player.
import { clampForTarget, isSongWord } from "../ir/words.js";
import { pitchToMidi } from "../ir/pitch.js";
import { VOL_UNITY, VEL_FINE } from "../ir/levels.js";
import { KEYON, MACRO, LFO_TARGETS, LFO_WORDS, WORD_MACROS } from "./ir-player-shared.js";

// ---- a voice's kind ----
// Every voice's site names its kind ("fm:0", "fm3op:1", "tone:2",
// "voice:adpcm", "strk:4", "pcm:0", "mtrk:3"); what its level, pitch, pan
// and silence are on its chip is its kind's, here, one entry a kind — a
// kind's whole surface in one place (IRPlayer._onVoice). Each takes the
// player, the site's number and its name (`at`), and its own arguments.
//   level(when, why)    the level written again (_lvWrite: why "liveVel" /
//                       "liveVol" a macro's step, "fader", "hand")
//   pitch(when, now)    the pitch sounding written ({ note, cents }, _ptWrite)
//   pan / setPan(v, t)  its pan -1..1 read and written (_panOf, _setPan)
//   silence(when)       silenced (_silence: a mute, a muted track's note)
//   fader(strip)        where a strip on it reads the score's fader (_volOf),
//                       its own site when absent
//   snapSite            the site whose :snap mask it snaps on, where not its
//                       own (_snap)
//   volFit(v)           its fader as it holds one, where not any value 0..31
//   panUnits            its pan's steps a side, where a sweep counts them
const step = (why) => why === "liveVel" || why === "liveVol";
const chipWrite = (p, when) => (writes) => { for (const [port, a, d] of writes) p._write(port, a, d, when); };
export const VOICE_KINDS = {
  // An FM channel: its carriers' TL; its F-number; its $B4; its key off
  // (under CSM Timer A keys CH3: none). Channel 3 in its special mode is its
  // operators' (fm3op).
  fm: {
    level: (p, n, at, when) => (n === 2 && p._fm3Ops ? p._recomposeFm3Ops(when) : p._writeFmLevel(n, when)),
    pitch: (p, n, at, when, { note, cents }) => p._writeFmNote(n, note, cents, when),
    pan: (p, n) => p._chRegs[n]?.pan ?? 0,
    setPan: (p, n, at, pan, when) => { p._chRegs[n].pan = pan; p._writes(p._fmEnc.pan(n, p._chRegs[n]), when); },
    silence: (p, n, at, when) => { if (!p._csmKeysCh3(n)) p._fmKey(n, 0, when); },
  },
  // An fm3 operator (driver.md §13.4): its own TL (the panel's hand only in
  // the special mode); its own F-number; its key off, its key-ons waiting
  // dropped — under CSM its level (TL 127 until its next note).
  fm3op: {
    level: (p, n, at, when, why) => { if (why !== "hand" || p._fm3Ops) p._writeFm3OpTl(n, when); },
    pitch: (p, n, at, when, { note, cents }) => p._writeFm3OpPitch(n, note, cents, when),
    snapSite: "fm:2", // its :snap mask is CH3's
    silence: (p, n, at, when) => {
      const bit = 0x10 << (n - 1);
      if (p._reg27 & 0x80) p._fm3CsmRelease(bit, when);
      else if (p._fm3Mask & bit) p._fm3KeysOff(bit, when);
    },
  },
  // A tone lane: its attenuation — a fader or the panel moves a keyed lane's
  // only (an idle one's would drone a tone; its next note composes from it;
  // the panel's, while a run plays, where the sent writes end: a run knows a
  // lane keyed at its cursor, not at the chip's now; stopped, the keys'
  // lane is live); its period; its own pan (the PC Engine's $05, the Game
  // Boy's NR51); its attenuation off, the lane no longer keyed.
  tone: {
    level: (p, n, at, when, why) => {
      if (why === "hand" && p._playing && !p._lv(`tone:${at}`).key && !(when != null && when >= p._writeCursor - 1e-9)) return;
      if (!step(why) && !p._toneKeyed(n, when)) return;
      p._toneRecompose(n, when);
    },
    pitch: (p, n, at, when, { note, cents }) => p._toneSetPitch(n, note, cents, when),
    pan: (p, n) => p._tonePan[n] ?? 0,
    setPan: (p, n, at, pan, when) => { p._tonePan[n] = pan; p._psgWrites(p._lane(n, (e, ch) => e.pan?.(ch, pan, when) ?? []), when); },
    panUnits: 15, // fifteenths of a side, as its driver steps it
    silence: (p, n, at, when) => {
      p._toneKeyedUntil[n] = Math.min(p._toneKeyedUntil[n], when);
      p._toneSetAtt(n, p._toneOff(n), when);
    },
  },
  // A chip's sample voice (`at` its name: "adpcm", a rhythm sound, "pcm8-0",
  // "dda-0", "dpcm"): its sounding hit's level and pitch (_chipPcmWrite),
  // and its silence — each as its part does it (SAMPLE_VOICES).
  voice: {
    level: (p, n, at, when, why) => p._chipPcmWrite(at, when ?? p._audioContext?.currentTime ?? 0, why === "hand"),
    fader: (p, n, at, strip) => `strk:${strip.tracks[0]}`, // its track's
    pitch: (p, n, at, when) => p._chipPcmWrite(at, when),
    silence: (p, n, at, when) => {
      const h = p._chipPcm?.owner.get(at);
      h?.ops.silence?.(p, h, chipWrite(p, when), when);
    },
  },
  // A sample track (its number): its fader, its pitch and its pan, which the
  // hits it sounds on the chips' voices key on with and follow while they
  // sound.
  strk: {
    level: (p, n, at, when) => { for (const [voice, h] of p._chipPcm?.owner ?? []) if (h.ti === n) p._chipPcmWrite(voice, when); },
    pitch: (p, n, at, when, { cents }) => { for (const [voice, h] of p._chipPcm?.owner ?? []) if (h.ti === n) p._ptOffset(`voice:${voice}`, cents, when); },
    pan: (p, n) => p._trackPans?.get(n) ?? 0,
    setPan: (p, n, at, pan, when) => {
      (p._trackPans ??= new Map()).set(n, pan);
      for (const h of p._chipPcm?.owner.values() ?? []) {
        if (h.ti !== n || when >= h.end || !h.ops.pan) continue;
        const writes = h.ops.pan(p, h, pan, when), key = JSON.stringify(writes);
        if (key !== h.panWrites) chipWrite(p, when)(writes);
        h.panWrites = key;
      }
    },
  },
  // A Mega Drive PCM voice: the driver's voice model composes its level and
  // takes each term itself; the DAC mix has no key — it is released.
  pcm: {
    level: (p, n, at, when, why) => {
      if (step(why)) p._pcmLevelStep(n, why === "liveVel" ? "vel" : "vol", p._lv(`pcm:${at}`)[why], when);
      else p._pcmEv(when ?? 0, { kind: "vol", voice: n, value: p._lv(`pcm:${at}`).vol });
    },
    silence: (p, n, at, when) => p._pcmEv(when, { kind: "off", voice: n }),
    volFit: Math.round, // the model's integer
  },
  // A MIDI channel: its sound is the output's, which plays the plan; the
  // level here is the panel's reading — the strip's hand is the output's
  // ("midi:<channel>", midi-output.js reads it), its score the channel's.
  mtrk: {},
  midi: { fader: (p, n, at, strip) => `mtrk:${strip.tracks[0]}` },
};

export const levelMethods = {
  // `op` of the voice at `site` (VOICE_KINDS), with its arguments.
  _onVoice(site, op, ...args) {
    const at = site.slice(site.indexOf(":") + 1);
    return this._voiceKind(site)?.[op]?.(this, Number(at), at, ...args);
  },
  // The kind of voice at `site`.
  _voiceKind(site) {
    return VOICE_KINDS[site.slice(0, site.indexOf(":"))];
  },

  // ---- a voice's level ----
  // One model for every voice whose level the player composes — an FM
  // channel ("fm:0"), an fm3 operator ("fm3op:1"), a tone lane ("tone:0") —
  // kept by the site its strip's :vol names (_volSites):
  //
  //   vel, vol          the score's: its note's velocity, its fader
  //   liveVel, liveVol  its note's :vel / :vol macro, where one has stepped
  //   note, ends        the note sounding, and when its macros' levels end
  //   key               a key of Live's holding the voice: { vel }
  //   hand              the panel's hand on its :vol: { v, held, tracks, sites }
  //
  // The level is composed from what these are, each time one moves — a
  // note's key-on, a macro's step, a :vol or :master write, a sweep's step,
  // the panel, a key — as the driver re-composes a keyed channel (driver.md
  // §7); only where the result is written differs by kind (_lvWrite). A
  // chip's sample voice ("voice:adpcm", "voice:pcm8-0", a rhythm sound's) is
  // one too, its fader the track's (_sampleLevel); a Mega Drive PCM voice
  // ("pcm:0") is composed in the driver's own voice model, which its note's
  // levels are sent to; a MIDI channel ("mtrk:0") is the output's.
  _lv(site) {
    let L = this._levels.get(site);
    if (!L) this._levels.set(site, (L = { vel: 15, vol: VOL_UNITY, liveVel: null, liveVol: null, note: null, ends: [], key: null, hand: null }));
    return L;
  },

  // What a level is composed from now: a key's velocity over the note's, the
  // panel's :vol over the score's.
  _lvVel(L) {
    return L.key?.vel ?? L.liveVel ?? L.vel;
  },

  _lvVol(L) {
    return L.hand ? L.hand.v : this._lvScoreVol(L);
  },

  _lvScoreVol(L) {
    return L.liveVol ?? L.vol;
  },

  // The level written again from what it is, whatever moved it (`why`): a
  // note's macro step ("liveVel" / "liveVol", the term that stepped), the
  // score's fader ("fader", _volWord), the panel's hand ("hand"). Only
  // where it is written differs by kind:
  //   fm, fm3op  the carriers' / the operator's TL
  //   tone       the lane's attenuation — a fader or the panel moves a keyed
  //              lane's only (an idle one's would drone a tone; its next
  //              note composes from it)
  //   voice      a chip's sample voice's sounding hit (_chipPcmWrite)
  //   strk       a sample track's fader: the hits it sounds
  //   pcm        a Mega Drive PCM voice: its model takes the term itself
  //   mtrk       a MIDI channel's: the output's plan plays it
  _lvWrite(site, when, why = "fader") {
    this._onVoice(site, "level", when, why);
  },

  // The fader's site an event's track writes (:vol): its voice's level, a
  // sample track's own (its hits on the chips' voices follow it), a MIDI
  // :vol, on any track: the fader at its route's site — a value, `+` `*`
  // `$slot`, a sweep a step a frame (written where it moves) — over a :vol
  // macro's until its next step, the level written again (_lvWrite), held as
  // its kind holds one (`volFit`).
  _volWord(ev) {
    const site = ev._route?.site;
    if (!site) return null;
    const L = this._lv(site);
    const kindFit = this._voiceKind(site).volFit ?? ((v) => v);
    const fit = (v) => kindFit(Math.max(0, Math.min(31, v)));
    const read = () => L.vol;
    const write = (v, t) => {
      this._lvSetVol(site, fit(v));
      this._lvWrite(site, t, "fader");
    };
    return { read, write, sweep: (e, when) => this._sweepWord(e, when, read(), (v, t) => { if (fit(v) !== L.vol) write(v, t); }) };
  },

  // A sample voice's level now — its note's velocity and :vol macro, the
  // panel's hand, over its track's fader — and the master: { vel, vol, master }.
  _sampleLevel(site, ti) {
    const L = this._lv(site);
    return {
      vel: this._lvVel(L),
      vol: L.hand ? L.hand.v : (L.liveVol ?? this._lv(`strk:${ti}`).vol),
      master: this._handMaster() ?? this._masterVol ?? VOL_UNITY,
    };
  },

  // A note's velocity, every voice's: 0..15, 15 where it says none.
  _noteVel(ev) {
    const vel = Number(ev.args?.vel ?? 15);
    return Number.isFinite(vel) ? Math.max(0, Math.min(15, vel)) : 15;
  },

  // A note begins on the voice: its velocity, the last note's macros gone.
  _lvNoteOn(site, vel) {
    const L = this._lv(site);
    L.vel = vel;
    L.liveVel = L.liveVol = null;
    L.note = {};
    return L;
  },

  // The note's :vel and :vol macros: each step, in its frame (MACRO), moves
  // the note's live value and — while `live()` — the level is written from
  // both as they are then. In bind order: which of the two steps first in a
  // frame. The note's `lvl`: when its level macros are done (_lvEnded).
  // A first step on the note itself moves the value at once: what the note's
  // key-on composes from, as the driver's note-on does (driver.md §7.2) —
  // `live()` false until it has keyed — and what a :keyon retrigger starts
  // over from (`first`, _lvRetrig).
  _lvMacros(site, args, when, gateTicks, live = null) {
    const L = this._lv(site);
    const note = L.note;
    const { noteFrames, gateSecs } = this._resolveNoteFramesAndGate(when, gateTicks);
    const lvl = (note.lvl = { left: 0, at: null, waiters: [] });
    const run = (spec, target, key) => {
      if (!spec) return;
      lvl.left++;
      this._scheduleMacro(spec, noteFrames, gateSecs, when, (v, t) => {
        if (L.note !== note) return; // the voice's next note took it over
        L[key] = clampForTarget(target, v);
        if (!live || live()) this._lvWrite(site, t, key);
      }, this._stepSecs(spec.step), (end) => {
        if (end != null) lvl.at = Math.max(lvl.at ?? -Infinity, end);
        if (--lvl.left === 0) for (const f of lvl.waiters.splice(0)) f(lvl.at);
      }, undefined, { fine: target === "VEL" ? VEL_FINE : 1 });
    };
    const keys = Object.keys(args);
    const pair = [[args.velMacro, "VEL", "liveVel"], [args.vol, "VOL", "liveVol"]];
    if (args.vol && args.velMacro && keys.indexOf("vol") < keys.indexOf("velMacro")) pair.reverse();
    for (const [spec, target, key] of pair) run(spec, target, key);
    note.first = { liveVel: L.liveVel, liveVol: L.liveVol };
  },

  // A :keyon retrigger of the note at `site`: its level envelopes start over
  // from their first samples, which the re-key composes from.
  _lvRetrig(site) {
    const L = this._lv(site), first = L.note?.first;
    if (first) Object.assign(L, first);
  },

  // `fn(at)` once the note's level macros at `site` have written their last:
  // the time just after it, or null when they write nothing.
  _lvEnded(site, fn) {
    const lvl = this._lv(site).note?.lvl;
    if (!lvl || lvl.left === 0) fn(lvl?.at ?? null);
    else lvl.waiters.push(fn);
  },

  // The fader written (a value, a sweep's step): over a :vol macro's until its next step.
  _lvSetVol(site, vol) {
    const L = this._lv(site);
    L.vol = Math.max(0, Math.min(31, vol));
    L.liveVol = null;
    return L;
  },

  // ---- a voice's pitch ----
  // One model for every pitched voice — an FM channel ("fm:0"), an fm3
  // operator ("fm3op:1"), a tone lane ("tone:0"), a chip's sample voice
  // ("voice:adpcm") — as the driver keeps a channel's (driver.md §8, §13):
  //
  //   midi     the note sounding
  //   offset   the voice's sticky :pitch, in cents (a sample track's own,
  //            `strk:N`, copied onto the voice it plays: _chipPcmHit)
  //   now      the pitch sounding, { note, cents }: a macro's step, or the
  //            note's onset; null where a :pitch / :snap write left the plain
  //            note + offset
  //   note     the note it is (a macro's step asks whether it still is)
  //   snap     the site's sticky :snap mask (_snap), 0 = off
  //
  // A :pitch step sounds note + v cents, a :semi step note + v semitones,
  // each over the offset where additive (`:pitch+`, `:semi+`) and over 0
  // where not — the later bind winning in a frame — as the driver's
  // NOTE_PITCH / NOTE_SEMI slots write; only where it is written differs by
  // kind (_ptWrite).
  _pt(site) {
    let P = this._pitches.get(site);
    if (!P) this._pitches.set(site, (P = { midi: 60, offset: 0, now: null, note: null, snap: 0 }));
    return P;
  },

  // The pitch model that holds the :snap mask a site's notes pass through:
  // its own, or its kind's (an fm3 operator's is CH3's).
  _snap(site) {
    return this._pt(VOICE_KINDS[site.slice(0, site.indexOf(":"))].snapSite ?? site);
  },

  // The pitch sounding: { note, cents }.
  _ptNow(P) {
    return P.now ?? { note: P.midi, cents: P.offset };
  },

  // The pitch written again from what it is.
  _ptWrite(site, when) {
    this._onVoice(site, "pitch", when, this._ptNow(this._pt(site)));
  },

  // A note begins on the voice at `midi`, sounding from `cents` (the
  // driver's onset_pitch: a running :pitch sweep's next value, else the
  // offset — _onsetPitchOffset).
  _ptNoteOn(site, midi, cents) {
    const P = this._pt(site);
    P.midi = midi;
    P.now = { note: midi, cents };
    P.note = {};
    return P;
  },

  // A :pitch / :snap write: the offset (where given) and the plain note, now.
  _ptOffset(site, cents, when) {
    const P = this._pt(site);
    if (cents != null) P.offset = cents;
    P.now = null;
    this._ptWrite(site, when);
  },

  // The note's :pitch and :semi macros (`args.pitchMacro`, `args.note_semi`),
  // in bind order: each step sounds its pitch and — while `live()` — writes
  // it. A first step on the note moves it at once: what the note sounds
  // from, which it writes itself once it has (live() false till then).
  _ptMacros(site, args, when, gateTicks, live = null) {
    const P = this._pt(site), note = P.note;
    const { noteFrames, gateSecs } = this._resolveNoteFramesAndGate(when, gateTicks);
    const run = (spec, semi) => {
      if (!spec) return;
      this._scheduleMacro(spec, noteFrames, gateSecs, when, (v, t) => {
        if (P.note !== note) return; // the voice's next note took it over
        const base = spec.add ? P.offset : 0;
        // A sample is the stream's integer (export-mmb macroSample): a curve
        // on :semi steps by semitones — :pitch is the one that slides.
        const n = Math.round(v);
        P.now = semi ? { note: P.midi + n, cents: base } : { note: P.midi, cents: base + n };
        if (!live || live()) this._ptWrite(site, t);
      }, this._stepSecs(spec.step), null, undefined, { pastKeyOff: true });
    };
    const keys = Object.keys(args ?? {});
    const pair = [[args?.pitchMacro, false], [args?.note_semi, true]];
    if (args?.pitchMacro && args?.note_semi && keys.indexOf("note_semi") < keys.indexOf("pitchMacro")) pair.reverse();
    for (const [spec, semi] of pair) run(spec, semi);
  },

  // ---- a tone lane's level ----
  // Its attenuation, from the lane's level as it is (_lv).
  _toneRecompose(lane, when) {
    const L = this._lv(`tone:${lane}`);
    if (!L.note && !L.key) return;
    this._toneSetAtt(lane, this._composePsgAtt(lane, this._lvVel(L), this._lvVol(L), this._masterVol ?? VOL_UNITY), when);
  },

  // Whether the lane's note is keyed at `t` (now when absent): a :vol, a
  // :master or a sweep moves a keyed lane's level only — written to an idle
  // lane, a level would drone a tone.
  _toneKeyed(lane, t) {
    const L = this._lv(`tone:${lane}`);
    if (L.key) return true; // a key of Live's holds it
    return L.note != null && (t ?? -Infinity) < (this._toneKeyedUntil[lane] ?? 0) - 1e-6;
  },

  // A tone lane's silence at the end of its note's gate `off`: there, or
  // with a level macro at its tail.
  _toneSilence(lane, ti, macros, off) {
    if (!macros) return void this._toneSetAtt(lane, this._toneOff(lane), off);
    this._lvEnded(`tone:${lane}`, (end) => {
      // (a tail done before the gate closed, or none written: at its close)
      const at = Math.max(end ?? off, off);
      this._whileNote(ti, at, () => this._toneSetAtt(lane, this._toneOff(lane), at));
    });
  },

  // ---- a note: one path for every voice ----
  // A note on any voice, `v` its adapter. What every note is, is this path's:
  // its gate (_noteGate) and :keyon retriggers (_keyonRetrigs), its level
  // (_lv at `v.level`) and pitch (_pt at `v.pitch`) with their macros, whose
  // first steps on the note move them at once and write nothing until it has
  // keyed. The voice says only what it writes: `v.key(n)` its key-on — the
  // level and pitch its first steps composed among its own writes, in its
  // chip's order — returning what closing is on it (`close(t, how)`,
  // _closeNote) and what a retrigger is (`retrigger(t, closed)`, `tailOff(t)`,
  // _noteRetriggers). `n`: { ti, gate, retrigs, pitchMoved() }.
  //   v.levelArgs the macros its level takes (the note's :vel and :vol)
  //   v.midi      its note (the note's pitch when absent)
  //   v.pitchOn   false where an event before it set its note (an fm3
  //               operator's FM3_OP_PITCH): its macros only
  //   v.pitchGate the span its pitch macros run (the note's macros')
  //   v.audible   whether its track is heard (its voice's strip, a sample's)
  // A note of a track not heard (muted, or another soloed: `v.audible`, its
  // track's when absent) only silences its voice (`v.silence`, its level's
  // site when absent: _silence) — a previous note left sounding, or one
  // queued before the mute landed, must not ring on; it keys nothing, and
  // its record closes as any note's does.
  _playNote(ev, when, v) {
    const ti = ev._trackIndex ?? 0;
    this._restoreSongWords(ev, when);
    if (!(v.audible ?? this._isTrackAudible(ti))) return void this._silence(v.silence ?? v.level, when);
    const gate = this._gateOf(ti) ?? this._noteGate(ev, when);
    const retrigs = this._retrigsOf(ti);
    // (A note that keyed nothing writes no level: the driver ends a level
    // macro where its channel is not keyed; a pitch or timbre one runs on.)
    let keyed = false, silent = false;
    const live = () => keyed;
    const sounds = () => keyed && !silent;
    if (v.level) {
      this._lvNoteOn(v.level, this._noteVel(ev));
      this._envRetrigs = retrigs; // (its level's envelopes start over at each)
      this._lvMacros(v.level, v.levelArgs ?? ev.args ?? {}, when, gate.macroGate, sounds);
      this._envRetrigs = null;
    }
    let onset = null;
    if (v.pitch) {
      const P = v.pitchOn === false ? this._pt(v.pitch)
        : this._ptNoteOn(v.pitch, v.midi ?? pitchToMidi(ev.args?.pitch ?? "c4"), this._onsetPitchOffset(ev, this._pt(v.pitch).offset));
      onset = P.now;
      this._ptMacros(v.pitch, ev.args, when, v.pitchGate ?? gate.macroGate, live);
    }
    const n = { ti, gate, retrigs, pitchMoved: () => this._pt(v.pitch).now !== onset };
    const r = v.key?.(n) ?? {};
    keyed = true;
    silent = !!r.silent;
    this._songMacros(ev, n, when);
    this._wordMacros(ev, n, when);
    if (r.close) this._noteCloses(ti, r.close);
    if (r.retrigger) this._noteRetriggers(ti, r.retrigger, r.tailOff);
    return n;
  },

  // ---- a note's macro on a song word (language.md §10) ----
  // It moves the song's value while its note sounds (`_songMoved`: the word's
  // target → { ti, song }, the song's value it moved off); the track's next
  // note without it puts the song's back (_restoreSongWords), and any other
  // write sets the song's (_dispatchEvent) — the driver's song_moved.
  _songMacroKeys(args) {
    return Object.keys(args ?? {}).filter((k) => isSongWord(k.toUpperCase()));
  },
  // A song word as a macro moves it: _songWord's, or the FM chip's LFO
  // (written through channel 0 as any track's inline write is), whose
  // `hold(v)` keeps the song's value without a write (_dispatchEvent).
  _songMacroWord(ev, target) {
    const w = this._songWord({ ...ev, cmd: "PARAM_SET", args: { target } }, target);
    if (w || !LFO_TARGETS.has(target) || !this._chRegs?.[0]) return w;
    return {
      read: () => this._readParam(0, target),
      write: (v, t) => this._applyParam(0, { cmd: "PARAM_SET", args: { target, value: v } }, t),
      hold: (v) => { if (target === "LFO_RATE") this._lfoRate = v; else this._opmLfo[LFO_WORDS[target].key] = v; },
    };
  },
  _songMacros(ev, n, when) {
    for (const key of this._songMacroKeys(ev.args)) {
      const target = key.toUpperCase();
      const w = this._songMacroWord(ev, target);
      if (!w) continue;
      let last = null; // (written where it moves: a period rewritten restarts a tone)
      const step = (v, t) => {
        const m = (this._songMoved ??= new Map()).get(target);
        this._songMoved.set(target, { ti: n.ti, song: m ? m.song : w.read() });
        if (v !== last) w.write(v, t);
        last = v;
      };
      // A value slot is read by every track: its step lands in the frame's
      // macro phase, after the frame's events have read it, as the driver
      // steps its macros after its dispatch.
      this._noteMacro(ev.args[key], n, when, /^VAL/.test(target)
        ? (v, t) => this._putWork(this._eventFrame(t), MACRO, t, () => step(v, t)) : step);
    }
  },
  // A note's macro on a word its track writes as any other (_dispatchEvent's
  // _word): each step is that write, in its frame's macro phase — after the
  // frame's events and sweeps, as the driver steps its macros.
  _wordMacros(ev, n, when) {
    for (const [key, target] of WORD_MACROS) {
      const step = { ...ev, cmd: "PARAM_SET", _macroStep: true };
      this._noteMacro(ev.args?.[key], n, when, (v, t) => this._putWork(this._eventFrame(t), MACRO, t,
        () => this._dispatchEvent({ ...step, args: { target, value: v } }, t)), { runsOn: true });
    }
  },
  _restoreSongWords(ev, when) {
    const ti = ev._trackIndex ?? 0;
    for (const [target, m] of this._songMoved ?? []) {
      if (m.ti !== ti || ev.args?.[target.toLowerCase()]) continue;
      this._songMoved.delete(target);
      this._songMacroWord(ev, target)?.write(m.song, when);
    }
  },

  // A note's macro on a word of its voice beyond its level and pitch (an
  // FM channel's :pan and operator words, a lane's :pan, :wave, :duty,
  // :mode, the SSG's mixer and noise period): each step written by
  // `write(v, t)` from the note's frames, within its gate. A :keyon
  // retrigger starts it over — the driver restarts every slot but a
  // place's: :pan runs on, as :pitch does (`runsOn`, driver.md §14).
  // `moved`: a step written only where its rounded value moves (a register
  // a rewrite would re-trigger).
  _noteMacro(spec, n, when, write, { runsOn = false, moved = false } = {}) {
    if (!spec) return;
    const { noteFrames, gateSecs } = this._resolveNoteFramesAndGate(when, n.gate.macroGate);
    let last = null;
    const step = moved ? (v, t) => { const r = Math.round(v); if (r !== last) write(r, t); last = r; } : write;
    this._envRetrigs = runsOn ? null : n.retrigs;
    this._scheduleMacro(spec, noteFrames, gateSecs, when, step, this._stepSecs(spec.step), null, undefined, { pastKeyOff: true });
    this._envRetrigs = null;
  },

  // ---- a track's note: one gate rule, one close, for every voice ----
  // A note's gate, as the driver keeps it on every channel (opcodes.md
  // §3.1): 0 holds — the host's key-off, a rest or the track's end closes
  // it; one that reaches the note's end (none written, or the note's own
  // length) closes at the track's next event (`open`, the driver's
  // pendingOff); any other closes at its end (`timed`), inside a tie when it
  // reaches past the note. The note's macros run as a held note's until it
  // closes (`macroGate` 0) unless its gate is shorter than the note.
  _noteGate(ev, when) {
    const length = ev.args?.length ?? 0;
    const ticks = this._frameGate(when, ev.args?.gate ?? length, length);
    const hold = !(ticks > 0);
    return {
      length, ticks, hold,
      open: !hold && ticks === length,
      timed: !hold && ticks !== length,
      end: hold ? Infinity : this._timeAfterTicks(when, ticks),
      macroGate: hold || ticks >= length ? 0 : ticks,
    };
  },

  // Track `ti`'s note `ev` at `when` opens: its gate decided (_noteGate),
  // and a timed gate's close set at its end ({ gate }: on a frame-clocked
  // machine, whole frames from its key-on, on every voice). What closing
  // does on its voice is the voice's (_noteCloses).
  _openNote(ti, ev, when) {
    const gate = this._noteGate(ev, when);
    const o = (this._open[ti] = {
      note: this._noteOf[ti], gate, at: gate.end, close: null, key: this._holdKey(ev),
      // its :keyon retriggers, one stream (_noteRetriggers); what it does when
      // let go — its held macros' release (_onLetGo) — and where it closed
      // and what waits for that (an echo tail's key-off)
      retrigs: this._keyonRetrigs(ev.args?.keyon, when, gate.macroGate),
      release: [], closedAt: null, closed: [],
    });
    if (gate.timed) this._whileNote(ti, gate.end, () => { if (this._open[ti] === o) this._closeNote(ti, gate.end, { gate: true }); });
    return gate;
  },
  // The gate of track `ti`'s note dispatching now.
  _gateOf(ti) {
    return this._open[ti]?.gate;
  },
  // Its :keyon retriggers (_keyonRetrigs): what its envelopes start over at
  // (_envRetrigs) and its voice re-attacks at (_noteRetriggers).
  _retrigsOf(ti) {
    return this._open[ti]?.retrigs ?? null;
  },
  // Track `ti`'s note's :keyon retriggers on its voice: `retrigger(t,
  // closed)` re-attacks it at each (`closed`: past the note's close — an
  // echo tail, which the release region steps); and where the stream ends
  // past the close, `keyOff(t)` keys the tail off a step after the macro's
  // last, as the driver's KEYON slot does at its release's end — while the
  // note is the track's.
  _noteRetriggers(ti, retrigger, keyOff = null) {
    const o = this._open[ti];
    if (!o?.retrigs || o.note !== this._noteOf[ti]) return;
    const { spec, when, gateTicks } = o.retrigs;
    const { noteFrames, gateSecs } = this._resolveNoteFramesAndGate(when, gateTicks);
    const tail = (end) => {
      if (keyOff && end != null && end > o.closedAt + 1e-9) this._whileNote(ti, end, () => keyOff(end));
    };
    // The :keyon macro stepped as every macro is (_scheduleMacro), in the
    // KEYON phase — after the frame's dispatch and sweeps, before its
    // macros, in track order, as the driver steps its channels' KEYON slots
    // — each step >= 0.5 but the note's own attack a retrigger.
    this._scheduleMacro(spec, noteFrames, gateSecs, when, (v, t) => {
      if (v >= 0.5 && t > when + 1e-6) retrigger(t, o.closedAt != null && t >= o.closedAt - 1e-9);
    }, o.retrigs.step, (end) => {
      if (o.closedAt != null) tail(end);
      else o.closed.push(() => tail(end));
    }, { phase: KEYON, ord: [ti] });
  },
  // What closing track `ti`'s note does on its voice: `close(t, how)`, how
  // { next, legato, keys } at the track's next note, { host } at the host's
  // key-off, { gate } at its gate's end, {} at a rest or the track's end.
  _noteCloses(ti, close) {
    const o = this._open[ti];
    if (o && o.note === this._noteOf[ti]) o.close = close;
  },
  // What the note of `scope` (its track and note) does when it is let go:
  // its record's list (a throwaway where it has none — a key of Live's).
  _onLetGo(scope) {
    const o = this._open[scope.ti];
    return o && o.note === scope.note ? o.release : [];
  },
  // Note `o` let go at `when` — closed, or a hot-swap's boundary while it
  // holds: its macros take their release where the steps the run has sent
  // end, its retriggers stop (each once).
  _letGo(o, when) {
    const off = Math.max(when, this._sentUntil() ?? when);
    for (const f of o.release.splice(0)) f(off);
  },

  // Track `ti`'s note closed at `t`: on its voice first, then its macros
  // take their release, as the driver's dispatch keys off before its
  // frame's macros step — but at the track's next note, which takes the
  // voice over.
  _closeNote(ti, t, how = {}) {
    const o = this._open[ti];
    if (!o) return;
    this._open[ti] = null;
    o.closedAt = t;
    o.close?.(t, how);
    if (!how.next) this._letGo(o, t);
    for (const f of o.closed) f();
  },


};
