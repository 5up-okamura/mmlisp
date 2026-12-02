# The live app — decided against, and lessons

What the app does is `docs/guide.md`; what is ahead is `docs/roadmap.md`.

## Decided against — do not re-propose

- **Editor:** no `@codemirror/lint`, no `bracketMatching()` (it moves the
  soft-wrap point), no rectangular selection (Alt-drag is the scrub), no
  full paredit, no rainbow parens, no touch symbol bar.
- **Library and keys:** the keys play no macro, except a wave's role macro;
  no ⌘⇧K; no Tools > Snippets; no Library state kept across launches.
- **Piano roll:** two colours, no bars, no channel chips, no Follow/Fixed
  switch, zoom is a scale, `MMLisp > View` a submenu, no edge markers, no
  transport or note editing in it.
- **Translation:** only what explains or asks; menus, log and diagnostics
  stay English; ja / es stay machine-written from the glossary, fixed via
  `i18n-sync.mjs --apply`, never by hand.
- Playback in the worklet: not now. The scope's cost while playing: left.
- **The player reads the score's tempo changes ahead** (`_tempoChangesAhead`,
  for a gate's end and a tick-clocked macro's steps in seconds): kept
  (2026-11-12). It reads what the score wrote, not state to come; counting
  ticks instead would rebuild the player for no symptom. Reopen only on a
  note across a tempo change that parts from the driver.
- **Live's keys on a tone lane the song plays are played over the song**
  (2026-11-12): the song's notes there move a held key's pitch and its
  wave / duty writes its timbre; the key's level is its own and the lane is
  the song's again at its next note. The keys take free lanes first, so it
  shows only with every lane of the kind in use. Not held as FM is: FM's
  hold is the worklet's per-chip FM bus (`hold-ch`, `opnHoldBus` …), and a
  tone chip has no key register, shares registers between lanes (the AY's
  mixer, the HuC6280's select) or takes bytes (the SN76489). A hold would
  need a gate in the player (`_lane`) and in the worklet (the lookahead's
  writes already sent) and the queued encoders (ssg, rp2a03, lr35902,
  queued-tone) to carry their lane — reopen only for a symptom worth that.
- **app.js is not split further** (2026-11-13, after the 2026-11
  restructuring took its editor parts out; 2026-12-01 the page's module left
  index.html whole as `live/app.js`, no line-count gate — the user's
  ruling): 95 of its 235 top-level lets
  are written from another section, which ES modules cannot
  import-and-assign, so a split means one state object first — thousands
  of rewritten reads and writes with only the boot smoke to check them, no
  gain the user sees, and the bound core (panel ↔ audio ↔ editor) still
  bound. Take a section out only when it is being reworked anyway, its
  state with it. Same for tools/scripts and drv/tools into
  subdirectories: ~340 lines in 76 files climb from their own place to
  repo paths, generators write there, many are outside every gate.
- The restructuring's splits were made by a scratch tool, not in the repo:
  acorn, each top-level declaration moved verbatim with its comments, its
  file's imports computed, every importer rewritten, a line-multiset (and
  for the page an AST) comparison that nothing was lost or doubled; only a
  module's unexported helpers follow their callers.
- **The PC Engine's PCM default level is not raised**: the DDA and a wave
  peak alike (−18.1 dBFS measured); the difference is the samples' energy,
  the machine's own balance.
- **Archives:** ZIP and LZH only.
- No Import > Song… (Open takes a song).
- **Share links:** files as a ZIP beside the short link, not base64 in the
  score; no per-file opt-out; the 256 KB cap stays.
- Restructuring VGM / NSF imports stays human-guided (Tap Tempo).

## Lessons

- `noise` and other words have two reference entries by `ctx`; still
  first-wins for `<` `>`, `ticks` `frames`, `midi`, `repeat`, `:rate`.
- Check a change is deployed before a device test: a push to `main` deploys
  mmlisp.com; its result is the commit's check run.
- **Ask which backend played a report first**: under Tools > MMLispDRV
  Backend a Build does not swap in, so "fm6 still sounds after I commented
  it out" (2026-11-10) was the backend, not the IR player.
- Suspect the instrument first (a self-rewriting probe broke the iPad
  layout).
- playwright-core's WebKit with `devices['iPhone 13']` reproduces iPhone
  issues headless.

## The panel and the players — how it is built, and what is open

The page and the exports read the player only through its public API
(`playedIr()`, `loadedIr()`, `machine()`).

How it stands (the 2026-11 restructuring: the user wanted structure over
behaviour — fixing knobs one by one kept surfacing faults, because the IR
player wrote everything an event set going at dispatch, a lookahead early,
where the driver steps frames and puts every word through one `_paramSet`):

- **Frame work.** Work waits keyed by its frame and phase (`_at`, `_step`,
  `_putWork`: KEYED, SWEEP, MACRO, SONG, AFTER, FM3_KEYS, FM3_TL, VOICES,
  KEYON) and runs once the frame's events are dispatched. The player's state
  is the song at its cursor; the chip is behind it by the lookahead
  (`_write`, `_sendAhead`: a write composed from state reads it at its time).
- **A sweep and a macro step one at a time** (`_runSweep`, `_sweepWord`,
  `_sweepUnits`; `_macroSteps`, a generator every target shares, pulled by
  `_scheduleMacro`): nothing of either is forecast. A loop curve and a held
  note's chains are endless work (`_workFinite`). Each macro step asks
  whether the track's note is still its own (`_noteOf`, `_noteScope`).
- **Slots** (`_slots`, `_slotKey`, `SLOT_FREEING`): a sweep holds its
  word's slot as the driver's does; a value, a sweep or a stop frees it, a
  `+` / `*` / `$slot` does not.
- **One word, one rule** (`_word(ev, when, w)`): a track gives only the
  word `{ read, write, sweep? }` — `_volWord`, `_panWord`, `_pitchWord`,
  `_snapWord` on every track; `_songWord` for the song-wide ones (MASTER,
  VALn, NOISE_RATE, ENV_RATE, a wave chip's LFO words); `_fmWord`,
  `_psgWord`, `_pcmWord`, `_sampleWord`. The FM's LFO words read the rate as
  last written (`_readParam`; drv-player.js and the C's read_param too).
- **Levels are live values** (`_lv(site)` + `_lvWrite`, the note path
  below): a macro's step, the fader and the panel's hand all write the level
  again; `:target midi`'s are `mtrk:<track>`'s record for the panel.
- **The panel's contract**: a control (`{ id, kind: word | vol | reg | val }`)
  and `hold` / `release` / `read` on both players; the page keeps one
  registry (`panelControl`, `panelHold`, `panelRelease`,
  `syncPanelControls`). A level's hand (a strip's :vol, MASTER) is laid over
  the score's where a level is composed (`read().score` is the score's); a
  word, a register, a slot are gated (`_scoreWrites`).
- **Pause → play with nothing done in between goes on as it was**, the
  panel's values too (`seek(…, { hands: player.hands() })`, app.js's
  `_pausedAsLeft`). Anything else — a seek, an edit, stop → play — reads the
  score's. User's rule (2026-11): only that one case.

A new word or way goes into `check:words`' tables first.

Open:

1. **Tone encoders' other calls** (pitch sweeps, the encoders' own queues)
   are made at dispatch: the Game Boy's, the 2A03's and the PC Engine's
   encoders order and drop writes by the calls they have seen — the place
   to look if one of those machines is reported off.
2. Bounds of the lookahead, left by choice: a held note let go releases
   where the sent writes end (~the lookahead late; undoing sent writes needs
   a per-channel retraction in the worklet for all eight machines); a score
   event's gate is judged at dispatch, so a hand let go less than the
   lookahead before a score write misses it; a hot-swap keeps the outgoing
   score's writes ahead; a seek drops a running sweep's remainder.
3. The parts are mixins, not components — they call into each other and
   share the core's state freely (samples: 31 calls, 27 fields, measured
   with a script) — to draw when a part next has to change.
4. **An event inside a frame against that frame's macro step** (found
   2026-11-30): the driver runs the frame's events, then its macros; the
   preview writes a macro step at the frame's head and an event at its
   own time, so a word written mid-frame (a tick at 7.5 frames) over a
   running macro of the same target ends the frame on the word here and
   on the macro's step in the driver — one frame. Reproduced with
   `(sqr1 :len 16 (macro :pitch [0 10 20 …]) c :pitch 0 ~ c)` and with
   `:noise-rate` (syrvanmechanoid's noise, 9 mismatches); FM `:pan` does
   not show it. The place is the work queue's order (ir-player-work.js).

## The note path, one for every voice (done, 2026-11)

User's rule: the same function, the same operation, runs the same path
whatever the chip or target — no per-chip copies; a voice differs only
where its chip does (PSG's soft envelope, PCM's modes). Do not add a
voice-specific copy of any of these; extend the adapter instead:
- `_playNote(ev, when, v)` — every note (ir-player-levels.js); `v.key(n)`
  is the voice's key-on, returning `{ close, retrigger, tailOff }`
  (`_fmNoteKey`, `_psgNoteKey`, `_chipPcmHit`, the DMC's, the MD PCM's).
- `_noteGate` / `_openNote` / `_closeNote` — the driver's gate rule and
  the one close; `_sampleClose` the samples' close by mode.
- `_keyonRetrigs` / `_noteRetriggers` — one retrigger stream; its taps stepped by
  `_scheduleMacro` (the one macro loop) in the KEYON phase. A held note's
  let-go list is its record's (`_onLetGo`, `_letGo`), beside `closed`.
- `_lv` + `_lvMacros` + `_lvWrite(site, t, why)` — every level, whatever
  moved it (a step, the fader, the panel's hand); onset from first steps.
- `_pt` + `_ptMacros` + `_ptWrite` — every pitch, the driver's rule.
- `_volWord` / `_panWord` / `_pitchWord` / `_snapWord` — :vol :pan :pitch
  :snap on every track, dispatched in `_dispatchEvent` beside MASTER (only
  PARAM_ events: ef46725 swallowed every MIDI event until 844529b).
- `_noteMacro` — a note's macro on any other word of its voice (pan, FM
  operator words, wave, duty, mode, mixer, noise period): a :keyon restart
  but for :pan, the driver's rule.
- `_silence(site, t)` — a voice silenced, for a mute landing
  (`_applyAudibility`) and a muted track's note (`_playNote`) alike.
- `VOICE_KINDS` (ir-player-levels.js) — each kind of voice's level, pitch,
  pan, silence and fader site in one entry (`_onVoice(site, op, …)`); add a
  kind there, not a branch in a dispatcher.
- `tools npm run check:note-path` holds all of it on every channel of every
  machine, sample ones included (closes, retriggers, mutes): 107 channels.

## One rule, one owner — the 2026-11-30 audit (in flight)

The user's ruling: no re-filing of app.js or `live/src/`; what changes is
who owns a rule, one point at a time, **each point's approach confirmed with
the user before it is touched**. A behaviour change and a no-change tidy go
in separately. `check:owners` holds an owner once it exists.

Done: the page's compile (`compileText`); a run that sounds
(`soundingPlayer` → `readyRun`, and `soundingRun()` for what follows one:
the MIDI output, the look-ahead, Release Holds) — both held by
`check:owners`; Play is the song unless its entry names an effect (the
cursor's only from `playAtCursor`, a line number's from
`playFromLineNumber`); the editor's score replaced (`replaceScore`: the
run, the folder, the held files, the names, the document, in one order —
the startup draft alone sets its names itself); a playing score swapped
(`swapRun`: Build bakes the samples always, a drag only when `sampleKey`
changed; the last swap asked for wins; an effect's run stays that effect).
An export from the source is `exportFile` (compile, where to save, the
file made, written, `logPreviewOnly`), the WAV's and the stems' render
`renderOptions`. The Library's ▶ takes neither the panel nor the lock
screen: those are the editor's run's (`own`). A score's imports are one
walk (`readImports` / `readImportsAsync` in compile/imports.js) every host
gives only its read to; a played sample's file, slice and rate are
sample-bank.js's (`playedSampleFiles`, `sliceSample`), a host reading and
decoding — an unreadable file stops a build and a gate, and is a warning in
the page's log and the MCP render's result.

Found and reproduced (2026-12-02), waiting on the user's rulings below:
- A `go` across a `(x N)`'s edge (a label inside one, jumped to from
  outside, or a `go` out of one): the driver's LOOP_END acts on its control
  stack's top (mmlispseq.c), so it falls through or leaks an entry; the
  preview restarts from the first copy on the last copy's clock.
- A forward `(go)` (the driver jumps, the preview / MIDI plan / score-port
  play on), two backward ones (the driver loops the inner for ever), a count
  over 255 (the exporter clamps with a warning; imports' folds have no cap).
- "The tempo at a tick" has seven readers (mmlisp2ir `songTempoMap`,
  export-mmb `buildTempoTimeline`, layers.js `warnSongWrites`, midi-plan
  `tempoMap`, the player, voice-hoist, app.js `openingBpm` /
  `irInitialBpm`): export-mmb's takes def-se tracks, it and the compiler's
  read ticks before `(x N)` is played out, and each counts a sweep its own
  way. The flow's reading has eight (ir-player, midi-plan, score-port twice,
  layers.js, edit-tools, export-mmb, the MCP server). The plan: `trackFlow`
  then `tempoMap` in ir/timing.js, flow first (a tempo is the one passed).
  A note inside a folded `(x N)` has one length whatever the pass's tempo.
- A curve macro's samples are not rounded in the preview (`:semi` slides,
  where the driver steps semitones); an easing or `:phase` / `:rate` the
  driver has not is lowered in silence (the warning belongs to the MMB
  export, not the compile: the preview and the VGM play it as written).
- `$time`: language.md says 60 Hz frames, ir.md and the driver the score's
  frameHz; the preview counts 60.
- MDX notes: `NOTE_MIDI = 15` is right if MXDRV writes KF 5 for a note
  ((n<<6)+5 — from memory, not checked against its source); the comment at
  import-mdx.js says KC 0.

Rulings asked for, unanswered: a `go` across a `(x N)`'s edge as a compile
error; a count over 255 as a compile error with imports folding to 255; a
`:semi` curve stepping semitones in the preview; `$time` in frameHz.
