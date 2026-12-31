# MMLisp

MMLisp is a Lisp-like DSL for composing expressive, interactive music for the
Sega Mega Drive (YM2612 FM + PSG), ultimately compiled for MMLispDRV — a driver
split across both CPUs: the 68000 sequences the score into per-frame
register-write lists, the Z80 consumes one per vblank and software-mixes PCM.

Current baseline: **v0.7**. The phase is "use and adjust" — the language and
API evolve from practical composition needs.

## Codebase map

The toolchain lives in `live/src/`, one directory a layer — bottom to top
`ir` < `audio` < `machine` < `lang` < `editor` < `midi` < `app` < `driver` <
`player` < `render` < `synth` < `export` < `import` < `port`, a directory importing
only from those below it (`check:paths` fails on a loop) — and follows a
single pipeline:

```
Source (.mmlisp) → AST → IR (JSON) → Player
```

| Directory | What is there |
| --------- | ------------- |
| `lang/` | The language. `mmlisp-parser.js` (source → list/atom AST), `mmlisp2ir.js` (AST → IR: `compileMMLisp`, a score's compile from defs to the IR; its parts in `compile/`, each importing only those below it — `diag` (diagnostics, atoms) → `keywords` (the words and their IR targets), `length` (ticks, frames, length tokens, the note stream's tokens) → `curves` (curve specs, the eval context, the seeds a curve takes) → `macros`, `params` (a word written), `voices` (voice and wave defs), `defs`, `imports` (paths, import resolution, `readImports`: the walk every host reads a score's imports by), `expand` (a defn's call), `per-note` (a word note by note: `:vel` `:oct` `:gate-ratio` read at each key-on, any other word's vector, its `+` `*` folded, written there), `taps` (echo / delay tap words) → `notes` (a note emitted: glide, CSM, echo, shuffle), `layers` (delays, priority layers, loops, track checks) → `track` (`compileChannelBody`)), `mmlisp-eval.js` (`let`, expressions, curves, `$slot` chains), `voice-hoist.js` (the IR pass that moves a voice change's register burst ahead of its note), `score-text.js` (a score as text: line starts, a form by its head, a track's forms by channel, the defs nothing names taken out — the editor's, the imports' and the conversion's), `mmlisp-formatter.js`, `reference.js` (the reference's entries: Library's Ref, completion info, hover, MCP) |
| `ir/` | What every layer shares about the IR, below the machines: `pitch.js` (note names → MIDI → Hz, the driver's pitch rule on the Mega Drive's clocks), `levels.js` (the level model: :vel / :vol / master as dB offsets, to a chip's steps), `curves.js` (a sweep's curve sampled, the seeded stochastic ones), `words.js` (the words: each one's keyword, range, symbols, the forms it takes, whether it is the song's — every layer reads it; the FM family's taken in from `fm-words.js`), `ranges.js` (waves, the snap mask, a value as a slot holds it), `timing.js` (frame rates, key-off lead, loops expanded, `trackFlow`: a track's events as they play, its jumps followed — every reader's; `tempoMap` / `songTempo`: the tempo at a tick, as the driver's clock moves), `fm-words.js` (the FM words: a channel's and an operator's, their register fields) |
| `machine/` | `targets.js` (+ `targets/`, `chips/`): `:target md`/`pc88`/`x68k`/`msx`/`pce`/`fc`/`gb`/`midi` — a target is its chips and a channel table (name → chip, part, voice); a chip (`chips/ym2612.js` …) its clock, parts and encoders; `PORT_TARGETS` the machines a score converts between; `note-ranges.js` the notes each machine's channels reach, measured (`gen:note-ranges`), past which the compiler says a written note (it plays the chip's end) and a conversion writes one up; a part (`chips/parts.js`) the words, `:mode` symbols and rules of one kind of sound; `chips/opn-regs.js` an OPN channel's register state and encoders; `chips/settle.js` a run of a chip's writes as its state (a seek's burst: a register's last write, and each chip's `seek` rules where its address is not its state); `chips/rhythm-rom.js` the YM2608's rhythm and, without its ROM, its six sounds on the RX5 kit (`RHYTHM_SOUNDS`, `RHYTHM_KIT`); `chips/fm-model.js` a fast model of one YM2612 channel held to Nuked (the FM voice estimate, the wave port); `chips/gm-names.js` General MIDI's names as the language has them (the programs, the voices named for one, the drum keys' roles). |
| `synth/` | Chip wiring for the browser, registered by target in `synths.js`: `synth-md.js`, `synth-pc88.js` (ymfm's YM2608), `synth-x68k.js` (ymfm's YM2151), `synth-msx.js` (ymfm's SSG as the AY-3-8910, its own SCC, ymfm's YM2413 as the FM-PAC), `synth-pce.js` (its own HuC6280), `synth-fc.js` (its own 2A03, VRC6, FDS, MMC5, N163; ymfm's SSG as the 5B, YM2413 as the VRC7), `synth-gb.js` (its own APU), `synth-midi.js` (silence: its sound is a MIDI output's); everything a machine has of its own is its synth's, so the worklet names none. `scope-pitch.js` / `scope-trigger.js`: the oscilloscope's pitch latches and trigger |
| `player/` | `ir-player.js` (+ `ir-player-*.js`): schedule IR events, run macros, write chip registers; its parts mixed into the class — `-work` (the frame-ordered work queue), `-macros` (a macro a step at a time), `-levels` (a note's one path for every voice — its gate, close, retriggers — a voice's level and pitch, and `VOICE_KINDS`), `-words` (a word's event, :vol and :pan for every track), `-samples` (the sample voices), `-panel` (hold / release / read), `-keys` (the keys' surface), `-shared` (constants). `time-worker.js`: TIME's bar length off the page's thread |
| `render/` | What renders a score through several layers at once: `sample-bank.js` (the samples a score plays, each cut from its file, and baked as its machine's sample part says — the ADPCM-B's RAM, PCM8's mix, the DDA's / DMC's frames, the Mega Drive's bank — for Live's play, the exports and the MCP render alike), `gm-render.js` (`:target midi`'s plan played by the GM synth off line: its WAV, stems and MCP render), `ab-compare.js` (the preview's register log against the driver's, A/B) |
| `driver/` | The MMB/driver side: `mmb.js` (shared binary tables), `export-mmb.js` (IR → MMB v0.4 + the sample bank), `mmb-voices.js` / `mmb-dedup.js` (voice entries, stream dedup), `slot-builder.js` (the per-frame slot stream), `engine-images.js` / `engine-banked-images.js` (generated by drv/tools: the engine images, single- and multi-bank), `drv-player.js` (the JS reference driver). PCM has one model for every consumer: `pcm-voices.js` (the sequencer's voice model), `pcm-model.js` (the Z80 engine; `pcm-banked-model.js` the multi-bank one; `pcm-layout.js` the bank's geometry and the state block both read) — drv-player, the worklet's IR preview and the engine gates all run them |
| `audio/` | `wav-decode.js` (WAV → mono float at the file's rate), `wav-encode.js` (float → a 16-bit WAV), `mucom-pcm.js` (the ADPCM-B codec and mucom88's PCM bank: the VGM import decodes with it, the pc88 bake encodes), `pcm-decode.js` (the other sample chips' codecs: ADPCM-A, OKI, K053260, C140, the DMC), `sample-fx.js` (a sample def's `:fx` chain, run on float when the bank is baked) |
| `import/` | Patches: `import-fm-voices.js` (DMP/FUI/TFI/VGI/OPNI, `.opm`), `import-sf2.js` (a SoundFont 2 kit as a sample library). Songs: `import-mucom.js` (`.muc`/`.dat`), `import-midi.js` (any target), `import-vgm.js` (with the YM2612 DAC, SegaPCM, YM2610 ADPCM, OKIM6258/6295, K053260, C140; its chips read by `vgm-chips.js` and `nes-chips.js`), `import-tracker.js` (+ `import-dmf.js`, `import-fur.js`: DefleMask / Furnace), `import-nsf.js` (+ `cpu6502.js`: each song run on a 6502, its writes read by `nes-chips.js`), `import-mdx.js` / `import-mgs.js` (MXDRV + PDX as x68k, MGSDRV as msx, clock-exact), `import-to-midi.js` (a chip song onto `:target midi`), `import-timing.js` (Edit > Tap Tempo, `fitBeat`). Shared: `import-shapes.js` (defs keyed by content, frame vectors, level macros, `env-NN` envelopes, Shift-JIS) before `import-song.js` (tempo estimation, the score writer, repeats folded into `(x …)` / defs, a rhythm sound's ring as a `:gate`). Audio: `import-resynth.js` (Audio as Formants), `voice-estimate.js` (+ `-worker.js`: Audio as FM Voice, on machine/chips' `fm-model.js`). Checks: `check:import-vgm`, `-nsf`, `-midi`, `-mdx-mgs`, `-to-midi`, `-tracker`, `check:resynth`, `check:voice-estimate` |
| `export/` | `export-vgm.js`, `export-wav.js` (render the preview out), `export-midi.js` (File > Export > MIDI: the MIDI plan as a Standard MIDI File; `check:export-midi`), `stems.js` (the mixer's strips — `mixerStrips`, its S / M rules — and File > Export > Stems; `check:stems`), `mp4-mux.js` (File > Export > Video: WebCodecs H.264 + AAC into an MP4) |
| `port/` | `score-port.js` (+ `voice-port.js`, `wave-port.js`): Edit > Convert to Machine… and a driver song's Target — a score of md, pc88, x68k, msx, pce, fc or gb on another at the words' level; `voice-port.js` a voice across the FM families, `wave-port.js` the wave memories' (`check:score-port`). `snippet-port.js`: a snippet on the score's machine (`gen:snippet-targets`) |
| `midi/` | `midi-input.js` (Web MIDI keys and CCs, MIDI Learn), `midi-plan.js` (`midiPlan`: the score's portable core as MIDI events, on every target — what the export writes, the output sends and the GM render plays), `midi-output.js` (MMLisp > MIDI > Output: the plan sent ahead on the preview's clock; `check:midi-out`), `gm-output.js` (+ `gm-worklet.js`, `gm-synth.js`): a SoundFont (`live/soundfonts/` FluidR3Mono, or the user's) played by spessasynth_core (`live/vendor/spessasynth.js`) in a worklet of its own; render/gm-render.js plays the same synth off line (`check:gm-output`) |
| `editor/` | `edit-tools.js` (Loop Selection, the Logical Editor, `vectorAt`, the sample editor's points and Trim to Range, `ownDefText`: score-text edits, testable in node), `vector-editor.js` (a def-wave's or a macro's steps as bars), `pcm-editor.js` (a def-pcm's wave, range and loop points), `completion-names.js` (the completion's words, each held to a reference entry), `def-templates.js` (def-fm / def-wave / def-pcm written out from the machine's parts; `check:def-templates`), `catalog-list.js` (the Library list: search, filters, groups, keys); the page's editor, out of app.js: `mmlisp-mode.js` (CodeMirror's MMLisp mode, highlight, indent, fold, the editor theme), `brackets.js` (the enclosing form and unmatched marks), `value-fields.js` (the values a drag or long-press edits, the hover / Logical Editor / bar marks), `playhead.js` (each track's token while it plays), `completion-sources.js` (the forms' templates, the defs a score names, the reference at the cursor), `fm-def.js` (a def-fm as the panel edits it); `check:editor-parts` holds the value fields, the def-fm writes, the brackets' close and the algorithm tables in node |
| `app/` | The page's other modules: `lessons.js` (+ `tutorial/`: Tools > Guide, a score per step; `check:lessons`), `i18n.js` (+ `i18n/<lang>.js`, `ui-texts.js`: ja / es packs generated by `tools/scripts/i18n-sync.mjs`), `recent-files.js` (Open Recent's handles in IndexedDB, the YM2608 rhythm ROM), `source-folder.js` / `archive.js` (the folder `:file` and imports resolve against: a granted directory, or a `.zip` / `.lzh` in memory; `check:archive`), `share-files.js` (a share link's files as one ZIP; `check:share`), `ai-bridge.js` (Tools > Connect to AI, the page's end of `tools/mcp/`), `ab-snapshots.js` (Edit > A/B Compare), `new-score.js` (File > New), `offline-cache.js` (fills the service worker's cache), `compile-worker.js` (the compile off the page's thread, for Build, Play and a drag's hot-swap), `theme-colors.js` (the themes and a custom one's colour arithmetic) |

Beside `src/` in `live/`: `index.html` (the page's markup), `app.js` (the
page's one module: its UI and state, a single file because its sections write
each other's bindings), `style.css`,
`worklet.js` (the chips' AudioWorklet), `sw.js` (the service worker),
`worker/` (the Cloudflare Worker for short share links: `/api/share`,
`/s/<id>`, `/api/share/<id>/files` on Workers KV; `wrangler.jsonc` deploys
the app to mmlisp.com), and the WASM cores `nuked-opn2.js`, `nuked-psg.js`,
`ymfm-ym2608.js`, `ymfm-ym2151.js`, `ymfm-ay8910.js`, `ymfm-ym2413.js`
(built from `third_party/` via `wasm/`).

The driver lives in `drv/`, with a first-party node toolchain in `drv/tools/`
(Z80 assembler, Z80 CPU emulator, machine model, gates — no external binaries).
The shipped Z80 engine is the pair-transport engine
generated from `drv/engine/` by `drv/tools/build-engine.mjs` (`docs/driver.md`
§5); `drv/68k/` is the C sequencer and the slot → pair converter, `drv/sgdk/`
the SGDK host. Its gate: `cd drv && npm run verify:all` must be green (C ≡
`drv-player.js`, converter ≡ its JS twin, the image on real scores).
The superseded engines are
at tags `archive/ring-engine` (the ring-consuming Z80 mixer) and
`archive/all-z80` (sequencer and mixer both on the Z80), and the engine's
research bench at `archive/dac-stream-bench`; their measurements live in
`.claude/memory/`. Read `.claude/memory/pcm.md` before touching PCM
in any layer, and `.claude/memory/driver-decisions.md` for the driver's
decision record.

`docs/driver.md` describes only the current design — when it changes, rewrite
the affected section; history belongs in git, the designer log and the memory.

Docs: `docs/language.md` is the canonical language reference;
`docs/guide.md` is the tutorial; `docs/cheatsheet.md` condenses the language
for people and for AI (the MCP server hands it out first) — a language change
updates it too (`cd tools && npm run check:cheatsheet` keeps its examples
compiling), and so does `live/src/lang/reference.js`, the Live Library's
reference entries (`npm run check:reference`), and their translations
(`npm run check:i18n`; `tools/README.md` § i18n says how a changed summary or
a new snippet gets translated). Driver/format design: `docs/driver.md`,
`docs/mmb.md`, `docs/opcodes.md`; IR: `docs/ir.md`. There are no per-version
spec files — new design decisions amend these documents directly.

## Running

```
cd live && npm run serve        # dev server on :5173 (serve:https for HTTPS)
cd live && npm run serve:worker # the app at / on :8787 with its Worker and a local KV (short share links)
```

`cd tools && npm run check:all` runs every gate below in one go (each
`check:*`, then drv's `verify:all`); `check:paths` holds every literal path
the code names (imports, workers, worklets, the page's references) to a
file; `check:owners` holds a call every entry must reach the same way to its
one function (the page's compile is `compileText`: an entry that calls the
compiler itself fails), so add an entry by calling the owner, and a rule to
`check-owners.mjs` when a call gets one; `cd live && npm run smoke` boots the page headless and fails on a page
error, an inline handler `window` does not define, a machine's score that
does not build and play, or an editor that does not highlight, fold, mark
the form at the cursor, hover a value, complete or show the playhead.
`npm run smoke:audition` (minutes; not in `check:all`) tries what a try
sounds — a Library row's ▶, the keys with the row highlighted, the keys and
the algorithm diagram's tap with the cursor in a def — for every kind of
thing on every machine, and fails on a page error or a try that neither sounds
nor says why.

The driver has gates — `cd drv && npm run verify:all` must be green — and
`cd tools && npm run check:mmlisp-strict` (with `check:cheatsheet`,
`check:reference` and `check:sample-fx`) checks the compiler.
`check:wavetable` and `check:fm-roles` hold the generated preset sets to their
scripts (`gen:wavetable`, `gen:fm-roles`), and `check:note-range` the channels'
note ranges to what the chips measure (`gen:note-ranges`).
`npm run check:snapshot` holds the toolchain's whole output (IR, the
preview's register log, MMB, VGM) for every test score to its baseline: a
refactor that must not change behavior keeps it green. `check:panel` holds
the panel's controls on both players (hold / release / read: a control
shows the score's value, a held one is the panel's through the score's
sweeps and macros, one let go stays until the score next writes it). `check:words`
writes every word every way (a value, `+` `*` `$slot`, sweeps) on every kind
of Mega Drive track and holds the preview to MMLispDRV there — a word is one
rule whatever track writes it; `check:loops` holds it there over several
passes of a track's loop, which the A/B gate's one pass does not;
`check:word-rule` holds every machine's channels, its sample ones too, to
the same rule
(a sweep with no :from starts at the value now, `+` `*` read it, `$slot`
the slot), where only md has a driver to compare with;
`check:note-path` holds every channel of every machine (its sample ones on a
sample) to the note's one path (where a note closes and how, its :keyon retriggers, a muted note's
silence). To write or
check a score as an AI, use the `mmlisp` MCP server (`/.mcp.json`,
`tools/mcp/README.md`): it compiles with diagnostics, renders WAV, serves the
docs and snippets, and — with Tools > Connect to AI on — edits and plays the
score open in the user's MMLisp Live. **The live app and the language have no automated
suite** beyond the boot smoke: verify those by playing them back
in the live environment, and call it out when a change is hard to verify that
way.

## Cross-session project memory

`.claude/memory/` holds session-persistent project state (current status,
remaining-work lists, in-flight feature plans) that the code and docs don't
yet record — checked in so cloud and local sessions share it. **Before
continuing multi-session work (e.g. the Z80 driver), read the relevant file
there first** (`.claude/memory/README.md` is the index). Keep it current:
update in place, delete files once the repo itself records the outcome.

## Working agreements

- **No legacy support.** v0.4-and-earlier behavior is not maintained; remove
  dead code that only served deprecated specs rather than guarding it.
- **Minimalism is about the output, not the tooling.** Every feature must
  justify its cost in language/IR complexity and eventual driver footprint.
  This constrains _what we expose and how it maps to hardware_ — it is not a
  call to micro-optimize the JS toolchain.
- **Directness.** Keep the path from MMLisp expression to driver instruction as
  short as possible; prefer explicit, predictable behavior over implicit magic.
- This is a design-heavy, collaborative project. For non-trivial language or
  IR changes, confirm the design before implementing — the spec is decided
  through discussion, not inferred.
