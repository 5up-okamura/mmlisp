# Targets beyond the Mega Drive — rulings and open items

What each machine does is language.md §19; how a chip's encoder works is in
its file's header (`live/src/machine/chips/`). This file keeps only the rulings not
to re-propose, the traps the code does not explain, and what is open.

The other machines have no driver on purpose: a score there is delivered as
a VGM that existing players run (the preview and the VGM come from one
register log). Hardware playback and game integration are given up.

## Rulings

- **`def-fm` is the one FM voice form**, the OPLL's 2 ops included (no `def-fm2`).
- **Play what can be played** (§19): a voice says so once, and only if it
  plays. A gm import alone gave 2,336 lines on msx.
- What a machine lacks is hidden in the Live panel; a menu item is disabled.
- **The voice hoist is the driver's alone** (`target.driver`): on a VGM
  target it cut notes 40 ms and moved voices off their beat.
- **Lists declare nothing about targets**: a mark comes from what a set or
  snippet is (a def's kind) or writes (its channels). An audition sounds on
  the score's machine; a wave preset on a machine with no wave has no ▶.
- **Names** (guide.md §25): gm keeps its prefix (the new-file template
  imports it, and an import hides a ROM voice of the name); a wave's role is
  a macro (`wave-piano`) for the same reason; the ROM voices read as 4-op
  stay what a role is with nothing imported (the importers rely on it).
- **A part's resolution is its encoder's**: `def-wave` stays −128..127,
  `:pan` reaches the encoder unsnapped, the FDS's 64 steps are a whole
  repeat, never interpolated. No kind-adapter registry.
- **Review the layering regularly** (the user): grep outside `chips/` and
  `targets/` for `=== "x68k"`-style names, `part.name ===`, `hasPart("…")`
  and abilities inferred from something else; declare them on the part or
  chip instead.
- **The FM-PAC's −45 dB floor stays** (the chip, and MGSDRV's v0).
- **The OPM's voiced noise is fm8's `:mode noise`**; `noise` stays the bare
  operator, for scores moved from the PSG targets.
- **`drvBpm` rounding stays** (0.02–0.04 % off; ~50 ms over 2.5 min against
  MXDRV): compare note lengths, not absolute times, past the first minute.
- **gb level**: zombie mode with the target in the high nibble. Rejected: a
  retrigger per level (the LFSR resets, a 60 Hz loop); the hardware envelope
  as a word (imports bake it); Furnace's sequence ending on `$08` (silence on
  the MAME cores).
- **A 4-op voice on the OPLL / VRC7 is the nearest ROM voice**: as user
  voices, three voices on six channels overwrote each other at every key-on.

## MIDI (midi) rulings

- No chords (a chord is several channels); `drum1`–`drum8`; no `def-midi`
  (`:prog` / `:bank`, a patch a `def`); `:vel` stays 16 steps.
- A CC a word writes is the word's. The faders scale the output's
  velocities, not the score.
- The GM output is a node of its own. Turned down: GM in the chips'
  worklet, an FM GM (libOPNMIDI's bank), a first-party SF2 player.
- Measured (iPhone, iOS 18.7): a first-use decode on the audio thread costs
  a block 39–61 ms (hence the preload); every sample decoded is +175 MiB.

## Machine conversion rulings

- **At the words' level, not through the VGM**: `:gate`, glides, curves,
  the voices and the loop must survive.
- **Pool order is the user's**: nothing drops while a channel is free; FM
  stays on FM; bass and melody first; kick and snare a channel each, the
  rest layered.
- **Onto the OPLL, one own voice stays a 2-op def-fm** (only one: several
  rewrote one another's sound).
- **A converted score holds only what it plays.**
- **The mix never plays quieter than the song**; a level change is a
  `def-mod`; only normalize and the limiter sit in a def-pcm's `:fx`.
- **One road**: every song import writes its own machine's score, any other
  machine is that score converted (Open onto X ≡ Open + Convert). A song no
  one machine has every chip of becomes the machine's that keeps the most
  notes — never the MSX (its channels need tuning by hand).
- **Machine options** (fc's cartridges, msx's SCC / FM-PAC, pc88's Sound
  Board II, x68k's PCM8): the same on all four, remembered per machine in
  the prefs so a run of songs needs no resetting; not in the MCP.

Open:
- A phrase at several octaves takes its lowest play's lift under a tone's
  floor (said; split per octave if a score needs it).
- On pce / gb a wave row beats a noise row in three surveyed songs.

Test material (outside the repo): the user's Dropbox GameDev/VGM/Downloads
(VGM, MDX, MGS, mucom88, MIDI, NSF, .dmf); DTWNB MDX set; BF_4TH.MGS;
pcmt13.muc; Koshiro's sampl1–3.muc (onitama/mucom88 `package/`, CC BY-NC-SA).

## Traps the code does not explain

- **DPCM loads its bytes on every hit**, no residency cache: a VGM's loop
  jumps back with the RAM as the song's end left it.
- **Live sends a sample frame's writes as one `stream` message**
  (DDA, DPCM loads and starts): per-write messages stalled the page ~100 ms,
  and a timed start played the previous hit's bytes for up to a block.
- **The pce noise note is a rate index**, not Hz (a Hz mapping put every
  note at rate 0); the LFO's depth wraps the 12-bit period, not clamped.
- **pce `:wave` inside a note is written there** (Bad Dudes steps waves
  through notes); the macro skips a step naming the playing wave.
- **gb**: a VGM's loop jumps back with the level as the end left it, so a
  move before the first key-on after the loop lands off on SameBoy (not
  handled).
- **MDX follows MXDRV** (portable_mdx), not mdxmini (wrong on volume, gates
  after a tie, `k`, the LFO shapes, MA). MGS follows MGSC 1.11's reference;
  an AI answer that read `/ \ _` as volume moves is wrong.
- **The NSF state hash leaves out the chips' registers** (they would put
  the loop a section late). Falsion's two-pass loop is exact (its driver
  detunes pulse 2 every other pass): not halved.
- How to hold an MDX import to MXDRV: portable_mdx with an `fprintf` in
  `Opm::OpmPoke` and a tick counted in the Timer B interrupt, against
  `IRPlayer.captureRegisterLog`. MGS: `tools/scripts/ab-mgsdrv.mjs`
  (`npm i --no-save libkss-js`).

## Tracker imports against Furnace (2026-11-28)

`node tools/scripts/ab-furnace.mjs <dir>` imports each .fur / .dmf and lists
the registers Furnace's VGM writes and ours never does (Furnace 0.6.x,
/Applications/Furnace; its demos/ and the user's deflemask/ folder). It sees
a part left out, not a value off: for pitch, compare the chips' writes.
Open, in the order worth taking:
- **A DMF's pitch, the chips not yet read**: off linear pitch a slide moves
  the chip's own value (import-tracker.js CHIP_UNITS), read from Furnace's
  VGMs for the YM2612 (an F-number on a block an octave from C, a tick spent
  changing block) and the SN76489 (the period). Every other chip's slides
  and portamento are still read as linear, and the import says so: take
  each from its VGM — NES, Game Boy, PC Engine, the OPM, the AY.
- **Genesis DMFs against Furnace** (43 songs). Pitch: FM notes' start / min
  / max within 10 cents of Furnace's 97.9% (Furnace's VGM ends on the loop's
  first note again — one key-on more a channel, not a fault). Levels, a
  frame at a time (carriers' TL summed within 1.5 dB, the SN's attenuation
  exact, ±3 frames): FM 99.1%, PSG 98.0% (a row that jumps is timed by the
  row played next; a column of 0 leaves the note keyed). Not faults in the
  score: TL 127 against :vol's floor (-95 / -83 dB), FM6 keyed under the DAC. A VGM reader must skip the DAC
  stream commands (0x90-0x95: 5 5 6 11 2 5 bytes) or Furnace's times drift.
  Left: a portamento from a note a slide is moving starts from the note's
  pitch, a frame late (MMLisp's glide is from the note written;
  shovelknight); E5xx and 04xy in cents where Furnace
  moves the F-number;
  sonic3clear fm1 93, dkc fm5 66, they_come_from_above fm3 89, organic_spring
  fm4/fm5 ~88. Two speeds a row each (3.5, 7.5 frames a row) drift a few
  frames a song from the 8.8 tempo increment (driver.md §3.2), not a fault.
  shovelknight's pitch score is partly the scorer: FM6's kick, whose 0280
  slide Furnace runs two ticks into the row after its note off while the
  next voice's burst (voice-hoist) lands there here.
  An FM operator effect (11xx-1Dxx) under a sounding note waits for the next
  note (Furnace writes it at once). The SN noise (sms.cpp) as `:mode` and `:noise-rate`:
  mode 99.7% of its frames, its period where it follows tone 3 99.7% (±3%,
  ±3 frames; over half those frames are periods 1-8, the hi-hat idiom).
  Under snNoLowPeriods (a DMF, a .fur before 108) a noise note from row
  note 94 up is period 1; a fixed-mode step writes the register only on a
  note named C, C# or D. Easy noise is off for an SMS DMF (dmf.cpp sets
  noEasyNoise on system[0] SMS, not on the Genesis's SN) and a .fur chip
  flag noEasyNoise=true; then an arp note over raw 156 (MIDI 132) folds an
  octave down. The 7 demos it changes: noise period 70% -> 95%. Furnace
  writes period 0 where the easy formula goes negative; MMLisp clamps to 1
  (a scorer difference). Left: a slide under an instrument's arp macro
  (~50 notes: syrvanmechanoid, Solar_Man, Last Frecuency System) and a
  portamento on the noise; Last Frecuency System (sn7, 21%) switches
  follow / fixed mode inside a note by its duty macro and takes the fixed
  rate from note + arp, which env's snModeOf does not.
- **A .fur's rules not measured**: the arpeggio's first tick (the note
  itself) and a slide staying on the channel were read from DMFs and apply
  to every module. Its flags are read by papers/format.md (newVolumeScaling
  the extended block's seventeenth — read from the wrong byte before
  2026-11-28, so the .fur imports of 23 of Furnace's 394 demos changed).
- **OPLL → msx**: user voices (`00`-`07`) and channels 7-9 not written (3 of
  4 songs). **NES → fc**: the DMC (`$4010`-`$4013`) in 8 of 34. **YM2608 →
  pc88**: the ADPCM-B and CH3's extended mode, all 4. **AY + SCC → msx**:
  channel C's period and level in 2 of 3. **Genesis**: CH3 extended mode's
  operator pitches in a few.
- AY: Furnace's auto-envelope period is truncated (887 → 110), ours rounded
  (111) — a slower beat against the tone; and a channel off the envelope
  still writes its shape on Furnace (the three share it), which MMLisp's
  lanes do not (Drifting in Colour's SSG3 sounds a triangle where Furnace's
  is a saw, 3.3-3.7 s).

## Open per machine

- **pce**: Bad Dudes' channel 6 differs by its duty flicker (roadmap).
- **fc**: Kirby 03 SQ1 holds a staccato note 50 frames long. The curve option
  `:duty` is 1–255 while the track word is sixteenths (raise if it
  confuses).
- **fc expansions**: every chip at once clips.
- **NSF**: the 6502's cycles are not bus-exact; $4015 and the FDS's other
  registers read back 0; VRC6 / N163 notes are keyed by level; $9003's
  shift is not followed; Parodius #03's DMC is 92 frames short.
- **gb**: an old-INST .fur (< 127) loses its
  envelope sequence; Furnace demos Pleasure_of_Tension, spreadtro, lagtrain,
  freedom differ in pitch, not looked into.
