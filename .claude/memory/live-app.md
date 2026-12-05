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
- **A gate's case that pins a behaviour is a ruling.** Before rewriting one
  to fit a change, say so and ask: the MIDI gate's "a label inside (x 2 …)
  loops from its last copy" was rewritten with `E_GO_ACROSS_LOOP`
  (2026-12-02) and only surfaced in a later re-read.
- A new drv/tests score with a frame-counted note (`c20f`) fails pal-gate by
  design (a frame count is longer on PAL): keep those out of A/B scores.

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

## One rule, one owner — how the 2026-11/12 audit was run, and what it left

The user's ruling: no re-filing of app.js or `live/src/`; what changes is
who owns a rule, one point at a time, **each point's approach confirmed with
the user before it is touched**. A behaviour change and a no-change tidy go
in separately. `check:owners` holds an owner of the page's once it exists.
The aim is less code and one place a function — whether a copy does harm is
low priority, so "it does no harm" is not a reason to leave one.

Left as they are, by choice — not copies to fold:
- voice-hoist's `maxTicksPerFrame` reads the fastest tempo itself: every
  track's, an effect's too. The song's map would drop a point a later set
  cancels, and an effect's is not in it.
- layers.js `loopOf` reads a layered channel's one loop from the written
  form: it needs the MARKER and JUMP events themselves to merge the layers,
  and `trackFlow` hands back copies as played.
- The player's parts stay mixins (the panel section's open item 3).

What the song's tempo map (`songTempo`, played ticks) does not reach:
- A note inside a folded `(x N)` has one length whatever the pass's tempo —
  the body is written once.
- A tempo an endless loop writes again on its later passes: the map has
  each track's first pass.
- A `:prio` layer's own ticks past its counted loop: the layer is written
  out before the merge, so the merged track has no step for it.
- Its cost: ~10 ms a call on a song of 26 000 played events (it plays every
  track out when the song both loops and changes tempo) — why the page's
  `openingBpm` reads tick 0 alone.

## The next survey — structure, models, exceptions (asked 2026-12-03; surveyed, being worked through)

A handoff: the session that was asked had read the compiler alone, so it
answered nothing and left this. Delete the section when the survey's
outcome is recorded.

**What was asked** (the user, of the whole of `live/`): is it structured,
built on models, implemented concisely? Exceptions, limits and special
specs are to be cut down to plain rules; the source split, if it can be.

**Settle first, with the user.** "Split if it can be" meets two standing
rulings above — *app.js is not split further* and the audit's *no
re-filing of app.js or `live/src/`*. Their reasons are still facts (95 of
app.js's 235 top-level lets are written from another section; only the
boot smoke checks the page). Ask whether the ruling is reopened, and for
which parts, before proposing any split: `live/src/` files that have grown
(below) are a different question from the page.

**How to judge a point** (the user's, 2026-12-03):
- One rule a composer can guess; an exception is a private rule to learn.
- An exception stays where it lightens the driver — a `:voice` vector not
  re-sending the voice already on is the model case. ROM bytes alone were
  not the reason there; run-time load was.
- "The result could be unmusical" is not harm and not ours to judge (a
  curve on `:len` goes off the grid: allowed).
- Nothing is added to be friendly.
- Propose, do not remove: an exception the user agreed to stays until they
  say otherwise. Each point's approach is confirmed before it is touched; a
  behaviour change and a no-change tidy go in separately.

**What to hand back first: a survey, no code.** A layer at a time — its
model in a sentence or two (or that it has none), then each exception,
limit and special case with what it is for: the driver's load, the chip's
own behaviour, a convenience, or history. Then what is bound to what,
measured, for the split. The user picks from that.

**Leads the last session left** (compiler only — nothing here is a survey
of the players, the importers, the exports or the page):
- `track.js` (1,624 lines): a word's reader is a case in one switch; "a
  word holds a value" is the model now, and the words are not a table.
- Two mechanisms for one rule: `perNote` (a note's own words, values
  folded) and `keyOnWrites` (every other word, writes emitted) in
  `per-note.js`, and `lenHeld` a third for `:len`'s reader.
- Of a note's own words only `:vel` and `:oct` have `+` / `*`; the gate
  and `:len` have none (free since the rename, not built: no use yet).
- `W_LOOP_BAKES` watches `(x N …)` and not a counted `(go label N)`.
- A wrong `+` on a word that holds a vector is said at the next note, and
  not at all with no note after it.
- Sizes to start from: app.js 13,754; drv-player.js 3,610; ir-player.js
  3,387; import-mucom.js 3,004; score-port.js 2,609; import-tracker.js
  2,176; import-vgm.js 2,129; export-mmb.js 2,124 (`live/` ≈ 80,000).

**The first pass (2026-12-03): every layer at outline depth, handed back
in chat; the user had not yet picked.** Read closely: `keywords.js`,
`parts.js`' model, the IR player's dispatch, the diagnostics' messages.
Outline only (function lists, imports, greps): the importers, drv-player,
export-mmb, the synths, app.js's contents. What it measured:
- The layers hold: no import climbs, and outside `machine/` / `synth/` a
  machine's name is written in few places — `voice-hoist.js` (`"md"`'s FM
  heads), the IR player (`_target.name === "midi"`, 3), `export-wav.js`
  (`pc88TailSec`), then score-port (24) and import-tracker (40), whose
  work is machines by name.
- A word's facts are in four places: `keywords.js` (the keyword, and 13
  sets a word is in or not), `ir/ranges.js` (its range), the parts
  (`words`, `songWords`), and the song words' list again in
  `ir-player-shared.js` and `score-port.js`. The FM words are the one
  table (`ir/fm-words.js`).
- The word rule is written three times: the IR player's `_word`, the
  driver's `_paramSet`, `midi-plan.js`' `paramLine`.
- The mucom importer alone does not go through `import-song.js`' song.
- app.js, by acorn + eslint-scope (a top-level statement a node, an edge a
  name used): 1,345 statements, 235 lets (137 with one writer, 12 with
  four or more). With a let's write bound both ways, one mass of 685
  statements / 8,334 lines (71%), even over the file; with reads alone
  (the state held as one object's), 135 / 2,652 lines, and 5,435 lines
  reach nothing in it.

**The second pass (2026-12-03): a workflow, seven readers by area, the
three language areas checked against language.md and a compile.** 254
findings, every one in [survey.md](survey.md) — the work list from here:
the user rules a point (ask with a recommendation, a few at a time), it is
changed, and it is deleted there. Corrected from the leads above: `:oct`
has `+` only; a macro's `+` is `:vel`'s, `:pitch`'s and `:semi`'s. Not
surveyed: app.js itself.

**Holding a change that must not move the output:** `node
tools/scripts/check-snapshot.mjs --dump DIR` before and after, then compare
— for a rename the IR differs in source columns alone, and every MMB, VGM,
register log and MIDI is byte for byte (how `:gate-ratio` was checked).

The survey is wide: fanning it out a layer an agent is the user's to ask
for ("use a workflow"), not ours to start.

## Audio import and sample effects in the panel — agreed, not built (2026-12-05)

- **File > Import > Audio as … becomes a session**: the decoded audio and
  the settings are kept, the result is heard, then inserted — today a
  result the user dislikes means picking the file again. On a PC it is in
  the panel (the editor stays in view, so the cursor picks where Insert
  writes), on a phone a modal with the same controls, as the Logical Editor
  is split. The test for panel or modal is the user's: does the editor have
  to be seen. The session holds the panel until Insert or close, and Insert
  closes it. A pre-effect chain on the source is `:fx`'s own table and tabs
  (sample-fx.js runs on float).
- **Two entries, one frame**: Formants and FM Voice stay two menu items,
  each a session with its own settings — a tone for one note and a
  formant phrase are different aims, and a user who knows which is not made
  to switch. What they share is the frame: the file kept, the pre-effects,
  the two plays, Insert.
- **What is heard**: the result alone (a timbre is being judged, not a
  mix), and the source after the pre-effects, one button each. Formants
  rebuild on every change; the FM voice search runs on a button.
- **The range** is dragged on a low strip of the wave (lower than a
  def-pcm's), its seconds shown under it; the From / To inputs go.
- A dropped audio file stays what it is: a WAV a sample, never this.
- **Its controls show by mode**: a CSM-only parameter is shown while no CSM
  is chosen today; a control is there only when the chosen mode uses it.
- **`:fx` in the panel, under a def-pcm's wave** (which already draws the
  wave after its chain, app.js `applySampleEffects`, so a tab's edit is
  seen there): the chain as tabs. No
  effect: an add button. Each effect a tab; the chosen tab's controls alone
  are shown, generated from `SAMPLE_EFFECTS`; choosing the shown tab again
  closes it. Add and remove are in the UI (a phone should not need the
  text); reorder is drag and drop, the app's first, and waits. A bypass
  would be the language's to add first, and is not asked for.
- The cursor entering an effect's form chooses its tab, and that is the
  only link: a tab never moves the cursor (on a phone the editor would
  scroll and the keyboard rise; closing a tab would have nowhere to put
  it), and after the entry the tabs are the UI's own state.
- Build the `:fx` tabs first: the import session reuses them.
