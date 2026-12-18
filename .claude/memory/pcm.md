# PCM — the user's rulings and what is open

**Read before touching PCM in any layer.** What it is: `docs/driver.md`
§1/§5/§6.6/§14, `docs/language.md` §9/§16, `docs/mmb.md` §10,
`docs/pcm-multibank.md`.

## Rulings, not to re-propose

- **Light over exact** (D10): no phase observer, no corrector, bus stops not
  repaid, VSync-only host.
- **No runtime pitch**: every note baked at its pitch; pitch on a PCM track
  is a score error. Capacity (banks, >32 KiB) came before pitch.
- **Levels are 6 dB-rung tables**, master folded in by the host. Finer
  levels declined (2026-10-21).
- **The Z80 keeps writing the YM** (a Z80-only driver some day).
- **Work margin to the edge**: a mis-costed slot runs flat, never crashes.
- **Loop points are times**, changeable per note, by curves, by `+` / `*`
  (the compiler's) and by a `$slot` in milliseconds; no macro
  (language-open.md). `:mode` is sticky. The four points' names are the user's (`:pcm-start` …; `:span`
  rejected). A baked reverse rejected.
- **fm6 and the PCM take fm6 in turn** (the user, 2026-11-10; it was the DAC
  all song): a PCM note turns `$2B` on, an fm6 key-on off; the engine is told
  nothing and its voices play on unheard. Not a voice cut, not an engine
  change.
- PCM audition is the FM one.
- Against XGM2: we pay each slot's worst case because CSM owns Timer A; we
  have levels and moving loop points, it has neither.
- Ordinary FM3 is out of `banked_writes` (the converter does not know CH3's
  mode).
- **The banked converter gets no JS twin** (2026-11-26): a twin's agreement
  proves agreement, not correctness, and `banked:sgdk` already runs the real
  68000 code on BlastEm against the engine's model; the twin would be a
  second implementation to keep in step with every change. `banked:gate`
  instead holds its wire down the host's path (`view_main --banked`) to the
  one recorded (`tests/banked-pairs.sums`), so a change nobody meant shows
  without SGDK; a meant one is checked on `banked:sgdk`, then recorded.
  Known gap: the test scores do not move the wire on the third voice's bank
  store ($21's place in OP_VOICE) — a mutation there passes.

## Open

- Reverse at playback: zero bank cost but a new piece in every layer; worth
  it only if a composer wants direction as a performance control.

## PCM on FM operators — designed, not built (2026-12-05)

The user stopped this at the design ("設計までにする"). The language below is
agreed; nothing of it is in the compiler, the players or the driver.

**The method.** An operator at F-number 0 holds its phase, so it puts out a
DC level and its TL is a DAC: 0.75 dB steps, 255 × 2^(−TL/8) on the
channel's 9-bit output, a write heard on the next sample. Measured on
Nuked-OPN2 only (the channel buffer; no ladder effect there):

- At F-number 0 from key-on the phase is 0: a lone carrier gives 0, a
  modulator → carrier pair 19 of 255 (18 levels) whatever the feedback (FB
  5 and up oscillates), a three-operator chain 255 with the middle TL at 2.
- Stopped while it runs (key-on at a low F-number, F-number 0 written when
  the phase is at a peak) one operator gives ±255: 49 levels a polarity.
  Two operators stopped at opposite peaks play a sample's positive and
  negative halves — a companded DAC. Against the source at 10.1 kHz: about
  32 dB whatever the level (the DAC 35–47 dB, and under the two operators
  in a quiet tail); one operator with a bias 15–26 dB. By ear the user
  could not tell the two operators from the DAC, and found one operator
  usable for some sounds.
- Key-on puts the phase back to 0, so the hold is lost; an operator let run
  and stopped again stops wherever it is. The peaks were reached 121 and
  377 chip samples after key-on at F-number 1024 block 2 (2.3 and 7 ms).
  Opposite peaks on a channel with one F-number: MUL 1 against MUL 3
  (below).
- Four carriers at full level clip at the channel's ±256.
- What the FM words do under it (all found good by ear): the held
  operators let run at a note is a ring modulation; a modulator running
  under held carriers multiplies the sample by a tone, its depth the
  modulator's TL; the sample on held modulators under running carriers is
  a phase modulation, whose tone sounds on through silence. A held operator
  beside a running one needs FM3's own F-numbers; elsewhere a channel's
  operators all hold or all run.

**The language, as agreed (2026-12-14: the DAC or the operators, never both).**

- The PCM engine has one output a song: the DAC (`$2A`), or the operators
  of one FM channel. With the operators fm6 is an FM channel like the
  others, unless it is the channel that plays them.
- No new track: `pcm1`… are the tracks, every pcm rule as it is — a sample
  name binds, `:mode`, the range and loop words, the `:keyon` / `:vel` /
  `:vol` macros, a note the sample baked at its pitch (c4 its own; with no
  DAC beside it the bake is the only pitch a sample has). `fmN-pcmK` is
  dropped.
- `def-fm`'s `:pcmK [ops]` says the output: the patch on `fmN` puts `pcmK`
  on those operators of channel N; no such patch, the DAC. The digit is the
  voice's. Two voices at most, each on two operators (the positive and the
  negative half: the voice to use, by ear the DAC's) or on one (the whole
  sample on a bias: a transceiver's tone, an accent — the user's words).
  Four operators a voice, four voices and their mixes are dropped
  (2026-12-15). An operator the patch gives no voice is an ordinary one (a
  running modulator over a held sample).
- **One engine image**: two voices, two TL writes each, 8,403 Hz. A voice
  on one operator sends its second write to `$2A` (the DAC is off, so it is
  inert) and reads its own table; an unused voice sends both there.
- Any channel, one rule. On fm3 each operator has its own F-number
  (`fm3-N`), which is what the two effects beyond the ring modulation need
  (a held operator beside a running one), a pitch a voice, and an easier
  hold; elsewhere the channel's operators all hold or all run.
- Pitch stays where it is: a held operator stands still until a note gives
  it one — `fmN`'s notes (every operator of the channel), `fm3-N`'s (its
  own). So the sample's rhythm and the pitch's are two tracks'.
- A sample's operator is never keyed (a note writes its F-number only; the
  other operators key as ever), and one that ran is held again where the
  patch is named again.
- **Levels are the DAC's 6 dB rungs**, a table page a rung (the user:
  coarse is enough, the rate is the quality; adding to the TL in 0.75 dB
  steps cost a quarter to a third of the rate). Eight rungs for two
  operators (TL + 8 a rung: exact, the SNR kept — 30 dB full, 28 at −12 dB,
  where the DAC has 26); four for one operator, its bias fixed and the swing
  alone turned down (14 dB full, 7 at −12 dB; moving the bias with the level
  keeps 13 dB but thumps at every change — heard, rejected). 12 pages in all,
  what the clamp, the rungs and the ring leave. Its `:tlM` is not a register
  write: the engine writes that TL every sample.
- `:pan` is the channel's; the voices of a channel sum and clip, the
  headroom the composer's. With CSM (Timer A keys every operator): a compile
  error. A sample's operator has DT 0, anything else a compile error: detune
  moves a held phase (Nuked: +255 drifted to 0, to −256 at DT 6 and 7) and
  taking it off does not put it back.
- What moves under it while it plays, heard on fm3 (2026-12-15): the three
  effects above with their pitch and the modulator's TL swept; a sustain
  rate written mid-note fades it (no key-on, so back only by a new hold);
  the LFO's AMS as a tremolo. No word is refused but DT.

**The load, placed (2026-12-14).** A copy of the generator with the mix
replaced — no ring, no `$2A`: a voice's byte, a table read and an address and
a data write an operator, in the slot — placed and assembled by the real slot
arithmetic at a 100% ceiling, single bank, NTSC, 960 pairs/s; not run on the
emulator or a chip. The harness gives the shipped 249 / 354 / 538 for the DAC.

| voices × operators | level a page (6 dB) | level added to the TL (0.75 dB) |
| --- | --- | --- |
| 1 × 1 | 14,492 Hz | 12,693 |
| 1 × 2 | 12,217 | 9,371 |
| 1 × 4 | 9,395 | 6,369 |
| 2 × 1 | 10,717 | 8,860 |
| 2 + 1 | 9,420 | 6,291 |
| 2 × 2 | 8,403 | 5,272 |
| 3 × 1 | 7,159 | 5,746 |
| 2 + 1 + 1 | 6,556 | 4,951 |
| 4 × 1 | 6,098 | 4,924 |

(the DAC: 14,376 / 10,112 / 6,653 for 1 / 2 / 3.) An operator is 41–46
cycles with the level a page, 63–80 added and saturated; a voice's pointer
and edge pieces are the DAC's. The 0.75 dB level costs a quarter to a third
of the rate; a page a level costs none, and the RAM the clamp, the rungs and
the ring leave is 12 pages (a page a level for one or two operators, two for
four). Four voices' edge places were tried at twelve, not searched whole,
and its state block does not fit as laid (36 bytes of ops against $22).

**The hold on a second emulator (2026-12-15).** A test ROM (the 68000
writing the chip, Timer A as the sample clock at 8,878 Hz; not in the repo)
on BlastEm: an operator of fm3 stopped 126 chip samples after key-on and one
stopped at 378 hold for 4 s each, a 444 Hz square of their TL steady at both
polarities; a recording on the two tracks the DAC's (correlation 0.993, the
same level), on one 0.972 at −6.4 dB.

**The hold on hardware (2026-12-17).** The same ROM on the Mega SG, its
output recorded: both holds steady for their 4 s (the square's RMS within
0.03% over eight windows, 444 Hz), the recording on two operators the DAC's
(correlation 0.992, +0.8 dB), on one 0.981 at −6.1 dB. The Mega SG is an
FPGA; a Model 1's chip has not run it.

**The hold's set-up is the converter's (decided 2026-12-17, measured
2026-12-18).** Nothing in the engine: the sequencer sends one PCM command
(the channel and its sample operators) where the patch is named, and the
converter writes it as pairs — MUL 1 on the positive operators and MUL 3 on
the negative, the running F-number, the key-on, one lap of pairs later
F-number 0, then the patch's MUL. One F-number write stops every operator: at
a quarter period MUL 1 is at 90° and MUL 3 at 270°. The key-on to the stop is
a lap's pairs, a constant time from any slot, and the run stays in one grab
(a late grab would put a frame inside it). The F-number makes a quarter
period a lap: at F-number 517 block 1 (2,028 chip samples a period) the best
wait is 499 chip samples, 8 short of the quarter.

- Nuked: +255 / −256 on four operators at once (MUL 1 3 1 3); the MUL then
  rewritten (5 0 15 2) and 4 s on, the same. A stop 16 samples off costs
  nothing on MUL 1 and 4 of 256 on MUL 3, 48 off 4 and 28, 80 off 8 and 70:
  the negative operator is three times as sharp.
- fm3: its four F-numbers stopped a pair apart lose the hold (53 chip
  samples apart: 246 −247 254 −178), so the set-up runs in the normal mode
  (`$27` bit 6 off, the channel's one F-number), the operators' own
  F-numbers at 0, then the bit back on: held, 4 s on the same, and an
  operator then given its own F-number runs alone.
- BlastEm, a second test ROM (not in the repo): the squares of both
  operators after that set-up and a MUL rewrite are the first ROM's (the same
  swing and DC, steady 4 s); the recording on them the DAC's (correlation
  0.998, +0.02 dB), as on the two timed stops.

**Not known.** The banked images; the one-write set-up on hardware (the
second ROM is the test); the set-up timed by the engine's pairs, which needs
the image; what bus stops inside the lap cost it.
