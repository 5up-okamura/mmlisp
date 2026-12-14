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
  Opposite peaks on a channel with one F-number: MUL 1 against MUL 3, or
  the operators keyed half a period apart (not tried).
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
  voice's. Two operators are the positive and the negative half, one the
  whole sample on a bias, four (`:pcm1 [1 2 3 4]`) a finer scale (two a
  polarity; not measured). So one voice of 4, two of 2, four of 1, or a mix
  (`[1 2] [3] [4]`) are the patch's to write, not a mode. An operator the
  patch gives no voice is an ordinary one (a running modulator over a held
  sample).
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
- Its `:tlM` is the voice's level at full scale, `:vel` / `:vol` add to the
  TL (0.75 dB, against the DAC voices' 6 dB rungs); `:pan` is the
  channel's; the voices of a channel sum and clip, the headroom the
  composer's. With CSM (Timer A keys every operator): a compile error.
- A fourth voice (`pcm4`) waits on the load's measure: the engine has three.

**Not known.** The hold on hardware. The Z80's load: a voice saves the
mix's saturating add and pays an address and a data write an operator a sample — up to eight for one
voice of four — (and
moves the DAC off its latched `$2A`), its block edges (start, loop, end)
as a DAC voice's — guessed a little under the ~105 cycles a mixed voice
adds, so voices × rate is about what it is now (some 3 at 10 kHz), not 24.
Measure on a copy of the generator before promising a voice count.
