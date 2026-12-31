// A track after its body: delays expanded, priority layers flattened or
// shared onto one channel, counted loops written out, the checks a track
// and the song's words must pass.

import { expandLoops, songTempo, tempoMap } from "../../ir/timing.js";
import { pushDiag } from "./diag.js";
import { isSongWord } from "../../ir/words.js";
import { WHOLE_TICKS, PPQN, shiftPitch, resolveCurveHold } from "./length.js";
import { pitchToMidi } from "../../ir/pitch.js";
import { velMacroPeak, scaleMacroValues, INLINE_SWEEP_CMDS } from "./macros.js";

// Where a score's writes outrun what the driver keeps, or two channels race
// for one song-wide value, say so — the driver would act deterministically,
// but not as written (language.md §5.1, §8). Judged on the written timeline:
// a loop's passes are its first.
// A part that takes another's channels while its notes sound (the FM-PAC's
// rhythm, fm7-9: chips/ym2413.js `takes`; the Mega Drive's PCM, fm6's DAC:
// chips/dac-mix.js `claims`), `sharesTaken`: both play, and where a note of
// one sounds over a note of the other the later takes the channels — said
// once a score, at the first place (W_TARGET). Judged on the written
// timeline, a note its length: a loop's passes are its first.
export function warnSharedChannels(tracks, target, diagnostics) {
  for (const part of target.parts.filter((p) => p.sharesTaken)) {
    const taken = (c) => part.takes?.(c) || (!!part.claims && c?.part.kind === part.claims.kind && c.voice === part.claims.voice);
    // Each note at the tick it plays: a counted loop's passes written out
    // (an import's repeats fold into them).
    const played = (t) => {
      const copy = { events: t.events.slice() };
      convertCountedJumps(copy);
      return copy.events.some((e) => e.cmd === "LOOP_BEGIN") ? expandLoops(copy.events) : copy.events;
    };
    const spans = (keep) => tracks.filter((t) => keep(t.scoreChannel ?? t.channel)).flatMap((t) =>
      played(t).filter((e) => (e.cmd === "NOTE_ON" || e.cmd === "PCM_NOTE_ON") && e.args?.length > 0)
        .map((e) => ({ head: t.scoreChannel ?? t.channel, from: e.tick, to: e.tick + e.args.length })));
    const hits = spans((h) => target.partOf(h) === part);
    if (!hits.length) continue;
    const fm = spans((h) => taken(target.channels[h]));
    const names = target.channelNames.filter((h) => taken(target.channels[h]));
    const shared = names.length > 1 ? `${names[0]}–${names[names.length - 1]}'s channels` : names[0];
    let first = null;
    for (const a of hits) for (const b of fm)
      if (a.from < b.to && b.from < a.to && (!first || Math.max(a.from, b.from) < first.at))
        first = { at: Math.max(a.from, b.from), hit: a.head, fm: b.head };
    if (first)
      pushDiag(diagnostics, "warning", "W_TARGET",
        `${first.fm} and ${first.hit} meet at bar ${Math.floor(first.at / WHOLE_TICKS) + 1} (tick ${first.at}): the ${part.label} plays on ${shared}, and the later note takes it`,
        null, "global");
  }
}

// `:tempo+` / `:tempo*` (a TEMPO_SET with `by`) is on the tempo the song plays
// where it lands, and a sweep with no :from (`fromNow`) starts at it: after
// every write before it — at an earlier tick, on an earlier track at the same
// tick (the last writer wins, §5), the track's own before it — and where a
// sweep under way has got to. An effect's part is a clock of its own.
export function resolveTempoSteps(tracks, frameHz, diagnostics) {
  const isTempo = (e) => e.cmd === "TEMPO_SET" || e.cmd === "TEMPO_SWEEP";
  for (const group of [tracks.filter((t) => !t.se), ...tracks.filter((t) => t.se).map((t) => [t])]) {
    const steps = group.flatMap((t, k) => t.events.map((e, i) => ({ e, k, i })))
      .filter(({ e }) => (e.cmd === "TEMPO_SET" && e.args?.by) || (e.cmd === "TEMPO_SWEEP" && e.args?.fromNow))
      .sort((a, b) => a.e.tick - b.e.tick || a.k - b.k || a.i - b.i);
    const bad = new Set();
    for (const { e, k, i } of steps) {
      const before = group.map((t, kk) => ({ ...t, events: t.events.filter((f, ii) => !isTempo(f) || !bad.has(f) && (f.tick < e.tick ||
        f.tick === e.tick && (kk < k || kk === k && ii < i))) }));
      const now = group[0].se ? tempoMap(before[0].events, frameHz).bpmAt(e.tick) : songTempo(before, frameHz).bpmAt(e.tick, before[k]);
      if (e.args.fromNow) {
        delete e.args.fromNow;
        e.args.from = Math.round(now * 100) / 100;
        continue;
      }
      const { op, n } = e.args.by;
      const bpm = op === "+" ? now + n : now * n;
      delete e.args.by;
      e.args.bpm = bpm;
      if (bpm > 0) continue;
      bad.add(e);
      pushDiag(diagnostics, "error", "E_TEMPO_INVALID",
        `:tempo${op} ${n} on ${now} BPM is ${bpm}: the tempo must be above 0`, e.src, group[k].scoreChannel ?? group[k].channel);
    }
    for (const t of group) if (t.events.some((e) => bad.has(e))) t.events = t.events.filter((e) => !bad.has(e));
  }
}

export function warnSongWrites(tracks, diagnostics) {
  // Two channels writing one song-wide value on one tick, differently: the
  // later track wins. The same write twice (each part of a song setting the
  // song's LFO) races nothing.
  const writers = new Map(); // "target@tick" → { channel, what }
  for (const t of tracks)
    for (const ev of t.events) {
      if (!ev.cmd.startsWith("PARAM_") || !isSongWord(ev.args?.target)) continue;
      const key = `${ev.args.target}@${ev.tick}`;
      const what = `${ev.cmd} ${JSON.stringify(ev.args)}`;
      const other = writers.get(key);
      if (other != null && other.channel !== t.scoreChannel && other.what !== what)
        pushDiag(diagnostics, "warning", "W_SONG_WRITE_RACE",
          `${other.channel} and ${t.scoreChannel} write the same song-wide value on one tick; ${t.scoreChannel}'s, the later track, wins`,
          ev.src, t.scoreChannel);
      writers.set(key, { channel: t.scoreChannel, what });
    }
}

// [start, end) note intervals, indexed for the two questions the delay and
// :prio passes ask: is a note sounding at `t`, and when does the next one
// start after `t`. Sorted by start, with the latest end among each prefix — a
// note sounds at `t` iff one starting by `t` ends after it.
function intervalIndex(intervals) {
  const starts = [];
  const reach = [];
  for (const [st, en] of [...intervals].sort((a, b) => a[0] - b[0])) {
    starts.push(st);
    reach.push(Math.max(en, reach.at(-1) ?? -Infinity));
  }
  const startedBy = (t) => { // how many start at or before t
    let lo = 0;
    let hi = starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid] <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return {
    sounding: (t) => {
      const n = startedBy(t);
      return n > 0 && reach[n - 1] > t;
    },
    nextStart: (t) => starts[startedBy(t)] ?? Infinity,
  };
}

// Compile-time delay expansion (§12). Each note stamped with _delay
// emits echo copies at +k·spacing, each as its tap says (taps.js): its
// velocity, its pitch moved, its gate a ratio of the note's, the channel's
// pan. Written (source) notes outrank echoes (monophonic priority): a tap
// starting while a written note sounds (its gate) is dropped, and one
// starting in a gap is cut short at the next written note. Among taps the
// newer cuts the older; two on one tick keep the louder.
export function expandTrackDelays(track, diagnostics = [], layered = false) {
  const events = track.events;
  const NOTE_CMDS = new Set(["NOTE_ON", "PCM_NOTE_ON"]);
  const sources = events.filter((e) => e._delay && NOTE_CMDS.has(e.cmd));
  if (sources.length === 0) {
    for (const e of events) delete e._delay;
    return;
  }
  const { sounding, nextStart: nextWritten } = intervalIndex(
    events.filter((e) => NOTE_CMDS.has(e.cmd)).map((e) => [e.tick, e.tick + prioNoteSpan(e)]),
  );

  const echoes = [];
  for (const ev of sources) {
    const { ticks, taps: per } = ev._delay;
    for (let k = 0; k < per.length; k++) {
      const tick = ev.tick + (k + 1) * ticks;
      if (sounding(tick)) continue;
      const tap = per[k];
      // Echoes inherit the source's articulation macros (keyon / semi / pitch /
      // op, each with its own :step). The vel macro is inherited but scaled so
      // this echo's tail peaks at its tap's level; the dry note is left
      // untouched.
      const args = { ...ev.args };
      if (tap.vel != null) {
        const dv = tap.vel;
        if (args.velMacro) {
          const peak = velMacroPeak(args.velMacro);
          args.velMacro = scaleMacroValues(args.velMacro, peak > 0 ? dv / peak : 0, "VEL");
        }
        if (dv === 15) delete args.vel;
        else args.vel = dv;
      }
      let opPitch = null;
      if (tap.semi) {
        const pitch = shiftPitch(args.pitch, tap.semi);
        if (pitch === null) continue; // past MIDI's range: no tap
        args.pitch = pitch;
        // A sample's rate is its pitch's (notes.js pushPcmNote); an FM3
        // operator's pitch is the write before its key-on.
        if (ev.cmd === "PCM_NOTE_ON") args.rate = Math.pow(2, (pitchToMidi(pitch) - 60) / 12);
        if (args.fm3Op != null) opPitch = { tick, cmd: "FM3_OP_PITCH", args: { op: args.fm3Op, pitch }, src: ev.src };
      }
      if (tap.gate != null) {
        const span = prioNoteSpan(ev);
        if (Number.isFinite(span)) {
          const g = Math.max(1, Math.round(span * tap.gate));
          if (g < args.length) args.gate = g;
          else delete args.gate;
        }
      }
      echoes.push({
        tick, cmd: ev.cmd, args, src: ev.src, _voice: ev._voice, _pan: tap.pan, _opPitch: opPitch,
        _source: ev, _end: Math.min(tick + prioNoteSpan({ args }), nextWritten(tick)),
      });
    }
  }
  for (const e of events) delete e._delay;
  // Same tick: the louder tap stays. Then each tap ends where the next begins.
  echoes.sort((a, b) => a.tick - b.tick || (b.args.vel ?? 15) - (a.args.vel ?? 15));
  const taps = echoes.filter((e, i) => i === 0 || e.tick !== echoes[i - 1].tick);
  taps.forEach((e, i) => {
    const end = Math.min(e._end, taps[i + 1]?.tick ?? Infinity);
    if (end - e.tick < prioNoteSpan(e)) e.args.gate = end - e.tick;
    delete e._end;
  });
  if (!taps.length) return;
  // Each event's place: a tap after what is written on its tick, a pan
  // written back just before the note it comes back for.
  const placed = events.map((e, i) => [e, e.tick, i]);
  for (const t of taps) {
    if (t._opPitch) placed.push([t._opPitch, t.tick, events.length - 0.25]);
    placed.push([t, t.tick, events.length]);
  }
  placePans(events, taps, placed, NOTE_CMDS, track, diagnostics, layered);
  for (const t of taps) { delete t._pan; delete t._source; delete t._opPitch; }
  placed.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  track.events = placed.map(([e]) => e);
}

// A tap's `:pan` (§12): the channel's pan set just before the tap, and the
// track's own written back just before the next note that sounds after it —
// its release keeps the tap's pan — or where its slot ends when no note
// follows: the stream has no place inside a note's length (an encoder would
// move a write there to the slot's end, and the preview would not). What
// is written back is the track's pan there, so it must be a value the
// compiler knows: a pan last written as a sweep, a `+` or a $value, or a
// :pan macro on the note, is E_DELAY_PAN, as is a `:prio`-layered channel,
// whose pan is the layers' together (flattenPriorityLayers). A loop's end
// (LOOP_END, JUMP, a break) between the tap and its note takes the write-back
// itself: the pass that loops round starts with the track's pan.
const LOOP_EXITS = new Set(["LOOP_END", "JUMP", "LOOP_BREAK"]);
function placePans(events, taps, placed, NOTE_CMDS, track, diagnostics, layered) {
  if (!taps.some((t) => t._pan != null)) return;
  const writes = events.filter((e) => e.args?.target === "PAN" && /^PARAM_/.test(e.cmd));
  const panAt = (tick) => {
    let v = 0; // center, until the track writes one
    for (const w of writes) {
      if (w.tick > tick) break;
      v = w.cmd === "PARAM_SET" && typeof w.args.value === "number" ? w.args.value : null;
    }
    return v;
  };
  const notes = [...events.map((e, i) => [e, i]).filter(([e]) => NOTE_CMDS.has(e.cmd)), ...taps.map((t) => [t, null])]
    .sort((a, b) => a[0].tick - b[0].tick || (a[1] ?? Infinity) - (b[1] ?? Infinity));
  const where = new Map(notes.map(([e], k) => [e, k]));
  const exits = events.map((e, i) => [e, i]).filter(([e]) => LOOP_EXITS.has(e.cmd));
  let said = false;
  const refuse = (t, why) => {
    if (said) return;
    said = true;
    pushDiag(diagnostics, "error", "E_DELAY_PAN",
      `(delay … :pan) writes the track's pan back after its tap, and ${why}`, t.src, track.scoreChannel);
  };
  for (const t of taps) {
    if (t._pan == null) continue;
    if (layered) { refuse(t, "the channel is :prio-layered: its pan is the layers' together"); continue; }
    if (t._source.args.pan) { refuse(t, "a :pan macro moves it on the note"); continue; }
    placed.push([{ tick: t.tick, cmd: "PARAM_SET", args: { target: "PAN", value: t._pan }, src: t.src }, t.tick, events.length - 0.5]);
    // The next note after the tap: a tap of its own pan takes the channel itself.
    let at = where.get(t) + 1;
    while (at < notes.length && notes[at][0].tick <= t.tick) at++;
    const next = notes[at];
    if (next && next[0]._pan != null) continue;
    let back = next ? next[0].tick : t.tick + (t.args.length || Infinity);
    let key = next?.[1] != null ? next[1] - 0.5 : next ? events.length - 0.75 : events.length + 0.5;
    // A loop's end on the way: the write-back goes just before it.
    const exit = exits.find(([e, i]) => e.tick > t.tick && e.tick <= back &&
      (e.tick < back || next?.[1] == null || i < next[1]));
    if (exit) { back = exit[0].tick; key = exit[1] - 0.5; }
    if (!Number.isFinite(back)) continue; // a hold: nothing after it to come back for
    const v = panAt(back);
    if (v === null) { refuse(t, "the track's pan there was last written as a sweep, a + or a $value, which the compiler does not know"); continue; }
    placed.push([{ tick: back, cmd: "PARAM_SET", args: { target: "PAN", value: v }, src: t.src }, back, key]);
  }
}

// :prio layering (§1). Multiple forms of the same channel with different :prio
// values become independent parallel timelines; this post-pass flattens them
// into one monophonic event stream. Lower number = higher priority. Note events
// are resolved preemptively: a note is dropped where a higher-priority note is
// already sounding, and truncated (simple cut to silence) where a higher-priority
// note begins mid-sustain. A channel parameter belongs to the highest layer
// that sets it; other non-note events pass through in tick order. Counted
// loops are written out first, and an endless loop must agree across layers.
const PRIO_NOTE_CMDS = new Set(["NOTE_ON", "PCM_NOTE_ON"]);

// Sounding span of a note: gate (if set) else length; 0 means hold
// indefinitely (§ gate/len 0), modelled here as occupying the channel forever.
function prioNoteSpan(ev) {
  const g = ev.args.gate;
  if (g === 0) return Infinity;
  if (g != null) return g;
  const l = ev.args.length;
  return l === 0 ? Infinity : (l ?? 0);
}

// A channel is one voice, so its layers compete for it.
export function flattenPriorityLayers(head, layers, diagnostics) {
  // Highest priority first (lowest number). The first layer is the container we
  // reuse for channel/scoreChannel; only its event list is rebuilt.
  layers.sort((a, b) => a.prio - b.prio);
  const drop = new Set();
  const loop = alignLayerLoops(`channel ${head}`, head, layers, drop, diagnostics);

  // The voice, :pan, :vol and the other channel parameters are the channel's
  // registers, one of each: a parameter a higher-priority layer sets is that
  // layer's, and a lower layer's writes to it are dropped. One no higher layer
  // touches is the lower layer's to set, for every layer's notes.
  const owned = new Set();
  for (const { trackData } of layers) {
    const mine = new Set();
    for (const e of trackData.events) {
      const target = e.cmd.startsWith("PARAM_") ? e.args?.target : null;
      if (target == null) continue;
      if (owned.has(target)) drop.add(e);
      else mine.add(target);
    }
    for (const t of mine) owned.add(t);
  }
  resolveLayerNotes(layers, drop);

  // A layer's rests say nothing once the layers share one voice — a lower
  // layer's note may sound through a higher layer's rest and the other way
  // round — so the merged stream keeps none: its gaps are rests already (the
  // MMB exporter writes one wherever time passes without a note).
  const base = layers[0].trackData;
  base.events = layers
    .flatMap((l) => l.trackData.events)
    .filter((ev) => !drop.has(ev) && ev.cmd !== "REST")
    .sort((a, b) => a.tick - b.tick || (a === loop?.jump) - (b === loop?.jump));
  return base;
}

// One channel played under several names, each a part of its own
// (chips/parts.js `sharePrio`: the PC Engine's wave, noise and DDA on one
// channel): the tracks stay their own, and where their notes meet the
// :prio layering decides across them — a lower :prio first, at an equal one
// the part's sharePrio (pcm before noise before wave). A note starting under
// a higher one is dropped, one sounding when a higher one starts is cut.
export function shareChannelLayers(heads, layers, diagnostics) {
  layers.sort((a, b) => a.prio - b.prio || a.rank - b.rank);
  const drop = new Set();
  // Each track keeps its own loop: they stay apart, and every one must jump.
  alignLayerLoops(heads.join(" and "), heads[0], layers, drop, diagnostics, true);
  resolveLayerNotes(layers, drop);
  for (const { trackData } of layers) trackData.events = trackData.events.filter((ev) => !drop.has(ev));
}

// The layers' loops, made one (flattenPriorityLayers, shareChannelLayers): a
// counted loop is written out, and an endless one must loop over the same
// ticks on every layer that has one; the highest layer's MARKER and JUMP are
// kept (returned), the others' (unless `eachOwn`: tracks that stay apart
// keep theirs) and what any layer has past the end go into `drop`.
function alignLayerLoops(what, head, layers, drop, diagnostics, eachOwn = false) {
  // A counted loop compiles once, so after one a layer runs on pass-1 ticks
  // while its neighbours run on real ones: each layer's counted loops are
  // written out first (a `(go label N)` becoming the loop pair it stands for).
  // A label inside one is written out with it, once a pass: the first pass's
  // is the label (no endless jump reaches into a counted loop).
  for (const { trackData } of layers) {
    convertCountedJumps(trackData);
    if (trackData.events.some((e) => e.cmd === "LOOP_BEGIN")) {
      const labels = new Set();
      trackData.events = expandLoops(trackData.events)
        .filter((e) => e.cmd !== "MARKER" || !labels.has(e.args.id) && labels.add(e.args.id))
        .map((e) => (e.args ? { ...e, args: { ...e.args } } : e));
    }
  }

  // An endless loop (the song's `#loop … (go loop)`)
  // is the channel's, one: layers that loop must loop over the same ticks, and
  // the merged stream keeps the highest one's MARKER and JUMP. What any layer
  // has past the jump never plays.
  const loopOf = (evs) => {
    const jumps = evs.filter((e) => e.cmd === "JUMP");
    if (!jumps.length) return undefined;
    const marker = jumps.length === 1 && evs.find((e) => e.cmd === "MARKER" && e.args?.id === jumps[0].args?.to);
    return marker ? { from: marker.tick, to: jumps[0].tick, jump: jumps[0], marker } : null;
  };
  const looping = layers.map((l) => loopOf(l.trackData.events)).filter((x) => x !== undefined);
  let loop = null;
  if (looping.some((x) => x === null || x.from !== looping[0].from || x.to !== looping[0].to)) {
    pushDiag(
      diagnostics,
      "error",
      "E_PRIO_LAYER_LOOP",
      `the :prio layers on ${what} loop over different ticks; a channel has one loop — start and end it at the same tick on every layer that loops`,
      { line: 1, column: 1 },
      head,
    );
    for (const x of looping.slice(1)) if (x) drop.add(x.jump).add(x.marker); // one E_ is enough
  } else if (looping.length) {
    loop = looping[0];
    if (!eachOwn) for (const x of looping.slice(1)) drop.add(x.jump).add(x.marker);
    const jumps = new Set(looping.map((x) => x.jump));
    let lost = false;
    for (const { trackData } of layers) {
      for (const e of trackData.events) {
        if (jumps.has(e) || drop.has(e)) continue;
        const note = PRIO_NOTE_CMDS.has(e.cmd);
        if (e.tick > loop.to || (note && e.tick === loop.to)) { drop.add(e); lost ||= note; }
      }
    }
    if (lost) {
      pushDiag(
        diagnostics,
        "warning",
        "W_PRIO_LAYER_PAST_LOOP",
        `a :prio layer on ${what} has notes past the channel's loop end; they never play`,
        { line: 1, column: 1 },
        head,
      );
    }
  }
  return loop;
}

// The layers' notes, highest first, against the ones above them: a note
// starting while a higher one sounds goes into `drop`; one a higher one
// starts under before its end is cut there (its gate).
function resolveLayerNotes(layers, drop) {
  let occupied = []; // committed sounding intervals from higher-priority layers
  for (const { trackData } of layers) {
    const notes = trackData.events
      .filter((e) => PRIO_NOTE_CMDS.has(e.cmd) && !drop.has(e))
      .sort((a, b) => a.tick - b.tick);

    const committed = []; // this layer's sounding intervals
    const higher = intervalIndex(occupied);
    for (let i = 0; i < notes.length; i++) {
      const ev = notes[i];
      const t = ev.tick;
      // Suppressed: starts while a higher-priority note is sounding.
      if (higher.sounding(t)) {
        drop.add(ev);
        continue;
      }
      const rawEnd = t + prioNoteSpan(ev); // gate/len end (may be Infinity)
      const nextSame = notes[i + 1]?.tick ?? Infinity; // own retrigger ends it
      const nextHi = higher.nextStart(t); // next higher-priority onset
      // A higher-priority note interrupts before this note's natural end → cut
      // to silence (no release tail in this version).
      if (nextHi < rawEnd && nextHi < nextSame) ev.args.gate = nextHi - t;
      committed.push([t, Math.min(rawEnd, nextSame, nextHi)]);
    }
    occupied = [...occupied, ...committed];
  }
}

// Turn a counted backward jump — `(go label N)` -> JUMP { to, repeat } — plus
// its `#label` MARKER into the same LOOP_BEGIN/LOOP_END pair that `(x N …)`
// emits, so the loader's `_expandLoops` (nesting, count, (break)) handles both.
// Runs on a track's merged events, so the label and the `go` may come from
// different `(fmN …)` forms (mucom multi-line loops). Count-less JUMPs (infinite
// `(go label)` / `#loop`) are left untouched for the track-level loop.
export function convertCountedJumps(track) {
  const events = track.events;
  if (!events) return;
  // Left-to-right so an inner counted loop is converted before its outer one;
  // that claims inner (break) (LOOP_BREAK id:null) for the inner loop first.
  for (let j = 0; j < events.length; j++) {
    const ev = events[j];
    if (ev.cmd !== "JUMP" || ev.args?.repeat == null) continue;
    const id = ev.args.to;
    let m = -1;
    for (let k = j - 1; k >= 0; k--) {
      if (events[k].cmd === "MARKER" && events[k].args?.id === id) { m = k; break; }
    }
    if (m < 0) continue; // no backward marker — leave for validateTrack to flag
    events[m] = { ...events[m], cmd: "LOOP_BEGIN", args: { id } };
    events[j] = { ...ev, cmd: "LOOP_END", args: { id, repeat: ev.args.repeat } };
    for (let k = m + 1; k < j; k++) {
      if (events[k].cmd === "LOOP_BREAK" && events[k].args?.id == null) {
        events[k] = { ...events[k], args: { ...events[k].args, id } };
      }
    }
  }
}

// A track is one voice, and the IR is what plays: where the passes above
// leave timed events over one another — a `(delay …)` tap in a rest or
// longer than the gap to the next tap, a `:prio` layer's note under a higher
// layer's — the later event sounds and the earlier one's slot ends there. A
// length is cut at the next timed event (a gate that long is the length's),
// and an event starting on the next one's tick is not written.
const TIMED_CMDS = new Set(["NOTE_ON", "REST", "TIE", "PCM_NOTE_ON"]);
export function oneVoice(track) {
  const events = track.events ?? [];
  const kept = [];
  let next = Infinity;
  for (let i = events.length - 1; i >= 0; i--) {
    let ev = events[i];
    if (TIMED_CMDS.has(ev.cmd)) {
      const length = ev.args?.length ?? 0;
      const room = next - ev.tick;
      if (length > 0 && room >= 0 && room < length) {
        if (room === 0) continue;
        const { gate, ...args } = ev.args;
        ev = { ...ev, args: { ...args, length: room, ...(gate != null && gate < room ? { gate } : {}) } };
      }
      next = ev.tick;
    }
    kept.push(ev);
  }
  if (kept.length !== events.length || kept.some((e, i) => e !== events[events.length - 1 - i]))
    track.events = kept.reverse();
}

// A loop of one pass — `(x 1 …)`, `(go label 1)`, the passes a shuffled
// loop has left over — is its body: the IR holds no loop for it. Its (break)
// leaves on that pass, so what the body holds after it never plays: dropped,
// and what follows the loop moved up by its length (IR ticks are a first
// pass's, as the player's expansion counts them).
export function inlineOnePassLoops(track) {
  const events = track.events ?? [];
  const once = new Set(
    events.filter((e) => e.cmd === "LOOP_END" && (e.args?.repeat ?? 1) < 2).map((e) => e.args?.id));
  if (!once.size) return;
  const kept = [];
  let dead = null; // the break whose tail is being dropped: { id, tick }
  let shift = 0;
  for (const e of events) {
    const mine = LOOP_CMDS.has(e.cmd) && once.has(e.args?.id);
    if (dead !== null) {
      if (!mine || e.cmd !== "LOOP_END" || e.args.id !== dead.id) continue;
      shift += e.tick - dead.tick;
      dead = null;
    } else if (mine && e.cmd === "LOOP_BREAK") dead = { id: e.args.id, tick: e.tick };
    if (!mine) kept.push(shift ? { ...e, tick: e.tick - shift } : e);
  }
  track.events = kept;
}
const LOOP_CMDS = new Set(["LOOP_BEGIN", "LOOP_END", "LOOP_BREAK"]);

export function validateTrack(track, diagnostics) {
  const markers = new Map();
  const markerAt = new Map(); // id -> its MARKER event
  const pendingJumps = [];
  // The counted loops an event is written in, outermost first: a `go` and its
  // label are in the same one — the driver's loop is a stack its stream
  // pushes and pops in order (opcodes.md §3), which a jump over a loop's edge
  // would leave a pass short or an entry deep.
  const inside = [];
  const loopsOf = new Map(); // a MARKER or JUMP → the loops it is in
  const crossed = new Set(); // loops a mismatched end closed with its own
  const across = (e, what) =>
    pushDiag(diagnostics, "error", "E_GO_ACROSS_LOOP",
      `${what} crosses the edge of a counted loop: a go and its label are written in the same (x N …) or #label … (go label N)`,
      e.src, track.scoreChannel);

  for (const e of track.events) {
    if (e.cmd === "LOOP_BEGIN") inside.push(e.args?.id);
    else if (e.cmd === "LOOP_END") {
      const at = inside.lastIndexOf(e.args?.id);
      if (at === inside.length - 1) inside.pop();
      else if (at >= 0) {
        // It closes over loops still open: said once, here.
        across(e, "a counted loop");
        for (const id of inside.splice(at)) crossed.add(id);
      } else if (!crossed.has(e.args?.id)) across(e, "a counted loop");
    } else if (e.cmd === "MARKER" || e.cmd === "JUMP") loopsOf.set(e, inside.join(" "));
    if (e.cmd === "MARKER") {
      const id = e.args?.id;
      if (markers.has(id)) {
        pushDiag(
          diagnostics,
          "error",
          "E_MARKER_DUP",
          `Duplicate marker id: ${id}`,
          e.src,
          track.scoreChannel,
        );
      } else {
        markers.set(id, loopsOf.get(e));
        markerAt.set(id, e);
      }
    }
    if (e.cmd === "JUMP") {
      pendingJumps.push(e);
    }
  }

  for (const j of pendingJumps) {
    if (!markers.has(j.args.to)) {
      pushDiag(
        diagnostics,
        "error",
        "E_JUMP_UNRESOLVED",
        `Jump target marker not found: ${j.args.to}`,
        j.src,
        track.scoreChannel,
      );
    } else if (j.args.repeat == null && markers.get(j.args.to) !== loopsOf.get(j)) {
      across(j, `(go ${j.args.to})`);
    } else if (j.args.repeat == null && markerAt.get(j.args.to).tick === j.tick
      && track.events.indexOf(markerAt.get(j.args.to)) < track.events.indexOf(j)) {
      // An endless loop's pass has a length: one with none never moves on,
      // and nothing after it plays (the driver would spin in its frame).
      pushDiag(
        diagnostics,
        "error",
        "E_LOOP_NO_LENGTH",
        "an endless loop's pass takes no time here, so the track never moves on: give it a note, a rest or a wait",
        j.src,
        track.scoreChannel,
      );
    } else if (j.args.repeat != null) {
      // A counted `(go label N)` whose marker is ahead: its count is the
      // passes of the section from the label to it (convertCountedJumps), and
      // there is none. Drop it, so every JUMP in the IR is plain.
      track.events.splice(track.events.indexOf(j), 1);
      pushDiag(
        diagnostics,
        "error",
        "E_GO_FORWARD_COUNT",
        `(go ${j.args.to} ${j.args.repeat}) plays the section from #${j.args.to} to it ${j.args.repeat} times, so #${j.args.to} is written before it: a go ahead takes no count`,
        j.src,
        track.scoreChannel,
      );
    }
  }
}

// ── An inline sweep's :wait ────────────────────────────────────────────────
// `:wait` delays a curve wherever it is written (§11). A macro's and a
// stage's wait is the driver's, a note's word's the sampler's (per-note.js);
// an inline sweep's is this pass's: the sweep written `wait` later. Its event
// moves to the tick it starts at, and a note, a tie or a rest sounding there
// is cut in two at it — a note into itself and a TIE, as `c ~ :word (…) c`
// is written — since a note's length is one instruction to the driver, which
// reads nothing inside it. The event leaves here with no wait on it.
//
// `:wait key-off` is the key-off of the note the sweep is written at (the
// next one, written at a rest). A wait that does not end inside what it is
// written in — a counted loop's body up to its (break), the track up to a
// label, its jump or its end: where the track's flow may turn — never
// starts, as a macro's that outlasts its note does not: W_SWEEP_WAIT.
const TIMED = new Set(["NOTE_ON", "PCM_NOTE_ON", "REST", "TIE"]);
const WAIT_WALLS = new Set(["LOOP_BEGIN", "LOOP_END", "LOOP_BREAK", "MARKER", "JUMP"]);
const isNoteOn = (e) => e.cmd === "NOTE_ON" || e.cmd === "PCM_NOTE_ON";
const stopOf = (e) => e.tick + (e.args?.length ?? 0);

// `ev` put where the track's time reaches `tick`, among events[from, end):
// before the note, tie or rest that starts there, one sounding there cut.
function placeAtTick(events, ev, tick, from, end) {
  ev.tick = tick;
  for (let k = from; k < end; k++) {
    const e = events[k];
    if (!TIMED.has(e.cmd) || stopOf(e) <= tick) continue;
    if (e.tick >= tick) return void events.splice(k, 0, ev);
    // Cut: what rode `e` and is due after the cut goes on with its rest.
    const rest = {
      tick, cmd: e.cmd === "REST" ? "REST" : "TIE", args: { length: stopOf(e) - tick }, src: e.src,
      ...(e._edit ? { _edit: e._edit } : {}),
    };
    e.args.length = tick - e.tick;
    // A sample note's gate is its own while it ends inside it (notes.js).
    if (e.cmd === "PCM_NOTE_ON" && e.args.gate >= e.args.length) delete e.args.gate;
    let j = k + 1;
    const later = [];
    while (j < end && !TIMED.has(events[j].cmd) && !WAIT_WALLS.has(events[j].cmd)) {
      if (events[j].tick > tick) { later.push(...events.splice(j, 1)); end--; } else j++;
    }
    events.splice(j, 0, ev, rest);
    end += 2;
    for (const x of later) { placeAtTick(events, x, x.tick, j + 1, end); end++; }
    return;
  }
  events.splice(end, 0, ev);
}

// Where the note at events[i] keys off: its gate, else its end through its ties.
function keyOffTick(events, i, end) {
  const note = events[i];
  if (note.args.gate === 0) return null; // held: no key-off
  if (note.args.gate != null) return note.tick + note.args.gate;
  let stop = stopOf(note);
  for (let k = i + 1; k < end; k++) {
    const e = events[k];
    if (e.cmd === "PCM_NOTE_OFF") return e.tick;
    if (e.cmd === "TIE") stop = stopOf(e);
    else if (TIMED.has(e.cmd)) break;
  }
  return stop;
}

// An inline sweep's stochastic :hold written in the other unit than its :len
// (frames against ticks): its share of the length at the tempo where the sweep
// is written, as a macro's is at its note's (length.js resolveCurveHold).
export function resolveSweepHolds(events, bpmAt) {
  for (const ev of events) if (ev.args?.holdLen) resolveCurveHold(ev.args, bpmAt(ev.tick));
}

/** @param ticksOf (frames, tick) => ticks: an `Nf` / `Nms` wait at the tempo there */
export function placeSweepWaits(events, ticksOf, diagnostics, trackName) {
  const waiting = events.filter((e) => INLINE_SWEEP_CMDS.has(e.cmd)
    && (e.args?.waitTicks != null || e.args?.waitFrames != null || e.args?.waitKeyOff));
  for (const ev of waiting) {
    const { waitTicks, waitFrames, waitKeyOff } = ev.args;
    for (const k of ["waitTicks", "waitFrames", "waitKeyOff"]) delete ev.args[k];
    const i = events.indexOf(ev);
    events.splice(i, 1);
    let end = i;
    while (end < events.length && !WAIT_WALLS.has(events[end].cmd)) end++;
    let due = null;
    if (waitKeyOff) {
      const n = events.findIndex((e, k) => k >= i && k < end && isNoteOn(e));
      if (n >= 0) due = keyOffTick(events, n, end);
    } else due = ev.tick + Math.max(0, Math.round(waitTicks ?? ticksOf(waitFrames, ev.tick)));
    const reach = events.slice(i, end).reduce((t, e) => (TIMED.has(e.cmd) ? Math.max(t, stopOf(e)) : t), ev.tick);
    if (due === null || due > reach) {
      pushDiag(diagnostics, "warning", "W_SWEEP_WAIT",
        due === null
          ? "the sweep's :wait key-off has no key-off to wait for (no note after it here, or one held), so it never starts"
          : "the sweep's :wait runs past the end of what it is written in (a loop's body, a (break), a label, the track), so it never starts",
        ev.src, trackName);
      continue;
    }
    placeAtTick(events, ev, due, i, end);
  }
}
