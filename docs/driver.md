# MMLispDRV Architecture — 68k sequencer + Z80 DAC/write engine

MMLispDRV plays MMB v0.4 (`docs/mmb.md`, `docs/opcodes.md`) on a Mega Drive. The
68000 runs the sequencer; the Z80 keeps the DAC clock and puts the sequencer's
chip writes on the YM2612. This document defines both halves, the interface
between them (§6), and the interactive-playback model the language is built
around (§2).

## 1. Role and Constraints

Two processors:

- **68000 — the sequencer and the host.** Walks the MMB, runs the tick
  accumulators, dispatch, sweeps and macros, composes levels and pitch, and
  renders each frame into a list of register writes and PCM commands (§4). The
  host glue turns that frame into `{op, val}` pairs, writes them into Z80 RAM
  in one bus grab a frame from the vertical interrupt (§6.6), and writes the
  PSG itself. The MMB lives in 68k ROM and is read as a plain byte array.
- **Z80 — the engine.** Plays one to three PCM voices through the fm6 DAC on a
  fixed clock taken from its own instruction stream, and consumes the pairs:
  YM2612 register writes and the PCM voices' state (§5). There is an engine
  image per PCM voice count, single-bank or multi-bank and NTSC or PAL, each
  at its own rate; the score's header names the one it plays on. It evaluates nothing: every value arrives register-ready.

**Who keeps which clock.** The DAC's sample clock is the Z80's instruction
stream — no interrupt and no timer. The music's frame clock is the 68000's
video clock (SGDK's `vtimer`): the sequencer renders ahead and the pumps
release each frame when its time has come (§3.1), so a late main loop delays
nothing that was ready.

Design principles (working agreements applied to the driver):

- **Pointer walking only.** The MMB is decoded in place; no parsing pass, no
  unpacking, no allocation.
- **The engine stays dumb.** All computation that can happen at compile time
  does: BPM → tick increments, note names → MIDI numbers, Hz → Timer A
  periods, a curve → an integer shape or a sampled table, PCM pitch → per-note baked
  samples. Everything else happens on the 68000, including all runtime
  computation the score needs (health → volume, speed → pitch, §6.5).
- **Determinism.** Frame-by-frame register output is a pure function of
  (MMB bytes, host command history). The JS reference and the 68k C produce
  identical write logs, and the engine reproduces the writes it is handed and
  the DAC stream its state implies (§12).

### 1.1 Why the work is split this way

The sequencer and a PCM mixer do not fit one Z80: a sounding PCM voice costs a
large, fixed share of every sample period, and the sequencer's worst frames
need most of a frame on their own. The 68000 has the cycles, a hardware
multiplier and direct ROM access, so it takes every decision; the Z80 keeps
only the work that must be exactly periodic — the DAC — and the chip writes
that must not disturb it.

The YM2612 writes go through the Z80 rather than straight from the 68000
because the 68000 would have to hold the Z80's bus for every write and its
BUSY wait, which stops the DAC. Pairs are copied in short grabs; a grab is a
bus stop, and no stop is repaid (§5.1). The PSG is on the VDP's bus, so the
68000 writes it directly and stops nothing.

### 1.2 Fixed limits

**8-bit DAC output** (YM2612), **one to three PCM voices** (an engine image
per count and bank model, §5), **no runtime pitch** (PCM is baked per note at the image's
rate by the exporter, §14.2), **single-bank or multi-bank samples** (§5.4), and
**bus stops**: the 68000's grabs and SGDK's own halts around joypad reads and
VBlank DMA stop the Z80, and the DAC runs slow by the time the bus was held
(`drv/sgdk/README.md`, "Bus stops that are not the driver's").

## 2. Interactive Playback Model

### 2.1 Goal

MMLisp is not a fixed-BGM driver. The target is a **DJ-style continuous
audio environment**: scene transitions flow without silence gaps — a title
sting's release tail decays under the incoming stage music; boss → clear →
next-stage transitions crossfade rather than cut. Tempo does **not** need
to match between scenes: tracks from different scores run at their own BPM
independently (hence per-track tick accumulators, §3).

### 2.2 Track lifetime — channel ownership

The unit of runtime control is the **track**, not the score. A score is a
named collection of tracks; the game starts and stops tracks individually
(`MMLisp_startTrack` / `stopTrack` / `fadeTrack`, §6.5).

**Channel ownership rule:** when a newly started track claims a channel
already owned by a running track, the running track is released on that
channel — with its release tail if the voice defines one (key-off, envelope
runs out), otherwise immediately. The owner is found by walking the tracks:
the running, unsuspended track on that channel. A PCM voice is such a channel
too (`owned_ch`).

**Claiming a channel wipes its modulators.** The new owner finds the channel's
macro binds cleared, its running macro slots dropped and its sweep slots
cancelled, along with the level reset above. Macros and sweeps are channel
state, not track state, so without this an evicted part's vibrato would go on
playing whatever took the channel. **Stopping** a track deliberately does not
do this: a release-region macro (`#rel`) runs entirely after key-off and *is*
the decay tail (§13.2). Claiming is the line, because the new owner is a
different part.

**Exception — the FM3 shared channel.** Channel 2 is exempt from eviction:
`fm3`, `fm3-csm` and `fm3-csm-rate` all sit on it and legitimately coexist
(§13.4, §9), so a second track claiming channel 2 keeps both rather than
releasing the first; CH3 is arbitrated as one group (`ch3_group`). The
first claimant owns the shared level state. (`fm3-1`–`fm3-4` live on ids
16-19, which carry no channel block and never arbitrate.)

### 2.3 Layering and scene transitions

**One score is loaded at a time, and that is a property of the sequencer, not
just of the host.** A track control block holds an *offset* into the
sequencer's single event stream (`event_offset`, `pc`), and the voice table,
macro table, sample entries and tempo increment all live on the sequencer
beside it — so two MMBs cannot be resident at once without moving that state to
the track (or to a per-score struct the track points at). `MMLisp_loadScore`
resets everything, and cross-score transitions are not available (§11).

Within a score, a transition is started and faded per track:

```c
MMLisp_startTrack(TRACK_B1);
MMLisp_startTrack(TRACK_B2);
MMLisp_fadeTrack(TRACK_A1, 60);   /* 60 frames ≈ 1 s */
MMLisp_fadeTrack(TRACK_A2, 60);
```

Both sides of such a transition are resident on different channels, and a
track is a channel — a score using every channel the machine has is sixteen
tracks — so an in-score cross-fade is only possible when each side uses at
most half the machine.

**Several songs** are several MMBs, one resident at a time; a song change is a
`MMLisp_loadScore`, which stops the music, resets the sequencer (the val
slots go back to their inits) and primes the new score. What songs share is
the **sample bank**: `MMLisp_setSampleBank` is remembered and re-published by
every load. `drv/tools/bundle.mjs` builds a set of scores against one bank —
every sample any song plays numbered once, deduplicated by content — and
encodes every song for one engine image, so the load never reboots the Z80
(§5). A score's sound effects are tracks of that score (§2.5), so a bundled
song carries its effect tracks itself, and only the bank is shared.

### 2.4 `len=0` — indefinite hold

A NOTE_ON with duration byte 0x00 keys on and **suspends the track's
dispatcher** until the host calls `MMLisp_keyOff` (on the channel) or
`MMLisp_stopTrack`. Use cases: state-length sound effects (engine rumble,
charge-up), pad chords under a scene, PCM loops held open. Sweeps/macros
already running on the channel keep running while held.

### 2.5 Sound effects

An SE is a `(def-se name …)` (language.md §9.3): a short score in the same
language whose **parts** are tracks of the score, each on the channel it takes
from the song. The compiler lays them out after the song's tracks, flags them
(`isSe`, mmb.md §6) and lists them in the SE_TABLE (mmb.md §16), so they are
never started with the song (`MMLisp_startSong`) and the game plays one by
**number** — `MMLisp_playSe(SE_JUMP)` (§6.5), the constant install-sgdk writes
to `inc/mmlisp_se.h`. A bundle gives every song the same effects file
(`"se"`), so the numbers are the same in every song. Every part starts as an
SE at the def-se's `:prio`, or the one the host passes. It is sequencer work —
arbitration, suspend and restore — and lives on the 68000.

**An effect keeps its own clock.** A part's TEMPO_SET (the def-se's `:tempo`,
120 by default, emitted at its tick 0) sets that track's own increment, not
the song's, so an effect sounds the same in every song and under any tempo
change; a tick-clocked macro on its channel counts the part's ticks (§13.2).

**Suspend, not evict.** The BGM owner is **suspended**: it does not own its
channel, and it **plays on, unheard**. Its live channel state is copied into a
**ghost** of the channel first (one per register channel, `MMLGhost`): the FM
channel's structured shadow — the patch as whatever last wrote it left it (a
voice, a partial `def-fm`, a mid-song `:tl1` or `:pan`), note, vel/vol, gate,
pitch, key state — or the PSG channel's, and on noise the mode; the channel's
two sweep slots and macro binds. Then the channel is silenced and the SE starts
as any track does (§4.2, level state reset). From there the part keeps its
clock: it dispatches, its gates run out, its sweeps and a fade move on — into
the ghost. The ghost and the live channel trade places only around what the
part does to its channel (a dispatch, a gate's key-off, a sweep step, a fade
step), and while they are traded every write addressed to that channel — its
`$30`-`$B6` registers, its `$28` key edges, its PSG latch and data bytes — is
dropped; the song-wide registers and the other channels' go out. A
`:master` it writes is the song's as any part's is: every channel takes it at
once, the effect on its own channel too (the ghost is traded back for the
recompose), and the ghost's levels at the restore. A ghost runs
no macros: its binds are kept, and the restore re-instantiates them. So a
part's loop, its tempo changes and its `$slot` reads land when the song has
them, and after the effect it is in time with the rest of the song.

**Restore puts the state back, not the sound.** When the SE ends — its own
END_OF_TRACK, or `MMLisp_stopTrack` for a held or looping SE — the ghost's
state goes back on the channel: on FM the patch (change-only against the
structured shadow, as VOICE_SET applies a voice, then `$B4`) and the carrier
level, the levels, pitch and gate; on the PSG the levels, pitch and, on
noise, the mode; on a PCM voice its levels and the track's own points; on
every channel the sweeps, from where they went on to, and the macro binds.
Nothing is keyed: a note the part still holds stays silent, and the part
sounds again from its next note, which starts its macros as any note-on does
(§13.1). An FM envelope cannot resume mid-way, a PSG `:vel` envelope or a
sample's head would start over, so a re-attack would only be a new attack the
music never wrote — the composer keeps a held note from under an effect. (A
`:len 0` hold stays silent until its key-off and the part's next note.) A part
that ended under the effect leaves the channel as the effect left it. Gates:
`p3-se-patch` (claim-gate compares the patch before and after) and
`p3-se-ghost` (from the part's next note on, the stream is the song's as if
the effect had never fired; its held note is not keyed at the restore).

**Priority.** Against an SE already on the channel, a lower-priority SE is
**dropped, without touching the one playing**; an equal or higher one
preempts it and inherits its restore duty, so the BGM returns only after the
**last** SE ends. Priorities are 0-255: the def-se's, or the host's. Each part
of a multi-channel effect is arbitrated on its own channel.

**PCM.** A PCM voice is a channel a track owns like any other (`owned_ch`):
a PCM SE suspends the song's part there into the voice's ghost, the part's
PCM commands are dropped while it plays (`pcm_emit`, as `ym` drops a
register write), and the restore is the one above. Gate: `p3-se-pcm-macro`
(claim-gate: from the part's next note the song as if the effect never
fired; its levels back, the loop it cut not started again). The DAC's pan is
the effect's while it plays and the song's at its end (§14).

**Modulators change hands with the channel.** The SE's claim wipes the
channel's macro binds and sweeps like any claim (§2.2), so the displaced part's
vibrato does not play the SE; the ghost carries them, and the restore puts
them back, unstarted: the part's next note-on starts them (§13.1). The SE's
own binds and sweeps go the same way at the restore.

**Not on CH3.** Channel 2 and its operator and CSM tracks (`fm3-1..4`,
`fm3-csm`, `fm3-csm-rate`) share one mode register, Timer A and the channel's
patch, chip-wide state a part playing on unheard could not keep apart from an
effect's, so an effect has no part there: the compiler refuses one
(`E_SE_PART`). CH3's tracks are also outside the ownership rule — they share
the channel, so starting one evicts no other.

An effect does not write `:master` or `:lfo-rate` — the song's fader and the
chip's one LFO, which nothing would put back — and the compiler refuses them
in a def-se (`E_SE_PART`).

Gates `tests/m3-se.mmlisp` (FM, PSG and PCM steals) and `m3-se-prio.mmlisp`
(steal, preempt, drop, restore after the last) pin the lifecycle, the
`p3-claim-*` pairs pin the modulator rule (§12.2a), `p3-se-ghost` the part
that plays on under an effect, `p3-se-ghost-master` and `p3-se-pcm-master`
its `:master` (the effect follows it as it does another part's, a PCM voice's
hard mute too), and `p3-se-def` pins def-se: by number, two
parts under one, its own tempo, stopped early.
`drv/sgdk/example` plays all three kinds from a pad.

## 3. Timing

### 3.1 Clocks and accumulators

**The frame clock is the 68000's.** `MMLisp_frame()`, called once per frame
from the game's main loop, renders each frame `MMLISP_LEAD` (default 2) frames
before its time into the pair queue. The pumps (§6.6) send only the frames
whose time has come, counted from SGDK's `vtimer`. A main loop that runs late
renders the missed frames on its next call; one that falls more than three
frames behind is taken as a stop (a load, a pause screen) and moves the time
base, so the music pauses rather than bursting through the missed frames.

Each rendered frame, every active track advances by its tempo increment in an
**8.8 fixed-point tick accumulator**:

```
acc += increment            ; u16 + u16, 8.8
while (acc >= 0x100):       ; integer part ≥ 1
    acc -= 0x100
    advance_one_tick(track) ; count down wait; dispatch events at 0
```

`increment = round(bpm × 96 × 256 / 3600) = round(bpm × 512 / 75)`
(precomputed at compile time; mmb.md §7.5).

**The DAC clock is the Z80's** (§5.1) and does not depend on the 68000 at all.

### 3.2 Why 8.8, and the error budget

PPQN 96 at 60 fps gives fractional ticks per frame for almost every tempo
(120 BPM → 3.2 ticks/frame). With an 8.8 accumulator:

- **Accumulation is exact.** Integer adds only — the fractional part is
  never discarded, so over any loop of N frames the track advances exactly
  `N × increment / 256` ticks. Every loop pass reproduces the identical
  tick-to-frame pattern: **zero drift over loops**, and two tracks at the
  same increment can never diverge.
- **The only error is the one-time rounding of the increment**, bounded by
  0.5/256 tick per frame. This is a constant tempo offset, not accumulating
  jitter: relative tempo error ≤ 0.5 / increment.
  - 120 BPM: increment 819.2 → 819, error 0.024% ≈ **14.6 ms per minute**.
  - Worst case at ≥ 60 BPM (increment ≥ 410): ≤ 0.122% ≈ **73 ms/min**.
  - Exact (zero error) whenever BPM is a multiple of 75 (increment
    = bpm × 512/75; e.g. 75 → 512, 150 → 1024, 225 → 1536).
- **Accumulators are per-track; the increment is per-song.** Tempo is
  score-global in the language (a mid-track `:tempo` retimes every track of
  the score — language.md §5), so a TEMPO_SET/TEMPO_SWEEP decoded on any
  track replaces the increment for **all tracks of the loaded score**. Per-track
  accumulators keep only the fractional phase. There is one increment, because
  there is one score (§2.3); giving concurrent scores their own tempo is part
  of what loading several would cost.

### 3.3 PAL

**A score is baked for one video standard.** The driver reads no frame rate —
it counts frames, and every number it acts on is already a number of frames —
so the standard lives entirely in what the exporter bakes, and the MMB header
says which (mmb.md §4, `PAL_TIMEBASE`). This is how XGM does it too: its header
carries an NTSC/PAL bit and a frame wait means 1/60 s or 1/50 s accordingly.

Compiling is what picks it (`compileMMLisp(src, file, { frameHz: 50 })`), not
exporting: an `Nf` duration is already ticks by the time the IR exists. Two
things change, and they change in opposite directions, which is the whole
design:

- **Musical time keeps its wall-clock length.** The tempo increment is
  `round(bpm × 96 × 256 / (frameHz × 60))` — at 50 Hz exactly 6/5 of the 60 Hz
  value — so the same notes occupy 5/6 as many frames and the same seconds. A
  sweep whose `:len` is musical is converted with the same clock, so it too
  keeps its seconds.
- **`Nf` keeps its frame count.** `30f` is thirty refreshes on both standards,
  so it lasts 20% longer on PAL. A frame count is a hardware quantity —
  an LFO's update rate, an attack's write budget — and rescaling it would
  make it something else. Macro `:step`s written in frames, and `$time` (§6.4),
  follow the same rule.

A macro with a tick-written `:step` runs on its track's tick clock (§13.2), so
it lands on the beat on both standards. One with a frame `:step` resolves a
tick-written `:len` to frames at compile time, on the target clock like a
sweep, and the rounding happens on each standard independently.

**PCM pitch follows the same split.** The engine is the same image on both
standards — free-running and cycle-paced, so its period is the same count of
Z80 cycles — but the PAL Z80 runs 0.91% slower, so its DAC rate is lower
(10,019 Hz against 10,112 at two voices). A PAL score's bank is baked at its
image's PAL rate and stamped with it (mmb.md §10), so a sample plays at its
pitch on the machine it was baked for. A PAL frame gives the engine 19.5%
*more* cycles, which is the safe direction.

Gate: `npm run pal-gate` (§12.8), plus `npm run c-gate:pal`, which runs the
whole c-gate corpus on PAL-baked streams — the C matching its reference there
is what shows the sequencer really is rate-blind.

### 3.4 Latency of host calls

Every control call (§6.5) takes effect on the next frame `MMLisp_frame()`
renders. That frame is released `MMLISP_LEAD` frames later, and its writes
reach the chip 5–9 ms into their frame's time: the pump at the vblank, then
`MMLP_AHEAD` (8) pairs of the page (§6.6). Each frame of lead is a frame of
latency on every host → music operation; the lead is what absorbs a render that
runs past a vblank — the game's frame plus the driver's, which on a frame of
chords and drums is 10–20 ms of 68000 time by itself, and more than a frame on
a voice change over several channels. With two frames of lead a render has the
whole frame before its own. A PSG or PCM effect, or an FM effect whose voice
is primed (§4.1), sounds about 45 ms after the call: the lead and the page —
the effect sounds in the frame its start is drained in (§4.2). An FM effect
that brings its own voice onto a song's channel sends that upload ahead of its
key-on: about 1 ms a write on the light images (~35 ms for a full patch),
about half that on the banked ones.

### 3.5 Note onsets

Note onsets fall on the 60 Hz frame. The slot format keeps a sub-tick count,
`SLOT_SUBS`, as a format parameter fixed at 1 (§6.2).

What moves an onset off its frame is the pair wire: the Z80 sends a frame's
writes one by one, so a key-on waits behind the writes queued before it (16
pairs a frame on the single-bank host, §6.6). The largest burst is a voice
change, ~30 writes a channel, so the compiler sends a voice ahead of its note,
in the silence before it (`live/src/lang/voice-hoist.js`, language.md §9), on the
first frame of its window that has no other channel's voice and no FM key-on:
the note's frame keeps its pitch, key-on and level writes, and several
channels changing voice before one beat cost the 68000 one voice a frame, not
all of them in one render (a key-on behind such a burst was measured 33 ms
late). Within a frame, the
single-bank converter sends the key-ons last (`mmlpairs.c` keyons_last), so a
chord keys within a few pairs (~3 ms) instead of behind every pitch and level
write of the frame; each channel's own writes still precede its key-on, a
key-off never moves, and a frame that writes `$27` or has CH3 in special or
CSM mode keeps its order. The banked converter orders its frames by its own
rule (§5.4). `tools/onset-timing.mjs` reports each key-on's lag on the light
images and the frames behind the late ones.

## 4. The 68k Frame — rendering one frame

Frame order is **fixed and normative** — `drv-player.js` implements exactly
this order and the 68k C reproduces it (§12):

1. **Drain the host command queue:** consume all commands posted since the last
   render, in order. Start/stop/key-off effects apply before any dispatch this
   frame.
2. **Dispatch, per track, ascending track index:** run the §3.1 accumulator
   loop; each consumed tick counts down `wait_ticks` and, at zero, executes
   stream events (immediate events run back-to-back; the next timed event
   reloads `wait_ticks`). Key-offs scheduled by the gate rule fire on their
   tick inside this loop — except one whose note keyed on in this same frame:
   on and off in one frame would never sound, so it fires at the head of the
   next frame (before that frame's dispatch), and a note-on in between
   drops it.
3. **Engines, ascending channel index:** sweep interpolators, then macro
   steppers (§13.3). A sweep takes its first step in the frame its
   PARAM_SWEEP dispatched in, so a note in that frame composes from the level
   before it. It runs its `len` (a loop curve, indefinitely) until a
   PARAM_SET, PARAM_SWEEP or PARAM_SWEEP_STOP on its target frees the slot —
   a note does not stop it (a timeline sweep is free of key-on, language.md
   §5.1). A channel holds two sweeps; a third evicts slot 0. The **song-wide
   targets** — MASTER, LFO_RATE, VAL0–15, NOISE_RATE — sweep in a slot each of their own,
   stepped after every channel's in that order: they belong to no channel, so
   claiming one (§2.2) does not stop them.
4. **Close the frame** (§6.2): its register writes and PCM commands.

Register writes are **appended to the frame as they are generated**, in
dispatch order, change-only against the 68k's shadow — so the frame's per-port
write sequence is byte-identical to the sequence `drv-player.js` emits. Full-
frame coalescing (emitting each register once, at its final value) would save
~1% of writes and cost the zero-tolerance raw-equality gate, which is this
project's strongest verification asset.

**The host takes a frame whole and in order.** Everything the frame generated
goes to the converter (§6.6) in the order it was made, with no per-frame cap:
the wire paces itself at sixteen pairs a grab, so holding writes back a frame
only delayed them. The converter keeps port 0 and the PSG in order and holds
port 1 back to the frame's end, so a frame switches port once — **except at a
`$28` that names fm4–6**: the key register is port 0 for every channel, while
fm4–6's F-number, level and patch are port 1, so that key edge first sends the
port-1 writes made before it. A note's pitch therefore always reaches the chip
before its key-on. The other ordering constraints are port-local — the
`$22`/`$27`/`$2A`/`$2B` globals and the `$A4`→`$A0` F-number pair whose shared
latch §8 describes — and the converter keeps each pitch pair whole.

**The slot, the gates' form.** `c-gate` (§12.2) compares the C and the
reference through the §6.2 slot, which carries at most `SLOT_MAX_WRITES` = 95
writes a frame (the rest leads the next slot, in order, never splitting an
F-number pair) and buckets them by port. The SGDK host never builds one.

**The 68000 never writes the YM2612.** Its writes reach the chip as pairs the
engine executes (§5.1, §6.1); PSG bytes are written by the host directly
(§6.6).

### 4.1 Priming at load

`MMLisp_loadScore` primes the score (`mml_prime_tracks`, host command `0x08`):
each idle track is started, its leading setup — everything up to the first
note (§4.2) — runs, and the track is stopped before it sounds. The chip's neutral
patch and every track's voices and levels are queued at once and leave over
the next frames; the real start later is an ordinary start whose change-only
writes find the registers already set, so the first notes do not wait behind a
few hundred setup writes. The setup's sweeps are cleared after it; the real
start runs them again. Skipped: channels a running track owns, FM3-op, PCM
and CSM tracks. `MMLisp_isSettled()` reports when the load has gone out.

An effect's part (§2.5) is primed too when it is **the first effect part on a
channel no song track uses**. Its voice is then in place before the game fires it, and the effect
writes only its levels, pitch and key-on (§3.4). One a channel: a later part
there would replace that voice, so it uploads its own when it plays, as does
an effect on a song's channel. The part's head TEMPO_SET sets its own clock,
never the song's.

### 4.2 Starting a track

A start (`MMLisp_startTrack`, `MMLisp_playSe`, the load's start of every
track) takes effect in the frame it is drained in: the track's first notes
sound in that frame.

**The head runs at the frame's head.** A started track is **fresh** until the
head of its first frame. There, before the frame's tempo step is taken, its
leading setup is dispatched: dispatch returns at the first opcode that sounds
or consumes time (`$10..$13`, and `PCM_NOTE_ON`), so the leading VOICE_SET /
PARAM_SET / TEMPO_SET / macro binds run and the notes do not. The track then
accumulates in that same frame like any other, so a head TEMPO_SET governs
the frame the track starts in, and the first note lands on the sub-tick its
own tempo puts it on (§3.5).

**Tracks started in one drain begin together.** They are all fresh at the same
frame head and accumulate from the same sub-tick, so a host that starts them in
one frame gets them in phase; a host that staggers `MMLisp_startTrack` across
frames leaves its tracks permanently out of phase by that many frames.

**The head's writes reach the chip before the first key-on.** The head of a
score generates more writes than the wire carries in a frame (sixteen pairs);
the pair transport is FIFO per frame and per channel (§6.6), so a note queued
behind its voice apply cannot overtake it — it sounds once the patch is in,
never under a half-applied one. A start silences the channel's previous owner, so
the voice apply itself is not heard under a note.

PCM tracks start like every other track, and the converter sends a frame's
PCM commands in a lane ahead of the FM queue (§6.6), so a PCM hit and an FM hit
written on the same beat sound together (within ~1.5 ms in the score gate,
`tests/m3-pcm-sync.mmlisp`), and a hit in a burst's frame is not held back by
the burst's FM writes.

`drv-player.js` implements the same rule (`fresh`), and
`ir-player.captureRegisterLog` starts every track at its timeline's origin, so
the A/B gate compares like with like.

### 4.3 Sequencer state (68000)

Ordinary C structs; what follows is the model, not a memory map. Constant
tables (F-number, PSG period, level ladders, carrier masks, operator offsets,
the sin curve unit — §7, §8) are ROM data: `tools/gen-c-tables.mjs` generates
`drv/68k/tables.c` from the same functions in `live/src/ir/` and `live/src/machine/chips/opn-regs.js`,
`drv-player.js` builds its tables from, so the two cannot disagree (§12.6).

**Channel state**, one per channel 0–9 (fm1–fm6, sqr1–sqr3, noise; mmb.md §6.1).
fm3 operator sub-tracks (ids 16–19) keep their per-op pitch inside fm3's block;
PCM voices have their own state (§14).

| Field | Notes |
| ----- | ----- |
| status | bit0 keyed (note active), bit1 PSG audible (att < 15) |
| note | MIDI |
| fnum / PSG period | current, including bend |
| block | FM |
| vel (0–120, eighths of a step), vol (0–31) | level model, §7 |
| gate (0–8) | |
| pan (i8 −1/0/1) | |
| key-off countdown | ticks; sentinel = none/held |
| pitch offset | cents, i16 |
| algorithm | selects the carrier mask |
| voiced TL × 4 ops | level-composition base |
| sweep engine | 2 slots × {target, curve, flags, phase, from, to, len, step} |
| macro engine | up to 8 binds + 8 running slots × {descriptor idx, step clock, cursor, state} (`MML_MACRO_BINDS`, §13.1) |

**Song state**: the master level, the LFO rate, the 16 val slots (§6.4), the
noise rate (the PSG's tone 3 period as `:noise-rate` last wrote it) — the
master and the val slots each with the song's copy beside the live value, a
macro's moves (§13.2) kept off it — the channel each of these 19 words was
last moved by, and one sweep slot each for MASTER, LFO_RATE, VAL0–15 and NOISE_RATE
(`MML_GLOBAL_SWEEPS` = 19, §4 step 3), besides the tempo and CSM-rate sweeps.

**Track control block**, one per active track; `MML_MAX_TRACKS` = 32 — a
song's 16 (one a channel) and as many effect parts again.

| Field | Notes |
| ----- | ----- |
| status | idle / playing / held / fading / suspended; a started track is also fresh until its first frame's head (§4.2) |
| track id, channel id | |
| flags | hasLoop / isCsm / isFm3Op / isSe |
| stream pointer, stream base | 68k ROM pointers. JUMP/CALL destinations are relative to the base |
| score pointer | the MMB this track belongs to (§2.3) |
| tick accumulator, tempo increment | 8.8 (§3.1); an effect part keeps its own increment (§2.5) |
| wait_ticks | until the next timed dispatch |
| control stack | 4 × {ptr, count}; LOOP entries carry the remaining count, CALL entries are tagged |
| fade counters | Bresenham N/err/vol/cur + frame (`MMLisp_fadeTrack`, §6.5) |
| trig status byte | `(trig N)` sync: id in bits 5-0, a 2-bit firing counter above it; read with `MMLisp_trig()` (opcodes.md §0x42) |

## 5. The Z80 Engine

The engine is generated, not hand-written: `drv/engine/gen-stream.mjs`
generates it and `drv/tools/build-engine.mjs` assembles one image per PCM voice
count; `drv/engine/gen-multibank.mjs` generates the block-banked images (§5.4).
`drv/sgdk/mmlispdrv_bin.h` carries the three single-bank images and every
address below as an ABI constant, `drv/sgdk/mmlispdrv_banked_bin.h` the six
banked ones; `live/src/driver/engine-images.js` and `engine-banked-images.js` carry
the same descriptors for the exporter and the browser. The images share the
RAM map (banked additions below), the state block and the op layout; they
differ in voice count, rate, lap, expander steps, where in the lap the voices'
work sits (`lightAt`, `xpSlots`) and the IDLE pairs a generation needs.

| image | PCM voices | DAC period (Z80 cycles) | rate | lap (samples) | expander steps a lap | IDLE pairs after a generation |
| --- | --- | --- | --- | --- | --- | --- |
| `pcm1` | 1 | 249 | 14,375.68 Hz | 112 | 8 | 1 |
| `pcm2` | 2 | 354 | 10,111.71 Hz | 80 | 8 | 1 |
| `pcm3` | 3 | 538 | 6,653.43 Hz | 48 | 8 | 5 |
| banked, 1 voice | 1 | 354 | 10,111.71 Hz | 80 | 55 | 10 |
| banked, 2 voices | 2 | 354 | 10,111.71 Hz | 80 | 15 | 2 |
| banked, 3 voices | 3 | 538 | 6,653.43 Hz | 48 | 12 | 3 |
| banked PAL, 1 voice | 1 | 354 | 10,019.47 Hz | 80 | 48 | 9 |
| banked PAL, 2 voices | 2 | 354 | 10,019.47 Hz | 80 | 15 | 2 |
| banked PAL, 3 voices | 3 | 538 | 6,592.74 Hz | 48 | 12 | 3 |

The MMB header MULTIBANK_PCM flag selects the banked profiles, for the score's NTSC or PAL timebase. Otherwise the voice count selects `pcm1`–`pcm3`. A score without
PCM normally plays on `pcm1`, which is also its FM/PSG writer.

### 5.1 The clock — an unrolled lap of constant-time slots

- **No interrupt, no timer.** Interrupts are disabled from boot. The engine is
  an unrolled lap of slots; each slot is exactly the DAC period and writes one
  DAC byte.
- **The slot boundary is the `$2A` write.** Every slot starts with its DAC
  write, so an interval equals the slot length by construction; everything
  else a slot does — the mix, the voices' block edges, the pair expander — is
  placed inside the slot by the generator and padded to a constant length on
  every path (branches with arms of equal length, not masks). The slot that
  binds each image's rate is filled to 100% of its length.
- **Bus stops are not repaid.** While the 68000 holds the bus the Z80 executes
  nothing and the DAC holds its byte; the lap then carries on at its own rate.
  The DAC runs slow by the time the bus was held.
- **YM writes.** The pair expander (§6.1) runs at fixed slots of the lap. The
  generator's analyzer checks the whole schedule against the YM2612's
  per-register settling times — including the BUSY each slot's own DAC write
  raises — so the engine polls nothing. A register's data waits in the chip
  for its slot to come round — an operator's (`$30`–`$9E`) up to 34 Z80
  cycles, a channel's (`$A0`–`$B6`) 17 — and an address write before then
  cancels it, so the expander puts the DAC's address back 39 cycles or more
  after a register's data, and the analyzer holds every address write to the
  wait of the data before it.

### 5.2 RAM map

The same for every image, except that the banked images keep their voices'
bank state at `$1E00–$1E0D`.

| Region | Address | Contents |
| ------ | ------- | -------- |
| code | `$0000–$10FF` | boot, the lap, the mix, the expander |
| clamp | `$1100–$12FF` | the saturating add of two voices' terms, 512 B |
| rung pages | `$1300–$1AFF` | 8 pages: page 0 silence, page 7 − r the rung `s >> r` (§5.3) |
| — | `$1B00–$1BFF` | unused |
| sample ring | `$1C00–$1CFF` | finished samples, 18 ahead of the DAC |
| pair page | `$1D00–$1DFF` | 128 `{op, val}` pairs (`MMLISPDRV_FIFO`, §6.1) |
| banked state | `$1E00–$1E0D` | banked images only: each voice's pointer and bank, the bank target; unused on the single-bank images |
| — | `$1E0E–$1EFF` | unused |
| globals | `$1F00–$1F7F` | the PCM state block at `$1F30` (`MMLISPDRV_STATE`, §6.1), the pair index at `$1F6D` (`FIFO_LO`), the ready mark at `$1F6E` (`0xD2`) |
| stack | `$1F80–$1FFF` | |

The host clears Z80 RAM, uploads the selected code span at `$0000`, and
uploads one shared 2,560-byte clamp/rung table block at `$1100`. Zero padding
is omitted from ROM and transfers. The seven distinct code spans plus the
shared tables occupy 22,511 ROM bytes, excluding descriptors. The assembled
RAM image still ends at `$1AFF`; `MMLISPDRV_PROTO_VER` (14) names the layout.

### 5.3 The PCM voices

- **A voice is a pointer, an END and a WRAP.** The pointer walks the sample
  bank's window one byte a sample. At every block edge, if the pointer has
  reached END it goes to WRAP. A shot's WRAP is the silence page (`$FF00`), so
  it parks and stays parked; a loop's END is its loop end and its WRAP its loop
  start; a release moves END to the sample's end and WRAP to silence, so the
  tail plays out and parks. A range point moved during a note is the same move.
- **Levels are table reads.** A voice's byte goes through its rung page — the
  master is already folded in by the host — and comes out biased; a second and
  a third voice are summed through the clamp table, saturating in voice order.
  Every path is constant time.
- **16-sample blocks.** Each voice's block starts at its own phase (0; 0 and 8;
  0, 5 and 11) and carries six constant-time pieces: two generation checks
  (branch-free: a moved START generation marks a start, a moved RETARGET
  generation marks a retarget), APPLY (END and WRAP := the staged ones), COMPARE
  (pointer ≥ END), WRAP (the rung page for the next block; the pointer to WRAP
  if COMPARE said so) and, before the block's first mix, START (the pointer :=
  the staged source). Generations rather than flags, so no pair can land
  between a set and a clear.
- **The END contract.** COMPARE sees the pointer after the block's fifteenth
  mix, so END is the last byte to play, plus one, less 16: the voice wraps at
  the last edge before it would read past. Blobs are whole blocks (§14.2), so a
  shot plays every byte and a loop's rounding (§14) is exact.
- **The image boots with every voice parked at rung 0**, silent until the host
  starts one.

### 5.4 Sample banking

In the single-bank profile, samples live in one 32 KB ROM bank, read through the Z80's `$8000–$FFFF`
window: `song.smp`, 32 KB aligned, which the exporter writes next to the MMB
(mmb.md §10). `MMLisp_setSampleBank` sets the bank register (nine writes in one
grab) and hands the directory to the sequencer. The top page (`$7F00–$7FFF` of
the bank) is the silence a parked voice reads; the exporter refuses a bank
whose samples reach it. MMB data never goes through the window — the 68000
reads it directly.

For NTSC and PAL scores with up to three PCM voices, export automatically selects
multi-bank samples when the library exceeds the single-bank limit. One/two
banked voices run at 10,111.71 Hz on NTSC or 10,019.47 Hz on PAL; three voices
run at 6,653.43 Hz or 6,592.74 Hz respectively. Each individual blob still fits below a
bank's silence page; the combined library occupies multiple banks. The SMP
starts with a directory bank, and the sequencer resolves each entry to an
absolute ROM bank plus a window address. The engine stages the bank with the
voice's START and switches banks while building 16-sample output blocks.
It reuses the output ring, 16 samples ahead of the DAC: every voice's work for
a block finishes within that block's 16 slots, so the block is complete when
the DAC reaches it. No voice reads ROM during a partial bank change.
The loading API and 32 KB resource alignment remain unchanged. See
[Multi-bank PCM](pcm-multibank.md) for export options and supported limits,
and mmb.md §10.3 for the sample format.

The banked host performs up to five transfers per frame, stopping at the
first plan that is empty: with the release fixed for the vblank, a later plan
has nothing to send either. It reserves the complete 16-pair physical
transfer, including IDLE padding, and observes the selected image's generation
fence. PSG updates follow
the released video frame. PCM commands and `$2B` ride the PCM lane ahead of the
FM queue, as in the single-bank profile (§6.6). Independent, unmodulated FM
channels can have short updates sent before bulk uploads without changing their
internal write order or splitting F-number upper/lower pairs.

## 6. The Interface (68000 → Z80)

The sequencer renders frames (§4); the host converts each frame into pairs and
PSG bytes (§6.6); the engine executes the pairs (§6.1).

### 6.1 Pairs

A 128-pair page at `$1D00`. The engine reads one pair at each of its expander
slots, writes IDLE over each pair it consumed, and publishes its next position
(`FIFO_LO`, a byte offset into the page).

| op | effect |
| --- | --- |
| `$00`..`$1F`, `$21` | STORE: `(PCM_STATE + op) := val` — `$00` is a bucket (IDLE); the banked images take the voices' bank bytes at `$1C`–`$1F` and `$21` (§5.4) |
| `$20` | PORT: the YM port the RAW pairs after it go to |
| `$22`..`$B6` | RAW: a YM register write on the current port |

The state block, nine ops a voice (v = 0..2):

| op | name | meaning |
| --- | --- | --- |
| `$01 + 9v` | LEVEL | the voice's rung page (`LUT_PAGE` + 0 silence .. + 7 unity), the master folded in |
| `$02/$03 + 9v` | SRC | staged start: the blob's window address |
| `$04/$05 + 9v` | END | staged END (§5.3) |
| `$06/$07 + 9v` | WRAP | staged WRAP |
| `$08 + 9v` | START | a new value: source, END and WRAP := the staged ones at the voice's next edges |
| `$09 + 9v` | RETARGET | a new value: END and WRAP := the staged ones; the pointer keeps playing |

A generation is detected a few expander steps before its staged bytes are
read, so a staged store for the same voice consumed in between would be
applied by the wrong generation. The host therefore follows a START or
RETARGET pair with the image's `idleAfterGen` IDLE pairs (§5) before any
staged store for that voice; the count is computed from the image's own slots.

**The frequency latch is chip-wide.** The YM2612 holds one `$A4`-group and one
`$AC`-group upper-byte latch for both ports, so a port-1 upper can clobber a
port-0 upper. The producer therefore writes a pitch pair (`$A4..$A6` then
`$A0..$A2`, or the `$AC`/`$A8` pair) whole within one grab.

### 6.2 The frame format (the sequencer's output)

The sequencer closes each frame as its register writes, in the order it made
them, and its PCM commands. The SGDK host reads the frame in place
(`mml_render_frame_view`, `MMLFrameView`, uncapped; §4). The gates hand frames
over as bytes in two forms:

- **The record** (`gate_main --frames`, `tools/pairs-model.mjs`
  `FrameRecorder`, `mmlp_frame`) — the host's frame exactly:

  ```
  [u8 n_pcm] [pcm command × n_pcm]      ; §6.3, variable length
  {port, reg, val} × n                  ; port 0/1 = YM2612, 2 = PSG; to the end
  ```

  In a gate's file each record follows its `u16 len` (`gate_main --frames`,
  `pairs-gate`'s reader).

- **The slot** (`c-gate`, §12.2) — the same writes capped at 95 a frame and
  bucketed by port:

  ```
  [u8 n_writes]                         ; frame total
  [u8 n_pcm] [pcm command × n_pcm]      ; §6.3, variable length
  { [u8 n_psg] [val × n_psg]            ; SN76489
    [u8 n_fm0] [{reg,val} × n_fm0]      ; YM2612 port 0
    [u8 n_fm1] [{reg,val} × n_fm1] }    ; YM2612 port 1
    × SLOT_SUBS                         ; = 1
  ```

### 6.3 PCM commands

Opcode-first, every address resolved by the sequencer (§14).

| Op | Name | Payload |
| -- | ---- | ------- |
| 0x01 | `PCM_START` | voice u8, shift u8, src u16, end u16, wrap u16 — 9 B with the opcode |
| 0x03 | `PCM_VOL` | voice u8, shift u8 — 3 B |
| 0x04 | `PCM_RETARGET` | voice u8, end u16, wrap u16 — 6 B; a release, or a loop point moved |
| 0x05 | `PCM_MASTER` | shift u8 — 2 B; sent when the master's shift moves, not when `master` does |
| 0x06 | `PCM_START_BANKED` | voice u8, shift u8, src u16, end u16, wrap u16, bank u16 — 11 B; multi-bank profile only |

`shift` is the voice's attenuation 0–4 on the 6 dB grid; **8 means mute**.
`src`, `end` and `wrap` are window addresses (§5.3).

### 6.4 Val slots

16 × i16 in 68k RAM, seeded from the score's VAL_TABLE when the score is
loaded (a load resets them; starting a track does not) and thereafter written
by the host (`MMLisp_setVal`, read back with
`MMLisp_getVal`) and by the score, whose PARAM ops address slot n as the
target VAL*n* (opcodes.md §7). Slot index = VAL_TABLE index; the score's
`:public` slots come first (language.md §8), and the MMB names only those
(mmb.md §8). Slot 0xFF in stream operands is the built-in `$time` source
(elapsed 60 Hz frames, low 16 bits), never stored in the array. The latest
write wins: a host write also ends the score's sweep of that slot. The
sequencer only stores and applies (docs/language.md §8).

### 6.5 Host API and live control

`drv/sgdk/mmlispdrv.h`. Track and channel ids are the MMB's.

| Call | Semantics |
| ---- | --------- |
| `MMLisp_init()` | upload the engine image, boot it, wait up to ~1 s for its ready mark; `MMLisp_isReady()` says whether it came up |
| `MMLisp_setSampleBank(smp)` | publish the sample resource (§5.4); PCM scores only |
| `MMLisp_loadScore(mmb)` | load a score (resets the sequencer; one score at a time) and prime it (§4.1); `MMLisp_isSettled()` says when the load has gone out |
| `MMLisp_attachInterrupts()` | install the pump (§6.6) as the VBlank callback; a game with its own calls `MMLisp_pump()` once a frame instead. The horizontal interrupt is not touched |
| `MMLisp_frame()` | once per frame in the main loop, after the control calls: render ahead (§3.1); takes no bus |
| `MMLisp_startTrack(track)` | initialize the track (stream pointer, accumulator 0, the stream's first TEMPO_SET), apply the channel-ownership rule (§2.2), and reset the channel's level state (vel 15, vol 31, gate 8; the song's master is left as it is); val slots are left as they are (§6.4). Restarting an active track restarts it from the top. The track sounds from the frame the call is drained in (§4.2) |
| `MMLisp_stopTrack(track)` | key-off (the release tail runs out naturally), free the channel, idle the track. On an `fm3-csm` track this clears the CSM bit in `$27` (§9). Stopping an SE restores the BGM it displaced (§2.5) |
| `MMLisp_startSong()` | start every track of the song — all but the effects' parts — in one frame |
| `MMLisp_playSe(se)` / `MMLisp_playSePrio(se, priority)` | play a def-se by number (`SE_<NAME>` in `inc/mmlisp_se.h`): each part takes its channel as below, at the def-se's priority or `priority`. `MMLisp_stopSe(se)` ends every part, `MMLisp_sePlaying(se)` says whether one runs, `MMLisp_seCount()` how many the score has |
| `MMLisp_trackCount()` / `MMLisp_trackId(i)` | enumerate the loaded score's tracks |
| `MMLisp_keyOff(channel)` | key-off one channel without stopping its track: releases a `len=0` hold (the dispatcher resumes) or truncates a sounding note |
| `MMLisp_setParam(channel, target, value)` | one-shot absolute write of `target` (opcodes.md §7), as if a PARAM_SET arrived in the stream |
| `MMLisp_fadeTrack(track, frames)` | step the track's channel `vol` down to 0 over `frames`, then stop; `frames` 0 stops at once |
| `MMLisp_setVal(slot, value)` / `MMLisp_getVal(slot)` | val slots (§6.4) |
| `MMLisp_trig(track)` | the track's `(trig N)` status byte (opcodes.md §0x42). Poll it and compare with the byte you last saw: any difference is a trigger, including a repeat of the same id. It moves when the frame is **rendered**, which is `MMLISP_LEAD` frames before it is heard |
| `MMLisp_needsSampleBank()` / `MMLisp_trackActive(track)` / `MMLisp_renderedFrames()` / `MMLisp_readStats(&stats)` | status; `MMLispStats` is the host's own counters and takes no bus grab (`drv/sgdk/README.md`) |

Every control call takes effect on the next frame rendered (§3.4).

### 6.6 The host: converter, pumps and timing

- **The converter** (`drv/68k/mmlpairs.c`) turns a frame into pairs, in two
  queues. **The FM queue** holds the register writes: port 0 in order, port 1
  held to the frame's end or to an fm4–6 key edge (§4), a PORT pair where the
  port changes and each pitch pair kept whole. **The PCM lane** holds the PCM
  commands as state stores — the voice's LEVEL page with the master folded
  in, only the staged bytes that changed (a repeated hit is one pair), then
  the generation, and `idleAfterGen` IDLE pairs before the next staged store
  for that voice (§6.1) — behind the frame's DAC enable (`$2B`, which a start
  must not overtake). A grab drains the released lane before any FM pair, so
  a start waits for the frames before it but never behind an FM backlog: the
  host takes a frame uncapped, a voice change over six channels is ~200
  pairs, twelve grabs (`engine:score` LATENCY holds every start within 4,
  ~2.3 typical).
  PSG bytes go to a queue the
  pumps write to `$C00011` one grab period late, so they land with the FM they
  were cued with. A command for a voice the booted image does not have is a
  fault (`MMLispStats.faults`).
- **The image** is booted by `MMLisp_loadScore` from the MMB header's PCM voice
  count, its multi-bank flag and its frame clock (`MMLisp_init` boots `pcm1`); booting another resets the Z80 and
  rewrites the bank register.
- **One pump a frame, from the vertical interrupt.** The horizontal interrupt
  is never touched — it stays the game's. A pump is two short bus stops: one
  reads the engine's index, the plan places its pairs `MMLP_AHEAD` (8) past it,
  and the second writes **sixteen pairs** (IDLE-padded) there with two
  `movem.l` and eight `movep.l` — about 2,400 master clocks (~45 µs) of bus
  stop in all, measured on BlastEm. Everything past the index waits on the
  wire, so the placement is the floor of every write's latency: about 5–9 ms
  as measured (§3.4). The write never lands behind pairs not yet read and never crosses the
  page end. If the index read with the write shows the engine already at or
  past the destination (an interrupt landed between the two stops), the pump
  writes nothing and the pairs go back to the queue (a late grab;
  `MMLispStats.late`). 960 pairs a second.
- **Release on time.** The converter remembers where each queued frame ends; a
  grab sends only frames whose time has come, so the tempo follows the video
  clock rather than the main loop.
- **The stop is not repaid.** The DAC runs slow by the time the bus was held.
  On the gate's scores that is 0.15–0.27% of the rate — 2.4 to 4.7 cents flat,
  the driver's own grab plus SGDK's DMA-flush halt.

## 7. Level Composition

Implements the level model of docs/language.md §6 — signed dB offsets composed by
addition, quantization once at the write:

```
FM  (per carrier op of the current ALG, sensitivity k = 16):
    off4 = vel_tl4[vel] + vol_tl4[vol] + vol_tl4[master]
    TL   = clamp(0, 127, voicedTL[op] + round4(off4))
FM  (any other k, 0..16 sixteenths — the word's 0..15 as k + (k >> 3);
     a modulator has no vol/master term):
    off64 = vel_tl4[vel] × k + (vol_tl4[vol] + vol_tl4[master]) × 16
    TL    = clamp(0, 127, voicedTL[op] + round64(off64))
PSG:
    off4 = vel_psg4[vel] + vol_psg4[vol] + vol_psg4[master]
    att  = clamp(0, 15, round4(off4))
```

Each offset is held in **quarter steps** of the chip's attenuator and the sum
is rounded once (`round4(x) = (x ± 2) >> 2`, half away from zero), so the
runtime stays integer-only and quantizes once, at the register. `vel` here is
the live velocity **in eighths of a step** (0…120, §7.1).

Offset tables in 68k ROM, **generated from the `ir/levels.js` constants**
(`VEL_DB_PER_STEP` 2, `VOL_STEP_DB` 2, `VOL_UNITY` 31, `VEL_FINE` 8) on the
Mega Drive's parts' ladders (`level.stepDb` in `live/src/machine/chips/`: the YM2612's
TL 0.75, the SN76489's attenuator 2):

- `vel_tl4[121]` = round(4 × (15 − v/8) × 2 / 0.75) (v = 0…120, eighths)
- `vol_tl4[32]` = round(4 × (31 − v) × 2 / 0.75) — v = 31 → 0 … v = 1 → 320;
  **shared by vol and master** (their offsets add)
- `vel_psg4[121]` = round(4 × (15 − v/8)); `vol_psg4[32]` = 4 × (31 − v)

Rules:

- **vol = 0 or master = 0 is a hard mute:** an FM note skips its key-on
  (`fm_muted`: the channel's `vol_base` or `master_song` at 0 — the score's
  values, an fm3 operator's channel being CH3, §13.4); PSG writes max
  attenuation 15. A sounding FM note composes with the table's v = 0 entry
  (about −62 dB), as a macro's 0 does.
- Velocity never mutes (vel 0 = −30 dB floor); silence is a rest.
- Carrier ops per algorithm come from the `fmCarrierOpsForAlg` table
  (alg 0–3 → op4; 4 → op2,4; 5–6 → op2,3,4; 7 → all).
- **A `:tl` is a voiced level, never a register value.** Every path that writes
  $40 composes it here first — note-on, `:vel`/`:vol`/`:master`, a mid-song
  `:tl`*n*, and `VOICE_SET`. A raw write would drop the level the channel is
  playing at until the next note-on recomposed it, and a sustaining note has no
  next note-on. The channel's own rule decides: a normal channel composes its
  carriers and leaves its modulators raw (there the level is modulation depth,
  not volume); CH3 in special mode composes all four, because each operator
  carries its own level (§13.4). Gate: `m4-tl-compose`.
- **Velocity sensitivity** (`FM_VEL1`–`FM_VEL4`, language.md §6) scales the
  vel offset per operator. The word holds 0–15 and the sum takes it in
  sixteenths, `k = v + (v >> 3)`, the nearest to v/15. Unset (`velk1[op]` 0
  in `MMLFmCh`, which holds the word + 1; beside the operators so `MMLOp`
  keeps its 12-byte stride; a voice's −128 unsets it) it is the role's: 15 on
  a carrier — the first formula above, unchanged — and 0 on a modulator,
  which then stays raw. A write is any operator word's: a PARAM_SET, a
  sweep's or a macro's step re-composes the level at once, and `read_param`
  gives the word, the role's where unset. A modulator
  with k > 0 composes its scaled vel and nothing else, and joins the ops every
  level write recomposes. In CH3's special mode every operator's own is 15.
  The sum at another k is held in 64ths and rounded once, `round64(x) =
  (x ± 32) >> 6`; the multiply is one `muls.w`. Gate: `m4-vel-sens`.
- **Same-table requirement:** the JS reference and the 68k C use these
  byte-identical integer tables, and `ir-player.js` composes the same way
  (`sumLevelOffsets`: each term rounded to a quarter step, the sum rounded
  once, vel on the eighth grid), so the preview's levels are the driver's.

### 7.1 Velocity is two values: a base and a live one

`vel` above is really **two** per-channel bytes, on FM, PSG and PCM alike,
both held **in eighths of a step** (0…120): the score's
`:vel` (steps, to the eighth: language.md §6) and a `:vel` macro's samples
arrive in eighths already (`PARAM_SET VEL`, `NOTE_ON_EX`, mmb.md
§MACRO_TABLE), and a host `SET_PARAM VEL` is a whole step, scaled ×8 on its
way in — a fade moves by the chip's own resolution (0.75 dB on FM) instead of
a 2 dB whole step, and a PSG fade still lands on its 2 dB attenuator, and a
PCM one on its 6 dB shift (§14). A relative write (`PARAM_ADD`, a sweep's
`from` read) reads the live value back as whole steps, rounded.


- **`vel_base`** — the score's sticky velocity. Written *only* by a
  `PARAM_SET VEL` out of the event stream — which **stores it and writes
  nothing**, leaving the live `vel` alone: velocity is note-on scoped
  (language.md §5), so the next note-on composes it, and a note already
  sounding keeps its velocity through any `vol`/`master` recompose, as in the
  preview.
  A host `SET_PARAM VEL` still applies at once.
- **`vel`** — the live one that composes into TL / att / PCM shift. A `:vel`
  macro writes this every frame; it is the channel's envelope authority while
  it runs (§13.3).

**Every note-on copies base → live** before composing the note's level. The
MMB carries velocity as change-only sticky track state (`export-mmb.js` emits
`PARAM_SET VEL` only when the score's velocity *changes*), so nothing in the
stream re-asserts it after a macro has overwritten the live value; without the
copy, a macro's last sample would stay the channel's velocity.

- A channel that currently has a **VEL macro bound is skipped**: the note-on
  retrigger re-instantiates the bind and its attack sample lands in the same
  frame (§4 step 3), so copying the base would only emit a register write that
  is overwritten before it can be heard.
- `NOTE_ON_EX` bit0 carries a per-note velocity. It replaces the live value for
  that note **without** becoming the base, so it neither survives the note nor
  is lost to the copy.

Gate: `m3-macro-vel-clear` (FM + PSG accent-then-clear at a loop head, plus a
never-cleared macro that must not gain a write). `m3-macro-vel` pins the
macro-owns-the-envelope side.

### 7.2 Volume is two values: the fader and the live level

`vol` is split the same way, on FM, PSG, PCM and the FM3 operators:

- **`vol_base`** — the channel's **fader**: the score's `:vol`, a `:vol`
  sweep, a host `SET_PARAM VOL` or fade. Written by every non-macro VOL write,
  which also sets the live level.
- **`vol`** — the live level that composes (§7). A `:vol` macro writes only
  this: its level belongs to its note.

**Every note-on puts the fader back** before composing, unless a `:vol` macro
is bound, whose first sample lands in the same frame and is taken instead — a
scaled macro's at its slot's depth (an additive macro keeps the live level; a
leading hold takes the fader). So a macro that ended its note on a 0 step does not carry into the
next note. **The hard mute reads the fader**: FM skips key-on on `vol_base == 0`
(or `master_song == 0`), never on a macro's level — a `:vol` or `:master` macro's
0 attenuates like any other value (vol_tl4, about −62 dB), which is what lets a `:vol [0 8 16 …]` fade a
keyed note in. A relative write, a sweep "from the current value" and a host
fade read the fader. Gates: `m4-vol-macro-carry`, `m4-level-macros`, `m4-fm-mute`.

## 8. Pitch Tables

Both tables are generated **from the same code as `ir/pitch.js`**
(`midiToFnumBlock`, `PSG_MASTER_CLOCK`) and emitted as C arrays the 68k links
(§12.6). NTSC clocks: YM 7,670,454 Hz, PSG 3,579,545 Hz.

- **FM:** `MML_FNUM_BLOCK[128]` u16, indexed by the MIDI note number: each
  entry is `(block << 11) | fnum`, exactly what `midiToFnumBlock` returns for
  that note (F-number normalized into 512–1023 where the block range allows;
  below MIDI 9 block 0 holds smaller F-numbers, from MIDI 105 up block 7
  holds larger ones, up to the 2047 clamp).
- **PSG:** `MML_PSG_PERIOD[128]` u16, indexed by the MIDI note number
  (`period = round(3579545 / (32 × freq))`, clamped to 1023; MIDI 45/A2 →
  1017, every note below 45 is 1023).
- **`:snap` (SNAP, language.md §5.3) runs first.** Every FM and PSG pitch
  write — a note-on, a `:semi` step, a NOTE_PITCH set or sweep step — passes
  its whole-semitone note (the note plus any `:semi`) through the channel's
  12-bit pitch-class mask before the cents below are folded in: the note moves
  down to the nearest class whose bit is set (bit 0 = C), at most 11 steps of a
  shift and a test, and a channel with mask 0 skips it. The cents then ride the
  snapped note, so a vibrato or a glide stays continuous. The mask is sticky
  channel state (`MMLFmCh.snap`, `MMLPsgCh.snap`; an fm3-N track's writes are
  CH3's, and every operator snaps on it), kept by a ghost and not reset by a
  claim, like `:pan`. Setting it re-writes the sounding note's pitch at once,
  as a NOTE_PITCH write does — which is how a host `SET_PARAM SNAP`, or a
  `:snap $slot` the host's `SET_VAL` fed, changes the mode under a held note.
  `snap_note` / `snapNote`; gate `m4-snap`.
- Fractional pitch (cents — glide, vibrato, NOTE_PITCH sweeps) is folded into
  a whole note plus 0–99 cents and applied as a linear interpolation between
  the note's entry and the next (`fnum_block_for` / `psg_period_for`; the
  F-number is near-linear over one semitone, error < 1 cent). An interpolated
  F-number past 1023 moves up a block.
- **The F-number write is unconditional, not change-only.** The high byte
  (`$A4`–`$A6`) latches into a register the YM2612 shares across channels (and
  across ports, §6.1); the low-byte write (`$A0`–`$A2`) commits `{latch, low}`
  to *its* channel. If the high byte were suppressed because this channel's
  block was unchanged, another channel's intervening high-byte write would have
  clobbered the shared latch, and the low-byte commit would pick up the wrong
  octave. So the pitch writers (`drv-player` `_writeFmPitch` /
  `_writeFm3OpPitch` and their C counterparts) emit the `$A4`/`$A0` pair every
  note through the always-write path, keeping the shadow current but never
  suppressing. This is the one place the sequencer deliberately bypasses
  change-only suppression besides the `$28` key edge.

## 9. CSM Rule

In CSM mode Timer A keys CH3: every overflow forces a key-on for one sample and
falls back to what `$28` holds, so each overflow is an attack and a release.
The rate of overflows is the pitch; where the operators ring is the formant.

- The compiler emits `CSM_ON` once at the start and `CSM_OFF` only at
  **end-of-stream** of an fm3-csm track (none on one that ends in
  `(go label)`, which never reaches it); mid-track rests do **not** toggle
  the CSM bit.
- **Timer A runs while CSM is on, unless the rate source rests** (below); a
  rest on the formant track alone leaves it running. Setting
  the CSM bits in `$27` also sets LOAD A (bit 0), and clearing them clears it:
  the counter only counts with LOAD A, and without the overflow nothing
  retriggers. The shipped engine keeps no timer, so `$24`–`$27` are the
  sequencer's alone.
- **A rest on the rate source holds Timer A stopped** (`csm_hold`): CSM_RATE's
  gate form drops LOAD A with CSM still on, so the buzz rests; the next rate
  (or the gate's run form) sets it again. Leaving CSM ends the hold.
- **A CSM note keys nothing.** Held on through `$28`, the operators would see
  no edge and every retrigger would be lost, so while CSM is on a note on CH3
  writes no `$28` at all — neither key-on nor key-off. It still sounds: CH3 is
  keyed 2 (sounding, nothing in `$28`), so its macros run until its key-off
  as any note's do — a `:pitch` macro sweeps the formant — and that key-off
  writes nothing either.
- **The rate track's time is TIE.** `fm3-csm-rate` shares CH3 with the
  formant track and plays no note: the exporter writes its gaps and rests as
  TIE, which only waits, where a REST would key CH3 off and end the formant's
  note and its macros. A rest that rests the buzz is CSM_RATE's gate form.
- **A CSM note sets all four operators' pitch.** In this mode operators 1–3
  read their own F-numbers (`$A8`–`$AE`) and only operator 4 the channel's
  (`$A0`/`$A4`), so a note writes the same F-number to all four and each rings
  at the note times its own multiple, as in normal mode.
- **Operators as tracks (`FM3_MODE 3`, language.md §15).** With a note-less
  `fm3-csm` track beside `fm3-1`–`fm3-4`, each operator's F-number and level
  are its track's (§13.4) — a formant — and the `fm3-csm-rate` track is the
  voice: it carries `CSM_ON` and a held `CSM_RATE` at tick 0 and `CSM_OFF` at
  its end (as above, none if it ends in `(go label)`), so stopping it clears
  CSM and the formants sound exactly while it plays. `$27` holds CSM alone
  (the chip keys CSM in mode 2 only; bit6 would cancel it), so the mode byte,
  not the register, says the operators are tracks: `fm3_ops`. An operator's
  key is then its level — `$28` must hold no operator for Timer A to key it —
  so `fm3_key_op` writes the operator's TL instead of `$28`: composed on,
  127 off, and `fm3_op_tl` returns 127 for an operator that is not sounding
  (`fm3_op_sound`) whatever recomposes it (the group fader, master). As on
  a PSG note, a `:vel` / `:vol` macro's release is the decay: a key-off with
  a release pending leaves the operator sounding, the release's samples write
  its TL, and a step after the last it falls silent (the macro's TAIL state,
  as the PSG's). A rest on the rate track is
  the voice's breath: with the operators as tracks the hold (`csm_hold`, LOAD A
  low) also holds every operator at 127, and the next rate recomposes them
  (`set_reg27` recomposes on a LOAD A edge). Leaving CSM (`CSM_OFF`, a stop)
  silences the four operators the same way: no key-off reaches an operator
  Timer A keyed, and with a slow RR it would ring on. Gate: `m4-csm-ops`.
- The sequencer's invariant: `MMLisp_stopTrack` (and END_OF_TRACK, and the stop
  side of `MMLisp_fadeTrack`) on the track that turned CSM on (its CSM_ON)
  clears the CSM bits in reg `$27`, so stopping never leaves the chip in CSM
  mode. A `fm3-csm-rate` track ending while the formant plays on leaves CSM
  alone. Both carry the `isCsm` flag, which keeps them out of PRIME.

## 10. Voice Representation

A full FM voice is a **VOICE_TABLE entry + `VOICE_SET` (0x14)**; the 29-byte
entry layout is in mmb.md §11 (`$30,$40,$50,$60,$70,$80,$90` × 4 ops + `$B0`).
The IR keeps per-parameter PARAM_SETs; the exporter's coalescing pass
(`live/src/driver/mmb-voices.js`) folds a same-tick group covering the full voice
parameter set (36 operator params + ALG/FB) into a deduplicated VOICE_TABLE
entry + `VOICE_SET`; partial groups stay PARAM_SETs. A voice change is 2 stream
bytes instead of ~90.

The `VOICE_SET` handler block-copies the entry in drv-player's exact write
order (op outer, register inner, then `$B0`), change-only against the shadow
(an unwritten register reads as 0, so an SSG-omitting voice never writes `$90`),
seeds the four voiced-TL bytes, and updates the channel's algorithm so the
vel/vol carrier-TL recompose picks the right carrier mask. Its `$40` writes go
out **composed** under §7's rule, against the voice's NEW algorithm — decided
before its own `$B0` reaches the chip. The comparison is against the
**structured** shadow, because a PARAM_SET burst only wrote the registers it
touched (§12.2). Gates: `m3-voice` (both ports, mid-song switch),
`m4-tl-compose` (the level survives the change, including on CH3's operators).
Like each PARAM_SET of the burst it folds, a VOICE_SET ends the channel's
sweeps on the parameters a coalesced burst always carries (FB, ALG and the
per-operator TL, AR, DR, SR, RR, SL, KS, ML, DT: target ids 0x10–0x35) — so a
sweep on a level does not run on under a new voice, on the driver as in the
preview. SSG and AMEN a voice may omit, so their sweeps are left to the burst's
own PARAM_SETs. A ghost's restore is not a VOICE_SET: the displaced part's
sweeps come back with it (§2.5).
The ab-compare gate's `normalize` collapses same-frame YM writes to the
per-frame final value, which makes the A/B baseline coalescing-invariant.

### 10.1 Loop-invariant VOICE_SET (encode-time hoist)

`planLoopHoists` (`live/src/driver/export-mmb.js`) emits a loop head's VOICE_SET
**before** the loop's jump target, so pass 1 applies it and the backward JUMP
lands past it. The target is an offset a label resolved to and the label emits
no bytes (opcodes.md §0x42), so the hoist moves the VOICE_SET across nothing
that writes a register: the register trace is unchanged — asserted by the
`voice-repeat` gate, which traces every test score encoded with
`opts.loopHoist` on and off.

The hoist is skipped when the loop body can leave the voiced registers different
from what that VOICE_SET set: another voice change, a PARAM_SET/ADD/MUL/SWEEP on
an op param / ALG / FB, or a macro on one of those (where it stops is not a
compile-time fact). It is skipped too after a macro on one anywhere earlier on
the track: its tail outlives its note, so it may still be writing when
iteration 2 comes round. (A sweep from before the loop needs no such rule: the
head VOICE_SET ends it, §10.) Those songs keep the head VOICE_SET inside the
loop, which restores the voice each iteration. `drv/tests/m3-voice-loop.mmlisp`
pins the body's three outcomes, `m4-loop-hoist-tail.mmlisp` the tail and the
sweep from before.

### 10.2 Repeated VOICE_SET (encode-time elision)

A snippet that carries its voice — `(def hh lead c)` played `hh hh hh` —
names the voice at every note. `planVoiceRepeats` (`live/src/driver/export-mmb.js`)
drops a VOICE_SET when the channel already holds that entry: the same track
set the same voice last, and nothing between could have moved a voiced
register (the same test as §10.1's: an op param / ALG / FB write, sweep, slot
read, or a macro on one of those), nor a macro tail from earlier still writing
one (§10.1). A level a note played with in between — `hh :tl1 10 c hh` — keeps
the second `hh`, which puts op 1 back; a sweep begun before the first `hh` does
not, as the first `hh` ended it. It stays
conservative where the linear order is not the order played: no marker, jump
or counted-loop edge between the two, and the channel is the track's alone (not
CH3's group, not a `:prio` layer, not fm6 beside PCM). An effect over the
channel is no exception — it plays over the ghost, and the restore puts the
part's voice back (§2.5).

The change-only handler already wrote nothing for such a VOICE_SET; the drop
saves its 2 stream bytes and the 68000's walk of the entry against the shadow.
Gate: `voice-repeat` — every test score encoded with `opts.voiceRepeat` on and
off writes the same registers in the same frames, and
`drv/tests/m4-voice-repeat.mmlisp` drops on each track what its comments say,
including under an effect.

## 11. Current Limits

- **PCM:** one to three voices, with a 32 KB single-bank profile or multi-bank playback for up to three voices on NTSC or PAL (§5.4); no runtime pitch. A loop point lands on the engine's 16-byte
  block, so the shortest loop is one block (1.1 ms at `pcm1`, 2.4 ms at
  `pcm3`).
- **Wire:** the single-bank host sends 960 pairs a second. The banked host
  supports up to five transfers per frame; command consumption is limited by
  the selected engine's expander capacity (§5). The song's opening
  setup is primed at load (§4.1), but a mid-song voice change on several
  channels (~30 writes each) takes a few frames to reach the chip.
- **One score resident at a time** (§2.3); songs share the sample bank
  through `bundle.mjs`, not the sequencer. Every song in a bundle plays on one
  engine profile. The shared library has the selected profile's sample limits;
  eligible bundles automatically expand to multiple banks.
- **SE** (§2.5): an effect's parts are tracks of the score it plays over, so
  every song carries the game's effects (a bundle compiles each song with the
  `"se"` file; the control data is small, the samples are shared). A part an
  effect displaced sounds again from its next note, not mid-note. No effect
  plays on CH3.
- **PAL:** supported by baking a second score (§3.3); one MMB, and its sample
  bank, plays correctly on one standard.
- **Hardware.** The SGDK example and a three-voice multi-bank score play on
  an Analogue Mega SG (an FPGA Mega Drive) from a Mega EverDrive X7. The images are graded in the JS machine (§12.4) and on BlastEm
  (§12.7); the slot that binds each rate has no margin, and the one wait the
  model charges from measurement — a read through the 68k window — was
  measured on BlastEm. Heavy DMA workloads and PAL have not run on hardware.
- **Bus stops** — the pumps' and SGDK's own (joypad reads, VBlank DMA) — are
  not repaid (§1.2).

## 12. Verification Strategy

There is no automated test suite for audio; verification is comparative, and
every gate runs on the host. `cd drv && npm run verify:all` runs §12.2–§12.8 but §12.7 (which needs SGDK
and BlastEm),
the claim, voice-hoist and glide gates, and the banked gates (`drv/README.md`
lists each).

### 12.1 `drv-player.js` — the executable spec

Executes MMB v0.4 with the §4 loop order and **integer-only math** (8.8
accumulators, the §7/§8 integer tables — no floats), in the live environment as
an alternate backend, and emits real frames in the §4 frame model
so it specifies the interface too, not just the music.

### 12.2 68k C ≡ `drv-player.js` — the hard gate

The C sequencer compiles for the host as well as for m68k (its core is plain C
with no SGDK dependency), so the gate is: run both over the same MMB, dump the
per-frame slot stream, diff at **zero tolerance** — same writes, same values,
same ports, same frames, same order. `npm run c-gate` runs the whole corpus
and prints what it ran; every score without a host schedule runs a second time
primed (§4.1).

Two things the C needs that the reference gets for free:

- **A shadow-validity plane.** `drv-player` keys its shadow with a Map, so an
  unwritten register never compares equal to anything; a zero-initialised C
  array would suppress the neutral patch's many writes of 0.
- **The drain must not render.** Once the song is over the harness closes slots
  until the spill queue is empty; those slots are *encoded only*. Running
  another frame there would invent traffic the reference never produces.

A PCM score's sample bank is a separate ROM bank rather than an MMB section, so
the gate hands it to the C as a separate file (`--samples`).

### 12.2a `claim-gate` — a channel's modulators do not outlive its owner

`drv/tools/claim-gate.mjs`, `npm run claim-gate` (and `:pal`). §12.2 compares
the two sequencers, so a rule both of them break passes it. A leak is not a
disagreement between players; it is register traffic the music never asked for.
So each case is a score and a **twin**, the same score with its modulators
removed, and over the window where those modulators must not be heard the two
slot streams must be byte-identical. Three cases: a plain eviction, a sound
effect's claim, and its restore. A fourth twin is the run where the effect
never fired (`p3-se-ghost`, `p3-se-pcm-macro`): from the part's next note after
the effect, a displaced part's stream is the song's — in time, its sweep moved
on. The windows are cut so one fits both video standards.
It also checks, every frame of every schedule with an effect, that a part is
suspended exactly while one running effect holds it, and that what an effect
set comes back: the channel's patch (`p3-se-patch`, a patch no voice number
could rebuild) and the noise mode (`p3-se-noise`).
### 12.3 The converter — `mmlpairs.c` ≡ its JS twin

`npm run pairs-gate`: first the frames themselves — the C sequencer's
records (`gate_main --frames`) against the reference's (`FrameRecorder`),
byte for byte, which holds the write ORDER the converter depends on (the slot
cannot: it buckets by port). Then the C converter and `tools/pairs-model.mjs`
turn the same records into pairs and PSG bytes, byte for byte, over the same
corpus — each with its own image's configuration — with late grabs injected,
with frames released as soon as rendered and at render leads 1 and 2
(which must give the same wire), with one and two
grabs a frame, and through the frame-view path the SGDK host uses.

The block-banked images' converter (`banked_writes`, §5.4) orders a frame by
its own rule and has no JS twin: a twin would show the two agree, not that
either is right, and `banked:sgdk` (`drv/README.md`) runs the 68000's own code on
BlastEm. `npm run banked:gate` holds it without the machine: its unit cases
(`tests/banked-pairs.c` — the grab reservation, the consumer's advance, the
generation fences, the short groups first), and each banked score down the
host's frame-view path (`view_main --banked`) against the wire recorded in
`tests/banked-pairs.sums`, so a change nobody meant shows. A change meant to
move the wire is checked with `banked:sgdk`, then recorded
(`node tools/banked-export-gate.mjs --update`).

### 12.4 The engine

The images run in `tools/machine.mjs` — a Z80 emulator plus the Mega Drive
slice it talks to: the YM2612's ports with a timer model written from the chip,
the bank register, the PSG port, and the 68000's bus grab as injected stopped
time. The reference for every DAC byte is `live/src/driver/pcm-model.js`, the engine
as a state machine, driven by the pairs the expander actually consumed.

- `npm run engine:gate` — each image with a host writing pairs once a frame:
  every interval, every DAC byte, what each START and RETARGET applied against
  what the host meant, the settling table, and every pair consumed once, in
  order, at the image's own slots. Cases: shots, loops and releases,
  retargets, level walks, clipping, a roll, a start and a retarget as close as
  the IDLE window allows. `npm run engine:gate:negatives` requires an uncosted
  instruction, a wrapping add and a missing IDLE window to fail it.
- `npm run engine:score` — real scores through the image each names, driven by
  the host model: every FM write per port in order (`$2B` in its own order, as
  it rides the PCM lane), every PSG byte, every DAC byte, the clock, PCM-vs-FM
  sync, and LATENCY — each START command, from its frame to the voice
  starting, within 4 frames (§6.6).

### 12.5 `ir-player` A/B — characterization

**Register-write log A/B** (`ab-compare.js`; `window.__abCompare()` in
the live app). The reference driver's frame-stamped register log is
diffed against `ir-player.js` output as per-register *state runs* (raw
write streams are incomparable: the IR player runs a continuous clock
and repeats values; the sequencer is change-only and frame-quantized).
Acceptance bands:

- **±1 frame** timing skew on every state change and key edge.
- **TL ($40–$4F) ±2** (the sequencer's integer tables vs the IR player's
  float sum); **F-number low byte ±1** (LUT cent interpolation vs float pow);
  **PSG tone period ±1**. Every other value exact.
- **$28 key edges compare per channel** — cross-channel write order
  within one frame is player-specific and carries no meaning.
- **Waiver — notes sounding across a TEMPO_SET**: the IR player
  schedules a note's key-off at onset-tempo (queued writes cannot be
  retimed); the driver counts gate ticks under the live tempo map and
  is the tick-exact one. Scores for exact A/B (ab-core) put tempo
  changes on all-track note boundaries.

`drv/tests/ab-core.mmlisp` (the core opcodes only, opcodes.md §3) diffs clean.
Songs using macros, sweeps, PCM or CSM diverge by construction —
the exporter pre-samples curves that `ir-player` evaluates in continuous time —
so `npm run verify:ab` (`drv/tools/ab-gate.mjs`) is a *characterization* gate:
each corpus score's mismatch signature (count + digest) is frozen in
`drv/tests/ab-baseline.json`, and the gate fails when a signature **changes**.
After an intended change, review the printed mismatches and re-freeze with
`node tools/ab-gate.mjs --update`.

The two players can agree and both be wrong, which an A/B cannot see; where a
rule can be stated, a gate checks the driver against it directly. `npm run
glide-gate` (`drv/tools/glide-gate.mjs`): at every key-on of
`tests/m4-glide-lag` and `tests/m4-csm-glide`, a gliding note's pitch (or
Timer A period) does not jump, and a note that does not glide starts at its
own pitch (language.md §14).

**Known open divergence.** A PSG soft-envelope on a gate-cut note
(`:gate-cut`/`:gate-ratio`) diverges at the note boundary: the IR player emits a
1-frame hard key-off (att 15) between notes, so they separate; the driver lets
the macro release value hold, so they connect. The gate key-off also lands on a
slightly different frame in each. Frozen in the A/B baseline, so it is watched.

**PCM is not in that gate — it has its own, and it is exact.** The browser's
IR preview does not approximate the driver's PCM: the worklet runs the
sequencer's voice model (`live/src/driver/pcm-voices.js`, the same class
`drv-player.js` uses) and the engine model (`live/src/driver/pcm-model.js`
`PcmLiveEngine`) on the bank an export ships, stepped at the image's rate —
8-bit, with the driver's 6 dB rungs, its 16-byte loop rounding and its loop-point
moves. `ir-player.js` only forwards the score's PCM events (note, release,
level, master, loop point; a loop-point sweep stepped with the driver's own
integer arithmetic, after the frame's events as the driver's step 3 does).
`npm run pcm-ab` (`drv/tools/pcm-ab-gate.mjs`, in `verify:all`) runs those
events through `PcmIrVoices` — the class the worklet runs — and requires the
**same PCM command bytes, in the same order, each within a frame** of
`drv-player`'s own slot stream, on every score the gate lists. The editor's
per-track PCM faders are a UI gain on a voice's samples before its rung, which
the driver does not have.

### 12.6 Tables

The reference computes every constant table (F-number, PSG period, level
offsets on the parts' ladders in `live/src/machine/chips/`, curve units) from
`live/src/ir/`, and
`tools/gen-c-tables.mjs` emits the same tables as C for the 68k
(`drv/68k/tables.c`, and the images' rate stamps in `drv/68k/mml_rate.h`).
Neither side re-derives a table. `npm run mirrors` checks that `mml_rate.h`, the
engine header and `live/src/driver/engine-images.js` describe the same single-bank
images, and that every generated artifact — those, and the banked images'
`mmlispdrv_banked_bin.h`, `mml_banked_rate.h` and `engine-banked-images.js` —
is what the generators build now.

### 12.7 On the machine

`npm run sgdk:gate -- <score>` builds a scratch SGDK project with
`install-sgdk`, runs it in a patched headless BlastEm (`drv/blastem/`) that logs
every DAC byte, every YM/PSG access by CPU and every bus grab, and grades the
log: every FM write per port and every PSG byte in the score's order (`$2B`
graded apart: it rides the PCM lane, ahead of the frame's FM; the reference is
given the example host's own SET_VAL of its knob slot before the song starts),
**every
DAC byte against `live/src/driver/pcm-model.js` driven by the engine's own state-block
writes**, the bus stops, PCM-vs-FM sync, and whether the FM's lag behind the
reference's frames climbs (a lost frame). Grading starts at the LAST ready mark
— `MMLisp_init` boots `pcm1` and `MMLisp_loadScore` boots the score's image
over it, so an earlier engine's samples are not this one's.

**Sound effects are graded here too**, which is the only place they run on a
68000: the example presses no buttons, so `--se effects.mmlisp` gives the score
those effects (as a bundle's `"se"` does) and has the ROM fire the first four
with `MMLisp_playSe` on a fixed schedule, counted in frames the sequencer
rendered so the host's settle does not shift them, and the reference is driven
with the same schedule (PLAY_SE, host command `0x09`). The parts sit on the
song's own channels, so what the machine runs is the whole suspend and restore.
`npm run sgdk:gate:se` is that run on `sgdk/example/demo.mmlisp` with
`demo-se.mmlisp`: FM, PSG and
PCM effects, one preempted and one dropped by priority, every FM and PSG write
in the reference's order and every DAC byte against the model.

Measured, four scores across the three single-bank images:

| | `m2-pcm` | `m4-pcm-2v-master` | `m4-pcm-3v` | `m4-pcm-loop-curve` |
| --- | --- | --- | --- | --- |
| image | pcm1 | pcm2 | pcm3 | pcm1 |
| rate between stops | 14375.68 | 10111.71 | 6653.43 | 14375.68 |
| lost to bus stops | −2.4 ¢ | −2.7 ¢ | −2.7 ¢ | −3.6 ¢ |
| longest runtime stop | 2,402 | 2,378 | 2,390 | 2,402 |
| DAC vs the model | all match | all match | all match | all match |

The lag floor moved 0.0–0.1 ms over an 8-second run: no frame is lost at one
grab a frame. `npm run sgdk:profile` times the driver's functions in the same
build. Needs SGDK, the m68k toolchain and the probe BlastEm
(`drv/blastem/setup.sh`).

`npm run light-study` places the generator at each voice count and prints the
highest rate a slot's work ceiling allows (`--target 0.95` for a margin) —
where the images' periods come from.

### 12.8 PAL

`npm run pal-gate` bakes every score for both standards and runs the driver on
each. Nothing else can see PAL: c-gate compares one stream against itself, and
ab-gate compares against `ir-player`, which previews NTSC only. The claim is
checked at the strongest strength the score admits:

| strength | when | what must hold |
| --- | --- | --- |
| `strict` | no macro, no sweep, no `$time` | identical writes, each at the same **wall-clock time** |
| `frames` | every duration written as `Nf` (the tick timeline comes out scaled 6/5) | identical writes, each on the same **frame number** |
| `gesture` | sweeps only, all written in musical time | each register's continuous runs start and end at the same wall-clock time |
| `span` | anything else (macros, `Nf` sweeps, `$time`) | the music occupies the same wall-clock time |

`strict` and `frames` are the two halves of §3.3 and `m4-pal-frames` /
`m4-pal-sweep` exist to pin them — each carries a `.pal.json` naming the
strength it must be met at, because a regression that quietly re-classified
itself would otherwise pass. The gate was proved against three injected faults:
an unscaled tempo increment (46 of 62 scores fail), an unscaled sweep length
(`m4-pal-sweep`, which the span check cannot see — the song still lasts as
long), and an unscaled `Nf` conversion (`m4-pal-frames`, caught by its pin).

## 13. Macro Engine

Macros (docs/language.md §10) are per-target parameter automation attached to
notes. The rich authoring vocabulary — step vectors, curves, multi-stage,
`#sus` sustain loops, `#rel` release, `_` holds, the `:step` clock, symbolic
coercion — is **lowered at compile time** to one uniform runtime shape (mmb.md
§15): a per-`:step` value array in three regions (attack / sustain-loop /
release). Curves and stages are pre-sampled; the driver never evaluates a curve
or easing at macro time. This keeps the engine small and reproduces `ir-player`
`_scheduleMacro` exactly, so the JS reference and the C share it under the §12
gate.

**Coverage.** Implemented in `drv-player.js` and the C sequencer: the `steps`,
`curve`, and `stages` macro forms on i8 targets that ride the PARAM_SET apply
path — the common envelope/LFO case (VOL/VEL/FM_TL/…). Curve and stage macros
are pre-sampled at the `:step` clock in the exporter (a one-shot curve fills the
attack region and holds its last value; a looping curve/stage fills the sustain
region; `(wait key-off)` marks the release boundary).

- **NOTE_SEMI** (a macro's target; as a stream op's, NOTE_PITCH with its slot
  ×100, opcodes.md §6): a semitone offset written to the pitch
  register at note+semi each `:step` (no retrigger, no change to the sticky
  `:pitch` state) — the classic chiptune arpeggio, on FM and PSG.
- **NOTE_PITCH** (i16, pitch envelopes / vibrato shapes): the descriptor carries
  flags bit0 (i16), the value blob is 2 bytes per `:step` (cents, hold sentinel
  `0x8000`), and the stepper reads it wide and rides the PARAM_SET apply path.
  Gated by `m3-macro-pitch` on FM and PSG.
- **Multiple macros per channel** run together (up to 8, keyed by target —
  e.g. a VOL envelope + a NOTE_PITCH vibrato + a NOTE_SEMI arpeggio): the active
  ids stay compact and insertion-ordered (matching drv-player's Map),
  `MACRO_SET` replaces same-target in place and appends a new target,
  `MACRO_CLEAR` removes one target (or all on `0xFF`), NOTE_ON instantiates
  every active into its running slot, and the stepper steps them all. Gated by
  `m3-macro-multi`.
- **KEYON** (macro-only target, retrigger; gated by `m3-macro-keyon`): a nonzero
  step re-attacks the note — except the **first** one, which lands in the note's
  own frame, where the note has just attacked; a leading `1` is a no-op and the
  roll starts at the second step — it restarts the channel's envelope macro
  slots to their attack (level and timbre: `:vel`/`:vol`/`:tl`… replay; `:pitch`
  and `:semi` run on, so a retriggered arp keeps its place, and so does `:pan`)
  and, on FM, re-keys
  the hardware EG (`$28` off→on). After key-off (a `#rel` echo tail) a tap only
  re-keys the EG — the envelopes play their release through the taps — and
  the KEYON slot's end keys the channel off a step after its last tap (the
  TAIL state). `mml_done` waits for a release or tail still playing, and for a one-shot sweep
  (a closing fade or glide); a loop curve never ends and does not hold it. KEYON
  slots step first in the frame, so a
  restarted envelope takes its first step in the retrigger's frame, and a
  tick-clocked one counts from the retrigger's tick. PSG has no hardware EG, so the
  soft-envelope restart is the whole effect. On an FM3 operator track the
  retrigger re-keys **that operator's bit alone** (§13.4). A PCM voice (§14)
  re-attacks by a `PCM_START` of its blob from the head, sent after the frame's
  level steps so it carries the restarted envelope's level (no `PCM_VOL` of
  its own); after key-off it re-plays the released blob once through.
- A frame `:step` (`Nf`, the default `1f`) clocks the macro on 60 Hz frames,
  its tick `:len`s resolved to frames at the note's tempo (compiler side). A
  tick `:step` (`16`, `1/16`, `24t`) clocks it on the note's track ticks
  (MACRO_TABLE `flags` bit3, §13.2), its lengths resolved to ticks.
- A release that left out its `:from` (MACRO_TABLE `flags` bit4, mmb.md §15)
  starts from the last value the slot wrote before the key-off: the slot
  keeps that sample (`last`, 2 bytes; none yet: the release's `:to`), and
  each release step writes `to + (from − to) × r / 128` (`/ 32768` on an i16
  macro) from the stored share `r`, so a note let go mid-decay falls from
  where it is.
- A macro curve's slot-fed `:from`/`:to`/`:rate`/`:len` is baked to the slot's
  init, and the export says so (`W_MMB_DYN_BAKED`).

The hard gate is C ≡ `drv-player` at zero tolerance; the `ir-player` A/B is
informational for macros.

### 13.1 Sticky active set + trigger

`MACRO_SET {macro_id}` binds MACRO_TABLE[macro_id] as the **active macro for
its target** on the track (sticky, replacing any active macro on that target);
`MACRO_CLEAR {target}` clears one (`0xFF` = all). The channel
holds up to **8** binds (`MML_MACRO_BINDS`, §4.3); a `MACRO_SET` for a ninth
target is ignored (deterministically, in both players). On **any** `NOTE_ON`
the sequencer instantiates each active macro into a **running slot** (one per
bind: {descriptor, step clock, cursor, state}).

A bind belongs to the **channel**, not to the track that wrote it, so claiming
the channel clears it (§2.2). A sound effect's claim keeps the displaced
part's binds in the channel's ghost and the restore re-instantiates them
(§2.5); the ghost holds all 8.

### 13.2 Per-frame stepping

In the frame loop (§4 step 3, after the sweep engines), each running macro:

1. advances its step clock; on a `:step` boundary it writes `values[cursor]`
   to the target through the **same** per-target apply path `PARAM_SET` uses
   (level composition, cent pitch, pan snap, …), skipping the hold sentinel;
2. advances `cursor` with the region rules — attack once, then the sustain
   region cycled while the note is keyed, jumping to the release region at
   key-off (from wherever it is, attack included: release[0] lands on the
   key-off's own frame), then playing release once and ending; an empty
   release region (`release == count`) ends it at key-off, holding its value.
   A macro with no release region (`release = 0xFF`) ends at key-off on VEL,
   VOL and KEYON; on every other target it does not see the key-off and runs
   on as if keyed until the channel's next note re-instantiates its slots — a
   vibrato through the release and a rest (language.md §10, *After key-off*).
   An empty attack/sustain (`[#rel …]`) writes nothing until key-off.

A `:vel` macro owns the note's level, so a note-on composes from the macro's
first sample (the one that lands in the same frame, scaled by its slot where
the macro is a scaled one), not from a stale velocity
it would then overwrite; with no first sample (a leading hold) the note takes
its own velocity. **Pitch goes the same way**: the note-on writes the pitch
the note sounds from — the first sample of a bound `:semi` / `:pitch` macro
(the later bind winning, as in step 3), over the value a NOTE_PITCH sweep
(a glide) writes this frame — before its key-on, so the key-on never sounds
the plain note first; step 3 then writes the same value. An `fm3-N` note's
pitch arrives by FM3_OP_PITCH ahead of it and keeps that order. On PSG, whose level *is* the envelope, a `:vel` or `:vol`
release is the note's decay: key-off leaves the attenuation to it rather than
silencing the channel, and the step after the release's last sample silences
it.

**The clock.** A frame `:step` counts 60 Hz frames. A tick `:step` (MACRO_TABLE
`flags` bit3) counts the ticks of the note's track: the slot takes the track's
accumulator as it stands after the note's tick and adds the frame's tempo
increment each frame, so its steps land on the track's own beat grid at any
tempo — a 16th at 118 BPM is 7.63 frames, which a frame count would round to 8
and drift a frame and a half per bar — and keep counting through a held note.
A frame that crosses several steps takes each in turn. A release counts from
the key-off's tick, its first step on the key-off's frame. Gate:
`m4-macro-tick`.

An **override** pitch macro (`:pitch`/`:semi`, no `+`) writes the note pitch from
the sample alone each frame and does **not** persist to the channel's sticky
`:pitch` base — so once the macro ends or is cleared (`(macro :pitch none)`) the
following notes play at their true pitch, with no residual detune.

Two macro flags (MACRO_TABLE descriptor, mmb.md §15) modify the sample before
it is applied. **Additive** (bit1, `:pitch+`/`:semi+`): the sample composes with
the channel's live `:pitch` offset instead of replacing it. **Scaled** (bit2,
`(* <LFO> $slot)`): the sample is multiplied by a value slot read **live each
frame** — `(sample × (slot & 0xFF)) >> 8`, magnitude multiply re-signed toward
zero. The slot id rides one byte appended after the value blob. This is the
frame-tier interactive knob — the game writes a slot (`MMLisp_setVal`) and a
vibrato/tremolo depth follows in real time, at the host-call latency (§3.4).

A **noise macro**'s NOISE_MODE steps are the channel's mode, which every
noise note re-asserts: each step is written as it steps, through a rest and a
level of 0, as a timbre word's macro runs, and the last one stays.

A **song word's macro** (MASTER, LFO_RATE, NOISE_RATE, VAL0–15) moves the
live value and leaves the song's alone: its step marks the word moved by its
channel, and any other write to the word — a value, a sweep's step — sets the
song's value and clears the mark. The channel's next key-on (`note_on`,
`pcm_note_on`) with no macro bound on the word writes the song's value back
where its own channel moved it last; `READ_PARAM` and a `+` / `*` read the
song's value.

`NOTE_SEMI`/`KEYON` (macro-only targets, opcodes.md §7) resolve here: `NOTE_SEMI`
adds `value × 100` cents to the note pitch (no retrigger, chiptune arpeggio),
`KEYON` retriggers key-on when the value crosses ≥ 0.5.

### 13.3 Ordering

Running slots step in a fixed order (active-set index, ascending channel) so
the register trace is deterministic — the same requirement as the sweep engine
(§4). Macro writes and sweep writes on the same target in the same frame follow
their engine order (sweeps first, then macros), matching the reference.

A macro steps while its channel is **keyed** (note active), which is distinct
from **audible**: a `:vel`/`:vol` macro can drive the level to silence (PSG
att 15) mid-note without ending the note, and must keep stepping so it can bring
the level back up. So the engine keys off status bit0 (keyed), set at NOTE_ON
and cleared at channel-off — not bit1 (PSG audible). A level macro re-applies to
the output (FM carrier TL / PSG att) each step, sharing the PARAM_SET path, so
it updates the sticky `:vel`/`:vol`; a following note re-establishes its own
level on its NOTE_ON (or its own macro's first step), and the change-only shadow
absorbs the transient.

### 13.4 FM3 independent-OP mode

`FM3_MODE {mode}` (0xA3) sets CH3's mode register `$27`: mode 1 sets bit6
(special / independent-OP), mode 2 sets bit7 (CSM), mode 3 sets bit7 too and
keeps the operators as tracks (`fm3_ops`, §9), mode 0 clears both. In
special mode CH3's four operators run at independent F-numbers with their own
key bits; modes 1 and 3 route channel ids 16-19 to them (`fm3_op_for`).

The score splits this across coexisting tracks: a note-less `(fm3 voice)`
track carries the shared patch and channel level state, and `fm3-1`–`fm3-4`
each drive one operator. `fm3-1`–`fm3-4` ride channel ids 16-19 — one each, so an operator can hold
state of its own; channel 2 is the shared CH3 alone. Each operator note emits
`FM3_OP_PITCH {op, note}` (0xA4) — writing that operator's F-number registers
(OP4 → the CH3 base `$A6`/`$A2`; OP1-3 → `$AC+idx`/`$A8+idx` with
`idx = op mod 3`) — followed by a `NOTE_ON` that keys the operator.

Keying is a shared 4-bit mask: each operator's key sets/clears its bit
(OP1 = `$10` … OP4 = `$80`) and re-emits `$28 = mask | 0x02`. An operator keys
off at its gate like any other note, so consecutive operator notes attack
(opcodes.md §3.1); operator notes never carry the legato flag. The driver derives
the operator from the channel id (16-19 → 1-4); F-numbers go through the
change-only shadow, key edges bypass it. Under CSM (mode 3) the mask is kept
but never written: the operator's key is its TL (§9).

**Pitch is per operator.** Each operator keeps its own note (from
`FM3_OP_PITCH`) and its own sticky `:pitch` offset, and everything that moves
pitch on an `fm3-N` track writes that operator's F-number pair alone:
`PARAM_SET NOTE_PITCH`, a `PARAM_SWEEP NOTE_PITCH` (a glide or an inline sweep),
and the NOTE_PITCH / NOTE_SEMI macros. `FM3_OP_PITCH` itself writes the note
with the operator's offset applied. For that, the operators have sweep banks
and macro-engine channels of their own — banks 13–16 and macro channels 10–13.
An operator is *keyed* for the macro engine
when its own mask bit is set. Gate: `m4-fm3op-pitch`
(a glide on op1, a `:pitch` vibrato on op2, a `:semi` arpeggio on op3, a sticky
`:pitch` plus an inline sweep on op4 — each on its own registers).

**The patch is CH3's.** Past pitch and level (below), every target on an
operator track — ALG, FB, any operator's TL/AR/DR/SR/RR/SL/KS/ML/DT/SSG/AM,
pan, AMS/FMS — is the shared CH3's: a `PARAM_SET` / `PARAM_ADD`, sweep or
macro on channel ids 16-19 writes channel 2's registers, exactly as if written
on the `(fm3 …)` track. So `:tl2` on `fm3-2` is operator 2's voiced level and
`:fb` on any `fm3-N` is the channel's feedback. Gate: `m4-fm3op-timbre`.

**Keying is per operator too**, including `:keyon`: a retrigger drops and
restores that operator's mask bit and re-emits `$28`, so the operators sounding
alongside it are untouched. Consecutive operator notes re-attack for the same
reason every FM note does: an operator note never carries the legato
flag, so a full-gate note's key-off lands in the next note's dispatch, before
its key-on, and the envelope sees the transition. Every edge rewrites the whole
mask, so the order of the edges within a frame is the frame's `$28` sequence:
the tracks in ascending index — each tick's gate key-off, then its dispatch —
and then the macros in ascending operator, a retrigger being its off and on.
The IR preview queues the key edges with that order and writes each frame's
once no later dispatch can add to it, so it emits the same sequence.
Gate: `m4-fm3op-keyon` (op2 and op3 rolling on different `:step` clocks under a
held op1 and op4, including a frame where both fire).

**Level is per operator too.** Each operator's TL is

```
voiced_tl[op] + dB(vel[op]) + dB(vol[op]) + dB(CH3 vol) + dB(master)
```

on the one level ladder (§7.1): its own `:vel` and `:vol` from its `fm3-N`
track, the **group fader** the note-less `(fm3 …)` track writes as the
channel's `:vol`, and the global `:master`. It is recomposed on every note of
that operator, so a level change between notes always lands, and the group and
master terms move all four. Whether the operator is a carrier under the current
algorithm is not consulted: on alg 7 — four independent voices, the reason the
mode exists — this is its volume, and on a modulator it is its modulation
depth, which is a level too. `vol 0` therefore attenuates that operator to
silence rather than muting its key, which is what "no modulation" means for a
modulator. The key's mute is the channel's (§7.2): the group fader or the
song's master at 0, and no operator's note keys. An operator not keyed writes
no key-off. Gates: `m4-fm3op-level`, `m4-fm-mute`.

## 14. PCM

`pcm1`–`pcm3` are the language's PCM voices, played through the fm6 DAC.
Samples are declared with `(def-pcm name …)` and exported as a sample bank beside
the MMB (mmb.md §10). A score's PCM voice count is its `:pcm-voices`, else the highest `pcmN` it
uses; it is written in the MMB header and picks the engine image (§5).

A `PCM_NOTE_ON` becomes a `PCM_START`, or `PCM_START_BANKED` for multi-bank
playback, in the frame (§6.3): where the note
starts in its blob, END and WRAP. Every note has four points (below): a RANGE
and, inside it, a LOOP; whether it loops is the NOTE's (`:mode loop`, bit 7 of
the opcode's note byte), not the sample's. A shot plays its range once and
parks. A looping note starts at the range's start, runs into the loop and
repeats it; its `PCM_NOTE_OFF` becomes a `PCM_RETARGET` to the range's end
with WRAP at silence, so the tail plays out. A `:mode gate` note plays as a
shot; its `PCM_NOTE_CUT` becomes a `PCM_RETARGET` with END at the window's
start (`$8000`, which every pointer is past) and WRAP at silence, so the voice
parks at its next block edge (`pcm_cut`).

**fm6.** A PCM note sends `$2B = $80` where the DAC is off (its first, or the
first after an fm6 note), and an fm6 key-on sends `$2B = $00` where it is on
(`key_on`), both through the PCM lane, ahead of the frame's FM pairs (§6.6):
fm6 is the DAC from a PCM note to the next fm6 note and FM after it. The
engine is told nothing — its voices play on and it writes `$2A` as ever,
unheard while the DAC is off, and heard again when a PCM note turns it on. A
score without fm6 notes keeps the DAC from its first PCM note; one without
PCM never writes it.

**Pan.** The DAC comes out on fm6's L / R bits (`$B6`), so the voices share
one pan. A song's pcm track's `PAN` — its PARAM_SET, relative write, sweep and
its stop — is fm6's (channel 5), as if written there (`param_ch` routes it
at the opcode), so the latest write from fm6 or any of the song's pcm tracks
wins and ends a sweep running on it. A PCM SE's `PAN` is its own (`se_pan`,
its sweep in its voice's bank): from the effect's start — which writes `$B6`
at centre — to its end the DAC's L / R are the effect's (`b4_of` composes
`$B6` from `se_pan` while any PCM SE plays), and the song's writes move
fm6's state unheard; the effect's end writes `$B6` from the song's state
again. That costs a write at the effect's start and end, and a scan of the
tracks on a `$B6` write — nothing a frame. The host's `SET_PARAM` of a pcm
channel's PAN is the song's. Gates: `m4-pcm-pan`, `p3-se-pcm-pan`
(claim-gate).

**The four points** start as the sample's — the range `:pcm-start` /
`:pcm-end` / `:pcm-len` (the whole sample when the def sets none) and the loop
`:loop-start` / `:loop-end` / `:loop-len` (the range when the def sets none) —
mapped to baked bytes by the exporter, with the track's own writes laid over
them, clamped to `rs ≤ ls ≤ le ≤ re` within the blob, and rounded to whole
blocks by the sequencer (`pcm_points`, twin of `live/src/driver/pcm-model.js`
`pcmNotePoints`). A shot, and a loop note once released, widen the range to
whole blocks — the start down, the end up — so they play at least what was
given, and the whole blob when the range is the whole sample
(`pcm_range_points`, twin of `pcmRangePoints`):

```
rs' = 16·floor(rs/16), within 0..len−16
re' = 16·ceil(re/16), within rs'+16..len
START = src + rs',  END = src + re' − 16,  WRAP = silence
```

A held loop note rounds its loop to the nearest block (`pcm_loop_points`, twin
of `pcmLoopPoints`) and starts at the range's start, or at the loop's when
rounding put that earlier:

```
le' = 16·round(le/16), within 16..len
ls' = le' − 16·max(1, round((le − ls)/16)), at least 0
START = src + min(16·floor(rs/16), ls'),  END = src + le' − 16,  WRAP = src + ls'
```

so the first pass plays `[rs', le')` and every later pass `[ls', le')`. On a
one-cycle loop the rounding is a detune. The release is the shot's END and
WRAP, sent as a RETARGET from wherever the pointer is.

**A point may be MOVED while the note sounds** — this is what the block edge's
RETARGET exists for beyond the release. `PARAM_SET` / `PARAM_SWEEP` on
`LOOP_START` / `LOOP_END` / `LOOP_LEN` (0x43–0x45) or `RANGE_START` /
`RANGE_END` / `RANGE_LEN` (0x46–0x48) carries a byte offset into the playing
blob (opcodes.md §7); the voice keeps each span as a start plus a bound and
whether the bound is an END or a LEN (`rs`/`r_bound`/`r_kind`,
`ls`/`l_bound`/`l_kind`), and a write recomputes END and WRAP through the same
clamping and rounding and sends one `PCM_RETARGET`. A LEN holds the length
when its start moves; an END pins the end. A loop point never written follows
the range (`ls_set`, `l_kind` 0). The pointer is the engine's, so a moved
range start reaches only the next START.

A write is also KEPT, like any track parameter: the voice remembers the last
start and the last bound of each span (`o_rs`, `o_r_bound`, `o_ls`,
`o_l_bound` and their kinds), and each note starts from the def's points with
them laid over it in the same terms — a def's bound counts as a length from
the start it pairs with. So `:loop-start 100ms :loop-len 16 c` sets the loop
of the note it precedes, and of the notes after it.

Two things this needs, both of which the sequencer does:

- **The sweep engine reaches the PCM voices.** Its banks are the ten register
  channels, the three voices and FM3's four operators (`sweep_bank`,
  `MML_SWEEP_BANKS` = 17, twin `_sweepBank`).
- **A RETARGET goes out only when the rounded block moves.** A sweep is
  recomputed every frame and mostly lands inside the same 16 bytes; sending it
  regardless would spend six bytes of every slot on it, sixty times a second.
  The voice remembers the last END/WRAP it sent (`sent_end`/`sent_wrap`).

A released loop note plays on to its range's end, so after a note-off only
`RANGE_END` / `RANGE_LEN` still move its sound; every write is kept for the
next note.

**Per-channel volume (`:vel` + `:vol`).** `:vel` and `:vol` on a `pcmN` channel
ride the FM/PSG velocity/fader ladder (2 dB/step). The sequencer composes them
— in eighths of a step, as vel is held (§7.1) — into one per-voice
attenuation on the 6 dB grid, rounded once:

```
n = (120 − vel) + 8 × (31 − vol)
shift = min(PCM_MAX_SHIFT, round(n / 24))   # PCM_MAX_SHIFT = 4
mute  = (vol == 0) || (master == 0)
        || (shift + master_shift >= PCM_TOTAL_MAX_SHIFT)    # = 7
```

so the same `:vel`/`:vol` mean the same loudness on a PCM voice as on FM/PSG.
`vel` never mutes — `vol 0` is a hard mute, and so are the two master
conditions (§14.1). The compose runs on the 68k once per `PARAM_SET VEL`/`VOL`
(and for every voice on a `MASTER` change, because master decides the mute) and
reaches the frame as `PCM_VOL`; `vel`/`vol` persist per voice. A note's level
rides its `PCM_START`, so a note-on composes without a `PCM_VOL` of its own.

**Macros and the key.** The macro engine runs on the three voices as on FM
and PSG (§13): `:keyon`, `:vel` and `:vol`. A voice is **keyed** from its
note-on to its key-off — a `PCM_NOTE_OFF` or `PCM_NOTE_CUT`, a REST, the track's end, or the
host's `KEY_OFF` / `STOP_TRACK` — and the key-off is where a macro's release
region starts. The key-off also releases a loop (above), which is how a
`:len 0` loop is let go. The compiler emits a shot's `PCM_NOTE_OFF` only when
its macros listen for one and its gate is shorter than its length.

### 14.1 `:master` is folded into each voice

`:master` is common to every voice, so it is not in the per-voice shift. It
reaches the frame as the voiceless `PCM_MASTER`:

```
master_shift = min(PCM_MASTER_MAX_SHIFT, round((31 − master) / 3))    # = 6
```

and the host folds it into each voice's rung page:
`page = LUT_PAGE + (mute ? 0 : 7 − (shift + master_shift))`, silence past −36 dB.
A master change re-sends the LEVEL of every voice whose page moves.

**A stepped DAC level is by design.** 6 dB rungs are the model; what the level
has to do is move when the fader moves and reach silence at `master 0`, not
subdivide finely on the way.

### 14.2 Pitch-baked samples

The engine does not resample and has no octave step. The exporter runs each
sample's `:fx` chain (language.md §16) — the driver has no effect of its
own, so every layer plays the same processed bytes — then resamples it at
build time, once for every note it is played at, to the rate at
which that note advances one byte a sample at the image's DAC rate, and pads
the blob with silence to whole 16-byte blocks (mmb.md §10.1). The bank carries
the image's rate as its stamp, and a loader refuses a bank baked for another
image.

### 14.3 Where the layers disagree

- **The browser.** The live player's IR preview plays PCM through the driver's
  own voice model and engine (`live/src/driver/pcm-voices.js`, `pcm-model.js`) on the
  bank an export ships, so rate, 8-bit output, levels and loop rounding match;
  `npm run pcm-ab` checks it sends the driver's commands. What differs is the
  timing: its events land on the audio clock, not on 60 Hz frames.
