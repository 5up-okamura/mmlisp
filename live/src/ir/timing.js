// The IR's time: frame rates, the key-off lead and order epsilon, a held
// note's frame count, a track's loops expanded, a macro's frames, the ticks
// an event plays.

import { sampleCurveUnit } from "./curves.js";

// ---------------------------------------------------------------------------
// Timing constants
// ---------------------------------------------------------------------------

// The video standard's frame rate, which is the driver's whole clock: a track
// advances by a per-frame tick increment and every macro, sweep and delay is
// counted in frames (driver.md §3). A score is COMPILED for one of these and
// the MMB says which (mmb.md §4, PAL_TIMEBASE) — the driver itself only counts
// frames, so the rate lives in the numbers the exporter bakes, never at
// runtime. Authoring is NTSC; PAL is an export target.
export const FRAME_HZ_NTSC = 60;
export const FRAME_HZ_PAL = 50;

// Ticks to a quarter note.
export const PPQN = 96;

export function gcd(a, b) {
  a = Math.abs(a); b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

// Lead time in seconds before gate boundary for FM key-off writes.
// Gives the FM envelope time to start decaying before the note technically ends.
export const KEY_OFF_LEAD_SECS = 0.005;

// Ordering margin for a key-off that lands on the note-on it must precede: a
// microsecond, far below the frame the driver works in and far below anything
// audible, but far above the float noise in tick→time arithmetic. It only
// keeps the two $28 writes in order for a time-sorted consumer — the
// separation the chip needs to re-attack (it latches key state once per
// 18.77 µs slot round) comes from the write path itself, which spends 48
// internal cycles per register write.
export const KEY_ORDER_EPS_SECS = 1e-6;


// Sentinel frame count used for hold notes (gateTicks === 0).
// Macros continue until triggerKeyOff() is called at runtime.
export const HOLD_FRAMES = 0x7fffffff;

// A track's counted loops (LOOP_BEGIN … LOOP_END, with (break)) written out:
// one pass after another, each event re-ticked, and what follows a loop
// shifted by its full expanded duration. The player plays a track this way;
// the compiler expands :prio layers with it before merging them.
export function expandLoops(events) {
  // One-pass finite expansion with correct tick re-basing.
  // Events that follow a loop block are shifted forward by the full loop
  // duration (count * bodyDuration) so they play after all repetitions,
  // not interleaved with early repetitions.

  function findFinalPassBreak(loopBody, loopId) {
    let depth = 0;
    for (let i = 0; i < loopBody.length; i++) {
      const ev = loopBody[i];
      if (ev.cmd === "LOOP_BEGIN") {
        depth++;
        continue;
      }
      if (ev.cmd === "LOOP_END") {
        if (depth > 0) depth--;
        continue;
      }
      if (depth === 0 && ev.cmd === "LOOP_BREAK" && ev.args?.id === loopId) {
        return { index: i, tick: ev.tick };
      }
    }
    return null;
  }

  // Returns { events, extra } where `extra` is how much longer the expanded
  // list is than the compressed input (the accumulated loop-expansion shift).
  // `extra` is what lets an OUTER loop offset its repetitions by the inner
  // body's *expanded* duration — without it, nested loops overlap.
  function expand(evList, depth) {
    if (depth > 8) return { events: [], extra: 0 }; // safety guard
    const out = [];
    let j = 0;
    let tickOffset = 0; // accumulated tick shift from all loops processed so far

    while (j < evList.length) {
      const ev = evList[j];
      if (ev.cmd === "LOOP_BEGIN") {
        // Find matching LOOP_END (ignoring nested pairs)
        let k = j + 1;
        let depth2 = 0;
        while (k < evList.length) {
          if (evList[k].cmd === "LOOP_BEGIN") depth2++;
          if (evList[k].cmd === "LOOP_END") {
            if (depth2 === 0) break;
            depth2--;
          }
          k++;
        }
        const loopBody = evList.slice(j + 1, k);
        const count = evList[k]?.args?.repeat;
        const loopId = ev.args?.id;

        // Derive body duration from LOOP_BEGIN / LOOP_END ticks for accuracy.
        // Falls back to first/last body event ticks if LOOP_END tick is missing.
        const loopBeginTick = ev.tick;
        const loopEndTick =
          evList[k]?.tick ??
          (loopBody.length > 0
            ? loopBody[loopBody.length - 1].tick
            : loopBeginTick);
        const bodyDuration = loopEndTick - loopBeginTick;
        const finalBreak = findFinalPassBreak(loopBody, loopId);
        const finalBodyDuration =
          finalBreak != null
            ? Math.max(0, finalBreak.tick - loopBeginTick)
            : bodyDuration;

        // Expand once; the EXPANDED body may be longer than bodyDuration when
        // it contains its own loops, so reps must advance by repDur, not by the
        // compressed bodyDuration (otherwise repetitions overlap → desync).
        const full = expand(loopBody, depth + 1);
        const repDur = bodyDuration + full.extra;
        const final =
          finalBreak != null
            ? expand(loopBody.slice(0, finalBreak.index), depth + 1)
            : full;
        const finalRepDur = finalBodyDuration + final.extra;

        for (let rep = 0; rep < count; rep++) {
          const body = rep === count - 1 ? final.events : full.events;
          for (const bodyEv of body) {
            out.push({
              ...bodyEv,
              tick: bodyEv.tick + tickOffset + rep * repDur,
            });
          }
        }

        // Shift following events by the loop's full expanded duration.
        const totalLoopDuration =
          count > 0 ? (count - 1) * repDur + finalRepDur : 0;
        tickOffset += totalLoopDuration - bodyDuration;
        j = k + 1; // skip past LOOP_END
      } else if (ev.cmd === "LOOP_BREAK") {
        // LOOP_BREAK is structural; it is consumed during expansion.
        j++;
      } else {
        // Apply accumulated offset so post-loop events play after all reps
        out.push({ ...ev, tick: ev.tick + tickOffset });
        j++;
      }
    }
    return { events: out, extra: tickOffset };
  }

  return expand(events, 0).events;
}

/** A tick length as frames at `bpm` on a `frameHz` clock: at least one. */
export function ticksToFrames(ticks, bpm, frameHz) {
  return Math.max(1, Math.round((Number(ticks) * frameHz * 60) / (bpm * PPQN)));
}
/** A frame count as ticks at `bpm` on a `frameHz` clock: at least one. */
export function framesToTicks(frames, bpm, frameHz) {
  return Math.max(1, Math.round((Number(frames) * bpm * PPQN) / (frameHz * 60)));
}
/**
 * A tempo sweep's length in frames: its ticks at the average tempo — the
 * driver interpolates the tick increment linearly, so the average keeps the
 * sweep's musical length.
 */
export function tempoSweepFrames(len, from, to, frameHz) {
  return ticksToFrames(len, Math.max(1, (from + to) / 2), frameHz);
}

// The tempo over a run of events, as the driver's clock moves (mmlispseq.c):
// points { tick, bpm }, each holding to the next — a set at its tick, a
// sweep a point a frame, a set ending a sweep under way; at one tick the last
// written stands. The ticks are the events': a reader that wants the tempo a
// loop's later pass plays at hands the events as played (trackFlow).
// `forced(ev)` marks a write's first point for the caller (midi-plan).
export function tempoMap(allEvents, frameHz = FRAME_HZ_NTSC, forced = () => false) {
  const evs = allEvents.filter((e) => e.cmd === "TEMPO_SET" || e.cmd === "TEMPO_SWEEP").sort((a, b) => a.tick - b.tick);
  const opening = evs.find((e) => e.tick === 0 && e.cmd === "TEMPO_SET")?.args?.bpm ?? 120;
  let pts = [{ tick: 0, bpm: opening }];
  for (const e of evs) {
    pts = pts.filter((p) => p.tick < e.tick); // a set cancels what was ahead of it
    if (e.cmd === "TEMPO_SET") {
      const bpm = Number(e.args?.bpm);
      if (bpm > 0) pts.push({ tick: e.tick, bpm, forced: forced(e) });
      continue;
    }
    const { from, to, len, curve = "linear", params } = e.args ?? {};
    if (!(from > 0) || !(to > 0) || !(len > 0)) continue;
    // The length as frames at the average tempo, as the driver counts it.
    const frames = tempoSweepFrames(len, from, to, frameHz);
    let t = e.tick;
    for (let i = 0; i < frames && t < e.tick + len; i++) {
      const bpm = from + (to - from) * sampleCurveUnit(curve, frames <= 1 ? 1 : i / (frames - 1), params);
      pts.push({ tick: t, bpm, forced: i === 0 && forced(e) });
      t += (bpm * PPQN) / 60 / frameHz;
    }
    pts.push({ tick: e.tick + len, bpm: to });
  }
  if (!pts.length || pts[0].tick > 0) pts.unshift({ tick: 0, bpm: opening });
  // Same tick: the last write stands.
  const merged = [];
  for (const p of pts) {
    if (merged.length && Math.abs(merged.at(-1).tick - p.tick) < 1e-9) merged[merged.length - 1] = { ...p, forced: p.forced || merged.at(-1).forced };
    else merged.push(p);
  }
  let sec = 0;
  for (let i = 0; i < merged.length; i++) {
    merged[i].sec = sec;
    const next = merged[i + 1];
    if (next) sec += ((next.tick - merged[i].tick) * 60) / (merged[i].bpm * PPQN);
  }
  return tempoClock(merged);
}

// A tempo map's clock from its points ({ tick, bpm, sec }, in order): the
// tempo at a tick, a tick's time and a time's tick. The points are data — a
// plan carries them across a worker (midi-plan.js) — the clock is made here.
export function tempoClock(points) {
  const segAt = (key, v) => {
    let lo = 0, hi = points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (points[mid][key] <= v) lo = mid;
      else hi = mid - 1;
    }
    return points[lo];
  };
  return {
    points,
    opening: points[0].bpm,
    bpmAt: (tick) => segAt("tick", Math.max(0, tick)).bpm,
    secAt: (tick) => { const p = segAt("tick", tick); return p.sec + ((tick - p.tick) * 60) / (p.bpm * PPQN); },
    tickAt: (s) => { const p = segAt("sec", s); return p.tick + ((s - p.sec) * p.bpm * PPQN) / 60; },
  };
}

// The song's tempo: its tracks' writes — an effect's part has a clock of its
// own (def-se), and its tempo is no song's. `opening`: the last written at
// tick 0, in track order. The map is in the ticks the song plays at: a tempo
// written after an `(x 4 …)` comes when the four passes have played, on
// every track. `bpmAt(tick, track)` takes a tick as `track` writes it (an
// event's own) and reads the map where that tick first plays; with no track,
// a played tick. (A loop's later passes have the first's: a note in a folded
// loop is written once.)
export function songTempo(tracks, frameHz) {
  const song = (tracks ?? []).filter((t) => !t.se);
  const has = (test) => song.some((t) => (t.events ?? []).some(test));
  // Written and played ticks part only past a loop or a jump, and matter
  // only to a tempo written after the top.
  if (!has((e) => (e.cmd === "TEMPO_SET" || e.cmd === "TEMPO_SWEEP") && e.tick > 0)
    || !has((e) => e.cmd === "LOOP_BEGIN" || e.cmd === "JUMP")) {
    const map = tempoMap(song.flatMap((t) => t.events ?? []), frameHz);
    return { ...map, bpmAt: (tick) => map.bpmAt(tick) };
  }
  const flows = new Map(song.map((t) => [t, trackFlow((t.events ?? []).map((e) => ({ ...e, _written: e.tick }))).events]));
  const map = tempoMap([...flows.values()].flat(), frameHz);
  // A track's written ticks → how much later they first play, in steps.
  const steps = new Map();
  const playedAt = (track, tick) => {
    if (!flows.has(track)) return tick;
    if (!steps.has(track)) {
      const s = [];
      let last = -1;
      for (const e of flows.get(track)) {
        if (e._written <= last) continue; // a later pass, or the same tick
        last = e._written;
        if (!s.length || s.at(-1)[1] !== e.tick - e._written) s.push([e._written, e.tick - e._written]);
      }
      steps.set(track, s);
    }
    return tick + (steps.get(track).findLast(([written]) => written <= tick)?.[1] ?? 0);
  };
  return { ...map, bpmAt: (tick, track) => map.bpmAt(track ? playedAt(track, tick) : tick) };
}
// (The opening alone: the writes at tick 0, with no track played out — the
// page asks on every compile.)
export const openingBpm = (ir) =>
  tempoMap((ir?.tracks ?? []).filter((t) => !t.se).flatMap((t) => (t.events ?? []).filter((e) => !e.tick))).opening;

// A track's events in the order they play — the driver's reading of its
// stream (mmlispseq.c): the counted loops written out (expandLoops), a
// `(go label)` followed where it is reached, each event on the tick it plays
// at. A jump ahead leaves out what it passes; the first jump that lands on
// something played already closes the track's loop, and what is written past
// it never plays. `loop`: the label's place in `events` (the loop resumes AT
// the label: what is written before it on its tick ran once) and the ticks
// it goes round, or null for a track that ends. A label written out once a
// pass by a counted loop is the copy the jump follows.
export function trackFlow(events) {
  const flat = expandLoops(events ?? []).sort((a, b) => a.tick - b.tick);
  const isMark = (e, id) => e.cmd === "MARKER" && e.args?.id === id;
  const out = [];
  const placed = new Map(); // an index of `flat` → its place in `out`
  let shift = 0; // written tick − played tick
  let loop = null;
  for (let i = 0; i < flat.length; i++) {
    const e = flat[i];
    placed.set(i, out.length);
    out.push(shift ? { ...e, tick: e.tick - shift } : e);
    if (e.cmd !== "JUMP") continue;
    const id = e.args?.to;
    let m = -1;
    for (let k = i - 1; k >= 0 && m < 0; k--) if (isMark(flat[k], id)) m = k;
    for (let k = i + 1; k < flat.length && m < 0; k++) if (isMark(flat[k], id)) m = k;
    if (m < 0) continue; // no such label (E_JUMP_UNRESOLVED): played on
    const at = e.tick - shift;
    if (placed.has(m)) {
      const startIndex = placed.get(m);
      loop = { startIndex, fromTick: out[startIndex].tick, toTick: at, label: id };
      break;
    }
    shift = flat[m].tick - at;
    i = m - 1;
  }
  const endTick = out.reduce((end, e) => Math.max(end, e.tick + (Number(e.args?.length) || 0)), 0);
  return { events: out, loop, endTick };
}

/**
 * A note's macro (`NOTE_ON`'s velMacro, wave) as the frames a key plays, for a
 * note whose length nobody knows yet: `held`, a value a frame while the key is
 * down (null: no change), going round from `loop` when it runs out (null: it
 * stays at its last), and `released` from the key's letting go. The player
 * schedules a note's macros ahead, to its gate; a key has none.
 */
export function macroFrames(spec) {
  if (spec.type === "steps") {
    const end = spec.releaseIndex ?? spec.steps.length;
    return { held: spec.steps.slice(0, end), loop: spec.loopIndex ?? null, released: spec.steps.slice(end) };
  }
  const held = [], released = [];
  let loop = null, out = held;
  for (const stage of spec.stages) {
    if (stage.waitKeyOff) { out = released; continue; }
    if (stage.loop) loop = out.length;
    const last = Math.max(1, stage.frames - 1);
    for (let i = 0; i < stage.frames; i++)
      out.push(stage.from + (stage.to - stage.from) * sampleCurveUnit(stage.curve, i / last));
  }
  return { held, loop, released };
}

// Ticks a track takes to play once through, to its end or to where it goes
// round. (The MCP's mmlisp_check summary, Tools > Lessons' sameLength.)
export const playedTicks = (events) => trackFlow(events).endTick;

// A song rendered once to a file (WAV, stems, the GM render): a one-shot to
// its end; a looping one its intro and first pass as played, the loop twice
// more and a fade over the last `fadeSec` — { totalSec, fadeStartSec (null
// for a one-shot), tile(events) }: `tile` the events ({ sec, … }) with the
// loop's body twice more, cut where the fade ends. A chip's register writes
// are absolute, so its body written again is the loop again.
export const LOOP_FADE_SEC = 4;
export function renderSpan(loopStartSec, endSec, fadeSec = LOOP_FADE_SEC) {
  if (loopStartSec == null) return { totalSec: endSec, fadeStartSec: null, tile: (events) => events.slice() };
  const P = endSec - loopStartSec, totalSec = endSec + P + fadeSec;
  return {
    totalSec,
    fadeStartSec: endSec + P,
    tile(events) {
      const body = events.filter((e) => e.sec >= loopStartSec && e.sec < endSec);
      const out = events.slice();
      for (let k = 1; k <= 2; k++) for (const e of body) if (e.sec + k * P < totalSec) out.push({ ...e, sec: e.sec + k * P });
      return out;
    },
  };
}
