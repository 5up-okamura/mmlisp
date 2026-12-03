# The live/ survey — exceptions, limits, copies (2026-12-03)

A work list, not a record: a point is deleted when it is settled (ruled
"keep", or changed and the repo records it). How a point is judged, how the
survey was run and the user's standing rulings are in live-app.md's last
sections; rulings taken from this list go to language-open.md,
driver-decisions.md, targets.md or live-app.md, by area.

Seven readers, one an area. The three `lang-*` areas were then checked by a
second reader against language.md and a compile ("Check:" lines; ✗ = the
check corrected the purpose, the one shown). `player`, `driver`, `import`
and `outputs` are one reader's reading, unchecked: confirm a point before
acting on it. app.js itself was not surveyed.

Purposes: driver-load (lightens the driver: stays), chip (the chip's own
behaviour: stays), convenience, history, unbuilt (half a rule is missing),
copy (a rule with more than one owner), unclear.

## lang-words

**Model.** A word has a model in prose only: "a word holds a value; a value is a number, a vector (a note reads its next element), a curve (a sweep in time), a $slot chain; + and * are arithmetic on what it holds" (language.md §5.1, §5.4, §7.0). In code only the FM words are a table (ir/fm-words.js). Everything else is 13 membership sets in keywords.js, a range table in ir/ranges.js, the parts' `words` / `songWords` / `modes`, and a 500-line switch in track.js where a word's reader is a case and its limits are whichever case label or helper it reaches.

The table the code does not have (probed by compiling each form; Y = accepted, N = refused):

| word | value | vector | curve | (macro) | + | * | $slot | symbol |
|---|---|---|---|---|---|---|---|---|
| generic chip words (:vol :pan :pitch :duty :noise-rate :env-rate :master, LFO words, :alg :fb :ams :fms, :tl1.. op words, :ccN :pressure, :env) | Y | Y | Y, sweep, from the value now | Y; macro + only :pitch, macro * none | Y | Y | Y | pan left/center/right, lfo-wave saw.., env none, env-rate note; `none` stops a sweep |
| song words (:master, LFO words, :noise-rate, :env-rate) and a def-val's :name | Y | Y | Y | N, except :noise-rate on SN noise / SSG tracks | Y | Y | Y | as above |
| :vel | Y | Y | Y, read per key-on, needs :from | Y, with + and * | Y | Y | N | N |
| :oct | Y | Y | Y | N | Y | N | N | N |
| :gate / :gate-ratio / :gate-cut, :len | Y | Y | Y | N | N | N | N | N |
| :semi, :keyon | N | N | N | Y (:semi+ only) | N | N | N | N |
| :snap | mask | list of lists | N | N | N | N | Y | none |
| :lfo-sync | N (numbers refused) | Y | N | N | N | N | N | on / off only |
| :vel1-:vel4 | ratio | Y | N | N | N | N | N | N |
| :env-semi / :env-detune | Y | Y | N | N | N | N | Y | none |
| :prog / :bank / :bend-range | Y | Y | Y | N | Y | Y | Y | N |
| PCM points (:pcm-* :loop-*) | length | Y | Y, needs :from | N | N | N | N | none |
| :mode | N (number refused) | Y | N | Y (numbers and symbols) | accidental on md noise | accidental | N | the part's symbols only |
| :lfo-wave | Y | N ([..] is always the FDS table) | Y | N | Y | Y | Y | saw square triangle noise |
| :tempo | Y | Y | Y | N | only while holding a vector | N | N | N |
| :seed, :shuffle-base | Y | Y | N | N | only while holding a vector | N | N | N |
| :shuffle | Y | list of lists | N (ruled) | N | N | N | N | none |
| :csm-rate | Y | Y | Y, needs :from and :to | N | only while holding a vector | N | silently dropped | `none` silently dropped |
| :wave | name or wave expression | list | N | vector of names only | N | N | inside the expression | wave names |
| :voice | name | Y, switches only | N | N | N | N | N | voice names |

Leads corrected: :oct has + only, not * (`:oct*` is E_UNKNOWN_KEYWORD). A macro's + is :vel's, :pitch's and :semi's; its * is :vel's alone. :keyon is macro-only alongside :semi.

**Not read.** Read in full: keywords.js, params.js, per-note.js, taps.js, track.js 120-780 and 1320-1500, ir/ranges.js, ir/fm-words.js, parts.js's model comment, language.md §5-5.1, §5.4, §7.0, §10 targets, parts of §6 / §19; language-open.md, pcm.md, live-app.md's decided list and handoff. Probed by compiling about 600 word forms on md, pc88, x68k, fc, pce, midi.

Not read or only grepped: macros.js 140-540 (spec forms, stages, scaled macros), curves.js beyond compileTimeScalar / requireCurveFrom, notes.js, layers.js (W_SWEEP_SLOTS, W_SONG_WRITE_RACE), voices.js (def-fm keys, :wave expression internals), defs.js, mmlisp-eval.js; the individual chip files' `words` lists (only ssg / sn76489 / huc6280 / midi by grep), targets/ readsAs tables; the player's _word and the driver's _paramSet beyond _songWord; targets.md and driver-decisions.md by grep only; cheatsheet.md, ir.md, mmb.md, driver.md by grep only. Not probed: :wave's forms in detail, gb / msx words, def-se bodies, words inside (delay ...) beyond reading taps.js, def-fm keys versus inline words. Driver-side cost claims (macro additive bit, PARAM_SWEEP record, CSM_RATE slot read) rest on the docs' tables, not on reading mmlispseq.c.

### lang-words 1 — A word's facts are 13 sets plus a switch, not a table [copy]

- Where: live/src/lang/compile/keywords.js:11-236;  live/src/lang/compile/track.js:216-705;  live/src/ir/ranges.js:24-98
- Rule: A word is one entry: keyword, IR target, range, symbols, what forms it takes, its owner part.
- Exception: Only the FM words are that (ir/fm-words.js). Every other word is a member or not of SUPPORTED / MACRO / INLINE / PARAM_SET / SONG / SET_ONLY / FRACTIONAL / OP_BASE / OP_ADD / VEL_SENS / PCM_* sets, has its range in ranges.js, and its reader in a case of track.js with by-name side effects after the write (track.js:697-701: NOTE_PITCH, SSG_ENV, VOL).
- Evidence: keywords.js derives PARAM_SET_TARGETS by filtering three names out of SUPPORTED_TARGETS (139-145); SSG_ENV is in both INLINE_TARGETS ('no macro form') and MACRO_TARGETS; live-app.md handoff: 'the words are not a table'.
- Proposal: One word table in ir/ shaped like fm-words.js (kw, word, min/max, symbols, forms: curve / macro / macroOps / ops / slot, song, listValued, fractional); the sets become filters of it and the switch's default reads it. No output change: hold with check-snapshot --dump.
- Check: Confirmed. Two more by-name facts the table would absorb: params.js:89 (i16 for NOTE_PITCH / SNAP) and track.js:188 (listValued by name). SSG_ENV in both INLINE_TARGETS and MACRO_TARGETS confirmed.

### lang-words 4 — :semi and :keyon are macro-only [convenience]

- Where: live/src/lang/compile/keywords.js:134-145;  live/src/lang/compile/track.js:641-653
- Rule: A macro target written inline is a parameter write (language.md §5.1, first sentence).
- Exception: `:semi 5` and `:keyon 1` inline are E_UNSUPPORTED_TARGET in every form (value, vector, curve, +, $slot). Yet a delay tap takes `:semi+`.
- Evidence: keywords.js:134-137: 'no meaningful absolute-write semantics (NOTE_SEMI duplicates NOTE_PITCH, KEYON is a note event)'. ir.md:666 and opcodes.md §7 (0x07, 0x08 'macro target').
- Proposal: :keyon: keep, stated as 'a key-on written inline is a note'. :semi: either keep under the same sentence, or fold as inline `:semi n` = the channel's pitch offset in semitones (NOTE_PITCH x100, no driver change). Owner's choice; note §5.1's opening sentence is false as written.
- Check: Reproduced, including `:semi+ 5` and a vector (`:semi [1 0]`), all E_UNSUPPORTED_TARGET. The reason is only the code comment (keywords.js:134-137); language.md §5.1's first sentence ('any macro target keyword written inline is a parameter write') contradicts it and §10 gives no reason.

### lang-words 5 — A macro's + and * exist for three targets only [driver-load]

- Where: live/src/lang/compile/keywords.js:198-210;  live/src/lang/compile/macros.js:127-135
- Rule: + and * are arithmetic on what the word holds (§7.0 'one rule across the language').
- Exception: In a macro, * is :vel's alone and + is :vel's, :pitch's and :semi's. `(macro :tl1+ ..)`, `(macro :vol* ..)`, `(macro :pan+ ..)` are E_MACRO_OP_NO_BASE, while inline `:tl1+` and `:vol*` work.
- Evidence: :vel's base is the compiler's and baked per note-on; :pitch+ is the macro descriptor's one additive bit, composed per frame by the driver (mmb.md:478, opcodes.md:325). Any other target would have the driver read the live register each macro frame.
- Proposal: Keep. State it in the table as the rule it is ('a macro's + needs a base: the note's velocity, baked, or the pitch offset, the driver's additive bit') so OP_BASE_TARGETS / OP_ADD_TARGETS become one `macroOps` field.
- Check: Behaviour reproduced; language.md §7.0 (790-800) states the limit, mmb.md:478 confirms the descriptor has one additive bit, for pitch. But 'driver-load' is the survey's inference, not a stated reason: the code's reason (keywords.js:198-201, 'no base') is false for chip registers, whose shadow is the base inline `:tl1+` already reads. If the owner does not confirm the per-frame cost as the reason, this is 'unbuilt'.

### lang-words 6 — A song word takes no macro, except :noise-rate on some tracks [convenience]

- Where: live/src/lang/compile/track.js:1362-1370;  live/src/machine/chips/ssg.js:24,37;  live/src/machine/chips/sn76489.js:37;  live/src/machine/chips/parts.js:31
- Rule: Either a macro may step any word its track can write, or a song word is never a note's.
- Exception: E_MACRO_TARGET for :master, LFO words, :env-rate and a def-val's :name; but `(macro :noise-rate ..)` is allowed on md's noise track and on SSG tracks (part.songMacros). On the same SSG track `(macro :env-rate ..)` is refused, though language.md §19 says of noise-rate 'the later write wins, as for :env-rate'.
- Evidence: track.js:1362 comment: 'the song's own values are not a note's'. language.md §5 and §19 describe the :noise-rate macro as a drum's fall. drv-player.js:1066 has the mechanism for NOISE_RATE only.
- Proposal: One rule. Either (a) fold: a macro on a song word writes the song's value while the note sounds, later write wins, the :noise-rate semantics for all (md driver work for MASTER / LFO_RATE to be costed), and `songMacros` goes; or (b) keep the refusal and say the exception is the chip's one noise register. Owner picks; at least :env-rate should follow :noise-rate on the SSG.
- Check: Reproduced: md `noise` and pc88 `sqr1` take `(macro :noise-rate …)`; md `fm1` and `sqr1` refuse it; pc88 `sqr1 (macro :env-rate …)` is refused. It is documented as designed (language.md:423-426 md, 2963-2969 SSG, parts.js:31), so not an accident; a def-val's `:x` in a macro gets the other message ('is not a macro target').

### lang-words 7 — md's 'a PCM voice takes :keyon, :vel, :vol' macro rule is applied to every machine's sample track [history]

- Where: live/src/lang/compile/keywords.js:111-118;  live/src/lang/compile/macros.js:29-40
- Rule: A channel takes a macro on the words its part has (trackLacks).
- Exception: PCM_MACRO_TARGETS is a fixed set for any `isPcmTrack`. On pce and pc88, `pcm1 :pan left` writes but `(macro :pan [left right])` is E_PCM_MACRO_TARGET; wave1 on the same HuC6280 takes it. The pitch words alone go through the part (`part.pitch`).
- Evidence: Compiled on pce and pc88. keywords.js:111-113: 'the rest are chip registers a soft-mixed voice does not have', which is the Mega Drive's reason (driver-load there, pcm.md 'No runtime pitch').
- Proposal: Fold into the parts: a macro target is legal where the part has the word; md's soft-mix sample part declares its three. PCM_MACRO_TARGETS and PCM_MACRO_ARG_KEYS go.
- Check: Reproduced on pce and pc88 (pcm1 `:pan left` writes, `(macro :pan …)` E_PCM_MACRO_TARGET, wave1 takes it). The reason in the docs is md's alone (language.md:2385-2387 one DAC pan; 2739-2745 soft-mixed voice); §19's pce DDA text (3400-3406) gives the channel a `:pan` and states no macro limit.

### lang-words 8 — INLINE_TARGETS is a mixed bag, and its comment contradicts the code on :env [copy]

- Where: live/src/lang/compile/keywords.js:42-53
- Rule: 'No macro' is one property of a word.
- Exception: The set means 'inline-only', but SSG_ENV is in it and in MACRO_TARGETS (line 40). The comment says :env is 'set or stepped, never swept', yet `:env (linear 1..5 :len 4)` emits PARAM_SWEEP SSG_ENV. FM_VEL enters by an `inline` flag in fm-words.js and again by name as VEL_SENS_TARGETS (line 59).
- Evidence: Compiled on pc88. language.md §19 does not mention a swept :env either way.
- Proposal: A `macro: false` field per word in the table. For :env, follow the plain rule (a curve is a sweep) and correct the comment, or refuse it; the code already does the former.
- Check: Reproduced, and wider than stated: `:env (linear …)` sweeps, and `:env+ 1`, `:env* 2`, `:env $x` all compile (PARAM_ADD / MUL / FROM_VAL on SSG_ENV). `:env none` is a value (-1), so a running :env sweep cannot be stopped with none.

### lang-words 9 — :prog, :bank, :bend-range take no macro [unclear]

- Where: live/src/lang/compile/keywords.js:49-50,53
- Rule: A macro may step a word its channel has (as :ccN and :pressure do on the same MIDI channel).
- Exception: E_MACRO_TARGET for the three; inline they take value, vector, sweep, +, *, $slot.
- Evidence: keywords.js:49: 'a MIDI channel's settings'. language.md §19 (2850-2862) states no reason. Would settle it: whether midi-plan.js paramLine can emit a program / RPN per macro step, and whether the owner wants it.
- Proposal: If midi-plan can carry it, fold (drop from the no-macro list); otherwise keep with the reason written.
- Check: Reproduced (`(macro :prog …)` E_MACRO_TARGET; `(macro :cc1 …)` / `:pressure` pass; inline :prog takes a vector and +, :bend-range a sweep). No reason in language.md:2847-2864 or targets.md. midi-plan.js reads PROG / BANK / BEND_RANGE as lines of written values (76, 430-449); whether a note's macro step could join that line is what settles it.

### lang-words 10 — :lfo-sync is on/off only, by a branch that duplicates its symbol table [convenience]

- Where: live/src/lang/compile/track.js:666-672;  live/src/lang/compile/keywords.js:193
- Rule: A 0/1 switch is a word with range 0-1 and, where named, symbols (:am1, :sus, :ws take numbers, curves, +, $slot).
- Exception: `:lfo-sync 1`, a curve, +, $slot are E_PARAM_VALUE. TARGET_SYMBOLS.LFO_SYNC {off,on} exists but this branch reads 'on'/'off' itself; `(param-set :lfo-sync 1)` passes.
- Evidence: track.js:667 comment: 'A switch, state: on or off, no number, curve, $value or +'. No driver or chip reason given; LFO_SYNC has a range entry (ranges.js:38).
- Proposal: Fold into writeParam: its symbols are TARGET_SYMBOLS', numbers and the rest follow the plain rule; the branch goes.
- Check: Reproduced (`1`, `+`, a curve, `$x` all E_PARAM_VALUE; `(param-set :lfo-sync 1)` passes; a vector `[on off]` works through the key-on path). language.md:404-405 documents 'on or off only' with no reason.

### lang-words 11 — :snap takes no curve, + or * [convenience]

- Where: live/src/lang/compile/params.js:236-257;  live/src/lang/compile/track.js:661-665
- Rule: A word takes a curve and arithmetic.
- Exception: `:snap+`, `:snap*`, a curve are E_PARAM_VALUE; a mask number, a list, a $slot and none are taken.
- Evidence: params.js:239: 'A mask is state, not a level'. The value is a set written as a list; track.js:188 already has the notion `listValued` (:shuffle, SNAP, WAVE, LFO_WAVE).
- Proposal: Keep, as one stated rule for all list-valued words ('a word whose value is a list is set, not swept or added to') carried by the table's `listValued`, in place of four separate refusals (writeSnap, :shuffle, :wave, writeLfoTable).
- Check: Reproduced. Note SNAP is not purely list-valued (a mask number and a $slot are also taken), so the proposed `listValued` rule covers its refusals of curve / + / * but the table still needs 'also a number'.

### lang-words 12 — :vel1-:vel4 are fixed at compile time [driver-load]

- Where: live/src/lang/compile/keywords.js:55-59;  live/src/lang/compile/params.js:259-275
- Rule: An operator word takes curve, macro, +, *, $slot.
- Exception: Value and vector only; the rest E_PARAM_VALUE / E_MACRO_TARGET.
- Evidence: keywords.js:57-58: 'the driver composes it at each level write'. language.md §6 (747-749) documents every refusal.
- Proposal: Keep.
- Check: Reproduced; language.md:747-752 documents each refusal.

### lang-words 13 — :env-semi / :env-detune are set-only [unbuilt]

- Where: live/src/lang/compile/keywords.js:229-231;  live/src/lang/compile/params.js:191-194
- Rule: A word takes a curve and + / *.
- Exception: Value, vector, $slot and none only.
- Evidence: They are not registers but moves read where the envelope's period is next written (language.md:2985-2990 'a $value read at the write'), so a sweep has nothing to write per step: that half is the model. No reason is given for + / *; the player holds the state (_envSemi, _envDetune) and no driver has an SSG.
- Proposal: Keep no-curve under the stated reason. + / *: either build (PARAM_ADD on the held move) or state 'a move read at another word's write has no arithmetic'. SET_ONLY_TARGETS becomes a table field.
- Check: Reproduced (value, vector, $x, none pass; curve and + refused with one message; macro E_MACRO_TARGET). language.md:2985-2990 documents the forms; the reason given covers the curve only.

### lang-words 14 — Which of a note's own words has + / * is decided by case labels [unbuilt]

- Where: live/src/lang/compile/track.js:216-232, 259-345;  live/src/lang/compile/per-note.js:309-345, 578
- Rule: + and * are arithmetic on what a word holds.
- Exception: :vel has + and *; :oct has + only (`:oct*` is E_UNKNOWN_KEYWORD); :gate, :gate-ratio, :gate-cut and :len have neither. The fold in per-note.js (startMoving / keyOnWords) is already generic over op.
- Evidence: language-open.md: 'A track's :gate* / :gate+ is free now and not built: no use yet'; live-app.md handoff repeats it for :len. :oct* is not recorded anywhere.
- Proposal: Recorded as not built; do not build without a use. When it is, it comes from the table (every own word, both ops), not per-case labels. :oct* could be listed with the others in language-open.md so the gap is one decision.
- Check: Behaviour reproduced (`:oct*`, `:gate+`, `:gate*`, `:len+`, `:gate-ratio+` all E_UNKNOWN_KEYWORD, with or without a vector held). The per-note.js lines are wrong (the file is 410 lines): WORDS is 34-70, startMoving 144-150, keyOnWords 184-213, and the op list is written a third time in OWN at per-note.js:303 (beside the case labels and track.js:187's `known`).

### lang-words 15 — Three holders for 'a word holds a vector' [copy]

- Where: live/src/lang/compile/per-note.js:309-345 (perNote / WORDS), 538-573 (lenHeld), 607-672 (keyOnWrites)
- Rule: One model: the vector is the word's value and a reader takes its next element.
- Exception: A note's own words fold terms to a state value; :len has its own holder and reader; every other word re-emits writes through trackState.writeWord. loopOverWords (499-527) has to gather all three.
- Evidence: live-app.md handoff lists it ('Two mechanisms for one rule ... and lenHeld a third').
- Proposal: One holder of terms per word; the word's table entry says how a read lands (set state / take a length / emit a write). No output change expected: check-snapshot.
- Check: Holds; line numbers corrected: perNote / WORDS per-note.js:34-70 and 144-213, lenHeld 263-298, keyOnWrites 337-398, loopOverWords 224-254.

### lang-words 17 — A wrong + / * on a word holding a vector is said at the next note, or never [unbuilt]

- Where: live/src/lang/compile/track.js:207-211;  live/src/lang/compile/per-note.js:625-627, 642-668
- Rule: A refused form is said where it is written.
- Exception: `:vel1 [0.5 0.5] :vel1+ 1 c` reports E_PARAM_VALUE when the note reads it; with no note after it, nothing is said. Same for `:snap [[..]] :snap+ 1`.
- Evidence: Compiled both. live-app.md handoff lists the lead.
- Proposal: Falls out of the table: addWriting checks the word's op forms at the write.
- Check: Reproduced (`:vel1 [..] :vel1+ 1`, `:snap [[..]] :snap+ 1`: said with a note after, silent without; `:tempo*` is a word since 2026-12-04). The same hole covers names that are not words at all: `:step [1 2]` and `:time [1 2]` with no note after compile clean, because BODY_KEYWORDS (keywords.js:238-239) counts them as known. Lines: per-note.js:350-352 and 367-398.

### lang-words 18 — :lfo-wave [...] is the FDS's table on every machine [history ✗]

- Where: live/src/lang/compile/track.js:188, 684-688;  live/src/lang/compile/params.js:143-165
- Rule: Every word holds a vector (language.md §5.4, ruled 2026-12-03).
- Exception: On x68k `:lfo-wave [saw square]` is E_PARAM_VALUE ('[steps] is the FDS's modulation table'), so the OPM's waveform cannot step note by note; LFO_WAVE is `listValued` by target name, not by machine.
- Evidence: The FDS's table is a list (chips/fds.js, part.lfoTable); the refusal elsewhere is that reading leaking past its chip.
- Proposal: listValued from the part (`lfoTable`), so on a machine without one `[..]` is the vector rule; the FDS keeps list-of-lists.
- Check: Behaviour holds (x68k `:lfo-wave [saw square]` and `[[saw] [square]]` are E_PARAM_VALUE; a symbol, a number, `+`, a sweep and none pass). The purpose is wrong: only the FDS's list value is the chip's. The refusal on a machine with no table serves no chip — it is the FDS reader (track.js:684-688, by target name) predating the 2026-12-03 'every word holds a vector' ruling. The proposal (listValued from part.lfoTable) stands.

### lang-words 19 — :mode is symbol-only inline, numeric in a macro, and :mode+ falls through [history]

- Where: live/src/lang/compile/track.js:560-598;  live/src/lang/compile/macros.js:326-332
- Rule: A word's value is a number or one of its symbols, with + / * / $slot / curve by the plain rule.
- Exception: `:mode 5`, `:mode $x`, a curve are refused (E_NOISE_MODE_INVALID / E_PARAM_VALUE). `(macro :mode [5 white0])` takes numbers. `:mode+ 1`, `:mode* 0.5`, `:mode+ $x` miss the case label, reach the default and emit PARAM_ADD NOISE_MODE on md's noise; on pc88 sqr1 the same is E_TARGET naming the SN76489. On a sample track :mode is a different, compile-time thing (shot / loop / gate).
- Evidence: Compiled. language.md §5 lists :mode as 'symbol'; nothing documents :mode+.
- Proposal: :mode is the part's mode word: symbols from part.modes fed to the common reader, numbers and operators by the plain rule; or the case also takes :mode+ / :mode* and refuses them. The sample-track meaning stays (pcm.md: ':mode is sticky').
- Check: Reproduced, and on gb too (`(noise :mode+ 1)` emits PARAM_ADD NOISE_MODE). `:mode none` is E_NOISE_MODE_INVALID. On x68k fm8 `:mode+` is E_TARGET naming the SN76489. language.md:361 documents 'symbol' for the inline form; nothing documents the macro's numbers or `:mode+`.

### lang-words 20 — A word's symbols live in five places [copy]

- Where: live/src/lang/compile/keywords.js:182-199 (PAN_MAP, TARGET_SYMBOLS);  live/src/machine/chips/sn76489.js (NOISE_MODE_MAP, imported at macros.js:13);  parts' `modes`;  live/src/lang/compile/track.js:668 ('on' / 'off');  live/src/lang/compile/macros.js:326-332
- Rule: A word's symbols are one list, read by the inline reader and the macro reader alike.
- Exception: macros.js tokenValue is an if-chain per target (WAVE, part modes, NOISE_MODE, PAN, SSG_MIX, SSG_ENV); writeParam reads TARGET_SYMBOLS; :lfo-sync reads literals; taps.js:83 reads PAN_MAP again.
- Evidence: The code as cited.
- Proposal: `symbols` on the word's table entry (a part's modes supplying its own); both readers call one lookup.
- Check: Holds. A sixth: track.js:1350-1353 rewrites a `:mode` macro's target to SSG_MIX by peeking `part.modes.tone[0]`, and a channel's own modes (x68k fm8) come from the target's channel entry (track.js:563-565).

### lang-words 21 — Three ways to say 'this channel has no such word' [copy]

- Where: live/src/lang/compile/keywords.js:154-171 (targetLacks, trackLacks);  live/src/lang/compile/track.js:171-175, 384, 528, 591 (wrongChannel);  live/src/lang/compile/params.js:262-264
- Rule: A word is a part's; a channel of another part lacks it (parts.js `words`).
- Exception: :csm-rate is gated by a track flag, :wave by part.words('WAVE') but with its own message, :mode by its own chain; writeVelSens tests the channel name 'fm3-csm-rate' literally.
- Evidence: The code as cited; WAVE is already a part word.
- Proposal: One owner, trackLacks: :wave through it as any part word; :csm-rate a word of the fm3-csm channel's entry; the name test becomes that channel's word list.
- Check: Reproduced: `:csm-rate` on fm1 and `:wave` on fm1 use wrongChannel's wording, `:tl1` on sqr1 trackLacks', `:vel1` on fm3-csm-rate the literal test at params.js:263.

### lang-words 22 — :csm-rate reads its value its own way [history]

- Where: live/src/lang/compile/track.js (case ":csm-rate");  live/src/lang/compile/notes.js (emitCsmRateEvent, csmRateNow)
- Rule: A value is read by readValue; a sweep with no :from starts at the value now.
- Exception: Its own reader (number, expression, curve with both :from and :to — a from-less curve is E_CSM_RATE_INVALID). Settled 2026-12-04: `none` stops Timer A until the next value (a note does not restart it), `$slot` and bare words are E_CSM_RATE_INVALID, `+` / `*` on csmRateNow.
- Proposal: Read through readValue (the word table, with lang-forms 13's ask merged here); a from-less sweep starts from csmRateNow.

### lang-words 23 — A curve needs :from on a note's own words and on PCM points [unbuilt]

- Where: live/src/lang/compile/per-note.js:370;  live/src/lang/compile/params.js:38-39;  live/src/lang/compile/curves.js:131-139
- Rule: A curve with no :from starts at the value now (language.md §5.1; check:word-rule holds it on every machine).
- Exception: `:vel (linear :to 5 ..)`, `:oct`, the gate, `:len` and `:pcm-start (..)` are E_CURVE_FROM.
- Evidence: curves.js:131-133: 'only an inline sweep starts from the current value'. For a note's own words the compiler holds the value now (per-note.js WORDS.get); for a PCM point the IR player holds it, and the MMB sweep record has a 'from now' flag (opcodes.md:258).
- Proposal: Own words: fold, :from defaults to WORDS[word].get(trackState). PCM points: check whether the exporter's byte-offset conversion can carry 'from now'; if so fold, else keep as driver-load.
- Check: Reproduced. For PCM points the limit is documented with a reason (language.md:1876-1878: 'laid out at compile time'), but the code emits a run-time PARAM_SWEEP on the point and opcodes.md's sweep flags bit3 is 'no from', so the stated reason does not hold as written. For a note's own words the docs offer the relative form instead (§5.4: `:vel+ (linear 0..-4 …)` moves from the value now). The sampler's check is per-note.js:97.

### lang-words 24 — An inline sweep ignores :wait [driver-load]

- Where: live/src/lang/compile/macros.js:568-587
- Rule: A curve's parameters mean the same wherever the curve is written.
- Exception: :wait is honoured in a macro or a stage, ignored inline with W_SWEEP_WAIT.
- Evidence: The PARAM_SWEEP record is fixed at target, curve, flags, from, to, len (opcodes.md:234); a delayed start would need a field or an event placed mid-note. language.md:1883-1885 documents the warning.
- Proposal: Keep the limit, but a parameter that does nothing is an error elsewhere in the language: make it E_, not a warning that plays on. Owner's call.
- Check: Reproduced, with two additions: the PARAM_SWEEP still carries `waitTicks` in the IR (every reader must know to ignore it), and `:tempo (linear … :wait 4)` drops the wait with no W_SWEEP_WAIT at all (buildTempoSweepFromCurve discards it before warnInlineSweepWaits looks, though TEMPO_SWEEP is in INLINE_SWEEP_CMDS, macros.js:547).

### lang-words 25 — Inline, `noise` is one draw and pink / perlin / brown are errors [driver-load]

- Where: live/src/lang/compile/params.js:134-137;  live/src/lang/compile/macros.js:540-566
- Rule: A curve written on a word is a sweep.
- Exception: `:vol (noise 1..5 ..)` emits PARAM_SET of one draw; `:vol (pink ..)` is E_CURVE_MACRO_ONLY.
- Evidence: The driver has no random source for a sweep (opcodes.md §8.1); language.md:1831 and 1967-1973 document both halves.
- Proposal: Keep.
- Check: Reproduced (noise: one PARAM_SET; pink: E_CURVE_MACRO_ONLY).

### lang-words 26 — A note's own words take no $slot [driver-load]

- Where: live/src/lang/compile/curves.js:101-122;  live/src/lang/compile/per-note.js:362
- Rule: A word takes a $slot.
- Exception: `:vel $x`, `:oct $x`, the gate, :len: E_VALUE_COMPILE_TIME / E_LENGTH_INVALID. `:vel none` gets the same code with an unrelated message.
- Evidence: language.md §5.4: 'each note carries its value, and the driver reads nothing new. A $value is not one'. language-open.md: 'The driver gains no evaluator'.
- Proposal: Keep. Only the message for `none` could say what it is.
- Check: Reproduced. `:vel none` says ':vel takes a number, not none' — accurate, not unrelated. The same refusal applies to the compile-time words :seed, :shuffle, :shuffle-base and :tempo (see missed).

### lang-words 27 — PCM points take no +, *, $slot or macro [driver-load]

- Where: live/src/lang/compile/params.js:25-29, 53-59;  live/src/lang/compile/keywords.js:94-109
- Rule: A word takes arithmetic, a slot and a macro.
- Exception: Length value, vector, curve and none only; `:pcm-start $x` reports E_PCM_RANGE_LENGTH ('needs a length').
- Evidence: A point is seconds in the IR, turned into the engine's byte offsets at export (driver.md §5, params.js:11-14). pcm.md: 'Loop points are times, changeable per note and by curves' is the ruled extent.
- Proposal: Keep (ruled in pcm.md).
- Check: `:pcm-start+ 8` (E_UNSUPPORTED_TARGET) and `(macro :pcm-start …)` (E_MACRO_TARGET) reproduced; `$x` read from the code (params.js:53-58). pcm.md:17 is the ruling.

### lang-words 28 — The song-word list is written three times, the PCM points twice [copy]

- Where: live/src/lang/compile/keywords.js:102-109;  live/src/player/ir-player-shared.js:50-53, 81-82;  live/src/port/score-port.js:54;  parts' songWords at live/src/machine/chips/ssg.js:11, sn76489.js:22, huc6280.js:58
- Rule: One place per list.
- Exception: SONG_TARGETS / isSongTarget (lang) and SONG_WORDS / isSongWord (player) are the same eight names and the same VAL test; score-port.js has seven (no MASTER); the parts state theirs again per chip. PCM_POINT_TARGETS is identical in lang and player.
- Evidence: The code as cited; live-app.md first pass noted it.
- Proposal: One owner in ir/ (below lang, player and port), with the word table: `song: true` on the entries, isSongWord there; score-port derives its seven as the song words a part brings (partsWithWord).
- Check: Confirmed (ir-player-shared.js:50-53 and 81-82, score-port.js:54). The parts' `songWords` are not a fourth copy but the source: their union over the chips (opn LFO_RATE; ym2151 the LFO five and NOISE_RATE; ssg / sn / huc theirs; fds three) appears to be exactly score-port's seven, and SONG_TARGETS is that plus MASTER — so the one owner can derive the list rather than hold it.

### lang-words 29 — Compile rounds a literal except for two targets, against ranges.js's stated policy [history]

- Where: live/src/lang/compile/keywords.js:232-236 (FRACTIONAL_TARGETS);  live/src/lang/compile/params.js:207;  live/src/lang/compile/macros.js:321;  live/src/ir/ranges.js:12-19
- Rule: ranges.js: 'values stay float through the whole pipeline; each parameter is quantized ONCE, at the write'.
- Exception: An inline literal is Math.round'ed at compile for every target but ENV_RATE and PAN (`:pitch 3.6` writes 4, `:pan 0.5` writes 0.5); a macro step likewise, except VEL (eighths).
- Evidence: The two comments at keywords.js:232-235 are stacked revisions of one sentence. Would confirm no driver reason: export-mmb rounding every PARAM_SET value itself.
- Proposal: If the exporter and encoders round at the write as ranges.js says, drop the set and the compile-time round (snapshot will show whether any output moves); otherwise a `fractional` field on the table.
- Check: Reproduced (`:pitch 3.6` → 4, `:vol 3.6` → 4, `:tl1 3.4` → 3, `:pan 0.5` kept; `:env-rate 3.5` kept). The exporter does round at the write (export-mmb.js:440, 501, 1245), so the driver needs no compile-time round. What is not confirmed is the IR player: a fractional NOTE_PITCH reaching it would part the preview from the driver unless every write path rounds as the exporter does — the A/B gate, not only the snapshot, has to hold the change.

### lang-words 30 — A level word on an envelope or level-less channel gets a warning [convenience]

- Where: live/src/lang/compile/params.js:221-234;  live/src/lang/compile/track.js:323, 701
- Rule: A word that a channel has is written without comment.
- Exception: :vel / :vol on an SSG track on :env, or on the 2A03 triangle, says W_TARGET once a track.
- Evidence: language.md §19 (2975-2977) documents it; it is advice about the chip, not a refusal.
- Proposal: Owner's call under 'nothing is added to be friendly': keep as the chip's behaviour said once, or drop.
- Check: Reproduced (once a track); language.md:2975-2977.

### lang-words 31 — :mode accepts another machine's symbols with a warning [convenience]

- Where: live/src/lang/compile/track.js:567, 577-589 (target.readsAs.modes)
- Rule: A symbol the part does not have is an error.
- Exception: On an SSG noise track `:mode white0`-`white2` is read as :noise-rate 9 / 18 / 31 with W_TARGET.
- Evidence: language.md §19 (2960-2962). Not found among targets.md's rulings by grep; the machine survey may know more.
- Proposal: Belongs to conversion (port/score-port.js), not the compiler; propose E_TARGET here unless a ruling keeps it.
- Check: Reproduced on pc88 `noise` (white0 → :noise-rate 9 with W_TARGET; white3 / periodicN E_TARGET). It is a stated design, not an accident: language.md:2947-2950 ('The line': a setting with no meaning is W_TARGET, 'the Mega Drive's white noise modes, which read as the nearest :noise-rate'). But it changes what is written, which the same paragraph makes E_TARGET; fc and gb's readsAs tables refuse (E_TARGET) rather than read. score-port.js:2523 already reads the same table for conversion.

### lang-words 32 — A controller a word writes is refused as :ccN [convenience]

- Where: live/src/machine/chips/midi.js:11-21;  live/src/lang/compile/keywords.js:174-180
- Rule: :cc0-:cc127 are words.
- Exception: :cc7, :cc10, :cc0 / 32, :cc6 / 38 / 100 / 101, :cc11 are E_UNKNOWN_KEYWORD naming the owning word.
- Evidence: Ruled: targets.md:49 'A CC a word writes is the word's'.
- Proposal: Keep (ruled).
- Check: Reproduced; ruled (targets.md:49).

### lang-words 33 — :voice's vector only switches [driver-load]

- Where: live/src/lang/compile/track.js:187-196, 217-227
- Rule: A vector element is written as the word by hand would be.
- Exception: An element naming the voice already on sends nothing; no + / *.
- Evidence: Ruled: language-open.md 'an FM switch is ~48 writes ... Agreed, it stays'.
- Proposal: Keep (ruled).
- Check: Ruled (language-open.md).

### lang-words 34 — Taps have their own five words [driver-load]

- Where: live/src/lang/compile/taps.js:17-25
- Rule: A tap is its note's copy and takes relative words.
- Exception: :vel+ :vel* :semi+ :gate* and, on delay only, :pan (set, not relative); no chip words.
- Evidence: Ruled: language-open.md 'No chip word on a delay tap' and 'A tap's :gate* stays'. :pan delay-only is explained at taps.js:18 (a delay writes it back; an echo would leave the channel moved).
- Proposal: Keep (ruled). Only note that :semi+ exists here while inline :semi does not (see the :semi finding).
- Check: Ruled (language-open.md); `:tl1+` on an echo is E_ECHO_TARGET as stated.

### lang-words M1 — `none` means two different things by word [convenience]

- Where: live/src/lang/compile/params.js:173-181;  live/src/lang/compile/track.js:679-683;  live/src/lang/compile/keywords.js:189-196;  live/src/lang/compile/params.js:253
- Rule: `:word none` is one thing on every word.
- Exception: On most words it stops a running sweep (PARAM_SWEEP_STOP: :vol, :pan, :tl1, :master, :lfo-wave, a PCM point). On :env it is the value -1, on :env-semi / :env-detune 0, on :snap 0, on :shuffle straight. On :vel, :oct, :tempo, :mode, :lfo-sync it is an error, and on :csm-rate it is dropped silently. So a swept :env cannot be stopped. The stop itself is written twice (track.js:679 ahead of the LFO table and PCM point readers, params.js:177-181).
- Evidence: Compiled each. TARGET_SYMBOLS' comment (keywords.js:184-187) lists the value readings; language.md §5.1 table gives only the stop.
- Proposal: Owner's choice of one rule: `none` is 'stop the sweep' everywhere and the off values get their own symbol (`off`), or `none` is the word's off value where it has one and said so in one table column. One reader either way (writeParam).

### lang-words M2 — An out-of-range value is clamped silently, clamped at compile, or an error, by word [unclear]

- Where: live/src/lang/compile/params.js:206-208;  live/src/lang/compile/track.js:375-379 (:vel), 248-250 (:seed), 306-309 (:gate-ratio);  live/src/lang/compile/params.js:268-273
- Rule: language.md §5.1: 'values are clamped to the register's range where they are written, not in the IR'.
- Exception: `:vol 40`, `:tl1 200`, `:pan 5` reach the IR as written. `:vel 20` and `:vel (+ 10 20)` are clamped at compile, silently. `:gate-ratio 1.5` is E_GATE_INVALID, `:vel1 2` E_PARAM_VALUE, `:seed` and `:shuffle` out of range errors, `:oct` below 0 E_NOTE_RANGE.
- Evidence: Compiled each. The docs state each case separately (§5 table, §5.4 'held to the word's range', §6) with no common reason. Would settle it: whether the owner holds 'clamp, never refuse' as the rule for every numeric word.
- Proposal: One rule for a number out of a word's range (clamp everywhere, or error everywhere the compiler knows the value), carried by the table's min / max.

### lang-words M3 — :oct refuses a written fraction that it rounds when computed [history]

- Where: live/src/lang/compile/curves.js:101-122 (compileTimeScalar: parseIntLike);  live/src/lang/compile/track.js:234-239;  live/src/lang/compile/per-note.js:51
- Rule: A number is read the same written or computed (§5.1 'the value is read the same way in every row').
- Exception: `:oct 4.5` and `:oct+ 0.5` are E_VALUE_COMPILE_TIME (':oct takes a number, not 4.5'); `:oct (+ 4 0.5)` and `:oct [4.4 5]` round and play.
- Evidence: Compiled all four. language.md §5.4: ':oct rounded'.
- Proposal: Fold: the literal goes through the same read as the expression (round), or all three refuse.

### lang-words M4 — :tempo is the one song-wide value with no $slot or none [unclear]

- Where: live/src/lang/compile/track.js:474-520
- Rule: A song-wide value is a word like any other (`:master $x`, `:master+ 1`, `:master* 0.5`, `:master none` all compile).
- Exception: `:tempo $x` and `:tempo none` are E_TEMPO_INVALID; `:tempo+` / `:tempo*` are E_UNKNOWN_KEYWORD (except over a held vector, the survey's finding). A value or a curve only.
- Evidence: Compiled. opcodes.md §6 has TEMPO_SET / TEMPO_SWEEP and no slot or add form, so a `$slot` would need a driver read (driver-load); `+` / `*` of numbers and `none` (stop the sweep) could be the compiler's, which holds currentTempo. Not in language-open.md or driver-decisions.md.
- Proposal: State the driver half as the reason for `$slot`; decide `:tempo none`. (`:tempo+` / `:tempo*` are built, 2026-12-04: on the tempo the song plays there, resolved by layers.js resolveTempoSteps.)

### lang-words M5 — :snap is refused on a sample part that pitches, with md's reason [unclear]

- Where: live/src/lang/compile/keywords.js:92, 119
- Rule: A part that pitches its voice takes the pitch words (parts.js `pitch`).
- Exception: `pcmTakesPitch` leaves SNAP out: on pc88 `pcm1 :pitch 5` writes and `:snap [0 4 7]` is E_PCM_NO_PITCH saying 'a PCM voice plays its baked blob and cannot bend', which is false of the ADPCM-B.
- Evidence: Compiled on pc88. language.md:3034 and 3130 say 'though not :snap' with no reason; nothing in pcm.md or targets.md. Would settle it: whether the IR player's _snapWord has a path for a pitched sample voice.
- Proposal: If the player can snap a pitched sample's note, fold (:snap is every pitched channel's); otherwise keep with its own reason and message.

### lang-words M6 — BODY_KEYWORDS lists four names that are not body words [copy]

- Where: live/src/lang/compile/keywords.js:238-244;  live/src/lang/compile/track.js:187
- Rule: The list of body words is the words a body takes.
- Exception: `step` (a macro's key), `time` (`$time`), `pcm-voices` (def-score) and `prio` (the head) are in it so a def-val cannot take those names; track.js:187 then reads the same list as 'a known word', so `:step [1 2]` is held for a key-on and, with no note after, never said.
- Evidence: Compiled: `(fm1 :step [1 2])` and `(fm1 :time [1 2])` are clean; `(fm1 :foo [1 2])` is E_UNKNOWN_KEYWORD.
- Proposal: Two lists by use: the names a def-val may not take, and the words a body reads (the table's keys).

### lang-words M8 — A sample part's limits on its points are warnings that drop or change the write [chip]

- Where: live/src/lang/compile/params.js:30-49
- Rule: language.md §19 'The line': what has no meaning is W_TARGET, what changes what is heard is E_TARGET.
- Exception: On a `loopIsRange` part (the DMC) a `:loop-*` point is left out with W_TARGET; on a `pointSweeps: false` part (the ADPCM-B) a curve on a point is written as its start with W_TARGET — the sweep the composer wrote is not played.
- Evidence: params.js:30-49 and the parts' flags (parts.js `loopIsRange`, `pointSweeps`); read from code, not compiled (needs a sample def).
- Proposal: Keep the chip limits; decide whether a curve read as its start is on the E_TARGET side of the line.

### lang-words M9 — :wave has a reader of its own: no number, no + / * [unbuilt]

- Where: live/src/lang/compile/track.js:521-556
- Rule: `:w+ e` is `:w (+ $w e)` (§5.1), and wave arithmetic exists (`(+ a b)` on waves, a $slot inside it).
- Exception: `:wave+` / `:wave*` are E_UNKNOWN_KEYWORD and a number is E_WAVE_VALUE; the channel check is its own (`wrongChannel`) though WAVE is a part word.
- Evidence: Compiled `(wave1 :wave+ 1 c)` on pce; track.js:544 for the number.
- Proposal: With the table: WAVE is a word whose value kind is 'wave'; its `+` / `*` either lower to the wave expression on the wave now or are refused by the table's forms, and the channel check is trackLacks.

## lang-forms

**Model.** A track body follows the model "one recursive function, compileChannelBody, reads a sequence of items in order against a sticky trackState", split into atoms (#label, |, :word value, > < o± v±, ~, rests, notes, bare names) and list forms (an if chain per head). Flow is expressed by the MARKER / JUMP / LOOP_BEGIN / LOOP_END / LOOP_BREAK events and the later passes (delay expansion → def-mod → :prio flattening → convertCountedJumps → validateTrack). The model holds in 3 places: lengths (resolveLengthNode is the only reader), taps (the TAP_WORDS table), notes (emitNoteForTrack is the only entry). It does not hold in 3 places: (1) there is no table of forms, and each form has its own reader of arguments and numbers. (2) Counted loops have 2 implementations ((x N) is LOOP_* directly; (go label N) is MARKER+JUMP converted later). (3) FM3 / CSM are outside the parts model and branch on flags raised from the channel name (isCsmTrack and others, 22 places in lang). Against the rule "a loop body is written only once", compile-time state is handled in 3 ways (bake silently / bake and warn / shuffle alone unrolls automatically).

**Not read.** Read through: track.js, layers.js, notes.js, taps.js, length.js, expand.js, mmlisp2ir.js, and language.md's §1 (forms and layers), §3 (ties, tuplets), the start of §5 and §5.2, part of §7.1, §9.1, §9.3, §12–§15. Of the memory, language-open.md and live-app.md were read.

Not read: driver-decisions.md, pcm.md, targets.md (if they hold relevant rulings, the PCM / def-se / machine items above need checking against them). Of per-note.js only the area around takeLength and loopOverWords, of defs.js only the def-score / def-se parts, of keywords.js, macros.js and params.js only the PCM refusals. curves.js, voices.js, imports.js, mmlisp-eval.js (the insides of evalLet / evalFor / evalIf), voice-hoist.js, docs/cheatsheet.md, ir.md, driver.md, mmb.md, opcodes.md are unread.

Not verified: the driver side's (drv-player.js, mmlispseq.c) behavior for a zero-length loop and for TEMPO_SET inside a sound effect, FM3 operator legato, whether `(name)` and a stray (break) occur in scores or importer output. The gates (check:*) were not run. The probes are only the compileMMLisp calls in /private/tmp/mmsurvey/t.mjs and /private/tmp/mmsurvey/t2.mjs.

### lang-forms 1 — Counted loops have two implementations, and their behavior differs in 4 points [copy]

- Where: live/src/lang/compile/track.js:907-1053 ((x N)), :1057-1130 ((go label N)), live/src/lang/compile/layers.js:441-463 (convertCountedJumps)
- Rule: language.md §13: (x N …) is sugar for (go label N) and becomes the same LOOP_BEGIN/LOOP_END.
- Exception: x emits LOOP_* directly while compiling the body; go emits MARKER+JUMP{repeat} and a later pass converts it. So (a) W_LOOP_BAKES is x only, (b) shuffle's automatic unrolling is x and uncounted go only, (c) the connection state at (break) (loopBreaks / loopBreakPhase) is saved only by x, which has a currentLoopId, so a ~ / glide / shuffle phase is not carried across a go loop's break, (d) the count is checked differently (separate item).
- Evidence: Code. Probes: `:vel [15 10 5 1] (x 2 c c)` gives W_LOOP_BAKES; the same content as `#a c c (go a 2)` is silent. `:shuffle 66 (x 4 c c c)` unrolls to 2 passes ×2; `#a c c c (go a 4)` gives W_SHUFFLE_LOOP. (a) is already in language-open.md's Open.
- Proposal: Make one owner: lower (x N body) to "anonymous label + body + counted go" before the body compiles (or the reverse). The warning, the break's connection and the count check become one place. The output changes only in the missing halves of (a) and (c).
- Check: All 4 points confirmed by probe. For (c), `(x 2 c ~ (break) d) c` makes the final c a TIE, and `#a c ~ (break) d (go a 2) c` makes it a NOTE_ON. Addition: they differ uncounted too — `(x c c)` says W_LOOP_BAKES, and `#a c c (go a)` does not.

### lang-forms 2 — The count is read differently by (x N) and (go label N) [copy]

- Where: live/src/lang/compile/track.js:909-912, :1083-1098
- Rule: A count is a positive integer (go: E_GO_COUNT).
- Exception: (x N) only does Math.round and does not check. `(x 2.5 c)` is 3 times; `(x 0 …)` and `(x -2 …)` emit LOOP_END repeat 0 / -2 into the IR with no diagnostic. If evaluation fails it silently becomes 1 time.
- Evidence: Confirmed by probe (LOOP_ENDx0, LOOP_ENDx-2, x2.5 → x3). language.md 2135 writes "positive count" for go's count only.
- Proposal: Make one reader of the count (a positive integer, E_ otherwise). Stop x's rounding and its passing of 0 / negatives.
- Check: x2.5→3, x0, x-2 confirmed. But "if evaluation fails it silently becomes 1 time" is inaccurate: readConstNumber emits a diagnostic and then it becomes 1 time (track.js:912). A non-numeric first element (`(x foo c)`) is treated as body, not a count, becoming an infinite loop, and E_UNKNOWN_ATOM is emitted.

### lang-forms 3 — Each form has its own number reader (count, id, :back, :prio) [copy]

- Where: live/src/lang/compile/taps.js:44-48 (tap count max(1, round)), track.js:1276 (:back parseIntLike), :1187-1189 (trig), :1454-1460 (param-set ?? 0), live/src/lang/mmlisp2ir.js:506-512 (:prio parseIntLike)
- Rule: language.md §7.1 (856-860): a number decided at compile time takes an expression in any position.
- Exception: `(echo 0 …)` and `(delay 0 …)` are silently 1 tap. `:back (+ 1 1)` does not read the expression and is silently 1 (replays the previous note). `:back 20` silently rounds to the oldest note. `:prio` is atoms only.
- Evidence: Probe: `c d (echo 1 :vel+ -2 :back (+ 1 1))` replays d, and `:back 20` replays c, both with no diagnostic.
- Proposal: Gather them into one readCount(node, {min, max, what}) (on top of readConstNumber). Out of range is said. Remove the silent rounding and defaults.
- Check: Confirmed: echo 0 / delay 0 (with :time) → 1 tap, :back (+ 1 1) → 1, :back 20 → the oldest. An expression for :prio is not silent and says E_PRIO_INVALID (atoms only is correct). trig reads correctly with readConstNumber and is not an exception. language.md 852-860 lists the echo / delay count and the trig id as expression positions, and does not list :back or :prio.

### lang-forms 4 — W_LOOP_BAKES does not watch (go …) (counted or infinite) [unbuilt]

- Where: live/src/lang/compile/per-note.js:224-252, track.js:933, :996, :1047 (called from the x branch only)
- Rule: A loop body is written once and repeats with the first pass's values. If a word moves, say so.
- Exception: `#a … (go a N)` and `#a … (go a)` bake silently.
- Evidence: language-open.md's Open "W_LOOP_BAKES watches (x N …) only" (known. The same for uncounted go was confirmed by probe).
- Proposal: Build the missing half. With one loop implementation it comes in automatically. On its own, put a snapshot of loopOverWords in the same place as track.js:138's labelPhase.
- Check: Confirmed. language-open.md's Open writes only the counted go; the uncounted go's gap is not recorded in Open.

### lang-forms 5 — Only shuffle unrolls a loop automatically [convenience]

- Where: live/src/lang/compile/track.js:935-1030, :1032-1045, :1100-1116, live/src/lang/compile/notes.js:803-829
- Rule: language-open.md: "A loop bakes, never unrolls on its own — the ROM is the composer's".
- Exception: When the body ends partway through the shuffle cycle, the compiler writes out k passes (the remainder is a separate loop, (break) is kept on the last pass only), and uncounted go is treated the same. Only where it cannot be written out (counted go, a label in another form, a label inside the body, ending partway through a step) does W_SHUFFLE_LOOP make it "as written". One fact (the entry state differs per pass) has two answers.
- Evidence: language.md §5.2 (504-515) describes it as the current spec (= agreed behavior). It disagrees with the ruling above. The unrolling to 2 passes ×2 was confirmed by probe.
- Proposal: Option to move to the rule: shuffle too bakes in a loop (as written + W_SHUFFLE_LOOP, or merged into W_LOOP_BAKES). The composer writes (x 2 body body) or for. shufflePasses, dropLoopBreaks, labelPhase, loopBreakPhase and about 90 lines of track.js go away. The behavior changes, so it needs confirming. If kept, state "shuffle is the exception" on the ruling's side.
- Check: Confirmed: `:len 16 :shuffle 66 (x 4 c c c)` → 6 notes ×2, an uncounted go is also written out as 2 passes, a counted go is W_SHUFFLE_LOOP. language.md §5.2 (504-515) writes it as the current spec, so treat it as a proposal to check an agreed behavior against the ruling.

### lang-forms 7 — Already ruled: E_GO_ACROSS_LOOP, a forward (go), the count 255, no resend for a :voice vector [driver-load]

- Where: live/src/lang/compile/layers.js:465-538, track.js:98-104
- Rule: A go and its label are inside the same counted loop. A forward uncounted go is the language's. The count's upper limit is the MMB export's error. A :voice vector only switches.
- Exception: —
- Evidence: language-open.md "Flow and the stream's limits" (2026-12-02/03), ":voice … Agreed — it stays". language.md 2120-2134.
- Proposal: Keep (do not re-propose).

### lang-forms 8 — E_GO_FORWARD_COUNT [unbuilt]

- Where: live/src/lang/compile/layers.js:523-535
- Rule: A counted go is a loop over the span from the label to the go, so the label comes before it.
- Exception: A forward (go label N) is made an error and the JUMP is dropped.
- Evidence: language.md 2115-2116 "unsupported". The meaning (skip N times) is not defined, and there is no use for it.
- Proposal: Keep. It is the edge of the rule itself, not an exception. Only change the wording from "unsupported" to "a counted go goes back".
- Check: Confirmed by probe. The comment at layers.js:524-526 is "a forward one has no meaning", so it is the edge of the rule rather than unbuilt. The proposal (change only the wording) is sound.

### lang-forms 9 — E_TRIG_RANGE is the compiler saying the driver's byte-width limit [driver-load]

- Where: live/src/lang/compile/track.js:1174-1209
- Rule: Ruling: the upper limit of a stream byte is the MMB export's error, not the compiler's (the count 255 matter).
- Exception: (trig N)'s 0..63 (MB_TSTAT's 6 bits) is a compiler error, and the same limit applies on a machine with no driver (`:target pc88`). trig itself passes silently on every machine, and the preview's onTrig and MIDI's markers use it.
- Evidence: The 6 bits of opcodes.md §0x42 (stated in the message). language-open.md "A count past 255 is the MMB export's error". midi-plan.js:739, ir-player.js:1432. Probe: on pc88, (trig 3) has no diagnostic.
- Proposal: Align the policy: say it in export-mmb like the count (E_MMB_…), or add to the ruling the reason only trig is said by the compiler. language.md 2159-2160's "Auto-numbered (trig) is not yet supported" describes something unbuilt, so remove it (docs are the present only).
- Check: Confirmed: on both md and pc88 (trig 64) is E_TRIG_RANGE, and on pc88 (trig 3) has no diagnostic. language.md 2159-2160's "not yet supported" is still there too.

### lang-forms 10 — A (break) outside a counted loop is warned about and dropped [convenience]

- Where: live/src/lang/mmlisp2ir.js:783-795
- Rule: A flow form with no partner is an error (a go with no label is E_JUMP_UNRESOLVED).
- Exception: A (break) with no partner is dropped with W_BREAK_OUTSIDE_LOOP and compilation continues.
- Evidence: The code's comment: "a score that carries one (a mucom import whose `[` never closed) still plays".
- Proposal: Move it to the same error as go, and have the mucom importer not write one. Check the importer's output first.
- Check: The behavior is confirmed. The purpose is not history: language.md 2146-2149 writes it as design, "there is no last pass, so it does nothing and is dropped", and the code's comment gives the reason, "so that an imported song still plays". W_TIE_NOTHING (a ~ with no partner) is the same "warn and drop", so there are 2 kinds of answer for a form with no partner (E_JUMP_UNRESOLVED and a warning).

### lang-forms 11 — A tuplet refuses even forms that fold at compile time [unbuilt]

- Where: live/src/lang/compile/track.js:37-66 (TUPLET_REFUSED_FORMS, tupletNotes)
- Rule: language.md §3: a tuplet's body is an ordinary channel body, and its notes and rests divide the slot equally.
- Exception: (let …), (for …), (if …), a (note p) with no length, and a nested (t …) are E_UNKNOWN_TUPLET_ELEM. The reason is "the count is not known in advance", but let / for / if fold at compile time, so the count is known. It refuses because what it counts is the tokens as spelled.
- Evidence: language.md 259-260. tupletNotes counts items syntactically. Probe: `(t (note 60) d e)` and `(t (let [a 1] c d) e)` are refused.
- Proposal: Change the counting to "compile the body once emptily and count the notes and rests that sounded". let / for / if / a lengthless (note p) pass as the rule says. The refusals to keep are things with their own length (c8, (note p len), (echo), :len), flow (x, go, break, #label) and :shuffle. A nested (t) is to be confirmed separately as a question of the rule.
- Check: The refusal of let / for / if / (note p) / a nested (t) is confirmed. language.md 255-262's reason is "the count is not known in advance", but a def is counted because it is already expanded, and only let / for / if are an artifact of an implementation that counts the spelling → unbuilt rather than convenience.

### lang-forms 14 — fm3-csm-rate's numeric Hz shorthand is a second note path [convenience]

- Where: live/src/lang/compile/track.js:826-847, :60
- Rule: A note goes through one entry (emitNoteForTrack): the key-on words, ~, the tuplet's share, (x N)'s count decision.
- Exception: On this track alone a bare number becomes a note and does not go through the entry. It does not read keyOnWords (a vector does not advance), does not take ~, a tuplet refuses a number, and `(x 440 220)` becomes a loop of 220 Hz 440 times.
- Evidence: language.md 2274-2277 "bare numeric atoms are raw Hz literals for the range above :oct 10". Probe: `440 ~ 880` gives the "track ends" W_TIE_NOTHING, `(x 440 220)` gives LOOP_ENDx440.
- Proposal: Send an Hz note through the note entry (pass hz to emitNoteForTrack). The collision with x's count goes away if the shorthand is dropped in favor of the equivalent of (note (hz …)). Which one needs confirming.
- Check: Confirmed: W_TIE_NOTHING for `440 ~ 880`, LOOP_ENDx440 for `(x 440 220)`, and the tuplet's refusal. `(note 60)` goes through the note entry on this track too and becomes CSM_RATE.

### lang-forms 15 — A pitch out of range has 4 different answers [copy]

- Where: live/src/lang/compile/notes.js:234-245 (E_NOTE_RANGE), :260-268 + :918-926 (W_TARGET), :897-911 (W_CSM_RATE_OCT_CLAMPED), :876-891 (W_CSM_RATE_CLAMPED), :766, live/src/lang/compile/layers.js:166
- Rule: A note the chip cannot reach plays the end note and is said once (note-ranges, W_TARGET).
- Exception: Outside MIDI 0..127 is an error and the note is dropped. fm3-csm-rate rounds the octave to 10 and warns, and rounds Hz to 52..53270 and warns. A delay's tap silently disappears, and an echo's tap silently becomes a rest.
- Evidence: Code. The Hz rounding is the chip (Timer A's width), but it is said differently from W_TARGET. Octave 10 is a matter of representing MIDI 127 = g9. language.md 2001 "a tap past MIDI's range is left out".
- Proposal: Move to "plays at the range's end and is said once". The two CSM warnings go to trackReach, outside MIDI is treated the same, and taps follow the same rule. The behavior changes (an error becomes a warning), so it needs confirming.
- Check: The behavior is confirmed (E_NOTE_RANGE drops the note and only advances time, a delay's tap disappears, an echo's tap is a rest). It is not history: E_NOTE_RANGE is in language.md §5's table as design, and Hz 52..53270 is the chip (Timer A). Accurately: there are 4 places that answer one fact. Of the same kind: `:vel 20` / `:vel -3` / `v-20` silently round to 0..15, and `:oct` out of range is an error.

### lang-forms 16 — :tempo has no $slot [unclear]

- Where: live/src/lang/compile/track.js:474-520
- Rule: A song-wide word (:master and the others) takes a value, + *, $slot, a curve.
- Exception: :tempo is a number and a curve only. `:tempo+ 10` is E_UNKNOWN_KEYWORD, `:tempo $r` is E_TEMPO_INVALID.
- Evidence: The reason for refusing $ can be read from the code: lengths (Nf, ms) are converted with the compile-time tempo (track.js:491-496, the 2 passes of mmlisp2ir.js:81-97). The reason for refusing a + * literal is in no document.
- Proposal: Keep the refusal of $ (the compile needs to know the tempo); say the reason in the docs. (`+` / `*` built 2026-12-04.)
- Check: Confirmed by probe (E_UNKNOWN_KEYWORD / E_TEMPO_INVALID). language.md 360 writes only "number > 0 or curve".

### lang-forms 17 — (echo) and (delay) make a tap in two ways [history]

- Where: live/src/lang/compile/notes.js:735-793 (emitEchoReplay), live/src/lang/compile/layers.js:130-208 (expandTrackDelays)
- Rule: language.md §12: "A tap is its note's copy". Both read their arguments the same.
- Exception: An echo's tap does not inherit the source note's macros (macros: null), plays with the current :len / :gate, has a history of up to 9 notes, and enters neither (delay)'s targets nor the history. A delay's tap inherits the macros and plays with the source note's length. :pan is delay only. An echo before the first note is W_ECHO_NO_NOTE, which recommends (delay).
- Evidence: notes.js:744-757 "matches mucom `\=n1,n2`" "mucom replays … at the current defaults". language.md 2036-2045.
- Proposal: Make one function that builds a tap, and have echo only "lay those taps out taking time". Which side to align the macro inheritance and the length rule to needs confirming. The history of 9 has nothing to do with the driver (a compile-time array), so remove it or say it. W_ECHO_NO_NOTE's recommendation text amounts to added friendliness.
- Check: language.md 2036-2045 states "mucom `\=` semantics". Confirmed that `:back 10` written after 10 notes silently replays the 2nd note because of the history of 9.

### lang-forms 18 — A tap's :pan — the exception to "no chip word on a tap" [convenience]

- Where: live/src/lang/compile/taps.js:19-25, :69-70, :80-90, :106, live/src/lang/compile/layers.js:210-265 (placePans, E_DELAY_PAN), track.js:1230-1235, :1247-1254
- Rule: language-open.md: "No chip word on a delay tap". A tap changes only its own copy.
- Exception: :pan alone writes the channel's register and writes it back. There are 5 special cases for it: delay only, the compiler must know the value to write back (a sweep / + / $ / a :pan macro / a :prio layer is E_DELAY_PAN), needsCount (:pan alone has no count), a reader for symbol vectors only, and the "no count" error after (delay :pan none).
- Evidence: language.md 2076-2084. The write-back is done at compile time so that the driver holds no save / restore, and E_DELAY_PAN itself is sound on driver-load grounds.
- Proposal: Confirm whether :pan stays a tap word (if it stays, E_DELAY_PAN stays). Removing it deletes about 55 lines of placePans and 4 branches of taps.js, and ping-pong is written on another channel with a def (the same as language.md 2087's policy).
- Check: Stated as the current spec in language.md 2076-2084. needsCount applies only to a single-value :pan (`:pan right`); a vector :pan carries the count itself (`(delay :time 8 :pan [left right])` passes).

### lang-forms 19 — The keyword regex of (delay :word none) is a copy of TAP_WORDS [copy]

- Where: live/src/lang/compile/track.js:1221
- Rule: The tap words are the one table TAP_WORDS (taps.js:19).
- Exception: Only when clearing, a separate regex `/^:(vel[+*]?|semi\+?|gate\*?|pan)$/` is used, and spellings not in the table (:vel, :semi, :gate) pass too.
- Evidence: Code. language.md writes both spellings, `(delay :vel none)` and `(delay :semi+ none)`.
- Proposal: Put the owner in taps.js and derive it from the table. Decide on one spelling.
- Check: Confirmed that `(delay :vel none)`, `:semi none`, `:gate none`, `:vel+ none`, `:gate* none` all pass with no diagnostic.

### lang-forms 20 — The left note of a slur ignores the gate [convenience]

- Where: live/src/lang/compile/notes.js:309-316
- Rule: A note keys off at its own gate.
- Exception: The c of `c ~ e` has its gate (:gate, :gate-ratio, :gate-cut) cleared and sounds for the whole slot (hold stays).
- Evidence: Comment "a gate cut there would key it off before the slur and leave the new pitch nothing to ride", language.md 217-219. "Nothing to sound" is a musical judgment; a pitch move during the release does sound.
- Proposal: Option to move to the rule: let the gate apply as it is, and the composer writes the gate if they do not want the cut. The behavior changes, so it needs confirming. Already documented as the current spec.
- Check: Confirmed: with `:gate-ratio 0.5 c ~ e f`, c has no gate and e and f are g24. language.md 217-219 states it with its reason (the agreed current spec).

### lang-forms 21 — A slur silently becomes a retrigger on FM3 operator tracks and on PCM [unbuilt]

- Where: live/src/lang/compile/notes.js:274-287, :418-420
- Rule: X ~ Y does not retrigger if the pitch differs.
- Exception: On fm3-1..4 the legato flag is not set, and on PCM it is struck as a separate note. Neither has a diagnostic.
- Evidence: language.md 220-222 "on other channels a different-pitch ~ is treated as a normal note". PCM is the chip (a baked blob does not bend), but a sample part that has pitch (part.pitch) is treated the same. For FM3 only "own per-operator keying" is written.
- Proposal: Checking whether the driver's NOTE_ON_EX bit3 means anything on an fm3Op note (mmlispseq.c) decides it. If it does, build it. If it does not, say so like W_TIE_NOTHING.
- Check: Decided: note_on at mmlispseq.c:2049-2055 calls fm3_key_op(…, 1) in the fm3op branch without looking at legato. The driver has no operator slur either, and the compiler not setting the flag matches that → unbuilt in both the driver and the preview, and silent. On x68k's pcm1 too `c ~ d` retriggers (2 PCM_NOTE_ON). On pce's wave1 legato is set.

### lang-forms 22 — :gate-cut does not cut when the note is shorter than the cut [history]

- Where: live/src/lang/compile/length.js:220-224
- Rule: :gate-cut subtracts a time from the note's length.
- Exception: A note of length ≤ cut sounds for its full length.
- Evidence: Comment "as mucom's q", language.md 353.
- Proposal: If kept, rewrite the reason from mucom to a rule of our own (for example the same "at least 1 tick" as :gate-ratio). Which one needs confirming.
- Check: Confirmed: `:len 16 :gate-cut 8 c` is full length. language.md 353 writes it as a rule, but the only reason is the code's "as mucom's q".

### lang-forms 23 — :gate-ratio has two readers [copy]

- Where: live/src/lang/compile/track.js:302-309, live/src/lang/compile/length.js:191-196
- Rule: A number is read by readConstNumber.
- Exception: A literal is read by parseGateFamily's parseFloat; an expression and a let name by readConstNumber. `:gate-ratio 0.5abc` passes as 0.5.
- Evidence: Confirmed by probe (gate 24).
- Proposal: Make it the one readConstNumber. Delete parseGateFamily's ratio branch.
- Check: Confirmed: `:gate-ratio 0.5abc` → g24.

### lang-forms 24 — Only PCM's range points have a separate length reader [chip]

- Where: live/src/lang/compile/params.js:40-58 (E_PCM_RANGE_LENGTH), live/src/lang/mmlisp2ir.js:220-292 (E_SAMPLE_RANGE), live/src/lang/compile/length.js:58-69
- Rule: A length is the same everywhere (§7.4, resolveLengthNode: a token, (ticks …), an expression, a let name).
- Exception: :pcm-start and the like are tokens only (lengthTokenSeconds). A musical length inside a def is made seconds at the song's opening tempo (120 if none) and does not follow later tempos.
- Evidence: length.js:58-61: a tick is 5.2 ms at 120 BPM, and the engine can place a 1.11 ms loop, so it cannot go through ticks. Not taking an expression is the unbuilt half.
- Proposal: Add a mode to resolveLengthNode that returns seconds and make one reader. Keep the def's fixed tempo (a def is read before the tracks).
- Check: Confirmed at length.js:58-61 and params.js:36-58.

### lang-forms 25 — A sample's :mode symbols are hard-coded in the code [copy]

- Where: live/src/lang/compile/track.js:567-571, live/src/lang/compile/notes.js:172-174
- Rule: The :mode symbols are the part's table (part.modes, parts.js) and modeError.
- Exception: Only the sample part has shot / loop / gate hard-coded in isPcmModeSymbol, and its message is fixed too (E_PCM_MODE_INVALID).
- Evidence: Code (the next branch of the same switch looks up part.modes).
- Proposal: Put the sample part's modes in parts.js (have the table carry the kind: the value is the compile state pcmMode, not a PARAM_SET).
- Check: Confirmed at track.js:567-571, notes.js:172-174.

### lang-forms 26 — There is a second list, outside parts, of the words and macros a PCM track takes [copy]

- Where: live/src/lang/compile/keywords.js:107-131 (PCM_MACRO_TARGETS, PCM_MACRO_ARG_KEYS, pcmRejectsPitch → E_PCM_NO_PITCH), live/src/lang/compile/macros.js:20-40 (E_PCM_MACRO_TARGET), track.js:1293-1304
- Rule: A word the channel does not have is said by part.words and trackLacks with E_UNSUPPORTED_TARGET.
- Exception: Only PCM has a separate set and 2 separate diagnostic codes. The refusal of (glide …) goes through here too.
- Evidence: Code. The fact itself (a baked blob does not bend, a soft-mixed voice has no registers) is the chip.
- Proposal: Make the owner parts.js's sample part (words / macros), and say it in the one place, trackLacks.
- Check: Confirmed that E_PCM_NO_PITCH (:pitch, glide, macro :pitch) and E_UNSUPPORTED_TARGET (:tl1) come from separate paths. `(glide none)` is also E_PCM_NO_PITCH on a PCM track.

### lang-forms 27 — Voice switching is split into 3 branches + :voice + the lookahead [copy]

- Where: live/src/lang/compile/track.js:92-93 (isVoiceName), :216-224, :799-824, live/src/lang/mmlisp2ir.js:196
- Rule: A name is what that track's part switches (a sample, a waveform, an FM voice).
- Exception: A bare name is 3 branches, sample / waveform / FM, each with endWriting and different side effects. isVoiceName and the tempo lookahead write the same decision once more.
- Evidence: Code.
- Proposal: Make one switchVoice(name) and look it up by part.kind. Take the decision from the same function too.

### lang-forms 28 — v± and o± are a copy of how :vel+ and :oct+ are written [copy]

- Where: live/src/lang/compile/track.js:710-725 (its pairs: :226-241, :359-381)
- Rule: The short forms stay (ruling). Their meaning is :vel+ n / :oct+ n.
- Exception: They are a separate branch, and v± does not go through VEL_FINE's rounding or warnEnvLevel.
- Evidence: language-open.md "The short forms > < o±N v±N stay".
- Proposal: Keep the form, and have its content just pass `[:vel+ n]` / `[:oct+ n]` to the body compile.
- Check: v± is an integer, so VEL_FINE's rounding does no real harm. The only difference is that it does not go through warnEnvLevel.

### lang-forms 29 — The from of (glide from T) is not checked [unbuilt]

- Where: live/src/lang/compile/track.js:1316, live/src/lang/compile/notes.js:563-568, :141-148
- Rule: An unreadable value is said.
- Exception: from is stored as the atom's string as it is, and if it is not a note name it silently falls to "from the previous note". It takes no expression either. On fm3-csm-rate it is an Hz literal or a note name.
- Evidence: Probe: `(glide zz 8)` gives from −200 (the previous c) with no diagnostic.
- Proposal: Send it through the pitch reader and say an E_. Confirm whether it takes the same MIDI expression as (note …).
- Check: Confirmed that `(glide zz 8)` and `(glide (+ 1 1) 8)` have no diagnostic. Extra arguments (`(glide c 8 9 9)`) are silently ignored too.

### lang-forms 30 — A glide uses the same sweep slot as :pitch [driver-load]

- Where: live/src/lang/compile/notes.js:545-626
- Rule: A glide is a NOTE_PITCH sweep of fixed length before the note.
- Exception: When :pitch becomes a curve or $, the landing is 0. Writing :pitch ends the glide. Its position is compile-time accounting (approximate during a tempo change; a loop's entry is the first pass).
- Evidence: language.md 2196-2210. The driver has 2 sweeps per channel (layers.js:57, driver.md §4) and no mechanism dedicated to glide. language-open.md "(glide …) stays a form" "The driver gains no evaluator".
- Proposal: Keep.

### lang-forms 31 — W_SWEEP_SLOTS, W_SONG_WRITE_RACE, the omission of PCM_NOTE_OFF [driver-load]

- Where: live/src/lang/compile/layers.js:51-91, live/src/lang/compile/notes.js:719-731
- Rule: —
- Exception: A channel has at most 2 sweeps (a 3rd cuts one). For a song-wide value at the same tick the later track wins. A PCM note that is a shot with no macro gets no key-off.
- Evidence: driver.md §4 (the comment at layers.js:57), language.md §5.1 / §8. notes.js:719-721 "a shot with none has nothing that listens".
- Proposal: Keep.

### lang-forms 32 — A channel with :prio layers cannot read a forward go or several JUMPs [unbuilt]

- Where: live/src/lang/compile/layers.js:359-364 (loopOf), :365-399
- Rule: A forward (go) is the language's (ruling). A layered channel has one infinite loop.
- Exception: loopOf takes a JUMP, if there is exactly one, as the channel's loop. A forward go emits W_PRIO_LAYER_PAST_LOOP, the MARKER is dropped and it becomes E_JUMP_UNRESOLVED. With 2 JUMPs it says "loop over different ticks".
- Evidence: Probe: `(fm1 :prio 1 c (go end) d #end e)(fm1 :prio 5 g g g g)` gives 2 wrong diagnostics. live-app.md's "Left as they are" only says to keep loopOf reading from the written form, and does not touch this hole.
- Proposal: Build the missing half: take only a backward JUMP as the loop, and fold a forward go at the stage that writes the layers out (beside expandLoops). If not built, refuse it with the correct wording.
- Check: Both confirmed by probe: a forward go gives W_PRIO_LAYER_PAST_LOOP + E_JUMP_UNRESOLVED, and `#a c (go a) #b d (go b)` gives E_PRIO_LAYER_LOOP.

### lang-forms 33 — :prio layers write counted loops out automatically [driver-load]

- Where: live/src/lang/compile/layers.js:344-353
- Rule: A loop bakes and does not unroll on its own (the ROM is the composer's).
- Exception: On a layered channel, (x N) and (go label N) are all written out and then merged. No diagnostic.
- Evidence: language.md 90-92 "written out before the layers merge … costs its passes in the output" (documented). A mechanical reason: the merge needs real ticks.
- Proposal: Keep (the merge mechanism needs it). If the shuffle matter moves to "does not unroll", write this one into the ruling as an exception with its reason.
- Check: driver-load rather than convenience: the write-out is there to make the layers 1 stream at compile time so that the driver holds no layers, and language.md 89-91 and 114-115 write it with its reason. The fault where the write-out duplicates a label inside a loop is noted separately in missed.

### lang-forms 34 — E_PRIO_LAYER_LOOP and W_PRIO_LAYER_PAST_LOOP [driver-load]

- Where: live/src/lang/compile/layers.js:366-399
- Rule: 1 channel is 1 stream, with one loop.
- Exception: It is an error unless each layer's loop is at the same tick. Notes after the loop are warned about and dropped. With no layers, notes after (go loop) silently do not sound (language.md 2117-2119).
- Evidence: language.md 93-96, 114-115 "player and driver are unaffected by layering". The layers are made 1 stream at compile time and the driver holds no layer mechanism.
- Proposal: Keep the error. Confirm whether to align the warning with the no-layer rule (what follows silently does not sound) (it amounts to added friendliness).
- Check: Confirmed: with layers, warned and dropped; with no layers, `#l c (go l) d` has no diagnostic and d stays in the IR. The warning itself is stated as the current spec at language.md 95.

### lang-forms 35 — :prio is the one and only head option [convenience]

- Where: live/src/lang/mmlisp2ir.js:497-514
- Rule: Everything inside a form is body.
- Exception: :prio alone must come right after the channel name, and any other position is E_UNKNOWN_KEYWORD. A def-se part does not take :prio.
- Evidence: language.md 336-343 "It picks the layer the form belongs to, so it must come right after the channel name".
- Proposal: Keep (the timeline has to be decided before the body). Send its value through the shared number reader.
- Check: Confirmed that `:prio 2` inside a def-se part is E_UNKNOWN_KEYWORD.

### lang-forms 36 — FM3 / CSM are flags from the channel name, outside the parts model [chip]

- Where: live/src/lang/mmlisp2ir.js:306-331, :393, :414-419, :529-534, :574-613, :807-829, live/src/lang/compile/track.js:384, :753-762, :827, live/src/lang/compile/notes.js:236, :350-394, live/src/lang/compile/defs.js:524
- Rule: A channel is a part (chips/parts.js): its words, modes, and the checkScore / checkTracks / checkNote rules.
- Exception: The lang layer writes "fm3-csm", "fm3-csm-rate" and /^fm3-[1-4]$/ directly and branches in 22 places on isCsmTrack / isCsmRateTrack / isFm3OpTrack. Both md and pc88 have these channels (targets/md.js, pc88.js:33-34).
- Evidence: The chip's behavior itself (CH3's mode is chip-wide, there is 1 Timer A) is language.md §15. Only where it lives is outside the model.
- Proposal: Put the owner in parts: make fm3-op / csm / csm-rate parts, move E_FM3_MODE_CONFLICT ×3, E_CSM_RATE_MISSING and E_CSM_RATE_SOURCE_CONFLICT to checkScore, take the folding into channel "fm3" from the channel table, and make CSM_ON / OFF and FM3_MODE the part's init / end. A tidy-up that does not change the output (checkable with check-snapshot --dump).
- Check: The 3 flags occur on 10 lines of notes.js, 9 lines of mmlisp2ir.js and 3 lines of track.js, 22 in total. chips/parts.js has no mention of fm3.

### lang-forms 37 — E_FM3_MODE_CONFLICT (3 meanings) and E_CSM_RATE_MISSING [chip]

- Where: live/src/lang/mmlisp2ir.js:318-331, :816-829
- Rule: —
- Exception: fm3 and csm do not coexist in 1 song. An fm3 / fm3-csm beside fm3-1..4 takes no notes. CSM + operators needs a rate track.
- Evidence: language.md 2228-2231, 2292-2305. CH3 has 1 mode, and the channel's F-number is op4's (mmlisp2ir.js:816-818).
- Proposal: Keep. One code has 3 meanings, so decide whether to split the code when moving to parts.

### lang-forms 38 — The CSM rate source is one per song (E_CSM_RATE_SOURCE_CONFLICT), and the meaning of a rest changes with it [unclear]

- Where: live/src/lang/mmlisp2ir.js:604-613, live/src/lang/compile/track.js:753-762
- Rule: For a song-wide value the later write wins (:tempo, :lfo-rate).
- Exception: An inline :csm-rate and a rate track are a mutually exclusive error. A rest on fm3-csm stops the buzzer only when there is an inline rate (hasInlineCsmRate).
- Evidence: language.md 2262-2281. language-open.md rules that both forms stay, but does not write about the exclusion or the rest.
- Proposal: Confirm whether Timer A's rate can be one "song word" (later wins, a rest's meaning is constant). Checking in driver.md the reason the exclusion is needed (the driver's handling of CSM_RATE) decides it.
- Check: Confirmed by probe (a rest with an inline rate is CSM_RATE run:false; without one it is REST only). language.md 2262-2281 and 2299-2302 write "exactly one source per score" and the rest's meaning as design, but do not write the reason for the exclusion.

### lang-forms 39 — def-se's channel list and forbidden-word list are copies [copy]

- Where: live/src/lang/compile/defs.js:516-528, live/src/lang/mmlisp2ir.js:751-764
- Rule: Channels are the target's table, and song words are SONG_TARGETS (keywords.js:102).
- Exception: SE_CHANNELS is md's channel names hard-coded (without CH3). SE_FORBIDDEN_TARGETS writes SONG_TARGETS's 8 + LFO_SYNC once more, with keyword names.
- Evidence: Code (the contents of the 2 sets were compared). The restriction itself (no CH3, no writing song values) is ruled and is driver load: language-open.md "No def-se on CH3", language.md 1458-1469, driver.md §2.5.
- Proposal: Keep the restriction. Derive the lists from the target's channel table (minus fm3's voices) and SONG_TARGETS + keywordOf.
- Check: Confirmed at defs.js:517-527. SE_FORBIDDEN_TARGETS is SONG_TARGETS's 8 + LFO_SYNC.

### lang-forms 40 — A CH3 def-se example remains under "Not on CH3" in language.md §9.3 [history]

- Where: docs/language.md:1471-1484
- Rule: A def-se cannot be placed on CH3 (E_SE_PART).
- Exception: The example in the same bullet shows (def-se chord (fm3 kit) (fm3-1 …)) and (def-se buzz (fm3-csm …)). Compiling it is an error.
- Evidence: Probe: `(def-se ch (fm3 init-fm) (fm3-1 c))` gives E_SE_PART ×3.
- Proposal: Delete the example (docs are the present only). Also confirm that check:cheatsheet and check:reference do not look at this example.
- Check: Still there at language.md 1471-1484, and compiling it gives E_SE_PART. After the refusals one more, "def-se ch has no parts", is emitted.

### lang-forms 41 — A def-se part can place :tempo but cannot sweep it [driver-load]

- Where: live/src/lang/mmlisp2ir.js:756-760
- Rule: A sound effect's tempo is its own and fixed (the :tempo head).
- Exception: `:tempo 90` inside a part passes (TEMPO_SET), and only a curve is E_SE_PART.
- Evidence: language.md 1493-1496 "A part may set it again, but not sweep it — a :tempo curve drives the song's clock". By probe `:tempo 90` has no diagnostic.
- Proposal: Checking whether, in the driver, a sound effect's TEMPO_SET affects only its own clock while a SWEEP moves the song's clock (driver.md §2.5, mmlispseq.c) decides it. If so, keep it as driver load. If not, move to "the head's :tempo only".
- Check: Decided: driver.md §2.5 (164-166, 453) and mmlispseq.c:2534 — a sound effect part's TEMPO_SET sets its own increment, and the tempo sweep is the song's one. language.md 1493-1496 writes the same reason. Keep.

### lang-forms 42 — A def-se track does not go through some of the checks a song track goes through [unbuilt]

- Where: live/src/lang/mmlisp2ir.js:730-771 (its pairs: :626-647, :779-780)
- Rule: "A part is compiled like any track" (language.md 1485).
- Exception: A sound effect's track does not go through applyMods (def-mod), checkPartNotes (the part's note rules) or warnSongWrites. It does go through expandTrackDelays and validateTrack.
- Evidence: Code. Not applying def-mod may be intended (a sound effect is not the song's), but nowhere is there a reason for checkPartNotes being missing.
- Proposal: Run checkPartNotes on sound effects too. Write in one sentence in language.md §9.4 that def-mod is not applied.
- Check: Confirmed in mmlisp2ir.js: checkPartNotes and applyMods loop over trackOrder (the song's tracks) only. convertCountedJumps, W_BREAK_OUTSIDE_LOOP, validateTrack and expandTrackDelays run on sound effects too.

### lang-forms 43 — Writing a driver-machine-only thing on a VGM machine has 3 different answers [unclear]

- Where: live/src/lang/mmlisp2ir.js:353-358 (:pcm-voices warns and ignores), :380-384 (def-se is an error), live/src/lang/compile/track.js:1174 ((trig) says nothing)
- Rule: What a machine does not have is said by targetDiag.
- Exception: The same kind of fact has three: a warning, an error and silence.
- Evidence: mmlisp2ir.js:349-350 "The line between a warning and an error is docs/roadmap.md's pc88 item" (states that the line is undecided).
- Proposal: Decide one rule in the roadmap's pc88 item (for example "what does not sound is an error; a setting is ignored and said").
- Check: The 3 answers confirmed by probe. The "docs/roadmap.md's pc88 item" that mmlisp2ir.js:349-350 points to does not exist (roadmap.md does not contain the word pc88) — the line is written nowhere.

### lang-forms 44 — The opening-tempo lookahead is a second reader of :tempo [convenience]

- Where: live/src/lang/mmlisp2ir.js:184-218 (the body's: track.js:474-520, the song's map: ir/timing.js songTempo)
- Rule: The tempo is read by songTempo (at each tick that plays).
- Exception: It scans the run of `:key value` at the head of each form with a grammar of its own (skips voice names, only a number literal or a curve's :from), and when it misses, a 2nd pass corrects it.
- Evidence: The comments at mmlisp2ir.js:81-97, :216-218. If the lookahead hits, the 2nd compile is not needed. CLAUDE.md does not ask for micro-optimizing the JS toolchain.
- Proposal: Drop the lookahead, and have the opening tempo too enter the 2nd pass from songTempo's result. A song whose opening is not 120 always compiles twice (in exchange for speed). Needs confirming.

### lang-forms 45 — Snippet expansion's depth of 16 stands in for self-reference detection [convenience]

- Where: live/src/lang/compile/expand.js:58-64
- Rule: A def cannot refer to itself.
- Exception: It does not look for a cycle, and gives E_DEF_RECURSION at depth 17. It refuses a legitimate 17-level nesting too.
- Evidence: The message "nested more than 16 deep (a def that refers to itself?)".
- Proposal: Detect the cycle itself with a stack of the names being expanded. The depth limit becomes unnecessary.
- Check: Addition: a def that refers to itself twice (`(def rr c rr rr)`) expands 2^16 times before stopping (measured 610 ms). With 3 references it is 3^16 and in effect hangs. Detecting the cycle is not just tidying but also a bug fix.

### lang-forms 46 — `(name)` also passes as a call of a def with no arguments [unclear]

- Where: live/src/lang/compile/expand.js:93-96
- Rule: A def is written as a bare name, and with arguments as (name arg…) (language.md §9, §9.1).
- Exception: A 1-element list `(riff)` expands the same as a bare `riff` (2 spellings).
- Evidence: Code. No description of this spelling was found in language.md §9.1.
- Proposal: Grepping for `(name)` in the scores, snippets and importer output decides it. If there is none, delete the branch.
- Check: Confirmed that `(riff)` and `riff` expand the same. language.md §9.1 writes only `(name arg…)`. The uses were not grepped.

### lang-forms 47 — A let / for name cannot shadow a def (E_LET_SHADOWS_DEF) [convenience]

- Where: live/src/lang/compile/expand.js:114-132
- Rule: For bindings the inner shadows the outer (arguments shadow: language.md §9.1).
- Exception: A let / for binding with the same name as a def is an error.
- Evidence: Expansion is a textual substitution before evaluation, so to shadow, the expander would need to track scope (for arguments substituteParams already tracks it).
- Proposal: Keep. To move to the rule, put the same scope tracking as substituteParams into expandNode so that it can shadow.

### lang-forms 48 — W_SHUFFLE_SQUEEZED's borrowing [driver-load]

- Where: live/src/lang/compile/notes.js:838-864
- Rule: The length after the warp sounds as it is.
- Exception: A note squeezed to 0 or less keeps 1 tick, borrowing it from the following items and paying it back (shuffleDebt).
- Evidence: Comment "a 0 would be a hold, §17". A length of 0 means hold in the stream.
- Proposal: Keep.

### lang-forms 49 — The :mode macro's retargeting to SSG_MIX lives in track.js [chip]

- Where: live/src/lang/compile/track.js:1351-1354
- Rule: A macro's target is decided from macroKeyword and the part's table.
- Exception: It looks at `part.modes.tone[0] === "SSG_MIX"` and retargets NOISE_MODE to SSG_MIX, and refuses SSG_MIX given directly.
- Evidence: Comment "on a part whose modes are its mixer's (the SSG's)". The fact is the chip; where it lives is outside the model.
- Proposal: Have the part return "the :mode macro's target" (parts.js). track.js only looks it up.
- Check: Confirmed in the code (track.js:1351-1354). The probe got pc88's channel name wrong, so it was not confirmed by running.

### lang-forms M1 — Some forms say a missing value or argument and some stay silent [unbuilt]

- Where: live/src/lang/compile/track.js:175 (a trailing keyword), :1418 ((macro :vel)), :1438 ((param-set … :tl2)), :1306 ((glide c 8 9 9))
- Rule: A form checks its number of arguments (E_GO_ARITY, E_BREAK_ARITY, E_TRIG_ARITY, the taps' "needs a value after").
- Exception: A `:vel` / `:len` at the end of the body (no value), `(macro :vel)`, the tail of `(param-set :tl1 10 :tl2)`, and the extras of `(glide c 8 9 9)` are dropped with no diagnostic.
- Evidence: Probes: `(fm1 c :vel)`, `(fm1 :len)`, `(fm1 (macro :vel) c)`, `(fm1 (param-set :tl1 10 :tl2) c)`, `(fm1 c (glide c 8 9 9) d)` all have no diagnostic.
- Proposal: Build the missing half: a keyword with no value and leftover arguments are said (for the keyword in one place, the else at track.js:175).

### lang-forms M3 — A ~ with no partner is warned about and dropped (W_TIE_NOTHING) [convenience]

- Where: live/src/lang/compile/track.js:734-742, :771-773, :1619-1624, live/src/lang/mmlisp2ir.js:584
- Rule: A flow form with no partner is an error (E_JUMP_UNRESOLVED).
- Exception: A ~ with no note before it, and a ~ before a rest or the end of the track, are dropped with a warning, and the next note retriggers. The same "warn and drop" as W_BREAK_OUTSIDE_LOOP.
- Evidence: language.md 204-206 states it as the current spec. Probe: `c _ (echo 1 :vel+ -1) ~ d` gives W_TIE_NOTHING.
- Proposal: Decide it together with the (break) matter: make one answer for a form with no partner (an error, or warn and drop).

### lang-forms M4 — A duplicate label is allowed only "after a counted go has closed it" [convenience]

- Where: live/src/lang/compile/layers.js:441-463 (MARKER turned into LOOP_BEGIN), :491-503
- Rule: A label is one per track (E_MARKER_DUP).
- Exception: `#a c (go a 2) #a e (go a 2)` passes as 2 loops. A label an uncounted go points to, and a label nothing closes, are a duplicate error.
- Evidence: language.md 2126-2132 (with its reason: so that a section or a def with arguments can be written twice).
- Proposal: Keep. If (x N) moves to "label + counted go" this rule becomes the foundation, so write it into the ruling as the rule "a counted go closes its label", not as an exception.

### lang-forms M5 — There are 4 spellings of no shuffle [convenience]

- Where: live/src/lang/compile/track.js:324, :339, :341
- Rule: What turns a feature off is none.
- Exception: `:shuffle none`, `:shuffle 0`, `:shuffle 50` and a vector of equal weights all become straight. 0 is outside the range 1..99 and yet reads as none.
- Evidence: language.md 502-503, 518 ("`:shuffle 0` reads as `none`").
- Proposal: Stop making 0 another spelling of none (E_SHUFFLE_INVALID as out of range). 50 and equal weights are the result of their values, so keep them. The behavior changes, so it needs confirming.

## lang-values

**Model.** Values have a real model: mmlisp-eval.js evaluates a node to one of four kinds — number, vector (JS array), signal (a curve spec kept symbolic; scalar arithmetic folds affinely, signal⊕signal is sampled to steps), Runtime (a `$` chain of PARAM_SET/FROM_VAL/ADD/MUL with the written parameter as accumulator) — and each position says which kinds it takes (ctx.vectors / draws / at / macro / resolveSlot). Around it the model thins: curves are a name list plus a 170-line switch of params (no curve table; the name sets and clamps are repeated in the sampler), a macro spec is a second representation of the same curve/steps/stages (typed, with its own value mapper), and def-wave has a second small evaluator of its own (waveExpr). Defs have no shared model: def / def-fm / def-pcm / def-wave / def-se / def-val are six hand-written readers in collectDefs with differing name checks, value readers (evaluated / raw token / wave expression), duplicate handling and 'extends'. voice-hoist is a driver-load pass on the IR, gated by target.driver at its one call site and then naming md's FM heads a second time.

**Not read.** Read in full: mmlisp-eval.js, compile/curves.js, macros.js, defs.js, voices.js, imports.js, voice-hoist.js, ir/curves.js; language-open.md whole; live-app.md's 'Decided against', 'Left as they are' and the survey handoff; language.md §7.1–7.2, §8, §9 (head, voices, §9.2), parts of §7.0, §11, §11.1. Not read: language.md §7.3–7.6, §9.1, §9.3–9.5, §10 beyond the grep hits, §16 (PCM keys, :fx) and §19; docs/cheatsheet.md, ir.md, mmb.md, opcodes.md, driver.md (only grep hits on the hoist) — so the source of the 255-step limit, the 16 slots and the macro `+` restriction is taken from code messages and language.md, not from the format docs; driver-decisions.md, pcm.md, targets.md only grepped/not opened (no finding here proposes a PCM or target change). Not read: compile/expand.js beyond lines 40-135, params.js beyond 60-135, per-note.js, taps.js, length.js (parseRangeToken, resolveCurveHold, rejectNoteName), keywords.js beyond grep, ir/ranges.js (waveCombine, clampForTarget), mmlisp2ir.js beyond the hoist call site and the E_SAMPLE_RANGE grep (the sample range points' diagnostics are not surveyed), drv/68k/mmlispseq.c, export-mmb.js's curve sampling (only the grep line). Not checked by running: whether the IR player actually plays an inline stochastic sweep, a negative PARAM_MUL or more than 16 slots; whether any caller sets `cutTail`'s behaviour beyond the grep (none found). E_MACRO_TARGET (track.js:1358-1366), E_SAMPLE_RANGE and W_MMB_* were located but not analysed.

### lang-values 1 — voice-hoist: any lone operator write counts as a voice and cuts the note before it [unclear]

- Where: live/src/lang/voice-hoist.js:51-55,182 (isVoice = PARAM_SET on any VOICE_TARGET)
- Rule: A voice change (a def-fm's ~36 writes) is sent ahead of its note; a note lasts its gate.
- Exception: One inline `:tl1 20` (or :alg, :ar1 …) between two notes triggers the pass: probe `(fm1 :len 4 v c c :tl1 20 c)` gives NOTE_ON len 88, REST 1, PARAM_SET FM_TL1 @185, REST 7 — the previous note is cut 8 ticks for one register write. The file's own comment says 'A voice: what a def-fm compiles to. Its presence is what moves a gap' and language.md §9 speaks only of a voice.
- Evidence: Probe run on HEAD; language.md §9 'On the Mega Drive, a voice change is sent ahead of its note' (voice = ~36 writes); voice-hoist.js header. Whether a single write was meant to cut a note is not said anywhere. Settled by: the owner, or driver.md/onset-timing on what one write costs on the wire.
- Proposal: Decide which: (a) the rule is 'a def-fm burst moves' — key the pass on the burst (the compiler already tags it `_voiceSet`, voices.js:44) so a lone word stays at its note; or (b) the rule is 'any FM register write before a note moves' — then say so in language.md §9. (a) is the documented rule.
- Check: Confirmed on HEAD: `(fm1 :len 4 c c :tl1 20 c)` on md gives NOTE_ON 88, REST 1, PARAM_SET FM_TL1 @185, REST 7. `:ams 2` alone does the same. Sharper edges: only a PARAM_SET triggers it — a lone `:tl1+ 2`, `:tl1 $d` or `:tl1 (linear …)` leaves the note whole, as do a lone `:vel1` and `:vel`/`:pan`. So the trigger is 'a plain number on an OPN voice register', which no doc states (language.md:1276-1308 speaks of a voice only). The same score on x68k is untouched.

### lang-values 2 — voice-hoist names md's FM heads; the gate is already target.driver [driver-load]

- Where: live/src/lang/voice-hoist.js:47 (FM_CHANNELS = targetProfile('md').headsOfKind('fm'));  call site live/src/lang/mmlisp2ir.js:802
- Rule: The pass runs where a driver has a wire (target.driver).
- Exception: The pass states the same fact a second time as the literal 'md'. Today only md has driver:'mmlispdrv' (every other target driver:null), so fm1–fm8 on x68k, fm1–6 on pc88, fm1–9 on msx are never hoisted: a voice is written at its note there (language.md §9 'Every other target is a VGM one, with no wire'). A second driver target would pass the gate and move nothing.
- Evidence: voice-hoist.js:45-47 comment 'It is the driver's (its wire)'; mmlisp2ir.js:797-803; machine/targets/*.js driver fields; language.md §9.
- Proposal: Keep the pass; one owner for the gate: pass the compile's target in (hoistVoiceChanges(tracks,{fmHeads: target.headsOfKind('fm')})) and drop the 'md' literal and the targetProfile import from lang/.
- Check: Meets a standing ruling: .claude/memory/targets.md:17 'The voice hoist is the driver's alone (target.driver)'. One detail is off: FM_CHANNELS is a set of head names, so a second driver target would have its fm1–fm6 moved (same names) and fm7/fm8 not — not 'move nothing'. VOICE_TARGETS (voice-hoist.js:51-55) is OPN-only as well, so the pass names md twice.

### lang-values 3 — The hoist is the md target's, not the driver export's: every reader of an md IR gets the moved stream unless it opts out [driver-load]

- Where: live/src/lang/mmlisp2ir.js:802;  opt-outs: midi/midi-plan.js:65, editor/edit-tools.js:275, tools/scripts/check-snapshot.mjs:76, check-export-midi/gm-output/midi-out
- Rule: A score compiles to one IR.
- Exception: On md the IR has notes cut ~2 PAL frames short and rests split before a voice change (preview, WAV, VGM export and MMB all play it — by design so preview ≡ driver); MIDI plan, the note analysis and the snapshot gate compile with voiceHoist:false, so there are two md IRs. check:snapshot's baseline is the un-hoisted one; only drv/tools/voice-hoist-gate.mjs holds the moved one.
- Evidence: language.md §9 ('The editor plays the same moved stream as the driver'); driver.md §4/§14; export-midi.js:25-26 comment.
- Proposal: Keep. Note for the owner only: the VGM export of an md score carries the cut though a VGM has no wire — consistent with 'preview ≡ driver', but it is the one place the exception reaches past the driver.
- Check: Opt-outs confirmed by grep (midi-plan.js:65, edit-tools.js:275, check-snapshot.mjs:76, the MIDI checks). Decided: targets.md:17, language.md:1307. I did not re-verify that the VGM export of an md score carries the cut.

### lang-values 4 — What a voice is: three lists [copy]

- Where: live/src/lang/voice-hoist.js:51-55 (VOICE_TARGETS);  live/src/driver/mmb-voices.js:20-34 (CORE_TARGETS / VOICE_TARGETS);  live/src/lang/compile/voices.js:256-260 (VOICE_KEYS from ir/fm-words.js)
- Rule: A voice's words come from the FM word table (ir/fm-words.js).
- Exception: voice-hoist and mmb-voices each spell the OPN families by hand (identical sets: ALG FB AMS? — hoist has AMS/FMS, mmb-voices has not); voices.js derives from the table.
- Evidence: The three definitions; live-app.md 'The FM words are the one table'.
- Proposal: One owner at ir/fm-words.js: export the voice-word set (and the OPN-register subset the MMB VOICE_TABLE carries); both passes import it.

### lang-values 5 — voice-hoist MOVE_TARGETS: the channel's own words listed by hand [copy]

- Where: live/src/lang/voice-hoist.js:63-64
- Rule: A word is the channel's or the song's (parts.js songWords).
- Exception: VEL VOL PAN NOTE_PITCH NOTE_SEMI SNAP FM_VEL1-4 are listed here as 'the channel's own', a fifth place a word's facts live (language.md §9 lists :vel :vol :pan :pitch only — :semi and :snap move too).
- Evidence: voice-hoist.js:56-64; live-app.md 'A word's facts are in four places'.
- Proposal: Fold into the word table planned in step 3 (a 'moves with a voice' column, or derive: the part's words minus songWords).
- Check: language.md:1281 lists :vel :vol :pan :pitch; the code also moves :semi, :snap and FM_VEL1-4.

### lang-values 6 — voice-hoist: where nothing moves [driver-load]

- Where: live/src/lang/voice-hoist.js:179-181,199-267 (se parts, UNSAFE_TRACK_CMDS, legato, loop edge / marker / jump, first voice, rest < 2 ticks, gate 0, a non-SET write on a voice target)
- Rule: A voice moves into the silence before its note.
- Exception: Eight silent fall-backs to 'written at the note' (counted in stats.stayed, no diagnostic); an FM3 op / CSM command anywhere skips the whole track.
- Evidence: voice-hoist.js header lines 29-34; language.md §9 last paragraph lists them; drv/tools/voice-hoist-gate.mjs.
- Proposal: Keep (each is 'the wire is not lightened here', no rule for the composer beyond the documented list). `cutTail` (line 167, 268-277) has no caller that sets it: propose removing the option or saying who uses it.
- Check: The cutTail proposal meets a recorded ruling: .claude/memory/driver-decisions.md:69-70 'The hoist windows stay fixed (rest 4 frames, cut 2) … the tail cut is built but off (no audible difference)'. No caller sets it (grep: voice-hoist.js only). Raise it as 'built but off, by ruling', not as an unknown option.

### lang-values 7 — Driver-shape limits of a `$` expression are compile errors on every target [driver-load]

- Where: live/src/lang/mmlisp-eval.js:275-346 (E_EVAL_NOT_LOWERABLE: negative × const, × $slot on i16, − $slot, ÷ $slot, two runtime sub-expressions, unary −)
- Rule: An expression is accepted in every value position (§7.1).
- Exception: A `$` expression must fit the driver's accumulator chain (no SUB_VAL, unsigned 8.8 MUL, no temporary). Probe: `(def-score :target pc88)… :tl1 (* -2 $d)` is the same error though pc88 has no driver.
- Evidence: language.md §7.1.2 'the honest list'; language-open.md 'The driver gains no evaluator, only readers and flags' (decided — not re-proposed). The all-targets part meets the 2026-12-02/03 ruling 'a limit that is the stream's is the MMB export's error, not the compiler's' only by analogy: here the IR itself is the opcode chain, so the preview has no other form to play.
- Proposal: Keep. If the owner wants the 12-03 ruling applied uniformly, the missing half is a preview-side evaluator of the chain's superset — not proposed.
- Check: Probe confirms the same E_EVAL_NOT_LOWERABLE under :target pc88.

### lang-values 8 — language.md names TEMPO_SCALE as an i16 target; the code says SNAP [copy ✗]

- Where: docs/language.md:955 vs live/src/lang/compile/params.js:89 (i16: NOTE_PITCH || SNAP)
- Rule: × $slot is refused on i16 targets.
- Exception: Doc and code list different targets; TEMPO_SCALE does not occur in live/src/lang.
- Evidence: grep TEMPO_SCALE live/src/lang → none.
- Proposal: Fix the doc line to NOTE_PITCH / SNAP (or derive i16 from ir/ranges.js so neither lists it).
- Check: The mismatch holds, the purpose does not. TEMPO_SCALE is not a leftover: it is a reserved i16 target of the format (docs/mmb.md:194, docs/opcodes.md:344 and 415, live/src/driver/mmb.js:246-249 WIDE_TARGET_IDS). language.md:955 copied that list without SNAP. The i16 set is written twice (mmb.js and params.js:89); the proposal to derive it from one place stands.

### lang-values 9 — W_EVAL_CHAIN_LONG [driver-load]

- Where: live/src/lang/compile/params.js:99-102
- Rule: A `$` expression lowers to its chain.
- Exception: More than 6 writes warns; nothing changes.
- Evidence: language.md §7.1.2 'each op writes the register … a later batched flush collapses them'. The number 6 has no stated measure.
- Proposal: Either tie it to a measured wire cost or drop it (a warning that asks nothing of the composer is advice). Owner's call.
- Check: language.md:955-957 says '~6' with no measure, as claimed.

### lang-values 10 — Signal ⊕ signal: five unbuilt cases [unbuilt]

- Where: live/src/lang/mmlisp-eval.js:135-209 (E_EVAL_SIGNAL_SHAPE step-vector operand 'not supported yet' :137;  E_EVAL_NOT_LOWERABLE tick :len :143;  E_EVAL_SIGNAL_HOLD :wait :149;  E_EVAL_SIGNAL_STEP tick :step 'not lowered yet' :172;  E_EVAL_SIGNAL_SHAPE loop × one-shot :180)
- Rule: A curve is a value; arithmetic composes with it (§7.1.1, §11.1).
- Exception: Two curves combine only with frame :len on both, a frame :step, no :wait, same loop kind, no step-vector operand, and only in a macro.
- Evidence: The messages say 'not supported yet' / 'not lowered yet'; language.md §7.1.1 '(Loop⊕one-shot … is a later relaxation.)'. Tick lengths need the tempo (the compiler has it per tick: ir/timing.js tempoMap).
- Proposal: Build the missing half or accept as is — but as one statement: 'two curves combine where both can be sampled on the macro's step'. Steps ⊕ curve and loop × one-shot (hold the one-shot's last value, as the non-loop branch already does at :199-205) need no driver change: the result is a baked step vector.
- Check: One case is misdescribed. A written vector with a curve — `(+ (sin 0..10 :len 8f) [1 2 3])` — never reaches mmlisp-eval.js:137; it is E_EVAL_TYPE 'a vector holds numbers, not a curve' from applyElementwise (:511). Line 137 is hit when a third curve meets an already combined pair: `(+ a b c)` of three curves is E_EVAL_SIGNAL_SHAPE 'step-vector operands … not supported yet' (probe). The other four probes match.

### lang-values 11 — Combined loop period over 255 steps [copy]

- Where: live/src/lang/mmlisp-eval.js:190-192 (E_EVAL_SIGNAL_LEN)
- Rule: Two looping curves combine over the lcm of their periods.
- Exception: lcm > 255 is a compile error on every target.
- Evidence: No comment gives the source of 255; presumably the MMB macro table's step-count byte. If so it meets language-open.md 'A count past 255 is the MMB export's error, not the compiler's' (the preview and the other machines play any length). Settled by: mmb.md's macro table entry and whether ir-player caps steps.
- Proposal: If 255 is the MMB byte: move it to export-mmb (same ruling as the loop count).
- Check: Settled: 255 is the MMB macro's step count, and the exporter already says it — live/src/driver/export-mmb.js:573 and :675 'over the 255 a macro holds'. The compiler holds it for the loop case only: two one-shot curves combined to 600 steps compile clean (probe). So it is a second place for the stream's limit and meets the 2026-12-02/03 ruling in language-open.md.

### lang-values 12 — Scalar builtins refuse a curve [unbuilt]

- Where: live/src/lang/mmlisp-eval.js:398-411 (E_EVAL_SIGNAL_NONAFFINE for min max abs round floor mod), :240 (scalar ÷ signal)
- Rule: Arithmetic composes with a curve.
- Exception: Only `+ - * /`-affine does; `(abs (sin …))` in a macro is an error though signal⊕signal already bakes to steps.
- Evidence: Probe `(macro :pitch (abs (sin :from -10 :to 10 :len 8f)))` → E_EVAL_SIGNAL_NONAFFINE; the materializer at :170 exists.
- Proposal: Fold into the same rule as signal⊕signal: a non-affine builtin on a curve samples it to steps (macro positions), with the same limits.
- Check: language.md:906 states the refusal as the rule. It is the macro and sweep positions' only: `:vel (abs (sin -10..10 :len 1))` compiles clean, because a note's word samples the curve to a number first.

### lang-values 13 — `min` / `max` of one vector reduce; every other builtin goes element by element [convenience]

- Where: live/src/lang/mmlisp-eval.js:846-849
- Rule: A builtin over a vector is elementwise (§7.1).
- Exception: `(max chord)` with exactly one vector argument is its greatest element; with two arguments it is elementwise.
- Evidence: language.md §7.1 'but min and max of one vector alone are its least and greatest element'. Same word, two meanings by argument count.
- Proposal: Owner's call: keep (documented), or give the reduction its own word so `min`/`max` have one rule. Not a removal without a say.

### lang-values 14 — `hz` takes no vector [unbuilt]

- Where: live/src/lang/mmlisp-eval.js:453-460 (a `raw` builtin → scalarsOnly)
- Rule: A builtin over a vector is elementwise.
- Exception: `(hz v)` is E_EVAL_TYPE because hz reads its operand unevaluated to accept a note name.
- Evidence: Probe → 'E_EVAL_TYPE (hz …) takes a number, not a vector'; language.md §7.1 'nor does hz'.
- Proposal: Fold: note-name operand first, else evaluate and go through the normal apply path so vectors work as for `abs`.
- Check: The same `raw` path makes `(midi n)` refuse a let name or any expression: E_EVAL_OPERAND 'takes a note name … not n' (probe).

### lang-values 15 — A macro's `(* number $slot)` is refused though a number is a macro value [unclear]

- Where: live/src/lang/mmlisp-eval.js:312-319;  macros.js:526-527 (a scalar is `[#sus N]`)
- Rule: A scaled macro is `(* signal $slot)`; a number in a macro is a constant, held signal.
- Exception: `(macro :tl1 (* 40 $d))` is E_EVAL_TYPE 'needs a signal operand'.
- Evidence: language.md §10 'The operand must be a signal — (* 2 $depth) is E_EVAL_TYPE'. No reason given; the scale mechanism (steps + scale) would carry a one-step table. Settled by the owner (was it to steer people to :tl1 (* 40 $d) inline?).
- Proposal: Fold into the rule 'a number is a one-step signal', or keep and say why in the doc.
- Check: language.md:815-817 states it without a reason.

### lang-values 16 — Scaled macro: no further arithmetic; depth is the slot's low byte [driver-load]

- Where: live/src/lang/mmlisp-eval.js:112-114;  live/src/ir/curves.js:417-425
- Rule: `* $slot` is ×slot/256 (PARAM_MUL: 256 = ×1).
- Exception: As a macro's depth the slot is & 0xff — 256 is ×0, not ×1 — and `(+ (* sig $d) 10)` is not lowerable.
- Evidence: ir/curves.js:417 'as mmlispseq.c scale_macro_sample does'; language-open.md 'Macro-curve $slot params stay baked on MMB … reopen as an offset slot on the scaled-macro mechanism' (decided). language.md:945 says the depth slot 'reads the /256 too', which hides the 256→0 difference.
- Proposal: Keep (decided). Fix language.md:945's wording so the low-byte wrap is stated once.
- Check: The doc does state the wrap once: language.md:806 'The slot is a 0..255 depth (its low byte; 255 ≈ full, 0 = off)'. Only the cross-reference at :945 and the '256 = ×1' example at :1128 sit beside it without the caveat.

### lang-values 17 — An undefined `$name` is caught only on an inline word [unbuilt]

- Where: live/src/lang/compile/params.js:66-79 (resolveValRef → E_VAL_UNDEFINED) vs macros.js:514, curves.js:176,247-248 (resolveSlot: raw.slice(1), no check)
- Rule: An undefined `$name` raises E_VAL_UNDEFINED (§8).
- Exception: Probes compile clean: `(macro :tl1 (* (sin …) $nope))`, `(macro :tl1 (sin :from 0 :to $nope :len 8f))`, `:tl1 (linear :from 0 :to $nope :len 4)`. macros.js:511 comment: 'an unknown one degrades the scaled macro to a plain one at export'.
- Evidence: Probes on HEAD.
- Proposal: One owner: every `$` goes through resolveValRef (pass `vals` into parseCurveSpec / parseMacroSpec's ctx).
- Check: All three probes compile clean; inline `:tl1 $nope` is E_VAL_UNDEFINED. `(* sig $time)` as a macro depth also compiles clean.

### lang-values 18 — Stochastic curves inline: E_CURVE_MACRO_ONLY at compile, on every target [driver-load]

- Where: live/src/lang/compile/macros.js:540-566
- Rule: A curve on a word written inline is a sweep (§5.1).
- Exception: pink / perlin / brown inline are an error because the driver's sweep carries a curve id and no random source. Probe: the same error under `:target pc88`.
- Evidence: language.md §11 'The stochastic curves do not sweep inline'; opcodes.md §8.1 cited in the comment. Meets the 2026-12-03 ruling in language-open.md: 'A curve the driver has not is said at export (W_MMB_CURVE_LOWERED), not at compile … the driver gains no shapes'.
- Proposal: Apply that ruling here too: the preview plays it (the comment says so), the MMB export says it — or have the exporter lower an inline stochastic sweep to the baked table a macro uses. Owner's call; flagged as meeting the ruling.
- Check: Same error on md and pc88 (probe). language.md:1827-1834 gives the driver reason; it meets the 'said at export' ruling as stated.

### lang-values 19 — `noise` is the one curve that is also a number [convenience]

- Where: live/src/lang/mmlisp-eval.js:378 (isDraw), 86-87, 403-404, 481, 509, 765, 822, 898
- Rule: A curve is movement; a number is a number.
- Exception: Where a number goes, `(noise a..b)` is one draw; pink/perlin/brown there are E_EVAL_TYPE. Nine call sites test isDraw.
- Evidence: language.md §11.1 'A draw'; language-open.md 'Randomness is chosen, not rolled each play' and 'Draw streams are per track' (decided — draws stay).
- Proposal: Keep the draw. Tidy only: the nine `isDraw … drawNoise` sites are one rule ('a position that takes a number draws') — one coercion at evalValue's exit instead of per builtin.

### lang-values 20 — An inline sweep's :wait is ignored with a warning [unbuilt]

- Where: live/src/lang/compile/macros.js:568-587 (W_SWEEP_WAIT)
- Rule: `:wait` delays a curve (§11 common params).
- Exception: On an inline sweep it does nothing.
- Evidence: Comment: 'both players start it there whatever its :wait says'. A length :wait is the sweep emitted that many ticks later — compile-time only.
- Proposal: Build the length case in the compiler (emit at tick + wait), and make `:wait key-off` there an error — or make the whole thing an error. A warning that drops the word is the worst of the three.
- Check: Documented as designed at language.md:1883-1886 ('an inline sweep starts where it is written'), with no reason why it could not be emitted later.

### lang-values 21 — A value that does not read: warning-and-default in four places, error elsewhere [history]

- Where: live/src/lang/compile/curves.js:307-312 (W_CURVE_PARAM_INVALID), 480-483 and macros.js:403-407 (W_WAIT_INVALID, 'waits 1 tick'), macros.js:269-273 (W_MACRO_STEP_INVALID, default 1f), defs.js:134-142 (W_SAMPLE_KEY_INVALID)
- Rule: A value a position cannot read is an error (E_CURVE_HOLD, E_CURVE_MODE, E_CURVE_STRAY_VALUE, E_DEFVAL_OPTION, E_VOICE_VALUE, E_SAMPLE_FX_PARAM …).
- Exception: These four drop the value, keep a default and warn.
- Evidence: curves.js:305 'A value that does not read is dropped, as before — but said'.
- Proposal: Fold into the rule: all four become errors.
- Check: All four are documented behaviour (language.md:1698, 1734, 1885-1886, 1916, 2409), none with a reason. More cases of the same warning, by probe: `:to top` (unbound name), `:phase $d` (a slot on a key that takes none), `:seed 1.5`, `:duty 0.3`. In each the param is dropped — a dropped `:from` turns the curve into 'from the current value'.

### lang-values 22 — Curve param ranges and name sets are written twice and disagree [copy]

- Where: live/src/lang/compile/curves.js:10,60-70,250-283,486-586 vs live/src/ir/curves.js:142-152,185,188-233,396-399;  macros.js:546
- Rule: A curve's params and their ranges are one fact.
- Exception: The compiler clamps with W_CURVE_PARAM_CLAMPED, the sampler clamps again with other bounds (:beta ≥0.0001 vs ≥0.1; :lacunarity / :persistence ≥0.0001 vs ≥0.01). LOOP_CURVE_NAMES ×2, the stochastic set ×3 (curves.js:10, macros.js:546, ir/curves.js:185), CURVE_NAMES vs the sampler's switch (an unknown name there is silently linear, ir/curves.js:412). supportsParamKey is coarser than the sampler: `:duty` is accepted on sin/triangle/saw/ramp and `:skew` on square, both no-ops (probes compile clean).
- Evidence: The two files; probes 'duty on sin', 'skew on square'.
- Proposal: One owner at ir/curves.js: a table name → {loop, stochastic, params:{key:{kind,min,max}}, fn}; the compiler's param switch (curves.js:431-596) becomes one loop over it and the sampler stops re-clamping.
- Check: The doc is finer than the code: language.md:1892-1893 gives `:duty` to square only and `:skew` to sin/triangle/saw/ramp.

### lang-values 23 — Curve :seed wraps silently; def-score :seed is range-checked [copy ✗]

- Where: live/src/lang/compile/curves.js:587-594, 704-705 (n >>> 0) vs defs.js:568-575
- Rule: `:seed` takes a u32.
- Exception: `(noise … :seed -1)` and a track's `:seed -1` wrap to 4294967295 unsaid; `(def-score :seed -1)` is E_SCORE_OPTION.
- Evidence: Probes 'curve seed neg' (clean) / 'score seed neg' (error).
- Proposal: One seed reader for the three places.
- Check: A track's `:seed -1` does not wrap: it is E_PARAM_VALUE ':seed takes a whole number 0..4294967295, not -1' (probe). Only the curve's own `:seed -1` wraps unsaid (curves.js:592). Three readers, two agree.

### lang-values 24 — `A..B` is a token: no names or expressions, and not on a PCM range curve [convenience]

- Where: live/src/lang/compile/curves.js:322-370 (E_CURVE_RANGE_MALFORMED ×2, E_CURVE_RANGE_CONFLICT);  mmlisp-eval.js:619 (for's INT_RANGE_RE, integers)
- Rule: Expressions go in every value position.
- Exception: `0..n` is malformed (write :from/:to); a curve whose ends are lengths refuses the range outright under the 'malformed' code; `for`'s range is a third reader, integers only.
- Evidence: language.md §7.1 'Two places are tokens, not values, and stay literal'; language-open.md '`for` binds numbers only (… literal range ends)' (decided for `for`).
- Proposal: Keep the sugar literal (decided). Two tidy points: the PCM-ends refusal can read the two ends as length tokens instead of refusing (unbuilt half), and parseRangeToken / INT_RANGE_RE are two readers of one token.

### lang-values 25 — `:hold` needs a literal :len [unbuilt ✗]

- Where: live/src/lang/compile/curves.js:624-635 (E_CURVE_HOLD)
- Rule: A curve's :len may be a `$slot` (CURVE_DYN_KEYS).
- Exception: Not together with :hold: the hold is baked as a share of :len at compile.
- Evidence: language.md §11 stochastic params table; a slot-fed macro :len bakes on MMB anyway (§8, W_MMB_DYN_BAKED; language-open.md 'Macro-curve $slot params stay baked').
- Proposal: Keep.
- Check: The limit holds (probe: E_CURVE_HOLD). The driver is not what refuses: a slot-fed macro :len bakes on MMB anyway (language.md:1205-1210), and the preview resolves a `$` :len at note-on. The hold is turned into a share of :len at compile (curves.js:624-634, length.js:265), which the note-on path does not redo.

### lang-values 26 — E_CURVE_FROM and the release stage that may leave :from out [driver-load]

- Where: live/src/lang/compile/curves.js:134-139;  mmlisp-eval.js:106-109;  macros.js:375-431 (fromNow, 'nothing may follow it')
- Rule: A curve that is not an inline sweep writes its :from.
- Exception: The stage right after (wait key-off) / #rel may omit it (starts where the level is) — and must then be the whole release.
- Evidence: macros.js:427 'the driver's share steps … (mmb.md §15), which the preview follows'.
- Proposal: Keep. A curve in a def-wave is a third case: `(def-wave w :wave (sin :to 15))` compiles clean with :from 0 (voices.js:171-173, waveCycle default) — fold that one into requireCurveFrom.
- Check: Probes match, including `(def-wave w :wave (sin :to 15))` compiling clean.

### lang-values 27 — Macro `+` / `*`: only :vel, :pitch, :semi [driver-load]

- Where: live/src/lang/compile/macros.js:127-135 (E_MACRO_OP_NO_BASE);  keywords.js:205,210
- Rule: `+` and `*` are arithmetic on what a word holds (2026-12-03).
- Exception: On a macro, `*` is :vel's alone and `+` is :vel / :pitch / :semi's; `(macro :tl1+ …)` is an error though inline `:tl1+` is a live read-modify-write.
- Evidence: language.md §7.0: vel is baked per note at compile, pitch/semi add on the driver each frame; no opcode adds a macro sample to another register's live value. Probably driver-load, but the doc states the list, not the reason. Settled by the owner / opcodes.md.
- Proposal: Keep if driver-shaped, and state the one rule ('a macro adds where the driver sums it: the note's vel at compile, the pitch offset each frame'); OP_BASE_TARGETS / OP_ADD_TARGETS then become a column of the word table.
- Check: Settled by language.md:786-802: vel has a compile-time base and is baked per note-on; `:pitch+` / `:semi+` are summed by the driver each frame with the live offset; no other word has either. The message is inexact: `:tl1+` says '+/* apply only to vel' though pitch and semi take `+`.

### lang-values 28 — A macro value's symbols: five lookups, one of them a chip by name [copy]

- Where: live/src/lang/compile/macros.js:325-335 (tokenValue), :13 (imports machine/chips/sn76489.js NOISE_MODE_MAP)
- Rule: A word's symbols come from the track's part (parts.js :mode symbols).
- Exception: WAVE, the part's modes, NOISE_MODE (the SN76489's map, imported into lang/), PAN_MAP, TARGET_SYMBOLS.SSG_MIX / SSG_ENV are tested one by one.
- Evidence: The if-chain; keywords.js:184-190 already has TARGET_SYMBOLS with PAN in it.
- Proposal: One owner: `symbolsOf(part, target)`; NOISE_MODE moves under the part like the other :mode symbols.

### lang-values 29 — A value mapper and a curve-to-steps sampler, each written more than once [copy]

- Where: live/src/lang/compile/curves.js:648-665 (foldCurveValues) vs macros.js:75-97 (mapMacroValues);  mmlisp-eval.js:154-167 vs curves.js:845-852 (macroCurveSteps) vs driver/export-mmb.js:509,656
- Rule: One function per rule.
- Exception: foldCurveValues 'mirrors mapMacroValues exactly' except it keys on fields, not `type`; the loop/one-shot phase formula (period = round(base/step); min(1, i·step/(base−1))) is copied in the evaluator, the vector editor's view and the exporter ('mirroring the export-mmb.js curve sampling').
- Evidence: The comments at curves.js:643-647 and mmlisp-eval.js:117-121 say so.
- Proposal: One owner in ir/curves.js: `curveSteps(spec, stepFrames)` and `mapSpecValues(spec, fn)`; the macro spec drops `type` or the evaluator's spec gains it, so there is one shape.
- Check: I did not re-read export-mmb.js:509 and :656 line by line; its sampling sits around :573-675.

### lang-values 30 — def-wave has an evaluator of its own [history]

- Where: live/src/lang/compile/voices.js:147-188 (waveExpr), ir/ranges.js waveCombine
- Rule: Arithmetic is mmlisp-eval's: numbers, vectors elementwise, curves, let names, every builtin.
- Exception: A wave expression is `+ - * /` over def-wave names, curves and number literals only: `(* (sin -8..7) (round 2.4))` is E_WAVE_VALUE (probe); a `[…]` operand is refused; a snippet constant works only because expandNode runs first.
- Evidence: Probe 'wave round builtin'; a wave is a 32/64-number vector and vectors became values on 2026-11-30/12-03 (language-open.md).
- Proposal: Fold the compile-time half into evalNode: a def-wave name is a bound vector, a curve in a wave position is its one cycle; keep only the `$` tree (the IR player's run-time form) as waveExpr's.
- Check: The def has both readers at once: a `[…]` element goes through evalValue (voices.js:117 — `[… (round 2.4)]` compiles), while the expression form refuses `(round 2.4)` and a `[…]` operand (probes).

### lang-values 31 — A written :wave step out of range is an error; a computed one is clamped; an FM value is clamped unsaid [convenience]

- Where: live/src/lang/compile/voices.js:122-123 (E_WAVE_VALUE) vs :130 (waveSteps rounds and clamps) vs :330 (def-fm: Math.round, no check)
- Rule: A value past a word's range is kept in range (as a register write keeps it).
- Exception: `[… 300 …]` in a def-wave errors; `(+ (sin -128..127) 100)` clamps silently; `(def-fm v :alg 9 :tl1 300)` and inline `:alg 9` are clean (probes); only `:key` outside 0..127 is E_VOICE_VALUE.
- Evidence: voices.js:68-69 comment 'A written step out of range is an error; what an expression computes is rounded and kept in range'.
- Proposal: One rule for all three (clamp, or say) — the owner picks which; today a composer cannot guess which def complains.
- Check: Documented at language.md:3190-3193. There is a fourth behaviour in the same def: `(def-fm v :vel1 2)` is E_VOICE_VALUE. For `:tl1 300` and `:alg 9` I confirmed only that the compile is clean, not where they are clamped.

### lang-values 32 — def-pcm values are raw tokens [unbuilt]

- Where: live/src/lang/compile/defs.js:119-164 (parseSampleDef), 64-77 (:fx params, a number regex)
- Rule: Every number that resolves at compile time takes an expression, a let/def constant (§7.1) — def-fm values do (voices.js:315-317).
- Exception: `:rate (* 2 8000)` → W_SAMPLE_KEY_INVALID 'not a list; the default is kept' (probe); :offset / :frames / :fx numbers likewise; a trailing key with no value is dropped unsaid (`:file "a.wav" :rate` compiles clean) where def-fm says E_VOICE_VALUE and a curve E_CURVE_PARAM_UNKNOWN.
- Evidence: Probes 'def-pcm expr rate', 'def-pcm trailing key'.
- Proposal: Read def-pcm's numbers through readConstNumber and its lengths through the length reader, as def-fm and def-val do; a key without a value is an error.
- Check: Also `:fx [(gain (+ 1 2))]` is E_SAMPLE_FX_PARAM (probe).

### lang-values 33 — Def names: six checks, six strictnesses; duplicates silent [copy ✗]

- Where: live/src/lang/compile/defs.js:255-275 (def-val), 390-400 (def-fm/def-pcm), 418-428 (def-wave), 436-494 (def, parametric def), 588-594 (def-se)
- Rule: A def's name is a symbol that is not a note token, a builtin or a keyword, and names one thing.
- Exception: Probes: `(def-fm :alg 4)` names a voice ':alg' (then E_VOICE_EXTENDS '4'); `(def "x" c)` is accepted; `(def-val let 3)`, `(def-val c 3)`, `(def-se c …)` are clean (no reserved / note-token check) while def and def-fm refuse both; `(def riff c)(def riff e)` — last wins unsaid; `(def-val x 1)(def-val x 5)` — first wins unsaid (defs.js:355); `(def-fm vv …)(def vv e)` — the snippet hides the voice unsaid. The 'reserved builtin' message is written out five times.
- Evidence: Probe run; the five blocks.
- Proposal: One owner `defName(head, node, diagnostics)` used by every head, and one duplicate rule (the import rule already exists: later-in-file wins / conflict) applied in one place.
- Check: Three of the cited gaps are not gaps. A def-val and a def-se named like a note are designed, with the reason given: language.md:182-186 'never written bare'. def-se does refuse a reserved head (`(def-se let …)` is E_DEF_RESERVED). Only def-val lacks that check. What holds: `(def-fm :alg 4)` names a voice ':alg'; `(def "x" c)` is accepted; every duplicate is silent (def: last wins; def-val: first wins; def-fm twice: clean; a snippet hides a voice of its name); the message is written five times. def-wave refuses a note name though the doc's list names only def / def-fm / def-pcm.

### lang-values 34 — Three named-data defs, three shapes; two 'extends' resolvers [copy]

- Where: live/src/lang/compile/voices.js:271-348 (resolveVoices, E_VOICE_EXTENDS);  defs.js:646-684 (resolveSampleExtends, E_SAMPLE_EXTENDS);  voices.js:74-145 (resolveWaves: no base, an expression instead)
- Rule: `(def-X name [base] :key value …)` — named data, a base's keys first.
- Exception: def-fm and def-pcm each resolve a base with their own cycle check and message; def-wave takes no base (it composes by expression) and has one key; def-se takes none.
- Evidence: defs.js:386-389 comment states the shared rule.
- Proposal: One `resolveExtends(map, kindName, merge)`; whether def-wave gains a base is the owner's (it already has `(+ base …)`).

### lang-values 35 — A voice change resets DT2 and the vel sensitivities but no other unset word [convenience]

- Where: live/src/lang/compile/voices.js:376 (`/^FM_DT2_\d$/` → 0), 350-357 (VEL_SENS_AUTO on every voice once a score writes one)
- Rule: Unset operator parameters are not emitted (language.md §9).
- Exception: On a part with DT2 a voice without one states 0; with any sensitivity written, every voice states all four.
- Evidence: voices.js:362-363 'so a voice change resets it'. The same argument holds for every unset word (the doc's answer there is 'start from a full patch').
- Proposal: Fold one way: either every voice is init-fm underneath (all words stated, on every machine) or none is; the owner picks.
- Check: Read from the code only (voices.js:350-357, :376); not probed.

### lang-values 36 — Import name collisions: four rules [convenience]

- Where: live/src/lang/compile/imports.js:150-199 (mergeImportsStrict, :over, overlayDefs), :74 (hiddenKinds: waves apart)
- Rule: A name means one def.
- Exception: (1) the file's own def wins over an import unsaid; (2) two imported files → E_IMPORT_CONFLICT; (3) unless the later import is written `:over`; (4) a def-wave and any other def may share a name (told apart by the channel) — and within one file a duplicate is silent (previous finding).
- Evidence: language.md §9.2 'Collision policy' and ':over'; §19 for the wave namespace.
- Proposal: Propose, owner's call: one rule 'the later definition wins' (imports in written order, then the file's own) would make E_IMPORT_CONFLICT and `:over` unnecessary; keeping the conflict error is a protection, i.e. a choice to be friendly. The wave namespace stays a separate question (chip-shaped: a wave channel has no FM).
- Check: Documented with its reason: language.md:1399-1404 'imported defs are overridable defaults'.

### lang-values 37 — Flags without a value: `:public`, `:over` [convenience]

- Where: live/src/lang/compile/defs.js:303-307 (:public, 'k -= 1'), 246 (:over)
- Rule: `:key value` (language-open.md line 3).
- Exception: Two keywords take no value; `:public` must come after the positional range (probe: `(def-val x 1 :public 0..10)` → E_DEFVAL_OPTION '0..10 — unknown option').
- Evidence: language.md §8 table, §9.2.
- Proposal: Keep or give them values; at least make the positional range order-free or the message say the order.
- Check: The import reads `:over` by scanning for it (defs.js:246), so any other token there is dropped unsaid: `(import "a.mmlisp" :ovr)` compiles clean (probe).

### lang-values 38 — def-val: 16 slots, i16 init, said on every target [driver-load]

- Where: live/src/lang/compile/defs.js:345-350 (E_DEFVAL_INIT), 511-513 (E_DEFVAL_COUNT 'the driver holds 16'), 351-354 (W_DEFVAL_INIT_RANGE)
- Rule: A score declares the values it needs.
- Exception: 16 slots and a 16-bit init are the driver's RAM; probe: 17 slots under `:target pc88` is the same error. W_DEFVAL_INIT_RANGE warns of an init outside the slider's travel though §8 says the range is the slider's, not the slot's.
- Evidence: language.md §8 'A score holds 16 slots', 'A slot is a signed 16-bit integer'. By the 2026-12-02 ruling's reasoning (a limit of the stream's is the export's error) the count could be the MMB export's; the i16 is also the preview's clamp, so it stays.
- Proposal: Keep i16. Owner's call on moving the 16 to export-mmb. W_DEFVAL_INIT_RANGE is advice about the panel, not the language — candidate to drop under 'nothing added to be friendly'.
- Check: W_DEFVAL_INIT_RANGE has a stated reason (language.md:1189-1192, 'worth saying where it was authored'), so it is designed advice, not an accident.

### lang-values 39 — Imports leave out def-val, def-score, def-mod and tracks [convenience ✗]

- Where: live/src/lang/compile/imports.js:67-71, 220-266 (W_IMPORT_IGNORED ×4)
- Rule: `import` folds another file's defs.
- Exception: Four def-like forms are not folded (def-se and sections are).
- Evidence: imports.js:68-70 and language.md §9.2: a slot's index is the host-visible layout (the game writes by index); settings and modifiers are the score's own.
- Proposal: Keep def-val (host ABI). def-mod's exclusion is a choice, not a mechanism — owner's call. Tidy: collectImports (imports.js:79-90) and collectDefs (defs.js:230-249) each recognise `(import "…")`; emptyImportBundle spells IMPORT_DEF_KINDS out twice more.
- Check: The behaviour holds; the purpose is not run-time load. language.md:1388-1392 gives it: a slot's index is the host-visible layout, settings and modifiers are the score's own, tracks are songs. These are design choices with stated reasons. The two tidy points (two readers of `(import …)`, IMPORT_DEF_KINDS spelled out again) hold.

### lang-values 40 — Import path: string only, and a second lookup from the root [convenience]

- Where: live/src/lang/compile/defs.js:232-241 (E_IMPORT_PATH);  imports.js:113-118, 273-278 (importKeyOf)
- Rule: A path is relative to the file that writes it.
- Exception: Not found there, it is read from the root, and the file then 'is' where it was found. A bare atom path is an error though `(def-pcm k :file a.wav)` takes one (probe clean).
- Evidence: language.md §9.2 'so a served score's presets/tr909/set.mmlisp works from any folder'.
- Proposal: Keep the root fallback (it is what makes the presets importable). One reader for 'a path' (string, for both import and :file) is the tidy.

### lang-values 41 — `let` may not shadow a def, a voice, a sample or a wave [unclear]

- Where: live/src/lang/mmlisp-eval.js:564-576;  compile/expand.js:114-126;  curves.js:733
- Rule: An inner name hides an outer one (let over let does: probe clean).
- Exception: E_LET_SHADOWS_DEF: a def is substituted before the let is evaluated, so the body's references would already be the def's tokens; E_LET_NAME: not a note/length token.
- Evidence: expand.js:114-116; language.md §7.2 'Names'. It is a consequence of def being token substitution, and could also be read as the one rule 'a name is one thing in a score' (with E_DEF_NAME, E_DEF_RESERVED, E_DEFVAL_NAME) — which the wave namespace and the silent duplicates then break. Settled by the owner choosing which rule is meant.
- Proposal: State 'a name is one thing' as the rule and hold every def head to it (see the def-name finding), or let expandNode skip a let-bound name in its body (substituteParams already tracks scopes, expand.js:40-52).
- Check: language.md:994-996 states the rule with no reason; the mechanism is expand.js:114-116. A def-val is outside it, consistently (`$x` is not `x`): `(def-val x 4)` with `(let [x 2] …)` is clean, and so is `(def x c4)(def-val x 3)`.

### lang-values 42 — Guards: nesting 32, snippets 16 deep, 4096 `for` passes [convenience]

- Where: live/src/lang/mmlisp-eval.js:21,731 (E_EVAL_DEPTH), 618 (E_FOR_COUNT);  compile/expand.js:58-63 (E_DEF_RECURSION)
- Rule: An expression, a def and a `for` are of any size.
- Exception: Three fixed limits.
- Evidence: A def is substituted before `if` is evaluated, so a self-referring def cannot end: the depth limit is what terminates it (expand.js:55-57). 32 and 4096 are guards against a runaway compile.
- Proposal: Keep E_DEF_RECURSION (needed). The other two are arbitrary numbers; keep as guards, no rule for the composer in practice.
- Check: Documented at language.md:853, 1078, 1239.

### lang-values 43 — def-mod: its own small option set [convenience]

- Where: live/src/lang/compile/macros.js:137-201 (parseModDef), 206-254
- Rule: A word written is a word (§5).
- Exception: A def-mod takes only `:keyon off` and :vel / :vel+ / :vel* (numbers), selected by :ch / :voice.
- Evidence: language.md §9.4. Whether the narrowness is intended (a mixer's mute and trim) or unbuilt is not said.
- Proposal: Leave; ask the owner whether def-mod is meant to grow to 'any word' before touching it.
- Check: The narrowness is stated as intended: language.md:1510-1513 'It is for trying things out: silence a part … or move the hi-hats', and :1551-1553 'compile-time only'. A tool, not an unbuilt general form.

### lang-values 44 — def-se parts: md channel names in the language layer [driver-load]

- Where: live/src/lang/compile/defs.js:517-528 (SE_CHANNELS, SE_CH3, SE_FORBIDDEN_TARGETS)
- Rule: A channel table is its target's (machine/targets).
- Exception: The effect's allowed channels and forbidden song words are literal md names in lang/compile; CH3 is refused.
- Evidence: defs.js:522-523 'its operator mode and CSM are chip-wide … (driver.md §2.5)'; language-open.md 'No def-se on CH3' (decided).
- Proposal: Keep the rule (decided). Tidy: derive SE_CHANNELS from targetProfile's heads minus CH3 and SE_FORBIDDEN_TARGETS from the part's songWords, so lang/ names no machine.
- Check: def-se on any other target is E_TARGET (probe on pc88), so the literal md list is consistent with the one driver; the tidy stands.

### lang-values M2 — Curve names are not reserved as def names [unbuilt]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/mmlisp-eval.js:523-529 (RESERVED_HEADS: the builtins, let, if, note, for, ticks, frames);  /Users/okamura/Developer/mmlisp/live/src/lang/compile/defs.js:452, 484
- Rule: A def cannot take the name of a head the language evaluates (E_DEF_RESERVED, language.md:1224-1226).
- Exception: The 43 curve heads are evaluated heads too and are not in the set. `(def sin c4)`, `(def-fm sin …)` and `(let [sin 3] …)` compile clean. `(def (sin a) a)` then turns every `(sin 0..10 :len 4)` into E_DEF_ARITY, said at the use, not at the def.
- Evidence: Probes on HEAD.
- Proposal: Fold into the one def-name owner proposed for the def-name finding: reserved = the builtins plus CURVE_NAMES.

### lang-values M3 — A `$slot` on a curve: bare only, on four keys only, and no arithmetic after [driver-load]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/compile/curves.js:149 (CURVE_DYN_KEYS), :169-173 (E_CURVE_PARAM_RUNTIME);  /Users/okamura/Developer/mmlisp/live/src/lang/mmlisp-eval.js:110-111
- Rule: A `$` expression goes where a value goes (§7.1.2).
- Exception: A curve takes one bare `$slot` on :from / :to / :len / :rate. `:to (+ $d 1)` is E_CURVE_PARAM_RUNTIME; `:phase $d` is only W_CURVE_PARAM_INVALID and dropped; `(+ (sin :from 0 :to $d …) 4)` is E_EVAL_NOT_LOWERABLE; a `$` end on a `:tempo` curve is E_TEMPO_INVALID with the generic 'expected (<curve> :from N :to M :len L)'. All on every target.
- Evidence: language.md:1194-1210 ('the driver reads one slot as-is'). Meets language-open.md 'Macro-curve $slot params stay baked on MMB' (decided). The tempo case and the warning-not-error on `:phase $d` are not covered by that text.
- Proposal: Keep the bare-slot rule (decided). Fold two edges into it: a `$` on a key that takes none is the same error as an expression with one; the tempo curve says the same.

### lang-values M4 — Curve `:duty` and the word `:duty` are two units; curve integer params refuse a fraction as 'not a number' [unclear]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/compile/curves.js:143-148 (CURVE_PARAM_KIND int: :phase :duty :skew :octaves :seed), :511-524
- Rule: One name, one meaning; a number is a number.
- Exception: On a square curve `:duty` is 1–255 of 256 (language.md:1892). The word `:duty` is 0–16 sixteenths (language.md:1652). `:phase` is 0–255 for one cycle and `:skew` −127..127. `:duty 0.3` is W_CURVE_PARAM_INVALID 'does not read as a number: 0.3; ignored' (probe).
- Evidence: language.md:1868, 1892-1893 give the byte ranges without a reason. Nothing in the sampler needs bytes (ir/curves.js:396-399 divides by 256). Settled by the owner: are the byte units meant?
- Proposal: If not meant: one unit for a duty (a ratio, or the word's sixteenths). In any case the message for a fraction should say 'a whole number'.

### lang-values M5 — A key written twice: an error in def-score, last-wins unsaid in the other defs [unclear]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/compile/defs.js:555-558 (def-score 'is given twice');  /Users/okamura/Developer/mmlisp/live/src/lang/compile/voices.js:100-125, :300-344;  defs.js:119-164
- Rule: `:key value`, once.
- Exception: `(def-score :title … :title …)` is E_SCORE_OPTION. `(def-wave w :wave a :wave b)` compiles clean (probe), and a def-fm or def-pcm key given twice keeps the last.
- Evidence: The code. A base's key overridden by the extending def is intended (voices.js:267-268); a repeat inside one def is not mentioned anywhere.
- Proposal: One rule for a repeated key in one form — the owner picks error or last-wins. Belongs with the single def-reader proposal.

### lang-values M6 — `:pcm-voices` is range-checked on targets that then ignore it [driver-load]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/compile/defs.js:559-567
- Rule: A setting a target has not is said once (W_TARGET).
- Exception: Under `:target pc88`, `:pcm-voices 5` is E_PCM_VOICES 'takes 0-3', while `:pcm-voices 2` is W_TARGET '… ignored' (probes): an error about a value nothing reads.
- Evidence: defs.js:560-561 'it picks the engine image and with it the DAC rate (driver.md §5)'; probes.
- Proposal: Keep 0–3 for md. On a target without the setting, say only the W_TARGET.

### lang-values M7 — A vector takes no `$` and no curve [unbuilt]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/mmlisp-eval.js:511-512, :808-811
- Rule: Every word holds a vector, written as the word by hand would be at each key-on (language-open.md, 2026-12-03).
- Exception: `:tl1 (+ [1 2] $d)` and `[1 $d]` are E_EVAL_TYPE 'a vector holds numbers'. By hand, `:tl1 (+ 1 $d)` at a note is a legal chain.
- Evidence: Probe; language.md:891-896 says a vector holds numbers and gives no reason. No ruling in language-open.md refuses it.
- Proposal: Owner's call: keep 'a vector holds numbers' as the rule, or let an element be a `$` chain (each key-on would emit that chain; the driver gains nothing).

### lang-values M8 — 'A note token' is tested by three predicates [copy]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/mmlisp-eval.js:445 (NOTE_NAME), :721-723 (looksLikeMusicToken, 'a smell test');  /Users/okamura/Developer/mmlisp/live/src/lang/compile/length.js:362-372 (isNoteStreamToken, 'authoritative')
- Rule: One place per rule.
- Exception: The evaluator carries its own regex for 'this atom is music, not a number' beside the compiler's predicate, which it already receives as ctx.isNoteStreamToken.
- Evidence: mmlisp-eval.js:717-720 comment says so.
- Proposal: One owner at length.js; the evaluator uses ctx.isNoteStreamToken for the operand message too.

### lang-values M9 — Two passes and one option are called 'voice hoist' [copy]

- Where: /Users/okamura/Developer/mmlisp/live/src/lang/voice-hoist.js (the compiler's pass;  compile option `voiceHoist`);  /Users/okamura/Developer/mmlisp/live/src/driver/export-mmb.js:722-725 (planVoiceHoists: a loop-invariant VOICE_SET out of a loop body;  export option `voiceHoist`);  /Users/okamura/Developer/mmlisp/drv/tools/mmb-build.mjs:47-67 (maps `loopHoist` to the exporter's `voiceHoist`)
- Rule: One name, one thing.
- Exception: `voiceHoist: false` means 'do not move voices ahead of notes' to the compiler and 'keep VOICE_SETs inside loops' to the exporter; mmb-build renames one to tell them apart.
- Evidence: The three files; mmb-build.mjs:47 comment.
- Proposal: Rename the exporter's option (e.g. `loopHoist`, as mmb-build already calls it). No output change.

## player

**Model.** The model has three layers. (1) One rule `_word(ev, when, {read, write, sweep?})` carries every way a word is written, (2) one note path `_playNote(ev, when, v)` and `VOICE_KINDS` (a site's prefix → level / pitch / pan / silence) carry the differences between voices, and (3) a frame-ordered work queue (`_at` / `_step`) carries the driver's order. The chips' differences are, by principle, held by machine/'s encoders and the parts' properties, and up to here this really is a model. Where there is no model is the step before it: the "track → core / site" mapping and the dispatch. core is one of the strings "fm" / "psg" / "sample" / "none", `_dispatchEvent` is a chain of ifs with FM as the default fall-through, the site is decided in 8 places, and the sample kinds have a dispatcher per part name repeating the same switch. The song-wide words (LFO) have three tables and two paths.

**Not read.** Not read closely: ir-player.js lines 490-830 (trackClock / playFromLine / seek / _chase / the public mute and solo API), the body of captureRegisterLog (lines 1476-1640; only confirmed by grep that it has no name branches), the body of ir-player-work.js (only the comments and the methods' headings), time-worker.js. Not looked at: the cross-check against drv-player.js's `_paramSet` (the first pass's point that the word rule exists three times was not re-confirmed), the worklet.js side's pcm-ev / pcm8 receivers, how app.js calls the player, which exceptions check:words / check:panel / check:note-path pin down. All that was run is 2 read-only probes of compileMMLisp; no gates were run. ADPCM-B's state surviving across runs, `_fmNoteSilent` and the DDA limit are judgments made from reading the code alone.

### player 1 — The core name "psg" means every chip's tone / noise / wave lanes [history]

- Where: live/src/player/ir-player-shared.js:27-28(CORE_OF_KIND, PSG_LANES); the identifiers are all over the player(psgCh 122 times, _psg*  methods, about 30, site "psg:N" 25 times)
- Rule: A lane is machine/targets.js's "tone lane" (toneLaneOf, TONE_LANES), whatever the chip.
- Exception: Only the player calls the same thing "psg". The waves of the SCC, HuC6280, 2A03 and N163 also go through `_psgCh` / `psg:N` / `_psgSetAtt`. `PSG_LANES = TONE_LANES` is no more than an alias.
- Evidence: The comment at shared.js:20-24 itself rephrases it as "The PSG core plays the tone lanes". Outside the player, "psg" / "psg:" is read in 1 place across app.js, export, midi and drv-player together (grep).
- Proposal: Rename the core name and the site prefix to "tone", and `_psgCh` to lane. It is a cleanup that does not change the output, so it can be checked by comparing check-snapshot --dump before and after. Do it together with #3 (the lane held twice).

### player 2 — _dispatchEvent has FM as its default fall-through [history]

- Where: live/src/player/ir-player.js:2195-2284; 1198-1201(_assignChannel's fallback)
- Rule: route.core decides where an event goes (core → handler).
- Exception: "none" returns, "psg" and "sample" branch by if, and the rest falls unconditionally into FM's switch (NOTE_ON, PARAM_*, CSM_*, FM3_*). A track with no channel name is assigned to "FM's channel = the track number (clamped at the upper limit)". The comment at 2211-2214 records a past where a sample's PARAM fell into FM and broke TL.
- Evidence: The if chain at 2201-2218 and the unconditional FM switch from 2220 on. 1204-1206 already throws on an unknown kind, yet only the no-channel case is sent to FM. No path was found by which the compiler emits a track with no channel.
- Proposal: Make it a table of core → { note, word, other cmds } (fm / tone / sample / none). CSM_* and FM3_* go inside the FM handler. A track with no channel gets the same error as 1204 (needs confirming as the IR's spec).

### player 3 — An event's lane is two things, _chIndex and _psgCh [history]

- Where: live/src/player/ir-player.js:1676-1678, 1685(_flattenTracks); read by every dispatcher(`ev._chIndex ?? 0`, `ev._psgCh ?? 0`)
- Rule: A track's lane is the one route.lane (_assignChannel).
- Exception: Each event gets copies `_chIndex` (0 for psg, the lane for the others) and `_psgCh` (the lane for psg only). A sample's voice number goes in the same field as FM's channel number, so the collision note at 2211-2214 is needed.
- Evidence: The comment at 1667-1669 (the worklet receives the sample voice in _chIndex). `ev._route` is already on the same event.
- Proposal: Keep only `ev._route.lane` (each handler reads it as its own core's lane). A cleanup that does not change the output.

### player 4 — :target midi is expressed by 4 name branches and two kinds of "do nothing" [history]

- Where: live/src/player/ir-player-levels.js:175; ir-player.js:2169, 2188, 2201; ir-player-panel.js:230; ir-player-samples.js:116, 126("midi-drums": _dispatchNothing)
- Rule: A track whose sound is on the output side is core "none": only the clock advances and nothing is written (shared.js:25-27).
- Exception: MIDI drums' part has kind "sample", so its core becomes "sample" and it does not ride the none rule. So `_target.name === "midi"` is checked in 4 places, `_dispatchNothing` is placed in SAMPLE_VOICES, and `_midiLevel` is called ahead of every core.
- Evidence: At machine/chips/midi.js:41-44 midiDrums has kind "sample". The `name === "midi" || core === "none"` at levels.js:175 asks the same thing twice.
- Proposal: Decide the core from the part, not from the kind (a part with no chip is "none"). Make `_midiLevel` the none core's note handler, and the site the one `mtrk:`. Then the 4 name branches and `_dispatchNothing` go away. The panel's `midi:<head>` is read by midi-output.js, so check that along with it.

### player 5 — "Which site is this track's voice" is decided in 8 places [copy]

- Where: ir-player-levels.js:173-183(_volSite); ir-player-words.js:273-281(_panSite), 306-311(_pitchWord), 327-347(_snapWord), 447-455(_slotKey); ir-player-panel.js:224-244(_volSites); ir-player.js:869-890(_applyAudibility), 1219-1222(_holdKey)
- Rule: A track's route decides the voice. The differences between kinds of voice are held by VOICE_KINDS (live-app.md "add a kind there, not a branch in a dispatcher").
- Exception: Each one branches again on `r.core === "fm" / "psg" / "sample"` and `part.name === "dac"` and builds the site string. _snapWord does not go through VOICE_KINDS and holds two copies, for fm and psg.
- Evidence: The lines above. The shape of the branch is the same in all of them (fm → fm3op or fm:ch, psg → psg:lane, sample → pcm: if dac, strk: otherwise).
- Proposal: _assignChannel puts the site on the route just once (each of the level / pan / pitch sites and the slot's key). Add `snap` to VOICE_KINDS and make _snapWord one. A cleanup that does not change the output.

### player 6 — After the site is decided, the kind is asked again by its prefix [copy]

- Where: ir-player-levels.js:193(`site.startsWith("pcm:")`  makes it an integer); ir-player-words.js:295(`"psg:"` : a pan sweep in fifteenths), 318-320(`"strk:"` : dealt to the voices)
- Rule: The differences per kind go in VOICE_KINDS's entries (_onVoice).
- Exception: The word side looks at the site string's prefix and branches. strk's distribution of the level is in VOICE_KINDS.strk.level, but the distribution of the pitch is inside _pitchWord.
- Evidence: strk.level at levels.js:83-89 and words.js:316-321 are the same "distribute to the track's hits" loop.
- Proposal: Add `volFit`, `panUnits` and strk's `pitch` to VOICE_KINDS. The 3 startsWith go away.

### player 7 — The "Mega Drive's DAC" test comes in three forms, and fm6 is hard-coded [chip]

- Where: ir-player-levels.js:181; ir-player-words.js:278("fm:5"), 452-453("fm5:0:PAN"); ir-player.js:885, 3374(`part.name === "dac"` / hasPart("dac")); ir-player-panel.js:241(`!part.mixVoice`); ir-player.js:1021-1025(`p.claims && p.sharesTaken`, `dac.claims.voice`)
- Rule: A sample part that borrows an FM channel is said so by that part's `claims` (_sharedChannels reads it that way).
- Exception: The other places ask the same thing by the part name "dac" or by whether mixVoice is there, and write the borrowed channel directly as 5.
- Evidence: That PCM rides fm6's DAC is a fact of the chip (the comment at words.js:277). That there are three copies of the test is duplication on the implementation side.
- Proposal: Keep the fact. Gather the test into the one `part.claims`, and build "fm:5" from `claims.voice`.

### player 8 — The player writes YM2612 registers directly (the DAC's $2A / $2B) [chip]

- Where: live/src/player/ir-player.js:1028, 3318, 3375-3376; ir-player-samples.js:856
- Rule: Writes to a chip are made by the encoders (machine/chips/), and the player sends them with `_fmWrites(this._fmEnc.x())`.
- Exception: `this._write(0, 0x2b, …)` is written directly in 4 places, and `0x2a` in 1 place.
- Evidence: Every other write in the same file goes through `_fmEnc.*` (lfo, mode, key, ch3Tl …).
- Proposal: Put `dac(on)` on the FM encoder and replace the 4 places with it. A cleanup that does not change the output.

### player 9 — FM3's operator number has four sources [chip]

- Where: ir-player.js:881, 1666; ir-player-panel.js:237(the regex `/^fm3-([1-4])$/` in 3 places); ir-player.js:2227-2228(`ev.args.fm3Op`); 2343-2345(`_tracks[ti].fm3Op`); 314-315(`_csmTrack`  is a scan for CSM_ON); `ch === 2` and `_chRegs[2]`  in many places (17 lines by grep)
- Rule: The channel table (targets/) gives name → chip, part, voice.
- Exception: The table's "fm3-1" is only `fm(2)` and holds no operator number (targets/md.js:27, pc88.js:33). So the player reads the channel name by a regular expression, the note knows it by the IR's `fm3Op`, the word by `_fm3OpOf` — each learns it separately.
- Evidence: CH3's special mode is a fact of the OPN (driver.md §13.4, §9). That the number's sources are split is duplication.
- Proposal: Keep the fact. Have the channel table's entries hold `op` (and the csm / csm-rate roles) and put it on the route. The 3 regular expressions and `_csmTrack`'s scan go away.

### player 10 — The song's LFO words go through two paths and three tables [copy]

- Where: ir-player.js:2176-2180, 2196-2203(rerouted to FM ch0 by FM_LFO_ROUTE), 2362-2369(_readParam), 2426-2450(four like cases in _applyParam), 2642-2648, 2657-2663; ir-player-words.js:158-167; ir-player-panel.js:126-135; ir-player-shared.js:31, 57-62
- Rule: The song-wide words are `_songWord`'s one table, the same whichever track writes them (the comment at words.js:104-111).
- Exception: LFO_* is in SONG_WORDS, yet for FM's LFO `_songWord` returns null, and the event is rewritten as addressed to FM channel 0 and passed through as an FM word. A wave chip's LFO goes through `_waveLfoRoute`. LFO_WAVE's table form is handled separately in `_dispatchEvent` (2197). The word → state mapping is in three places: `_opmLfo`'s 4 cases (read and write), the panel's `{LFO_FREQ:"freq",…}`, and WAVE_LFO_WORDS.
- Evidence: The slot's key is `song:LFO_*` on either path (words.js:448). The 4 cases at 2426-2450 differ only in the word name and the encoder's method name.
- Proposal: Make the LFO words' table one (word → the state's key and the encoder's method; the FM or the wave encoder, whichever it has). `_songWord` returns it. FM_LFO_ROUTE, the LFO cases of `_applyParam` / `_readParam`, and the panel's copy go away. Should be a cleanup that does not change the output (check with the snapshot).

### player 11 — Copies of the word sets (SONG_WORDS, PCM_POINT_TARGETS, PCM_LOOP_MAX) [copy]

- Where: ir-player-shared.js:50, 53(≡ lang/compile/keywords.js:102, 105), 81-82(≡ keywords.js:107), 14(≡ driver/export-mmb.js:62); port/score-port.js:54 is the third
- Rule: A word's properties go in one place (the FM words are ir/fm-words.js's table).
- Exception: The set of song words and isSongWord are in the player too, letter for letter the same as the compiler's. The set of PCM points and the 0x7f00 upper limit are the same.
- Evidence: live-app.md's first pass already records "the song words' list again in ir-player-shared.js and score-port.js" (known). The copies of PCM_POINT_TARGETS and PCM_LOOP_MAX are not there.
- Proposal: Put one in ir/ (beside fm-words.js; both player and lang can import ir). The same work as step 3's "the words' table".

### player 12 — The gate for the panel's hands is in three places [copy]

- Where: ir-player.js:2158-2159(handWordOf), 2378-2379(_applyParam); ir-player-words.js:114, 124, 166(_songWord's gated)
- Rule: The score's writes to a word taken in hand are skipped (_scoreWrites).
- Exception: The same rule is checked separately at the dispatch's entry, inside FM's write, and in the wrapper of a song word's write. This is to let a sweep's step through: a step does not go through `_word` and calls write directly.
- Evidence: The explanation at panel.js:22-28 writes it as one rule: "gated: the score's writes of one in hand are skipped (_scoreWrites)".
- Proposal: Have the word `w` hold the control's id, and check just once at the entry of `_word`'s and `_runSweep`'s write. A cleanup that does not change behavior (check with check:panel).

### player 13 — The per-sample-part dispatchers repeat the same switch and state, and their resets do not line up [copy]

- Where: ir-player-samples.js:128-146, 422-474, 495-536, 552-618, 634-712, 760-804(the same 6-case PARAM switch;  with FM's ir-player.js:2235-2242 and tone's 3038-3056, 8 places); state at samples.js:424, 499, 557, 636, 762; reset at ir-player.js:344-346 and 452
- Rule: A word is one rule (_word), and a track passes only the word `{read, write}`. A sample track's range / loop belong to that run (the comment at ir-player.js:450-451).
- Exception: Each dispatcher holds `PCM_NOTE_ON` and the 6 PARAM cases of its own, and there are 5 state Maps too (_adpcmState, _pcm8State, _ddaState, _dpcmState, _rhythmState). `_resetRunState` clears only 3 of them, and `_adpcmState` is cleared only by load. On a second play without a reload, ADPCM-B's `:pcm-start` and the like start from the previous run's values (as far as the code reads; not confirmed by running). `_rhythmState`'s st is never read.
- Evidence: Line 452 is `_pcm8State = _ddaState = _dpcmState = null`, and lines 344-346 clear all 5. The st at samples.js:762-763 is not used afterwards.
- Proposal: `_dispatchEvent` decides "is it a word's event" just once. SAMPLE_VOICES's entries give `note(ev, when, st)` and `words(st)`. Make the state the one `_sampleState(ti)`, and the reset one place too. Fixing ADPCM-B's carry-over is a change of behavior, so land it separately.

### player 14 — Only DMC does not go through _chipPcmHit [chip]

- Where: ir-player-samples.js:652-696(its own _playNote;  line 658 registers the owner by hand); 110-114(no `write`)
- Rule: A chip sample voice's hit is registered by `_chipPcmHit`, and `ops.write` writes whenever the level and pitch move.
- Exception: DMC bakes the level into the bytes at key-on, so moves of :vol, :master and the panel while it sounds do not reach it. It has no pitch site either.
- Evidence: The comments at samples.js:109 and 626-633. The 1-bit delta DMC has no volume register.
- Proposal: Keep it. Only the owner's registration can be moved into `_chipPcmHit` (as an entry with no write).

### player 15 — A DDA loop note stops at 30 seconds [unclear]

- Where: ir-player-shared.js:7-8(DDA_HOLD_SEC = 30); ir-player-samples.js:574, 577
- Rule: A `:mode loop` note repeats its range until it is closed (PCM8 and ADPCM-B have an end of Infinity).
- Exception: Only the PC Engine's DDA cuts a loop note off at 30 seconds' worth of samples, regardless of its length.
- Evidence: The comment is "A held DDA note (:len 0) with no next note: how long its sample is written". The bytes are generated lazily by `bytes.upTo`, so the reason is not capacity. No mention of 30 seconds was found in language.md (grep). `_chipPcmNext`'s `_step` is not endless, so lifting the limit may leave the run never ending.
- Proposal: Check whether making `_chipPcmNext`'s work endless removes the need for the limit. If it is not needed, follow the rule (until closed). If it is needed, write it in language.md §19.

### player 16 — The noise lane test relies on the lane number and the encoder's shape [chip]

- Where: live/src/player/ir-player.js:2782-2785(_isNoiseLane), 3027-3028
- Rule: Whether a lane has pitch is said by the part (parts.js's `rateNote`, kind).
- Exception: `psgCh === 3` looks at the lane number directly, and a tone chip's own noise is told from a wave chip's noise (pitched) by "does the encoder have a queue".
- Evidence: The three kinds of noise (SN / SSG unpitched, 2A03 / GB where the note is the rate, HuC6280 pitched) are facts of the chips. The test's clues, the number 3 (targets.js TONE_LANE_BASE) and `l.queue`, are coincidences.
- Proposal: Keep the fact. Have the part hold `pitched` (or the kind of noise), and `_isNoiseLane` read it.

### player 17 — SN76489-only handling is in the core (dispatch order, the default 9, the mode's clamp) [chip]

- Where: live/src/player/ir-player.js:1376-1384, 1390(leads); 3229-3230 and ir-player-words.js:132(`?? 9`); ir-player.js:2633-2636(NOISE_MODE to 0..7)
- Rule: driver.md §4.2: all of a starting track's leading settings (VOICE_SET / PARAM_SET / TEMPO_SET / macro bind) run at the head of the frame, before the notes.
- Exception: The preview keeps this order only for "a track with a leading NOISE_RATE, on a `noiseRateIsTone` chip". The other words and the other machines stay in time order and track order.
- Evidence: The comment at 1370-1375 cites §4.2 and says it is audible only on the SN76489, which shares the period register with sqr3.
- Proposal: Apply §4.2 unconditionally to the leading settings of every track on every machine (one rule, no chip test). If the snapshot moves, confirm it separately as a change of behavior. Move the default 9 and the mode's range to the encoder or the part.

### player 18 — Only the CSM rate's sweep is written out in full at dispatch time [history]

- Where: live/src/player/ir-player.js:2083-2113(_applyCsmRate)
- Rule: A sweep holds the word's slot and advances one step per frame. Nothing is looked ahead (live-app.md "nothing of either is forecast", _runSweep).
- Exception: CSM_RATE's from / to / len are written ahead, for every frame, at `when + frame/60` on a float curve. It reads ahead to the track's next CSM_RATE to cut the length. It goes through neither a slot nor `_word`.
- Evidence: The code itself. It is left outside what the 2011-11 restructuring (live-app.md) moved into `_runSweep`. The tempo sweep (1778-1794) and `_tempoChangesAhead`, look-aheads of the same kind, are already ruled to stay under "Decided against", and are out of scope.
- Proposal: Make the CSM rate a word `{read, write, sweep}`, its slot released by the next CSM_RATE (the same integer steps as _sweepUnits). Check with ab-compare whether it matches the driver's steps. A change of behavior.

### player 19 — PCM's VEL word: an implementation of a word that does not appear in the IR [unclear]

- Where: live/src/player/ir-player-samples.js:180-190(_pcmWord's VEL, with a sweep)
- Rule: :vel is the note's (NOTE_ON's vel / velMacro), the same on every track.
- Exception: Only the Mega Drive's PCM voices have PARAM_* VEL's read, write and sweep. FM and tone do not.
- Evidence: The compiler rejects `:vel (sweep …)` and `:vel $slot` with E_VALUE_COMPILE_TIME on any of fm1 / sqr1 / pcm1 (compileMMLisp run in node). opcodes.md §3's PARAM_SET VEL is what the encoder makes from the note on the wire, not an IR event.
- Proposal: Confirm that check-snapshot --dump's IR has not a single PARAM_* VEL. If none, propose it as a candidate for removal. If the language gets a :vel sweep, build it on every track as a SHARED word, the same as VOL.

### player 20 — Operations on every voice are hand-written loops per kind [copy]

- Where: live/src/player/ir-player.js:2472-2484(_recomposeLevels), 404-422(stop), 869-890(_applyAudibility)
- Rule: An operation on a voice is the one `_onVoice(site, op)`. VOICE_KINDS separates the kinds.
- Exception: The master's recompose, the stop and the mute each line up "FM's loop, PSG's loop, pcm, chipPcm" on their own. _recomposeLevels writes the fm3 branch (the same as VOICE_KINDS.fm.level) once more.
- Evidence: 2474-2475 and levels.js:33 are the same expression `n === 2 && p._fm3Ops ? _recomposeFm3Ops : _writeFmLevel`.
- Proposal: Loop over the routes' sites and call `_lvWrite(site, when, "master")` / `_silence(site, when)` (once #5's site is on the route). The test for when several tracks split channel 3 (875-877) stays.

### player 21 — vel's default and clamp are per voice [copy]

- Where: ir-player.js:2230(FM: not rounded), 3031(tone: rounded to 0..15); ir-player-samples.js:261, 654, 829-830(`Number(ev.args?.vel ?? 15)`;  the MD PCM also tests finite); ir-player-keys.js:50; ir-player-levels.js:413(`v.vel ?? ev.args?.vel ?? 15`)
- Rule: A note's velocity is put into the level by `_playNote` (_lvNoteOn).
- Exception: Each adapter makes `v.vel`, and some voices clamp it and some do not.
- Evidence: The lines above. levels.js:413 already has a shared default.
- Proposal: Decide the default and the range just once in `_playNote`, and keep an adapter's `vel` only where it truly differs, such as the fm3 operators.

### player 22 — The conversion of a level to the ladder's steps is scattered (two linear branches) [copy]

- Where: live/src/player/ir-player.js:2978-2985(_composePsgAtt's `level.scale === "linear"`); ir-player-samples.js:54-64(rhythmAtt, pcm8Gain, adpcmLevel), 663(the DMC's levelGain)
- Rule: A level is converted to the part's ladder (chips/parts.js `level`) by ir/levels.js.
- Exception: For a linear ladder, the player side writes `round(levelGain × (steps-1))` in 2 places (the SCC upside down, ADPCM-B as is).
- Evidence: 2982-2983 and samples.js:62-64 are the same expression.
- Proposal: ir/levels.js's levelSteps takes scale linear. The player side's 2 expressions go away. A cleanup that does not change the output.

### player 23 — Copies of the write loop and of the sample's pitch ratio [copy]

- Where: `for (const [p, a, d] of writes) this._write(p, a, d, t)`: ir-player-levels.js:27, ir-player.js:430, 2701-2702, 3302-3303, ir-player-samples.js:361, 374, 380, 387, 406, 411, 427, 450, 454, 559, 639, 782, 786 and more; `entry.rate * 2 ** ((midi - 60) / 12)`: samples.js:321, 433-434, 485, 506, 565, 646
- Rule: One function, one place.
- Exception: The loop that sends a list of writes is in 15 or more places, the sample's pitch ratio in 6. _dispatchAdpcmEvent's `out` and `cp` (427-428) are unused.
- Evidence: The lines above. ADPCM-B works out its range itself without sampleSpan because of the RAM's 8-frame units (samples.js:36-37, 435-441), a fact of the chip.
- Proposal: Make it one `_writes(writes, t)` (including _fmWrites's `at ?? when`) and one `hitRate(entry, midi, cents)`. ADPCM-B's range calculation stays.

### player 24 — _psgSetPitch picks the pitch rule by whether the encoder has a method [chip]

- Where: live/src/player/ir-player.js:3004-3012
- Rule: Pitch → period is decided by the chip's encoder (FM is `_fmEnc.pitch(ch, midi)`).
- Exception: For tone, the player picks `e.pitchPeriod ? e.pitchPeriod(midi) : e.period(hz)`, and computes the same snapped pitch two ways, as hz and as midi (3005-3006).
- Evidence: The comment at 3007: "A chip the driver plays has its rule (pitchPeriod); the rest, the pitch's own". The driver's integer rule is the SN76489's.
- Proposal: The encoder's `tone(ch, midi, when)` holds its own rule (the same shape as FM). The player's branch and the double computation go away. A cleanup that does not change the output.

### player 25 — _fmNoteSilent does not look at the panel's MASTER [unclear]

- Where: live/src/player/ir-player.js:3276-3280
- Rule: Where a level is composed, the panel's hand rides on top of the score's value (`_handMaster() ?? _masterVol`, `_lvVol`). A note whose vol or master is 0 is not keyed on.
- Exception: The test of whether to key on looks only at the score's `_masterVol` and `L.vol`. Even if the panel has raised MASTER or the strip, no key-on happens if the score's is 0. The reverse holds too. `regs` is unused.
- Evidence: Lines 1919 and 2979 use `_handMaster() ??`, and lines 3278-3279 do not. Whether check:panel has this case was not looked at.
- Proposal: Decide whether it is intent or an omission. To match the rule, replace with `_lvVol(L)` and `_handMaster() ?? _masterVol` (a change of behavior; confirm together with the same test on the DrvPlayer side).

### player 26 — Leftovers (arguments, aliases, one-line wrappers) [history]

- Where: ir-player-samples.js:448-449, 512-513, 750, 773, 780(`_chipPcmLevelAt(h, t)`, `_adpcmDeltaN(h, t)`, `_pcm8Step(h, t)`, `_hitCents(h, t)`: passed a t they do not take); ir-player.js:2116-2118(_expandLoops is a one-line wrapper), 1701(`trimmedEvents = events`), 142 and 454(`_pcmSample = [null, null, null]`: three voices written out), 153-160 and 204, 219-228(comments on state that is gone); ir-player-macros.js:32-33(a comment on a function that is gone)
- Rule: Nothing unused is kept (CLAUDE.md "No legacy support").
- Exception: Remnants of the shape before the restructuring.
- Evidence: The lines above. Every one of the functions' definitions takes 1 argument.
- Proposal: Remove them in one go as a cleanup that does not change the output.

## driver

**Model.** The area has a real model, in three pieces. (1) mmb.js is the single table of the wire (opcodes, target ids and widths, curve ids, the integer sweep arithmetic) that the writer, drv-player and the C all read. (2) The exporter is a linear walk of each track's IR that tracks the driver's sticky state (VEL, GATE, macro binds) and writes only what changed, followed by pure encode transforms that must leave the register trace alone (voice coalescing, VOICE_SET hoist and elision, CALL/RET dedup), each with an A/B switch and a gate. (3) PCM has one model for every consumer (pcm-voices.js for the sequencer side, pcm-model.js for the engine). Where the model stops: the linear walk has no general rule for control-flow joins (three mechanisms, and forward jumps are not covered); the driver's capacity limits are not one table (some are checked at compile, some at export, some nowhere); and encodeMmb is one 1,300-line closure that also plans the sample bank, which is why the preview runs a whole encode to get a bank.

**Not read.** Read in full: export-mmb.js, mmb.js, mmb-voices.js, mmb-dedup.js, slot-builder.js, pcm-voices.js, pcm-model.js, pcm-banked-model.js, engine-images.js, docs/mmb.md, and the memory files driver-decisions.md, pcm.md, language-open.md and live-app.md (its 'Decided against', 'Left as they are' and survey sections).

Read in part only:
- drv-player.js (3,610 lines): the header, imports and constants, the control-flow opcodes (LOOP / CALL / RET / JUMP / TRIG), MACRO_SET, sweep-slot allocation and the PCM note path. Not read: _paramSet and the word rule (the first pass already lists it as one of three copies), level composition, the macro stepper, SE and ghost arbitration, the mailbox, loadMMB's validation.
- docs/driver.md: §1.2, §4.3, §7.1, §10, §11 and §13's head. docs/opcodes.md: §3.1's tail, §4 and §5. Not read: opcodes.md §6-§8, driver.md §2-§6, §9, §12, §14.

Not read at all: docs/pcm-multibank.md, docs/ir.md, .claude/memory/targets.md, engine-banked-images.js (generated), the C sources in drv/68k and the drv/tools gates. Claims about the C rest on drv-player's comments and the docs.

Not tested:
- The 257-voice / 257-macro wrap (code reading only).
- Whether the 8-second PCM point cap in ir/ranges.js cuts samples on other machines.
- Why TRIG is excluded from dedup.

Two findings (W_SWEEP_SLOTS, E_DEFVAL_COUNT) sit in lang/ and are reported here only as the place a driver limit is checked; lang/voice-hoist.js (the compile-time voice move, ruled in driver-decisions.md) was not surveyed.

Scratch scripts are in /private/tmp/mmb-survey; nothing in the repo was changed.

### driver 1 — Sticky state is not reconciled across a forward (go) [unbuilt]

- Where: live/src/driver/export-mmb.js:1069-1143 (MARKER / JUMP), docs/opcodes.md §4.1
- Rule: Whatever path reaches a label, the notes after it play with the gate and macros the IR gives them (the preview does).
- Exception: Only a backward JUMP restores GATE and macro binds (from the marker's snapshot). A forward JUMP has no snapshot, so the encoder's state at the label is that of the skipped code. PARAM_SET GATE and MACRO_SET land in the dead span and never run.
- Evidence: Confirmed by running it. `(fm1 :len 4 :gate-ratio 0.5 c (go end) :gate-ratio 1 d #end e f)` on DrvPlayer keys e off after 15 frames; the IR and the same score without the dead span give 30. `(fm1 c (go end) (macro :vol […]) d #end e f)` puts MACRO_SET at stream offset 6, the JUMP lands at 0x0b, so e and f have no macro on the driver while their IR NOTE_ONs carry `vol`. Forward go is ruled the language's (language-open.md, Flow); m4-flow-go.mmlisp has no state change across its forward go.
- Proposal: Build the missing half as one join rule for every jump target, forward or back: the state arriving at a label is the jumper's, pinned where the paths disagree (the LOOP_END/break join at :1030-1046 already does this). Behaviour change on the driver only; add a state change to m4-flow-go.

### driver 2 — Three mechanisms for one rule at a loop edge; VEL's is historical [history]

- Where: live/src/driver/export-mmb.js:826-855 (silentState / assertSilent), :1008-1011, :1075-1099, :1104-1133
- Rule: At a control-flow join the encoder brings the stream's sticky state to what the body assumes.
- Exception: GATE and macro binds are restored by snapshot; VEL is instead invalidated (velState = null) at every jump target and LOOP_BEGIN, costing a 3-byte PARAM_SET VEL at each loop body's first note (`(fm1 #a c d (go a 3) e)` gives `40 03 60 06 78 …`). The JUMP case also writes assertSilent's body out a second time inline (:1109-1132), and syncMacros (:857-878) a third.
- Evidence: The MARKER comment says so itself (:1081-1089): the driver once recomposed TL on PARAM_SET VEL, 'the stream's VEL is now only stored until the next note-on (driver.md §7.1), and the exclusion stays'. driver.md §7.1 confirms PARAM_SET VEL 'stores it and writes nothing'. The comment at :826-829 ('VEL is not — it recomposes carrier TL at once') is stale.
- Proposal: Fold VEL into silentState so one function (assertSilent) serves JUMP, LOOP_END and the break join. The register trace is unchanged, the stream loses the per-loop VEL re-assert and dedups better. opcodes.md §4.1 and the m3-loop-vel-hold gate need the same pass.

### driver 3 — Loop nesting past the 4-entry control stack is said nowhere [unbuilt]

- Where: live/src/driver/drv-player.js:79, :1200-1203 (W_DRV_LOOP_DEPTH);  live/src/driver/mmb-dedup.js:43;  no check in export-mmb.js or lang/
- Rule: A limit of the stream or driver is said at export (the loop-count-255 ruling, language-open.md).
- Exception: A fifth nested `(x N …)` compiles and exports with no diagnostic. The driver ignores the fifth LOOP_BEGIN, and its LOOP_END then counts down the enclosing loop's entry.
- Evidence: Ran it: `(x 2 (x 2 (x 2 (x 2 (x 2 c d)))))` plays 64 notes as IR and 32 key-ons on DrvPlayer, with empty compile and export diagnostics. driver.md §4.3 gives the stack as 4 × {ptr, count}, shared with CALL.
- Proposal: Keep the limit (driver RAM per track). Add the export error beside E_MMB_LOOP_COUNT, reading one constant that mmb.js exports to drv-player and mmb-dedup.

### driver 4 — More than 8 macro targets on a channel: the ninth is dropped silently [unbuilt]

- Where: live/src/driver/drv-player.js:76, :1496-1502 (MACRO_BINDS);  live/src/driver/export-mmb.js:857-878 (syncMacros) has no count
- Rule: Same as above: the driver's limit is said at export.
- Exception: The exporter emits every MACRO_SET; the driver ignores a bind past 8 with no diagnostic in either player.
- Evidence: A 10-macro note (`:vol :pitch :semi :tl1-4 :ar1 :ar2 :pan`) compiles and exports with no diagnostics. driver.md §4.3 and §13 give 8 binds a channel; drv-player's comment cites mmlispseq.c macro_bind.
- Proposal: Keep the limit (driver RAM). syncMacros counts the desired set and says the overflow at export; the constant goes in mmb.js.

### driver 5 — voice_id and macro_id are u8, unchecked [unbuilt]

- Where: live/src/driver/export-mmb.js:895-896, :906-907 (VOICE_SET), :846-847, :873-874 (MACRO_SET), :703-708 (registry), :1568-1573
- Rule: A table index that does not fit its byte is an export error (sample entries already are: E_MMB_SAMPLE_ENTRIES at :2010).
- Exception: A 257th distinct voice or macro wraps to id 0 with `stream.u8(id)`.
- Evidence: Code only: no count check on voices.table or macroRegistry, where the sample table has one. Not reproduced — it needs 257 distinct macros or voices; the 32 KB cap may bind first for voices (257 × 29 B = 7.4 KB, so it does not).
- Proposal: Same error form as E_MMB_SAMPLE_ENTRIES for both tables.

### driver 6 — A relative write's operand wraps at the wire width [unbuilt]

- Where: live/src/driver/export-mmb.js:1185-1199
- Rule: A value past a word's range is clamped (language.md §5; drv-player.js:81-84 'never wrapped').
- Exception: PARAM_ADD's delta is written `stream.i8/i16(delta)` unclamped. PARAM_MUL's factor is clamped to 0..0xFFFF (×255.99) unsaid.
- Evidence: `:tl1+ 300` is written `62 11 2c` (+44) and `:pitch+ 40000` as `62 01 40 9c` (−25536); the IR holds 300 and 40000, which the preview adds and then clamps. The compiler gives no diagnostic.
- Proposal: Saturate the delta to the target's width. Every i8 target's span is under 128 and the driver clamps at the write, so a saturated delta is the same result as the preview's.

### driver 7 — The exporter has four ways to refuse, and an 'error' still writes the file [unclear]

- Where: live/src/driver/export-mmb.js:377, :1552, :1652 (throw);  :992-1001, :1463, :2011, :421, :1990 (error diag, bytes returned);  live/app.js:5196-5197;  drv/tools/mmb-build.mjs:72-78
- Rule: One rule for what an export error means.
- Exception: File or bank too big and a non-md target throw. A loop count over 255, more than 32 tracks, more than 256 samples, a bank-rate mismatch and an unbaked note are 'error' diagnostics, but the bytes are returned and both callers write them. E_MMB_LOOP_COUNT's comment says 'Not clamped and passed: the track would come out short' and the next line clamps to 255 and passes. Other cases are warnings that drop data, or silent.
- Evidence: app.js:5196 logs via reportMmbDiagnostics and saves; mmb-build.mjs throws on compile errors only (:59) and prints export diagnostics (:126). What settles it: the user's ruling on whether an export error withholds the file.
- Proposal: One rule: an error diagnostic means no file (encodeMmb returns bytes null, or the callers check). The size throws become the same error form.

### driver 8 — The two-sweeps limit is said by the compiler, on every target [history]

- Where: live/src/lang/compile/layers.js:51-73 (W_SWEEP_SLOTS), called at live/src/lang/mmlisp2ir.js:779;  live/src/driver/drv-player.js:2040-2045
- Rule: A limit of the driver is said at export; the preview and the other machines play as written (ruling: loop count 255, W_MMB_CURVE_LOWERED — language-open.md, Flow).
- Exception: A third concurrent sweep on a channel warns at compile ('the channel runs two, so one is cut off') on any target. The preview has no slot cap, so it is not cut there.
- Evidence: `(def-score :target pc88) (fm1 :tl1 (linear …) :tl2 (linear …) :tl3 (linear …) c1)` gives W_SWEEP_SLOTS; no sweep-slot cap exists under live/src/player/. The limit itself is the driver's state (driver.md §4.3, 2 slots a channel).
- Proposal: Keep the limit (driver-load). Move the warning into encodeMmb as W_MMB_SWEEP_SLOTS so it is one place and md-only. lang/ is outside this area — confirm with its survey.

### driver 9 — 16 value slots: checked twice, with two severities [copy]

- Where: live/src/lang/compile/defs.js:511-513 (E_DEFVAL_COUNT, error, all targets);  live/src/driver/export-mmb.js:1575-1587 (W_MMB_VAL_OVERFLOW, warning, extras dropped);  mmb.js:233, :244;  drv-player.js:497-501
- Rule: One owner for a limit, at the layer whose limit it is.
- Exception: The compiler errors on a 17th def-val for every target ('the driver holds 16'); the exporter separately warns and truncates. The literal 16 is written in five places.
- Evidence: 17 def-vals on md give compile error:E_DEFVAL_COUNT and export warning:W_MMB_VAL_OVERFLOW; on :target pc88 the compile error fires though no driver is involved. driver.md §6.4.
- Proposal: One owner: the export error, with VAL_SLOTS in mmb.js. If the user wants it at compile for every target, drop the exporter's copy instead. Either way one place, one severity.

### driver 10 — 255 macro steps: a curve is cut, a vector or stages macro is dropped [unclear]

- Where: live/src/driver/export-mmb.js:573, :601-611, :675;  docs/mmb.md §15 (last paragraph)
- Rule: One outcome when a macro does not fit the descriptor's count byte.
- Exception: A curve over 255 steps is truncated (W_MMB_MACRO_TRUNCATED), a step vector or multi-stage one is removed whole (W_MMB_MACRO_SKIPPED). A curve's :wait is capped at 254 steps and a :step over 255 cut to 255 (W_MMB_MACRO_STEP_LONG).
- Evidence: `(macro :vol (linear 31..0 :len 4/1))` gives TRUNCATED; a 300-step vector gives SKIPPED. mmb.md documents both outcomes without a reason. The count byte is the format's (keep).
- Proposal: One rule for all three forms; the user picks cut or refuse. Cutting a vector must also clamp its loop and release indexes.

### driver 11 — repeat-1 loops are elided, which needs an IR rewrite in the exporter [history]

- Where: live/src/driver/export-mmb.js:340-370 (dropRepeatOneBreakTails), :1002-1012, :1024, :1441-1450
- Rule: A counted loop is LOOP_BEGIN n … LOOP_END; the driver plays n = 1 correctly (remaining 0 falls through, and a LOOP_BREAK on it exits — drv-player.js:1197-1227).
- Exception: `(x 1 …)` and `(go label 1)` emit no loop opcodes, so their (break) had to be removed by a pre-pass that drops the dead tail and shifts every later tick. The W_MMB_BREAK_UNRESOLVED path at :1441 is now unreachable.
- Evidence: git 6e0aa2ac (2026-09-26) added the pre-pass to fix a bug the elision caused. `(x 1 c d) e` is written with no loop bytes. The saving is 3 bytes and one stack entry per one-pass loop.
- Proposal: Emit a one-pass loop as any other and delete dropRepeatOneBreakTails, the `repeat >= 2` branches and the dead diagnostic. Or have the compiler not emit a one-pass loop (track.js:972) so no reader sees one. Either changes stream bytes, not the trace.

### driver 12 — 'A track is one voice' is applied again in the exporter [copy]

- Where: live/src/driver/export-mmb.js:813-825, :882-888;  live/src/lang/compile/layers.js:122-130, :287-323
- Rule: The compiler's layer and delay passes resolve which note has the voice; the IR is what plays.
- Exception: The exporter clips a timed event at the next one and drops one on the same tick, a second copy of the rule for overlaps the compiler left in the IR.
- Evidence: Over drv/tests (149 scores) the clip fires on one event: m4-delay-prio.mmlisp fm1, a delay tap against a :prio layer. git 27db8e31 (2026-09-18) added it as a fix.
- Proposal: One owner in layers.js: resolve the tap-against-layer overlap there so the IR never overlaps. The exporter keeps W_MMB_TICK_REGRESSION as the guard. The gap-to-REST synthesis (:790-804) stays — it is the stated contract with flattenPriorityLayers (layers.js:312-315).

### driver 13 — A PCM note's key-off condition is derived twice [copy]

- Where: live/src/driver/export-mmb.js:1399-1409;  live/src/lang/compile/notes.js:719-731
- Rule: The compiler decides whether a PCM note has a key-off and emits PCM_NOTE_OFF; the exporter writes it.
- Exception: The exporter re-derives the condition (`mode loop | gate | any macro key`, gate < length) to end the note's dur at the gate, with a different key set (all MACRO_ARG_KEYS against PCM_MACRO_ARG_KEYS).
- Evidence: The two predicates side by side; the exporter's comment says 'the compiler emits it then'. The sets agree on md today because PCM takes no pitch macros there.
- Proposal: Read it from the stream: a PCM note's dur ends at its own PCM_NOTE_OFF event when one sits inside it. The FM/PSG note closes by the driver's gate countdown and the PCM one by an explicit opcode — that is the driver's shape, left alone.

### driver 14 — VOICE_SET hoist and repeat elision [driver-load]

- Where: live/src/driver/export-mmb.js:109-271;  docs/driver.md §10.1, §10.2
- Rule: A voice change is written where the score writes it.
- Exception: A loop-head VOICE_SET moves ahead of the label; a VOICE_SET for the entry the channel already holds is dropped — except on CH3's group, fm6 beside PCM, a shared channel, across any control flow, or after a macro on a voiced register.
- Evidence: driver.md §10.2: 'the drop saves its 2 stream bytes and the 68000's walk of the entry against the shadow'. Gate voice-repeat: same registers in the same frames with each switch on and off. This is the model case the user named (language-open.md, `:voice` vector).
- Proposal: Keep both, with their conservative conditions. The option name clashes with the compiler's: `opts.voiceHoist` here is the loop hoist, and mmb-build.mjs:67 has to rename it (`voiceHoist: loopHoist`) — rename the exporter's option to loopHoist.

### driver 15 — mmb-voices.js restates the FM words table and the driver's power-on state [copy]

- Where: live/src/driver/mmb-voices.js:21-34, :37-48, :51-59, :65-85;  live/src/ir/fm-words.js:27-52;  live/src/lang/voice-hoist.js:50-54
- Rule: An FM word's field, range and init are fm-words.js's (its header says the compiler, ranges, editor and parts all read it).
- Exception: targetToField hand-maps word to field (FM_SR→d2r, FM_KS→rs, FM_ML→mul), makeShadow hand-writes the inits (alg 7, ar 31, rr 15, mul 1), applyToShadow masks each field after clampForTarget already clamped it. VOICE_TARGETS exists twice with different members (voice-hoist.js includes FM_AMS and FM_FMS, mmb-voices.js does not).
- Evidence: Every value matches fm-words' `field`, `init`, `min`, `max` columns. makeShadow's own comment: 'matches drv-player _makeFmChannel + _emitInitWrites'.
- Proposal: Derive the field map, the shadow and the family lists from FM_CHANNEL_WORDS / FM_OP_WORDS. Name the two voice sets for what they are (the entry's registers; what moves with a voice) and build both from the table.

### driver 16 — MACRO_ARG_KEYS is a hand list of what the compiler's table already says [copy]

- Where: live/src/driver/export-mmb.js:68-107;  live/src/lang/compile/notes.js:36-56;  live/src/lang/compile/keywords.js:40
- Rule: A NOTE_ON's macro keys are the macro targets, lower-cased, with VEL→velMacro and NOTE_PITCH→pitchMacro (notes.js writes them so).
- Exception: The exporter keeps its own list of 58 keys and the inverse mapping macroKeyToTarget.
- Evidence: Computed: the list equals exactly {MACRO_TARGETS that have a TARGET_ID}; nothing is missing or extra today. A new md macro target would be dropped by the exporter with no diagnostic.
- Proposal: One owner: the key↔target pair exported beside MACRO_TARGETS (lang/ or ir/); the exporter filters by TARGET_ID.

### driver 17 — A PCM point's limit and conversion are in four places [copy]

- Where: live/src/driver/export-mmb.js:57-62, :437-440, :1243-1245;  live/src/player/ir-player-shared.js:13-14, :81;  live/src/player/ir-player-samples.js:171-172;  live/src/driver/pcm-voices.js:240;  live/src/ir/ranges.js:74-82;  live/src/lang/compile/keywords.js:107;  live/src/driver/mmb.js:240
- Rule: A point is seconds × the image's rate, clamped into the blob (pcm-model.js pcmNotePoints is where it finally is).
- Exception: Before that it is clamped to 8 s (ranges.js), to 0x7F00 bytes (exporter and preview, the same line twice — the player's comment names the exporter's as its source), then to 0x8000 (pointParam). The set of six point targets is written four times.
- Evidence: The cited lines. ranges.js says the 8 s is 'what one 32 KB bank can hold at the slowest image … rounded up' — an md figure in the table every machine's sample part reads. Whether another machine's longer sample is cut at 8 s by it was not tested.
- Proposal: One function in driver/pcm-voices.js or pcm-model.js (below both users): seconds → wire offset with the one bound, and one exported target set. Ask the targets survey whether the 8 s cap reaches pc88 / x68k samples.

### driver 18 — Bank geometry is literal, and the entry layout is parsed by hand twice more [copy]

- Where: live/src/driver/export-mmb.js:1548-1558, :2050-2052, :2063-2079, :2085-2123;  live/src/driver/pcm-model.js:28-30, :316-349;  live/src/port/score-port.js:855;  live/src/import/import-vgm.js:1861
- Rule: pcm-model.js owns the window (PCM_WINDOW, PCM_SILENCE_ADDR), the entry size and parsePcmBank.
- Exception: 0x7F00, 0x8000 and 32512 are written about fifteen times; bakeAuditionBlob and packBankedSamples read entries at `4 + i*24` with their own offsets instead of parsePcmBank. The single-bank finish (refuse over 0x7F00, pad to 0x8000) is in encodeMmb and again in bakeAuditionBank, which has no multi-bank path — a key audition of a large sample throws where the export goes multi-bank.
- Evidence: The cited lines. score-port.js and import-vgm.js each define BLOB_MAX = 32512 with a comment pointing at export-mmb.js.
- Proposal: Export the bank's usable size and a blob's maximum from pcm-model.js, one `finishBank(bytes, {multibank})` used by export and audition, and parsePcmBank for every read.

### driver 19 — encodeMmb does two jobs; the preview runs a whole encode to get a bank [history]

- Where: live/src/driver/export-mmb.js:372-1663, :397-431, :1519-1566;  live/src/render/sample-bank.js:84
- Rule: One function per job: the sample bank (plan, bake, pack) and the event stream.
- Exception: The bank is planned inside encodeMmb's closure, so bakeSampleBank calls `encodeMmb(ir, {samples, dedup:false}) // the bank only` and throws the stream and diagnostics away. An over-size bank re-enters encodeMmb whole with an internal option (`multibankAuto`).
- Evidence: The cited lines. The only coupling is `bankPlan.idFor` (stream → bank ids) and `rateHz`; the builder is already a module function (createSampleBankBuilder).
- Proposal: Split along that seam: `planMmbBank(ir, samples, opts)` returns {plan, sampleBank, multibank, rateHz}, which encodeMmb takes and the preview and audition call directly. No output changes; check-snapshot --dump holds it. The stream half could then lose its closure-wide state a case at a time.

### driver 20 — Timer A, tick/frame conversions and the tempo-sweep length are second copies [copy]

- Where: live/src/driver/export-mmb.js:308-318, :536-543, :1271-1286, :1314-1318;  live/src/machine/chips/opn-fm.js:82;  live/src/lang/compile/length.js:73-76;  live/src/ir/timing.js:21, :173-174;  live/src/driver/mmb.js:15
- Rule: One place a formula.
- Exception: hzToTimerA is 'the same formula as chips/opn-fm.js timerAOf' with a different floor (52 Hz against 1). ticksToFrames is length.js's with a literal 96; mmb.js declares its own PPQN beside timing.js's. 'Frames at the average tempo' for a tempo sweep is here and in tempoMap. A slot-fed :len baked to its init is written in bakeDyn and again in the PARAM_SWEEP case, under two codes (W_MMB_DYN_BAKED, W_MMB_DYN_SWEEP_BAKED).
- Evidence: The cited lines; the exporter's own comment names timerAOf.
- Proposal: Import timerAOf from the md target's part, PPQN and a `ticksToFrames(ticks, bpm, frameHz)` from ir/timing.js (with a `tempoSweepFrames` both users call), and one bake of a slot-fed length with one code.

### driver 21 — Driver capacities are constants in several files [copy]

- Where: live/src/driver/drv-player.js:74-79;  live/src/driver/mmb-dedup.js:43;  live/src/driver/mmb.js:64;  live/src/driver/slot-builder.js:43;  live/src/driver/export-mmb.js:1714-1723
- Rule: mmb.js is 'the single source of truth' for what writer and reader share.
- Exception: The control stack depth (4) is in drv-player and mmb-dedup; MACRO_BINDS, GLOBAL_SWEEPS and MACRO_CHANNELS only in drv-player; PCM voices (3) in slot-builder, as `[1-3]` in a regex and as 20..22 in about twenty tests. scorePcmVoices falls back to 'highest pcmN', a copy of the compiler's pcmUsed (mmlisp2ir.js:346) — the compiler always states metadata.pcmVoices.
- Evidence: The cited lines; mmlisp2ir.js:857 writes pcmVoices into every IR.
- Proposal: One LIMITS block in mmb.js (tracks 32, stack 4, binds 8, sweeps 2, slots 16, PCM voices 3, macro steps 255, loop count 255) that the export checks above read. Drop scorePcmVoices' fallback. drv-player's literal channel ranges mirror the C and are left.

### driver 22 — pcm-banked-model.js re-declares pcm-model.js's arithmetic [copy]

- Where: live/src/driver/pcm-banked-model.js:1-5, :54;  live/src/driver/pcm-model.js:25, :38-40, :50
- Rule: The state block's layout and the rung arithmetic are one definition.
- Exception: pcmOp and pcmRung are written again, the LUT page is the literal 0x13 (the images' lutPage 19), and 34 / 0x20 stand for opLimit and the PORT op.
- Evidence: pcm-model.js imports pcm-banked-model.js, so the banked file cannot import back — the copy is how the cycle was avoided.
- Proposal: Move the shared layout (OP, pcmOp, pcmRung, the op limit) to a small file both import, or turn the import round (the banked model imports pcm-model; PcmLiveEngine takes the model class). The 'banked converter gets no JS twin' ruling (pcm.md) is about the converter, not this model.

### driver 23 — The preview's PCM class repeats drv-player's note-on sequence and the banked START [copy]

- Where: live/src/driver/pcm-voices.js:262-270, :283-316;  live/src/driver/drv-player.js:2480, :2485-2508, :2997
- Rule: pcm-voices.js is 'the note model … in one place for every JS consumer'.
- Exception: The order restore vel → compose shift as unstarted → start, the window address `PCM_WINDOW + (base & 0x7fff)`, and the rewrite of PCM_START to PCM_START_BANKED are each written in PcmIrVoices and in drv-player.
- Evidence: PcmIrVoices' comments point at the driver's functions by name; pcm-ab-gate holds the two command streams equal.
- Proposal: PcmVoices takes the bank and owns `noteOn(vi, entry, loop)` and the banked START. drv-player must stay the C's twin, so confirm against mmlispseq.c pcm_note_on before moving its half.

### driver 24 — TRIG breaks a dedup run [unclear]

- Where: live/src/driver/mmb-dedup.js:25-35
- Rule: A run is factorable when it is control-flow-free (header :11-14: no LOOP_*, JUMP, CALL, RET, MARKER, END_OF_TRACK).
- Exception: TRIG is in CONTROL_CMDS too, though it is not control flow and the header's list does not name it.
- Evidence: No comment or doc gives a reason; opcodes.md §5.2 lists only control flow. TRIG writes one status byte and no register. What settles it: git blame on the line, or encoding m3-trig with it removed and running c-gate.
- Proposal: Remove it from the set if nothing depends on it; otherwise write the reason beside it.

### driver 25 — The exporter's silent clamps are guards behind compiler rules [convenience]

- Where: live/src/driver/export-mmb.js:320-323 (note 0..127), :1067 (trig & 0x3F), :1293, :1322, :1349 (sweep frames ≤ 0xFFFF), :594 (macro wait ≤ 254 steps), :1624 (pcmVoices & 3);  mmb.js:403-411 (duration > 65535 throws)
- Rule: The compiler owns the range (E_NOTE_RANGE, E_TRIG_RANGE, E_PCM_VOICES); the wire carries what fits.
- Exception: Each is clamped or masked again without a word. A sweep longer than 65535 frames (18 min) and a note longer than 65535 ticks have no compiler rule: the first is cut silently, the second throws a bare RangeError.
- Evidence: `(trig 99)` gives E_TRIG_RANGE and a note past the range E_NOTE_RANGE at compile; both still export.
- Proposal: Keep the guards as they are. For the two with no upstream rule, either say them (one W_MMB_ code) or leave as unreachable in practice — the user's call; nothing is added just to be friendly.

### driver 26 — Format exceptions that stay [driver-load]

- Where: live/src/driver/export-mmb.js:783-788 (fm3-csm-rate rests as TIE), :922-944 (GATE eighths vs NOTE_ON_EX), :1695-1702 (hold sentinel), :445-455 (W_MMB_CURVE_LOWERED), :522-548 (W_MMB_DYN_BAKED), :992-1001 (loop count)
- Rule: The stream carries the IR as written.
- Exception: The rate track's rests are TIEs; a gate that is an exact eighth is sticky state and any other rides the note; a macro value of −32768 / −128 is moved one step off the hold sentinel; a curve the driver lacks is lowered; a slot-fed macro param is baked; a count over 255 is refused.
- Evidence: In order: driver.md §9 (a REST would key CH3 off under the formant track — the chip's shared channel); opcodes.md §4 (NOTE_ON stays a two-field read, bytes only where a value changes); mmb.md §15 with gate m4-macro-floor; the last three are rulings in language-open.md ('said at export', 'Macro-curve $slot params stay baked on MMB', 'A count past 255 is the MMB export's error') — already decided, not re-proposed.
- Proposal: Keep all six.

### driver 27 — Docs and comments that no longer say what the code does [history]

- Where: docs/mmb.md §11 ('28 operator params + ALG/FB'), docs/driver.md §10 (same), §13 ('Dynamic (val-slot) :from/:to/:rate/:len are dropped with a warning');  live/src/driver/export-mmb.js:826-829, :1665, :130 in mmb-voices.js ('Only FM channels 0..5 carry voices')
- Rule: The docs describe the present (CLAUDE.md).
- Exception: The coalescing rule needs 36 operator params + ALG/FB = 38 (mmb-voices.js:18-27). Slot-fed macro params are baked to the slot's init, not dropped (export-mmb.js:527-548). The :826 comment contradicts driver.md §7.1; :1665 is a SAMPLE_BANK heading left above buildMacroTable; planVoices has no channel test.
- Evidence: The cited lines against each other.
- Proposal: Rewrite the five passages in place; no code change.

## import

**Model.** claude-fable-5-2 on the importers. There is one shared model and one importer outside it. The model (import-song.js + import-shapes.js): each file is read into per-track monophonic notes at ticks ({tick, len, midi, vel, state | pre}), where a note's "state" is a list of MMLisp token strings; writeBody writes a run of notes, and three emitters wrap it (emitSong flat, emitPhrased a def per tracker pattern, emitStructured bars folded into (x n …) and defs). MIDI, VGM/NSF, MDX and MGS use it fully; the trackers use the note list and emitSong/emitPhrased but none of the shared shape writers; mucom (text to text, written 2026-06-25, three months before import-song.js) uses only PPQN, qstr, noteName and lineItems. Below the note list there is a second real model for VGM/NSF only: vgm-chips.js / nes-chips.js, each chip a register model emitting {t, kind: on|off|pitch|vel|tl} events. What has no model: the state tokens are untyped strings whose kind is recovered by regex and def-name prefix; FM patches have two raw shapes ({mul, rs} in slot order vs {ml, ks} in operator order); register-byte-to-word decoding and level-to-:vel are rewritten per importer; trackerToMmlisp and mucom's renderOps are single closures over 40-50 mutable fields with chips and part kinds as booleans.

**Not read.** Read closely: import-song.js (emitters, stateChange, the def/fold plumbing — not estimateGrid/bestBars' internals, lines 442-600 and 858-940, nor vibratoOf/assignBends' fitting, 1110-1320), import-shapes.js, the headers and emit ends of every song importer, import-mucom.js's top-level outline and the level / length / voice / register helpers, import-tracker.js's outline, its per-channel loop's state block and effect dispatch, import-fm-voices.js's writers. Outline and greps only: import-vgm.js's body (parseVgm, vgmToMmlisp 1047-1640, rhythmTracks, dacTrack, chipPcmTracks), vgm-chips.js and nes-chips.js chip by chip, import-midi.js's lane splitting and GM role tables (373 lines of GM mapping not compared with machine/chips/gm-names.js beyond its imports), import-mdx.js / import-mgs.js track players (playTrack), import-timing.js. Not opened beyond imports/exports: import-dmf.js, import-fur.js (782 lines of format parsing), import-nsf.js + cpu6502.js, import-sf2.js, import-resynth.js, voice-estimate.js (+ worker) — so duplicated analysis code between import-resynth.js and voice-estimate.js (both define a local `dB`, a note-name table and pitch detection) is seen by grep only, not confirmed as the same algorithm. Not run: no importer was executed; the claim that import-mgs.js:747-750 equals opllVoiceDef2op is from reading both bit layouts, not from comparing output. Not checked: tools/scripts/check-import-*.mjs beyond their option use, so which proposals a gate would hold is stated only where memory says so. score-port.js was read only where it mirrors an importer table (lines 63, 78, 2128-2231 by grep).

### import 1 — mucom is the one importer outside the song model [history]

- Where: live/src/import/import-mucom.js:1-13, 276 (tokenizeBody), 1654 (renderOps), 2528 (mucomToMmlisp);  import-song.js:1-16
- Rule: A song import reads its file into the timed note list and import-song.js writes it (MDX and MGS, also driver MML with loops, are played out, repeats unrolled, then folded again by emitStructured: import-mdx.js:11-15, import-mgs.js:10-12).
- Exception: mucom translates MML text to MMLisp text op by op, keeping the source's own loops, macros, l-lengths and line breaks. It therefore owns a second copy of everything the back end does: length tokens, the :len run rule, bar marks, loop-head state restating (RUNTIME_FIELDS / RUNTIME_STATE / stale / crossPassesDiffer vs emitStructured's head/around/baked), def registries, level to :vel.
- Evidence: git: f161a268 (2026-06-25) adds import-mucom; emitSong first appears 6cea50e2 (2026-10-05), emitStructured 3775f6d7 (2026-10-07), MDX/MGS 0455f187 (2026-10-25) built on the back end. live-app.md first-pass note records 'The mucom importer alone does not go through import-song.js' song'. There is also a reason that is not history: the text road keeps the composer's own loops and *macros as written (docs/guide.md:1890 'loops, breaks and the last L become the loop point') where play-then-fold would re-derive them, and language-open.md:35 relies on 'mucom writes a loop holding L out'. Which weighs more is the owner's call.
- Proposal: Not a rewrite to propose blind (3,004 lines A/B-held against mucom88, memory project-mucom-importer-ab). Decide the rule first: either 'an MML source keeps its own structure' (then mucom is the model case and stays; MDX/MGS are compiled bytecode and differ for that reason — say so in import-song.js's header) or 'every import is played and folded' (then mucom's parser feeds notes+state to emitStructured and renderOps' loop/state half goes). Either way the copies listed in the separate findings below (length tokens, LEN_RUN, DT sign, def-fm writer, register readers) can go to their owners without touching the road.

### import 2 — Three emitters; which one runs is decided by importer and by a checkbox, and the flat one contradicts the fold ruling [history]

- Where: import-song.js:324 (emitSong), 363 (emitPhrased), 946 (emitStructured);  callers import-mdx.js:784, import-mgs.js:1023, import-midi.js:778, import-vgm.js:1663, import-tracker.js:2123-2175;  app.js:2134 (STRUCTURE_FIELD), app.js:1562 ('One def per pattern')
- Rule: Imports always fold repeats (memory feedback-imports-always-fold): one writer, emitStructured.
- Exception: emitSong (no folding) is reachable from the page through the MIDI / VGM / NSF dialogs' 'Fold repeats' checkbox and the tracker dialog's 'One def per pattern' checkbox; MDX/MGS pass structure:true always, so their `options.structure === false` branch is reached only by tools/scripts/check-import-mdx-mgs.mjs. One real rule sits beside it: a VGM with no bars has nothing to fold by (import-vgm.js:1660-1663).
- Evidence: feedback-imports-always-fold.md: 'the user never unticks it… an import option with one sensible answer gets no dialog'; that memory keeps the MIDI/VGM dialogs for tempo, not for this checkbox. The MDX/MGS dialog was removed on 2026-10-26 but the option stayed in the functions.
- Proposal: Fold into the rule: drop the two checkboxes and the `structure` / `phrases` options; emitSong stays only as emitStructured's no-bars case (VGM as written times) and stops being exported. The check scripts that assert on flat output then assert on the folded one or call writeBody's level directly. Meets the VGM ruling: nothing about beats is re-estimated.

### import 3 — emitPhrased is an earlier, weaker fold kept beside emitStructured [history]

- Where: import-song.js:363-425;  import-tracker.js:2136-2175
- Rule: Repeats fold one way: units, back-to-back runs as (x n …), (x n A (break) B), recurring runs as defs, state restated at a head (emitStructured, import-song.js:606-1100).
- Exception: A tracker song is cut at pattern edges, each segment a def deduplicated by text, and only a run of the same name becomes (x n name) (import-song.js:404-408). No break form, no fold across or inside patterns, its own state-restating (every def states voice/oct/vel whole).
- Evidence: 26308499 (2026-10-05, 'DefleMask modules, each pattern a phrase') predates 3775f6d7 (2026-10-07, emitStructured). The tracker importer never calls emitStructured.
- Proposal: One owner at emitStructured: let a song give its unit bounds (pattern edges instead of bar ends) and a def namer (`<channel>-pNN`), then emitPhrased and the segment-cutting at import-tracker.js:2136-2172 go. Output changes (more folding), so it is a behaviour change to confirm, held by check:import-tracker and the Furnace A/B (targets.md § Tracker imports).

### import 4 — The song model's state is untyped strings; kinds come back by regex and def-name prefix [convenience]

- Where: import-song.js:620-624 (switchKind), 1342-1344 (DEF_TARGET, macroTarget), 652 (NONE_MACRO), 958-959 (baked);  import-shapes.js:164-180 (CURVE regex, macroName);  import-mgs.js:652 (re-parses its own `(glide …)` text)
- Rule: A switch a note carries has a kind (a word, a macro on a target, a glide, a voice/sample name) known where it is made.
- Exception: The importers push finished text; the back end recovers the kind from the text: a leading ':' is a word, '(macro :x' a macro, and a bare name is a macro on :vel / :vol / :pitch if it starts `env-` `trem-` `pcm-fade-` / `vol-` / `vib-` `bend-`, else 'the voice'. hoistMacros parses emitted macro text with one 200-character regex to name it; MGS regex-parses a glide token it wrote to transpose it.
- Evidence: Comments state the convention as the mechanism: import-song.js:616-619 ('by its name… by its target… any other name — the voice or the sample'), 1341 ('A def names its target by its prefix'). A def an importer names outside the five prefixes (tracker's `ins-`, `pitch-`, `wave-`; MGS's `mgs-v`, `wmac-e`) falls to kind 'name' and is treated as the voice.
- Proposal: Fold into a rule: a state item is {kind, text} (kind given by whoever builds it); switchKind, DEF_TARGET, NONE_MACRO, isGlide and the CURVE regex become field reads, and def names stop carrying meaning. No output change; check-snapshot does not cover imports, so hold it with tools/scripts/import-snapshot.mjs before/after.

### import 5 — Channel kind read off the channel's name in the back end [copy]

- Where: import-song.js:99 (`shots = /^(pcm|rhythm)/`), 958 (`tr.channel.startsWith("pcm")`), 93-96 (FM_DESTS / PSG_DESTS / PCM_DESTS = md's)
- Rule: What a channel is comes from the target's channel table (target.partOf(h).kind — destsFor, a few lines above, does exactly that).
- Exception: The writer decides 'a shot, not tied over a bar' and 'a bare name is a sample bound at compile' from the channel's name prefix; and md's destinations are exported as constants, used only by import-tracker.js:519-526, 579 for a YM2612 + SN76489 module.
- Evidence: machine/targets.js is the channel table (CLAUDE.md map: 'a target is its chips and a channel table (name → chip, part, voice)'); destsFor at import-song.js:56 already reads kinds from it. A sample channel not named pcm*/rhythm* (fc's dpcm, pce's dda) misses both tests.
- Proposal: One owner at the target: a track carries its part (or `shots` / `binds` flags set by the importer from target.partOf), the two name tests go; import-tracker calls destsFor(targetProfile(a.target)) and the three md constants go.

### import 6 — The :len run rule is written twice with different thresholds [copy]

- Where: import-song.js:253 (LEN_RUN = 4, setLens);  import-mucom.js:1139 (LEN_RUN = 3, lenFor)
- Rule: A run of N or more notes of another length is written under a :len of its own.
- Exception: N is 4 for every import through the back end and 3 for mucom; mucom's version also has its own LEN_NEUTRAL list of 27 op names a run passes through.
- Evidence: Both comments describe the same rule (import-song.js:250-251, import-mucom.js:1136-1138).
- Proposal: One constant exported from import-song.js; mucom imports it (its neutral-ops list is its op model's and stays). Changes mucom output where runs are exactly 3.

### import 7 — Length token writers and readers [copy]

- Where: import-song.js:36 (lenToken: ticks → `4` `8.` `3/2` `Nt`);  import-mucom.js:143 (lengthToken), 168 (lengthClocks), 2347 (tokenTicks: token → ticks);  outside the area the same pair at editor/edit-tools.js:146-180 and the reader at lang/compile/length.js:137-149
- Rule: Ticks ↔ a length token is one function pair beside the compiler's reader (lang/compile/length.js).
- Exception: mucom converts clocks to a token itself and parses its own tokens back to ticks (tokenTicks) for the reverb echo; the editor has a third pair with its own WHOLE = 384.
- Evidence: import-mucom.js:2346 'Ticks of a length token as lengthToken writes them'; edit-tools.js:146 'const WHOLE = 384'. mucom's dot arithmetic (floor per dot on the clock grid) is the format's and stays; the tick → token step after it is lenToken's.
- Proposal: One owner at lang/compile/length.js (reader already there; add the writer, i.e. move lenToken down). import-song re-exports it, mucom's lengthToken ends in it, tokenTicks becomes the compiler's reader, edit-tools uses both.

### import 8 — Note-name table and midi → name/octave written again beside the owner [copy]

- Where: owner import-song.js:29-33 (NOTE_NAMES, octOf, noteName);  copies import-mgs.js:79 (and 713: `Math.floor(midi / 12) - 1`), import-resynth.js:340, 377, 434, voice-estimate.js:442-443;  a `cs`-spelled variant import-tracker.js:235, 870. Outside the area: port/score-port.js:78, lang/compile/length.js:344, lang/compile/notes.js:916, editor/edit-tools.js:466, editor/value-fields.js:35
- Rule: A MIDI number's name and octave come from one function (ir/pitch.js has the inverse, pitchToMidi, and no name table).
- Exception: Nine literal copies of ["c", "c+", …] across the toolchain, four in import/; import-mgs.js imports noteName/octOf and still keeps its own table.
- Evidence: grep of the literal; import-mgs.js:73 imports noteName, octOf from import-song.js and line 79 redeclares NOTE_NAMES.
- Proposal: One owner at ir/pitch.js (midiToName / octave beside pitchToMidi); every layer above imports it. Likewise hz → MIDI (`69 + 12·log2(hz/440)`): vgm-chips.js:15 pitchOf is the importers' owner, rewritten at import-resynth.js:341, voice-estimate.js:165, 347 and in port/wave-port.js:176 and three chips — the inverse of ir/pitch.js midiToHz, belongs beside it.

### import 9 — dB → :vel is written inline in every importer [copy]

- Where: owner-shaped: vgm-chips.js:532 (velOfDb), 813 (dbOf). Inline copies: vgm-chips.js:171, 292, 492;  nes-chips.js:62, 311, 448, 500 (three local `velOf` of the same shape as vgm-chips' 632);  import-vgm.js:1286, 1561, 1696, 1982, 2002;  import-mdx.js:431, 761;  import-mgs.js:454;  import-mucom.js:1460, 2109, 2464-2465;  import-tracker.js:243 (linDb), 802, 1371-1374, 1604-1605
- Rule: A level in dB below full is :vel 15 + dB / VEL_DB_PER_STEP (and :vol VOL_UNITY + dB / VOL_STEP_DB), rounded to the eighths :vel holds — ir/levels.js has the constants and the forward direction (velSteps, faderSteps) but no inverse.
- Exception: About 25 sites compute it by hand, with three roundings (whole, eighths, quarters), literal `/ 2` instead of the constant in a third of them, and clamps that differ (0..15, 1/8..15, none).
- Evidence: ir/levels.js:15, 64-79 exports VEL_DB_PER_STEP, VOL_STEP_DB, VOL_UNITY, velSteps, faderSteps only. Whether the differing roundings are meant (a chip finer than :vel's steps written in eighths: import-tracker.js:1357-1358) or drift is not said at most sites.
- Proposal: One owner at ir/levels.js: velOfDb(db, {grain}) and volOfDb(db) as the inverses of velSteps / faderSteps; the importers pass dB. Rounding differences surface as an explicit argument, to be confirmed one by one (these are ear-matched: commit after the user checks).

### import 10 — Each chip's dB-per-step repeated as literals; machine/ already has it on the part [copy]

- Where: import-tracker.js:104-107 (LOG_COLUMN: pce 1.5, ssg 3, sn76489 2, opna-rhythm 0.75, opll 3), 1373;  import-mdx.js:68-69 (TL_DB 0.75, VEL_DB 2);  import-mucom.js:91 (RHYTHM_DB_PER_STEP), 2082-2090 (the SN's measured levels, used for an SSG part), 2098;  vgm-chips.js:292 (3), 492 (1.5), 554 (1.5), 796, 990 (0.75);  import-vgm.js:1286, 1561 (0.75 / 2);  import-resynth.js:329, 430;  import-fm-voices.js:665
- Rule: A part's level ladder is its `level: { stepDb, steps }` (machine/chips/parts.js:17; opn-fm.js:14, huc6280.js:36, ssg.js:12, sn76489.js:19, ym2413.js:196-197, rhythm-rom.js:15, ym2151.js:29).
- Exception: The importers name the chip and write its step again; import-mdx.js even redefines :vel's 2 dB as its own VEL_DB.
- Evidence: The values match the parts' one for one. One mismatch worth a look: vgm-chips.js:492 reads the OPLL's 4-bit volume at 1.5 dB a step where ym2413.js:196 says 3 — a different register scale or a slip; unclear from the code.
- Proposal: One owner at the part: importers read chip part `.level.stepDb` (the source chip's part, wherever the channel lands) and ir/levels.js's constants; LOG_COLUMN keeps only `oldScaling`. Settle vgm-chips.js:492 against a YM2413 VGM's register log.

### import 11 — Seven def-fm writers [copy]

- Where: import-fm-voices.js:502-531 (buildMmlispVoiceFromDmp) + 631 (fmVoiceDef);  import-mucom.js:2492-2507 (voiceToDef);  voice-estimate.js:438-449 (patchToDef);  import-tracker.js:681-695 (opllVoice, 2-op);  import-mgs.js:741-751 (fmVoice, 2-op);  machine/chips/ym2413.js:152, 160 (opllVoiceDef, opllVoiceDef2op);  editor/def-templates.js:14 (fmDefText, driven by ir/fm-words.js);  also port/voice-port.js:236, 304
- Rule: A voice's words → def-fm text is one function over the FM word table (ir/fm-words.js; editor/def-templates.js fmDefText already is that: 'Map IR word → value … laid out the family's way').
- Exception: Each importer formats operators by hand with its own word list, order, padding and clamps. import-mgs.js:747-750 decodes the OPLL's eight voice bytes bit by bit and formats them — exactly ym2413.js voiceWords + opllVoiceDef2op, which import-vgm.js already calls for the same bytes. Two raw patch shapes feed them: {mul, rs, …} in hardware slot order (import-fm-voices, tracker, vgm-chips, mdx) and {ml, ks, …} in operator order (mucom, voice-estimate).
- Evidence: ym2413.js:107-120 voiceWords reads the same bits as import-mgs.js:747-750 (b0: AM/VIB/EG/KSR/ML; b2: KSL/TL; b3: KSL/WS/FB; b4-7: AR/DR, SL/RR). fmDefText's header says it is the family's layout. CLAUDE.md lists ir/fm-words.js as 'the FM words: a channel's and an operator's, their register fields'.
- Proposal: One owner: fmDefText (move it down to ir/ or machine/chips beside fm-words so import/ and port/ may import it; editor is above neither). Importers build a Map of words → values; import-mgs calls opllVoiceDef2op(name, d); tracker's opllVoice builds the 8 bytes or the word map. Output text changes in spacing/order only — check by compiling both and comparing IR.

### import 12 — Register byte → words decoders, one per importer; machine/ has only the encoders [copy]

- Where: import-mucom.js:2319-2343 (opRegTokens, rawRegTokens: OPN), 2851-2890 (parseVoiceDat);  import-mdx.js:465-485 (regWords: OPM, with DT_WORD and OP_OF_SLOT), 130-145;  vgm-chips.js:48-70 (opnChip voice), 131-170 (opmChip);  import-tracker.js:264-280 (fmOpWords);  import-mgs.js y handling (~820-840);  import-fm-voices.js (five format parsers). DT sign: import-fm-voices.js:70, import-mucom.js:2481, import-mdx.js:463 against machine/chips/opn-regs.js:144 (detuneFromReg)
- Rule: A chip's register layout is its chip module's (machine/chips/opn-regs.js encode30/60/80/B0/B4, ym2151.js:118-130, ym2413.js voiceBytes/voiceWords; field names in ir/fm-words.js FM_OP_REGS).
- Exception: The inverse (a register write → the words it sets) is written out as a switch in each importer that meets a `y` command or a register log; slot order [1,3,2,4] is restated in three of them; the 3-bit DT → signed conversion exists four times.
- Evidence: opn-regs.js exports encoders and detuneFromReg only; ym2413.js is the one chip with both directions (voiceBytes / voiceWords) and the one whose reader the importers do share.
- Proposal: One owner per chip beside its encoders: `opnRegWords(reg, val)` in opn-regs.js and `opmRegWords` in ym2151.js returning [[word, value]…]; mucom's and MDX's `y`, the tracker's 11xx-1Dxx and the VGM chips' voice() read through them; dtFromReg / DT_WORD / the local copy go to detuneFromReg.

### import 13 — The tracker importer uses none of the shared shape writers [history]

- Where: import-tracker.js:721-880 (onFrames, env's local `arr`), 1585-1630 (levelToken writing `(linear a..b :len Nt)` stages), 935-972 (vibDef, insPitchDef);  against import-shapes.js:47 (frameVector), 76 (lineItems: 'every importer's one way to write a level that moves'), 132 (levelMacro), 184 (hoistMacros), 215 (assignEnvelopes) and import-song.js:1227 (assignBends)
- Rule: A level or pitch that moves is written through import-shapes.js (runs as value + wait, straight spans as one linear, a def when written twice).
- Exception: The tracker writes every macro step as an item, places #sus / #rel itself, builds linear stages by hand and names its defs by instrument — it imports only defTable from import-shapes.js. MIDI and VGM use assignEnvelopes/assignBends, MGS levelMacro/frameVector, MDX hoistMacros, mucom lineItems alone.
- Evidence: import-shapes.js:66 claims the one way; import-tracker.js:71 imports `{ defTable }` only. The tracker importer (2026-10-05) predates import-shapes' writers (MDX/MGS, 2026-10-25).
- Proposal: Fold into the rule: tracker's `arr` → frameVector (it has the #sus mark; add #rel there), levelToken → lineItems with unit 't'. Output gets shorter vectors with the same frames; hold by the Furnace A/B's level score (targets.md: FM 99.1%, PSG 98.0%).

### import 14 — Defs keyed by content: defTable has three users, the rest keep their own maps [copy]

- Where: owner import-shapes.js:15 (defTable: of(key, make), uniq). Own maps: import-vgm.js:~1640-1650 (voices, opllDefs, waveDefs, waveMacs, lfoDefs — Maps keyed by content), import-shapes.js:215 (assignEnvelopes' env-NN) and import-song.js:1227 (assignBends) with their own numbering;  import-mucom.js:2691 (lfoRegistry, envRegistry, echoRegistry, pcmRegistry), 2511 (buildVoiceLabels);  import-song.js:388-396 (emitPhrased's byText / names);  import-fm-voices.js:613-616. Name slugs: import-fm-voices.js:488, import-tracker.js:547, voice-estimate.js:439, import-resynth.js:489, import-sf2.js:389, import-mucom.js:2470
- Rule: A def an import writes is keyed by its content, named once, uniquely (defTable).
- Exception: Only MDX, MGS and the tracker use it; six slug functions turn a file's name into a def name, each with a slightly different character set and fallback.
- Evidence: import-shapes.js:7-14 header for defTable; grep for `defTable(`: import-mdx.js:492, import-mgs.js:675, import-tracker.js:654.
- Proposal: One owner at defTable (plus one `slug` beside it): VGM's five maps, assignEnvelopes / assignBends and mucom's registries become defs.of(...) calls. Names an existing score depends on do not change if each keeps its prefix.

### import 15 — Machine tables restated in the importers [copy]

- Where: import-tracker.js:183 (PCE_NOISE_BASE 'chips/huc6280.js NOISE_NOTE_BASE'), 197 (FC_NOISE_BASE 'chips/rp2a03.js NOISE_NOTE_BASE'), 236 (FC_DUTIES 'chips/rp2a03.js DUTIES'), 206 (GB_WAVE_COL) = vgm-chips.js:617 (GB_WAVE_LEVEL, same values reordered), 135-136 (OPN F-number formula;  ir/pitch.js fnumBlockOf);  import-vgm.js:102-103 (WHITE_HZ, NOISE_RATE_OF {white0: 9, white1: 18, white2: 31}) = port/score-port.js:63 (RATE_OF_WHITE) = machine/targets/pc88.js:19 (msx.js:21 has 16 for white1);  import-mucom.js:30-34 (part letter → channel names), 56-57 (FM_FNUM, SSG_PERIOD);  import-nsf / nes-chips.js:532 (`clock = 1789773`, rp2a03.js:26 CLOCK unexported);  import-mgs.js:639 (3579545 / 72)
- Rule: A chip's constants are its chip module's; a target's `:mode` → rate map is the target's.
- Exception: The tracker names the owning file in a comment and copies the number while nes-chips.js and vgm-chips.js import the same constants (NOISE_NOTE_BASE, DUTIES, DMC_RATES) from rp2a03.js. import-vgm's white → noise-rate map is pc88's, applied on any target 'where a noise is a rate'.
- Evidence: The comments cite the owner (import-tracker.js:183, 197, 236). mucom's FM_FNUM / SSG_PERIOD / PCMNMB are the driver's own tables (music.asm), a format's facts, not copies — they stay.
- Proposal: One owner at machine/: import the three constants; GB's NR32 levels exported from lr35902.js; the white → rate map read from the target's modes table (targets/pc88.js, msx.js) by both import-vgm and score-port; export the clocks the importers restate.

### import 16 — Importers still convert between machines; score-port owns that [unclear]

- Where: import-song.js:74-91 (standInsLoud, ROM_STAND_IN, standInOn, loudDefs);  import-vgm.js:99 (STAND_IN), 1287-1310 (nearestRomVoice onto a ROM-voice chip, opllVoiceDef as 4-op, stand-ins), 939, 1049 (`options.target ?? "md"`), 908 (defaultVgmOptions(a, target)), 839 (vgmDests(target));  import-tracker.js:77-99 (CHANNEL_KINDS, OWN_CHIPS), 119 (STAND_IN), 439-545 (trackerDests(target), defaultTrackerOptions(a, target)), 657-670
- Rule: One road: every song import writes its own machine's score; any other machine is that score converted (targets.md § Machine conversion rulings: 'Open onto X ≡ Open + Convert').
- Exception: vgmToMmlisp and trackerToMmlisp still take any target and carry what a foreign target needs (stand-in voices per channel kind — two STAND_IN tables with different entries — 4-op voices onto ROM chips, OPLL voices read as 4-op, DT2 dropped off x68k). The page calls both with `target: a.target` only (app.js:1583, 1628, 1800) and converts through portScore (app.js:1654-1660); the check scripts still call them onto other targets (check-import-vgm.mjs:38-110).
- Evidence: Ruling: targets.md 'One road'. Part of this is still needed under the ruling — a file whose chips no one machine has (OPL, arcade PCM, a mixed module) lands on 'the machine that keeps the most notes' (import-vgm.js:829, import-tracker.js:429) and its foreign chips need stand-ins there. What is not needed is the rest: a chip that has a machine being written straight onto another.
- Proposal: Settle by enumerating the (source chip, target) pairs analyzeVgm / analyzeTracker can return as a.target: pairs outside that set are dead copies of score-port (voice-port.js already has the OPLL ↔ 4-op and ROM stand-in conversions, and cites import-song.js ROM_STAND_IN at voice-port.js:45) — then drop the `target` parameter, keep one STAND_IN table in import-song.js, and move the checks that import onto a foreign target to Open + portScore.

### import 17 — import-to-midi goes through SMF bytes [convenience]

- Where: import-to-midi.js:1-6, 24-25 (exportMidi → parseMidi → analyzeMidi → midiToMmlisp);  midi/midi-plan.js
- Rule: One road onto :target midi for every importer (the header's own words) — a rule, and a good one.
- Exception: The road serialises the plan to a Standard MIDI File and parses it back to reach the MIDI import's beat / fold / bend code, rather than handing midiToMmlisp the events.
- Evidence: import-to-midi.js:4-6 'that score goes through the MIDI export and the MIDI import — one road for every importer'. No docs or memory say the byte round trip itself is wanted.
- Proposal: Keep the road. Lower priority: parseMidi's result shape as the hand-off (midiPlan → the parsed-events shape) removes the encode/decode, but only worth doing if import-midi is being reworked anyway.

### import 18 — trackerToMmlisp: one 1,622-line function, a 781-line per-channel loop inside it [history]

- Where: import-tracker.js:554-2176 (function), 1298-2079 (`for (const ch of used)`), 1631-1964 (row walk), 1655-1728 (effect dispatch), 745 (env with ten positional parameters: i, nz, onWave, fc, col, note, pceNoise, vm, level, ssgShape)
- Rule: A row walker: per channel, per order, per row — effects update state, a note snapshots the state. That shape is there and readable in the comments.
- Exception: The state is ~50 `let`s in one closure covering every chip at once (FDS modulation, SSG mixer/envelope, SN noise mode, OPM noise, 2A03 duty, PCE noise, VRC6 PCM…), chips are booleans (fcCh, gbCh, pceVol, ssgCh, snNoiseCh, fdsCh, opmNoiseCh, vrc6Ch; 76 such tests, 32 machine names in the file), and the effect dispatch is one else-if chain keyed on (code, chip boolean). FX_NAMES / FC_FX / PCE_FX / GB_FX already are tables, but only for naming the effects skipped.
- Evidence: Grown chip by chip against Furnace (targets.md § Tracker imports against Furnace, 2026-11-28, lists the per-chip work still open). live-app.md's first pass counts import-tracker's 40 machine names as 'whose work is machines by name'.
- Proposal: Fold into a table, not a rewrite: per source chip a record {state0, fx: {code → (state, val)}, atNote(state, row) → tokens, level: part.level} beside CHANNEL_KINDS; the row walk dispatches common effects then the chip's. env's ten parameters become that record. The largest gain is that the open per-chip items in targets.md (NES / GB / PCE / OPM / AY slides) each become one record's entry. Human-guided and ear-checked; no gate covers pitch/level beyond ab-furnace.mjs.

### import 19 — mucom's two large functions have a shape; their state lists are hand-kept [history]

- Where: import-mucom.js:276-825 (tokenizeBody: a character loop, 42 top-level branches), 1654-2076 (renderOps: `switch (op.t)`, 39 cases), 1529 (RUNTIME_FIELDS), 1533 (RUNTIME_STATE), 2691 (the ctx literal, ~40 fields), 2100, 2111 (ssgFader / adpcmFader = ctx.isSsg / ctx.isAdpcm), 2082-2090 (ssgRegVel on the SN's measured levels)
- Rule: Tokenise to ops, then render ops against one context — a real two-pass shape (the op list is mucom's model).
- Exception: What is 'state a loop pass can leave stale' and 'state a macro carries on' are two string lists of ctx field names kept by hand beside a ctx built in one 600-character literal; part kind is four booleans (isSsg, isPcm, isAdpcm, fm3Op; 69 tests). ssgFader / adpcmFader are named predicates that only return a boolean — leftovers of when md was the written target; ssgRegVel still maps an SSG level onto the Mega Drive PSG's measured ladder although the score is :target pc88 (it survives at 2183 for envelope steps).
- Evidence: import-mucom.js:4-6 'written as a :target pc88 score… another machine is that score converted'; 2078-2082 comment still explains the Mega Drive attenuator; 2092-2096 'pc88: an SSG part's level is its fader'.
- Proposal: Keep the two-pass shape. Small folds: the ctx as a declared table of fields each tagged {runtime, carried} from which RUNTIME_FIELDS / RUNTIME_STATE derive; drop the two predicate wrappers; settle whether ssgRegVel's SN ladder at 2183 is right for a pc88 SSG envelope (ear-checked: needs the mucom88 A/B, tools/scripts/ab-mucom88.mjs) and if not, use the SSG part's 3 dB ladder through the shared dB → :vel.

### import 20 — VGM/NSF: one chip-reader model, mostly held; the same local helpers repeated inside it [copy]

- Where: vgm-chips.js:23-28 (the event contract), 34-1087 (opnChip, opmChip, snChip, ayChip, opllChip, oplChip, pceChip, gbChip, sccChip, rhythmChip, pcmChips);  nes-chips.js:31-586;  import-nsf.js:34-36;  import-vgm.js:122-559 (parseVgm, 437 lines), 1047-1667 (vgmToMmlisp, 620 lines)
- Rule: A chip is a register model that calls ev(channelKey, {t, kind, …}); NSF is a 6502 producing writes for the same readers (CLAUDE.md: 'its writes read by nes-chips.js'). This is the importers' cleanest model.
- Exception: Inside it each chip function redeclares `velOf` / `vel` / `hz` closures of identical form (nes-chips.js:62, 448; vgm-chips.js:632, 722) while dbOf (vgm-chips.js:813) exists and is not exported; the readers reach up to synth/ for one chip (vgm-chips.js:13 imports synth-gb.js's Apu — import sits above synth in the layer order, so legal, but it is the one reader that runs an emulator instead of reading registers).
- Evidence: The contract comment at vgm-chips.js:23-28; grep of `20 * Math.log10(v / ` in the two files.
- Proposal: Keep the model. Fold the per-chip level closures into the shared dB → :vel finding's owner. vgmToMmlisp's 620 lines are sequential stages (dests → notes → envelopes → voices → header → emit) that could be named functions, but the ruling 'restructuring VGM / NSF imports stays human-guided' (live-app.md:59) covers it: not proposed.

### import 21 — Timer B → BPM written per driver [copy]

- Where: import-mucom.js:258-266 (timerBToBpm: 832000 / ((256 − t) · C)), 456-464;  import-mdx.js:91 (4882.8125 / (256 − n)), 704-712
- Rule: A tempo from an OPN/OPM Timer B value is chip clock ÷ prescale ÷ (256 − TB) ÷ clocks per quarter.
- Exception: Each importer carries the formula with its chip's clock folded into a magic number (7.9872 MHz → 832000; 4 MHz → 4882.8125).
- Evidence: import-mucom.js:257-259 derives it in a comment ('(256 - t) * 2304 / 7987200 s'); machine/chips/ym2608.js:11 CLOCK = 7987200 and ym2151.js CLOCK hold the clocks; ir/pitch.js:64-67 has Timer A's pair (csmTimerPeriod / csmTimerHz) and nothing for Timer B.
- Proposal: One owner beside csmTimerHz in ir/pitch.js: timerBHz(tb, clock, prescale); the two importers divide by their clocks-per-quarter. Low gain (two sites); list it with the other chip-constant copies.

## outputs

**Model.** The area has one real model and several places with none. The model: everything outside the page reads either the IR through ir/timing.js (trackFlow, tempoMap) or the IR player's register log (captureRegisterLog), and a machine is its target profile (parts, chips, channel table) — export-vgm.js, stems.js, new-score.js and sample-bank.js mostly keep to it. Where it is missing: (1) midi-plan.js is a second player written by hand (paramLine = the word rule, macroWrites = the macro walk, its own song-length rule) that has already parted from the IR player; (2) the synth contract and worklet.js are the Mega Drive's shape (writeYM / writePSG / DAC, port 2 = PSG, the md PCM engine in the worklet) with the other machines as stubs and optional hooks; (3) score-port.js is a planner of ear-tuned heuristics — its constants are rulings, but beside them it names machines and parts where a part property already exists, and keeps chip facts and the note grammar of its own; (4) the note-stream token grammar (lengths, note names) has no shared owner outside the compiler, so the editor and the port each wrote one.

**Not read.** Read in full: midi-plan.js, midi-output.js, gm-output.js, export-wav.js, export-vgm.js, export-midi.js, stems.js, sample-bank.js, gm-render.js, worklet.js, synths.js, synth-midi.js, new-score.js, completion-names.js. Read in part: score-port.js (lines 1-135, 205-530, 820-890, 1228-1256, 1405-1425, 1508-1530, 2349-2392, 2444-2518; the rest — planRows' pools 530-820, the Porter's body 900-2340 — only by grep for machine, part and chip names, so a rule duplicated there without a name in it is not found); voice-port.js and wave-port.js (headers and the FDS/PCE section); snippet-port.js (1-135); ab-compare.js (1-120, 195-260); edit-tools.js (125-200 and greps); scope-pitch.js (1-60). Interface only (method lists, constants): synth-md, -pc88, -x68k, -msx, -pce, -fc, -gb — their DSP, gains (ear-tuned, presumably keep) and scope taps were not read, so the scope-lane finding should be checked against each before any edit. Not read: scope-trigger.js, gm-synth.js, gm-worklet.js, midi-input.js, mp4-mux.js, value-fields.js / completion-sources.js beyond their word lists, vector-editor.js, pcm-editor.js, playhead.js, brackets.js, mmlisp-mode.js, catalog-list.js, fm-def.js, def-templates.js, and app/ (lessons, archive, recent-files, source-folder, share-files, ai-bridge, offline-cache, theme-colors, ab-snapshots, compile-worker, i18n, tutorial) — a grep found no machine or chip named in app/. Docs: the memory files (live-app, targets, language-open) were read; docs/language.md, ir.md, driver.md, mmb.md, pcm.md and driver-decisions.md were not opened, so section citations are those the code comments give. Nothing was compiled or run: the midi-plan differences from the player (sweep freed by `+`, float sweep steps, the MUL clamp) are read from the code and not reproduced on a score.

### outputs 1 — midi-plan's paramLine is a third word rule, and it has parted from the player's [copy]

- Where: live/src/midi/midi-plan.js:135-187 (against live/src/player/ir-player-words.js:197-210, 444-473 and ir-player-shared.js:55)
- Rule: A word's write is one rule: set / + / * / $slot on the value held; a sweep holds the word's slot and only a value, a sweep or a stop frees it (SLOT_FREEING); a sweep's frame value is the driver's integer step where the driver has the curve.
- Exception: paramLine drops a running sweep on every event of the target (line 160 `sweep = null`, so a `+`, `*` or `$slot` ends it); it always samples the float curve with its own phase formula (line 154) and never the driver's integer step (sweepFrameValue); PARAM_MUL has no 0..0xffff clamp on the factor and does not round the value held (166-168).
- Evidence: Code. live-app.md 'Slots' and 'One word, one rule' state the rule; live-app.md's survey section already lists 'the word rule is written three times'. Not run: the differences are read from the code, not reproduced on a score.
- Proposal: One owner in ir/ (midi/ sits below driver/ and player/, so it cannot import mmb.js's sweepFrameValue): a pure `wordValue(cmd, args, cur, slotAt)` and a sweep stepper (frame -> value, which commands free it), called by _writeValue, drv-player's reads and paramLine. paramLine then keeps only what is MIDI's: the points list and `forced`. Behaviour change (the three differences above) to be confirmed first.

### outputs 2 — macroWrites is a second macro walk beside the player's _macroSteps [copy]

- Where: live/src/midi/midi-plan.js:217-329 (against live/src/player/ir-player-macros.js:214 _macroSteps)
- Rule: A note's macro (steps / curve / stages, loop, release, wait, key-off) plays one way; the player's generator `_macroSteps` is 'a generator every target shares'.
- Exception: midi-plan walks steps, curves and stages itself, in ticks, with its own release rule (285-289), budget (311-313) and `share` (308). Its comments name player functions that no longer exist (`_scheduleMacroImpl` line 216, `_fmLiveVolAt` line 476), so it has not followed the player's restructuring.
- Evidence: Code; grep finds no `_scheduleMacroImpl` or `_fmLiveVolAt` in live/src. live-app.md 'A sweep and a macro step one at a time'.
- Proposal: Move the generator's pure part (spec, gate, clock -> {t, value}) to ir/ beside macroFrames (ir/timing.js:312, already a third partial reading of the same specs) and have the player, midi-plan and macroFrames read it. Large; take after the word rule. Until then at least correct the two stale references.

### outputs 3 — The macro scale is written again [copy]

- Where: live/src/midi/midi-plan.js:98-101
- Rule: A macro's sample scaled by a slot is ir/curves.js scaleMacroSample (line 421), 'so the players agree bit for bit'.
- Exception: midi-plan has its own scaleSample (rounds inside, same arithmetic).
- Evidence: ir/curves.js:417-425; drv-player.js:1013 and ir-player-macros.js:203 both import the owner.
- Proposal: Import scaleMacroSample (round at the call, as the player does). No-change tidy.

### outputs 4 — The song's loop length is ruled twice, with two different caps [copy]

- Where: live/src/midi/midi-plan.js:611-625 (LCM_CAP_TICKS line 73);  live/src/player/ir-player.js:1545-1563;  gcd/lcm at midi-plan.js:94-95, player/ir-player-shared.js:127-140, lang/mmlisp-eval.js:124
- Rule: A looping song goes round from the latest loop start (or the last one-shot's end) every LCM of its tracks' loops.
- Exception: midi-plan computes it in ticks and falls back to the longest loop past 1024 bars; captureRegisterLog computes it again in seconds and stops at maxSec 1200. A song whose LCM is between the two is one length as a VGM/WAV and another as a .mid. gcd/lcm exist three times.
- Evidence: midi-plan.js:612 cites 'ir-player captureRegisterLog' as the rule it repeats.
- Proposal: One `songLoop(tracks)` in ir/timing.js beside trackFlow returning { loopStartTick, periodTicks } and the one cap; the capture keeps only its measuring of the period in seconds. The cap's value (bars or seconds) is the user's to pick.

### outputs 5 — The plan's tempo map is rebuilt from its own MIDI bytes [copy]

- Where: live/src/render/gm-render.js:30-53 (planClock)
- Rule: The tempo at a tick is ir/timing.js tempoMap; midiPlan already holds it (midi-plan.js:630).
- Exception: midiPlan returns only the conductor's meta bytes, so gm-render decodes 0xFF 0x51 back into seconds-per-tick and rebuilds secAt / tickAt (microsecond-rounded).
- Evidence: Code.
- Proposal: midiPlan returns `secAt` / `tickAt` (its tempoMap, cut at endTick) on the plan; planClock goes.

### outputs 6 — GM level law and the drum channel written in three files [copy]

- Where: live/src/midi/midi-plan.js:69, 86-92;  live/src/midi/midi-output.js:44, 262, 389, 396;  live/src/midi/gm-output.js:20;  live/src/midi/gm-synth.js:97
- Rule: dB -> a 7-bit level is midi-plan's level7; the drum channel is DRUM_CH.
- Exception: midi-output's cc7Of repeats level7 (its comment says so) and writes `10 ** (x / 40)` twice more; DRUM_CH = 9 is declared in midi-plan and gm-output and written as a bare 9 in midi-output and gm-synth. velDb / faderDb are dB forms of ir/levels.js velSteps / faderSteps at stepDb 1.
- Evidence: midi-output.js:43 'as the plan writes it (midi-plan.js level7)'.
- Proposal: Export level7, a `gain7(v, db)` and DRUM_CH from midi-plan.js (or chips/midi.js); express velDb / faderDb as velSteps(v, 1) / faderSteps(v, 1) so the 2 dB ladders stay ir/levels.js's.

### outputs 7 — A MIDI drum track is told by its part's kind not being 'midi' [convenience]

- Where: live/src/midi/midi-plan.js:694-697;  also 689 and export-vgm.js:356, export-wav.js:256 (`target.sound === "midi"`)
- Rule: What a channel is comes from its part's declared property.
- Exception: `drums = c?.part.kind !== "midi"` infers channel 10 from the part being anything else; the three `target.sound === "midi"` tests are a declared property and fine.
- Evidence: chips/midi.js: midiDrums is kind 'sample' with no channel property; midiChannel's voice is its channel.
- Proposal: Declare the channel on the part (`midiChannel: (voice) => voice` on midiChannel, `midiChannel: () => 9` on midiDrums) and read it; DRUM_CH then has its owner too.

### outputs 8 — The voice name 'init-fm' is special-cased by literal [convenience]

- Where: live/src/midi/midi-plan.js:407
- Rule: A voice with no GM program is said once ('no GM program for …').
- Exception: The built-in init voice is left out of that note by name.
- Evidence: Code only; fmInitVoice lives in ir/fm-words.js.
- Proposal: Unclear whether wanted: either say it like any other voice (the plain rule) or read the name from where the init voice is defined. Settle with the user.

### outputs 9 — READ_NOTE_ARGS lists args MIDI does not read [unclear]

- Where: live/src/midi/midi-plan.js:76-83, 663-670
- Rule: What the file leaves out is said: 'the machine's own writes are left out'.
- Exception: fm3Op, opMask, rate, mode, baseRate are in the 'read' list though nothing reads them, so they are never said; the lists are hand-kept against the IR's NOTE_ON args.
- Evidence: Code; no doc says which note args count as the machine's own.
- Proposal: Settle which are structure (said never) and which are a machine's own (said); then derive the set from the args trackEvents actually reads rather than a second list.

### outputs 10 — pc88TailSec: the YM2608's registers read in the WAV export [chip]

- Where: live/src/export/export-wav.js:188-207, 290-291
- Rule: A one-shot ends when its last sound does; a chip's registers are its chip file's.
- Exception: export-wav decodes the YM2608's rhythm key ($10) and ADPCM-B start/stop/delta-N registers by address to find the tail, named for one machine; it is one of four one-shot tail rules (MD DAC: export-vgm.js:62-65, 322-336; PCM8: export-wav.js:281; pc88: here + 0.05 s; GM: gm-render.js:22-23, 114-119), each with its own constants.
- Evidence: The behaviour is the chip's (a shot plays its range out past the key-on write); its place is not. live-app.md's survey lists pc88TailSec as a machine named outside machine/.
- Proposal: A chip property `soundEndSec(writes)` on ym2608.js (rhythm + adpcm-b), summed over target.chips by the capture so `endSec` already includes it for the WAV, the VGM and stems alike; export-wav names no register. The MD and PCM8 tails could report through the same hook later.

### outputs 11 — The sample bank's kind is switched on in every consumer [history]

- Where: live/src/render/sample-bank.js:71-88;  live/src/export/export-vgm.js:354-386;  live/src/export/export-wav.js:264-274, 279-291;  live/worklet.js:211-218, 242-247
- Rule: A machine bakes its samples as its sample part says (part.bank).
- Exception: part.bank is a string ('adpcm' | 'pcm8' | 'frames' | 'mmb'); bakeSampleBank switches on it, wraps the result as { adpcm } | { pcm8 } | { frames } | { bank… }, and renderVgm, renderWavSamples and the worklet each switch again on which key is present (four branches each), calling setAdpcmBank / setFrameBank / setAdpcmRam / configurePcmRate by kind.
- Evidence: Code. Touches targets.md 'No kind-adapter registry' — that ruling is about a part's resolution (wave steps, pan), not the bank; flag it to the user as adjacent before acting.
- Proposal: The bake returns one object with what a host does with it — `load(player, synth)` and `vgm(capture)` (data block / stream) — defined beside each bake (adpcm-b.js, msm6258.js, the mmb bank), so the exports call bank.load / bank.vgm with no key tests.

### outputs 12 — The loop tiling and fade of the WAV are written three times [copy]

- Where: live/src/export/export-wav.js:53-77 (buildTimeline), 177-186 (tileEvents, wavEndSec), 210-218 (applyFade);  live/src/render/gm-render.js:66-76, 101, 121-124
- Rule: A looping song's WAV is intro + loop twice + a fade (4 s).
- Exception: buildTimeline tiles the writes; tileEvents tiles PCM8 events 'as buildTimeline tiles its writes'; gm-render states the same length and fade again with its own defaults (48000, 4).
- Evidence: export-wav.js:175-176 comment; gm-render.js header 'Its length is the WAV export's'.
- Proposal: One `wavSpan(loopStartSec, endSec, fadeSec)` -> { totalSec, fadeStartSec, tile(events) } and one applyFade in export-wav.js, used by buildTimeline, the PCM8 path and gm-render.

### outputs 13 — The synth contract is the Mega Drive's; every other synth stubs it [history]

- Where: live/src/synth/synth-pc88.js:113-116, synth-x68k.js:107-110, synth-msx.js:186-189, synth-pce.js:229-232, synth-gb.js:331-334, synth-midi.js:27-32 (and synth-fc.js);  live/src/export/export-wav.js:80-99, 149-160;  live/worklet.js:102-104, 186-196, 401-405, 505-510
- Rule: A synth takes a write (port, addr, data) and renders.
- Exception: The contract is writeYM + writePSG + setDacEnabled + setDacSample + setLpf; six synths carry four empty methods each, 'port 2 is the PSG' is tested in the worklet (two extra queues) and in buildTimeline (fmWrites / psgWrites), though only md has a port 2 of that kind. What other machines add is optional by presence instead (setRhythmRom?., setAdpcmRam?., takeWrite?., isDacWrite?., 'pcm8' in synth).
- Evidence: synths.js: 'their contract is synth-md.js's header'; the md synth was first.
- Proposal: One `write(port, addr, data)` on every synth (md routes its port 2 to the SN itself), the md-only abilities optional like the others'. The worklet's PSG queues and export-wav's psgWrites go. Output must not move: hold with check:snapshot --dump and the WAV render. Overlaps the players' survey (the 'psg' core name) — one change with it.

### outputs 14 — The worklet 'names none' but holds the Mega Drive's PCM and the X68000's PCM8 [history]

- Where: live/worklet.js:64-66 (the claim), 57-63, 74-76, 100, 106-125, 162-173, 356-359, 412-476, 517-527, 535-536, 607, 617
- Rule: 'Everything a machine has of its own is its synth's … this file names none' (worklet.js:64-66, CLAUDE.md).
- Exception: The md soft-mix engine (bank, PcmLiveEngine, PcmIrVoices, the DAC claim, `$2B` on port 0 tested for every machine at 356, NUKED_NATIVE_SAMPLE_RATE, fm6IsDac) lives in the processor; PCM8 is `import { Pcm8Live } from synth-x68k` plus `"pcm8" in synth`; adpcm-ram / rhythm-rom / pcm8-bank are message types by chip. The processor is 'ym2612-processor' / YM2612Processor and its header lists six machines of eight.
- Evidence: Code against its own comment. pcm.md must be read before moving PCM (CLAUDE.md); not the 'Playback in the worklet: not now' ruling, which is about the sequencer.
- Proposal: Move the md PCM engine and DAC claim into synth-md (`synth.event(msg)` for pcm-ev / pcm-set-bank), PCM8's into synth-x68k the same way, and let the worklet forward a message its synth takes — then the claim is true. A no-change move; confirm against pcm.md and the pcm A/B gate first.

### outputs 15 — An unknown machine falls to the Mega Drive [convenience]

- Where: live/src/synth/synths.js:17 (`?? MegaDriveSynth`);  live/worklet.js:271 (`SYNTHS[name] ? name : "md"`), 93, 177;  live/src/port/score-port.js:128, 131
- Rule: The default target is machine/targets.js DEFAULT_TARGET; a name that is no machine is an error.
- Exception: synthFor and the worklet silently play any unregistered name on the md synth with the literal 'md'; scoreTargetOf returns 'md' for a score that does not parse.
- Evidence: targets.js:100 DEFAULT_TARGET; no doc asks for the fallback.
- Proposal: Use DEFAULT_TARGET for the score with no :target only; an unregistered synth name posts the worklet's existing 'error' message. (The player's FM-default dispatch is the players' survey's; same shape.)

### outputs 16 — The scope's lane layout is the Mega Drive's, repeated as numbers in each synth [copy]

- Where: live/src/synth/synth-msx.js:42-43, 60;  synth-pce.js:41;  synth-fc.js:104, 119;  synth-gb.js:43;  synth-pc88.js:48;  scope-pitch.js:57 (`lane = 6`);  comments in machine/chips/vrc6.js:51, mmc5.js:41, sunsoft-5b.js:28, n163.js:46
- Rule: A channel's lane is machine/targets.js toneLaneOf (tone 0, noise 3, wave 4 + voice, or the part's toneLane), drawn after the FM lanes.
- Exception: 'FM at 0-5, tone lanes from 6' is written as PSG_LANE = 6, WAVE_LANE = 10, SCC_LANE = 10, SCOPE_OF = [6, 7, 10, 9], OPLL_LANE = [… 15, 16, 17] in the synths and as running totals in four chip comments ('after the VRC6's lanes: 12, 13').
- Evidence: scope-pitch.js:3-4 cites 'targets.js scopeLane', which does not exist (toneLaneOf does).
- Proposal: One `scopeLaneOf(c)` in machine/targets.js (FM voice, or FM_LANES + toneLaneOf) and the synths read their lanes from their target's channel table; the constants go. Synth internals were read at interface depth only — check each synth's taps before proposing the edit.

### outputs 17 — fm3-csm-rate is known by name in three layers [chip]

- Where: live/src/export/stems.js:33;  live/src/port/score-port.js:492, 617, 717, 765, 789, 1555;  live/src/driver/mmb.js:96, export-mmb.js:756, 788
- Rule: A channel's facts are its channel table entry's or its part's.
- Exception: The Timer A rate track (no notes of its own, no mixer strip, never a conversion row, a rest is a TIE) is tested as the literal 'fm3-csm-rate' ten times.
- Evidence: language-open.md: '`:csm-rate` and the `fm3-csm-rate` track both stay' — the track stays; only where its nature is written is in question.
- Proposal: Keep the track; declare it on the channel entry in targets/md.js and pc88.js (e.g. `rateOf: "fm3-csm"`), and have stems, score-port and the MMB export read the property.

### outputs 18 — SONG_WORDS is listed again in score-port [copy]

- Where: live/src/port/score-port.js:54, 2377
- Rule: The song-wide words are what a part's `songWords` brings (chips/parts.js:29).
- Exception: A literal set of seven targets, a second copy beside player/ir-player-shared.js:50 (which adds MASTER).
- Evidence: live-app.md survey: 'the song words' list again in ir-player-shared.js and score-port.js'. score-port already calls part.songWords?.() at 963 and 1158.
- Proposal: One owner in machine/targets.js: `isSongWord(target, word)` over the parts' songWords (MASTER and VALn the language's own); both lists go. Part of the language survey's word table.

### outputs 19 — Noise models and tone shapes keyed by part name [convenience]

- Where: live/src/port/score-port.js:75-76 (PITCHED_NOISE, noiseModel), 93 (TONE_SHAPE), 1523, 1613, 1922-1925, 2075
- Rule: What a part is like is its property (targets.md: 'grep outside chips/ … for part.name === … declare them on the part or chip instead').
- Exception: `{ "fc-noise": fcApu, "gb-noise": gbApu, "pce-noise": pcePsg }` picks a chip module by part name; 'mode' is inferred from a part having a `white\d` mode; `{ "fc-tri": "triangle", "vrc6-saw": "saw" }` gives a tone part's shape by name.
- Evidence: targets.md ruling 'Review the layering regularly'. noiseRateIsTone (line 68) is already the declared form of the same kind of fact.
- Proposal: On the parts: `noise: { model: "pitch" | "mode" | "rate", hzOfNote, noteOfHz }` and `shape: "triangle" | "saw"`; score-port reads them and drops three chip imports.

### outputs 20 — Machines named where a part property already says it [history]

- Where: live/src/port/score-port.js:451, 598 (`to.name === "md"` + `to.voiceKey("fm6")`);  846, 1234, 1249 (`to.name === "md"` for the bank fit and :pcm-voices);  352 (`from.name === "x68k"` + 'fm8');  2388 (`destPart?.name === "dac" && from.name !== "md"`);  2514 (`srcPart?.name === "opll-rhythm"`);  1627, 2477 (wording)
- Rule: As above: a machine's ability is declared, not named.
- Exception: The DAC taking fm6 is the dac part's `claims` (read that way by app/new-score.js:25-26) but named here; the bank fit and :pcm-voices are the driver's (`target.driver`, targets/md.js:17) and the 'mmb' bank's; fm8's noise is a part with a `noise` mode on an FM channel (the general test is two lines below at 354-355); the one shared pan is the dac part's; 'releases at its gate' is the OPLL rhythm's.
- Evidence: new-score.js header: 'so a new machine needs nothing here'; targets.md 'The voice hoist is the driver's alone (target.driver)'.
- Proposal: Read `part.claims` for fm6; `sampleBankKind(to) === "mmb"` (or target.driver) for fitBank / pcmVoices; fold fm8 into the modes test; add `sharedPan` and `releasesAtGate` on the two parts. No change to any conversion's output: hold with check:score-port.

### outputs 21 — FDS <-> PC Engine LFO: a pair by name [chip]

- Where: live/src/port/score-port.js:198, 591, 701-703, 1953, 1995-2040, 2353, 2450;  live/src/port/wave-port.js:166-248
- Rule: A word the destination's part has stays; one it has not is read or dropped.
- Exception: `from.name === "fc" && to.name === "pce"` (and back) with 'fds-wave', 'wave1', 'wave2' by name: the FDS's modulation becomes the PC Engine's channel-2 LFO; `["fc", "pce"].includes(...)` keeps the FM LFO's same-named words apart.
- Evidence: wave-port.js header and language.md §19 (cited there): two chips whose LFOs share word names and nothing else.
- Proposal: Keep. The name tests could be `part.lfo === "fds" | "pce"` on the two parts, but the pair is one reading by nature; low gain.

### outputs 22 — Ear-tuned conversion constants [convenience]

- Where: live/src/port/score-port.js:281-283 (SAMPLE_GAIN_DB, BESIDE_PCM_VEL, SQUARE_FOR_FM_VEL), 285-297 (BASS_*, PART_*, MELODY_*, DRUM_ONE), 305-313 (NOISE_DRUMS), 263 (DRUM_RANKS), 368 (KIT_OF_HEARD);  live/src/port/voice-port.js:49-60 (roleOfProgram), wave-port.js FMS_STEPS
- Rule: None: they are choices made by ear, per machine.
- Exception: Per-machine tables keyed by target name.
- Evidence: targets.md 'Machine conversion rulings' (pool order is the user's; the mix never plays quieter than the song); the task's instruction to keep them.
- Proposal: Keep as they are. Only note: SAMPLE_GAIN_DB / SQUARE_FOR_FM_VEL are keyed by machine name where the reason is a part's ('its DAC is weak') — leave unless the parts gain a level property for another reason.

### outputs 23 — The SN76489's and the SSG's noise facts and clocks in score-port and wave-port [copy]

- Where: live/src/port/score-port.js:62-67 (WHITE_HZ, RATE_OF_WHITE, NOISE_CLOCK 125000, SN_NOISE_CLOCK 3579545 / 16), 77;  live/src/port/wave-port.js:86 (EG_HZ = 7670454 / 144 / 3), 168-169 (FDS_CLOCK, PCE_CLOCK), 184-193 (fdsCounter)
- Rule: A chip's clock and derived rates are its chip file's (`clock` on sn76489.js:48, fds.js:28/100, huc6280.js; YM2612_MASTER_CLOCK in ir/pitch.js).
- Exception: The clocks are typed again as numbers; the SN's three white-noise rates and the FDS's modulation counter (chip behaviour) are computed in port/.
- Evidence: Code; score-port.js:60-61 'as the VGM import reads them' — a further copy in import-vgm (not read here).
- Proposal: Export `whiteHz` from sn76489.js, the noise clock from ssg.js, `modCounter` from fds.js, and read `chip.clock`; the port and the VGM import share them.

### outputs 24 — The note-stream token grammar has four writers [copy]

- Where: live/src/editor/edit-tools.js:146-188 (WHOLE, STEP, pitchMidi, lengthTicks, lengthSuffix, splitToken), 466 (SHARP);  live/src/editor/value-fields.js:25-35 (LEN_*, NOTE_*, VEL_SHIFT, OCT_SHIFT, CHROMA);  live/src/port/score-port.js:78-83, 106-108 (PITCH_NAMES, SEMI, midiOfNote, NOTE);  owner live/src/lang/compile/length.js (WHOLE_TICKS, parseLengthToken, isNoteAtom, midiToNoteParts) and ir/pitch.js pitchToMidi
- Rule: A note is `[a-g][+-]?` with a length suffix; a length token is the compiler's parseLengthToken; names <-> MIDI are ir/pitch.js / length.js.
- Exception: edit-tools parses lengths itself and its pitchMidi accepts `#` and stacked accidentals (`[+\-#]*`), which the compiler does not; value-fields and score-port each carry their own regexes; the twelve names c … b are a literal array in three files of this area (and in notes.js, length.js, four importers and three places in app.js).
- Evidence: edit-tools.js:141-144 says 'matching never re-implements the compiler' twenty lines above lengthTicks. length.js:228-230 is the grammar.
- Proposal: One owner: export the chromatic names and a `noteToken(str)` -> { name, suffix } / `lengthTicks(str)` from lang/compile/length.js (editor/ and port/ are above lang/), and have edit-tools, value-fields and score-port import them. The `#` spelling in the Logical Editor's pitch box is a private rule: ask whether it is wanted before removing.

### outputs 25 — 'Which channels can a track be written on' is derived three times [copy]

- Where: live/src/app/new-score.js:23-42 (channelsOf);  live/src/port/snippet-port.js:36-51 (isAlias, candidates), 19 (MELODIC);  live/src/port/score-port.js:334-340 (channelsOf), 86 (MELODIC_KINDS)
- Rule: A channel that plays a physical voice an earlier channel names is another way of playing it, not a track to write into; a kit's sounds are their own; a cartridge's come after.
- Exception: Three implementations off target.voiceKey, each with its own handling of kits, claims and optional chips; the melodic kinds listed twice.
- Evidence: snippet-port.js:1-3 and 37 cite new-score.js as the model they repeat.
- Proposal: `target.writableHeads(kind, { kit })` and MELODIC_KINDS in machine/targets.js; the three call it.

### outputs 26 — The Mega Drive's blob limit and engine-image choice are repeated [driver-load]

- Where: live/src/port/score-port.js:855, 871, 879 (BLOB_MAX = 32512, bankedEngineImage(voices, 60));  live/src/import/import-vgm.js:1861, 2095;  owners live/src/driver/export-mmb.js:62 (PCM_LOOP_MAX = 0x7f00), 1548, 2050, 2094;  `parsed.multibank ? bankedEngineImage(…) : engineImage(…)` at export-vgm.js:304, 344 and worklet.js:434
- Rule: A baked blob fits below a bank's silence page (0x7f00): the driver's limit, export-mmb.js's.
- Exception: The number is typed as 32512 in the port and the VGM import with the same fit formula `(BLOB_MAX - 16) * hz / engineHz`; the single- or multi-bank image is chosen by the same ternary in three places.
- Evidence: The limit itself is the driver's bank window (pcm.md, pcm-model.js:332) and stays; only its copies are in question. score-port.js:848-853 says it repeats import-vgm's cut.
- Proposal: Keep the limit. Export it and one `fitFrames(hz, voices)` plus `engineImageFor(bank, voices, frameHz)` from driver/ (pcm-model.js or mmb.js); port/ and import/ are above driver/ and can import them.

### outputs 27 — Level arithmetic by hand in score-port [copy]

- Where: live/src/port/score-port.js:522
- Rule: :vel and :vol as dB are ir/levels.js (VEL_DB_PER_STEP, VOL_STEP_DB, VOL_UNITY).
- Exception: `(Math.min(31, vol) - 31) * VEL_DB_PER_STEP` uses the velocity's step and a literal 31 for the fader (both 2 dB today, so the value is right by coincidence).
- Evidence: ir/levels.js:64-65.
- Proposal: Use the same faderDb / velDb helper proposed for midi-plan (ir/levels.js at stepDb 1).

### outputs 28 — The completion's keyword and mode lists are hand-kept [copy]

- Where: live/src/editor/completion-names.js:11-24 (AC_FORMS), 35-64 (AC_PARAMS), 66 (AC_MODE_VALUES);  live/src/editor/completion-sources.js:91 (TRACK_KIND_OF_PART);  live/src/port/score-port.js:57 (DESCEND)
- Rule: A word the compiler accepts is in keywords.js; a part's modes are `part.modes`.
- Exception: AC_PARAMS is a literal list held only to the reference (check:reference), not to keywords.js; AC_MODE_VALUES offers shot / loop / gate — the sample modes alone — while parts declare white0…, noise, both, periodic…; TRACK_KIND_OF_PART maps a part kind to a completion kind with tone and noise both 'psg'; DESCEND lists which forms hold a body, again by hand.
- Evidence: completion-names.js:1-4 (the gate is to reference.js); the FM words are already derived (line 33) — the model for the rest.
- Proposal: After the language survey's word table exists: derive AC_PARAMS from it as AC_FM_PARAMS is, AC_MODE_VALUES from the union of parts' modes (or the track's part at the cursor), and export the body forms once from lang/score-text.js for score-port's walk.

### outputs 29 — VGM stream facts for two chips are in the exporter [chip]

- Where: live/src/export/export-vgm.js:116 (`?? 0x81`), 131-143 (0xB7, type 0x04, chip id 0x17, register 1), 152-161 (YM2612 `$2B`, block type 0x00, 0x8n / 0xE0), 419 (`u32(0x24, 60)`)
- Rule: A chip's VGM commands, header fields and ports are its chip file's `vgm` (as export-vgm.js:42-54, 80-86, 424-431 read them).
- Exception: The MSM6258's stream setup and the YM2612's DAC data-block commands are literals in encodeVgm, with a default ADPCM block type when no chip declares one; the header's rate is 60 whatever the score's frameHz.
- Evidence: The bytes are VGM's for those chips; the rest of the file already takes such facts from chips/.
- Proposal: Low priority: move the two stream recipes to msm6258.js and the md DAC part as `vgm.stream`, drop the 0x81 default (a chip with `adpcm` declares vgmBlock), write `ir.metadata.frameHz` at 0x24. Byte-for-byte except the rate field on a PAL score.

### outputs 30 — Stale descriptions that hide the model [history]

- Where: live/src/export/export-wav.js:4-5 ('YM2612 + PSG … through the nuked cores');  live/src/export/export-vgm.js:5 ('for the Sega Mega Drive chip pair');  live/worklet.js:3, 31-34, 44-46, 478-480;  live/src/synth/scope-pitch.js:3-4 ('targets.js scopeLane');  live/src/midi/midi-plan.js:216, 476
- Rule: A header says what the file does now (docs describe only the present).
- Exception: Headers and comments still describe the Mega Drive-only tool, six of eight machines, a 13-lane scope, and three functions that do not exist.
- Evidence: grep: no scopeLane, _scheduleMacroImpl or _fmLiveVolAt anywhere in live/.
- Proposal: Rewrite with whichever of the findings above touches the file; no code.
