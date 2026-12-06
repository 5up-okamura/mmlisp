    import { IRPlayer, songOrEffectIr } from './src/player/ir-player.js';
    import { DrvPlayer } from './src/driver/drv-player.js';
    import { encodeMmb, bakeAuditionBank, bakeAuditionBlob } from './src/driver/export-mmb.js';
    import { abCompare, formatAbReport } from './src/render/ab-compare.js';
    import { renderVgm, configurePcmRate } from './src/export/export-vgm.js';
    import { exportMidi } from './src/export/export-midi.js';
    import { TARGETS, DEFAULT_TARGET, TONE_LANES, ALL_CHANNEL_NAMES, toneLaneOf, targetProfile, notYet, builtinNames, assetMark, targetsWith, PORT_TARGETS } from './src/machine/targets.js';
    import { fmInitVoice } from './src/ir/fm-words.js';
    import { opllRomVoices } from './src/machine/chips/ym2413.js';
    import { bakeAdpcmB } from './src/machine/chips/adpcm-b.js';
    import { bakePcm8, PCM8_RATE, PCM8_VOICES } from './src/machine/chips/msm6258.js';
    import { bakeSampleBank, hasSampleBank, sampleBankKind, playedSampleFiles, sliceSample } from './src/render/sample-bank.js';
    import { bakeRhythmStandIn } from './src/machine/chips/rhythm-rom.js';
    import { Mp4Muxer } from './src/export/mp4-mux.js';
    import { renderWav } from './src/export/export-wav.js';
    import { mixerStrips, renderStems, stemName, soloStrip, muteStrip } from './src/export/stems.js';
    import { newScoreSource, machineSummary } from './src/app/new-score.js';
    import { importMucom, MUCOM_TARGETS, voiceBankToMmlisp, pcmBankToMmlisp } from './src/import/import-mucom.js';
    import { parseDmf } from './src/import/import-dmf.js';
    import { parseFur } from './src/import/import-fur.js';
    import { parseVgm, analyzeVgm, defaultVgmOptions, vgmToMmlisp, vgmRows, vgmOnsets, vgmOnsetLists } from './src/import/import-vgm.js';
    import { tapBeat, fitBeat, shuffleOf, beatClock, warpOf, shuffleText, shuffleOfText, timingLine, timingOfLine } from './src/import/import-timing.js';
    import { RATE, PPQN } from './src/import/import-song.js';
    import { parseMdx, analyzeMdx, mdxToMmlisp } from './src/import/import-mdx.js';
    import { portRows, portScore, scoreTargetOf } from './src/port/score-port.js';
    import { parseMgs, analyzeMgs, mgsToMmlisp } from './src/import/import-mgs.js';
    import { parseNsf, runNsf, nsfSongOrder, nsfSongName, MAX_SECONDS as NSF_MAX_SECONDS } from './src/import/import-nsf.js';
    import { parseSf2, sf2Kits, sf2KitToMmlisp } from './src/import/import-sf2.js';
    import { analyzeSound, defaultResynthOptions, formantVoice, resynthFits, resynthToMmlisp, RESYNTH_MODES, RESYNTH_WIDTHS } from './src/import/import-resynth.js';
    import { patchToRegs, patchToDef, searchTasks, refineTasks, rankCandidates } from './src/import/voice-estimate.js';
    import { renderModel, RATE as FM_MODEL_RATE } from './src/machine/chips/fm-model.js';
    import { analyzeTracker, defaultTrackerOptions, trackerToMmlisp, trackerDests } from './src/import/import-tracker.js';
    import { parseMidi, analyzeMidi, defaultMidiOptions, midiToMmlisp, midiDests, GRIDS } from './src/import/import-midi.js';
    import { chipScoreToMidi, heardRoles } from './src/import/import-to-midi.js';
    import { compileForMidi } from './src/midi/midi-plan.js';
    import { VOL_UNITY, VEL_K_AUTO, velKRole, levelGain } from './src/ir/levels.js';
import { pitchToMidi } from './src/ir/pitch.js';
import { macroFrames, openingBpm as irInitialBpm } from './src/ir/timing.js';
    import { compileMMLisp } from './src/lang/mmlisp2ir.js';
import { collectImports, readImportsAsync, importPath, importKeyOf, dirnamePosix } from './src/lang/compile/imports.js';
    import { CorrelationTrigger } from './src/synth/scope-trigger.js';
    import { parse } from './src/lang/mmlisp-parser.js';
    import { SAMPLE_EFFECTS, applySampleEffects } from './src/audio/sample-fx.js';
    import { decodeWav } from './src/audio/wav-decode.js';
    import { readArchive, writeZip, zipWriter } from './src/app/archive.js';
    import { shareBundle, carriedWav, wavBytes } from './src/app/share-files.js';
    import { folderFromHandle, folderFromArchive, folderOfFile } from './src/app/source-folder.js';
    import { formatMMLisp } from './src/lang/mmlisp-formatter.js';
    import { portSnippet, portMode, fmVoiceNames } from './src/port/snippet-port.js';
    import { loopSelection, loopLengths, layeredNotes, matchNotes, applyLogical, logicalAffected, logicalInputError, excludedBy, lengthTicks, vectorAt, vectorOfWave, writeVector, sampleDefOf, writtenPoints, samplePoints, moveSamplePoint, samplePointEdit, trimSampleEdits, fxChainOf, fxAddEdit, fxRemoveEdit, fxParamEdit, fxAt, fxValueText, FX_CURVES, importFxChain, ownDefText, scoreDefsText } from './src/editor/edit-tools.js';
import { channelForms } from './src/lang/score-text.js';
    import { VectorEditor } from './src/editor/vector-editor.js';
    import { PcmEditor } from './src/editor/pcm-editor.js';
    import { ABSnapshots } from './src/app/ab-snapshots.js';
    import { createAiBridge, AI_BRIDGE_DEFAULT_PORT } from './src/app/ai-bridge.js';
    import { createCatalogList, setTextWithIcons } from './src/editor/catalog-list.js';
    import { REFERENCE, REFERENCE_CATEGORIES, referenceFor, namesOf } from './src/lang/reference.js';
    import { LANGUAGES, language, setLanguage, refSummary, refCategoryLabel, snippetAbout, lessonText, uiText } from './src/app/i18n.js';
    import { parseStep, stepKey, textKeys, firstUndone, neighbor, stepState, statusText, loadProgress as loadLessonProgress, saveProgress as saveLessonProgress } from './src/app/lessons.js';
    import { AC_FORMS, AC_TRACKS, AC_PARAMS, AC_MODE_VALUES } from './src/editor/completion-names.js';
    import { defTemplates, fmDefText } from './src/editor/def-templates.js';
    import { precacheApp } from './src/app/offline-cache.js';
    import { midiSupported, createMidiInput, midiVelToVel, ccToSliderValue } from './src/midi/midi-input.js';
    import { openMidiOutputs, MidiOutRun, midiPlanOf, midiOutSupported } from './src/midi/midi-output.js';
    import { GmOutput, GM_BANK_URL } from './src/midi/gm-output.js';
    import { recentSupported, loadRecent, addRecent, removeRecent, clearRecent, ensureReadAccess, loadRom, saveRom, loadDraftFiles, saveDraftFiles } from './src/app/recent-files.js';
    import { FM_IMPORT_FORMATS, buildMmlispVoiceFromDmp, slotToDisplayOps, makeVoiceNameFromFile, slugFromFileName, detectFmImportFormatKey, opmBankToMmlisp } from './src/import/import-fm-voices.js';

    // -----------------------------------------------------------------------
    // CodeMirror 6 — one vendored bundle (vendor/, built by scripts/vendor/)
    // -----------------------------------------------------------------------
    import { EditorView, Decoration, lineNumbers, keymap, layer, RectangleMarker, drawSelection, EditorState, EditorSelection, Compartment, Transaction, syntaxHighlighting, indentUnit, foldGutter, foldKeymap, codeFolding, history, historyField, foldState, historyKeymap, isolateHistory, standardKeymap, indentWithTab, insertNewlineAndIndent, simplifySelection, undo, redo, hoverTooltip, closeHoverTooltips, tooltips, autocompletion, closeBrackets, closeBracketsKeymap, snippetCompletion, startCompletion, selectedCompletion, search, searchKeymap, highlightSelectionMatches, openSearchPanel, selectNextOccurrence, selectSelectionMatches } from './vendor/codemirror.js';
    import { DEFAULT_THEME_ID, THEMES, contrastPole, colorsForState, THEME_FIELDS, parseHexRGB, toHex6 } from "./src/app/theme-colors.js";
    import { addCursorAt, bracketField, closeOpenBrackets, addCursorVertically, bracketLayer } from "./src/editor/brackets.js";
    import { AC_SNIPPETS, AC_FX_EXAMPLE, AC_DETAIL, scanDefNames, TRACK_KIND_OF_PART, AC_TRACK_SET, matchNames, nameCompletion, AC_WORDS, referenceCtxAt, defCompletion, AC_MUSIC_WORD, closeReferenceOnMove } from "./src/editor/completion-sources.js";
    import { OP_PARAMS, OP_REG_PARAMS, isFmVoiceDefNode, TWO_OP, ALG_CARRIERS, ALG_LAYOUT, ALG_EDGES, defaultFmRegs, fmParamToDefKey, defCloseAt, replaceOrInsertDefParam } from "./src/editor/fm-def.js";
    import { whitespaceFormatChanges, editorTheme, mmlispHighlight, mmlispMode, summarizeFoldHead, mmlispIndent, mmlispParenFold } from "./src/editor/mmlisp-mode.js";
    import { playheadField, resolvePlayhead, srcToRange, setPlayheadBase, setTrackLine, setSeq, playheadLayer } from "./src/editor/playhead.js";
    import { findAtomAt, fieldsForAtom, NAME_DEF_HEADS, clampField, NOTE_TO_IDX, CHROMA, setBars, fieldAtOffset, fmtNum, barAtOffset, setHover, setLogicalMarks, logicalSharedMark, logicalMark, logicalField, hoverField, barField } from "./src/editor/value-fields.js";

    const abHistory = new Compartment();

    // Follow Playback (MMLisp menu): while playing, keep the highlighted notes
    // in view without chasing every one. Nothing moves while the highlights sit
    // inside the band (the editor less FOLLOW_BAND at top and bottom); once one
    // leaves it, the view glides to put them at the top of the band — so a
    // looping pattern holds still, a melody turns the page, and the view
    // travels at section changes. Highlights spread wider than the band: the
    // view goes where the music is busiest — the largest group that fits, the
    // lowest track winning a tie — but only for a group FOLLOW_GAIN larger
    // than what is on screen above the bottom band, and no sooner than
    // FOLLOW_DWELL_MS after the last turn, so it does not hop between
    // near-equal places; with nothing left on screen it turns at once.
    // Scrolling, clicking or typing in the editor hands the view back for
    // FOLLOW_HOLD_MS. The on/off pref is loaded with the others; a video take
    // follows whatever it says (followOn).
    const FOLLOW_BAND = 0.2;
    const FOLLOW_GLIDE_MS = 700;
    const FOLLOW_HOLD_MS = 4000;
    const FOLLOW_GAIN = 2;
    const FOLLOW_DWELL_MS = 4000;
    let _follow = false;
    let _followTake = false; // a video take is recording: follow regardless of the pref
    const followOn = () => _follow || _followTake;
    let _followLastTurn = 0;
    let _followHoldUntil = 0;
    let _followRaf = 0;
    let _followAnim = null; // { from, to, t0 } scrollTop glide in flight

    function followSchedule(view) {
      if (!followOn() || _followRaf) return;
      _followRaf = requestAnimationFrame(() => { _followRaf = 0; followCheck(view); });
    }

    function followCheck(view) {
      if (!followOn() || performance.now() < _followHoldUntil) return;
      const v = view.state.field(playheadField);
      const spans = [];
      const addSpan = (r, k) => spans.push({
        k, top: view.lineBlockAt(r.from).top, bottom: view.lineBlockAt(r.to).bottom,
      });
      for (const [k, r] of v.toks) addSpan(r, k);
      for (const r of v.seqs.values()) addSpan(r, Infinity);
      if (!spans.length) return;
      const sc = view.scrollDOM;
      const h = sc.clientHeight;
      const band = h * FOLLOW_BAND;
      const room = h - 2 * band;
      // Block tops are document-relative; this puts them in scrollTop terms.
      const offset = view.documentTop - sc.getBoundingClientRect().top + sc.scrollTop;
      spans.sort((a, b) => a.top - b.top);
      let best = null;
      for (let i = 0; i < spans.length; i++) {
        let bottom = spans[i].bottom, minK = spans[i].k, j = i;
        while (j + 1 < spans.length && Math.max(bottom, spans[j + 1].bottom) - spans[i].top <= room) {
          j++;
          bottom = Math.max(bottom, spans[j].bottom);
          minK = Math.min(minK, spans[j].k);
        }
        const n = j - i + 1;
        if (!best || n > best.n || (n === best.n && minK < best.minK)) {
          best = { n, minK, top: spans[i].top + offset, bottom: bottom + offset };
        }
      }
      // Judge against where a glide in flight is heading, not where it is.
      const at = _followAnim ? _followAnim.to : sc.scrollTop;
      if (best.top >= at + band && best.bottom <= at + h - band) return;
      // What is on screen and not yet at the bottom band is kept unless the
      // busiest group is clearly busier, and not again right after a turn.
      const onScreen = spans.filter((sp) => sp.top + offset >= at && sp.bottom + offset <= at + h - band).length;
      if (onScreen && (best.n < onScreen + FOLLOW_GAIN || performance.now() - _followLastTurn < FOLLOW_DWELL_MS)) return;
      const max = sc.scrollHeight - h;
      // Page-turn: the group lands at the top of the band, leaving the rest of
      // the view for what comes next rather than for what just played.
      const target = Math.round(Math.max(0, Math.min(max, best.top - band)));
      if (Math.abs(target - at) < 2) return;
      _followLastTurn = performance.now();
      followGlide(sc, target);
    }

    function followGlide(sc, to) {
      const start = !_followAnim;
      _followAnim = { from: sc.scrollTop, to, t0: performance.now() };
      if (!start) return; // the running frame loop picks up the new target
      const step = (now) => {
        const a = _followAnim;
        if (!a) return;
        const p = Math.min(1, (now - a.t0) / FOLLOW_GLIDE_MS);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; // ease in-out
        sc.scrollTop = a.from + (a.to - a.from) * e;
        if (p < 1) requestAnimationFrame(step);
        else _followAnim = null;
      };
      requestAnimationFrame(step);
    }

    function followHold() {
      _followHoldUntil = performance.now() + FOLLOW_HOLD_MS;
      _followAnim = null;
    }

    const followPlayhead = [
      EditorView.updateListener.of((u) => {
        if (followOn() && u.startState.field(playheadField) !== u.state.field(playheadField)) followSchedule(u.view);
      }),
      EditorView.domEventHandlers({
        wheel: () => { followHold(); return false; },
        touchstart: () => { followHold(); return false; },
        mousedown: () => { followHold(); return false; },
        // A shortcut (Cmd/Ctrl+Enter to play …) is not the user taking the view.
        keydown: (e) => { if (!e.metaKey && !e.ctrlKey) followHold(); return false; },
      }),
    ];

    // Build-confirmation flash: rectangles fitted to each visible line's text
    // width (below the glyphs), filled and faded out via CSS. Driven by a plain
    // flag + a no-op dispatch (see flashBuild) — no StateField needed.
    let _buildFlashOn = false;
    let _buildFlashRange = null; // { from, to } to flash only those lines, else every visible one
    const buildFlashLayer = layer({
      above: false, // behind the text, so the flash sits under the glyphs
      class: 'cm-buildFlashLayer',
      update: () => true,
      markers: (view) => {
        if (!_buildFlashOn) return [];
        const markers = [];
        const doc = view.state.doc;
        const { from: vpFrom, to: vpTo } = view.viewport;
        const r = _buildFlashRange;
        const last = r ? Math.min(vpTo, r.to) : vpTo;
        let pos = r ? Math.max(vpFrom, r.from) : vpFrom;
        while (pos <= last) {
          const line = doc.lineAt(pos);
          if (line.to > line.from) {
            try {
              for (const m of RectangleMarker.forRange(
                view,
                'cm-buildFlash',
                EditorSelection.range(line.from, line.to),
              )) markers.push(m);
            } catch (_) {}
          }
          pos = line.to + 1;
        }
        return markers;
      },
    });


    // Parse cache: hover reclassifies on pointer moves, but the document only
    // changes on edits. CM's doc is immutable, so key the parse on the doc
    // object and reuse it (null = last parse failed) until the next edit.
    let _astCacheDoc = null, _astCacheRoots = null;
    function parseCached(doc) {
      if (doc === _astCacheDoc) return _astCacheRoots;
      _astCacheDoc = doc;
      try { _astCacheRoots = parse(doc.toString()); }
      catch (_) { _astCacheRoots = null; }
      return _astCacheRoots;
    }

    // Map a document offset to the editable token at that position.
    // Returns { tokenRange:[from,to], fields:[Field,...], keyword } or null.
    function classifyToken(state, offset) {
      const doc = state.doc;
      const roots = parseCached(doc);
      if (!roots) return null;
      const hit = findAtomAt(roots, doc, offset, null);
      if (!hit) return null;
      const fields = fieldsForAtom(String(hit.node.value), hit.from, hit.to, hit.keyword)
        ?? nameFields(state, hit);
      if (!fields) return null;
      return { tokenRange: [hit.from, hit.to], fields, keyword: hit.keyword };
    }

    let _nameKindsFor = [], _nameKinds = null;
    function nameFields(state, hit) {
      if (hit.prev && NAME_DEF_HEADS.has(hit.prev)) return null;
      const key = [state.doc, _importSources, _acPresetDefs];
      if (!_nameKinds || key.some((k, i) => k !== _nameKindsFor[i])) {
        _nameKinds = new Map();
        for (const d of [...scoreDefNames(state), ...(_acPresetDefs ?? [])])
          if ((d.kind === 'voice' || d.kind === 'sample' || d.kind === 'wave') && !_nameKinds.has(d.name)) _nameKinds.set(d.name, d.kind);
        _nameKindsFor = key;
      }
      const name = String(hit.node.value);
      const kind = _nameKinds.get(name);
      if (!kind) return null;
      return [{ kind: 'name', range: [hit.from, hit.to], value: name, label: kind, writeBack: (n) => n }];
    }

    // --- Applying edits (with debounced hot-swap while playing) ---
    let _hotSwapTimer = null;
    function scheduleHotSwap() {
      if (!player || typeof player.isPlaying !== 'function' || !player.isPlaying()) return;
      clearTimeout(_hotSwapTimer);
      _hotSwapTimer = setTimeout(async () => {
        const { ir, ok } = await refreshImportsAndCompile();
        // (Only the text changed: the samples are baked again when what the
        // score plays of them did, not for every step of a drag.)
        if (ok && player?.isPlaying?.()) await swapRun(ir, { sync: 'changed' });
      }, 140);
    }
    function applyText(from, to, text) {
      if (editorView.state.sliceDoc(from, to) === text) return;
      editorView.dispatch({ changes: { from, to, insert: text } });
      scheduleHotSwap();
    }
    function applyFieldEdit(field, rawValue) {
      const v = clampField(field, rawValue);
      const text = field.writeBack(v);
      applyText(field.range[0], field.range[1], text);
      return v;
    }
    // Shift a note name by `dir` semitones, staying within the same octave
    // (crossing b→c or c→b is out of scope: octave lives in :oct / > / <).
    function nudgePitch(field, dir) {
      const idx = NOTE_TO_IDX[field.value.note];
      if (idx == null) return;
      const next = idx + dir;
      if (next < 0 || next > 11) return;
      applyText(field.range[0], field.range[1], CHROMA[next]);
    }
    function nudgeAtCursor(dir, coarse) {
      const st = editorView.state;
      const info = classifyToken(st, st.selection.main.head);
      if (!info) return false;
      const field = info.fields[0];
      if (field.kind === 'name') return false;
      if (field.kind === 'pitch') { nudgePitch(field, dir); return true; }
      applyFieldEdit(field, field.value + dir * (field.step || 1) * (coarse ? 10 : 1));
      return true;
    }
    // Re-anchor bar markers to the just-compiled document. Called from applyCompile.
    function refreshBarMarkers(base = null) {
      if (!editorView) return;
      const doc = editorView.state.doc;
      const out = [];
      const tracks = _lastGoodIR?.tracks ?? [];
      for (let ti = 0; ti < tracks.length; ti++) {
        const bars = tracks[ti].bars;
        if (!bars?.length) continue;
        const head = _chStripModel.find((e) => e.trackIndex === ti)?.head ?? `track ${ti + 1}`;
        let prev = 0;
        for (const bar of bars) {
          const r = resolvePlayhead({ line: bar.line, column: bar.column, endLine: bar.line, endColumn: bar.column + 1 },
            base?.doc ?? doc, base?.changes ?? null, doc);
          if (!r) { prev = bar.tick; continue; }
          out.push({ from: r[0], to: r[1], ordinal: bar.ordinal, tick: bar.tick, barLen: bar.tick - prev, head });
          prev = bar.tick;
        }
      }
      editorView.dispatch({ effects: setBars.of(out) });
    }

    // --- Shared popup component (slider / stepper / piano / bar info) ---
    // One reusable floating panel; its body is swapped per the token's fields.
    // Long-press (desktop + touch) opens it; it stays until dismissed.
    let _popup = null; // { el, tokenStart, kind }
    function closePopup() {
      if (!_popup) return;
      _popup.el.remove();
      _popup = null;
      document.removeEventListener('pointerdown', onDocPointerForPopup, true);
      document.removeEventListener('keydown', onKeyForPopup, true);
    }
    function onDocPointerForPopup(e) {
      if (_popup && !_popup.el.contains(e.target)) closePopup();
    }
    function onKeyForPopup(e) {
      if (e.key === 'Escape') { closePopup(); e.stopPropagation(); }
    }
    function positionPopup(el, offset) {
      const c = editorView.coordsAtPos(offset);
      if (!c) return;
      el.style.left = Math.round(c.left) + 'px';
      el.style.top = Math.round(c.bottom + 4) + 'px';
    }
    function makePopupShell(offset) {
      closePopup();
      const el = document.createElement('div');
      el.className = 'val-popup';
      // No close button — a pointerdown outside the popup (e.g. tapping the
      // editor) dismisses it; Esc also closes. See onDocPointerForPopup.
      document.body.appendChild(el);
      positionPopup(el, offset);
      // Defer the outside-click listener so the opening press does not close it.
      setTimeout(() => {
        document.addEventListener('pointerdown', onDocPointerForPopup, true);
        document.addEventListener('keydown', onKeyForPopup, true);
      }, 0);
      return el;
    }

    // --- Panel value editing: tap a number to open a stepper popup ---------
    // Reuses the .val-popup component. A descriptor is {min,max,step,get,set};
    // set() writes through the row's existing slider/knob path. Values are
    // clamped to [min,max] when both are known (same range as the control).
    function openPanelValuePopup(anchorEl, desc) {
      closePopup();
      const el = document.createElement('div');
      el.className = 'val-popup';
      const row = document.createElement('div');
      row.className = 'val-row';
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'val-num';
      const step = desc.step || 1;
      const hasMin = Number.isFinite(desc.min), hasMax = Number.isFinite(desc.max);
      if (hasMin) input.min = desc.min;
      if (hasMax) input.max = desc.max;
      input.step = step;
      input.value = desc.get();
      const clamp = (v) => {
        if (hasMin) v = Math.max(desc.min, v);
        if (hasMax) v = Math.min(desc.max, v);
        return v;
      };
      const apply = (v, reflect) => {
        if (!Number.isFinite(v)) return;
        const c = clamp(v);
        desc.set(c);
        if (reflect || c !== v) input.value = c; // snap the field when clamped
      };
      input.oninput = () => {
        if (input.value === '' || input.value === '-') return;
        apply(Number(input.value), false);
      };
      input.onkeydown = (e) => { if (e.key === 'Enter') closePopup(); };
      const dec = document.createElement('button');
      dec.type = 'button'; dec.className = 'tb-btn val-step'; dec.textContent = '−';
      dec.onclick = () => apply(desc.get() - step, true);
      const inc = document.createElement('button');
      inc.type = 'button'; inc.className = 'tb-btn val-step'; inc.textContent = '+';
      inc.onclick = () => apply(desc.get() + step, true);
      row.appendChild(input); row.appendChild(dec); row.appendChild(inc);
      el.appendChild(row);
      document.body.appendChild(el);
      const r = anchorEl.getBoundingClientRect();
      el.style.top = Math.round(r.bottom + 4) + 'px';
      el.style.left = Math.round(Math.max(4, Math.min(r.left, window.innerWidth - el.offsetWidth - 8))) + 'px';
      _popup = { el, kind: 'panel' };
      setTimeout(() => {
        document.addEventListener('pointerdown', onDocPointerForPopup, true);
        document.addEventListener('keydown', onKeyForPopup, true);
      }, 0);
      input.focus(); input.select();
    }
    function sliderValueDesc(slider) {
      return {
        min: slider.min === '' ? NaN : Number(slider.min),
        max: slider.max === '' ? NaN : Number(slider.max),
        step: Number(slider.step) || 1,
        get: () => Number(slider.value),
        set: (v) => { slider.value = v; slider.dispatchEvent(new Event('input', { bubbles: true })); letGoOf(slider); },
      };
    }
    function channelVolDesc(head, valEl) {
      return {
        min: 0, max: 31, step: 1,
        get: () => ctlShown(`vol:${head}`, VOL_UNITY),
        set: (v) => {
          panelHold(`vol:${head}`, v);
          panelRelease(`vol:${head}`);
        },
      };
    }
    // Delegated so dynamically-built rows (op/dyn params, channel strips) work.
    document.addEventListener('click', (e) => {
      const val = e.target.closest('.knob-label span.val, .ch-vol-val');
      if (!val) return;
      if (val.classList.contains('ch-vol-val')) {
        const head = val.closest('.ch-col')?.querySelector('[data-head]')?.dataset.head;
        if (head != null) openPanelValuePopup(val, channelVolDesc(head, val));
        return;
      }
      const slider = val.closest('.knob-wrap')?.querySelector('input[type=range]');
      if (slider && !slider.disabled) openPanelValuePopup(val, sliderValueDesc(slider));
    });

    // Re-fetch a field by index from the live document (offsets shift as we edit).
    function liveField(tokenStart, idx) {
      const info = classifyToken(editorView.state, tokenStart);
      return info ? info.fields[idx] : null;
    }
    function buildNumberRow(el, tokenStart, idx, field) {
      const row = document.createElement('div');
      row.className = 'val-row';
      const label = document.createElement('span');
      label.className = 'val-label';
      label.textContent = field.label;
      row.appendChild(label);
      const dec = document.createElement('button');
      dec.className = 'tb-btn val-step'; dec.textContent = '−';
      const inc = document.createElement('button');
      inc.className = 'tb-btn val-step'; inc.textContent = '+';
      const bounded = field.min != null && field.max != null;
      let input;
      if (bounded) {
        input = document.createElement('input');
        input.type = 'range';
        input.min = field.min; input.max = field.max; input.step = field.step || 1;
      } else {
        input = document.createElement('input');
        input.type = 'number';
        input.step = field.step || 1;
        input.className = 'val-num';
      }
      // The edited value is visible live in the editor source, so the row needs
      // no separate readout — the control just reflects the current value.
      input.value = field.value;
      const commit = (v) => {
        const f = liveField(tokenStart, idx);
        if (!f) { closePopup(); return; }
        input.value = applyFieldEdit(f, v);
      };
      input.oninput = () => commit(Number(input.value));
      dec.onclick = () => { const f = liveField(tokenStart, idx); if (f) commit(f.value - (f.step || 1)); };
      inc.onclick = () => { const f = liveField(tokenStart, idx); if (f) commit(f.value + (f.step || 1)); };
      row.appendChild(input);
      row.appendChild(dec);
      row.appendChild(inc);
      el.appendChild(row);
    }
    // Resolve the sounding pitch + hardware channel for a note token from the
    // last built IR (so the piano can preview and highlight the current note).
    function resolveNoteContext(tokenStart) {
      const doc = editorView.state.doc;
      const tracks = _lastGoodIR?.tracks ?? [];
      for (const entry of _chStripModel) {
        const evs = tracks[entry.trackIndex]?.events;
        if (!evs) continue;
        for (const ev of evs) {
          if (ev.cmd !== 'NOTE_ON' || !ev.src) continue;
          let r; try { r = srcToRange(doc, ev.src); } catch (_) { continue; }
          if (r[0] === tokenStart) {
            return { midi: pitchToMidi(ev.args?.pitch ?? 'c4'), slot: entry.slot ?? FM_SLOTS[0] };
          }
        }
      }
      return null;
    }
    function buildPitchRow(el, tokenStart, idx, field) {
      const ctx = resolveNoteContext(tokenStart) ?? { midi: 60, slot: FM_SLOTS[0] };
      const octaveBase = Math.floor(ctx.midi / 12) * 12;
      const curIdx = NOTE_TO_IDX[field.value.note];
      // Reuse the dock keyboard's construction (KB_WHITE_SEMITONES / KB_BLACK_DEFS
      // + .kb-key classes), one octave, so it looks identical to the panel.
      const piano = document.createElement('div');
      piano.className = 'val-piano';
      const whiteRow = document.createElement('div');
      whiteRow.className = 'kb-white-row';
      whiteRow.style.gridTemplateColumns = 'repeat(7, minmax(0, 1fr))';
      const blackRow = document.createElement('div');
      blackRow.className = 'kb-black-row';
      const press = (s, btn) => {
        const f = liveField(tokenStart, idx);
        if (!f) { closePopup(); return; }
        startPreviewNote(ctx.slot, octaveBase + s);
        applyText(f.range[0], f.range[1], CHROMA[s]);
        piano.querySelectorAll('.kb-key.cur').forEach((k) => k.classList.remove('cur'));
        btn.classList.add('cur');
      };
      const mkKey = (s, cls) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = cls + (s === curIdx ? ' cur' : '');
        btn.onpointerdown = (e) => { e.preventDefault(); btn.classList.add('down'); press(s, btn); };
        btn.onpointerup = btn.onpointerleave = () => { btn.classList.remove('down'); previewNoteOff(ctx.slot); };
        return btn;
      };
      for (const s of KB_WHITE_SEMITONES) whiteRow.appendChild(mkKey(s, 'kb-key'));
      for (const def of KB_BLACK_DEFS) {
        const btn = mkKey(def.semitone, 'kb-key black');
        btn.style.left = `${(def.whiteAfter / 7) * 100}%`;
        btn.style.width = 'calc((100% / 7) - 2px)';
        blackRow.appendChild(btn);
      }
      piano.appendChild(whiteRow);
      piano.appendChild(blackRow);
      piano.oncontextmenu = (e) => e.preventDefault();
      piano.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      el.appendChild(piano);
    }
    function openTokenPopup(tokenStart) {
      const info = classifyToken(editorView.state, tokenStart);
      if (!info) return;
      if (info.fields[0].kind === 'name') return openNamePicker(...info.tokenRange);
      const el = makePopupShell(info.tokenRange[0]);
      _popup = { el, tokenStart, kind: 'token' };
      info.fields.forEach((f, i) => {
        if (f.kind === 'pitch') buildPitchRow(el, tokenStart, i, f);
        else buildNumberRow(el, tokenStart, i, f);
      });
    }
    function openBarPopup(bar) {
      const el = makePopupShell(bar.from);
      _popup = { el, tokenStart: bar.from, kind: 'bar' };
      const info = document.createElement('div');
      info.className = 'val-bar-info';
      const beats = Math.round((bar.barLen / 96) * 100) / 100;
      info.innerHTML =
        `<div class="val-bar-head">${bar.head}${bar.stale ? ' <span class="val-stale">(stale)</span>' : ''}</div>` +
        `<div>Bar ${bar.ordinal}</div>` +
        `<div>${bar.barLen} ticks · ${beats} beat${beats === 1 ? '' : 's'}</div>`;
      el.appendChild(info);
    }

    // --- Pointer interactions: long-press → popup, Alt+drag → scrub ---
    let _drag = null;       // { field, orig, curFrom, curLen, startX, startY, downPos, moved }
    let _press = null;      // { offset, x, y, timer } — value-token long-press
    let _tap = null;        // { offset, x, y } — bar-marker tap (opens on pointerup)
    const LONG_PRESS_MS = 450, MOVE_CANCEL = 8, DRAG_PX_PER_STEP = 6;
    function cancelPress() {
      if (_press) { clearTimeout(_press.timer); _press = null; }
    }
    function endDrag() { _drag = null; }
    let _hoverKey = '';
    // Cache the classification by pointer offset. mousemove fires per pixel but
    // the character under it rarely changes; on the same offset we reuse the
    // last result and skip classifyToken entirely (only the hint + Alt cursor,
    // which are cheap, still update to track the pointer / modifier).
    let _lastHover = { pos: -2, range: null, hint: null, canScrub: false };
    function updateHoverAt(view, e) {
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      let range, hint, canScrub;
      if (pos === _lastHover.pos) {
        ({ range, hint, canScrub } = _lastHover);
      } else {
        range = null; hint = null; canScrub = false;
        if (pos != null) {
          const info = classifyToken(view.state, pos);
          if (info) {
            range = info.tokenRange;
            const f = fieldAtOffset(info, pos);
            canScrub = f.kind !== 'name';
            hint = f.kind === 'name'
              ? `${f.label} ${f.value} · long-press for the list`
              : f.kind === 'pitch'
              ? `note ${f.value.note} · long-press / Alt-drag`
              : `${f.label} ${fmtNum(f.value, f.isFloat)}${f.min != null ? ` · ${f.min}–${f.max}` : ''} · long-press / Alt-drag`;
          } else {
            const bar = barAtOffset(view.state, pos);
            if (bar) { range = [bar.from, bar.to]; hint = `Bar ${bar.ordinal} · ${bar.barLen} ticks · tap`; }
          }
        }
        _lastHover = { pos, range, hint, canScrub };
        // Re-dispatch the underline only when the hovered token changed.
        const key = range ? `${range[0]}:${range[1]}` : '';
        if (key !== _hoverKey) {
          _hoverKey = key;
          view.dispatch({ effects: setHover.of(range) });
        }
      }
      showHint(range && hint ? hint : null, e);
      view.scrollDOM.style.cursor = (canScrub && e.altKey) ? 'ns-resize' : '';
    }
    let _hintEl = null;
    function showHint(text, e) {
      // A popup is the fuller affordance; don't double up with the hover hint.
      if (!text || _popup) { if (_hintEl) _hintEl.style.display = 'none'; return; }
      if (!_hintEl) {
        _hintEl = document.createElement('div');
        _hintEl.className = 'val-hint';
        document.body.appendChild(_hintEl);
      }
      _hintEl.textContent = text;
      _hintEl.style.display = 'block';
      _hintEl.style.left = Math.round(e.clientX + 12) + 'px';
      _hintEl.style.top = Math.round(e.clientY + 16) + 'px';
    }

    const valueEditHandlers = {
      pointerdown(e, view) {
        if (e.button != null && e.button !== 0) return false;
        const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
        if (pos == null) return false;
        // Alt+drag (mouse only) → immediate scrub of the field under the pointer.
        if (e.altKey && e.pointerType !== 'touch') {
          const info = classifyToken(view.state, pos);
          if (info) {
            const field = fieldAtOffset(info, pos);
            if (field.kind !== 'pitch' && field.kind !== 'name') {
              // Claim the gesture, but stay undecided until the pointer moves:
              // an Alt-drag scrubs, an Alt-click that never moves adds a cursor
              // here (pointerup). Without this, Alt over a value would be the
              // one place in the document where a cursor cannot be placed.
              _drag = {
                field, orig: field.value,
                curFrom: field.range[0], curLen: field.range[1] - field.range[0],
                startX: e.clientX, startY: e.clientY, downPos: pos, moved: false,
              };
              e.preventDefault();
              return true;
            }
          }
        }
        // A value token arms a long-press → popup (a plain tap still edits text).
        // A bar marker | has nothing to edit, so it opens its info popup on a
        // plain tap/click (resolved on pointerup so a drag/scroll is exempt).
        cancelPress();
        _tap = null;
        if (classifyToken(view.state, pos)) {
          _press = {
            offset: pos, x: e.clientX, y: e.clientY,
            timer: setTimeout(() => {
              const info = classifyToken(view.state, _press.offset);
              if (info) openTokenPopup(info.tokenRange[0]);
              _press = null;
            }, LONG_PRESS_MS),
          };
        } else if (barAtOffset(view.state, pos)) {
          _tap = { offset: pos, x: e.clientX, y: e.clientY };
        }
        return false;
      },
      pointermove(e, view) {
        if (_drag) {
          if (Math.abs(e.clientX - _drag.startX) > MOVE_CANCEL ||
              Math.abs(e.clientY - _drag.startY) > MOVE_CANCEL) _drag.moved = true;
          // Drag up = increase, down = decrease (matches a slider / knob).
          const steps = Math.round((_drag.startY - e.clientY) / DRAG_PX_PER_STEP) * (_drag.field.step || 1) * (e.shiftKey ? 10 : 1);
          const v = clampField(_drag.field, _drag.orig + steps);
          const text = _drag.field.writeBack(v);
          applyText(_drag.curFrom, _drag.curFrom + _drag.curLen, text);
          _drag.curLen = text.length;
          e.preventDefault();
          return true;
        }
        if (_press && (Math.abs(e.clientX - _press.x) > MOVE_CANCEL || Math.abs(e.clientY - _press.y) > MOVE_CANCEL)) cancelPress();
        if (_tap && (Math.abs(e.clientX - _tap.x) > MOVE_CANCEL || Math.abs(e.clientY - _tap.y) > MOVE_CANCEL)) _tap = null;
        updateHoverAt(view, e);
        return false;
      },
      pointerup(_e, view) {
        // An Alt press that never became a drag is an Alt-click: place a cursor.
        if (_drag && !_drag.moved) addCursorAt(view, _drag.downPos);
        endDrag();
        cancelPress();
        if (_tap) { const bar = barAtOffset(view.state, _tap.offset); if (bar) openBarPopup(bar); _tap = null; }
        return false;
      },
      pointercancel() { endDrag(); cancelPress(); _tap = null; return false; },
      pointerleave(e, view) {
        cancelPress();
        _tap = null;
        _hoverKey = '';
        _lastHover.pos = -2;
        view.dispatch({ effects: setHover.of(null) });
        showHint(null, e);
        view.scrollDOM.style.cursor = '';
        return false;
      },
    };


    // Every curve head takes the same `A..B :len L` shape (§11), so generate
    // rather than list. `noise` is left out: as a head it is also a track name,
    // and the track is what `(noise` almost always means.
    for (const head of AC_FORMS) {
      if (!/^(linear|sin|triangle|square|saw|ramp|pink|perlin|brown|ease-)/.test(head)) continue;
      AC_SNIPPETS[head] = `${head} \${1:0}..\${2:100} :len \${3:8}`;
    }
    for (const [name, fx] of Object.entries(SAMPLE_EFFECTS)) {
      const stops = [], unwritten = [];
      for (const [k, p] of Object.entries(fx.params)) {
        const v = AC_FX_EXAMPLE[`${name}.${k}`]
          ?? (p.def === null ? null : p.kind === 'time' ? `${Math.round(p.def * 1000)}ms` : String(p.def));
        if (v === null) { unwritten.push(`:${k}`); continue; }
        stops.push(`:${k} \${${stops.length + 1}:${v}}`);
      }
      AC_SNIPPETS[name] = [name, ...stops].join(' ');
      AC_DETAIL[name] = unwritten.length ? `effect — also ${unwritten.join(' ')}` : 'effect';
    }

    const _acImportDefs = new WeakMap(); // an _importSources map -> its scanned defs
    function importedDefNames() {
      let defs = _acImportDefs.get(_importSources);
      if (!defs) {
        defs = [];
        for (const [path, text] of _importSources)
          for (const d of scanDefNames(text, path.replace(/\/set\.mmlisp$/, '').replace(/^.*\//, '')))
            defs.push({ ...d, path });
        _acImportDefs.set(_importSources, defs);
      }
      return defs;
    }
    // The `:target` the text names now: what a list of names goes by, a compile
    // being as far behind as the last Build. Read off the text, as a list is
    // asked for mid-form, where the score does not parse.
    function scoreTarget(doc) {
      return /^\s*\(def-score\b(?:"[^"]*"|[^)"])*?:target\s+([\w-]+)/m.exec(doc.toString())?.[1] ?? null;
    }
    function scoreDefNames(state, text = state.doc.toString(), imports = null) {
      const seen = new Set();
      const out = [];
      for (const d of [...scanDefNames(text, '', imports), ...importedDefNames(), ...builtinNames(targetProfile(scoreTarget(state.doc)))]) {
        const key = `${d.kind} ${d.name}`; // a voice and a wave can share a name
        if (seen.has(key)) continue; // a local def overrides an imported one
        seen.add(key);
        out.push(d);
      }
      return out;
    }

    // Every preset set's voices and samples, imported or not, so a name can be
    // found before its set is: picking one writes the set's (import …) as
    // well. Read once, from the set files the Library caches (never a sample's
    // audio — that loads only when it is auditioned), then filtered per
    // keystroke.
    let _acPresetDefs = null;              // [{ name, kind, about, from, set }] once read
    let _acPresetLoad = null;
    function loadPresetDefNames() {
      _acPresetLoad ??= (async () => {
        try {
          const { sets } = await loadLibraryCatalog();
          const loaded = await Promise.all(sets.map((path) => loadLibrarySet(path)
            .catch((e) => { log('Completion: ' + e.message, 'err'); return null; })));
          _acPresetDefs = loaded.filter(Boolean).flatMap((set) =>
            scanDefNames(set.text, librarySetName(set.path))
              .filter((d) => d.kind === 'voice' || d.kind === 'sample' || d.kind === 'macro' || d.kind === 'wave')
              .map((d) => ({ ...d, set: set.path })));
        } catch (e) {
          log('Completion: ' + e.message, 'err');
          _acPresetDefs = [];
        }
      })();
      return _acPresetLoad;
    }
    function withPresetNames(fn) {
      return _acPresetDefs ? fn() : loadPresetDefNames().then(fn);
    }

    function headPartKind(head) {
      const part = targetProfile(_lastGoodIR?.metadata?.target).partOf(head)
        ?? Object.values(TARGETS).find((t) => t.partOf(head))?.partOf(head);
      return TRACK_KIND_OF_PART[part?.kind] ?? null;
    }
    function trackKindAt(text, pos) {
      const open = [];
      for (let i = 0; i < pos; i++) {
        const ch = text[i];
        if (ch === '"') { for (i++; i < pos && text[i] !== '"'; i++) if (text[i] === '\\') i++; }
        else if (ch === ';') { while (i < pos && text[i] !== '\n') i++; }
        else if (ch === '(') open.push(i);
        else if (ch === ')') open.pop();
      }
      for (let k = open.length - 1; k >= 0; k--) {
        const head = /^[^\s()[\]";]*/.exec(text.slice(open[k] + 1, open[k] + 32))[0];
        if (AC_TRACK_SET.has(head)) return headPartKind(head);
      }
      return null;
    }

    // The names a bare word or `@` can become at `pos`: the score's own defs,
    // its imports, then every preset set it does not import yet — each name
    // once, the nearest winning, as when compiling. Voices and samples follow
    // the track, and what the track plays — voices, samples, on PSG the
    // macros — comes before the rest. `importSet` is the set a pick must
    // import first, judged by the (import …) lines written now: the imports'
    // text is re-read only on Build.
    function pickableNames(state, pos) {
      const text = state.doc.toString();
      const track = trackKindAt(text, pos);
      const fits = (d) => d.kind === 'voice' ? track == null || track === 'voice' || track === 'midi'
        : d.kind === 'sample' ? track == null || track === 'sample'
        : d.kind === 'wave' ? track == null || track === 'wave'
        : d.kind !== 'val' && d.kind !== 'fn';
      const own = track === 'psg' ? 'macro' : track;
      const imported = new Set();
      const seen = new Set();
      const out = [];
      // A ROM voice read as 4-op stands aside for a preset of its name: the
      // pick imports it (presets/fm-roles), and it is the better sound.
      const presetVoices = new Set(_acPresetDefs.filter((d) => d.kind === 'voice').map((d) => d.name));
      for (const d of [...scoreDefNames(state, text, imported), ..._acPresetDefs]) {
        if (d.from === 'ROM 4-op' && presetVoices.has(d.name)) continue;
        const key = `${d.kind} ${d.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const set = d.set ?? (_librarySetCache.has(d.path) ? d.path : null);
        if (fits(d)) out.push(set && !imported.has(set) ? { ...d, importSet: set } : d);
      }
      return own ? [...out.filter((d) => d.kind === own), ...out.filter((d) => d.kind !== own)] : out;
    }

    function nameResult(context, from, typed) {
      return withPresetNames(() => {
        const options = matchNames(pickableNames(context.state, from), typed).map(nameCompletion);
        return options.length ? { from, options, filter: false } : null;
      });
    }

    // A long-pressed voice or sample name (§22) opens the list on itself:
    // every name of its kind its track takes, starting at the pressed one, so
    // ↓ / ↑ step through its neighbours in the set; the pick replaces it.
    // Typing ends that — the word then completes as any other.
    let _acReplace = null;                 // { from, to, doc }
    function openNamePicker(from, to) {
      editorView.dispatch({ selection: { anchor: to } });
      editorView.focus();
      _acReplace = { from, to, doc: editorView.state.doc };
      startCompletion(editorView);
    }
    function replaceResult(context, { from, to }) {
      return withPresetNames(() => {
        const name = context.state.sliceDoc(from, to);
        const all = pickableNames(context.state, from);
        const kind = all.find((d) => d.name === name)?.kind;
        const names = all.filter((d) => d.kind === kind);
        const at = Math.max(0, names.findIndex((d) => d.name === name));
        const options = [...names.slice(at), ...names.slice(0, at)].map(nameCompletion);
        return options.length ? { from, to, options, filter: false } : null;
      });
    }

    // A word of the language explained, from its reference entry (reference.js):
    // the completion list's info for a form or a keyword, and the editor's
    // hover card over one.
    function referenceCard(e) {
      const box = document.createElement('div');
      box.className = 'ref-card';
      const syntax = document.createElement('div');
      syntax.className = 'ref-card-syntax';
      syntax.textContent = e.syntax;
      const summary = document.createElement('div');
      summary.className = 'ref-card-summary';
      summary.textContent = `${refSummary(e)} (language ${e.section})`;
      box.append(syntax, summary);
      return box;
    }
    function referenceInfo(word, ctx = null) {
      const e = referenceFor(word, ctx);
      return e ? () => referenceCard(e) : undefined;
    }

    const referenceHover = hoverTooltip((view, pos) => {
      const line = view.state.doc.lineAt(pos);
      const text = line.text;
      let from = pos - line.from, to = from;
      const inWord = (ch) => ch != null && /[\w:+*-]/.test(ch);
      while (from > 0 && inWord(text[from - 1])) from--;
      while (to < text.length && inWord(text[to])) to++;
      let word = text.slice(from, to);
      if (!AC_WORDS.has(word) && /[+*]$/.test(word)) word = word.slice(0, -1); // :tl1+
      if (!AC_WORDS.has(word)) return null;
      if (!word.startsWith(':') && text[from - 1] !== '(') return null;
      if (text.slice(0, from).includes(';')) return null;                  // a comment
      const e = referenceFor(word, word.startsWith(':') ? null : referenceCtxAt(view.state, line.from + from));
      if (!e) return null;
      return {
        pos: line.from + from, end: line.from + to, above: true,
        create: (v) => {
          const dom = referenceCard(e);
          dom.addEventListener('click', () => v.dispatch({ effects: closeHoverTooltips }));
          return { dom };
        },
      };
    }, { hoverTime: 500, hideOnChange: true });
    function mmlispCompletions(context) {
      if (_acReplace) {
        const r = _acReplace;
        if (r.doc === context.state.doc && context.pos === r.to) return replaceResult(context, r);
        _acReplace = null;
      }
      // After '(' — suggest forms and track names, and the score's parametric defs
      const formMatch = context.matchBefore(/\([a-zA-Z0-9_-]*/);
      if (formMatch) {
        const typed = formMatch.text.slice(1); // strip '('
        const ctx = referenceCtxAt(context.state, formMatch.from + 1);
        // A def-fm / def-wave / def-pcm is written out whole, as the built
        // machine's part has it (def-templates.js): one per part.
        const templates = defTemplates(targetProfile(_builtTarget), '${1:name}');
        const options = [...AC_FORMS, ...AC_TRACKS]
          .filter(s => s.startsWith(typed))
          .flatMap(s => {
            const own = templates.filter((t) => t.head === s);
            if (own.length) return own.map((t) => snippetCompletion(t.text.slice(1, -1),
              { label: s, type: 'keyword', detail: own.length > 1 ? t.part.label : null, info: referenceInfo(s, ctx) }));
            return [AC_SNIPPETS[s]
              ? snippetCompletion(AC_SNIPPETS[s], { label: s, type: 'keyword', detail: AC_DETAIL[s], info: referenceInfo(s, ctx) })
              : { label: s, type: 'keyword', apply: s + ' ', info: referenceInfo(s, ctx) }];
          });
        for (const d of scoreDefNames(context.state))
          if (d.kind === 'fn' && d.name.startsWith(typed)) options.push(defCompletion(d));
        if (options.length === 0 && !context.explicit) return null;
        return { from: formMatch.from + 1, options };
      }
      // After ':' — suggest keyword params and pitches
      const kwMatch = context.matchBefore(/:([a-zA-Z0-9#_-]*)/);
      if (kwMatch) {
        const typed = kwMatch.text;
        const options = [...AC_PARAMS]
          .filter(s => s.startsWith(typed))
          .map(s => ({ label: s, type: 'property', info: referenceInfo(s) }));
        if (options.length === 0 && !context.explicit) return null;
        return { from: kwMatch.from, options };
      }

      // After ':mode ' — suggest PCM mode values
      const line = context.state.doc.lineAt(context.pos);
      const before = context.state.sliceDoc(line.from, context.pos);
      const modeMatch = /:mode\s+([a-z-]*)$/.exec(before);
      if (modeMatch) {
        const typed = modeMatch[1];
        const options = AC_MODE_VALUES
          .filter(s => s.startsWith(typed))
          .map(s => ({ label: s, type: 'enum' }));
        if (options.length === 0 && !context.explicit) return null;
        return { from: context.pos - typed.length, options };
      }

      // `@` where no name is being written opens the whole list; what follows
      // narrows it, and the pick replaces the `@` too. An editor trigger, not
      // notation — a mucom score's voices are named `@1`, `@brass`, so those
      // match as typed, and a space after `@12` closes the list and types on.
      const at = context.matchBefore(/@[^\s()[\]";]*/);
      if (at && !/;/.test(before)
          && /^[\s([]?$/.test(at.from > 0 ? context.state.sliceDoc(at.from - 1, at.from) : ''))
        return nameResult(context, at.from, at.text.slice(1));

      // A bare word — a voice, sample, macro or snippet name; `$` for a slot.
      // Two characters before it offers anything unasked, so typing notes (c,
      // e, a-) stays quiet. Not inside a comment.
      const word = context.matchBefore(/[$a-zA-Z][\w$-]*/);
      if (word && (context.explicit || (word.text.length >= 2 && !AC_MUSIC_WORD.test(word.text)))) {
        if (/;/.test(before)) return null;
        if (!word.text.startsWith('$')) return nameResult(context, word.from, word.text);
        const typed = word.text.slice(1);
        const options = scoreDefNames(context.state)
          .filter(d => d.kind === 'val' && d.name.startsWith(typed))
          .map(d => defCompletion(d, '$' + d.name));
        if ('time'.startsWith(typed)) options.push({ label: '$time', type: 'variable', detail: 'frames since track start' });
        if (options.length === 0) return null;
        return { from: word.from, options };
      }

      return null;
    }

    // ↑ / ↓ through the list sounds the highlighted voice or sample, after a
    // short pause so running down the list does not sound every row. Only a
    // keyed move auditions — opening or narrowing the list stays quiet — and
    // never Space, which types.
    const AC_AUDITION_MS = 160;
    let _acNavAt = -Infinity, _acAuditionTimer = null;
    function noteCompletionNavKey(e) {
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown)$/.test(e.key)) _acNavAt = performance.now();
    }
    function auditionOnSelect(update) {
      const c = selectedCompletion(update.state);
      if (!c?.pick || c === selectedCompletion(update.startState)) return;
      if (performance.now() - _acNavAt > 100) return;
      clearTimeout(_acAuditionTimer);
      _acAuditionTimer = setTimeout(() => auditionName(c.pick), AC_AUDITION_MS);
    }

    // Compact readout of unmatched brackets, top-right of the editor. Click
    // jumps to the first one. Insertion is never automatic: where a missing
    // bracket belongs is a guess, and in a music source a wrong guess silently
    // changes what plays.
    function syncBracketStatus() {
      const el = document.getElementById('bracketStatus');
      if (!el) return;
      const n = editorView.state.field(bracketField).bad.length;
      el.hidden = n === 0;
      el.textContent = n === 1 ? '1 unmatched' : `${n} unmatched`;
    }

    document.getElementById('bracketStatus')?.addEventListener('click', () => jumpToUnmatched());

    function jumpToUnmatched() {
      const bad = editorView.state.field(bracketField).bad;
      if (!bad.length) return;
      const pos = bad[0];
      editorView.dispatch({
        selection: { anchor: pos, head: pos + 1 },
        scrollIntoView: true,
      });
      editorView.focus();
    }

    // Expand the selection outward through the bracket structure: the contents
    // of the enclosing form, then the form including its brackets, then the
    // next level out. The stack lets the reverse key retrace those steps; any
    // other selection change abandons it.
    let _expandStack = [];
    let _expandLast = null;

    function expandSelection(view) {
      const state = view.state;
      const sel = state.selection.main;
      const steps = [];
      for (const p of state.field(bracketField).pairs) {
        if (p.from > sel.from || sel.to > p.to + 1) continue;
        steps.push({ from: p.from + 1, to: p.to }, { from: p.from, to: p.to + 1 });
      }
      steps.sort((a, b) => (a.to - a.from) - (b.to - b.from));
      const next = steps.find(r =>
        r.from <= sel.from && r.to >= sel.to && (r.from < sel.from || r.to > sel.to));
      // Own the key even with nothing left to grow: falling through to the
      // browser's Alt-Up would move the cursor and drop the selection.
      if (!next) return true;
      if (_expandLast && (_expandLast.from !== sel.from || _expandLast.to !== sel.to)) _expandStack = [];
      _expandStack.push({ from: sel.from, to: sel.to });
      _expandLast = next;
      view.dispatch({ selection: EditorSelection.single(next.from, next.to), scrollIntoView: true });
      return true;
    }

    function shrinkSelection(view) {
      const sel = view.state.selection.main;
      if (!_expandLast || _expandLast.from !== sel.from || _expandLast.to !== sel.to) {
        _expandStack = [];
        return true;
      }
      const prev = _expandStack.pop();
      if (!prev) return true;
      _expandLast = prev;
      view.dispatch({ selection: EditorSelection.single(prev.from, prev.to), scrollIntoView: true });
      return true;
    }

    function formatDocument() {
      const src = editorView.state.doc.toString();
      let formatted;
      try {
        formatted = formatMMLisp(src, parse);
      } catch (e) {
        log('Format error: ' + e.message, 'err');
        return true; // prevent default even on error
      }
      if (formatted === src) return true;
      const wsChanges = whitespaceFormatChanges(src, formatted);
      if (wsChanges) {
        // Whitespace-only diff: omit selection so it maps through the changes.
        if (wsChanges.length) editorView.dispatch({ changes: wsChanges });
      } else {
        // Tokens changed (rare): full replace; highlights clear until next build.
        const { from } = editorView.state.selection.main;
        editorView.dispatch({
          changes: { from: 0, to: editorView.state.doc.length, insert: formatted },
          selection: { anchor: Math.min(from, formatted.length) },
        });
      }
      return true;
    }

    function toggleLineComment() {
      const state = editorView.state;
      const changes = [];

      for (const selection of state.selection.ranges) {
        const startLine = state.doc.lineAt(selection.from).number;
        const endPos = selection.to > selection.from ? selection.to - 1 : selection.to;
        const endLine = state.doc.lineAt(endPos).number;
        const lines = [];
        let shouldUncomment = true;

        for (let lineNo = startLine; lineNo <= endLine; lineNo++) {
          const line = state.doc.line(lineNo);
          const match = line.text.match(/^(\s*); ?/);
          const hasComment = match != null;
          if (line.text.trim().length > 0 && !hasComment) shouldUncomment = false;
          lines.push({ line, match });
        }

        for (const { line, match } of lines) {
          if (shouldUncomment) {
            if (!match) continue;
            const from = line.from + match[1].length;
            const to = from + match[0].length - match[1].length;
            changes.push({ from, to, insert: '' });
          } else {
            changes.push({ from: line.from, insert: '; ' });
          }
        }
      }

      if (changes.length === 0) return true;
      editorView.dispatch({ changes });
      editorView.focus();
      return true;
    }

    function insertTextAtCursor(text) {
      const state = editorView.state;
      const selection = state.selection.main;
      const atStart = selection.from === 0;
      const prefix = atStart ? '' : '\n\n';
      const suffix = '\n';
      editorView.dispatch({
        changes: {
          from: selection.from,
          to: selection.to,
          insert: `${prefix}${text}${suffix}`,
        },
        selection: { anchor: selection.from + prefix.length + text.length },
      });
      editorView.focus();
    }

    async function importFmVoiceFromFile(file, key) {
      const fmt = FM_IMPORT_FORMATS[key];
      if (!fmt) throw new Error(`Unknown import format: ${key}`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = fmt.parser(bytes);
      parsed.ops = slotToDisplayOps(parsed.ops); // hardware slot -> display order
      const voiceName = makeVoiceNameFromFile(file.name);
      if (parsed.ops.length < 4) {
        log(`${file.name}: ${parsed.ops.length}-op source — wrote ${parsed.ops.length} operators; check :alg`, 'info');
      }
      const text = buildMmlispVoiceFromDmp(parsed, voiceName);
      insertTextAtCursor(text);
      log(`Imported ${file.name} (${fmt.label}) as ${voiceName} — press Build to apply`, 'info');
    }

    function pickFileWithInput(extensions, { multiple = false } = {}) {
      // Unfiltered: on iOS any file is "data", and naming that type keeps the
      // picker to Files — with no type at all it also offers the photo
      // library and the camera. Elsewhere an unknown extension could be
      // filtered out by it, so there the input stays unfiltered.
      const accept = Array.isArray(extensions) ? extensions.join(',')
        : isIOS() ? 'application/octet-stream' : '';
      return new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.multiple = !!multiple;
        input.style.position = 'fixed';
        input.style.left = '-9999px';
        input.style.width = '1px';
        input.style.height = '1px';
        document.body.appendChild(input);

        const cleanup = () => {
          input.removeEventListener('change', onChange);
          input.removeEventListener('cancel', onCancel);
          input.remove();
        };

        const abort = () => {
          cleanup();
          const err = new Error('Import canceled');
          err.name = 'AbortError';
          reject(err);
        };

        const onChange = () => {
          const files = input.files ? [...input.files] : [];
          if (files.length === 0) { abort(); return; }
          cleanup();
          resolve(multiple ? files : files[0]);
        };

        // Dismissing the file dialog fires 'cancel' (not 'change') in modern
        // browsers; without this the await would hang forever on cancel.
        const onCancel = () => abort();

        input.addEventListener('change', onChange, { once: true });
        input.addEventListener('cancel', onCancel, { once: true });
        input.click();
      });
    }

    // Remember the last imported mucom song so a bank can be applied afterwards.
    // A song's banks are best picked with it in one multi-select Open; a bank
    // opened alone is for when they weren't (applyMucomBanks).
    let _mucomSong = null; // { bytes, fileName, target, rows, datBytes, pcmBytes, folder }
    let _mucomPcm = null; // last decoded PCM bank { wav, wavFile, mono, rate, entries }
    let _mucomPcmUnsaved = false; // the bank's wav exists only in memory

    // The song converted for its target: midi reads it as the PC-8801's, then
    // through its MIDI (readViaMidi), with no samples of its own.
    // Another machine reads the PC-8801's score as Convert to Machine… would
    // (portImported); midi, through its MIDI (readViaMidi).
    // `song.rows`: the dialog's channels (conversionRows). A bank applied
    // later (`again`) can change what a row may take (part K's PCM); rows it
    // no longer allows give way to the defaults, which the log says.
    async function convertMucom(song, datBytes, pcmBytes, { again = false } = {}) {
      if (song.target === 'pc88') return importMucom(song.bytes, datBytes, pcmBytes);
      const res = importMucom(song.bytes, datBytes, pcmBytes);
      if (song.target === 'midi') return readViaMidi(res, { fileName: song.fileName, tag: 'mucom88', own: 'pc88' });
      const at = { fileName: song.fileName, names: MUCOM_PART_OF };
      let out, said = [];
      try {
        out = await portImported(res, song.target, { ...at, rows: song.rows });
      } catch (e) {
        if (!again || !song.rows || !Object.keys(song.rows).length) throw e;
        out = await portImported(res, song.target, at);
        said = [`the channels chosen at Open do not fit the song with this bank (${e?.message || e}): each part takes its default`];
      }
      return { ...res, source: `; Imported as pc88, then onto ${song.target}\n${out.text}`, warnings: [...res.warnings, ...said, ...out.said] };
    }
    // A pc88 channel's mucom part, as the Open dialog's rows name it.
    const MUCOM_PART_OF = {
      fm1: 'A', fm2: 'B', fm3: 'C', fm4: 'H', fm5: 'I', fm6: 'J', sqr1: 'D', sqr2: 'E', sqr3: 'F', pcm1: 'K',
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`rhythm${n}`, 'G'])),
    };

    function loadMucomSource(source, warnings, fileName, label, pcm = null) {
      const song = _mucomSong; // the new document is this song's: a bank applied later re-converts it
      const done = loadImportedSource(source, warnings, fileName, label, { tag: 'mucom88', pcm, folder: song?.folder });
      _mucomSong = song;
      return done;
    }

    // An imported song or bank becomes a new, unsaved document. It keeps the
    // source folder only when it came from that folder (`folder`); any other
    // is not its base.
    async function loadImportedSource(source, warnings, fileName, label, { tag, pcm = null, folder = null, timingSong = null }) {
      if (!mayReplaceDoc(fileName || mmlispName(tag))) return false;
      // It goes by the song's own name until saved, as the .mmlisp Save
      // suggests; it compiles as that .mmlisp already. Its samples play from
      // memory; saving the wav beside the score is what makes them survive a
      // reload.
      const name = fileName || mmlispName(tag);
      replaceScore({ text: source, name, path: mmlispName(name), timingSong, bank: pcm,
        folder: folder && folder === _sourceDir ? 'held' : 'clear' }); // held: the last score's, not the folder's
      if (pcm) log(`${pcm.tag ?? 'mucom88'}: samples play from "${pcm.wavFile}" held in memory — Save offers to write it next to the score`, 'info');
      await refreshImportsAndCompile(); // a song imports preset sets
      log(label, 'info');
      for (const w of warnings) log(`${tag}: ${w}`, 'info');
    }

    // An instrument import (voices, a drum kit) goes in at the cursor, into the
    // score being edited — only a song replaces the document. Its wav, if any,
    // is held in memory and offered on Save, as a song's is.
    function insertImportedInstruments(source, warnings, label, { tag, pcm = null }) {
      if (pcm) {
        _mucomPcm = pcm;
        _mucomPcmUnsaved = true;
        _pcmSampleCache.set(pcm.wavFile, { data: pcm.mono, sampleRate: pcm.rate });
        log(`${pcm.tag ?? tag}: samples play from "${pcm.wavFile}" held in memory — Save offers to write it next to the score`, 'info');
      }
      insertTextAtCursor(source.trimEnd());
      log(`${label} — press Build to apply`, 'info');
      for (const w of warnings) log(`${tag}: ${w}`, 'info');
    }

    // ── Song importers (MIDI, …) ──────────────────────────────────────────
    // Each reads the file, shows what it found in the import dialog, and
    // converts with the options set there (.claude/memory/live-app.md).
    const SONG_IMPORTERS = {
      midi: { tag: 'MIDI', re: /\.(mid|midi|rmi|smf)$/i, exts: ['.mid', '.midi', '.rmi', '.smf'], run: importMidiBytes },
      vgm: { tag: 'VGM', re: /\.(vgm|vgz)$/i, exts: ['.vgm', '.vgz'], run: importVgmBytes },
      dmf: { tag: 'DefleMask', re: /\.dmf$/i, exts: ['.dmf'], run: async (bytes, name) => importTrackerSong(await parseDmf(bytes), name) },
      fur: { tag: 'Furnace', re: /\.fur$/i, exts: ['.fur'], run: async (bytes, name) => importTrackerSong(await parseFur(bytes), name) },
      mdx: { tag: 'MDX', re: /\.mdx$/i, exts: ['.mdx', '.pdx'], run: (bytes, name, { pdx } = {}) => importMdxBytes(bytes, name, pdx) },
      mgs: { tag: 'MGS', re: /\.mgs$/i, exts: ['.mgs'], run: importMgsBytes },
      nsf: { tag: 'NSF', re: /\.(nsf|nsfe)$/i, exts: ['.nsf', '.nsfe'], run: importNsfBytes },
    };
    function songImporterFor(name) {
      return Object.values(SONG_IMPORTERS).find((imp) => imp.re.test(name)) || null;
    }
    // Every file the app takes, by what it does (its `role`): File > Open…,
    // File > Import > Instruments… and a drop all read this table, and so do
    // their pickers, hints and errors.
    //   open    replaces the document (Open…, a drop; a song converted);
    //   import  goes in at the cursor (Import > Instruments…, a drop);
    //   with    only comes beside a song (`withs`: what each song takes).
    const FILE_KINDS = {
      score: { role: 'open', exts: ['.mmlisp'], open: (e) => openScore(e) },
      mmb: { role: 'open', exts: ['.mmb'], open: (e) => openScore(e) },
      song: { role: 'open', exts: [...Object.values(SONG_IMPORTERS).flatMap((imp) => imp.exts).filter((e) => e !== '.pdx'), '.muc', '.mml'],
        open: async (e, withs) => openSong(e.file, { withs: withs.map((w) => w.file), folder: await folderHolding(e.handle) }) },
      archive: { role: 'open', exts: ['.zip', '.lzh', '.lha'], open: (e) => openArchive(e.file, e.handle?.kind === 'file' ? e.handle : null) },
      'fm-voice': { role: 'import', exts: Object.values(FM_IMPORT_FORMATS).flatMap((f) => f.extensions),
        insert: (e) => importFmVoiceFromFile(e.file, detectFmImportFormatKey(e.file.name)) },
      'opm-voices': { role: 'import', exts: ['.opm'], insert: (e) => importOpmBankFromFile(e.file) },
      'mucom-voices': { role: 'import', exts: ['.dat'], insert: (e) => importMucomVoiceBankFromFile(e.file) },
      'mucom-pcm': { role: 'import', exts: ['.bin'], insert: (e) => importMucomPcmBankFromFile(e.file) },
      sf2: { role: 'import', exts: ['.sf2'], insert: (e) => importSf2FromFile(e.file) },
      sample: { role: 'import', exts: ['.wav'], insert: (e) => insertSampleDefFromFile(e) },
      pdx: { role: 'with', exts: ['.pdx'] },
    };
    // What a song takes beside it: an MDX its PDX, a mucom88 song its banks.
    const SONG_WITHS = { '.mdx': ['.pdx'], '.muc': ['.dat', '.bin'], '.mml': ['.dat', '.bin'] };
    const extOf = (name) => (/\.[^./]+$/.exec(name)?.[0] ?? '').toLowerCase();
    function fileKind(name) {
      const ext = extOf(name);
      return Object.keys(FILE_KINDS).find((k) => FILE_KINDS[k].exts.includes(ext)) ?? null;
    }
    const roleOf = (name) => FILE_KINDS[fileKind(name)]?.role ?? null;
    const extsOf = (...roles) => Object.values(FILE_KINDS).filter((k) => roles.includes(k.role)).flatMap((k) => k.exts);
    // `file` comes with `song`: one of the files that song takes.
    const goesWith = (song, file) => (SONG_WITHS[extOf(song.name)] ?? []).includes(extOf(file.name));
    const SONG_WITH_EXTS = [...new Set(Object.values(SONG_WITHS).flat())];
    // The songs that take a file of this name beside them.
    const songsTaking = (name) => Object.keys(SONG_WITHS).filter((s) => SONG_WITHS[s].includes(extOf(name)));

    // Files picked or dropped together: the one document among them (a
    // score — Shift on a drop makes every score an (import …) line — an
    // .mmb, a song, an archive) and what goes with it. Null: none there.
    function documentIn(entries, { asImport = false } = {}) {
      const doc = entries.find((e) => roleOf(e.file.name) === 'open' && !(asImport && fileKind(e.file.name) === 'score'));
      return doc ? { doc, withs: entries.filter((e) => e !== doc && goesWith(doc.file, e.file)) } : null;
    }
    // Opens it by its kind. False: nothing opened (declined, cancelled, failed).
    async function openDocument({ doc, withs }) {
      return (await FILE_KINDS[fileKind(doc.file.name)].open(doc, withs)) !== false;
    }

    // A mucom88 .dat / .bin opened alone: the bank of the last mucom88 song,
    // which is converted again with it — picked after the song, since each
    // menu click is a fresh gesture and can always open a picker.
    async function applyMucomBanks(files) {
      const dat = files.find((f) => /\.dat$/i.test(f.name));
      const bin = files.find((f) => /\.bin$/i.test(f.name));
      if (!_mucomSong) {
        log(`${files.map((f) => f.name).join(', ')}: a mucom88 bank applies to the song opened last — open the .muc with it, or File > Import > Instruments… for its defs`, 'err');
        return;
      }
      if (dat) await importMucomVoiceBankFromFile(dat, { toSong: true });
      if (bin) await importMucomPcmBankFromFile(bin, { toSong: true });
    }

    async function importInstrumentsMenu() {
      let picked;
      try {
        picked = await pickFileWithInput(extsOf('import'), { multiple: true });
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        log(`Instrument import failed: ${e?.message || e}`, 'err');
        return;
      }
      await insertFiles(picked.map((file) => ({ file, handle: null })));
    }

    // Files that go in at the cursor (role `import`), each by its kind; one
    // bad file must not abort the rest. A `:target midi` score has none.
    async function insertFiles(entries) {
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      for (const entry of entries) {
        const kind = FILE_KINDS[fileKind(entry.file.name)];
        if (kind?.role !== 'import') {
          log(`${entry.file.name}: ${kind ? `not an instrument — ${kind.role === 'open' ? 'File > Open… opens it' : 'it comes with its song'}` : 'not a file this app reads'} (Import takes ${extsOf('import').join(' ')})`, 'err');
          continue;
        }
        if (machine.sound === 'midi') {
          log(`${entry.file.name}: a ${machine.system} score has no voices or samples of its own — an instrument is :prog N, or a GM name (gm-piano, flute …)`, 'warn');
          continue;
        }
        try {
          await kind.insert(entry);
        } catch (e) {
          log(`${entry.file.name}: ${e?.message || e}`, 'err');
        }
      }
    }

    // `folder`: the source folder the song came from, which it keeps (openSong).
    async function importSongFromFile(file, imp = songImporterFor(file.name), { pdx = null, folder = null, song = null, name = file.name } = {}) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // An NSF of several songs opened on its own opens as the folder of
        // them, as an archive does: each song is one under Files in Folder,
        // ← → go from one to the next, and the one it starts on converts.
        if (imp.tag === 'NSF' && song == null) {
          const nsf = parseNsf(bytes);
          if (nsf.songs > 1) {
            await applySourceDir(folderOfFile(file));
            const at = _sourceDirFiles.findIndex((f) => f.nsfSong === nsf.start);
            if (at >= 0) await openFromFolder(at);
            return;
          }
        }
        const res = await imp.run(bytes, name, { pdx: pdx ? new Uint8Array(await pdx.arrayBuffer()) : null, song });
        if (!res) return false; // cancelled in the dialog
        const opened = await loadImportedSource(res.source, res.warnings, name,
          `Opened ${name}${pdx ? ` with ${pdx.name}` : ''} (${imp.tag}) — review and Build`, { tag: imp.tag, pcm: res.pcm ?? null, folder, timingSong: res.timingSong && { ...res.timingSong, name } });
        if (opened !== false && res.timingSong) log(`${name}: Edit > Tap Tempo puts it on a beat you tap`, 'info');
        return opened !== false;
      } catch (e) {
        log(`Opening ${name} (${imp.tag}) failed: ${e?.message || e}`, 'err');
        return false;
      }
    }

    // `as`: another caller's dialog — Convert to Machine's, its title, its
    // button, the machines it offers (not the score's own).
    async function importMidiBytes(bytes, fileName, as = null) {
      const parsed = parseMidi(bytes);
      const a = analyzeMidi(parsed);
      const def = defaultMidiOptions(a);
      // Picking another target rebuilds the rows at its defaults.
      const rowsFor = (target) => {
        const machine = machineOptionsOf(target);
        const d = defaultMidiOptions(a, target, machine), { melodic, drums } = midiDests(target, machine);
        return a.lanes.map((l) => ({ key: l.key, label: l.label, value: d.dest[l.key], choices: ['drop', ...(l.drums ? drums : melodic)] }));
      };
      const round = (x) => (Math.abs(x - Math.round(x)) < 0.1 ? Math.round(x) : +x.toFixed(2));
      const fileBpm = round(a.bpm);
      const beatBpm = round(a.beat.bpm);
      const shownFor = (timing) => (timing === 'beats' ? beatBpm : fileBpm);
      const machines = Object.values(TARGETS).filter((t) => !as?.not?.includes(t.name));
      const target = machines.some((t) => t.name === def.target) ? def.target : machines[0].name;
      const fields = [
        { key: 'target', label: 'Target', type: 'select', value: target, rebuildsRows: true, machine: true,
          choices: machines.map((t) => [t.name, `${t.system} (:target ${t.name})`]),
          hint: 'a program plays its gm voice on 4-op FM, its nearest ROM voice or wave elsewhere, its family’s envelope on a square; drums play samples, the ROM rhythm or the noise' },
        { key: 'timing', label: 'Timing', type: 'select', value: def.timing,
          choices: [['file', 'the file’s tempo map'], ['beats', 'the beat estimated from the notes']],
          hint: (a.fileGrid.fits ? '' : 'the notes do not sit on the file’s beat · ') +
            `file: ${fileBpm} BPM at the first note` +
            (a.beat.frames ? '' : ` · estimated: ${beatBpm} BPM (fit ${Math.round(a.beat.fit * 100)}%)`) },
        { key: 'bpm', label: 'Tempo (BPM)', type: 'number', value: shownFor(def.timing),
          hint: 'left as it is, the chosen timing’s own tempo' + (a.beat.frames ? '' : readingsHint(a.beat)) },
        { key: 'grid', label: 'Quantize (file timing)', type: 'select', value: String(def.grid),
          choices: GRIDS.map((g) => [String(g), gridLabel(g)]) },
      ];
      // A file rarely marks its loop, so the box loops the whole song; a
      // score converted (`as`) loops as it did, its MIDI's marks saying so.
      fields.push({ key: 'loop', label: a.loop ? 'Loop (from the file’s loop point)' : 'Loop the whole song', type: 'checkbox', value: as ? !!a.loop : def.loop });
      fields.push(STRUCTURE_FIELD);
      const got = await showImportDialog({
        title: as?.title ?? `Open ${fileName}`,
        okLabel: as?.okLabel ?? 'Open',
        summary: (as?.summary ?? '') + `${a.notes.length} notes on ${new Set(a.lanes.map((l) => l.ch)).size} channels. ` +
          'A channel that plays chords is split into lanes, one a track; what does not fit is dropped.',
        fields,
        rows: rowsFor(target),
        rowsFor,
      });
      if (!got) return null;
      const bpm = Number(got.fields.bpm);
      const timing = got.fields.timing;
      // An untouched field (either mode's default) is no override.
      const untouched = bpm === fileBpm || bpm === beatBpm || !(bpm > 0);
      return midiToMmlisp(parsed, {
        target: got.fields.target,
        machine: machineOptionsOf(got.fields.target),
        dest: got.rows,
        grid: Number(got.fields.grid),
        timing,
        bpm: untouched ? null : bpm,
        loop: !!got.fields.loop,
        structure: !!got.fields.structure,
        fileName,
      }, a);
    }

    // A chip song read onto `:target midi` (src/import/import-to-midi.js): the
    // Target select's last choice on every song import. The file is read as
    // its own machine's score — the rows, the loop and the pitch as that
    // machine's — which is compiled, given GM programs and kit roles, and
    // read back through its MIDI.
    const MIDI_TARGET_CHOICE = ['midi', 'General MIDI (:target midi) — read as its own machine, then as MIDI'];
    const withMidi = (targets, own) => [...targets.filter((t) => t !== 'midi').map((t) => [t, `${targetProfile(t).system} (:target ${t})`]),
      [MIDI_TARGET_CHOICE[0], MIDI_TARGET_CHOICE[1].replace('its own machine', targetProfile(own).system)]];
    async function readViaMidi(res, { fileName, tag, own, structure = true }) {
      const name = mmlispName(fileName);
      const imports = await readImportSources(res.source, name);
      const { ir, diagnostics } = compileText(res.source, name, imports, { midi: true });
      const errors = diagnostics.filter((d) => d.severity === 'error');
      if (errors.length) throw new Error(`as ${own} it does not compile: ${errors[0].message}`);
      const out = chipScoreToMidi(ir, { source: res.source, pcm: res.pcm, fileName, structure, from: `${tag}, read as ${own}, then as MIDI` });
      return { source: out.source, warnings: [...res.warnings, ...out.warnings] };
    }

    // A tracker module (DMF, FUR): tempo, phrases, a destination per channel
    // — and the target (the machine of the module's chips, md, or another that
    // holds most of its notes), which rebuilds the rows at that target's defaults.
    async function importTrackerSong(t, fileName) {
      const a = analyzeTracker(t);
      const def = defaultTrackerOptions(a);
      const played = a.channels.filter((c) => c.notes > 0);
      // Its own machine's rows; another machine's are the conversion's of
      // the module read as its own (songOnto); midi reads it as its own.
      const ownRows = () => {
        const choices = ['drop', ...trackerDests(a.target)];
        return played.map((c) => ({ key: String(c.index), label: c.label, value: def.dest[c.index], choices }));
      };
      const rowsFor = await songRowsFor(trackerToMmlisp(t, { ...def, fileName }, a), fileName, a.target, ownRows);
      const fields = [];
      fields.push({ key: 'target', label: 'Target', type: 'select', value: a.target, rebuildsRows: true, machine: true, own: a.target,
        choices: withMidi(a.targets, a.target),
        hint: 'the module’s own machine keeps its chips — wavetables, the SSG’s mixer and envelope, the FM-PAC’s voices, the rhythm; another machine takes it as Edit ▸ Convert to Machine… would (the rows say what it keeps); General MIDI reads it as its own machine, then gives each channel a GM instrument (by its instrument’s name, else its sound) and its drums kit roles' });
      fields.push(
        { key: 'bpm', label: 'Tempo (BPM)', type: 'number', value: +a.bpm.toFixed(2),
          hint: `${a.rowsPerBeat} rows a beat at ${a.framesPerRow} frames a row, ${t.hz} Hz` },
        { key: 'phrases', label: 'One def per pattern (the tracks lay them out in order)', type: 'checkbox', value: def.phrases },
      );
      const got = await showImportDialog({
        title: `Open ${fileName}`,
        okLabel: 'Open',
        summary: `${t.format} · ${t.system} · ${a.seq.length} orders of ${t.patLen} rows` +
          (a.loopIndex > 0 ? `, looping from order ${a.seq[a.loopIndex].order}` : '') + '. ' +
          'A channel with no notes is left out.',
        fields,
        rows: rowsFor(def.target),
        rowsFor,
      });
      if (!got) return null;
      const bpm = Number(got.fields.bpm);
      const target = got.fields.target ?? a.target;
      const ownRowsChosen = target === a.target || target === 'midi';
      const dest = {};
      for (const c of a.channels) dest[c.index] = ownRowsChosen ? got.rows[String(c.index)] ?? 'drop' : def.dest[c.index];
      const res = trackerToMmlisp(t, {
        dest, phrases: !!got.fields.phrases,
        bpm: bpm > 0 && Math.abs(bpm - a.bpm) > 1e-6 ? bpm : null,
        target: a.target,
        fileName,
      }, a);
      if (target === 'midi') return readViaMidi(res, { fileName, tag: t.format, own: a.target });
      return songOnto(res, { own: a.target, target, fileName, rows: got.rows });
    }

    async function importVgmBytes(bytes, fileName) {
      const parsed = await parseVgm(bytes);
      const a = analyzeVgm(parsed);
      const def = defaultVgmOptions(a);
      // Its own machine's rows (midi reads it as its own); another machine's
      // are the conversion's of the song read as its own (songOnto).
      const rowsFor = await songRowsFor(vgmToMmlisp(parsed, { ...def, fileName }, a), fileName, a.target, () => vgmRows(a, a.target));
      const fields = [];
      // A file of one machine's chip can be that machine's score, the Mega Drive's, or General MIDI's.
      fields.push({ key: 'target', label: 'Target', type: 'select', value: a.target, rebuildsRows: true, machine: true, own: a.target,
        choices: withMidi(a.targets, a.target),
        hint: 'the chip’s own machine keeps what it has (x68k: the YM2151’s eight channels and DT2; pc88 and msx: the SSG’s mixer and hardware envelope); another machine takes it as Edit ▸ Convert to Machine… would (the rows say what it keeps); General MIDI reads it as its own machine, then gives each channel a GM instrument and the noise and samples kit roles' });
      fields.push(
        { key: 'followPitch', label: 'Follow a pitch moved during a note (a jump it stays at → a slur; a vibrato or bend → :pitch)', type: 'checkbox', value: def.followPitch },
      );
      fields.push({ key: 'loop', label: a.fileLoop ? 'Loop (from the file’s loop point)' : 'Loop the whole song', type: 'checkbox', value: def.loop });
      // A PCM chip's channels share pcm1–3: how many voices (the rate) is the choice.
      if (a.channels.some((c) => c.kind === 'chip-pcm'))
        fields.push({ key: 'pcmVoices', label: 'PCM voices', type: 'select', value: String(def.pcmVoices),
          choices: [['1', '1 — 14.4 kHz'], ['2', '2 — 10.1 kHz'], ['3', '3 — 6.7 kHz']],
          hint: `up to ${a.pcmPoly} ring at once — with fewer voices, the oldest sound is cut`,
          // (Onto another machine the conversion's rows are the default's.)
          onlyFor: (t) => t === a.target && targetProfile(t).hasPart('dac') });
      fields.push(STRUCTURE_FIELD);
      const got = await showImportDialog({
        title: `Open ${fileName}`,
        okLabel: 'Open',
        summary: `${parsed.chips.join(' + ')} · ${(parsed.totalSamples / 44100).toFixed(1)} s` +
          `${parsed.title ? ' · ' + parsed.title : ''}. Notes are rebuilt from the register writes, at the times they were written (150 BPM, a tick 1/240 s); one row per chip channel that plays.`,
        fields,
        target: def.target,
        rows: rowsFor(def.target),
        rowsFor,
      });
      if (!got) return null;
      const target = got.fields.target ?? a.target;
      const options = {
        target: a.target,
        dest: target === a.target || target === 'midi' ? got.rows : def.dest,
        followPitch: !!got.fields.followPitch,
        loop: !!got.fields.loop,
        pcmVoices: target === a.target && got.fields.pcmVoices ? Number(got.fields.pcmVoices) : def.pcmVoices,
        structure: !!got.fields.structure,
        fileName,
      };
      // (Read onto midi, the MIDI import estimates the beat itself: no Tap Tempo.)
      if (target === 'midi') return readViaMidi(vgmToMmlisp(parsed, options, a), { fileName, tag: 'VGM', own: a.target, structure: options.structure });
      const onto = target === a.target ? null : { target, rows: got.rows };
      const res = await songOnto(vgmToMmlisp(parsed, options, a), { own: a.target, target, fileName, rows: got.rows });
      return { ...res, timingSong: { parsed, a, options, onto } };
    }

    // MDX (X68000, MXDRV) and MGS (MSX, MGSDRV): clock-exact, so there is no
    // tempo to estimate and nothing else to set. What the file holds goes to
    // the log; repeats are always folded (a run through MXDRV's or MGSDRV's
    // loops is nothing but repeats). The one thing to choose is the Target.
    // A driver song (MDX, MGS) is read as its own machine's score whichever
    // Target: another machine then takes it at the words' level
    // (score-port.js) — its voices, loops and gates as the driver played them
    // — with a row per part onto that machine's channels, or drop; General
    // MIDI reads it as its own machine's. `partOf`: each of its own
    // machine's channels as the song names the part. Resolves the score, or
    // null on Cancel.
    // An import read as its own machine's score, onto another: the score's
    // imports resolved, then portScore — as Edit > Convert to Machine… does
    // with the same score open, so the two give the one result.
    // `heard`: its samples' roles by their sound (heardRoles), for a drum
    // whose name says nothing — which keeps a channel when they are short.
    async function portImported(res, target, { fileName, rows = undefined, names = undefined, header = false }) {
      const imports = await readImportSources(res.source, mmlispName(fileName));
      const out = portScore(res.source, target, { rows, imports, header, names, heard: heardRoles(res.pcm), options: machineOptionsOf(target) });
      if (out.error) throw new Error(out.error);
      return out;
    }
    // A song written as its own machine's score (`own`), onto the machine the
    // dialog chose: through portImported, as Convert to Machine… takes the
    // open score, so Open onto a machine and Open + Convert are one result.
    // `rows`: the conversion's (conversionRows). Its header line says so.
    async function songOnto(res, { own, target, fileName, rows }) {
      if (target === own) return res;
      const out = await portImported(res, target, { fileName, rows });
      const source = out.text.replace(/^(; Imported from [^\n]*?)\)$/m, `$1, read as ${own}, then onto ${target})`);
      return { ...res, source, warnings: [...(res.warnings ?? []), ...out.said] };
    }
    // The dialog's rows for a song read as its own machine's: its own rows
    // (`ownRows`) on its machine or midi, the conversion's of `base` (the
    // score at its defaults) on any other.
    async function songRowsFor(base, fileName, own, ownRows) {
      const imports = await readImportSources(base.source, mmlispName(fileName));
      const heard = heardRoles(base.pcm);
      return (target) => (target === own || target === 'midi' ? ownRows() : conversionRows(base.source, target, { imports, heard }));
    }

    async function driverSongDialog({ fileName, tag, own, summary, res, partOf, hint }) {
      const targets = [own, ...PORT_TARGETS.filter((t) => t !== own)];
      // A part on several channels (MGS's FM rhythm) is told apart by them.
      const shared = new Set(Object.values(partOf).filter((v, i, all) => all.indexOf(v) !== i));
      const name = (h) => (partOf[h] == null ? h : shared.has(partOf[h]) ? `${partOf[h]} (${h})` : partOf[h]);
      // The rows from the score with its imports, as the conversion reads it.
      const imports = await readImportSources(res.source, mmlispName(fileName));
      const heard = heardRoles(res.pcm);
      const rowsFor = (target) => (target === own ? [] : conversionRows(res.source, target, { imports, heard, name }));
      const got = await showImportDialog({
        title: `Open ${fileName}`,
        okLabel: 'Open',
        summary,
        fields: [{ key: 'target', label: 'Target', type: 'select', value: own, rebuildsRows: true, machine: true, own,
          choices: withMidi(targets, own), hint }],
        rows: [],
        rowsFor,
      });
      if (!got) return null;
      const target = got.fields.target;
      if (target === 'midi') return { target, res: await readViaMidi(res, { fileName, tag, own }) };
      if (target === own) return { target, res };
      const out = await portImported(res, target, { fileName, rows: got.rows, names: partOf });
      const source = out.text.replace(new RegExp(`^(; Imported from .*?) \\(${tag}((?:, [^)]*)?)\\)`), `$1 (${tag}$2, read as ${own}, then onto ${target})`);
      return { target, res: { ...res, source, warnings: [...res.warnings, ...out.said] } };
    }
    // The conversion's rows as the import dialog shows them (score-port.js
    // portRows): a row per channel, named by `name`, with its notes.
    function conversionRows(text, target, { imports = null, heard = null, name = (h) => h } = {}) {
      if (!PORT_TARGETS.includes(target)) return [];
      const plan = portRows(text, target, { imports, heard, options: machineOptionsOf(target) });
      if (plan.error) return [];
      // (A note-less form is a patch: fm3's beside its operator tracks.)
      return plan.rows.map((r) => ({
        key: r.key,
        // The channel as Convert to Machine… names it, then the song's part
        // where an import knows it, so the two dialogs read alike.
        label: `${r.head}${name(r.head) !== r.head ? ` · ${name(r.head)}` : ''}${r.key.endsWith('/noise') ? ' · its noise notes' : ''} · ${r.notes ? `${r.notes} note${r.notes === 1 ? '' : 's'}` : 'no notes'}`,
        value: r.to,
        choices: r.choices,
      }));
    }
    const PORT_HINT = 'another machine takes its voices, loops and gates as written: a part keeps its channel where the machine has it, the rest go to channels left free (and a machine short of channels keeps the parts with the most notes); a voice or wave named for an instrument plays that machine’s, any other the nearest plain shape; what the machine has not is read in its words or said. General MIDI reads it as its own machine’s, then gives each channel a GM instrument and the drums kit roles';

    async function importMdxBytes(bytes, fileName, pdx) {
      const mdx = parseMdx(bytes);
      const a = analyzeMdx(mdx);
      const played = a.tracks.filter((t) => t.notes.length);
      const hasPcm = played.some((t) => t.pcm);
      const about = `MDX${mdx.pcm8 ? ' (PCM8)' : ''}${mdx.title ? ' · ' + mdx.title : ''} · ${a.bpm} BPM at the start · ` + played.map((t) => t.label).join(' · ');
      const res = mdxToMmlisp(mdx, { pdx, structure: true, fileName }, a);
      // Each x68k channel's part, as the summary names it.
      const partOf = Object.fromEntries(played.map((t) => [t.pcm ? `pcm${t.index - 7}` : `fm${t.index + 1}`, t.name]));
      const got = await driverSongDialog({ fileName, tag: 'MDX', own: 'x68k', res, partOf,
        summary: about + '. Played clock-exact on MXDRV’s timing; repeats folded.',
        hint: `x68k plays it as MXDRV does; ${PORT_HINT}` });
      if (!got) return null;
      log(`${fileName}: ${about}`, 'info');
      if (hasPcm && !pdx) log(`${fileName}: the ADPCM needs ${mdx.pdxName || 'its PDX'}, picked (or dropped) with the MDX — its tracks are left out`, 'warn');
      return got.res;
    }

    async function importMgsBytes(bytes, fileName) {
      const mgs = parseMgs(bytes);
      const a = analyzeMgs(mgs);
      const played = a.tracks.filter((t) => t.notes.length);
      const about = `MGS${mgs.version}${mgs.title ? ' · ' + mgs.title : ''} · ${a.bpm} BPM at the start · ` + played.map((t) => t.label).join(' · ');
      const res = mgsToMmlisp(mgs, { structure: true, fileName }, a);
      // Each msx channel's part, as the summary names it (mgsToMmlisp's channels).
      const partOf = {};
      for (const t of played) {
        if (t.name === 'FM rhythm') for (let n = 1; n <= 5; n++) partOf[`rhythm${n}`] = 'FM rhythm';
        else partOf[t.kind === 'psg' ? `sqr${t.index}` : t.kind === 'fm' ? `fm${t.index - 8}` : `wave${t.index - 3}`] = t.name;
      }
      const got = await driverSongDialog({ fileName, tag: 'MGS', own: 'msx', res, partOf,
        summary: about + '. Played clock-exact on MGSDRV’s timing; repeats folded.',
        hint: `msx plays it as MGSDRV does; ${PORT_HINT}` });
      if (!got) return null;
      log(`${fileName}: ${about}`, 'info');
      return got.res;
    }

    // NSF: a song is run — the file's own driver on a 6502 — and its writes
    // read as a VGM's (src/import/import-nsf.js), so the dialog is the VGM one. Its
    // songs are files of their own under Files in Folder (`song`, from there).
    const NSF_CHIPS = [['vrc6', 'VRC6'], ['vrc7', 'VRC7'], ['fds', 'FDS'], ['mmc5', 'MMC5'], ['n163', 'N163'], ['s5b', '5B']];
    async function importNsfBytes(bytes, fileName, { song = null } = {}) {
      const nsf = parseNsf(bytes);
      const parsed = runNsf(nsf, song ?? nsf.start);
      const a = analyzeVgm(parsed);
      const def = defaultVgmOptions(a);
      const fields = [];
      fields.push({ key: 'target', label: 'Target', type: 'select', value: a.target, rebuildsRows: true, machine: true, own: a.target,
        choices: withMidi(a.targets, a.target),
        hint: 'fc keeps the Famicom’s chips; another machine takes it as Edit ▸ Convert to Machine… would; General MIDI reads it as the Famicom’s, then gives each channel a GM instrument and the noise and DPCM kit roles' });
      fields.push(
        { key: 'followPitch', label: 'Follow a pitch moved during a note (a jump it stays at → a slur; a vibrato or bend → :pitch)', type: 'checkbox', value: def.followPitch },
        { key: 'loop', label: a.fileLoop ? 'Loop (where the song comes round)' : 'Loop (the song stops: off)', type: 'checkbox', value: a.fileLoop },
      );
      fields.push(STRUCTURE_FIELD);
      const chips = ['2A03', ...NSF_CHIPS.filter(([k]) => nsf.chips[k]).map(([, name]) => name)].join(' + ');
      const got = await showImportDialog({
        title: `Open ${fileName}`,
        okLabel: 'Open',
        summary: `${[nsf.name, nsf.artist].filter(Boolean).join(' · ') || 'NSF'} · ${chips} · ${(parsed.totalSamples / 44100).toFixed(1)} s` +
          `${a.fileLoop ? `, looping from ${(parsed.loopSample / 44100).toFixed(1)} s` : ''}. ` +
          `The song is run on its own driver and its notes rebuilt from what it writes, at the times it wrote them (150 BPM, a tick 1/240 s), up to its loop — or ${NSF_MAX_SECONDS / 60} min.`,
        fields,
        rows: vgmRows(a, a.target),
        rowsFor: await songRowsFor(vgmToMmlisp(parsed, { ...def, fileName }, a), fileName, a.target, () => vgmRows(a, a.target)),
      });
      if (!got) return null;
      const toMidi = got.fields.target === 'midi';
      const target = got.fields.target ?? a.target;
      const options = {
        target: a.target,
        dest: target === a.target || toMidi ? got.rows : def.dest,
        followPitch: !!got.fields.followPitch,
        // (A song that stops does not loop: the box keeps the loop the run found.)
        loop: !!got.fields.loop && a.fileLoop,
        pcmVoices: def.pcmVoices,
        structure: !!got.fields.structure,
        fileName,
      };
      if (toMidi) return readViaMidi(vgmToMmlisp(parsed, options, a), { fileName, tag: 'NSF', own: a.target, structure: options.structure });
      const onto = target === a.target ? null : { target, rows: got.rows };
      const res = await songOnto(vgmToMmlisp(parsed, options, a), { own: a.target, target, fileName, rows: got.rows });
      return { ...res, timingSong: { parsed, a, options, onto } };
    }

    async function importSf2FromFile(file) {
      try {
        const res = await importSf2Bytes(new Uint8Array(await file.arrayBuffer()), file.name);
        if (!res) return; // cancelled in the dialog
        insertImportedInstruments(res.source, res.warnings,
          `Imported ${file.name} (SoundFont) — ${res.pcm.entries.length} drums`, { tag: 'SoundFont', pcm: res.pcm });
      } catch (e) {
        log(`SoundFont import failed: ${e?.message || e}`, 'err');
      }
    }

    // The two resynthesis imports read any audio the browser decodes — MP3,
    // AAC / M4A, FLAC, Ogg, Opus — besides WAV: both resample what they read,
    // so the browser's own decoder (which brings it to the AudioContext's
    // rate) serves where a sample's frame-exact read (wav-decode.js) would
    // not. Mono, every channel averaged.
    const RESYNTH_AUDIO = ['.wav', '.mp3', '.m4a', '.aac', '.mp4', '.flac', '.ogg', '.oga', '.opus', '.webm', '.aif', '.aiff', '.caf', 'audio/*'];
    // What the picker offers: on iOS a video type or audio/* adds the photo
    // library and the camera, and a video from there does not decode — so
    // the audio extensions only.
    const resynthAudioTypes = () => isIOS()
      ? RESYNTH_AUDIO.filter((t) => t !== '.mp4' && t !== '.webm' && t !== 'audio/*')
      : RESYNTH_AUDIO;
    async function decodeAudioFile(bytes, fileName) {
      const isRiff = bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
        && String.fromCharCode(...bytes.subarray(8, 12)) === 'WAVE';
      if (isRiff) {
        try {
          return decodeWav(bytes);
        } catch (_) {
          // a WAV the frame-exact reader does not take (ADPCM, µ-law): the browser may
        }
      }
      await initAudio();
      if (!audioCtx) throw new Error('no audio output to decode with');
      let buf;
      try {
        buf = await audioCtx.decodeAudioData(bytes.slice().buffer);
      } catch (_) {
        throw new Error(`${fileName}: this browser cannot decode it — try another browser, or convert it to WAV`);
      }
      const n = buf.length, data = new Float32Array(n);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const ch = buf.getChannelData(c);
        for (let i = 0; i < n; i++) data[i] += ch[i] / buf.numberOfChannels;
      }
      return { data, sampleRate: buf.sampleRate };
    }

    // The machine of the score an import goes into: the last good build's, or
    // md for an empty document (which has no def-score yet).
    function blankScoreTarget(blank) {
      return blank ? 'md' : targetProfile(_lastGoodIR?.metadata?.target).name;
    }

    // Audio as FM Voice's search runs in a pool of workers — stage 1's eight
    // algorithms side by side, then the best three twice each with different
    // seeds where the pool has room (openAudioSession, runAudioSession).
    let _fmVoiceAudition = null; // { name, regs } the keys play while a candidate is chosen
    let _fmVoicePlaying = null; // the buffer source a ▶ of Audio as … plays

    function fmVoicePool() {
      const n = Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
      const workers = Array.from({ length: n }, () => new Worker('./src/import/voice-estimate-worker.js', { type: 'module' }));
      let seq = 0, turn = 0;
      const run = (op, args) => new Promise((resolve, reject) => {
        const w = workers[turn++ % n], id = ++seq;
        const onMsg = (e) => {
          if (e.data.id !== id) return;
          w.removeEventListener('message', onMsg);
          if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.result);
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ id, op, args });
      });
      return { workers, size: n, run, close: () => workers.forEach((w) => w.terminate()) };
    }

    function fmVoiceStop() {
      try { _fmVoicePlaying?.stop(); } catch (_) {}
      _fmVoicePlaying = null;
    }
    // A sound as WebAudio plays it: at the level `rms` when given (the
    // recording and the candidates side by side at one loudness), else as it is.
    function fmVoicePlay(data, rate, rms = null) {
      fmVoiceStop();
      if (!audioCtx || !data.length) return;
      let s = 0; for (const v of data) s += v * v;
      const own = Math.sqrt(s / Math.max(1, data.length)) || 1;
      const buf = audioCtx.createBuffer(1, data.length, rate);
      buf.getChannelData(0).set(data);
      const src = audioCtx.createBufferSource(), gain = audioCtx.createGain();
      src.buffer = buf;
      gain.gain.value = rms == null ? 1 : Math.min(4, rms / own);
      src.connect(gain).connect(audioCtx.destination);
      src.onended = () => { if (_fmVoicePlaying === src) _fmVoicePlaying = null; };
      src.start();
      _fmVoicePlaying = src;
    }

    // A SoundFont's drum kit, by role name (import-sf2.js). A file with several
    // kits asks which; one with none offers every preset, for a kit filed
    // under a melodic bank.
    async function importSf2Bytes(bytes, fileName) {
      const sf2 = parseSf2(bytes);
      const kits = sf2Kits(sf2);
      if (!kits.length) throw new Error('no presets in this SoundFont');
      let kit = kits[0];
      if (kits.length > 1) {
        const got = await showImportDialog({
          title: `Import ${fileName}`,
          summary: `${sf2.name || 'SoundFont'} · ${kits.length} ${kits[0].bank === 128 ? 'drum kits' : 'presets'}. ` +
            'Each GM drum key becomes a sample under the kit role name, mono 22,050 Hz, its level set by role.',
          fields: [{ key: 'kit', label: 'Kit', type: 'select', value: '0',
            choices: kits.map((k, i) => [String(i), `${k.program} ${k.name}`]) }],
        });
        if (!got) return null;
        kit = kits[Number(got.fields.kit)];
      }
      return sf2KitToMmlisp(sf2, kit, fileName);
    }

    // MIDI and VGM: repeats folded into (x …) and phrases into defs.
    const STRUCTURE_FIELD = { key: 'structure', label: 'Fold repeats into (x …) and phrases into defs', type: 'checkbox', value: true,
      hint: 'off: one bar after another, as played' };

    // The estimated unit read as other notes; typing one keeps the unit.
    function readingsHint(g) {
      const other = (g.readings ?? []).map((r) => +r.bpm.toFixed(2)).filter((x) => Math.abs(x - g.bpm) > 0.01);
      return other.length ? ` · the beat read otherwise: ${other.join(', ')}` : '';
    }

    function gridLabel(g) {
      const names = { 24: '16th', 16: '16th triplet', 12: '32nd', 8: '32nd triplet', 6: '64th' };
      return `${names[g] ? names[g] + ' — ' : ''}${g} ticks`;
    }

    // The import dialog: a few fields, then one row per source part with its
    // destination. Resolves {fields, rows} on Import (or Enter), null on
    // Cancel (or Escape, or a click outside).
    // `rowsFor(value)`, when given, rebuilds the rows when a field with
    // `rebuildsRows` changes (an import's target: its channels). A field with
    // `onlyFor(target)` is shown on the targets it holds for, from `target` on.
    function showImportDialog({ title, summary = '', fields = [], target = null, rows = [], rowsFor = null, okLabel = 'Import' }) {
      const modal = document.getElementById('importModal');
      document.getElementById('importOk').textContent = okLabel;
      document.getElementById('importModalTitle').textContent = title;
      document.getElementById('importSummary').textContent = summary;
      const fieldBox = document.getElementById('importFields');
      const rowBox = document.getElementById('importRows');
      fieldBox.replaceChildren();
      rowBox.replaceChildren();
      const select = (choices, value) => {
        const el = document.createElement('select');
        for (const c of choices) {
          const [v, text] = Array.isArray(c) ? c : [c, c];
          const o = document.createElement('option');
          o.value = v;
          o.textContent = text;
          el.append(o);
        }
        el.value = value;
        return el;
      };
      const inputs = {};
      const targetFields = [];
      let machineBox = null, machineOf = null, machineOwn = null;
      function renderMachine(t) {
        if (!machineBox) return;
        machineBox.replaceChildren();
        const chosen = machineOptionsOf(t);
        for (const o of t === machineOwn ? [] : TARGETS[t]?.options ?? []) {
          const label = document.createElement('label');
          label.className = 'import-field';
          const span = document.createElement('span');
          span.textContent = o.label;
          const box = document.createElement('input');
          box.type = 'checkbox';
          box.checked = chosen[o.key] ?? o.on;
          box.addEventListener('change', () => { setMachineOption(t, o.key, box.checked); if (rowsFor) renderRows(rowsFor(t)); });
          label.append(box, span);
          machineBox.append(label);
        }
        machineBox.hidden = !machineBox.childElementCount;
      }
      const showFor = (t) => { for (const [label, f] of targetFields) label.hidden = !f.onlyFor(t); };
      for (const f of fields) {
        const label = document.createElement('label');
        label.className = 'import-field';
        if (f.onlyFor) targetFields.push([label, f]);
        const span = document.createElement('span');
        span.textContent = f.label;
        let el;
        if (f.type === 'select') el = select(f.choices, f.value);
        else {
          el = document.createElement('input');
          el.type = f.type;
          if (f.type === 'checkbox') el.checked = !!f.value;
          else el.value = f.value;
          if (f.type === 'number') el.step = 'any';
        }
        inputs[f.key] = el;
        if (f.rebuildsRows && rowsFor) el.addEventListener('change', () => { renderRows(rowsFor(el.value)); showFor(el.value); });
        if (f.machine) el.addEventListener('change', () => renderMachine(el.value));
        label.append(span, el);
        if (f.hint) {
          const h = document.createElement('small');
          h.textContent = f.hint;
          label.append(h);
        }
        fieldBox.append(label);
        // `machine`: a target select whose machine is as it is had, under
        // it a box an option (fc's cartridges, msx's, pc88's board, x68k's
        // PCM8), kept for the next song (machineOptionsOf), the rows rebuilt
        // on it — not on `own`, the song's own machine, read as it is.
        if (f.machine) {
          machineBox = document.createElement('div');
          machineBox.className = 'import-fields import-machine';
          fieldBox.append(machineBox);
          machineOf = () => el.value;
          machineOwn = f.own ?? null;
        }
      }
      const rowInputs = {};
      function renderRows(list) {
        rowBox.replaceChildren();
        for (const k of Object.keys(rowInputs)) delete rowInputs[k];
        for (const r of list) {
          const label = document.createElement('label');
          label.className = 'import-row';
          const span = document.createElement('span');
          span.textContent = r.label;
          const el = select(r.choices, r.value);
          rowInputs[r.key] = el;
          label.append(span, el);
          rowBox.append(label);
        }
        rowBox.hidden = list.length === 0;
      }
      renderRows(rows);
      showFor(target);
      if (machineOf) renderMachine(machineOf());
      modal.hidden = false;
      // The first field takes the keys (Enter, Escape, the arrows) — not on a
      // touch screen, where a focused select opens its picker by itself.
      if (matchMedia('(pointer: coarse)').matches) document.getElementById('importOk').focus({ preventScroll: true });
      else fieldBox.querySelector('select, input')?.focus();
      return new Promise((resolve) => {
        const done = (ok) => {
          modal.hidden = true;
          modal.removeEventListener('keydown', onKey);
          modal.removeEventListener('click', onClick);
          if (!ok) return resolve(null);
          const out = { fields: {}, rows: {} };
          for (const [k, el] of Object.entries(inputs)) out.fields[k] = el.type === 'checkbox' ? el.checked : el.value;
          for (const [k, el] of Object.entries(rowInputs)) out.rows[k] = el.value;
          resolve(out);
        };
        const onKey = (e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
          else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); done(true); }
        };
        const onClick = (e) => {
          if (e.target === modal || e.target.id === 'importCancel') done(false);
          else if (e.target.id === 'importOk') done(true);
        };
        modal.addEventListener('keydown', onKey);
        modal.addEventListener('click', onClick);
      });
    }

    // mucom88 .muc: convert the whole song to MMLisp source and load it as a
    // new untitled document: FM and SSG parts, rhythm G and ADPCM K on PCM
    // tracks (with their banks); what does not convert is reported. The song
    // and its banks come in one set — one multi-select dialog (Open…) or one
    // drop: chaining a second picker after the first `await` loses the user
    // gesture, so the browser blocks it.
    // `folder`: the source folder the song came from, its banks looked up there.
    async function importMucom88FromFiles(picked, { folder = null } = {}) {
      const byExt = (re) => picked.find((f) => re.test(f.name));
      const file = byExt(/\.(muc|mml)$/i);
      if (!file) {
        log('mucom88: no .muc/.mml in the selection — pick the song (and optionally its .dat / .bin) together', 'err');
        return false;
      }
      const datPick = byExt(/\.dat$/i);
      const pcmPick = byExt(/\.bin$/i);
      // The song read as the PC-8801's, for the dialog's rows: on another
      // machine, the channels Convert to Machine… would give its parts.
      let bytes, datBytes, pcmBytes, rowsFor;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
        datBytes = datPick ? new Uint8Array(await datPick.arrayBuffer()) : null;
        pcmBytes = pcmPick ? new Uint8Array(await pcmPick.arrayBuffer()) : null;
        const base = importMucom(bytes, datBytes, pcmBytes);
        const imports = await readImportSources(base.source, mmlispName(file.name));
        const heard = heardRoles(base.pcm);
        const name = (h) => (MUCOM_PART_OF[h] == null ? h : h.startsWith('rhythm') ? `${MUCOM_PART_OF[h]} (${h})` : MUCOM_PART_OF[h]);
        rowsFor = (target) => (target === 'pc88' || target === 'midi' ? [] : conversionRows(base.source, target, { imports, heard, name }));
      } catch (e) {
        log(`Opening ${file.name} (mucom88) failed: ${e?.message || e}`, 'err');
        return false;
      }
      // The machine it is written for: the song's own chip, or the Mega Drive.
      const got = await showImportDialog({
        title: `Open ${file.name}`,
        okLabel: 'Open',
        summary: 'A MUCOM88 song, written for the YM2608. ' +
          (datPick || pcmPick ? `With ${[datPick?.name, pcmPick?.name].filter(Boolean).join(' and ')}.` : 'Its .dat / .bin, if it uses them, come in the same selection.'),
        fields: [{ key: 'target', label: 'Target', type: 'select', value: MUCOM_TARGETS[0], rebuildsRows: true, machine: true, own: 'pc88',
          choices: withMidi(MUCOM_TARGETS, 'pc88'),
          hint: 'pc88 keeps the chip’s rhythm, SSG mixer and noise; md reads them for the Mega Drive (the SSG’s envelope a level macro, the PCM fitted to the driver’s bank); any other machine takes the pc88 score as Edit > Convert to Machine… does; General MIDI reads it as the PC-8801’s, then gives each channel a GM instrument and the rhythm and PCM kit roles' }],
        rows: [],
        rowsFor,
      });
      if (!got) return false;
      try {
        _mucomSong = {
          bytes,
          fileName: file.name,
          target: got.fields.target,
          rows: got.rows,
          datBytes,
          pcmBytes,
          folder,
        };
        const res = await convertMucom(_mucomSong, _mucomSong.datBytes, _mucomSong.pcmBytes);
        const withs = [datPick && `voices ${datPick.name}`, pcmPick && `PCM ${pcmPick.name}`].filter(Boolean);
        await loadMucomSource(res.source, res.warnings, file.name,
          `Opened ${file.name}${withs.length ? ' with ' + withs.join(' + ') : ''} (mucom88) — review and Build`,
          res.pcm);

        // Point at whatever the song wants but wasn't handed to us. Applying a
        // bank with File > Open… is a fresh gesture, so it always works.
        let voiceFile = null, pcmFile = null;
        try {
          const head = new TextDecoder('shift-jis', { fatal: false }).decode(bytes.subarray(0, 4096));
          voiceFile = (head.match(/^#voice\s+(\S+)/im) || [])[1] || null;
          pcmFile = (head.match(/^#pcm\s+(\S+)/im) || [])[1] || null;
        } catch { /* detection is best-effort */ }
        if (voiceFile && !datPick) {
          log(folder
            ? `mucom88: ${file.name} uses external voices "${voiceFile}", which is not in ${folder.name} — opened without them: its FM parts play the chip's bare voice`
            : `mucom88: ${file.name} uses external voices "${voiceFile}" — opened without them: its FM parts play the chip's bare voice. Open the .dat with File ▸ Open… to apply it, or open the .muc and .dat together`, 'warn');
        }
        if (pcmFile && !pcmPick) {
          log(folder
            ? `mucom88: ${file.name} plays drums from "${pcmFile}" (part K), which is not in ${folder.name} — opened without them`
            : `mucom88: ${file.name} plays drums from "${pcmFile}" (part K) — opened without them. Open the .bin with File ▸ Open… to apply it, or open the .muc and .bin together`, 'info');
        }
      } catch (e) {
        log(`Opening ${file.name} (mucom88) failed: ${e?.message || e}`, 'err');
        return false;
      }
    }

    // Load a mucom .dat voice bank. With toSong (File > Open…), re-convert
    // the last imported song with the bank so external @"name"/@n voices
    // resolve; otherwise insert the bank as (def-fm @name …) voice definitions.
    // A VOPM / MiOPMdrv voice bank (.opm): its named voices as def-fm, DT2 as
    // :dt2-N — the X68000's, which an x68k score plays (src/import/import-fm-voices.js).
    async function importOpmBankFromFile(file) {
      const { source, warnings, count } = opmBankToMmlisp(await file.text(), file.name);
      insertImportedInstruments(source, warnings, `Imported voice bank ${file.name} (OPM) — ${count} voice${count === 1 ? '' : 's'}`, { tag: 'opm' });
    }

    async function importMucomVoiceBankFromFile(datFile, { toSong = false } = {}) {
      try {
        const datBytes = new Uint8Array(await datFile.arrayBuffer());
        if (toSong && _mucomSong) {
          _mucomSong.datBytes = datBytes;
          // Keep any PCM bank already applied — re-converting must not lose it.
          const res = await convertMucom(_mucomSong, datBytes, _mucomSong.pcmBytes, { again: true });
          loadMucomSource(res.source, res.warnings, _mucomSong.fileName, `Reloaded ${_mucomSong.fileName} with voice bank ${datFile.name} (mucom88)`, res.pcm);
        } else {
          const { source, warnings } = voiceBankToMmlisp(datBytes);
          insertImportedInstruments(source, warnings, `Imported voice bank ${datFile.name} (mucom88) — ${(source.match(/\(def-fm /g) || []).length} voices`, { tag: 'mucom88' });
        }
      } catch (e) {
        log(`mucom88 voice bank failed: ${e?.message || e}`, 'err');
      }
    }

    // Re-convert the remembered song with the banks we now hold, seeding the
    // decoded drums so it plays at once, then offer to save the wav the emitted
    // defs reference (the folder handle is read-only, so we cannot write it).
    async function applyMucomPcmBank(bankName) {
      const song = _mucomSong;
      if (!song) return;
      const res = await convertMucom(song, song.datBytes, song.pcmBytes, { again: true });
      const n = res.pcm?.entries.length ?? 0;
      loadMucomSource(res.source, res.warnings, song.fileName, `Reloaded ${song.fileName} with PCM bank ${bankName} (mucom88) — ${n} samples decoded`, res.pcm);
    }

    // The bank decodes to one wav that every drum def slices, and it lives only
    // in memory — the score plays from the seeded cache but needs the file to
    // survive a reload. Saving is a deliberate menu action, never automatic: an
    // import must not dump files in Downloads behind the user's back, and a
    // menu click is a fresh user gesture, so the picker actually opens and the
    // file lands where they choose (next to the score).
    async function exportMucomPcmWav() {
      if (!_mucomPcm) {
        log('no imported PCM bank — import a .muc with its .bin, the .bin on its own, SoundFont drums, or a VGM that plays the DAC', 'err');
        return;
      }
      const pcm = _mucomPcm;
      const blob = new Blob([pcm.wav], { type: 'audio/wav' });
      if (window.showSaveFilePicker) {
        await writeMucomPcmWav(_sourceHandle);
        return;
      }
      if (await deliverFile(blob, pcm.wavFile)) log(`${pcm.tag ?? 'mucom88'}: saved ${pcm.wavFile} — put it next to the score`, 'info');
    }

    // The picker for the bank's wav. `startIn` is the saved score's handle when
    // there is one: a file handle exposes no parent directory, so the wav cannot
    // be written beside the score silently, but the picker then opens in that
    // folder with the name filled in — one confirm, right place (the same deal
    // as the .smp beside an exported .mmb). Returns true once the wav is written.
    async function writeMucomPcmWav(startIn) {
      const pcm = _mucomPcm;
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: pcm.wavFile,
          ...(startIn ? { startIn } : {}),
          types: [{ description: 'WAV audio', accept: { 'audio/wav': ['.wav'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(new Blob([pcm.wav], { type: 'audio/wav' }));
        await writable.close();
        _mucomPcmUnsaved = false;
        if (handle.name !== pcm.wavFile) {
          log(`${pcm.tag ?? 'mucom88'}: wrote ${handle.name}, but the score's def-pcm read "${pcm.wavFile}" — rename it to match`, 'err');
        } else {
          log(`${pcm.tag ?? 'mucom88'}: wrote ${pcm.wavFile} — File ▸ Open Folder… on its folder to keep the samples after a reload`, 'info');
        }
        return true;
      } catch (e) {
        if (e?.name === 'AbortError') {
          log(`${pcm.tag ?? 'mucom88'}: ${pcm.wavFile} not saved — the samples live only in memory until it is (File ▸ Export ▸ Imported…)`, 'info');
        } else {
          // A picker opened without a fresh user gesture is refused (SecurityError).
          log(`${pcm.tag ?? 'mucom88'}: saving ${pcm.wavFile} failed: ${e?.message || e} — use File ▸ Export ▸ Imported…`, 'err');
        }
        return false;
      }
    }

    // After the score is saved: if it plays a bank whose wav is still only in
    // memory, ask for the wav too, in the score's folder. Asked until written —
    // a wav left behind is what makes the drums vanish on a reload, and what let
    // a stale wav of the same name stand in for it.
    async function offerMucomPcmWav(scoreHandle) {
      if (!_mucomPcm || !_mucomPcmUnsaved || !window.showSaveFilePicker) return;
      const src = editorView.state.doc.toString();
      if (!src.includes(`:file "${_mucomPcm.wavFile}"`)) return;
      await writeMucomPcmWav(scoreHandle);
    }

    // Load a mucom PCM bank (part K drums). With toSong, re-convert the last
    // imported song with the bank so its `@n` resolve; otherwise decode the bank
    // on its own into a sample library — a drum kit, useful with no mucom song
    // in sight (mirrors importMucomVoiceBankFromFile).
    async function importMucomPcmBankFromFile(pcmFile, { toSong = false } = {}) {
      try {
        const pcmBytes = new Uint8Array(await pcmFile.arrayBuffer());
        if (toSong && _mucomSong) {
          _mucomSong.pcmBytes = pcmBytes;
          await applyMucomPcmBank(pcmFile.name);
          return;
        }
        const res = pcmBankToMmlisp(pcmBytes, pcmFile.name);
        insertImportedInstruments(res.source, res.warnings,
          `Imported PCM bank ${pcmFile.name} (mucom88) — ${res.pcm.entries.length} samples`, { tag: 'mucom88', pcm: res.pcm });
      } catch (e) {
        log(`mucom88 PCM bank failed: ${e?.message || e}`, 'err');
      }
    }

    window.buildAction = buildAction;
    window.formatSource = formatDocument;
    window.toggleCommentAction = toggleLineComment;
    window.closeBracketsAction = () => { closeOpenBrackets(editorView); editorView.focus(); };
    window.loopSelectionAction = () => { loopSelectionCmd(editorView); editorView.focus(); };

    // Edit > Convert to Machine…: the open score on another machine — md,
    // pc88 and x68k one another's at the words' level (score-port.js), a row
    // per channel onto the machine's channels or drop; any machine's onto
    // General MIDI through its MIDI (import-to-midi.js). The whole text is
    // replaced as one undo step; what was dropped or approximated is logged.
    window.convertMachineAction = async () => {
      if (currentIrURL && !_lastGoodIR) {
        log('Convert to Machine needs editable MMLisp source.', 'err');
        return;
      }
      const view = editorView;
      const text = view.state.doc.toString();
      await refreshImportSources(text); // a command: its imports as a Build reads them
      const from = scoreTargetOf(text);
      const sys = (t) => targetProfile(t).system;
      // A General MIDI score goes the MIDI import's road: its own MIDI, read
      // onto the machine by the import's dialog.
      if (from === 'midi') {
        let res;
        try {
          const { ir, diagnostics } = compileDoc({ src: text });
          const errors = diagnostics.filter((d) => d.severity === 'error');
          if (errors.length) throw new Error(`the score does not compile: ${errors[0].message}`);
          res = await importMidiBytes(exportMidi(ir).bytes, _lastFileName, {
            title: 'Convert to Machine', okLabel: 'Convert', not: ['midi'],
            summary: 'The score is General MIDI’s (:target midi): it is read as its MIDI, as File > Open reads a MIDI file. ',
          });
        } catch (e) {
          log(`Convert to Machine: ${e?.message || e}`, 'err');
          return;
        }
        if (!res) return;
        const to = scoreTargetOf(res.source);
        const out = res.source.replace(/^; Imported from [^\n]*/, '; Converted from :target midi, through its MIDI');
        view.dispatch({ changes: { from: 0, to: text.length, insert: out }, userEvent: 'input.convert' });
        await refreshImportsAndCompile();
        log(`Convert to Machine: the General MIDI score onto the ${sys(to)} — Undo takes it back`, 'info');
        for (const w of res.warnings ?? []) log(`Convert to Machine: ${w}`, 'info');
        view.focus();
        return;
      }
      // Every machine of chips takes every other's score (score-port.js).
      const near = PORT_TARGETS.filter((t) => t !== from);
      const choices = withMidi(near, from);
      const imports = _importSources;
      // The score's samples by their sound, as the import heard them.
      let heard = null;
      try { const pcm = await scorePcm(_lastGoodIR); heard = heardRoles(pcm); } catch { /* by their names alone */ }
      const rowsFor = (target) => (target === from ? [] : conversionRows(text, target, { imports, heard }));
      const got = await showImportDialog({
        title: 'Convert to Machine',
        summary: `The score is the ${sys(from)}’s (:target ${from}).`,
        fields: [{ key: 'target', label: 'Machine', type: 'select', value: choices[0][0], rebuildsRows: true, machine: true, own: from, choices,
          hint: 'the machine takes what was written — voices, loops, gates, curves: a channel the machine has stays, the rest go to channels left free (and a machine short of channels keeps the parts with the most notes); a voice or wave named for an instrument plays that machine’s, any other the nearest plain shape; what the machine has not is read in its words or dropped, and the log says each. General MIDI reads the score as it plays, then gives each channel a GM instrument and its drums kit roles' }],
        rows: rowsFor(choices[0][0]),
        rowsFor,
        okLabel: 'Convert',
      });
      if (!got) return;
      const to = got.fields.target;
      let out, said;
      try {
        if (to === 'midi') {
          const { ir, diagnostics } = compileDoc({ src: text, midi: true });
          const errors = diagnostics.filter((d) => d.severity === 'error');
          if (errors.length) throw new Error(`the score does not compile: ${errors[0].message}`);
          const res = chipScoreToMidi(ir, { source: text, pcm: await scorePcm(ir), fileName: _lastFileName, from: `${from}, then as MIDI` });
          out = res.source.replace(/^; Imported from [^\n]*/, `; Converted from :target ${from}, through its MIDI`);
          said = res.warnings;
        } else {
          const res = portScore(text, to, { rows: got.rows, imports, heard, options: machineOptionsOf(to) });
          if (res.error) throw new Error(res.error);
          out = res.text;
          said = res.said;
        }
      } catch (e) {
        log(`Convert to Machine: ${e?.message || e}`, 'err');
        return;
      }
      view.dispatch({ changes: { from: 0, to: text.length, insert: out }, userEvent: 'input.convert' });
      await refreshImportsAndCompile(); // the stand-ins' and the kit's preset sets
      log(`Convert to Machine: the ${sys(from)}’s score onto ${to === 'midi' ? 'General MIDI' : `the ${sys(to)}`} — Undo takes it back`, 'info');
      for (const w of said) log(`Convert to Machine: ${w}`, 'info');
      view.focus();
    };

    // Edit > Loop Selection (edit-tools.js): inside one channel the selected
    // notes become `#loop … (go loop)`; across channels, or at a bare cursor,
    // each channel touched loops whole. One undo step. The loop lengths are
    // reported in bars, since channels that loop at different lengths drift.
    function loopSelectionCmd(view) {
      const text = view.state.doc.toString();
      const { from, to } = view.state.selection.main;
      const res = loopSelection(text, from, to);
      if (res.error) {
        log(`Loop Selection: ${res.error}`, 'err');
        return true;
      }
      view.dispatch({ changes: res.changes, userEvent: 'input.loop', scrollIntoView: true });
      let lengths = '';
      let layerDiags = [];
      try {
        const { ir, diagnostics } = compileDoc({ src: view.state.doc.toString() });
        // Layers of one channel that loop must start and end together.
        layerDiags = (diagnostics ?? []).filter((d) => /PRIO_LAYER/.test(d.code));
        const ticks = loopLengths(ir);
        const bar = (ir?.ppqn ?? 96) * 4;
        lengths = res.channels
          .filter((ch) => ticks[ch] != null)
          .map((ch) => `${ch} ${+(ticks[ch] / bar).toFixed(2)} bars`)
          .join(', ');
      } catch { /* the lengths are a courtesy; the edit stands */ }
      const what = res.mode === 'range' ? `looped the selection on ${res.layers[0]}` : `looped ${res.layers.join(', ')} whole`;
      log(`Loop Selection: ${what}${lengths ? ` (${lengths})` : ''}${res.skipped.length ? `; already looping: ${res.skipped.join(', ')}` : ''}`, 'info');
      if (res.deadAfter) log(`Loop Selection: what follows the loop on ${res.layers[0]} never plays`, 'info');
      for (const d of layerDiags) log(`Loop Selection: ${d.code} ${d.message}`, d.severity === 'error' ? 'err' : 'info');
      return true;
    }

    // A/B is session-local, per document. Each side holds an immutable editor
    // state (its own undo history) and a deliberate audition cue, not a clock
    // that keeps advancing while listening.
    const abSnapshots = new ABSnapshots();
    let _abVisible = false;
    let _abBusy = false;
    let _abOperation = 0;
    let _auditionCue = 0;
    let _auditionEffect = null; // def-se name, so reordered effects stay identifiable
    let _playEpoch = 0; // Stop/New/newer Play cancels async playback startup
    const abButtons = document.getElementById('abCompare');
    const sizeABButtons = () => {
      const rect = document.getElementById('btnPlay').getBoundingClientRect();
      abButtons.style.setProperty('--ab-button-width', `${rect.width}px`);
      abButtons.style.setProperty('--ab-button-height', `${rect.height}px`);
    };
    new ResizeObserver(sizeABButtons).observe(document.getElementById('btnPlay'));
    sizeABButtons();

    function renderABCompare() {
      abButtons.hidden = !_abVisible;
      abButtons.setAttribute('aria-busy', String(_abBusy));
      for (const b of abButtons.querySelectorAll('[data-side]')) {
        const active = b.dataset.side === abSnapshots.active;
        b.disabled = active || _abBusy;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
        b.title = active ? `${b.dataset.side} — current working copy`
          : `Switch to ${b.dataset.side}${abSnapshots.slots[b.dataset.side] ? '' : ' (starts as a copy of ' + abSnapshots.active + ')'}`;
      }
      document.getElementById('abCompareMenu').setAttribute('aria-checked', String(_abVisible));
      document.getElementById('abCompareCheck').textContent = _abVisible ? '✓' : '';
      const copy = document.getElementById('abCopyMenu');
      copy.disabled = !_abVisible || _abBusy;
      document.getElementById('abCopyLabel').textContent = `Copy ${abSnapshots.active} to ${abSnapshots.active === 'A' ? 'B' : 'A'}`;
    }
    function abCurrentSnapshot() {
      return { state: editorView.state, cue: _auditionCue, effect: _auditionEffect };
    }
    function resetABCompare() {
      _abOperation++;
      _abBusy = false;
      _auditionCue = 0;
      _auditionEffect = null;
      if (currentIrURL && !_lastGoodIR) _abVisible = false;
      abSnapshots.reset();
      renderABCompare();
    }
    window.toggleABCompare = () => {
      if (!_abVisible && currentIrURL && !_lastGoodIR) {
        log('A/B Compare needs editable MMLisp source.', 'err');
        return;
      }
      _abVisible = !_abVisible;
      savePref('abCompare', _abVisible ? 'on' : 'off');
      if (_abVisible && matchMedia('(max-width: 480px)').matches && _panelOpen) togglePanel();
      if (_abVisible && getComputedStyle(document.getElementById('editorWrap')).display === 'none') setSource(true);
      renderABCompare(); // hiding never discards either working copy
    };
    window.copyABCompare = () => {
      if (!_abVisible || _abBusy) return;
      const other = abSnapshots.copyToOther(abCurrentSnapshot());
      renderABCompare();
      log(`A/B: copied ${abSnapshots.active} to ${other}.`, 'info');
    };
    window.switchABCompare = async (side) => {
      if (!_abVisible || _abBusy || side === abSnapshots.active) return;
      const view = { state: editorView.state, doc: editorView.state.doc, selection: editorView.state.selection };
      const next = abSnapshots.switchTo(side, abCurrentSnapshot());
      if (!next) return;
      const operation = ++_abOperation;
      _abBusy = true;
      renderABCompare();
      const wasPlaying = !!player?.isPlaying?.();
      clearTimeout(_hotSwapTimer);
      onStop(); // cancel queued audio before replacing source and its target
      const playbackEpoch = _playEpoch;
      const epoch = ++_docEpoch;
      const filename = _lastFileName;
      const source = next.state.doc.toString();
      const current = () => operation === _abOperation && epoch === _docEpoch
        && filename === _lastFileName && editorView.state.doc.toString() === source;
      try {
        const position = (pos) => {
          const before = view.doc.lineAt(pos);
          const after = next.state.doc.line(Math.min(before.number, next.state.doc.lines));
          return after.from + Math.min(pos - before.from, after.length);
        };
        // Preserve cursor affinity at soft-wrap boundaries as well as its offset.
        const selection = next.state.doc === view.doc ? view.selection
          : EditorSelection.create(view.selection.ranges.map((r) => r.empty
            ? EditorSelection.cursor(position(r.head), r.assoc, r.bidiLevel, r.goalColumn)
            : EditorSelection.range(position(r.anchor), position(r.head), r.goalColumn, r.bidiLevel)), view.selection.mainIndex);
        followHold(); // switching is a manual view operation, like scrolling
        dropPlayheadFx();
        // Update the existing view, keeping measured line heights and DOM.
        // setState rebuilds those even when the source is identical, so restoring
        // scrollTop afterwards cannot keep the same text at the same pixels.
        const changes = [];
        const lines = Math.min(view.doc.lines, next.state.doc.lines);
        for (let n = 1; n <= lines; n++) {
          const before = view.doc.line(n), after = next.state.doc.line(n);
          if (before.text === after.text) continue;
          let from = 0, end = 0;
          while (from < before.length && from < after.length && before.text[from] === after.text[from]) from++;
          while (end < before.length - from && end < after.length - from &&
            before.text[before.length - end - 1] === after.text[after.length - end - 1]) end++;
          changes.push({ from: before.from + from, to: before.to - end,
            insert: after.text.slice(from, after.length - end) });
        }
        const tail = view.doc.line(lines).to;
        if (view.doc.lines !== next.state.doc.lines)
          changes.push({ from: tail, to: view.doc.length,
            insert: next.state.doc.sliceString(next.state.doc.line(lines).to) });
        const changeSet = view.state.changes(changes);
        editorView.dispatch({ changes: changeSet, selection,
          annotations: [isolateHistory.of('full'), Transaction.addToHistory.of(false)],
          effects: [setPlayheadBase.of(null), setTrackLine.of({ trackIdx: -1 }),
            setSeq.of({ clear: true }), setLogicalMarks.of(Decoration.none), setHover.of(null)] });
        // Restore the destination's history after applying source changes so
        // those changes cannot map or enter its undo stack. Only these values
        // belong to a working copy; the measured editor view remains shared.
        const savedHistory = next.state.field(historyField);
        const savedFolds = next.state.field(foldState);
        editorView.dispatch({ effects: abHistory.reconfigure([
          history(), historyField.init(() => savedHistory), foldState.init(() => savedFolds),
        ]), annotations: [Transaction.addToHistory.of(false), isolateHistory.of('full')] });
        _lastHover.pos = -2;
        _lastGoodIR = null; // failed A must never audition the last successful B
        _lastGoodSrc = null;
        _lastSourceMap = null;
        _timeProbe = null;
        refreshTimeBar(null);
        _auditionCue = next.cue;
        _auditionEffect = next.effect ?? null;
        _timeCue = next.cue;
        if (!isCoarsePointerDevice()) editorView.focus(); // do not summon a phone's keyboard
        // The source dispatch above marked the document dirty and saved its
        // draft (the update listener), so an incomplete working copy stays
        // recoverable even if a contextual panel cannot parse it yet.
        try { syncParamUI({ repaint: false }); } catch (_) { /* compiler reports it below */ }
        const built = await refreshImportsAndCompile();
        if (!current()) return;
        if (!built.ok) {
          log(`A/B ${side}: could not build this version; playback stays stopped.`, 'err');
          return;
        }
        // A user Stop/Play during the compile takes precedence over auto-resume.
        if (wasPlaying && playbackEpoch === _playEpoch) {
          const ir = built.ir;
          const effect = next.effect == null ? null : ir.tracks.find((t) => t.se?.name === next.effect)?.se.index;
          if (effect === undefined) {
            log(`A/B ${side}: effect '${next.effect}' no longer exists; playback stays stopped.`, 'err');
            return;
          }
          await onPlay(null, { fromSec: next.cue, se: effect, prepared: built,
            guard: () => current() && _lastGoodIR === ir });
        } else if (playbackEpoch === _playEpoch) {
          showTime(next.cue);
          holdRollAt(built.ir, next.cue);
        }
      } catch (e) {
        if (current()) log(`A/B ${side}: ${e.message}; playback stays stopped.`, 'err');
      } finally {
        if (operation === _abOperation) {
          _abBusy = false;
          renderABCompare();
        }
      }
    };

    // Temporary tools share the end of Params on desktop and a source-visible
    // floating host on phones. Visibility is the one source of menu state.
    const toolMedia = matchMedia('(max-width: 480px)');
    const leEl = (id) => document.getElementById(id);
    // On phones the software keyboard can shrink the visual viewport only.
    const sizeToolViewport = () => document.documentElement.style.setProperty('--tool-viewport-height', `${window.visualViewport?.height ?? window.innerHeight}px`);
    window.visualViewport?.addEventListener('resize', sizeToolViewport);
    sizeToolViewport();
    function placeTemporaryTool(tool) {
      const mobile = toolMedia.matches;
      leEl('logicalModal').hidden = !mobile || !anyTemporaryTool();
      (mobile ? leEl('logicalModal') : leEl('temporaryTools')).append(tool);
      tool.setAttribute('role', mobile ? 'dialog' : 'region');
    }
    const anyTemporaryTool = () => !logicalTool.hidden || !timingTool.hidden || !audioTool.hidden;
    function setTemporaryToolVisible(tool, open) {
      tool.hidden = !open;
      const menu = leEl(tool.dataset.menu);
      menu.setAttribute('aria-checked', String(open));
      menu.querySelector('.menu-item-shortcut').textContent = open ? '✓' : '';
      if (open) {
        tool.classList.remove('collapsed');
        tool.querySelector('.rack-title').setAttribute('aria-expanded', 'true');
        placeTemporaryTool(tool);
        if (!toolMedia.matches) {
          if (!_panelOpen) togglePanel();
          selectPanelTab('params');
          requestAnimationFrame(() => {
            if (tool.hidden || toolMedia.matches) return;
            const body = leEl('rightPanelBody');
            body.scrollTop += tool.getBoundingClientRect().top - body.getBoundingClientRect().top;
          });
        } else if (_panelOpen) togglePanel();
      } else {
        leEl('logicalModal').hidden = !toolMedia.matches || !anyTemporaryTool();
        tool.remove(); // reopening appends at the end
      }
    }
    // Keep the same form and values through a desktop/phone width change.
    toolMedia.addEventListener('change', () => {
      for (const tool of [logicalTool, timingTool, audioTool]) {
        if (tool.hidden) continue;
        const focus = document.activeElement;
        placeTemporaryTool(tool);
        if (toolMedia.matches && _panelOpen) togglePanel();
        if (!toolMedia.matches) {
          if (!_panelOpen) togglePanel();
          selectPanelTab('params');
        }
        if (tool.contains(focus)) focus.focus({ preventScroll: true });
      }
    });

    let _le = null;
    let _leTimer = 0;
    // Keep the detached element so closing it leaves no rack space.
    const logicalTool = leEl('logicalTool');

    function logicalQuery() {
      const sel = editorView.state.selection.main;
      const here = _le.forms.find((f) => sel.head >= f.from && sel.head <= f.to);
      const lenOp = leEl('leLenOp').value;
      return {
        scope: leEl('leScope').value, from: sel.from, to: sel.to, channel: here?.channel ?? null, prio: here?.prio ?? null,
        ranges: editorView.state.selection.ranges.map((r) => ({ from: r.from, to: r.to })),
        pitch: { kind: leEl('lePitch').value, name: leEl('leName').value, low: leEl('leLow').value, high: leEl('leHigh').value },
        length: { op: lenOp, ticks: lenOp === 'any' ? null : lengthTicks(leEl('leLen').value) },
        voice: leEl('leVoice').value,
      };
    }
    function logicalOp() {
      const type = leEl('leOp').value;
      const arg = leEl('leArg').value;
      return {
        type, includeShared: leEl('leShared').checked,
        ticks: type === 'len-set' || type === 'len-add' ? lengthTicks(arg) : null,
        factor: type === 'len-mul' ? Number(arg) : null,
        semitones: type === 'transpose' ? (arg.trim() ? Number(arg) : NaN) : null,
      };
    }
    function logicalStatus(message) {
      leEl('leStatus').textContent = message;
      leEl('leApply').disabled = true;
      editorView.dispatch({ effects: setLogicalMarks.of(Decoration.none) });
    }
    function scheduleLogicalRefresh(delay = 0) {
      if (!_le) return;
      clearTimeout(_leTimer);
      leEl('leApply').disabled = true;
      _leTimer = setTimeout(refreshLogicalEditor, delay);
    }
    function refreshLogicalEditor() {
      if (!_le) return;
      clearTimeout(_leTimer);
      const p = leEl('lePitch').value;
      leEl('leNameRow').hidden = p !== 'name';
      leEl('leRangeRow').hidden = p !== 'range';
      leEl('leLen').disabled = leEl('leLenOp').value === 'any';
      const op = logicalOp();
      leEl('leSharedRow').hidden = op.type === 'select';
      leEl('leArgRow').hidden = !op.type.startsWith('len-') && op.type !== 'transpose';
      const argLabel = op.type === 'len-mul' ? 'Factor' : op.type === 'transpose' ? 'Semitones' : 'Length';
      if (leEl('leArgLabel').textContent !== argLabel) {
        leEl('leArgLabel').textContent = argLabel;
        leEl('leArg').value = op.type === 'len-mul' ? '2' : op.type === 'transpose' ? '12' : '8';
      }
      const text = editorView.state.doc.toString();
      try {
        if (_le.text !== text || _le.imports !== _importSources || _le.filename !== _lastFileName) {
          logicalStatus('Analysing source…');
          // One analysis in flight: edits coalesce into the latest source.
          // A stale result must never enable Apply or draw obsolete ranges.
          if (_le.pending) return;
          const owner = _le, imports = _importSources, epoch = _docEpoch, filename = _lastFileName;
          owner.pending = true;
          compileOffThread(text, filename, imports, 'logical').then(({ notes, forms }) => {
            if (_le !== owner) return;
            owner.pending = false;
            if (epoch !== _docEpoch || filename !== _lastFileName || text !== editorView.state.doc.toString() || imports !== _importSources) {
              scheduleLogicalRefresh();
              return;
            }
            owner.notes = notes;
            owner.forms = forms;
            owner.text = text;
            owner.imports = imports;
            owner.filename = filename;
            owner.error = null;
            const voiceSel = leEl('leVoice');
            const chosen = voiceSel.value;
            const names = new Set(notes.filter((n) => n.editable).map((n) => n.voice).filter(Boolean));
            if (chosen) names.add(chosen); // a removed sound never silently becomes Any
            voiceSel.replaceChildren(new Option('Any', ''));
            for (const name of [...names].sort()) voiceSel.append(new Option(name, name));
            voiceSel.value = chosen;
            refreshLogicalEditor();
          }).catch((e) => {
            if (_le !== owner) return;
            owner.pending = false;
            owner.result = null;
            if (epoch !== _docEpoch || filename !== _lastFileName || text !== editorView.state.doc.toString() || imports !== _importSources)
              scheduleLogicalRefresh();
            else {
              // The same source fails the same way: wait for it to change.
              Object.assign(owner, { text, imports, filename, error: e.message });
              logicalStatus(`Cannot analyse this score: ${e.message}`);
            }
          });
          return;
        }
        if (_le.error) return logicalStatus(`Cannot analyse this score: ${_le.error}`);
        const q = logicalQuery();
        const currentOp = logicalOp();
        const invalid = logicalInputError(q, currentOp);
        if (invalid) return logicalStatus(invalid);
        if (q.scope === 'selection' && q.ranges.every((r) => r.from === r.to)) return logicalStatus('Select notes in the source.');
        if ((q.scope === 'channel' || q.scope === 'layer') && q.channel == null) return logicalStatus('Place the cursor inside a channel.');
        const matches = matchNotes(_le.notes, q);
        const affected = logicalAffected(_le.notes, matches, currentOp);
        const result = applyLogical(text, _le.notes, matches, currentOp);
        _le.result = result;
        const unique = (ns) => [...new Map(ns.map((n) => [n.from, n])).values()];
        const selecting = currentOp.type === 'select';
        const eligible = affected.filter((n) => n.editable && (selecting || !excludedBy(n, currentOp)));
        const marked = currentOp.type === 'reverse' ? unique(affected) : unique(eligible);
        const marks = marked.map((n) => (n.shared ? logicalSharedMark : logicalMark).range(n.from, n.to));
        editorView.dispatch({ effects: setLogicalMarks.of(Decoration.set(marks, true)) });
        const target = q.scope === 'all' ? 'Whole score' : q.scope === 'selection' ? 'Selection'
          : q.channel + (q.scope === 'layer' ? ` :prio ${q.prio}` : ' · all layers');
        const parts = [target, `${unique(matches).length} matched`, result.error || `${result.done} to ${selecting ? 'select' : 'change'}`];
        if (currentOp.type === 'reverse') parts.push(`${unique(affected).length} notes/rests in reverse span`);
        const shared = unique(matches.filter((n) => n.shared)).length;
        const tied = unique(matches.filter((n) => n.tied)).length;
        if (shared) parts.push(`${shared} shared${selecting ? ' — later edits affect every use' : currentOp.includeShared ? ' — affects every use, also outside Scope' : ' excluded'}`);
        if (tied) parts.push(`${tied} tied/slurred${selecting ? '' : ' excluded'}`);
        const tuplet = unique(matches.filter((n) => excludedBy(n, currentOp) === 'tuplet')).length;
        if (tuplet) parts.push(`${tuplet} in tuplets excluded`);
        parts.push('Plain source notes/rests only');
        leEl('leStatus').textContent = parts.join(' · ');
        leEl('leApply').disabled = !!result.error || !(result.changes?.length || result.selection?.length);
      } catch (e) {
        _le.text = null;
        _le.result = null;
        logicalStatus(`Cannot analyse this score: ${e.message}`);
      }
    }
    window.openLogicalEditor = () => {
      if (_le) return;
      _le = { tool: logicalTool, text: null, imports: null, notes: [], result: null };
      leEl('logicalModal').append(logicalTool); // reconnect the one form
      leEl('leScope').value = editorView.state.selection.ranges.every((r) => r.empty) ? 'channel' : 'selection';
      setTemporaryToolVisible(logicalTool, true);
      savePref('logicalEditor', 'on');
      refreshLogicalEditor();
      // A phone should not summon its software keyboard merely by opening.
      logicalTool.querySelector('.rack-title').focus({ preventScroll: true });
    };
    window.closeLogicalEditor = () => {
      if (!_le) return;
      clearTimeout(_leTimer);
      setTemporaryToolVisible(logicalTool, false);
      savePref('logicalEditor', 'off');
      _le = null;
      editorView.dispatch({ effects: setLogicalMarks.of(Decoration.none) });
      editorView.focus();
    };
    // A new document: the query stays, but for the voice, which was the last score's.
    function logicalNewScore() {
      if (!_le) return;
      leEl('leVoice').value = '';
      scheduleLogicalRefresh();
    }
    window.toggleLogicalEditor = () => _le ? closeLogicalEditor() : openLogicalEditor();
    window.applyLogicalEditor = () => {
      if (!_le) return;
      refreshLogicalEditor(); // never apply a cached result to a newer source/selection
      if (leEl('leApply').disabled) return;
      const result = _le.result;
      if (result.selection) {
        editorView.dispatch({ selection: EditorSelection.create(result.selection.map((r) => EditorSelection.range(r.from, r.to))), scrollIntoView: true, userEvent: 'select.logical' });
        editorView.focus();
        log(`Logical Editor: ${result.done} source token${result.done === 1 ? '' : 's'} selected.`, 'info');
      } else {
        editorView.dispatch({ changes: result.changes, annotations: isolateHistory.of('full'), userEvent: 'input.logical' });
        log(`Logical Editor: ${result.done} source token${result.done === 1 ? '' : 's'} changed. Build to hear it.`, 'info');
      }
      if (toolMedia.matches) closeLogicalEditor();
      else refreshLogicalEditor();
    };
    for (const id of ['leScope', 'lePitch', 'leName', 'leLow', 'leHigh', 'leLenOp', 'leLen', 'leVoice', 'leOp', 'leArg', 'leShared'])
      leEl(id).addEventListener('input', refreshLogicalEditor);
    logicalTool.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLogicalEditor(); }
      else if (e.target.classList.contains('rack-title') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); e.target.click();
      } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault(); applyLogicalEditor();
      }
    });
    // Mobile headings live outside the rack's delegated click listener.
    logicalTool.querySelector('.rack-title').addEventListener('click', (e) => {
      if (!toolMedia.matches || e.target.closest('.tool-close')) return;
      const title = e.currentTarget;
      logicalTool.classList.toggle('collapsed');
      title.setAttribute('aria-expanded', String(!logicalTool.classList.contains('collapsed')));
    });

    // ---- File > Import > Audio as … (import-resynth.js, voice-estimate.js) ----
    // A session: the recording is read once and kept, its range dragged on a
    // strip and effects put on it before it is read (sample-fx.js, the :fx
    // tabs'), so a result that does not please is set and heard again, not
    // read again from its file. Formants rebuild on every change; the FM voice
    // search runs on Search. ▶ Source plays the range after its effects, ▶ the
    // result alone; Insert puts it at the cursor and closes the session. A
    // temporary tool: the end of Params on a PC, where the editor stays in view
    // and the cursor says where Insert writes; a modal on a phone.
    const audioTool = leEl('audioTool');
    let _audio = null; // the open session
    const AUDIO_FX_UI = { tabs: leEl('audioFxTabs'), body: leEl('audioFxBody'), add: leEl('audioFxAdd') };
    const AUDIO_MIN_MS = 20; // the shortest range a drag leaves
    const _audioStrip = new PcmEditor(leEl('audioCanvas'), {
      onDrag: (handle, ms, done) => {
        const a = _audio;
        if (!a?.src || (handle !== 'start' && handle !== 'end')) return;
        const [from, to] = audioRange(a);
        if (handle === 'start') a.from = Math.max(0, Math.min(Math.round(ms), to - AUDIO_MIN_MS));
        else a.to = Math.min(a.dur, Math.max(Math.round(ms), from + AUDIO_MIN_MS));
        if (a.to >= a.dur) a.to = null; // at the end: it follows the end
        const [f, t] = audioRange(a);
        _audioStrip.points = { start: f, end: t, loopStart: f, loopEnd: t };
        _audioStrip.draw();
        showAudioRange(a);
        if (done) audioChanged('range');
      },
      onHover: (text) => { leEl('audioReadout').textContent = text; },
    });
    // The range in ms of the source after its effects: `to` null is its end.
    const audioRange = (a) => {
      const to = a.to == null ? a.dur : Math.min(a.to, a.dur);
      return [Math.min(a.from, Math.max(0, to - AUDIO_MIN_MS)), to];
    };
    const audioSlice = (a) => {
      const [f, t] = audioRange(a);
      return a.src.subarray(Math.floor((f / 1000) * a.rate), Math.ceil((t / 1000) * a.rate));
    };
    function showAudioRange(a) {
      const [f, t] = audioRange(a);
      leEl('audioRange').textContent = `${(f / 1000).toFixed(2)}–${(t / 1000).toFixed(2)} s of ${(a.dur / 1000).toFixed(2)}`;
    }

    window.openAudioSession = async (kind) => {
      if (_audio?.kind === kind) { closeAudioSession(); return; } // its menu item is checked: unchecking closes it
      const formants = kind === 'formants';
      const blank = editorView.state.doc.toString().trim() === '';
      const target = blankScoreTarget(blank);
      // The formants sing on FM3 (md, pc88), fm1's operators (x68k) or wave1–wave4:
      // a machine with none has the item disabled; a drop says so.
      if (formants && !formantVoice(targetProfile(target))) {
        log(`Audio as Formants: the ${targetProfile(target).system ?? target} has no channels the formants sing on: a 4-op FM or wave1–wave4`, 'err');
        return;
      }
      const rec = await pickAudioRecording();
      if (!rec) return;
      await initAudio();
      closeAudioSession();
      leEl('logicalModal').append(audioTool); // reconnect the one form
      _audio = {
        kind, target, name: rec.name, data: rec.data, rate: rec.rate,
        fx: [], fxShown: { tab: null, key: null }, from: 0, to: null,
        src: null, dur: 0, analysis: null, result: null, settings: null,
        run: null, chosen: null, prep: null, timer: 0,
      };
      audioTool.dataset.menu = formants ? 'audioFormantsMenu' : 'audioFmVoiceMenu';
      showAudioTitle(_audio);
      leEl('audioRun').hidden = formants;
      leEl('audioPlayResult').hidden = !formants;
      leEl('audioRows').replaceChildren();
      leEl('audioStatus').textContent = '';
      leEl('audioProgress').hidden = true;
      leEl('audioInsert').disabled = true;
      setTemporaryToolVisible(audioTool, true);
      audioTool.querySelector('.rack-title').focus({ preventScroll: true });
      buildAudioFields(_audio);
      audioChanged('fx');
    };

    // A recording picked and decoded, or null (cancelled, or it said why).
    async function pickAudioRecording() {
      let file;
      try {
        file = await pickFileWithInput(resynthAudioTypes());
      } catch (e) {
        if (e?.name !== 'AbortError') log(`Audio as …: ${e?.message || e}`, 'err');
        return null;
      }
      return readAudioRecording(file);
    }

    async function readAudioRecording(file) {
      try {
        const { data, sampleRate } = await decodeAudioFile(new Uint8Array(await file.arrayBuffer()), file.name);
        return { name: file.name, data, rate: sampleRate };
      } catch (e) {
        log(`${file.name}: ${e?.message || e}`, 'err');
        return null;
      }
    }

    const showAudioTitle = (a) => {
      leEl('audioTitle').textContent = `${a.kind === 'formants' ? 'Formants' : 'FM Voice'} · ${a.name}`;
    };

    // Another recording in the open session — File…, or a file dropped on the
    // session: its effects and settings stay, so one setting is heard on
    // several; the range is the new one's whole.
    window.changeAudioFile = async (file = null) => {
      const a = _audio;
      if (!a) return;
      const rec = await (file ? readAudioRecording(file) : pickAudioRecording());
      if (!rec || a !== _audio) return;
      if (_libraryScorePath === 'audio-as') stopLibraryScorePreview();
      fmVoiceStop();
      Object.assign(a, { name: rec.name, data: rec.data, rate: rec.rate, from: 0, to: null, result: null });
      showAudioTitle(a);
      audioChanged('fx');
    };

    // A file dragged over the open session is the session's (initFileDrop):
    // the page's overlay gives way to the session's own.
    const audioDropHere = (target) =>
      !!_audio && audioTool.isConnected && !audioTool.hidden && !!target?.closest?.('#audioTool');
    const showAudioDrop = (on) => audioTool.classList.toggle('drop-here', on);

    window.closeAudioSession = () => {
      const a = _audio;
      if (!a) return;
      clearTimeout(a.timer);
      a.run?.close();
      fmVoiceStop();
      if (_libraryScorePath === 'audio-as') stopLibraryScorePreview();
      _fmVoiceAudition = null;
      updateKeyboardUiState();
      _audio = null;
      showAudioDrop(false);
      setTemporaryToolVisible(audioTool, false);
    };

    // Formants' settings, each shown only where the chosen synthesis uses it:
    // CSM is FM3's, its buzz pitch and ring width CSM's. The FM voice has none.
    function buildAudioFields(a) {
      const box = leEl('audioFields');
      box.replaceChildren();
      if (a.kind !== 'formants') return;
      const fm3 = formantVoice(targetProfile(a.target)).voice === 'fm3';
      const def = defaultResynthOptions({ duration: 0 }, 'held', a.target);
      a.settings = { mode: def.mode, pitchHz: 0, width: def.width, noiseDb: def.noiseDb };
      const field = (label, el, title = '') => {
        const l = document.createElement('label');
        l.className = 'import-field';
        if (title) l.title = title;
        const span = document.createElement('span');
        span.textContent = label;
        l.append(span, el);
        box.append(l);
        return l;
      };
      const select = (choices, value, onPick) => {
        const el = document.createElement('select');
        for (const [v, text] of choices) el.add(new Option(text, v));
        el.value = value;
        el.onchange = () => onPick(el.value);
        return el;
      };
      const number = (value, onSet) => {
        const el = document.createElement('input');
        el.type = 'number';
        el.value = value;
        el.oninput = () => { if (el.value !== '' && el.value !== '-') onSet(Number(el.value)); };
        return el;
      };
      const csmOnly = [];
      const show = () => { for (const l of csmOnly) l.hidden = a.settings.mode !== 'csm'; };
      if (fm3) {
        field('Synthesis', select(RESYNTH_MODES, a.settings.mode, (v) => { a.settings.mode = v; show(); audioChanged('settings'); }));
        csmOnly.push(field('Buzz pitch (Hz)', number(0, (v) => { a.settings.pitchHz = Math.max(0, v); audioChanged('settings'); }),
          "0: the recording's, phrase by phrase"));
        csmOnly.push(field('Formant width', select(RESYNTH_WIDTHS, a.settings.width, (v) => { a.settings.width = v; audioChanged('settings'); }),
          'How fast each ring decays'));
      }
      field('Consonants (dB)', number(a.settings.noiseDb, (v) => { a.settings.noiseDb = v; audioChanged('settings'); }),
        'The noise track against the formants: a shorter ring wants it lower (ringing −8, wide −10)');
      show();
    }

    // The session's effects: values in the effect's own units, every param filled.
    function syncAudioFx(a) {
      syncFxTabs(AUDIO_FX_UI, a.fxShown, {
        effects: a.fx.map((e) => ({ type: e.type, spec: SAMPLE_EFFECTS[e.type], values: e.values })),
        writable: true, readOnly: false,
        sec: a.data.length / a.rate, rate: a.rate,
        values: (i) => a.fx[i]?.values ?? null,
        set: (i, name, v) => {
          const p = SAMPLE_EFFECTS[a.fx[i].type].params[name];
          a.fx[i].values[name] = p.kind === 'curve' ? v : p.kind === 'time' ? Math.round(v * 1000) / 1000 : Number(fxValueText(p, v));
          audioChanged('fx');
        },
        add: (type, after) => {
          const values = {};
          for (const [name, p] of Object.entries(SAMPLE_EFFECTS[type].params)) values[name] = p.required ? p.init : p.def;
          a.fx.splice(after == null ? a.fx.length : after + 1, 0, { type, values });
          audioChanged('fx');
        },
        remove: (i) => { a.fxShown.tab = null; a.fx.splice(i, 1); audioChanged('fx'); },
      });
    }

    // Something set: the tabs at once; the source (an effect), its reading and
    // the result after a breath, so a slider's run is read once at its end.
    function audioChanged(what) {
      const a = _audio;
      if (!a) return;
      if (what === 'fx') a.src = null;
      syncAudioFx(a);
      if (a.kind === 'fmvoice') dropAudioCandidates(a);
      clearTimeout(a.timer);
      a.timer = setTimeout(() => refreshAudio(a), what === 'settings' ? 60 : 200);
    }

    function refreshAudio(a) {
      if (a !== _audio) return;
      clearTimeout(a.timer);
      a.timer = 0; // nothing waits: a play or Insert does not read it again
      if (!a.src) {
        a.src = applySampleEffects(a.data, a.rate, a.fx.map((e) => ({ type: e.type, ...e.values })));
        a.dur = (a.src.length / a.rate) * 1000;
        a.analysis = null;
        let peak = 0; for (const v of a.src) peak = Math.max(peak, Math.abs(v));
        const db = peak > 0 ? Number((20 * Math.log10(peak)).toFixed(1)) || 0 : null;
        leEl('audioInfo').textContent = `${a.rate} Hz · ${(a.dur / 1000).toFixed(2)} s · peak ${db == null ? 'silent' : `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`}`;
      }
      const [f, t] = audioRange(a);
      if (!_audioStrip.dragging)
        _audioStrip.show({ data: a.src, dur: a.dur, points: { start: f, end: t, loopStart: f, loopEnd: t }, writable: true, loop: false });
      requestAnimationFrame(() => _audioStrip.draw()); // a strip just shown has its size only now
      showAudioRange(a);
      if (a.kind !== 'formants') {
        leEl('audioStatus').textContent = a.prep ? leEl('audioStatus').textContent : 'Search reads the range as one note and finds an FM voice for it.';
        return;
      }
      try {
        a.analysis ??= analyzeSound(a.src, a.rate);
        const o = a.settings;
        a.result = resynthToMmlisp(a.analysis, {
          mode: o.mode, pitchHz: o.pitchHz, width: o.width, noiseDb: o.noiseDb,
          comp: defaultResynthOptions(a.analysis).comp, start: f / 1000, end: t / 1000, target: a.target,
        }, a.name);
        const phrases = a.result.longest ? a.result.source.match(/^; phrase \d+:/gm)?.length ?? 0 : 0;
        leEl('audioStatus').textContent = (phrases
          ? `${phrases} phrase${phrases === 1 ? '' : 's'}` + (a.analysis.pitchHz ? ` · pitch about ${Math.round(a.analysis.pitchHz)} Hz` : '') +
            ` · the longest ${(a.result.longest / 60).toFixed(2)} s. A phrase is one note on every track, its length the score's :len.`
          : 'Nothing loud enough to be a voice in the range.') +
          (a.result.warnings.length ? ` ${a.result.warnings.join('; ')}` : '');
        leEl('audioInsert').disabled = !phrases;
        leEl('audioPlayResult').disabled = !phrases;
      } catch (e) {
        a.result = null;
        leEl('audioStatus').textContent = `Cannot read it: ${e?.message || e}`;
        leEl('audioInsert').disabled = true;
        leEl('audioPlayResult').disabled = true;
      }
    }

    leEl('audioPlaySource').onclick = () => {
      const a = _audio;
      if (!a) return;
      if (a.timer) refreshAudio(a);
      if (_libraryScorePath === 'audio-as') stopLibraryScorePreview();
      if (_fmVoicePlaying) { fmVoiceStop(); return; }
      fmVoicePlay(audioSlice(a), a.rate);
    };

    // The result alone, on the Library's player: each track takes the longest
    // phrase's length (the notes have none of their own), so every phrase
    // plays through, one after another. A second ▶ stops it.
    window.playAudioResult = async () => {
      const a = _audio;
      if (!a) return;
      const run = soundingRun();
      if (_libraryScorePath === 'audio-as' && run && !run.own && run.player.isPlaying?.()) { stopLibraryScorePreview(); return; }
      if (a.timer) refreshAudio(a);
      const r = a.result;
      if (!r?.longest) return;
      fmVoiceStop();
      const text = `(def-score :target ${a.target})\n${r.source}` +
        r.channels.map((c) => `(${c} :len ${r.longest}f)`).join('\n') + `\n${r.section}\n`;
      await playLibrarySource(text, 'audio-as.mmlisp', 'audio-as');
    };

    // A change after a search: its candidates were of another sound.
    function dropAudioCandidates(a) {
      if (!a.prep && !a.run) return;
      a.run?.close();
      a.run = null;
      a.prep = null;
      a.chosen = null;
      _fmVoiceAudition = null;
      updateKeyboardUiState();
      leEl('audioRows').replaceChildren();
      leEl('audioProgress').hidden = true;
      leEl('audioInsert').disabled = true;
      leEl('audioStatus').textContent = 'Changed: Search again.';
    }

    // The FM voice for the range: the note read, the eight algorithms searched,
    // the best three refined; the candidates listed nearest first, ▶ to hear
    // one against the recording, the keys playing the one chosen.
    window.runAudioSession = async () => {
      const a = _audio;
      if (!a || a.kind !== 'fmvoice') return;
      if (a.timer) refreshAudio(a);
      dropAudioCandidates(a);
      const rows = leEl('audioRows'), bar = leEl('audioProgressBar'), status = leEl('audioStatus');
      const pool = fmVoicePool();
      const run = { cancelled: false, close: () => { run.cancelled = true; pool.close(); } };
      a.run = run;
      bar.style.width = '0%';
      leEl('audioProgress').hidden = false;
      status.textContent = 'Reading the note…';
      try {
        const prep = await pool.run('prepare', { data: audioSlice(a), sampleRate: a.rate });
        if (run.cancelled) return;
        a.prep = prep;
        const NAMES = ['c', 'c+', 'd', 'd+', 'e', 'f', 'f+', 'g', 'g+', 'a', 'a+', 'b'];
        // a noise has no pitch: each candidate plays at the note its search found (:key)
        const note = prep.noisy ? 'no pitch (a noise)' : `${NAMES[prep.pitch.midi % 12]}${Math.floor(prep.pitch.midi / 12) - 1}` +
          (prep.pitch.cents ? ` ${prep.pitch.cents > 0 ? '+' : ''}${prep.pitch.cents}¢` : '');
        const dur = prep.target.length / FM_MODEL_RATE;
        let s = 0; for (const v of prep.target) s += v * v;
        const rms = Math.min(0.25, Math.sqrt(s / prep.target.length) || 0.1);
        const read = prep.noisy ? `${dur.toFixed(2)} s, ${note}` : `${dur.toFixed(2)} s read at ${note}`;
        status.textContent = `${read}. Searching the eight algorithms${prep.noisy ? ', as a noise and as a pitch' : ''}…`;
        const row = (label, onPlay) => {
          const r = document.createElement('div');
          r.className = 'fmv-row';
          const b = document.createElement('button');
          b.className = 'tb-btn fmv-play'; b.textContent = '▶'; b.title = 'Play';
          b.onclick = (e) => { e.stopPropagation(); onPlay(); };
          const t = document.createElement('span'); t.textContent = label;
          r.append(b, t);
          rows.append(r);
          return r;
        };
        row('the recording, as read', () => fmVoicePlay(prep.target, FM_MODEL_RATE, rms));
        const tasks = searchTasks(prep);
        const total = tasks.length + 3 * Math.max(1, Math.floor(pool.size / 3));
        let done = 0;
        const tick = () => { done++; bar.style.width = `${Math.round((100 * done) / total)}%`; };
        const s1 = await Promise.all(tasks.map((args) => pool.run('search', args).then((r) => { tick(); return r; })));
        if (run.cancelled) return;
        status.textContent = `${read}. Refining the best three…`;
        const seeds = Array.from({ length: Math.max(1, Math.floor(pool.size / 3)) }, (_, i) => i + 1);
        let candidates = await Promise.all(refineTasks(prep, s1, 3).map(async (args) => {
          const tries = await Promise.all(seeds.map((seed) =>
            pool.run('refine', { ...args, seed }).then((r) => { tick(); return r; })));
          return tries.sort((x, y) => x.d - y.d)[0];
        }));
        if (run.cancelled) return;
        pool.close();
        a.run = null;
        candidates = rankCandidates(prep, candidates);
        leEl('audioProgress').hidden = true;
        status.textContent = `${read}. Three candidates, nearest first: ▶ hears one against the recording, the keys play the one chosen` +
          (prep.noisy ? ' — c4 as found, each at its own :key.' : '.') + ' dB is how far its spectrum lies from the recording; the ear decides.';
        const pick = (c, r) => {
          a.chosen = c;
          for (const x of rows.querySelectorAll('.fmv-row')) x.classList.toggle('chosen', x === r);
          _fmVoiceAudition = { name: `candidate alg ${c.patch.alg}`, regs: patchToRegs(c.patch, prep.noisy ? c.note.midi : undefined) };
          updateKeyboardUiState();
          leEl('audioInsert').disabled = false;
        };
        candidates.forEach((c, i) => {
          const sound = renderModel(c.patch, c.note.midi, c.note.cents, dur, dur);
          const r = row(`${i + 1} · alg ${c.patch.alg} · fb ${c.patch.fb} · ${c.d.toFixed(1)} dB`, () => { pick(c, r); fmVoicePlay(sound, FM_MODEL_RATE, rms); });
          r.classList.add('fmv-candidate');
          r.onclick = () => pick(c, r);
          if (i === 0) pick(c, r);
        });
      } catch (e) {
        if (run.cancelled) return;
        pool.close();
        a.run = null;
        leEl('audioProgress').hidden = true;
        status.textContent = `Cannot find a voice: ${e?.message || e}`;
      }
    };

    window.insertAudioSession = () => {
      const a = _audio;
      if (!a) return;
      if (a.kind === 'formants') {
        if (a.timer) refreshAudio(a);
        if (!a.result?.longest) return;
        const { source, warnings } = a.result;
        closeAudioSession();
        insertImportedInstruments(source, warnings, `Resynthesized ${a.name}`, { tag: 'Resynthesis' });
      } else {
        const c = a.chosen;
        if (!c) return;
        // a noise's voice keeps the note it was found at as :key, whichever search found it
        const def = patchToDef(c.patch, a.name, c.note, a.name, a.prep.noisy);
        closeAudioSession();
        insertImportedInstruments(def, [], `FM voice from ${a.name}: alg ${c.patch.alg}`, { tag: 'FM Voice' });
      }
    };

    audioTool.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAudioSession(); }
      else if (e.target.classList.contains('rack-title') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); e.target.click();
      }
    });
    // Mobile headings live outside the rack's delegated click listener.
    audioTool.querySelector('.rack-title').addEventListener('click', (e) => {
      if (!toolMedia.matches || e.target.closest('.tool-close')) return;
      audioTool.classList.toggle('collapsed');
      e.currentTarget.setAttribute('aria-expanded', String(!audioTool.classList.contains('collapsed')));
    });

    // ---- Edit > Tap Tempo (src/import/import-timing.js) ----
    // A VGM's or NSF's score is written from its file again on the beat tapped
    // here, the song held in memory as long as the score it was imported into
    // is the one open. Each change is one edit of the whole score.
    const timingTool = leEl('timingTool');
    let _timingSong = null; // {parsed, a, options, name}
    let _it = null;         // the panel: {lists, onsets, first, beat, origin, zero, taps, …}
    // A new document: the panel stays open, as the other tools do, its controls
    // off on a score that has no song behind it.
    function setImportTimingSong(song) {
      itStop();
      _timingSong = song;
    }
    function itControls(on) {
      for (const el of leEl('timingBody').querySelectorAll('button, input, select')) el.disabled = !on;
      leEl('itLast').disabled = leEl('itReset').disabled = true;
    }
    const itStatus = (text) => { leEl('itStatus').textContent = text; };
    const itKey = (song) => `${song.name}/${song.parsed.totalSamples}`; // (names repeat from game to game)
    const itShuffle = () => shuffleOfText(leEl('itShuffle').value);
    const itTiming = () => ({ beat: _it.beat, origin: _it.origin, grid: Number(leEl('itGrid').value), snap: Number(leEl('itSnap').value),
      bar: Number(leEl('itBar').value), shuffle: itShuffle(), gate: Math.max(0, Math.round(Number(leEl('itGate').value)) || 0) });
    function itForm(t) {
      _it.beat = t.beat;
      _it.origin = t.origin;
      leEl('itGrid').value = String(t.grid);
      leEl('itSnap').value = String(t.snap);
      leEl('itBar').value = String(t.bar);
      leEl('itShuffle').value = shuffleText(t.shuffle);
      leEl('itGate').value = String(t.gate);
    }
    const itBpmText = () => { leEl('itBpm').value = _it.beat ? String(+((60 * RATE) / _it.beat).toFixed(3)) : ''; };
    function itReport(extra = '') {
      if (!_it.beat) { itStatus(extra || 'Play the song, then tap at least 4 beats.'); return; }
      const c = beatClock(itTiming(), _it.first);
      const grid = _it.onsets.filter((t) => c.tickOf(t) % c.grid === 0).length;
      const parts = [`${c.bpm} BPM`, `${Math.round((grid * 100) / Math.max(1, _it.onsets.length))}% of the notes on the grid`];
      if (extra) parts.push(extra);
      itStatus(parts.join(' · '));
    }
    // Where the song is as heard, in the file's samples.
    function itHeardAt() {
      if (!player?.isPlaying?.() || !player.trackTickAt) return null; // (the A/B reference has no clock to read)
      const at = player.trackTickAt(0, audioCtx.currentTime - (audioCtx.outputLatency || 0));
      return at ? at.tick * player.secsPerTick() * RATE + _it.zero : null;
    }
    // One write at a time: what is asked meanwhile is written next, the song
    // going on from where it was once the last is built.
    async function itApply(timing) {
      const it = _it, song = _timingSong;
      clearTimeout(it.timer);
      it.want = { timing };
      if (it.writing) return;
      it.writing = true;
      const heard = itHeardAt();
      if (heard != null) stopPlayback({ quiet: true });
      let built = null;
      try {
        while (it.want && _it === it) {
          const { timing } = it.want;
          it.want = null;
          const written = vgmToMmlisp(song.parsed, timing ? { ...song.options, timing } : song.options, song.a);
          // A song read onto another machine is converted again (songOnto).
          const { source, pcm } = song.onto
            ? await songOnto(written, { own: song.a.target, target: song.onto.target, fileName: song.name, rows: song.onto.rows })
            : written;
          if (_it !== it) break; // another document came in meanwhile
          it.zero = timing ? beatClock(timing, it.first).zero : 0;
          it.written = source;
          editorView.dispatch({ changes: { from: 0, to: editorView.state.doc.length, insert: source }, userEvent: 'input.timing' });
          if (pcm) { _mucomPcm = pcm; _pcmSampleCache.set(pcm.wavFile, { data: pcm.mono, sampleRate: pcm.rate }); }
          leEl('itReset').disabled = !timing;
          if (timing) itRemember(song, timingLine(timing, beatClock(timing, it.first).bpm));
          built = await refreshImportsAndCompile();
        }
      } catch (e) {
        itStatus(`Cannot write the score: ${e?.message || e}`);
        log(`Tap Tempo: ${e?.message || e}`, 'err');
        return;
      } finally {
        it.writing = false;
      }
      // (On the score just built: Play would compile it once more.)
      if (heard != null && _timingSong === song) onPlay(null, { fromSec: Math.max(0, (heard - it.zero) / RATE), prepared: built?.ok ? { ir: _lastGoodIR, ok: true } : null });
    }
    // The songs' last settings, the latest fifty of them.
    function itRemember(song, line) {
      const kept = Object.entries(loadPref('importTiming', {})).filter(([k]) => k !== itKey(song)).slice(-49);
      savePref('importTiming', Object.fromEntries([...kept, [itKey(song), line]]));
    }
    // What the score says now, after an undo or an edit of its comment.
    function itSync() {
      const doc = editorView.state.doc.toString();
      if (!_it || doc === _it.written) return;
      _it.written = doc;
      const t = timingOfLine(doc);
      if (t) itForm(t);
      else _it.beat = _it.origin = null;
      _it.zero = t ? beatClock(t, _it.first).zero : 0;
      leEl('itReset').disabled = !t;
      itBpmText();
      itReport();
    }
    function itChanged() {
      if (!_it?.beat) return;
      clearTimeout(_it.timer);
      _it.timer = setTimeout(() => itApply(itTiming()), 250);
      itReport();
    }
    // The taps, once they stop: the beat they keep, held to the onsets.
    function itFit() {
      const taps = _it.taps;
      _it.taps = [];
      if (taps.length < 4) { itReport(`${taps.length} taps — at least 4 beats`); return; }
      const tapped = tapBeat(taps);
      const f = fitBeat(_it.lists, tapped, { mid: taps[taps.length >> 1] });
      _it.beat = f.beat;
      _it.origin = f.origin;
      itBpmText();
      if (itShuffle() == null) leEl('itShuffle').value = shuffleText(shuffleOf(_it.onsets, itTiming(), _it.first));
      itApply(itTiming());
      itReport(f.kept ? 'as tapped — the notes show no clear beat there'
        : f.held >= (_timingSong.parsed.totalSamples / RATE) * 0.9 ? 'held to the notes' : `held to the notes for ${Math.round(f.held)} s`);
    }
    function tapImportTiming() {
      if (!_it) return;
      itSync();
      const t = itHeardAt();
      if (t == null) { itStatus('Play the song, then tap at least 4 beats.'); return; }
      // Round a loop the beats start over; a run ends when they stop, long
      // enough after the last to let a slow beat, and a missed tap, through.
      const last = _it.taps[_it.taps.length - 1];
      if (last != null && t <= last) _it.taps = [];
      _it.taps.push(t);
      clearTimeout(_it.tapTimer);
      _it.tapTimer = setTimeout(itFit, Math.max(1500, last != null && t > last ? ((t - last) / RATE) * 2500 : 0));
      itStatus(`${_it.taps.length} tap${_it.taps.length === 1 ? '' : 's'}…`);
    }
    window.scaleImportTiming = (k) => { if (_it?.beat) { _it.beat /= k; itBpmText(); itChanged(); } };
    window.moveImportTiming = (beats, frames) => {
      if (!_it?.beat) return;
      _it.origin += beats * _it.beat + (frames * RATE) / 60;
      itChanged();
    };
    window.lastImportTiming = () => {
      if (!_it?.last) return;
      itForm(_it.last);
      itBpmText();
      itApply(_it.last);
      itReport();
    };
    window.resetImportTiming = () => {
      if (!_it) return;
      clearTimeout(_it.timer);
      _it.beat = _it.origin = null;
      itBpmText();
      itApply(null);
      itReport();
    };
    // The click: on the score's beats, so it says what the score now is.
    function itClickTick() {
      if (!_it || !leEl('itClick').checked || !_it.beat || !player?.isPlaying?.() || !player.trackTickAt) return;
      const now = audioCtx.currentTime;
      const at = player.trackTickAt(0, now);
      if (!at) return;
      // (The score's ticks are the shuffle's, warped: the beat is where it plays.)
      const t = itTiming(), { warp, unwarp } = warpOf(t.shuffle, t.grid);
      const beat = Math.ceil(unwarp(at.tick) / PPQN);
      const when = now + (warp(beat * PPQN) - at.tick) * player.secsPerTick();
      if (when - now > 0.1 || when < _it.clickAt + 0.05) return;
      _it.clickAt = when;
      const bar = Number(leEl('itBar').value);
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.frequency.value = bar && beat % bar === 0 ? 1600 : 1000;
      gain.gain.setValueAtTime(0.2, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.03);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(when);
      osc.stop(when + 0.03);
    }
    function itStart() {
      itControls(!!_timingSong);
      if (!_timingSong) {
        leEl('itBpm').value = '';
        itStatus('Import a VGM or NSF to set its timing.');
        return;
      }
      const lists = vgmOnsetLists(_timingSong.parsed), onsets = vgmOnsets(_timingSong.parsed);
      _it = { lists, onsets, first: onsets[0] ?? 0, beat: null, origin: null, zero: 0, taps: [], timer: 0, tapTimer: 0, clickAt: 0,
        clock: setInterval(itClickTick, 25) };
      // A shuffle and a gate are one song's; the grid, snap and bars go on.
      leEl('itShuffle').value = 'none';
      leEl('itGate').value = '0';
      // The score says what it was set to; a song set before offers its last settings.
      _it.written = '';
      itSync();
      _it.last = timingOfLine(loadPref('importTiming', {})[itKey(_timingSong)] ?? '');
      leEl('itLast').disabled = !_it.last;
      itBpmText();
      itReport();
    }
    function itStop() {
      if (!_it) return;
      clearTimeout(_it.timer);
      clearTimeout(_it.tapTimer);
      clearInterval(_it.clock);
      _it = null;
    }
    window.openImportTiming = () => {
      if (!timingTool.hidden) return;
      leEl('logicalModal').append(timingTool);
      setTemporaryToolVisible(timingTool, true);
      savePref('tapTempo', 'on');
      itStart();
      (_timingSong ? leEl('itTap') : timingTool.querySelector('.rack-title')).focus({ preventScroll: true });
    };
    window.closeImportTiming = () => {
      if (timingTool.hidden) return;
      itStop();
      setTemporaryToolVisible(timingTool, false);
      savePref('tapTempo', 'off');
      editorView.focus();
    };
    window.toggleImportTiming = () => timingTool.hidden ? openImportTiming() : closeImportTiming();
    const itTapKey = (e) => {
      if (e.repeat || (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'pointerdown') e.currentTarget.focus({ preventScroll: true });
      tapImportTiming();
    };
    leEl('itTap').addEventListener('pointerdown', itTapKey);
    leEl('itTap').addEventListener('keydown', itTapKey);
    for (const id of ['itGrid', 'itSnap', 'itBar', 'itShuffle', 'itGate']) leEl(id).addEventListener('change', itChanged);
    leEl('itBpm').addEventListener('change', () => {
      const bpm = Number(leEl('itBpm').value);
      if (!_it || !(bpm >= 20 && bpm <= 400)) { if (_it) itBpmText(); return; }
      _it.beat = (60 * RATE) / bpm;
      _it.origin ??= _it.first;
      itChanged();
    });
    timingTool.addEventListener('pointerdown', itSync, true);
    timingTool.addEventListener('focusin', itSync); // (Tab in after an undo)
    timingTool.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeImportTiming(); }
      else if (e.target.classList.contains('rack-title') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); e.target.click();
      }
    });
    timingTool.querySelector('.rack-title').addEventListener('click', (e) => {
      if (!toolMedia.matches || e.target.closest('.tool-close')) return;
      const title = e.currentTarget;
      timingTool.classList.toggle('collapsed');
      title.setAttribute('aria-expanded', String(!timingTool.classList.contains('collapsed')));
    });

    window.undoAction = () => { undo(editorView); editorView.focus(); };
    window.redoAction = () => { redo(editorView); editorView.focus(); };
    // The panel takes the focus itself, so these do not steal it back.
    window.findReplaceAction = () => { openSearchPanel(editorView); };
    window.selectNextOccurrenceAction = () => { selectNextOccurrence(editorView); editorView.focus(); };
    window.selectAllOccurrencesAction = () => { selectSelectionMatches(editorView); editorView.focus(); };
    // A touch screen has no modifier to add a cursor with: these are its way,
    // as VS Code's Selection menu is on a tablet.
    window.addCursorAboveAction = () => { addCursorVertically(editorView, false); editorView.focus(); };
    window.addCursorBelowAction = () => { addCursorVertically(editorView, true); editorView.focus(); };
    window.importInstrumentsMenu = importInstrumentsMenu;
    window.exportMucomPcmWav = exportMucomPcmWav;

    function formatShortcutLabel(key) {
      const isMac = navigator.platform.toUpperCase().includes('MAC');
      if (key === 'Mod-o') return isMac ? '⌘O' : 'Ctrl+O';
      if (key === 'Mod-s') return isMac ? '⌘S' : 'Ctrl+S';
      if (key === 'Mod-Shift-s') return isMac ? '⌘⇧S' : 'Ctrl+Shift+S';
      if (key === 'Mod-Shift-f') return isMac ? '⌘⇧F' : 'Ctrl+Shift+F';
      if (key === 'Mod-/') return isMac ? '⌘/' : 'Ctrl+/';
      if (key === 'Mod-b') return isMac ? '⌘B' : 'Ctrl+B';
      if (key === 'Mod-k') return isMac ? '⌘K' : 'Ctrl+K';
      if (key === 'Mod-j') return isMac ? '⌘J' : 'Ctrl+J';
      if (key === 'Mod-Alt-]') return isMac ? '⌘⌥]' : 'Ctrl+Alt+]';
      if (key === 'Mod-f') return isMac ? '⌘F' : 'Ctrl+F';
      if (key === 'Mod-d') return isMac ? '⌘D' : 'Ctrl+D';
      if (key === 'Mod-Shift-l') return isMac ? '⌘⇧L' : 'Ctrl+Shift+L';
      if (key === 'Mod-Alt-ArrowUp') return isMac ? '⌘⌥↑' : 'Ctrl+Alt+Up';
      if (key === 'Mod-Alt-ArrowDown') return isMac ? '⌘⌥↓' : 'Ctrl+Alt+Down';
      if (key === 'Mod-z') return isMac ? '⌘Z' : 'Ctrl+Z';
      if (key === 'Mod-Shift-z') return isMac ? '⌘⇧Z' : 'Ctrl+Shift+Z';
      return key;
    }

    function initShortcutLabels() {
      const shortcutLabels = [
        ['undoShortcut', 'Mod-z'],
        ['redoShortcut', 'Mod-Shift-z'],
        ['openFileShortcut', 'Mod-o'],
        ['saveFileShortcut', 'Mod-s'],
        ['saveFileAsShortcut', 'Mod-Shift-s'],
        ['formatSourceShortcut', 'Mod-Shift-f'],
        ['toggleCommentShortcut', 'Mod-/'],
        ['closeBracketsShortcut', 'Mod-Alt-]'],
        ['findShortcut', 'Mod-f'],
        ['selectNextOccurrenceShortcut', 'Mod-d'],
        ['selectAllOccurrencesShortcut', 'Mod-Shift-l'],
        ['addCursorAboveShortcut', 'Mod-Alt-ArrowUp'],
        ['addCursorBelowShortcut', 'Mod-Alt-ArrowDown'],
        ['buildShortcut', 'Mod-b'],
        ['libraryShortcut', 'Mod-k'],
        ['paramsShortcut', 'Mod-j'],
      ];
      for (const [id, key] of shortcutLabels) {
        const el = document.getElementById(id);
        if (el) el.textContent = formatShortcutLabel(key);
      }
    }

    const editorExtensions = [
      editorTheme,
      syntaxHighlighting(mmlispHighlight),
      mmlispMode,
      playheadField,
      playheadLayer,
      logicalField,
      followPlayhead,
      // The piano roll follows the cursor: its focus and the notes written there.
      EditorView.updateListener.of((u) => {
        if ((u.selectionSet || u.docChanged) && _vizRoll) rollFollowCursor(u.state);
      }),
      // What a running compile will be placed through (refreshImportsAndCompile).
      EditorView.updateListener.of((u) => {
        if (_compileRec && u.docChanged)
          _compileRec.changes = _compileRec.changes ? _compileRec.changes.compose(u.changes) : u.changes;
      }),
      buildFlashLayer,
      bracketField,
      bracketLayer,
      hoverField,
      barField,
      EditorView.domEventHandlers(valueEditHandlers),
      // A tap on a line number plays from that line's first note — chased, so
      // it sounds as the song reaches it; a line with no note does nothing.
      lineNumbers({
        domEventHandlers: {
          click(view, block) {
            playFromLineNumber(view.state.doc.lineAt(block.from).number);
            return true;
          },
        },
      }),
      codeFolding({
        preparePlaceholder: (state, range) => summarizeFoldHead(state, range),
        placeholderDOM: (_view, onclick, summary) => {
          const span = document.createElement('span');
          span.className = 'cm-foldPlaceholder';
          span.textContent = String(summary || '...');
          span.title = 'Click to unfold';
          span.setAttribute('aria-label', 'Folded code: click to unfold');
          span.onclick = onclick;
          return span;
        },
      }),
      foldGutter(),
      EditorView.lineWrapping,
      abHistory.of(history()),
      // Multiple cursors: Cmd/Ctrl+D grows a selection match by match, the
      // panel's "all" button puts a cursor on every match, and
      // Cmd/Ctrl+Alt+Arrow stacks them by line — one edit, typed once, in every
      // place. A native browser selection can only paint one range, so
      // drawSelection() takes the selection and caret over (it hides the native
      // caret itself, at the highest precedence).
      EditorState.allowMultipleSelections.of(true),
      drawSelection(),
      // Alt-click (VS Code's gesture) and Cmd/Ctrl-click (CodeMirror's own)
      // both add a cursor. Alt is shared with the value scrub: over a value
      // token the pointer handler claims the press and decides on pointerup —
      // moved = scrub, not moved = cursor (see valueEditHandlers). No
      // rectangularSelection()/crosshairCursor() for the same reason: Alt-drag
      // is that scrub, worth more here than a column select.
      EditorView.clickAddsSelectionRange.of((e) => e.altKey ||
        (navigator.platform.toUpperCase().includes('MAC') ? e.metaKey : e.ctrlKey)),
      // Find / replace. The panel sits at the bottom: the editor's top-right
      // corner is the unmatched-bracket badge. `literal` keeps a typed `\n` two
      // characters — in a score, a backslash is text, not an escape.
      search({ literal: true }),
      // Tint the other occurrences of whatever is selected, so what Cmd/Ctrl+D
      // would take next is visible before pressing it.
      highlightSelectionMatches(),
      indentUnit.of('  '),
      mmlispIndent,
      mmlispParenFold,
      // Cap rendered completion options. The full form/track list is ~69 items;
      // rendering them all makes CodeMirror measure each option's geometry, and
      // on this wrapped, large editor every measurement forces a full layout
      // reflow — so opening the popup with `(` cost ~480ms of getBoundingClientRect
      // (spamming `(` while playing then starved the audio pump). Rendering a
      // small window (the list stays complete and scrollable) drops that ~6×.
      autocompletion({ override: [mmlispCompletions], maxRenderedOptions: 12 }),
      referenceHover,
      closeReferenceOnMove,
      // Tooltips (the reference card, the completion list) fit inside the
      // editor: measured against the window, a card over the first lines
      // went up under the menu bar instead of below its word.
      tooltips({ tooltipSpace: (view) => view.dom.getBoundingClientRect() }),
      // Auto-close ( [ ", type over the closer, delete the pair on Backspace,
      // and wrap the selection when a bracket is typed with text selected.
      closeBrackets(),
      keymap.of([
        ...closeBracketsKeymap,
        indentWithTab,
        { key: 'Enter', run: insertNewlineAndIndent },
        ...foldKeymap,
        ...historyKeymap,
        // Find (Mod-f), next/previous (F3, Mod-g), select next occurrence
        // (Mod-d), select all occurrences (Mod-Shift-l), go to line (Mod-Alt-g),
        // and Escape closing the panel.
        ...searchKeymap,
        { key: 'Mod-/', run: toggleLineComment },
        { key: 'Mod-Shift-f', run: formatDocument },
        // Structure: grow/shrink the selection by form, and close what is open.
        { key: 'Alt-ArrowUp', run: expandSelection },
        { key: 'Alt-ArrowDown', run: shrinkSelection },
        { key: 'Mod-Alt-]', run: closeOpenBrackets },
        // Multi-cursor by line, and Escape back to one. searchKeymap's Escape
        // runs first and closes the panel if it is open; this only fires once
        // there is nothing left to close.
        { key: 'Mod-Alt-ArrowUp', run: (view) => addCursorVertically(view, false) },
        { key: 'Mod-Alt-ArrowDown', run: (view) => addCursorVertically(view, true) },
        { key: 'Escape', run: simplifySelection },
        // Nudge the value under the cursor. `.`/`,` are the > / < keys, so the
        // direction matches MML's > (up) / < (down); Alt makes a coarse step.
        // Never binds an arrow, so caret movement / selection stay untouched.
        { key: 'Mod-Shift-.', run: () => nudgeAtCursor(1, false) },
        { key: 'Mod-Shift-,', run: () => nudgeAtCursor(-1, false) },
        { key: 'Mod-Alt-Shift-.', run: () => nudgeAtCursor(1, true) },
        { key: 'Mod-Alt-Shift-,', run: () => nudgeAtCursor(-1, true) },
        // Caret movement, selection extension and deletion, last so every
        // binding above wins. Left to the browser, an arrow key moves the one
        // native caret and collapses multiple cursors back to one.
        ...standardKeymap,
      ]),
      EditorView.updateListener.of((update) => {
        // Playback compilation is manual (Build / Cmd-Ctrl+B). An open
        // Logical Editor separately analyses source without applying/playing it.
        if (update.docChanged || update.selectionSet) scheduleLogicalRefresh(update.docChanged ? 150 : 0);
        if (update.docChanged) _lastHover.pos = -2; // stale after an edit
        if (update.docChanged) syncBracketStatus();
        if (update.docChanged) { scheduleDraftSave(); markDocDirty(); }
        if (update.docChanged && _lesson) scheduleLessonCheck();
        // Typing waits for a pause (scheduleParamSync); an edit made for the
        // panel (a slider, the vector editor), an undo, a load syncs at once.
        const typed = update.transactions.some((tr) => tr.isUserEvent('input') || tr.isUserEvent('delete'));
        if (update.docChanged && typed) scheduleParamSync();
        else if (update.docChanged || update.selectionSet) syncParamUI({ repaint: false });
        auditionOnSelect(update);
      }),
    ];

    // Typing's panel sync waits for a pause: it finds the cursor's def,
    // vector and sample in a fresh parse of the whole score, which on a long
    // one is the bulk of a keystroke. Whatever acts on the panel's subject — a
    // press, a wheel, a key that is not typing, a MIDI note or CC — runs it
    // first, so no control writes through a def's offsets from before the
    // edit.
    const PARAM_SYNC_IDLE_MS = 120;
    let _paramSyncTimer = 0;
    function scheduleParamSync() {
      clearTimeout(_paramSyncTimer);
      _paramSyncTimer = setTimeout(() => syncParamUI({ repaint: false }), PARAM_SYNC_IDLE_MS);
    }
    function flushParamSync() {
      if (_paramSyncTimer) syncParamUI({ repaint: false });
    }
    document.addEventListener('pointerdown', flushParamSync, true);
    document.addEventListener('wheel', flushParamSync, { capture: true, passive: true });
    document.addEventListener('keydown', (e) => {
      const typing = editorView.dom.contains(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (!typing) flushParamSync();
    }, true);

    const editorView = new EditorView({
      state: EditorState.create({
        doc: '(loading…)',
        extensions: editorExtensions,
      }),
      parent: document.getElementById('editorWrap'),
    });

    syncBracketStatus();
    initShortcutLabels();
    // Capture, ahead of the completion keymap: marks a ↑ / ↓ as the user's.
    editorView.dom.addEventListener('keydown', noteCompletionNavKey, true);
    watchSoftKeyboard();

    // The on-screen keyboard covers the page, and iOS pans the view up to
    // clear the cursor, taking the menu bar off the top. While the keyboard
    // is up the app is pinned to the part of the screen it leaves (the visual
    // viewport): the menu bar stays on top, the editor ends at the keyboard,
    // and the console steps aside.
    //
    // The keyboard opening shows in the visual viewport on both devices: it
    // falls well short of the full height of the screen at this width (the
    // tallest seen, and in a home-screen app never less than the screen's own
    // size, so a rotation with the keyboard up does not take the short view
    // for the full one). Closing differs. An iPhone reports the visual
    // viewport growing back. An iPad (iPadOS 17, home-screen app) sends no
    // event and leaves the visual viewport's numbers stale; what moves there
    // is innerHeight, which dips while the keyboard is up (by however far iOS
    // scrolled the page for it) and comes back to full once it closes — not
    // always, so this is the best sign found, not a sure one. With no event
    // to wait for, the numbers are polled while the keyboard is up and for a
    // moment after focus or a rotation.
    function watchSoftKeyboard() {
      const vv = window.visualViewport;
      if (!vv || navigator.maxTouchPoints === 0) return;
      const root = document.documentElement;
      const fullAt = new Map();
      // stale: released on the iPad's sign while its visual viewport still
      // describes the keyboard; until a field is touched or focused again
      // (the only way its keyboard comes back) that is not a keyboard.
      let up = false, innerDipped = false, stale = false, pollUntil = 0, poll = 0, upWidth = 0;
      // Only a home-screen app fills the screen; in a browser tab its bars
      // make the screen's size no guide to the page's.
      const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
      const innerAt = new Map(); // the tallest innerHeight seen at each width
      const fullHeight = () => {
        innerAt.set(innerWidth, Math.max(innerAt.get(innerWidth) ?? 0, innerHeight));
        const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
        const screenH = !standalone ? 0 : innerWidth >= long - 1 ? short : innerWidth >= short - 1 ? long : 0;
        const full = Math.max(fullAt.get(innerWidth) ?? 0, innerHeight, screenH - 60);
        fullAt.set(innerWidth, full);
        return full;
      };
      const check = () => {
        const zoomed = Math.abs(vv.scale - 1) > 0.01;
        const full = fullHeight();
        const vvShort = full - vv.height * vv.scale > 120;
        let kb;
        // A dip counts at the width it was seen at: after a rotation the
        // tallest innerHeight there may not be known yet.
        if (innerWidth !== upWidth) { upWidth = innerWidth; innerDipped = false; }
        if (!up) {
          kb = vvShort && !stale;
        } else if (innerAt.get(innerWidth) - innerHeight > 2) { // seen dipping by 8 to 168
          innerDipped = true;
          kb = true;
        } else {
          // innerHeight back to full after dipping: the iPad has closed its
          // keyboard, whatever the stale visual viewport still says.
          kb = !innerDipped && vvShort;
        }
        if (kb) {
          if (!up) {
            up = true;
            innerDipped = false;
            // Keep polling for as long as the keyboard is up: an iPad's close
            // comes with no event.
            if (!poll) poll = setInterval(check, 250);
            // The editor just got shorter: bring the cursor back into view —
            // when the keyboard is the editor's, not a search or name field's.
            requestAnimationFrame(() => {
              if (editorView.hasFocus) editorView.dispatch({
                effects: EditorView.scrollIntoView(editorView.state.selection.main.head, { y: 'nearest' }),
              });
            });
          }
          root.style.setProperty('--kb-top', `${vv.offsetTop}px`);
          root.style.setProperty('--kb-h', `${vv.height}px`);
        } else if (up) {
          stale = innerDipped;
          up = false;
        }
        // Pinched in, the visual viewport is the zoomed part of the page, not
        // what the keyboard leaves: let the page pan natively until it is back.
        root.classList.toggle('soft-kb', up && !zoomed);
        // With the keyboard down the page has no business being scrolled (html
        // and body are pinned), yet iOS leaves — or re-applies — the scroll it
        // made for the keyboard; drawn in place but hit-tested at the scrolled
        // position, taps then land off their target. Undo it whenever seen.
        if (!up && Math.abs(vv.scale - 1) < 0.01 && Math.round(window.scrollY) !== 0) {
          window.scrollTo(0, 0);
        }
        if (!up && performance.now() > pollUntil) { clearInterval(poll); poll = 0; }
      };
      const wake = () => {
        pollUntil = performance.now() + 2000;
        if (!poll) poll = setInterval(check, 250);
        check();
      };
      window.addEventListener('resize', wake);
      vv.addEventListener('resize', wake);
      vv.addEventListener('scroll', check);
      window.addEventListener('scroll', check);
      const fresh = (e) => {
        const el = e.target instanceof Element ? e.target : null;
        if (el && (el.isContentEditable || el.closest('[contenteditable], textarea, input'))) stale = false;
        wake();
      };
      document.addEventListener('focusin', fresh);
      document.addEventListener('touchend', fresh, { passive: true });
      check();
    }

    // File > Open's picker types; Save As writes only the score's own type.
    const MMLISP_FILE_TYPE = { description: 'MMLisp source', accept: { 'text/plain': ['.mmlisp'] } };
    // The picker starts on its first type, so that one is everything Open
    // takes — a downloaded .zip must not come up greyed out.
    const OPEN_TYPES = [
      MMLISP_FILE_TYPE,
      { description: 'Song (opens converted)', accept: { 'application/octet-stream': FILE_KINDS.song.exts } },
      { description: 'What a song takes (mucom88 .dat / .bin, MDX .pdx)', accept: { 'application/octet-stream': SONG_WITH_EXTS } },
      { description: 'Archive (opens as a folder)', accept: { 'application/zip': ['.zip'], 'application/x-lzh-compressed': ['.lzh', '.lha'] } },
      { description: 'MMLisp binary', accept: { 'application/octet-stream': FILE_KINDS.mmb.exts } },
    ];
    const SOURCE_FILE_TYPES = [
      { description: 'Everything Open takes', accept: OPEN_TYPES.reduce((all, t) => {
        for (const [mime, exts] of Object.entries(t.accept)) all[mime] = [...(all[mime] ?? []), ...exts];
        return all;
      }, {}) },
      ...OPEN_TYPES,
    ];

    // Bumped by each new document: a compile's result for the score it
    // replaced is dropped (refreshImportsAndCompile).
    let _docEpoch = 0;
    // `timingSong`: the file a song's score was written from (Tap Tempo).
    function setEditorDoc(text, timingSong = null) {
      // A score opened from anywhere but the lesson ends it: that score is
      // the one being worked on now, not the one the lesson set aside.
      if (_lesson) dropLesson();
      setImportTimingSong(timingSong);
      // A fresh state, so that undo history does not include the file load.
      putEditorState(newEditorState(text));
      markDocSaved(); // as it came: nothing of the user's in it yet
      scheduleDraftSave();
    }
    const newEditorState = (text) => EditorState.create({ doc: text, extensions: editorExtensions });
    // The editor's document replaced by `state` (a new one, or one kept with
    // its undo history: A/B, a lesson's working copies), and what hangs on
    // the document told.
    function putEditorState(state) {
      resetABCompare();
      _docEpoch++; // a compile still running is of the score this one replaces
      editorView.setState(state);
      // The scroller is the view's, not the state's: a new document shows
      // its top, one kept (A/B, a lesson's copy) its cursor.
      editorView.scrollDOM.scrollTop = 0;
      editorView.scrollDOM.scrollLeft = 0;
      const head = state.selection.main.head;
      if (head > 0) editorView.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) });
      if (!timingTool.hidden) itStart();
      logicalNewScore();
      syncBracketStatus(); // setState fires no doc-change update
      // Likewise the FM panel's def-at-cursor is this document's, not the last
      // one's — after the current task, since at startup the panel's state is
      // declared further down the script.
      queueMicrotask(syncParamUI);
      hideSharedPlay(); // a shared score's prompt belongs to that score alone
    }

    // The score being edited, kept in this browser so it outlives the page:
    // a phone drops a background tab, an installed app is relaunched, and iOS
    // has no way to save to a file at all. Written shortly after each edit and
    // whenever the page is hidden; read back at startup (unless a share link
    // brings its own score). Its file name comes back with it, not its file
    // handle, so Save after a reload asks where — and so does the name it
    // compiles under, which for a score from the Library is its path there:
    // its imports and samples resolve against that folder.
    const DRAFT_KEY = 'mmlisp.draft';
    // Tools > Guide (renderLessons): lessons.json once read, the steps done,
    // and the lesson open (its session). `var`: the draft, the editor's load
    // and the panel read them from the first document on.
    var _lessons = null, _lessonProgress = loadLessonProgress(), _lesson = null;
    let _draftTimer = null;
    function scheduleDraftSave() {
      clearTimeout(_draftTimer);
      _draftTimer = setTimeout(saveDraft, 500);
    }
    // The files a shared score came with ride beside the draft, in IndexedDB
    // (recent-files.js): written when they change, forgotten when the score
    // that had them is replaced.
    let _draftBundle = null;
    function saveDraft() {
      clearTimeout(_draftTimer);
      _draftTimer = null;
      if (currentIrURL) return; // a binary .mmb: the editor holds only a placeholder
      if (_lesson) return; // a lesson's working copy: the draft stays the score that waits
      const bundle = _sourceDir?.bundle ?? null;
      if (bundle !== _draftBundle) {
        _draftBundle = bundle;
        saveDraftFiles(bundle);
      }
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
          src: editorView.state.doc.toString(),
          name: _sourceFileName,
          path: _lastFileName,
          dirty: _docDirty,
          files: bundle?.length ?? 0, // matched on restore: the bytes land in IndexedDB after this
        }));
      } catch (_) { /* storage off or full: the page still works, unsaved */ }
    }
    function loadDraft() {
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        return typeof d?.src === 'string' ? d : null;
      } catch (_) { return null; }
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && _draftTimer != null) saveDraft();
    });
    window.addEventListener('pagehide', () => { if (_draftTimer != null) saveDraft(); });

    // A position from an imported file (a preset's macro, a def written
    // there) is a place in that file, not in the score: nothing to outline.
    // The player calls these once per event; a frame's worth goes to the
    // editor as one transaction, in order (a sequence's show/hide is a count).
    // A hidden tab runs no frames but still fires the timers: past a cap the
    // queue goes out at once.
    let _playheadFx = [];
    let _playheadFxRaf = 0;
    function queuePlayheadFx(effect) {
      _playheadFx.push(effect);
      if (_playheadFx.length >= 256) flushPlayheadFx();
      else _playheadFxRaf ||= requestAnimationFrame(flushPlayheadFx);
    }
    function flushPlayheadFx() {
      if (_playheadFxRaf) cancelAnimationFrame(_playheadFxRaf);
      _playheadFxRaf = 0;
      if (!_playheadFx.length) return;
      const effects = _playheadFx;
      _playheadFx = [];
      editorView.dispatch({ effects });
    }
    function dropPlayheadFx() {
      if (_playheadFxRaf) cancelAnimationFrame(_playheadFxRaf);
      _playheadFxRaf = 0;
      _playheadFx = [];
    }

    function highlightTrackLine(trackIdx, src) {
      queuePlayheadFx(setTrackLine.of({ trackIdx, src: src?.file ? null : src }));
    }

    function highlightSeq(show, src) {
      if (src?.file) return;
      queuePlayheadFx(setSeq.of({ show, src }));
    }

    // -----------------------------------------------------------------------
    // Manual compile (Tools > Build / Cmd-Ctrl+B)
    // -----------------------------------------------------------------------
    let _lastGoodIR = null;     // last successfully compiled IR object
    let _lastGoodSrc = null;    // the source text _lastGoodIR was compiled from
    const _irSource = new WeakMap(); // a compiled IR → what it was compiled from, { src, name, imports } (the MIDI output's plan)
    let _lastSourceMap = null;  // source map from last compile
    let _lastFileName = 'untitled.mmlisp';
    let _sourceHandle = null;
    let _sourceFileName = null;
    let _docDirty = false; // edited since it was opened, converted or saved (FILE's ●)
    // The name Save writes a score under: a converted song's, as .mmlisp.
    const mmlispName = (name) => (name || 'untitled').replace(/\.[^.]*$/, '') + '.mmlisp';
    // Source folder (File > Open Folder…, or an archive opened): the base a
    // score's relative `:file` sample paths resolve against — a folder from
    // src/app/source-folder.js. Deliberately session-scoped — a reload
    // starts clean rather than silently resolving samples against a folder from
    // some earlier sitting; File > Open Recent brings one back on request.
    let _sourceDir = null;
    let _sourceDirFiles = []; // what File > Files in Folder lists: { name, handle, file(), kind }
    let _unsavedSamplePathWarned = false;
    const _pcmSampleCache = new Map();

    function toFetchablePath(path) {
      if (!path) return null;
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(path)) return path;
      if (path.startsWith('/')) return path;
      return '/' + path;
    }

    // Read a sample through the opened source folder. `:file` is relative to the
    // score (language.md §PCM), and a file picked with showOpenFilePicker exposes
    // no parent directory — so a local score's sibling wav is only reachable once
    // the user has opened its folder (File > Open Folder…, for this session;
    // File > Open Recent brings it back). Returns null when there is no folder or no such file, so the
    // caller can fall back to fetch (URL / server-root paths).
    async function sampleBytesFromSourceDir(path) {
      // A lost grant, or no such file: null, and the caller tries fetch.
      if (!_sourceDir || !(await _sourceDir.readable())) return null;
      try {
        return await _sourceDir.read(path);
      } catch (e) {
        log(`${path}: ${e.message}`, 'err'); // in an archive, but damaged
        return null;
      }
    }

    // (import "path") resolution. compileMMLisp is synchronous, so
    // the host reads the imported files' text ahead of it (like PCM samples,
    // resolved outside the pure compiler) into a cached map keyed by the literal
    // path string. refreshImportSources re-walks the current source, following
    // nested imports transitively; the awaited action paths (build/play/export/
    // load) call it before compiling.
    let _importSources = new Map();

    // A file dropped from outside the source folder has no path the compiler can
    // resolve, so its text is held here under the bare name the emitted
    // (import "…") references — the same deal the mucom PCM bank gets from
    // _pcmSampleCache. Consulted last, so a real file on disk always wins once
    // the folder is opened.
    const _droppedImportSources = new Map();

    // The preset sets the app serves, read once (presets/index.json).
    let _servedPresetSets = null;
    function servedPresetSets() {
      _servedPresetSets ??= fetch('presets/index.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => new Set(list))
        .catch(() => new Set());
      return _servedPresetSets;
    }
    // An import the page holds without asking the server: the opened folder's,
    // or a dropped file's.
    async function importTextHeld(path) {
      const bytes = await sampleBytesFromSourceDir(path);
      if (bytes) return new TextDecoder().decode(bytes);
      return _droppedImportSources.get(path) ?? null;
    }

    async function importTextForPath(path) {
      const bytes = await sampleBytesFromSourceDir(path);
      if (bytes) return new TextDecoder().decode(bytes);
      const url = toFetchablePath(path);
      if (url) {
        try {
          const res = await fetch(url);
          if (res.ok) return await res.text();
        } catch {
          /* fall through — the dropped map, then E_IMPORT_NOT_FOUND */
        }
      }
      return _droppedImportSources.get(path) ?? null;
    }

    async function refreshImportSources(src) {
      const epoch = _docEpoch;
      const imports = await readImportSources(src, _lastFileName);
      // The map's identity is what follows it (analysis, completion): a
      // rebuild that read the same files keeps it.
      const same = imports.size === _importSources.size
        && [...imports].every(([path, text]) => _importSources.get(path) === text);
      if (epoch === _docEpoch && !same) {
        _importSources = imports;
        scheduleLogicalRefresh();
      }
      return imports;
    }

    // The imported files' text for `src` compiled as `fileName` — the editor's
    // score, or one the Library plays without opening it.
    async function readImportSources(src, fileName) {
      // A score's name only HAS a folder when it came from the served tree
      // (the Library); a bare file name leaves the spec as written, which is
      // what the opened folder wants. A preset set the app serves
      // (presets/index.json) is asked for at the root straight away unless the
      // score's own folder holds one: a step or a snippet in the served tree
      // has no presets/ beside it, and asking there first only fetches a 404.
      const served = await servedPresetSets();
      return readImportsAsync(src, fileName, (path, root) =>
        path !== root && served.has(root) ? importTextHeld(path) : importTextForPath(path));
    }

    // Resolve the current doc's imports, then compile: refreshImportsAndCompile,
    // with the compile (below). The user-action entry points await it.

    async function decodePcmSample(path) {
      const cached = _pcmSampleCache.get(path);
      if (cached) return cached;
      let encoded = await sampleBytesFromSourceDir(path);
      if (!encoded) {
        const url = toFetchablePath(path);
        if (!url) return null;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        encoded = await res.arrayBuffer();
      }
      // At the file's own rate: :offset / :frames count its frames (wav-decode.js).
      const out = decodeWav(encoded);
      _pcmSampleCache.set(path, out);
      return out;
    }

    // Sample blobs for encodeMmb's SAMPLE_BANK (export-mmb.js §10): each def's
    // decoded mono slice, float, keyed by sample name — the bank applies the
    // def's :fx chain and quantizes. Without this the bank is omitted and the
    // MMLispDRV backend (and any exported .mmb) has nothing to play. The loop
    // points are left to the IR metadata — the compiled truth; baseRate must be
    // supplied, since the exporter would otherwise fall back to 13000 Hz rather
    // than the wav's own rate.
    // encodeMmb's diagnostics (dropped events, missing sample blobs, …), each
    // in its own words.
    function reportMmbDiagnostics(diags) {
      if (!diags?.length) return;
      for (const d of diags) {
        log(`MMB: ${d.message}`, d.severity === 'error' ? 'err' : d.severity === 'warning' ? 'warn' : 'info');
      }
    }

    // The score's played samples as an import hands them over ({ mono,
    // entries }, one buffer): what the General MIDI reading listens to for a
    // drum's role (import-to-midi.js gmReading), so a Convert to Machine… of
    // the score hears them as its import did.
    async function scorePcm(ir) {
      const blobs = await pcmSampleBlobsForMmb(ir);
      if (!blobs) return null;
      const entries = [];
      let frames = 0;
      for (const [name, b] of Object.entries(blobs)) { entries.push({ name, offset: frames, frames: b.data.length, rate: b.baseRate }); frames += b.data.length; }
      const mono = new Float32Array(frames);
      for (const e of entries) mono.set(blobs[e.name].data, e.offset);
      return { mono, entries, rate: entries[0]?.rate };
    }

    async function pcmSampleBlobsForMmb(ir, played) {
      const blobs = {};
      for (const { def, path } of playedSampleFiles(ir, played)) {
        try {
          // The whole file, decoded once per path; a banked def takes its slice.
          const whole = await decodePcmSample(path);
          const blob = whole && sliceSample(whole, def, (message) => log(message, 'err'));
          if (blob) blobs[def.name] = blob;
        } catch (e) {
          // The commonest cause is a relative :file with no folder open — the
          // fetch fallback then 404s against the server root. Say what to do.
          log(
            _sourceDir
              ? `PCM sample "${def.name}" failed to load: ${e.message}`
              : `PCM ${def.name}: ${e.message} — use File > Open Folder… to load samples next to the score`,
            'err',
          );
        }
      }
      return Object.keys(blobs).length > 0 ? blobs : null;
    }

    // The synth the worklet plays on, by target name: resolved once it does
    // (its core may be loading for the first time), or after 5 s regardless —
    // a core that failed has said so in the log, and the score still starts.
    const _machineWaiters = [];
    function setWorkletMachine(name) {
      return new Promise((resolve) => {
        _machineWaiters.push(resolve);
        setTimeout(() => {
          const i = _machineWaiters.indexOf(resolve);
          if (i >= 0) { _machineWaiters.splice(i, 1); resolve(null); }
        }, 5000);
        workletNode.port.postMessage({ type: 'set-machine', name });
      });
    }

    // THE IR PREVIEW PLAYS THE EXPORT'S OWN BANK (docs/driver.md §14.3):
    // the samples are baked here exactly as encodeMmb bakes them for an .mmb,
    // and the worklet runs the driver's voice model and engine on that bank —
    // 8-bit, at the image's rate, with its level rungs and loop rounding. So
    // what the editor plays is what the driver will.
    // `target` is the IRPlayer that plays `ir`: it learns the bank's rate, so
    // its loop lengths round as the driver's do (the Library's preview has its own).
    // It also picks the synth the worklet plays on, the score's machine's.
    // `keep`: a build's under a playing song — the voices keep what the run has
    // set, and the same bank again (its token) leaves them playing as they are.
    async function syncPcmBankToWorklet(ir, target = player, current = () => true, { keep = false } = {}) {
      if (!workletNode || !current()) return;
      const machine = targetProfile(ir?.metadata?.target);
      await setWorkletMachine(machine.name);
      if (!current()) return;
      // The samples baked as the machine's sample part bakes them
      // (sample-bank.js), as the VGM and WAV exports bake them.
      const kind = sampleBankKind(machine);
      const clear = () => {
        target?.setPcmBankRate?.(null);
        workletNode.port.postMessage({ type: 'pcm-set-bank', bank: null, pcmVoices: 0 });
      };
      if (!hasSampleBank(ir, machine)) return clear();
      const blobs = await pcmSampleBlobsForMmb(ir);
      if (!current()) return;
      if (!blobs && kind === 'mmb') return clear();
      // A bake that fails clears the machine's bank as an empty one does, so
      // the last score's samples do not play under this one's names.
      let baked = { bake: null, warnings: [] };
      try {
        if (blobs) baked = bakeSampleBank(ir, blobs, machine);
      } catch (e) {
        log('PCM bank: ' + e.message, 'err');
      }
      for (const w of baked.warnings) log(w, 'warn');
      const { bake } = baked;
      // The X68000's PCM8: the samples the worklet mixes (src/machine/chips/msm6258.js).
      if (kind === 'pcm8') {
        target?.setFrameBank?.(bake);
        workletNode.port.postMessage({ type: 'pcm8-bank', bank: bake });
      // The PC Engine's DDA, the 2A03's DMC: the player writes each note's
      // samples as the chip's own register writes, from the same frames.
      } else if (kind === 'frames') {
        target?.setFrameBank?.(bake);
      // The YM2608's ADPCM-B plays from its own RAM.
      } else if (kind === 'adpcm') {
        target?.setAdpcmBank?.(bake);
        workletNode.port.postMessage({ type: 'adpcm-ram', image: bake?.image ?? null });
        workletNode.port.postMessage({ type: 'rhythm-rom', rom: rhythmRomFor(ir, machine, blobs) });
      // The Mega Drive's soft mix, on the driver's engine.
      } else if (bake) {
        configurePcmRate(target, { bank: bake.bank, pcmVoices: bake.pcmVoices, frameHz: bake.frameHz });
        // Compared here, off the audio thread: the worklet only reads the token.
        const ids = JSON.stringify(bake.entryIds ?? {});
        const was = _pcmBankSent;
        const same = was && was.pcmVoices === bake.pcmVoices && was.frameHz === bake.frameHz && was.ids === ids
          && was.bank.length === bake.bank.length && was.bank.every((b, i) => b === bake.bank[i]);
        if (!same) _pcmBankSent = { bank: bake.bank, pcmVoices: bake.pcmVoices, frameHz: bake.frameHz, ids, token: (was?.token ?? 0) + 1 };
        workletNode.port.postMessage({ type: 'pcm-set-bank', bank: bake.bank, pcmVoices: bake.pcmVoices, frameHz: bake.frameHz, entryIds: bake.entryIds, keep, token: _pcmBankSent.token });
      } else clear();
    }
    let _pcmBankSent = null; // the last bank syncPcmBankToWorklet sent, and its token

    // `name` covers the handle-less case (a drag & drop in a browser without
    // getAsFileSystemHandle): the score keeps its file name, but with no handle
    // Save falls through to Save As rather than overwriting nothing.
    function setSourceContextFromHandle(handle, name = null) {
      _sourceHandle = handle;
      _sourceFileName = handle?.name || name || null;
      currentIrURL = null;
      _lastFileName = _sourceFileName || 'untitled.mmlisp';
      scheduleDraftSave();
      updateDocName();
    }

    // ---- FILE (Global): the score's name, and its place in the folder ----
    // The name is the browser's title too. With a folder open, the name opens
    // File > Files in Folder in place, and ← → go round it.
    function folderIndexOfDoc() {
      return _sourceDirFiles.findIndex((f) => f.name === _sourceFileName);
    }
    let _fileText = 'untitled.mmlisp';
    function updateDocName() {
      const name = _sourceFileName || 'untitled.mmlisp';
      const mark = _docDirty ? ' ●' : '';
      const at = folderIndexOfDoc();
      const dir = at >= 0 ? `${_sourceDir.name} / ` : '';
      // The list and the steps only when they lead somewhere: not for a
      // folder whose one file is the one open.
      const elsewhere = _sourceDirFiles.length > (at >= 0 ? 1 : 0);
      const el = document.getElementById('fileName');
      if (el) {
        _fileText = dir + name + mark;
        el.title = _fileText;
        fitFileText();
        el.disabled = !elsewhere;
      }
      const steps = document.getElementById('fileSteps');
      if (steps) steps.hidden = !elsewhere;
      document.title = `${name}${mark} — MMLisp`;
    }
    // Too long for the line, the name loses its middle: as much of its start
    // as of its end stays — the folder's name, and where the names in a folder
    // differ (…bos010.muc, …bos011.muc). Measured, as CSS cuts only at the end;
    // again whenever the line's width changes.
    function fitFileText() {
      const el = document.getElementById('fileText');
      if (!el) return;
      el.textContent = _fileText;
      if (el.scrollWidth <= el.clientWidth) return;
      const chars = [..._fileText];
      const show = (n) => {
        el.textContent = chars.slice(0, Math.ceil(n / 2)).join('') + '…' + chars.slice(chars.length - Math.floor(n / 2)).join('');
        return el.scrollWidth <= el.clientWidth;
      };
      let lo = 0, hi = chars.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (show(mid)) lo = mid;
        else hi = mid - 1;
      }
      show(lo);
    }
    if (typeof ResizeObserver === 'function') {
      const row = document.querySelector('.file-row');
      if (row) new ResizeObserver(() => fitFileText()).observe(row);
    }
    function markDocDirty() {
      if (_docDirty) return;
      _docDirty = true;
      updateDocName();
    }
    function markDocSaved() {
      _docDirty = false;
      updateDocName();
    }
    async function stepFolderFile(delta) {
      const n = _sourceDirFiles.length;
      if (!n) return;
      const i = folderIndexOfDoc();
      await openFromFolder(i < 0 ? (delta > 0 ? 0 : n - 1) : (i + delta + n) % n);
    }
    window.stepFolderFile = stepFolderFile;
    async function readFileHandle(handle) {
      return readSourceFile(await handle.getFile(), handle);
    }

    // A score or an .mmb read into the editor (Open…, Files in Folder, a
    // drop). `handle` is optional so a dropped File still loads.
    async function readSourceFile(file, handle = null) {
      // Read first: a file that cannot be read replaces nothing.
      const isMmb = /\.mmb(?:$|\?)/i.test(file.name);
      const src = isMmb ? null : await file.text();
      if (!mayReplaceDoc(file.name)) return false; // kept: the caller goes no further
      // (The folder is the caller's: a file from within it keeps it.)
      if (isMmb) {
        replaceScore({ text: '(binary MMB preset loaded)', name: file.name, irUrl: URL.createObjectURL(file), folder: 'keep' });
        log('Loaded ' + file.name + ' as binary preset', 'info');
        return;
      }
      replaceScore({ text: src, handle, name: handle?.name || file.name, folder: 'keep' });
      if (handle) rememberRecent(handle);
      await refreshImportsAndCompile();
    }

    async function openFile() {
      try {
        if (!window.showOpenFilePicker) {
          // No open picker (iOS, Firefox): a plain file input, which gives a
          // File and no handle — Save then asks where. Unfiltered, since iOS
          // greys out what it has no type for (.mmlisp); checked here instead.
          const files = await pickFileWithInput(null, { multiple: true });
          await openPicked(files.map((file) => ({ file, handle: null })));
          return;
        }
        const handles = await window.showOpenFilePicker({
          types: SOURCE_FILE_TYPES,
          multiple: true,
          // Start in the opened folder when there is one (an archive's: where
          // it sits), so Open lands on the project rather than wherever the OS
          // picker was left.
          ...(_sourceDir?.handle || _sourceDir?.archive?.handle ? { startIn: _sourceDir.handle ?? _sourceDir.archive.handle } : {}),
        });
        await openPicked(await Promise.all(handles.map(async (handle) => ({ file: await handle.getFile(), handle }))));
      } catch (e) {
        if (e?.name !== 'AbortError') log('Open failed: ' + e.message, 'err');
      }
    }

    // What Open… was handed: one document, a song with what it takes (a
    // .muc with its .dat / .bin, an .mdx with its .pdx — how a phone, with no
    // folder to open, hands them over together), or a mucom88 bank alone, for
    // the song opened last.
    async function openPicked(entries) {
      const names = (list) => list.map((e) => e.file.name).join(', ');
      const found = documentIn(entries);
      if (!found) {
        if (entries.every((e) => SONG_WITHS['.muc'].includes(extOf(e.file.name)))) return applyMucomBanks(entries.map((e) => e.file));
        const withs = entries.filter((e) => roleOf(e.file.name) === 'with');
        log(withs.length
          ? `${names(withs)}: comes with its song (${songsTaking(withs[0].file.name).join(' ')}) — open them together`
          : `${names(entries)}: Open takes ${extsOf('open').join(' ')}, a song with what it takes (${SONG_WITH_EXTS.join(' ')}); File > Import > Instruments… takes ${extsOf('import').join(' ')}`, 'err');
        return;
      }
      const rest = entries.filter((e) => e !== found.doc && !found.withs.includes(e));
      if (rest.length) log(`${names(rest)} ignored — Open takes one document, or a song with what it takes`, 'info');
      await keepingPlayback(() => openDocument(found));
    }

    // Opening a score from outside the folder leaves it stale — reset. A file
    // from within it (which Open's `startIn` makes the common case, and which a
    // drag out of the project folder also is) is still that project, so keep the
    // folder and its samples.
    async function openScoreHandle(handle) {
      if (!mayReplaceDoc(handle.name)) return false;
      if (_sourceDir && !(await _sourceDir.pathOf(handle))) clearSourceDir();
      else if (!_sourceDir) forgetHeldFiles();
      return readFileHandle(handle);
    }

    // A score or an .mmb: one from outside the open folder leaves it (a
    // plain file input's, with no handle, always does).
    async function openScore({ file, handle }) {
      if (!handle) clearSourceDir();
      const opened = (await (handle ? openScoreHandle(handle) : readSourceFile(file))) !== false;
      if (opened) log(`Opened ${file.name}`, 'info');
      return opened;
    }

    // A song opened while one plays plays too; opened from silence, it stays
    // silent, and an open that replaced nothing (cancelled, a voice imported)
    // leaves things as they were. Opens can nest and overlap (→ → →): the
    // intent carries through them, read when the last has finished. Stop or
    // Pause meanwhile cancels it. (A Library preview is an audition, not a song
    // playing: opening a score ends it.)
    let _opensRunning = 0, _resumeOnOpen = false, _openReplaced = false, _resuming = 0, _resumeRuns = 0;
    // The user took over (Stop, Pause, New, Library): nothing starts on its own.
    function cancelResume() {
      _resumeOnOpen = false;
      _resuming = 0;
    }
    async function keepingPlayback(open) {
      if (_opensRunning++ === 0) _openReplaced = false;
      _resumeOnOpen ||= !!_resuming || (!!player?.isPlaying?.() && !player.ended?.());
      try {
        return await open();
      } finally {
        if (--_opensRunning === 0) {
          const resume = _resumeOnOpen && _openReplaced;
          _resumeOnOpen = false;
          if (resume && _lastGoodIR) {
            // (The source may have moved on since its build: a drop's imports.)
            const built = _lastGoodSrc === editorView.state.doc.toString();
            const run = (_resuming = ++_resumeRuns);
            try {
              await onPlay(null, { se: null, prepared: built ? { ir: _lastGoodIR, ok: true } : null });
            } finally {
              if (_resuming === run) _resuming = 0;
            }
          } else if (resume && !currentIrURL) log('Nothing built to play; playback stays stopped.', 'err');
        }
      }
    }

    // The open folder when `handle` is inside it, else null.
    async function folderHolding(handle) {
      return handle && _sourceDir && (await _sourceDir.pathOf(handle)) ? _sourceDir : null;
    }

    // An archive opens as the folder it holds (src/app/source-folder.js), read in
    // memory — so on every browser, a phone's too. `handle`, when there is one,
    // is what File > Open Recent brings it back by.
    // False: nothing opened (declined or unreadable).
    async function openArchive(file, handle = null) {
      if (!mayReplaceDoc(file.name)) return false;
      let folder;
      try {
        folder = await folderFromArchive(file, { handle });
      } catch (e) {
        log(`${file.name}: ${e.message}`, 'err');
        return false;
      }
      await applySourceDir(folder);
    }

    // A song opens as the score converted from it. Opened from the folder it sits in, it
    // keeps the folder: what the song names beside it — an MDX's PDX, a
    // mucom88 song's voices and drums — is read from there, and the rest of
    // the folder stays one click away.
    // `withs`: the files it takes handed over with it (SONG_WITHS); what is
    // not among them is looked for in its folder. `song` and `name`: one song
    // of an NSF's, as Files in Folder lists it.
    // False: nothing opened (declined, cancelled or failed).
    async function openSong(file, { folder = null, withs = [], song = null, name } = {}) {
      if (!mayReplaceDoc(name ?? file.name)) return false;
      if (/\.(muc|mml)$/i.test(file.name)) {
        const inFolder = folder ? await mucomBanksIn(folder, file) : [];
        return importMucom88FromFiles([file, ...withs, ...inFolder.filter((f) => !withs.some((w) => extOf(w.name) === extOf(f.name)))], { folder });
      }
      const pdx = /\.mdx$/i.test(file.name) ? (withs.find((f) => /\.pdx$/i.test(f.name)) ?? (folder ? await pdxIn(folder, file) : null)) : null;
      return importSongFromFile(file, undefined, { pdx, folder, song, name });
    }

    async function fileIn(folder, name) {
      try {
        const bytes = await folder.read(name);
        return bytes ? new File([bytes], name.split('/').pop()) : null;
      } catch (e) {
        log(`${name}: ${e.message}`, 'err');
        return null;
      }
    }

    async function pdxIn(folder, mdxFile) {
      let name = null;
      try { name = parseMdx(new Uint8Array(await mdxFile.arrayBuffer())).pdxName; } catch { /* the import says what is wrong */ }
      return name ? fileIn(folder, name) : null;
    }

    // The banks a mucom88 song names in its header (#voice, #pcm).
    async function mucomBanksIn(folder, mucFile) {
      const head = new TextDecoder('shift-jis', { fatal: false }).decode(new Uint8Array(await mucFile.slice(0, 4096).arrayBuffer()));
      const out = [];
      for (const [re, ext] of [[/^#voice\s+(\S+)/im, '.dat'], [/^#pcm\s+(\S+)/im, '.bin']]) {
        const name = (head.match(re) || [])[1];
        if (!name) continue;
        const file = (await fileIn(folder, name)) ?? (/\.[^./]+$/.test(name) ? null : await fileIn(folder, name + ext));
        // Under the extension the importer sorts the selection by.
        if (file) out.push(new File([file], file.name.replace(/\.[^.]*$/, '') + ext));
      }
      return out;
    }

    // Open a score's folder rather than the bare file: a handle from
    // showOpenFilePicker exposes no parent directory, so this is the only way a
    // local score can reach the wavs sitting next to it. The folder lasts the
    // session; File > Open Recent brings it back with the score.
    function setSourceDir(folder) {
      _sourceDir = folder;
      // Paths now resolve against a different base, so both in-memory stand-ins
      // for "dropped from somewhere else" are stale.
      _pcmSampleCache.clear();
      _droppedImportSources.clear();
      updateSourceDirLabel();
    }

    // Drop the folder once it stops being this score's own: its samples are not
    // the new score's, and a stale base resolving `:file` to someone else's wav
    // is worse than no base at all (which at least warns).
    function clearSourceDir() {
      forgetHeldFiles();
      if (!_sourceDir) return;
      _sourceDir = null;
      _sourceDirFiles = [];
      updateSourceDirLabel();
      renderFolderFiles();
    }

    // The files held in memory for the score that is leaving — dropped or
    // picked wavs and imports, an imported bank's wav — would otherwise answer
    // the next score's same bare names.
    function forgetHeldFiles() {
      _pcmSampleCache.clear();
      _droppedImportSources.clear();
    }

    async function openFolder() {
      let dir;
      try {
        dir = await window.showDirectoryPicker({ mode: 'read' });
      } catch (e) {
        // Cancel and "this folder contains system files" both surface as
        // AbortError, so we cannot tell them apart — point at the fix for the
        // latter, which is the only one worth acting on.
        if (e?.name === 'AbortError') {
          log(
            'No folder opened. Chrome blocks well-known folders (Desktop, Documents, …) — put the score in a subfolder and open that.',
            'info',
          );
          return;
        }
        log('Open Folder failed: ' + e.message, 'err');
        return;
      }
      await applySourceDir(folderFromHandle(dir));
    }

    // Adopt a folder (src/app/source-folder.js) as the source folder. Split from
    // the picker so a dropped folder, and an archive, land exactly where File >
    // Open Folder… does.
    async function applySourceDir(folder) {
      setSourceDir(folder);
      const files = await refreshFolderFiles();

      // Land on something playable rather than an unchanged editor: the one
      // file there is, else the first score. A song is not opened unasked
      // beside others — it asks how to convert it. The rest are one click away
      // under File > Files in Folder.
      const pick = files.length === 1 ? files[0] : files.find((f) => f.kind === 'score');
      if (pick) {
        await openFromFolder(files.indexOf(pick));
        if (files.length > 1) log(`${files.length - 1} more under File > Files in Folder`, 'info');
        return;
      }
      log(files.length
        ? `${folder.name}: ${files.length} songs under File > Files in Folder`
        : `Folder ${folder.name} set for samples (no score or song inside)`, 'info');
      // The imports and the samples resolve against the new folder.
      if (_lastGoodIR) await refreshImportsAndCompile();
    }

    // What a folder lists: its scores, and the songs that open as one.
    function folderFileKind(name) {
      if (/\.mmlisp$/i.test(name)) return 'score';
      if (/\.(muc|mml)$/i.test(name)) return 'mucom88';
      return songImporterFor(name)?.tag ?? null;
    }

    // An NSF of several songs lists each as a file of its own, in the order
    // the file plays them (`nsfSong`); one it cannot read lists as itself.
    async function nsfSongEntries(entry) {
      try {
        const nsf = parseNsf(new Uint8Array(await (await entry.file()).arrayBuffer()));
        if (nsf.songs < 2) return [entry];
        return nsfSongOrder(nsf).map((i) => ({ ...entry, name: nsfSongName(entry.name, nsf, i), nsfSong: i }));
      } catch {
        return [entry];
      }
    }

    // Enumerate the folder's files and render them into the File menu.
    async function refreshFolderFiles() {
      _sourceDirFiles = [];
      if (_sourceDir && (await _sourceDir.readable())) {
        try {
          const listed = (await _sourceDir.files())
            .map((f) => ({ ...f, kind: folderFileKind(f.name) }))
            .filter((f) => f.kind)
            .sort((a, b) => a.name.localeCompare(b.name));
          _sourceDirFiles = (await Promise.all(listed.map((f) => (f.kind === 'NSF' ? nsfSongEntries(f) : [f])))).flat();
        } catch {
          _sourceDirFiles = [];
        }
      }
      renderFolderFiles();
      return _sourceDirFiles;
    }

    // File > Files in Folder, and the same list under FILE's name (Global).
    function renderFolderFiles() {
      const wrap = document.getElementById('menuFolderFiles');
      if (wrap) wrap.hidden = _sourceDirFiles.length === 0;
      for (const list of [document.getElementById('folderFilesList'), document.getElementById('fileList')]) {
        if (!list) continue;
        list.innerHTML = '';
        _sourceDirFiles.forEach((entry, i) => {
          const b = document.createElement('button');
          b.className = 'menu-item';
          // Same shape as the other menu items: label + right-aligned marker —
          // a check on the file that is open, a song's format beside the rest.
          const name = document.createElement('span');
          name.textContent = entry.name;
          const mark = document.createElement('span');
          mark.className = 'menu-item-shortcut';
          mark.textContent = entry.name === _sourceFileName ? '✓' : entry.kind !== 'score' ? entry.kind : '';
          b.append(name, mark);
          b.onclick = () => {
            closeMenus();
            openFromFolder(i);
          };
          list.appendChild(b);
        });
      }
      updateDocName();
    }

    // A score opened on its own — a double-click in the Finder, File > Open… —
    // comes with access to that one file, not to the wavs and imports beside
    // it, and the browser grants a folder only from a click. So when such a
    // score needs its folder, a button offers the picker, already in that
    // folder: one more click on Open.
    //
    // A browser that cannot open a folder (iOS, Firefox) asks for the files
    // themselves instead: the button names how many are missing, and the ones
    // picked are matched to the score's :file and (import …) paths by file
    // name and held in memory for this session (_missingFiles, pickMissingFiles).
    let _missingFiles = [];
    function updateFolderAccessPrompt(src, hasSamples, sampleDefs) {
      const btn = document.getElementById('folderAccess');
      if (!btn) return;
      const picker = typeof window.showDirectoryPicker === 'function';
      // A score opened from a file asks for its folder (Chrome, Edge): one grant
      // resolves every sample and import next to it.
      if (picker && _sourceHandle && !_sourceDir) {
        const localImports = /\(import\s+"(?!presets\/)[^"]+"/.test(src);
        const show = hasSamples || localImports;
        if (show) {
          document.getElementById('folderAccessLabel').textContent =
            `Load ${hasSamples ? 'samples' : 'imports'} from ${_sourceHandle.name}'s folder`;
        }
        btn.hidden = !show;
        return;
      }
      // Otherwise the missing files themselves are asked for: on a browser with
      // no folder picker, and on one with it when there is no file to start the
      // picker from — a score restored from the draft after a reload, a share
      // link, a new score. A granted folder answers for itself.
      if (_sourceDir) { _missingFiles = []; btn.hidden = true; return; }
      // What the app serves (the preset, example and snippet trees) and URLs
      // load by fetch; the rest only from a file.
      const reachable = (p) => /^(presets|examples|snippets)\//.test(p) || /^[a-zA-Z][\w+.-]*:\/\//.test(p);
      const samples = [...new Set(sampleDefs
        .map((d) => d.resolvedFile ?? d.file ?? '')
        .filter((p) => p && !reachable(p) && !_pcmSampleCache.has(p)))];
      // The score's imports, and those of the imported files already held —
      // each looked for next to its importer, then from the root
      // (readImportSources), so it is missing only under both names.
      const held = (from, spec) => _importSources.has(importKeyOf(spec, dirnamePosix(from), _importSources));
      const imports = [...new Set([
        ...collectImports(src).filter((spec) => !held(_lastFileName, spec)),
        ...[..._importSources].flatMap(([path, text]) => collectImports(text).filter((spec) => !held(path, spec))),
      ].map((spec) => importPath(spec)))].filter((p) => !reachable(p));
      _missingFiles = [
        ...samples.map((path) => ({ kind: 'sample', path })),
        ...imports.map((path) => ({ kind: 'import', path })),
      ];
      const n = _missingFiles.length;
      if (n) {
        document.getElementById('folderAccessLabel').textContent =
          `Load ${n} missing file${n > 1 ? 's' : ''} (${_missingFiles.map((m) => m.path.split('/').pop()).join(', ')})…`;
      }
      btn.hidden = !n;
    }

    async function pickMissingFiles() {
      let files;
      try {
        files = await pickFileWithInput(null, { multiple: true });
      } catch (e) {
        if (e?.name !== 'AbortError') log('Load files failed: ' + e.message, 'err');
        return;
      }
      const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]));
      const loaded = [];
      for (const m of _missingFiles) {
        const file = byName.get(m.path.split('/').pop().toLowerCase());
        if (!file) continue;
        try {
          if (m.kind === 'sample') _pcmSampleCache.set(m.path, decodeWav(await file.arrayBuffer()));
          else _droppedImportSources.set(m.path, await file.text());
          loaded.push(file.name);
        } catch (e) {
          log(`${file.name}: ${e?.message || e}`, 'err');
        }
      }
      if (loaded.length) log(`Loaded ${loaded.join(', ')} — held until the app is closed`, 'info');
      await refreshImportsAndCompile();
      // An import just loaded can name files of its own, so what is still
      // missing is read after the compile.
      if (_missingFiles.length) {
        log(`Still missing: ${_missingFiles.map((m) => m.path).join(', ')} — pick the files with these names`, 'err');
      }
    }

    async function grantScoreFolder() {
      // No picker, or no file to start it from: the button asked for the files.
      if (typeof window.showDirectoryPicker !== 'function' || !_sourceHandle) return pickMissingFiles();
      const handle = _sourceHandle;
      let dir;
      try {
        dir = await window.showDirectoryPicker({ mode: 'read', startIn: handle });
      } catch (e) {
        if (e?.name !== 'AbortError') log('Folder access failed: ' + e.message, 'err');
        else log('No folder granted. Chrome refuses well-known folders (Desktop, Documents, …) — keep the score in a subfolder.', 'info');
        return;
      }
      if (!(await dir.resolve(handle))) {
        log(`${handle.name} is not inside ${dir.name} — pick the folder the score is in`, 'err');
        return;
      }
      setSourceDir(folderFromHandle(dir));
      await refreshFolderFiles();
      rememberRecent(handle); // Open Recent now brings the folder back with it
      log(`Folder ${dir.name} opened for ${handle.name}`, 'info');
      await refreshImportsAndCompile();
    }
    window.grantScoreFolder = grantScoreFolder;

    // ---- File > Open Recent (src/app/recent-files.js) ----
    let _recent = [];

    // A score inside the open folder is remembered with it, so reopening it
    // restores the folder (and with it the samples).
    async function rememberRecent(handle) {
      if (!recentSupported) return;
      const dir = _sourceDir?.handle && (await _sourceDir.pathOf(handle)) ? _sourceDir.handle : null;
      _recent = await addRecent(handle, dir);
      renderRecent();
    }

    // A score inside an archive is remembered as the archive and its name in
    // it, when the archive came with a handle to reopen it by.
    async function rememberArchiveScore(name) {
      const archive = _sourceDir?.archive?.handle;
      if (!recentSupported || !archive) return;
      _recent = await addRecent(archive, null, name);
      renderRecent();
    }

    function renderRecent() {
      const wrap = document.getElementById('menuOpenRecent');
      const list = document.getElementById('recentList');
      if (!wrap || !list) return;
      wrap.hidden = !recentSupported;
      list.innerHTML = '';
      const item = (label, hint, onclick) => {
        const b = document.createElement('button');
        b.className = 'menu-item';
        const name = document.createElement('span');
        name.textContent = label;
        const mark = document.createElement('span');
        mark.className = 'menu-item-shortcut';
        mark.textContent = hint;
        b.append(name, mark);
        b.onclick = () => { closeMenus(); onclick(); };
        list.appendChild(b);
        return b;
      };
      if (!_recent.length) {
        item('No Recent Scores', '', () => {}).disabled = true;
        return;
      }
      for (const entry of _recent) {
        const where = entry.inner ? entry.file.name : entry.dir?.name;
        item(entry.inner ?? entry.file.name, where ? where + '/' : '', () => keepingPlayback(() => openRecent(entry)));
      }
      const sep = document.createElement('div');
      sep.className = 'menu-sep';
      list.appendChild(sep);
      item('Clear Menu', '', async () => { _recent = await clearRecent(); renderRecent(); });
    }

    // The click is the gesture the browser needs to ask for access again; the
    // folder is asked first, since its grant covers the score inside it.
    async function openRecent(entry) {
      if (entry.inner) return openRecentInArchive(entry);
      try {
        const dirOk = entry.dir ? await ensureReadAccess(entry.dir) : false;
        if (!(await ensureReadAccess(entry.file))) {
          log(`No access to ${entry.file.name}`, 'err');
          return;
        }
        if (!mayReplaceDoc(entry.file.name)) return;
        if (dirOk) {
          const folder = folderFromHandle(entry.dir);
          if (!(_sourceDir && (await _sourceDir.same(folder)))) {
            setSourceDir(folder);
            await refreshFolderFiles();
          }
        } else if (_sourceDir && !(await _sourceDir.pathOf(entry.file))) {
          clearSourceDir();
        }
        await readFileHandle(entry.file);
        renderFolderFiles();
        log(`Opened ${entry.file.name}` + (dirOk ? ` (folder ${entry.dir.name})` : ''), 'info');
      } catch (e) {
        // Moved, renamed or deleted since: it is no longer that score.
        log(`Could not open ${entry.file.name}: ${e.message}`, 'err');
        _recent = await removeRecent(entry.file);
        renderRecent();
      }
    }

    async function initRecent() {
      if (!recentSupported) return;
      _recent = await loadRecent();
      renderRecent();
    }

    // A .mmlisp opened from the Finder / Explorer with the installed app
    // (manifest file_handlers) arrives here, in a window of its own.
    function initLaunchQueue() {
      if (!('launchQueue' in window)) return;
      window.launchQueue.setConsumer(async ({ files }) => {
        const handle = files?.[0];
        if (!handle || handle.kind !== 'file') return;
        try {
          await openScoreHandle(handle);
          log(`Opened ${handle.name}`, 'info');
        } catch (e) {
          log(`Could not open ${handle.name}: ${e.message}`, 'err');
        }
      });
    }

    // The archive is read again: its files live only in memory.
    async function openRecentInArchive(entry) {
      try {
        if (!(await ensureReadAccess(entry.file))) {
          log(`No access to ${entry.file.name}`, 'err');
          return;
        }
        if (!mayReplaceDoc(entry.inner)) return;
        const folder = await folderFromArchive(await entry.file.getFile(), { handle: entry.file });
        if (!(_sourceDir && (await _sourceDir.same(folder)))) setSourceDir(folder);
        const files = await refreshFolderFiles();
        const i = files.findIndex((f) => f.name === entry.inner);
        if (i < 0) throw new Error(`${entry.inner} is no longer in it`);
        await openFromFolder(i);
      } catch (e) {
        log(`Could not open ${entry.inner} from ${entry.file.name}: ${e.message}`, 'err');
        _recent = await removeRecent(entry.file, entry.inner);
        renderRecent();
      }
    }

    // File > Files in Folder: a score opens (inside an archive, with nothing
    // to save back to — Save asks where), a song converts, the folder stays.
    async function openFromFolder(i) {
      const entry = _sourceDirFiles[i];
      if (!entry) return;
      await keepingPlayback(() => readFolderEntry(entry));
    }

    async function readFolderEntry(entry) {
      if (!mayReplaceDoc(entry.name)) return;
      try {
        if (entry.kind !== 'score') {
          await openSong(await entry.file(), { folder: _sourceDir, song: entry.nsfSong ?? null, name: entry.name });
        } else if (entry.handle) {
          await readFileHandle(entry.handle);
          log(`Opened ${entry.name} (folder ${_sourceDir?.name ?? '?'})`, 'info');
        } else {
          await readSourceFile(await entry.file());
          rememberArchiveScore(entry.name);
          log(`Opened ${entry.name} (${_sourceDir?.name ?? '?'})`, 'info');
        }
      } catch (e) {
        log(`${entry.name}: ${e.message}`, 'err');
      }
      renderFolderFiles(); // move the active marker
    }

    function updateSourceDirLabel() {
      const el = document.getElementById('sourceDirLabel');
      if (el) el.textContent = _sourceDir ? _sourceDir.name : '';
    }

    // ---- Drag & drop ------------------------------------------------------
    // Files dropped on the window go by their kind (FILE_KINDS), as Open…
    // and Import take them; Shift turns a dropped score into an
    // (import "…") line instead of opening it.

    // Browser-decodable but not RIFF WAV: the live player would take these
    // happily, while the export side (drv/tools/wav.mjs, tools/scripts) reads
    // WAV only — so name them rather than let a score break at export time.
    const DROP_NON_WAV_AUDIO = /\.(aiff?|mp3|flac|ogg|oga|m4a|aac|opus|wma)$/i;

    // The path an emitted `:file` / (import "…") should carry. A handle that
    // resolves inside the open source folder yields a folder-relative path —
    // the whole reason the drop path asks for handles rather than settling for
    // File objects, since a picked file exposes no parent directory. Anything
    // else falls back to the bare name, which only resolves once the file
    // actually sits next to the score.
    async function droppedPath(entry) {
      const path = _sourceDir && entry.handle ? await _sourceDir.pathOf(entry.handle) : null;
      if (path) return { path, inFolder: true };
      return { path: entry.file.name, inFolder: false };
    }

    // Keep a dropped def name from colliding with one already in the score.
    // slugFromFileName only emits [a-z0-9_-], so the name is regex-safe as is.
    function uniqueDefName(base) {
      const doc = editorView.state.doc.toString();
      const taken = (n) => new RegExp(`\\(def\\s+${n}[\\s)]`).test(doc);
      if (!taken(base)) return base;
      for (let i = 2; i < 1000; i++) {
        if (!taken(`${base}-${i}`)) return `${base}-${i}`;
      }
      return base;
    }

    async function insertSampleDefFromFile(entry) {
      const { path, inFolder } = await droppedPath(entry);
      const name = uniqueDefName(slugFromFileName(entry.file.name, 'sample'));
      // No :rate — the default is the wav's own rate, which is what we want.
      insertTextAtCursor(`(def-pcm ${name} :file ${JSON.stringify(path)})`);
      if (inFolder) {
        log(`Imported ${path} as (def-pcm ${name} …) — press Build to apply`, 'info');
        return;
      }
      // Outside the folder the path resolves to nothing, so decode now and seed
      // the cache under the same bare name the def references — the score plays
      // at once, and moving the wav next to it is what survives a reload. Same
      // deal the mucom88 PCM bank gets in loadMucomSource.
      try {
        _pcmSampleCache.set(path, decodeWav(await entry.file.arrayBuffer()));
        log(`Imported ${path} as (def-pcm ${name} …) — held in memory; put the wav next to the score and File > Open Folder… to keep it after a reload`, 'info');
      } catch (e) {
        log(`${path}: decode failed (${e?.message || e}) — the def was inserted but will not play until the wav is in the opened folder`, 'err');
      }
    }

    async function insertImportLine(entry) {
      const { path, inFolder } = await droppedPath(entry);
      insertTextAtCursor(`(import ${JSON.stringify(path)})`);
      if (inFolder) {
        log(`Dropped ${path} as (import …) — press Build to apply`, 'info');
        return;
      }
      // Same in-memory stand-in as a dropped wav: hold the text under the bare
      // name the (import …) references so it compiles now, and say what makes
      // it last.
      _droppedImportSources.set(path, await entry.file.text());
      log(`Dropped ${path} as (import …) — held in memory; put the file next to the score and File > Open Folder… to keep it after a reload`, 'info');
    }

    // Collect what was dropped. getAsFileSystemHandle (Chrome) is what makes
    // folder drops and folder-relative paths possible; without it we still get
    // File objects and degrade to bare names. Both lists must be read from the
    // event synchronously — DataTransfer is emptied once the handler yields.
    function dropEntriesFrom(dataTransfer) {
      const items = [...(dataTransfer.items || [])].filter((it) => it.kind === 'file');
      if (items.length && typeof items[0].getAsFileSystemHandle === 'function') {
        return items.map((it) => ({ file: it.getAsFile(), handle: it.getAsFileSystemHandle() }));
      }
      return [...(dataTransfer.files || [])].map((file) => ({ file, handle: null }));
    }

    async function resolveDropEntries(pending) {
      const out = [];
      for (const p of pending) {
        const handle = await Promise.resolve(p.handle).catch(() => null);
        // A directory has no File; a file dropped without handle support has no
        // handle. Either alone is enough to act on.
        if (handle?.kind === 'directory') out.push({ kind: 'dir', handle });
        else if (p.file) out.push({ kind: 'file', file: p.file, handle: handle ?? null });
      }
      return out;
    }

    async function handleDroppedEntries(entries, asImport) {
      const dir = entries.find((e) => e.kind === 'dir');
      if (dir) {
        if (entries.length > 1) log('Dropped a folder — opening it; the other items were ignored', 'info');
        await applySourceDir(folderFromHandle(dir.handle));
        return;
      }

      const files = entries.filter((e) => e.kind === 'file');
      for (const { file } of files) {
        if (fileKind(file.name)) continue;
        log(
          DROP_NON_WAV_AUDIO.test(file.name)
            ? `${file.name}: a sample is .wav only (the exporters read RIFF WAV); File > Import > Audio as Formants… or Audio as FM Voice… reads it as it is`
            : `${file.name}: not a droppable file (${extsOf('open', 'import', 'with').join(' ')})`,
          'err',
        );
      }
      const known = files.filter((e) => fileKind(e.file.name));

      // As Open… and Import: the one document opens first, with what it
      // takes, and the rest goes in at its cursor — an (import …) line for a
      // score, the kind's insert for an instrument. A second document has
      // nowhere to go, nor does a song's file without its song.
      const found = documentIn(known, { asImport });
      if (found && !(await openDocument(found))) return; // the rest would land in the score kept
      const rest = known.filter((e) => e !== found?.doc && !found?.withs.includes(e));
      for (const entry of rest) {
        const name = entry.file.name;
        if (fileKind(name) === 'score') await insertImportLine(entry);
        else if (roleOf(name) === 'open') log(`${name} ignored — only one document can be open at a time`, 'info');
        else if (roleOf(name) === 'with') log(`${name}: comes with its song (${songsTaking(name).join(' ')}) — drop them together`, 'err');
      }
      await insertFiles(rest.filter((e) => roleOf(e.file.name) === 'import'));
    }

    // Overlay bookkeeping: dragenter/dragleave fire for every child element the
    // pointer crosses, so track depth rather than trusting a single leave.
    let _dropDepth = 0;

    function setDropOverlay(visible, asImport) {
      const el = document.getElementById('dropOverlay');
      if (!el) return;
      el.hidden = !visible;
      if (visible) el.classList.toggle('as-import', !!asImport);
    }

    // During a drag the browser exposes only each item's kind and MIME type —
    // file names are unreadable until the drop — so the hint stays generic and
    // only reflects the live Shift state.
    function isFileDrag(e) {
      return [...(e.dataTransfer?.types || [])].includes('Files');
    }

    function initFileDrop() {
      document.getElementById('dropHint').textContent =
        `opens ${extsOf('open').join(' ')} (a song with ${SONG_WITH_EXTS.join(' ')}) or a folder · imports ${extsOf('import').join(' ')}`;
      // Capture phase: CodeMirror installs its own drop handler that would paste
      // the file's text into the document. Non-file drags (text drag-select in
      // the editor, the Alt-drag value scrub) are left completely alone.
      window.addEventListener('dragenter', (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        _dropDepth++;
        const session = audioDropHere(e.target);
        showAudioDrop(session);
        setDropOverlay(!session, e.shiftKey);
      }, { capture: true });

      window.addEventListener('dragover', (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        // dragover only fires while the pointer is over the window, so this is
        // the authority on "showing" — it re-arms the overlay if a dragenter was
        // ever missed and the depth counter drifted.
        if (_dropDepth === 0) _dropDepth = 1;
        const session = audioDropHere(e.target);
        showAudioDrop(session);
        setDropOverlay(!session, e.shiftKey);
      }, { capture: true });

      window.addEventListener('dragleave', (e) => {
        if (!isFileDrag(e)) return;
        _dropDepth = Math.max(0, _dropDepth - 1);
        if (_dropDepth === 0) { setDropOverlay(false, false); showAudioDrop(false); }
      }, { capture: true });

      window.addEventListener('drop', (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        _dropDepth = 0;
        setDropOverlay(false, false);
        showAudioDrop(false);
        // On the open Audio as … session: its recording, the first file's.
        if (audioDropHere(e.target)) {
          const file = e.dataTransfer.files[0];
          if (file) changeAudioFile(file);
          return;
        }
        const asImport = e.shiftKey;
        let pending;
        try {
          pending = dropEntriesFrom(e.dataTransfer); // must read before yielding
        } catch (err) {
          log(`Drop failed: ${err?.message || err}`, 'err');
          return;
        }
        (async () => {
          try {
            await keepingPlayback(async () => handleDroppedEntries(await resolveDropEntries(pending), asImport));
          } catch (err) {
            log(`Drop failed: ${err?.message || err}`, 'err');
          }
        })();
      }, { capture: true });
    }

    // A file handed over without a save picker (iOS, Firefox): on a touch
    // device the share sheet ("Save to Files" on iOS — a download there can
    // fail silently in the installed app), else a download. The share sheet
    // wants a fresh tap, which an export has spent on its render; then the
    // console offers a button for one. True once the file is handed over.
    const _touchSave = window.matchMedia('(pointer: coarse)');
    async function deliverFile(blob, name) {
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      if (_touchSave.matches && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return true;
        } catch (e) {
          if (e?.name === 'AbortError') { log(`${name} not saved`, 'info'); return false; }
          if (e?.name === 'NotAllowedError') { offerShare(file); return false; }
          // anything else: try the download
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return true;
    }
    function offerShare(file) {
      const line = log(`${file.name} is ready `, 'info');
      const btn = document.createElement('button');
      btn.textContent = 'Save…';
      btn.onclick = async () => {
        try {
          await navigator.share({ files: [file] });
          btn.remove();
          log(`Saved ${file.name}`, 'info');
        } catch (e) {
          if (e?.name !== 'AbortError') log(`${file.name}: ${e.message}`, 'err');
        }
      };
      line.appendChild(btn);
    }

    async function saveFileAs() {
      if (_sourceDir?.bundle) {
        _sourceDir.saveHandle = null; // As: asks where again
        return saveWithFiles();
      }
      if (!window.showSaveFilePicker) {
        const name = mmlispName(_sourceFileName);
        const blob = new Blob([editorView.state.doc.toString()], { type: 'text/plain' });
        if (await deliverFile(blob, name)) {
          // Handed over, with no file kept to write back to: from now on it
          // goes by the name it was saved under.
          _sourceFileName = name;
          _lastFileName = mmlispName(_lastFileName);
          markDocSaved();
          scheduleDraftSave();
          log('Saved ' + name, 'info');
        }
        return;
      }
      let handle;
      try {
        handle = await window.showSaveFilePicker({
          types: [MMLISP_FILE_TYPE],
          suggestedName: mmlispName(_sourceFileName),
        });
      } catch (e) {
        if (e?.name === 'AbortError') return log(`${mmlispName(_sourceFileName)} not saved`, 'info');
        throw e;
      }
      const src = editorView.state.doc.toString();
      const writable = await handle.createWritable();
      await writable.write(src);
      await writable.close();
      _docDirty = false;
      setSourceContextFromHandle(handle);
      // Saved into the open folder (a converted song beside its own file):
      // the list now holds it, and FILE finds it there.
      if (_sourceDir && (await _sourceDir.pathOf(handle))) await refreshFolderFiles();
      log('Saved ' + (_sourceFileName || 'untitled.mmlisp'), 'info');
      rememberRecent(handle);
      await offerMucomPcmWav(handle);
    }

    // A score that came with its files (a share link's, share-files.js) saves
    // as a .zip of itself and them, as it arrived: as text alone the files
    // would be lost — on a phone, where there is no folder to keep them in,
    // for good. The first Save asks where (or hands the file over); the next
    // ones write there.
    async function saveWithFiles() {
      const folder = _sourceDir;
      const name = mmlispName(_sourceFileName);
      const others = (await readArchive(new Blob([folder.bundle]))).filter((e) => e.path !== folder.score);
      const files = [{ path: name, bytes: new TextEncoder().encode(editorView.state.doc.toString()) },
        ...(await Promise.all(others.map(async (e) => ({ path: e.path, bytes: await e.read() }))))];
      const blob = new Blob([await writeZip(files)], { type: 'application/zip' });
      const zipName = name.replace(/\.mmlisp$/i, '') + '.zip';
      if (!folder.saveHandle && window.showSaveFilePicker) {
        try {
          folder.saveHandle = await window.showSaveFilePicker({
            suggestedName: zipName,
            types: [{ description: 'Score with its files', accept: { 'application/zip': ['.zip'] } }],
          });
        } catch (e) {
          if (e?.name === 'AbortError') return log(`${zipName} not saved`, 'info');
          throw e;
        }
      }
      if (folder.saveHandle) {
        const writable = await folder.saveHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else if (!(await deliverFile(blob, zipName))) {
        return;
      }
      markDocSaved();
      scheduleDraftSave();
      log(`Saved ${folder.saveHandle?.name ?? zipName}: the score and its ${others.length} file${others.length === 1 ? '' : 's'}`, 'info');
    }

    // The bank an .mmb would ship, for an export that plays the score's PCM
    // through the driver's engine (export-vgm.js renderPcmDac); null = none.
    // Ask where to save BEFORE the render: the file picker needs the user's
    // click, and a long render outlives it. Null = cancelled; `{}` = no picker
    // (the browser downloads instead).
    async function pickExportTarget(suggestedName, description, mime, ext) {
      if (!window.showSaveFilePicker) return {};
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description, accept: { [mime]: [ext] } }],
        });
        return { handle };
      } catch (e) {
        if (e?.name !== 'AbortError') log(`${description} save failed: ` + e.message, 'err');
        return null;
      }
    }

    // True once written or handed over (deliverFile).
    async function writeExport(target, blob, suggestedName) {
      if (!target.handle) return deliverFile(blob, suggestedName);
      const writable = await target.handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    }

    // The samples as the score's machine bakes them (sample-bank.js): the
    // ADPCM-B's RAM image riding the VGM, PCM8's mix, the DDA's or the DMC's
    // frames, the Mega Drive's soft-mix bank.
    async function exportPcmBank(ir, what) {
      const target = targetProfile(ir.metadata?.target);
      if (!hasSampleBank(ir, target)) return null;
      try {
        const blobs = await pcmSampleBlobsForMmb(ir);
        if (!blobs) return null;
        const { pcm, warnings } = bakeSampleBank(ir, blobs, target);
        for (const w of warnings) log(`${what} export: ${w}`, 'warn');
        return pcm;
      } catch (e) {
        log(`${what} export: PCM bank failed: ${e.message}`, 'err');
        return null;
      }
    }

    // An export from the source, the same steps whatever it writes: the
    // document compiled (an error stops it), where to save asked before a
    // long render (the picker needs the click), its file made, written, and
    // what the panel only lets you hear said. `make(ir, { base, target })`
    // returns { parts, said, notes?, after? }: the file's bytes, what the log
    // says of it, lines to add, and what follows the save (the MMB's sample
    // bank; false from it: not saved, so nothing more is said).
    async function exportFile(kind, { ext, mime, suffix = '', midi = false }, make) {
      let ir;
      try {
        const compiled = await compileDocFresh({ midi });
        if ((compiled.diagnostics || []).some((d) => d.severity === 'error')) {
          log(`Cannot export ${kind}: source has compile errors`, 'err');
          return;
        }
        ir = compiled.ir;
      } catch (e) {
        log(`${kind} export failed to compile: ` + e.message, 'err');
        return;
      }
      const base = (_sourceFileName || 'untitled.mmlisp').replace(/\.[^.]*$/, '');
      const name = base + suffix + ext;
      const target = await pickExportTarget(name, kind, mime, ext);
      if (!target) return;
      let made;
      try {
        made = await make(ir, { base, target });
      } catch (e) {
        log(`${kind} export failed: ` + e.message, 'err');
        return;
      }
      try {
        if (!(await writeExport(target, new Blob(made.parts, { type: mime }), name))) return;
        log(`Exported ${name} (${made.said})`, 'info');
        for (const note of made.notes ?? []) log(`${kind} export: ${note}`, 'info');
        if ((await made.after?.()) === false) return;
        logPreviewOnly(kind);
      } catch (e) {
        if (e?.name !== 'AbortError') log(`${kind} save failed: ` + e.message, 'err');
      }
    }

    // What a render of the score takes, for the WAV and the stems alike: its
    // samples baked, the output's filter, the rhythm ROM, the GM bank, and a
    // log line that counts up.
    async function renderOptions(ir, kind, what) {
      const line = log(`Rendering ${what}…`, 'info');
      const stamp = line.textContent.slice(0, line.textContent.indexOf(']') + 1);
      const machine = targetProfile(ir.metadata?.target);
      return {
        lpfOn: analogLpfOn, pcm: await exportPcmBank(ir, kind), gmBank: await gmBankForRender(machine), gmReverb: gmReverb(),
        rhythmRom: machine.hasPart('rhythm') ? rhythmRomFor(ir, machine, await pcmSampleBlobsForMmb(ir)) : null,
        onProgress: (f) => { line.textContent = `${stamp} Rendering ${what}… ${Math.floor(f * 100)}%`; },
      };
    }
    const skippedPcm = (kind, n) => { if (n > 0) log(`${kind} export: skipped ${n} DAC/PCM event(s) — the samples did not load`, 'err'); };

    const exportVgm = () => exportFile('VGM', { ext: '.vgm', mime: 'application/octet-stream' }, async (ir) => {
      const { bytes, pcmCount, leftOut } = renderVgm(new IRPlayer(() => {}).loadJSON(ir), {
        title: ir.metadata?.title,
        composer: ir.metadata?.composer,
        author: ir.metadata?.author,
      }, await exportPcmBank(ir, 'VGM'));
      skippedPcm('VGM', pcmCount);
      // A chip VGM has no command for (the VRC6): its channels are left out.
      for (const chip of leftOut ?? []) log(`VGM export: the ${chip}'s channels are left out — VGM has no ${chip}; WAV export plays them`, 'err');
      return { parts: [bytes], said: `${bytes.length} bytes` };
    });

    // The score's notes, levels, pans and bends as a Standard MIDI File, on
    // every machine (export-midi.js); its gm-* voices are programs, so it
    // compiles with the notes' voices kept.
    const exportMidiFile = () => exportFile('MIDI', { ext: '.mid', mime: 'audio/midi', midi: true }, (ir) => {
      const out = exportMidi(ir);
      return { parts: [out.bytes], said: `${out.bytes.length} bytes`, notes: out.notes };
    });

    // PCM blobs live in a separate sample bank (docs/mmb.md §10), not inside
    // the .mmb: a sidecar the game loads into its own ROM bank. (Several
    // scores sharing one bank: drv/tools/bundle.mjs.) The pair only makes
    // sense together (the SGDK res script names both out of one folder), so
    // the bank must land beside the .mmb — but a saved file handle exposes no
    // parent directory, so it cannot be written there silently. `startIn`
    // opens the second picker in exactly that folder with the name filled in:
    // one confirm, right place. Without the picker API it is a download.
    const exportMmb = () => exportFile('MMB', { ext: '.mmb', mime: 'application/octet-stream' }, async (ir, { base, target }) => {
      const samples = await pcmSampleBlobsForMmb(ir);
      const { bytes, sampleBank, diagnostics } = encodeMmb(ir, samples ? { samples } : {});
      reportMmbDiagnostics(diagnostics);
      const after = async () => {
        if (!sampleBank?.length) return true;
        const smpName = base + '.smp', mime = 'application/octet-stream';
        let smp = {};
        if (target.handle) {
          try {
            smp = { handle: await window.showSaveFilePicker({ suggestedName: smpName, startIn: target.handle,
              types: [{ description: 'MMLisp sample bank', accept: { [mime]: ['.smp'] } }] }) };
          } catch (e) {
            if (e?.name !== 'AbortError') throw e;
            log(`${smpName} not saved — the MMB alone has no PCM data; the driver needs the sample bank`, 'err');
            return false;
          }
        }
        if (!(await writeExport(smp, new Blob([sampleBank], { type: mime }), smpName))) return false;
        log(`Exported ${smpName} sample bank (${sampleBank.length} bytes)`, 'info');
        return true;
      };
      return { parts: [bytes], said: `${bytes.length} bytes`, after };
    });

    // An export is rendered from the source: what the panel only lets you
    // hear — the tempo fader, MASTER, the mixer, a def-val's slider — is not
    // in it. Said when one of them is off its written value, so the file does
    // not surprise.
    function logPreviewOnly(kind) {
      const sliders = Object.keys(player?.valsInHand?.() ?? {});
      const off = [
        player?.read?.(_panelCtl.get('tempo').c)?.hand && 'TEMPO',
        player?.read?.(_panelCtl.get('MASTER').c)?.hand && 'MASTER',
        (_mutedChannels.size || _soloChannels.size) && 'mute/solo',
        _chStripModel.some((e) => player?.read?.(e.ctl)?.hand) && 'channel vol',
        sliders.length && `the slider${sliders.length > 1 ? 's' : ''} ${sliders.join(', ')}`,
      ].filter(Boolean);
      if (!off.length) return;
      const list = off.length > 1 ? `${off.slice(0, -1).join(', ')} and ${off.at(-1)}` : off[0];
      log(`${kind}: from the source — ${list} ${off.length > 1 || sliders.length > 1 ? 'are' : 'is'} preview only`, 'info');
    }

    const exportWav = () => exportFile('WAV', { ext: '.wav', mime: 'audio/wav' }, async (ir) => {
      const { bytes, pcmCount, durationSec } = await renderWav(new IRPlayer(() => {}).loadJSON(ir), await renderOptions(ir, 'WAV', 'WAV'));
      skippedPcm('WAV', pcmCount);
      return { parts: [bytes], said: `${durationSec.toFixed(1)}s, ${bytes.length} bytes` };
    });

    // File > Export > Stems…: a WAV a mixer strip, each soloed and rendered as
    // the WAV export renders the score (stems.js), in one ZIP.
    const exportStems = () => exportFile('Stems', { ext: '.zip', mime: 'application/zip', suffix: '-stems' }, async (ir) => {
      // Each stem goes into the ZIP as it is made: a long score's set would not
      // fit in the tab's memory at once.
      const zip = zipWriter();
      const set = await renderStems(ir, () => new IRPlayer(() => {}).loadJSON(ir), await renderOptions(ir, 'Stems', 'stems'),
        ({ index, head, bytes }) => zip.add(stemName(index, head), bytes));
      skippedPcm('Stems', set.pcmCount);
      return { parts: zip.parts(), said: `${set.count} stems, ${set.durationSec.toFixed(1)}s` };
    });

    // -----------------------------------------------------------------------
    // Video export (File > Export > Video…, Share > Make video): plays the
    // score and records the editor in real time — what the screen shows,
    // redrawn onto a square canvas VIDEO_FPS times a second: the oscilloscope
    // behind (turned on for the take), the text in its theme colors and Font
    // Size, the playhead outlines, a title and the site underneath. For the
    // take the editor is a VIDEO_FRAME square without line numbers, whatever
    // the screen — the text wraps and the oscilloscope's cells lay out alike
    // on a phone and a desktop, so only Theme and Font Size change the
    // picture — and Follow Playback is on, as the camera, whatever its pref.
    // The sound is the worklet's own output.
    //
    // Two recorders, both writing H.264 + AAC MP4, what X takes. With
    // WebCodecs (Chrome) the page stamps each frame itself — frame k at
    // k/VIDEO_FPS, however late the paint that drew it ran — and
    // src/export/mp4-mux.js writes the encoders' output. Without it, MediaRecorder
    // stamps a frame when it noticed the canvas painted, 5–15 ms off the
    // vsync under the player's load, which plays back as a stutter; where it
    // cannot write MP4 either, the video is whatever it has, with a warning.
    // -----------------------------------------------------------------------
    const VIDEO_SIZE = 1080;
    const VIDEO_FRAME = 720; // the editor's side (CSS px) during a take
    const VIDEO_FPS = 30;
    const VIDEO_MAX_SEC = 140; // X's limit for a posted video
    const VIDEO_BITRATE = 8_000_000;
    const AUDIO_BITRATE = 192_000;
    const VIDEO_CODEC = 'avc1.640028'; // H.264 High 4.0
    const AUDIO_CODEC = 'mp4a.40.2';   // AAC-LC
    // MediaRecorder's types, X's first; the rest are fallbacks it may refuse.
    const VIDEO_TYPES = [
      'video/mp4;codecs=avc1.640028,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];
    const videoForX = (mime) => /avc1/.test(mime) && /mp4a/.test(mime);
    const hasVideoCodecs = () => typeof VideoEncoder === 'function' && typeof AudioEncoder === 'function'
      && typeof MediaStreamTrackProcessor === 'function';
    let _videoRec = null;

    function videoMimeType() {
      if (typeof MediaRecorder === 'undefined') return null;
      return VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
    }

    function openVideoExport() {
      if (_videoRec) return;
      const mime = videoMimeType();
      const warn = document.getElementById('videoWarn');
      warn.hidden = hasVideoCodecs() || (!!mime && videoForX(mime));
      warn.textContent = !mime
        ? 'This browser cannot record video.'
        : 'This browser cannot record H.264 + AAC, which X requires — the video will play elsewhere, but for X use recent Chrome or Safari.';
      window.openInfoModal('videoModal');
    }

    // The WebCodecs recorder; null where its encoders cannot do H.264 + AAC.
    // frame(k) encodes the canvas as frame k; stop() resolves to the MP4.
    async function codecVideoRecorder(canvas) {
      const vcfg = {
        codec: VIDEO_CODEC, width: VIDEO_SIZE, height: VIDEO_SIZE, bitrate: VIDEO_BITRATE,
        framerate: VIDEO_FPS, avc: { format: 'avc' }, latencyMode: 'quality',
      };
      const acfg = { codec: AUDIO_CODEC, sampleRate: audioCtx.sampleRate, numberOfChannels: 2, bitrate: AUDIO_BITRATE, aac: { format: 'aac' } };
      try {
        if (!(await VideoEncoder.isConfigSupported(vcfg)).supported) return null;
        if (!(await AudioEncoder.isConfigSupported(acfg)).supported) return null;
      } catch (_) {
        return null;
      }
      const mux = new Mp4Muxer();
      let error = null;
      const fail = (e) => { error ||= e; };
      const videoEnc = new VideoEncoder({ output: (c, m) => mux.addVideo(c, m), error: fail });
      videoEnc.configure(vcfg);
      // The sound: the preview's (soundingNodes), read as AudioData off a
      // stream and encoded with the stream's own rate and channel count.
      // Reading starts with the first frame, so the two tracks start together.
      const audioEnc = new AudioEncoder({ output: (c, m) => mux.addAudio(c, m), error: fail });
      const audioDest = audioCtx.createMediaStreamDestination();
      const sounding = soundingNodes();
      for (const n of sounding) n.connect(audioDest);
      const [audioTrack] = audioDest.stream.getAudioTracks();
      const reader = new MediaStreamTrackProcessor({ track: audioTrack }).readable.getReader();
      let pump = Promise.resolve();
      const frameUs = Math.round(1e6 / VIDEO_FPS);
      let sinceKey = Infinity;
      return {
        ext: 'mp4', type: 'video/mp4', paced: true,
        start() {
          pump = (async () => {
            for (;;) {
              const { value, done } = await reader.read();
              if (done) return;
              if (audioEnc.state === 'unconfigured') {
                audioEnc.configure({ ...acfg, sampleRate: value.sampleRate, numberOfChannels: value.numberOfChannels });
              }
              if (!error) audioEnc.encode(value);
              value.close();
            }
          })().catch(fail);
        },
        frame(k) {
          if (error || videoEnc.encodeQueueSize > 8) return; // the encoder is behind: the last frame holds
          const f = new VideoFrame(canvas, { timestamp: k * frameUs, duration: frameUs });
          const keyFrame = sinceKey >= 2 * VIDEO_FPS;
          videoEnc.encode(f, { keyFrame });
          f.close();
          sinceKey = keyFrame ? 1 : sinceKey + 1;
        },
        async stop(discard) {
          try { await reader.cancel(); } catch (_) { /* already closed */ }
          await pump;
          for (const n of sounding) try { n.disconnect(audioDest); } catch (_) { /* gone with the context */ }
          audioTrack.stop();
          try {
            if (!discard && !error) {
              await videoEnc.flush();
              if (audioEnc.state === 'configured') await audioEnc.flush();
            }
          } catch (e) {
            fail(e);
          }
          videoEnc.close();
          if (audioEnc.state !== 'closed') audioEnc.close();
          if (discard) return null;
          if (error) throw error;
          return mux.finish();
        },
      };
    }

    // The MediaRecorder recorder. The canvas stream emits a frame only when
    // asked (requestFrame), on the loop's slots; a browser without that
    // samples the canvas itself at VIDEO_FPS.
    function streamVideoRecorder(canvas, mime) {
      const audioDest = audioCtx.createMediaStreamDestination();
      const sounding = soundingNodes();
      for (const n of sounding) n.connect(audioDest);
      let videoTrack = canvas.captureStream(0).getVideoTracks()[0];
      const paced = typeof videoTrack.requestFrame === 'function';
      if (!paced) {
        videoTrack.stop();
        videoTrack = canvas.captureStream(VIDEO_FPS).getVideoTracks()[0];
      }
      const stream = new MediaStream([videoTrack, ...audioDest.stream.getAudioTracks()]);
      const type = mime.split(';')[0];
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BITRATE, audioBitsPerSecond: AUDIO_BITRATE });
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      return {
        ext: type === 'video/mp4' ? 'mp4' : 'webm', type, paced,
        start() { recorder.start(1000); },
        frame() { if (paced) videoTrack.requestFrame(); },
        stop(discard) {
          return new Promise((resolve) => {
            recorder.onstop = () => {
              for (const n of sounding) try { n.disconnect(audioDest); } catch (_) { /* gone with the context */ }
              for (const t of stream.getTracks()) t.stop();
              resolve(discard || !chunks.length ? null : new Blob(chunks, { type }));
            };
            if (recorder.state === 'inactive') recorder.onstop();
            else recorder.stop();
          });
        },
      };
    }

    // The editor's visible text and playhead outlines, drawn in page
    // coordinates (the caller maps the crop onto the canvas).
    function drawEditorText(ctx, crop) {
      const range = document.createRange();
      const styleOf = new Map();
      const style = (el) => {
        let st = styleOf.get(el);
        if (!st) {
          const cs = getComputedStyle(el);
          st = { color: cs.color, font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}` };
          styleOf.set(el, st);
        }
        return st;
      };
      ctx.textBaseline = 'middle';
      const put = (text, r, st) => {
        if (r.bottom < crop.top || r.top > crop.bottom || r.right < crop.left || r.left > crop.right) return;
        ctx.fillStyle = st.color;
        ctx.font = st.font;
        ctx.fillText(text, r.left, r.top + r.height / 2);
      };
      for (const line of editorView.contentDOM.querySelectorAll('.cm-line')) {
        const lr = line.getBoundingClientRect();
        if (lr.bottom < crop.top || lr.top > crop.bottom) continue;
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.nodeValue;
          if (!text.trim()) continue;
          const st = style(node.parentElement);
          range.selectNodeContents(node);
          const rects = range.getClientRects();
          if (rects.length === 1) { put(text, rects[0], st); continue; }
          // Soft-wrapped across lines: place it character by character.
          for (let i = 0; i < text.length; i++) {
            if (text[i] === ' ') continue;
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            put(text[i], range.getBoundingClientRect(), st);
          }
        }
      }
      const fg = getComputedStyle(document.documentElement).getPropertyValue('--foreground').trim() || '#fff';
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.5;
      for (const m of document.querySelectorAll('.cm-playheadLayer > *')) {
        const r = m.getBoundingClientRect();
        if (r.bottom < crop.top || r.top > crop.bottom) continue;
        ctx.strokeRect(r.left - 1, r.top, r.width + 2, r.height);
      }
    }

    function drawVideoFrame(ctx, title) {
      const S = VIDEO_SIZE;
      const root = getComputedStyle(document.documentElement);
      const bg = root.getPropertyValue('--background').trim() || '#000';
      const fg = root.getPropertyValue('--foreground').trim() || '#fff';
      // The crop: the editor, a VIDEO_FRAME square during the take.
      const sr = editorView.scrollDOM.getBoundingClientRect();
      const side = Math.max(1, Math.min(sr.width, sr.height));
      const crop = { left: sr.left, top: sr.top, right: sr.left + side, bottom: sr.top + side };
      const k = S / side;

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, S, S);
      const vc = document.getElementById('vizCanvas');
      if (_vizScope && vc.width > 0) {
        const vr = vc.getBoundingClientRect();
        const sx = vc.width / vr.width, sy = vc.height / vr.height;
        ctx.globalAlpha = 0.5; // as #vizCanvas is shown
        ctx.drawImage(vc, (crop.left - vr.left) * sx, (crop.top - vr.top) * sy, side * sx, side * sy, 0, 0, S, S);
        ctx.globalAlpha = 1;
      }
      if (_sourceOn) { // what the editor shows: no text while MMLisp > View > Source is off
        ctx.save();
        ctx.scale(k, k);
        ctx.translate(-crop.left, -crop.top);
        drawEditorText(ctx, crop);
        ctx.restore();
      }

      // Title and footer, each on a solid band of the background that fades
      // into the picture (stepped alpha: any theme color works, no parsing).
      const veil = (solidFrom, solidTo, fadeTo) => {
        ctx.fillStyle = bg;
        ctx.globalAlpha = 0.94;
        ctx.fillRect(0, Math.min(solidFrom, solidTo), S, Math.abs(solidTo - solidFrom));
        const steps = 16;
        for (let i = 0; i < steps; i++) {
          ctx.globalAlpha = 0.94 * (1 - (i + 1) / (steps + 1));
          const a = solidTo + ((fadeTo - solidTo) * i) / steps;
          const b = solidTo + ((fadeTo - solidTo) * (i + 1)) / steps;
          ctx.fillRect(0, Math.min(a, b), S, Math.abs(b - a) + 0.5);
        }
        ctx.globalAlpha = 1;
      };
      veil(0, 104, 160);
      veil(S, S - 84, S - 130);
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fg;
      ctx.font = "700 46px 'Open Sans', sans-serif";
      ctx.fillText(title, 44, 54, S - 88);
      ctx.globalAlpha = 0.75;
      ctx.font = "400 28px 'Open Sans', sans-serif";
      ctx.fillText(`MMLisp · ${location.host}`, 44, S - 42, S - 88);
      ctx.globalAlpha = 1;
    }

    async function startVideoExport() {
      if (_videoRec) return;
      const seconds = Math.round(Math.min(VIDEO_MAX_SEC, Math.max(1, Number(document.getElementById('videoSeconds').value) || 30)));
      window.closeInfoModal('videoModal');
      const mime = videoMimeType();
      if (!mime && !hasVideoCodecs()) { log('Video: this browser cannot record video', 'err'); return; }
      const type = hasVideoCodecs() || mime.startsWith('video/mp4') ? 'video/mp4' : mime.split(';')[0];
      const ext = type === 'video/mp4' ? 'mp4' : 'webm';
      const title = (_sourceFileName || 'untitled.mmlisp').replace(/\.[^.]*$/, '');
      // Where to save is asked now, on the Record click: a file picker needs a
      // user gesture, and the recording ends long after this one.
      let handle = null;
      if (window.showSaveFilePicker) {
        try {
          handle = await window.showSaveFilePicker({
            suggestedName: `${title}.${ext}`,
            types: [{ description: 'Video', accept: { [type]: ['.' + ext] } }],
          });
        } catch (e) {
          if (e?.name !== 'AbortError') log('Video: ' + e.message, 'err');
          return;
        }
      }
      if (!(await initAudio())) return;
      // A `:target midi` score is heard on the GM output: ready before the
      // recorder takes its node (soundingNodes); a MIDI port's sound is not
      // the page's to record.
      if (midiSound(_lastGoodIR)) {
        if (_gm) await gmReadyFor(_lastGoodIR);
        else log('Video: a :target midi score is heard on MMLisp > MIDI > Output > GM — the video has no sound otherwise', 'warn');
      }

      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = VIDEO_SIZE;
      const ctx = canvas.getContext('2d');
      let recorder = null;
      if (hasVideoCodecs()) {
        try { recorder = await codecVideoRecorder(canvas); } catch (e) { log('Video: ' + e.message, 'err'); }
      }
      if (!recorder) {
        if (!mime) { log('Video: this browser cannot record video', 'err'); return; }
        recorder = streamVideoRecorder(canvas, mime);
      }
      // The take draws the editor, so it shows the oscilloscope, on for the take
      // (the piano roll is a pane of its own, outside the frame).
      const scopeBefore = _vizScope;
      const wrap = document.getElementById('editorWrap');
      wrap.style.setProperty('--video-frame', VIDEO_FRAME + 'px');
      wrap.classList.add('video-take');
      _vizPixelRatio = VIDEO_SIZE / VIDEO_FRAME; // the canvas at the video's own scale
      setScope(true);
      resizeVizCanvas();
      editorView.requestMeasure();
      _followTake = true;
      _followHoldUntil = 0;
      const endTake = () => {
        _followTake = false;
        _vizPixelRatio = 0;
        wrap.classList.remove('video-take');
        setScope(scopeBefore);
        if (_vizScope) resizeVizCanvas();
        editorView.requestMeasure();
      };

      onStop();
      drawVideoFrame(ctx, title);
      const rec = { seconds, t0: 0, raf: 0, done: false, discard: false };
      _videoRec = rec;
      const finish = () => {
        if (rec.done) return;
        rec.done = true;
        cancelAnimationFrame(rec.raf);
        document.getElementById('recBadge').hidden = true;
        onStop();
        recorder.stop(rec.discard)
          .then((blob) => blob && saveVideoBlob(blob, `${title}.${recorder.ext}`, handle),
            (e) => log('Video: ' + e.message, 'err'))
          .finally(() => { endTake(); _videoRec = null; });
      };
      rec.finish = finish;

      await onPlay();
      if (!aiPlaying()) { // did not start (a compile error is in the log)
        rec.discard = true;
        finish();
        return;
      }
      rec.t0 = performance.now();
      recorder.start();
      document.getElementById('recBadge').hidden = false;
      const timeText = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
      const slot = 1000 / VIDEO_FPS;
      let nextAt = 0; // the next slot's time, from t0
      const frame = (ts) => {
        if (rec.done) return;
        const elapsed = performance.now() - rec.t0;
        // Slots are judged by the frame's vsync time (ts), not by when this
        // callback got to run: a callback 10 ms late would take the next
        // slot early and leave a 17 ms / 50 ms pair. A quarter vsync early
        // still counts, since 2 × 16.67 ms rounds either side of 33.33 ms.
        const at = ts - rec.t0;
        if (!recorder.paced || at >= nextAt - 4) {
          const k = Math.max(0, Math.floor((at + 4) / slot));
          drawVideoFrame(ctx, title);
          recorder.frame(k);
          nextAt = (k + 1) * slot;
        }
        document.getElementById('recTime').textContent = `${timeText(elapsed)} / ${timeText(seconds * 1000)}`;
        if (elapsed >= seconds * 1000 || !aiPlaying()) { finish(); return; }
        rec.raf = requestAnimationFrame(frame);
      };
      rec.raf = requestAnimationFrame(frame);
      log(`Recording ${seconds}s of video…`, 'info');
    }

    function stopVideoExport() {
      _videoRec?.finish?.();
    }

    // Into the file picked on Record, or — without a picker — as a download,
    // which needs no gesture.
    async function saveVideoBlob(blob, name, handle) {
      try {
        if (handle) {
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
        } else if (!(await deliverFile(blob, name))) {
          return;
        }
        log(`Exported ${handle?.name || name} (${(blob.size / 1e6).toFixed(1)} MB)`, 'info');
      } catch (e) {
        log('Video save failed: ' + e.message, 'err');
      }
    }

    window.openVideoExport = openVideoExport;
    window.startVideoExport = startVideoExport;
    window.stopVideoExport = stopVideoExport;

    async function saveFile() {
      if (_sourceDir?.bundle) return saveWithFiles();
      if (!_sourceHandle) {
        await saveFileAs();
        return;
      }
      const src = editorView.state.doc.toString();
      const writable = await _sourceHandle.createWritable();
      await writable.write(src);
      await writable.close();
      _docDirty = false;
      setSourceContextFromHandle(_sourceHandle);
      log('Saved ' + (_sourceFileName || 'untitled.mmlisp'), 'info');
      await offerMucomPcmWav(_sourceHandle);
    }

    // A score about to be replaced whole asks first when it has unsaved edits
    // — the draft follows the editor, so nothing else would bring them back.
    // In a lesson that is the score set aside, not the step's copy. `next`:
    // the file that replaces it, or `text` (ui-texts.js) says what does.
    // True: go ahead. Asked where an open starts, before it moves the
    // folder; asked again on the way in, it remembers the edits already let
    // go, so one open asks once.
    let _replaceAgreed = null; // the text whose edits may go
    function mayReplaceDoc(next, text = 'replace-file') {
      const doc = _lesson ? _lesson.aside : currentDocument();
      if (!doc.dirty || doc.state.doc === _replaceAgreed) return true;
      if (!window.confirm(uiText(text, { name: doc.name || 'untitled.mmlisp', next }))) return false;
      _replaceAgreed = doc.state.doc;
      return true;
    }

    // File > New: the machines, the default first, each with what it has
    // (machineSummary) and a tour of it; the tutorial below. A machine
    // clicked is the new score. The first launch, with no score to come back
    // to, opens here: the way in for someone who has not seen the app.
    async function openNewScore() {
      closeMenus();
      const rank = ([name, t]) => (name === DEFAULT_TARGET ? '' : t.system);
      const machines = Object.entries(TARGETS).sort((a, b) => rank(a).localeCompare(rank(b), 'en'));
      let lessons = [];
      try { lessons = await loadLessons(); } catch (_) { /* the list stands without the tours */ }
      const list = document.getElementById('newMachines');
      list.replaceChildren(...machines.map(([name, t]) => {
        const row = document.createElement('div');
        row.className = 'new-machine';
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'new-machine-pick';
        pick.append(Object.assign(document.createElement('b'), { textContent: t.system }),
          Object.assign(document.createElement('span'), { textContent: machineSummary(name) }));
        pick.onclick = () => { closeInfoModal('newModal'); newFile(name); };
        row.append(pick);
        const li = lessons.findIndex((l) => l.group && l.id === name); // its tour, under Machines
        if (li >= 0) {
          const tour = document.createElement('button');
          tour.type = 'button';
          tour.className = 'lib-chip';
          tour.textContent = 'Tour';
          tour.title = `What the ${t.system} has that the others lack, a step at a time`;
          tour.onclick = () => { closeInfoModal('newModal'); openGuideAt(li, 0); };
          row.append(tour);
        }
        return row;
      }));
      document.getElementById('newTutorial').onclick = () => {
        closeInfoModal('newModal');
        openGuideAt(...(firstUndone(lessons, _lessonProgress.done) ?? [0, 0]));
      };
      openInfoModal('newModal');
      list.querySelector('.new-machine-pick')?.focus();
    }
    window.openNewScore = openNewScore;
    document.getElementById('newModal').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeInfoModal('newModal'); }
    });
    // A step of the Guide, its tab in view.
    async function openGuideAt(li, si) {
      await openLessons();
      await startLesson(li, si);
    }

    function newFile(target = DEFAULT_TARGET) {
      if (!mayReplaceDoc(null, 'replace-new')) return;
      const source = newScoreSource(target);
      replaceScore({ text: source, resume: false }); // (the folder belonged to the score we just left)
      refreshImportsAndCompile(); // a new score imports the preset sets
    }

    // A score replaced whole — New, Open, Open Recent, a drop, Library's Open, a
    // shared link, a song import: the old one stops, and the panel starts
    // fresh — the mixer (mute, solo, channel vol, MASTER), the Dynamic
    // Parameters and the channel pick. They are kept by name, and belong to
    // the score they were set for. The caller's setEditorDoc then re-reads
    // the FM panel's def-at-cursor from the new document.
    // The editor's score replaced — by a file, an import, the Library's, a
    // share link's, a new one, a lesson's copy. One order for every entry: the
    // run and the last score's state down, its folder and the files held for
    // it as the entry says, the new score's file and names, then the document.
    //   text / state  the document (a state kept with its history: a lesson's)
    //   handle, name  its file, and the name it shows
    //   path          the name it compiles under (the Library's: its path there)
    //   irUrl         a binary .mmb, played from its URL
    //   folder        'keep' (the entry settled it), 'held' (the folder stays,
    //                 the files held for the last score go), 'clear', or the
    //                 folder the score opens in
    //   bank          an import's samples held in memory; left out, the last
    //                 score's is let go; 'keep' for the same score set aside
    //                 and put back (a lesson)
    //   draft         false: looked at, not yet the draft (a share link's)
    //   resume        false: the user took over — nothing starts on its own
    function replaceScore({ text = null, state = null, handle = null, name = null, path = name ?? 'untitled.mmlisp', irUrl = null,
      folder = 'clear', bank = null, timingSong = null, dirty = false, draft = true, resume = true }) {
      if (!resume) {
        stopLibraryPreview();
        cancelResume();
      }
      resetForNewScore();
      if (folder === 'held') forgetHeldFiles();
      else if (folder !== 'keep') clearSourceDir();
      if (folder && typeof folder === 'object') setSourceDir(folder);
      _sourceHandle = handle;
      _sourceFileName = name;
      currentIrURL = irUrl;
      _lastFileName = path;
      if (bank !== 'keep') {
        _mucomPcm = bank; // for File ▸ Export ▸ Imported…, and Save
        _mucomPcmUnsaved = !!bank;
        // A decoded bank has no file on disk yet: it answers the bare name
        // `:file` resolves to, so the song plays at once.
        if (bank) _pcmSampleCache.set(bank.wavFile, { data: bank.mono, sampleRate: bank.rate });
      }
      if (state) {
        putEditorState(state);
        _docDirty = dirty;
        updateDocName();
      } else {
        setEditorDoc(text, timingSong);
      }
      if (!draft) {
        clearTimeout(_draftTimer);
        _draftTimer = null;
      }
    }

    function resetForNewScore() {
      _openReplaced = true;
      _lastGoodIR = null; // the score it replaces must not be what plays on
      _lastSourceMap = null;
      stopPlayback();
      _mucomSong = null; // a .dat / .bin applied now belongs to the new document, not the song before
      _mutedChannels.clear();
      _soloChannels.clear();
      selectedChannel = null;
      selectedCh = null;
      // A dimmed editor keeps what it showed, of this score: not of the last.
      _editorKind = null;
      _vecSubject = _pcmSubject = _pcmWave = _pcmCompiled = _fmShownRegs = _fmCopied = _cursorSubjectKey = _paramSubjectKey = null;
      _vecActive = _pcmActive = false;
      document.getElementById('fmParamStatus').textContent = '';
      document.getElementById('fmPencil').hidden = true;
      // The old score's channels and slots come down now; the new score's go
      // up when it compiles (buildChStrips / renderDynParams in applyCompile).
      buildChStrips(null);
      renderDynParams(null);
    }

    // The current source's compile is refreshImportsAndCompile alone: the one
    // road by which the editor's score becomes the build (its imports read
    // first). It logs diagnostics, updates _lastGoodIR / _lastSourceMap on
    // success, and returns { ir, ok }. It does NOT apply to the running
    // player — callers decide (see buildAction).
    let _lastWarnSig = '';

    // A text compiled to be read, not built — the page's one call into the
    // compiler (tools `check:owners` holds it to this function), so no entry
    // compiles with options of its own. `midi`: as a MIDI reading compiles
    // (midi-plan.js compileForMidi: the voices kept, no voice hoist).
    function compileText(src, name, imports, { midi = false } = {}) {
      return midi ? compileForMidi(src, name, { imports }) : compileMMLisp(src, name, { imports });
    }
    // The editor's score where it stands, on its imports as last read
    // (_importSources follows the score's import list and its folder): what
    // an input answers with at once — a key, a probe, an edit just made.
    function compileDoc({ src = editorView.state.doc.toString(), midi = false } = {}) {
      return compileText(src, _lastFileName, _importSources, { midi });
    }
    // The same for a command (an export, the AI's diagnostics): the imported
    // files read again first, as a Build reads them.
    async function compileDocFresh({ src = editorView.state.doc.toString(), midi = false } = {}) {
      await refreshImportSources(src);
      return compileDoc({ src, midi });
    }

    // The compile, off the page's thread (src/app/compile-worker.js): on a long
    // score it held up Build, Play and a drag's hot-swap. One at a time, in the
    // order asked, so each compiles the document of its turn, as a synchronous
    // compile did. Where no worker starts it runs here.
    let _compileWorker;           // undefined: not tried yet; null: unavailable
    let _compileId = 0;
    const _compilePending = new Map(); // id → { resolve, reject, here }
    function compileOffThread(src, name, imports, kind = 'compile', extra = {}) {
      const here = () => kind === 'logical'
        ? { notes: layeredNotes(src, { filename: name, imports }), forms: channelForms(src) }
        : kind === 'midi' ? { plan: midiPlanOf(src, name, imports, extra.vals) }
        : compileText(src, name, imports);
      if (_compileWorker === undefined) {
        try {
          _compileWorker = new Worker('./src/app/compile-worker.js', { type: 'module' });
          _compileWorker.onmessage = (e) => {
            const p = _compilePending.get(e.data.id);
            if (!p) return;
            _compilePending.delete(e.data.id);
            if (e.data.error) p.reject(new Error(e.data.error));
            else p.resolve(e.data);
          };
          _compileWorker.onerror = () => {
            _compileWorker.terminate();
            _compileWorker = null;
            for (const p of _compilePending.values()) p.here();
            _compilePending.clear();
          };
        } catch (_) { _compileWorker = null; }
      }
      if (!_compileWorker) return Promise.resolve().then(here);
      return new Promise((resolve, reject) => {
        const id = ++_compileId;
        const p = { resolve, reject, here: () => { try { resolve(here()); } catch (e) { reject(e); } } };
        _compilePending.set(id, p);
        try { _compileWorker.postMessage({ id, src, name, imports, kind, ...extra }); }
        catch (_) { _compilePending.delete(id); p.here(); }
      });
    }
    // The edits made while a compile runs, so what it built is placed on the
    // document as it is now (the playhead, the bar markers).
    let _compileRec = null; // { doc, changes }
    let _compileChain = Promise.resolve();
    // A compile asked for but not started yet: later asks share it, as it reads
    // the document when its turn comes — so a value drag on a slow machine does
    // not queue one compile per step and play them all out after the drag.
    let _compileQueued = null;
    function refreshImportsAndCompile() {
      if (_compileQueued) return _compileQueued;
      const run = _compileChain.then(async () => {
        if (_compileQueued === run) _compileQueued = null;
        const epoch = _docEpoch;
        let rec = null;
        try {
          // Reading the imports parses the score: an unclosed ( fails here,
          // and says so as the compile's error.
          await refreshImportSources(editorView.state.doc.toString());
          if (epoch !== _docEpoch) return { ir: null, ok: false };
          const doc = editorView.state.doc;
          const src = doc.toString();
          rec = { doc, changes: null };
          _compileRec = rec;
          const result = await compileOffThread(src, _lastFileName, _importSources);
          if (epoch !== _docEpoch) return { ir: null, ok: false };
          return applyCompile(src, result, rec);
        } catch (e) {
          log('[compile] ' + e.message, 'err');
          return { ir: null, ok: false };
        } finally {
          if (_compileRec === rec) _compileRec = null;
        }
      });
      _compileQueued = run;
      _compileChain = run.catch(() => {});
      return run;
    }

    // A compile's result onto the page: diagnostics, the last good IR, the
    // strips, the time bar, the playhead's anchor. `rec` is the document it
    // was compiled from and the edits since (null: compiled just now).
    function applyCompile(src, { ir, diagnostics, sourceMap }, rec) {
      if (_lesson) lessonCompiled(src, ir, diagnostics);
      // The machine the panel is built for: what a build says, so the Library
      // moves with the mixer and the FM panel, not ahead of them as the text
      // is typed. It changes only when the machine does, and what reads it
      // redraws then (builtTargetChanged).
      const built = ir ? targetProfile(ir.metadata?.target).name : _builtTarget;
      if (built !== _builtTarget) {
        _builtTarget = built;
        builtTargetChanged();
      }
      const sampleDefs = Array.isArray(ir?.metadata?.samples) ? ir.metadata.samples : [];
      // A preset set's samples are served from the site root, so they resolve
      // whether or not the score has been saved anywhere. So do those of a
      // score from the served tree (the Library, a share link): its compile name
      // is its path there, and its samples resolve against its folder.
      // And a sample already held in memory (a mucom88 bank's wav, seeded at
      // import) plays without any path resolving at all.
      // A built-in ROM rhythm sound (pc88, no :file) has nothing to load.
      const hasSamples = sampleDefs.some((d) => {
        const path = d.resolvedFile ?? d.file ?? '';
        return path && !/^presets\//.test(path) && !_pcmSampleCache.has(path);
      });
      const hasSavedBase = Boolean(_sourceHandle) || Boolean(currentIrURL) ||
        Boolean(_sourceDir) || _lastFileName.includes('/');
      updateFolderAccessPrompt(src, hasSamples, sampleDefs);
      // Without a folder picker the Load button above says what is missing.
      if (hasSamples && !hasSavedBase && typeof window.showDirectoryPicker === 'function') {
        if (!_unsavedSamplePathWarned) {
          log('Sample paths may not resolve reliably until this source is saved (File > Save As...)', 'err');
          _unsavedSamplePathWarned = true;
        }
      } else {
        _unsavedSamplePathWarned = false;
      }
      // Warnings are logged too: a typo the compiler drops (a bad :step, an
      // echo with nothing to replay) must not go unseen. A compile that says
      // the same as the last one stays quiet (a value drag recompiles every
      // 140 ms); Build clears the memory, so it always says them. An unsaved
      // score's relative sample paths are said once, above.
      const warns = diagnostics.filter(d => d.severity === 'warning' && d.code !== 'W_SAMPLE_BASE_UNKNOWN');
      const warnSig = warns.map(d => diagnosticText(d, 'W')).join('\n');
      if (warnSig !== _lastWarnSig) {
        for (const d of warns) logDiagnostic(d, 'W', 'warn');
        _lastWarnSig = warnSig;
      }
      const errors = diagnostics.filter(d => d.severity === 'error');
      if (errors.length > 0) {
        for (const d of errors) logDiagnostic(d, 'E', 'err');
        return { ir: null, ok: false };
      }
      _lastGoodIR = ir;
      _lastGoodSrc = src;
      _irSource.set(ir, { src, name: _lastFileName, imports: _importSources });
      if (_midiOutRun) requestMidiPlan(ir); // ahead of its Play or swap
      _lastSourceMap = sourceMap;
      applyTargetUi(ir);
      keysFollowTarget(ir);
      buildChStrips(ir);
      renderDynParams(ir);
      if ((_vizRoll || _vizScope) && _fmLiveRaf == null) rebuildVizNotes(); // refresh viz cells while editing stopped
      // When not playing, show the score's starting tempo (the loop drives it
      // live) and measure TIME's bar for it.
      if (_fmLiveRaf == null) {
        showControl(_panelCtl.get('tempo'), irInitialBpm(ir));
        refreshTimeBar(ir);
      }
      // Anchor playhead highlights to the document this IR was compiled from.
      // Later edits (without rebuild) are mapped from here so highlights track
      // the text. Edits compose into the field even while stopped.
      flushPlayheadFx(); // the old build's positions resolve against its own doc
      const base = rec && rec.doc !== editorView.state.doc ? rec : null;
      editorView.dispatch({ effects: setPlayheadBase.of(base) });
      // Re-anchor bar markers ( | ) to the just-compiled document too.
      refreshBarMarkers(base);
      return { ir, ok: true };
    }

    // Flash the text background to confirm a build. Toggle off→on (each a no-op
    // dispatch) so the layer rebuilds its markers and the CSS animation restarts
    // on repeated builds; clear shortly after so lines scrolled into view later
    // don't re-flash.
    let _buildFlashTimer = null;
    function flashBuild(range = null) {
      if (!editorView) return;
      _buildFlashRange = range;
      _buildFlashOn = false;
      editorView.dispatch({});
      _buildFlashOn = true;
      editorView.dispatch({});
      clearTimeout(_buildFlashTimer);
      _buildFlashTimer = setTimeout(() => {
        _buildFlashOn = false;
        editorView.dispatch({});
      }, 350);
    }

    // Manual build (Tools > Build / Cmd-Ctrl+B): compile, then — if playing —
    // apply gaplessly at the next bar boundary. Errors keep the last good IR.
    async function buildAction() {
      _lastWarnSig = '';
      const { ir, ok } = await refreshImportsAndCompile();
      if (!ok) return;
      flashBuild();
      // (The files may have changed on disk: a Build always bakes the samples.)
      const did = await swapRun(ir, { sync: 'always' });
      if (did === 'swapped') log('Built — applies at next bar', 'info');
      // Backend without gapless swap (MMLispDRV reference): keep the built IR;
      // it applies on the next Play.
      else if (did === 'kept') log('Built — restart playback to apply (MMLispDRV backend)', 'info');
      else if (did === 'none') log('Built', 'info');
    }

    // What a score plays of its samples, and how they are baked: two IRs with
    // the same key bake the same bank from the same files.
    const _sampleKeys = new WeakMap(); // IR → its key
    function sampleKey(ir) {
      if (!ir) return null;
      if (_sampleKeys.has(ir)) return _sampleKeys.get(ir);
      const played = new Set();
      for (const t of ir?.tracks ?? []) for (const ev of t.events ?? []) if (ev.args?.sample != null) played.add(`${ev.cmd} ${JSON.stringify(ev.args)}`);
      const key = JSON.stringify([ir.metadata?.target, ir.metadata?.samples, ir.metadata?.pcmVoices, ir.metadata?.frameHz, [...played].sort()]);
      _sampleKeys.set(ir, key);
      return key;
    }

    // A run's score swapped for a new build of it, gapless at the next bar —
    // a Build's, or a value's drag. One order for both: another machine is
    // another synth, so the run stops and plays again from the top; the new
    // IR's samples go first (sync 'always', or 'changed': only when what the
    // score plays of them did); then, if this is still the last swap asked
    // for and still that run, the swap — of what the run plays, the song or
    // an effect alone. Says what it did: 'restarted', 'swapped', 'kept' (a
    // backend with no swap), 'none' (nothing runs), 'stale'.
    let _swapEpoch = 0;
    async function swapRun(ir, { sync = 'always' } = {}) {
      const run = player, request = ++_swapEpoch;
      if (!run) return 'none';
      if (typeof run.swapAtNextBar !== 'function') return 'kept';
      const machineOf = (x) => targetProfile(x?.metadata?.target).name;
      // The effect a run plays alone, by its name: a build may have moved its index.
      const seWas = _runSe == null ? null : _runIr?.tracks.find((t) => t.se?.index === _runSe)?.se.name;
      const se = _runSe == null ? null : ir.tracks.find((t) => t.se && t.se.name === seWas)?.se.index ?? _runSe;
      if (run.playedIr?.() && machineOf(run.playedIr()) !== machineOf(ir)) {
        // No gapless swap across machines: the old chip's sounding notes
        // would hang over.
        const wasPlaying = run.isPlaying();
        onStop();
        log(`Built — the target is now ${machineOf(ir)}`, 'info');
        if (wasPlaying) await onPlay(null, { se }); // what was playing: the song, or an effect
        return 'restarted';
      }
      const current = () => request === _swapEpoch && player === run;
      // (Against the build whose samples the run last took — a swap that
      // went stale after its bake left them there — not the one it plays.)
      if (sync === 'always' || sampleKey(ir) !== sampleKey(_runBankIr)) {
        // The samples first: a swap that lands before its bank (or the
        // ADPCM-B's RAM) would play its first notes on the old one.
        _runBankIr = null; // until it is whole
        try {
          await syncPcmBankToWorklet(ir, run, current, { keep: run.isPlaying?.() });
          if (current()) _runBankIr = ir;
        } catch (e) {
          log('PCM sync failed: ' + e.message, 'err');
        }
      }
      if (!current()) return 'stale';
      run.swapAtNextBar(ir, { se }); // paused: loaded, and Resume plays it
      _runSe = se;
      _runIr = ir;
      _runSrc = _irSource.get(ir)?.src ?? _lastGoodSrc;
      return 'swapped';
    }

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------
    let audioCtx = null;
    let workletNode = null;
    let _initAudioPromise = null;
    let player = null;
    let currentIrURL = null;
    // The page's channels — what a strip selects, the panel edits and the keys
    // play — one object each, compared by identity: an FM channel by its
    // number on the chip (as many as the most a target has, targets/), a tone
    // lane by the IR player's (targets.js toneLaneOf: the PSG's tones, its
    // noise, the wave channels), and the one sample voice the keys audition.
    // The player is handed `ch` / `lane`; nothing reads a kind off a number.
    const FM_SLOTS = Array.from(
      { length: Math.max(...Object.values(TARGETS).flatMap((t) => t.headsOfKind('fm').map((h) => t.channels[h].voice + 1))) },
      (_, ch) => ({ kind: 'fm', ch, label: `F${ch + 1}` }));
    const TONE_SLOTS = Array.from({ length: TONE_LANES },
      (_, lane) => ({ kind: 'tone', lane, label: ['S1', 'S2', 'S3', 'N1', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'N5', 'N6', 'V1', 'V2', 'VS', 'M1', 'M2', 'B1', 'B2', 'B3', 'BN', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'][lane] ?? '' }));
    const NOISE_SLOT = TONE_SLOTS[toneLaneOf({ part: { kind: 'noise' } })]; // one channel: the keys play it alone
    const PCM_SLOT = { kind: 'pcm', label: '' };
    let selectedCh = null;                 // the selected strip's FM or tone slot, or null — drives the FM param panel
    let selectedChannel = null;            // head of the selected strip (e.g. "fm3-1", "pcm1"), or null: none is selected
                                           // (a PCM strip leaves selectedCh null, so test this one for "none")
    const CURSOR_DEF_PREVIEW_CH = FM_SLOTS[0]; // where a cursor FM def is auditioned (incl. its op mask)
    const PCM_PREVIEW_CH = PCM_SLOT;        // the keyboard's target while the cursor is on a sample def
    const isFmSlot = (slot) => slot?.kind === 'fm';
    const isToneSlot = (slot) => slot?.kind === 'tone';
    let _pcmCursorDef = null;               // name of the sample def under the cursor
    let _prevFmParamMode = null;            // previous getFmParamMode(), to detect entering cursor-def
    let _prevCursorDefKey = null;           // identity of the def under the cursor, to detect switching defs
    let _paramSubjectKey = null;            // mode|def|channel the FM panel last showed (syncParamUI)
    // The panel's subject is what was touched last: a strip (selectCh), or the
    // def / vector the cursor went into. The cursor leads from entering one
    // until it leaves it, and then a selected strip leads again.
    let _subjectFrom = 'strip';             // 'strip' | 'cursor'
    let _cursorSubjectKey = null;           // the def / vector under the cursor, to see it entered
    let _editorKind = null;                 // 'fm' | 'vector' | 'pcm': the one editor shown (null: the target's own)
    let _vecSubject = null;                 // the vector editor's subject (edit-tools.js vectorAt), shown even dimmed
    let _vecActive = false;                 // the vector subject is the panel's now (not dimmed)
    let _vecEditor = null;                  // the vector editor (src/editor/vector-editor.js), once its section is built
    let _importList = null;                 // the score's (import …) paths as last read (syncImportList)
    let _libLoaded = null;                  // the Library's rows, as read (showLibraryItems)
    let _libTarget;                         // the machine they are marked for (_builtTarget)
    let _builtTarget = DEFAULT_TARGET;      // the machine of the last good build (applyCompile)
    // What follows the built machine: the Library's marks, its ports and its
    // previews. A hidden Library catches up when shown (libraryStale).
    function builtTargetChanged() {
      if (libraryShown()) showLibraryItems();
    }
    let _libImports = null;                 // the imports that are read against
    let _pcmSubject = null;                 // the sample editor's subject (pcmSubjectOf), shown even dimmed
    let _pcmActive = false;                 // the sample subject is the panel's now (not dimmed)
    let _pcmEditor = null;                  // the sample editor (src/editor/pcm-editor.js), once its section is built
    let _pcmCompiled = null;                // { doc, metadata }: the score's samples, last asked (compiledSamples)
    let _pcmWave = null;                    // the wave it has, baked (requestPcmWave)
    let _fxShown = null;                    // { name, tab, key }: the def the effect tabs show, the tab open (null: none), what is built (syncPcmFx)
    let _fxCursorAt = null;                 // the effect the cursor was in last: entering one opens its tab
    let _fxOwnEdit = false;                 // the tabs wrote the text: the cursor's effect is re-read, not entered
    let _fmShownRegs = null;                // the FM editor's last subject's registers, kept while dimmed
    let _fmCopied = null;                   // its cursor def, if it was one: what a dimmed Copy copies
    const _mutedChannels = new Set();      // muted channel names (heads)
    const _soloChannels = new Set();       // soloed channel names (heads)
    let _chStripModel = [];                // [{ head, label, trackIndex, slot }] built from the current IR
    const _panelCtl = new Map();           // the panel's controls: id → { c, show, idle, shown, held } (panelControl)
    const _heldRegs = new Map();           // the FM channel's registers a slider holds: id → control
    // The song-wide sliders. TEMPO's slider covers a common range; its number
    // shows the tempo the score may push past it.
    {
      const word = (id, show, idle) => panelControl({ id, kind: 'word', word: id }, show, idle);
      const slider = (slId, valId) => (v) => setSlider(slId, valId, v);
      word('MASTER', slider('sl-master', 'val-master'), () => VOL_UNITY);
      word('tempo', (bpm) => {
        const r = Math.round(bpm);
        setSlider('sl-tempo', 'val-tempo', Math.max(20, Math.min(400, r)));
        setValueTextById('val-tempo', r);
      }, () => irInitialBpm(_lastGoodIR));
      // The chip's LFO is the song's, not a channel's.
      word('LFO_RATE', slider('sl-lfo', 'val-lfo'), () => 0);
      word('LFO_FREQ', slider('sl-lfo-freq', 'val-lfo-freq'), () => 0);
      word('LFO_PMD', slider('sl-lfo-pmd', 'val-lfo-pmd'), () => 0);
      word('LFO_AMD', slider('sl-lfo-amd', 'val-lfo-amd'), () => 0);
      // The OPM LFO's waveform names (language.md §19 x68k, :lfo-wave).
      const LFO_WAVES = ['saw', 'square', 'triangle', 'noise'];
      word('LFO_WAVE', (v) => {
        setSlider('sl-lfo-wave', 'val-lfo-wave', v);
        setValueTextById('val-lfo-wave', LFO_WAVES[v] ?? v);
      }, () => 0);
    }
    let _fmSliderCache = {};               // last-applied FM panel slider values (change detection for live refresh)
    let _libraryScorePlayer = null;          // the score or snippet Library ▶ is playing
    let _libraryScorePath = null;
    let _libraryPlayEpoch = 0;               // the latest ▶ asked for (playLibrarySource)
    let _fmLiveRaf = null;                  // requestAnimationFrame id for the playback refresh loop
    let _fmLiveLast = 0;                    // last live-tick timestamp (throttle)
    let _fmPanelDragging = false;           // dragging an FM-panel slider → don't let the loop overwrite it
    let _sourceOn = true;                  // MMLisp > View > Source: the score's text shows
    let _vizRoll = false;                  // the piano roll's pane is open
    let _vizScope = false;                 // the oscilloscope draws behind the editor
    let _vizPixelRatio = 0;                // a video take's canvas scale (0: the screen's devicePixelRatio)
    let _chVuEls = new Map();              // head → .ch-vu element (cached for the VU loop)
    let _fmCursorDefContext = null;
    let _stepInputEnabled = false;
    let _kbBaseOctave = 3;
    const _kbPointerMap = new Map();
    const _kbPhysicalMap = new Map();      // physical-keyboard note down: e.code → { slot, midi }
    let _lastPreviewMidi = 60;             // last previewed pitch (initial C4 = MIDI 60)
    let _algPreviewTimer = null;           // fixed-gate timer for the algorithm-diagram tap preview
    const PREVIEW_GATE_MS = 600;           // tap-preview note length (long enough to hear sustain/release)
    // MIDI input (src/midi/midi-input.js). Set up by initMidi() once prefs exist.
    let _midi = null;                      // createMidiInput(), made on first enable
    let _midiVelocity = false;             // key velocity → preview :vel and step input
    let _midiLearn = false;                // MIDI Learn: click a slider, move a knob
    let _midiLearnTarget = null;           // the slider the next CC is assigned to
    let _midiCcMap = {};                   // "ch:cc" → slider key (pref 'midiCc')
    let _midiDevices = '';                 // last logged device list
    const _midiHeld = new Map();           // MIDI note → { voice } while the key is held
    const _midiCcPending = new Map();      // slider key → latest CC value, applied once per frame
    let _midiCcRaf = 0;
    let _stepLastVel = null;               // the :vel step input last wrote (MIDI Velocity)
    let _stepOct = null;                   // octave in force after the last step
    let _stepPos = -1;                     // where that step left the cursor
    // Physical-keyboard piano, single-row DAW layout, keyed by e.code (layout-independent).
    // Semitone offset above the base octave's C.
    const KB_PHYSICAL_LAYOUT = {
      KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
      KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
      KeyP: 15, Semicolon: 16,
    };

    const KB_MIN_BASE_OCT = 1;
    const KB_MAX_BASE_OCT = 6;
    const _kbPcLikeQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const KB_WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
    const KB_BLACK_DEFS = [
      { semitone: 1, whiteAfter: 1 },
      { semitone: 3, whiteAfter: 2 },
      { semitone: 6, whiteAfter: 4 },
      { semitone: 8, whiteAfter: 5 },
      { semitone: 10, whiteAfter: 6 },
    ];

    // On startup: the score being edited last time (its draft), else the
    // template — or, over either, the score a share link carries. Its imports
    // are fetched, so the compile waits for the rest of this module to have run.
    const _draft = loadDraft();
    if (_draft) {
      _sourceFileName = _draft.name || null;
      _lastFileName = _draft.path || _sourceFileName || 'untitled.mmlisp';
    }
    setEditorDoc(_draft ? _draft.src : newScoreSource(DEFAULT_TARGET));
    if (_draft?.dirty) markDocDirty();
    queueMicrotask(async () => {
      if (!location.hash) {
        if (_draft) log('Restored ' + (_draft.name || 'the unsaved score') + ' from last time', 'info');
        else openNewScore(); // the first launch
        await restoreDraftFiles();
        return refreshImportsAndCompile();
      }
      // A shared link over edits not saved asks, as every open does — once
      // the page shows; kept, the draft stands and the link is let go.
      setTimeout(async () => {
        if (mayReplaceDoc(null, 'replace-shared')) return loadSharedFromHash();
        window.history.replaceState(null, '', location.pathname + location.search); // `history` is CodeMirror's here
        log('Restored ' + (_draft.name || 'the unsaved score') + ' from last time', 'info');
        await restoreDraftFiles();
        return refreshImportsAndCompile();
      });
    });
    // A share's files as the folder its score opens in, read in memory
    // (share-files.js): `bundle` keeps the bytes for the draft and Save,
    // `score` the path the score was carried at.
    async function sharedFolder(bytes, name) {
      const score = (name || 'untitled.mmlisp').split('/').pop();
      const folder = await folderFromArchive(new Blob([bytes]), { name: `${score.replace(/\.mmlisp$/i, '')} (shared)` });
      return Object.assign(folder, { bundle: bytes, score });
    }
    // The files the draft's shared score came with, as its folder again.
    async function restoreDraftFiles() {
      if (!_draft?.files) return;
      const bytes = await loadDraftFiles();
      if (!bytes || (typeof _draft.files === 'number' && bytes.length !== _draft.files)) return; // another score's
      try {
        setSourceDir(await sharedFolder(bytes, _draft.name));
        _draftBundle = bytes;
        await refreshFolderFiles();
      } catch (e) {
        log('The shared files kept with the draft could not be read (' + e.message + ')', 'err');
      }
    }
    window.addEventListener('hashchange', () => { if (mayReplaceDoc(null, 'replace-shared')) loadSharedFromHash(); });

    // -----------------------------------------------------------------------
    // Logging / status
    // -----------------------------------------------------------------------
    const logEl = document.getElementById('log');
    function log(msg, cls = '') {
      const d = document.createElement('div');
      if (cls) d.className = cls;
      d.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
      logEl.appendChild(d);
      logEl.scrollTop = logEl.scrollHeight;
      return d;
    }
    // A compile's diagnostic, its place in the score a click away: the line
    // takes the cursor there. One from an imported file names the file, and
    // its place is that file's, not the editor's.
    const diagnosticText = (d, tag) =>
      `[${tag}] ${d.code} ${d.file ? d.file + ' ' : ''}${d.track || 'global'}:${d.line}:${d.column} ${d.message}`;
    function logDiagnostic(d, tag, cls) {
      const row = log(diagnosticText(d, tag), cls);
      if (d.file) return;
      row.classList.add('log-at');
      row.title = 'Go to it in the source';
      row.onclick = () => goToSource(d.line, d.column);
    }
    function goToSource(line, column) {
      const doc = editorView.state.doc;
      const at = doc.line(Math.min(Math.max(line, 1), doc.lines));
      const pos = Math.min(at.from + Math.max(column, 1) - 1, at.to);
      editorView.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
      editorView.focus();
    }
    // -----------------------------------------------------------------------
    // Panel toggle
    // -----------------------------------------------------------------------
    const _isMobile = window.matchMedia('(max-width: 480px)').matches;
    const _panelEl = document.getElementById('rightPanel');
    let _panelOpen = !_isMobile;

    function applyPanelState() {
      _panelEl.classList.toggle('collapsed', !_panelOpen);
      renderLessons(); // the bar over the editor stands in for a closed panel
      if (!_isMobile) {
        requestAnimationFrame(() => editorView.requestMeasure());
      }
    }

    applyPanelState();

    function togglePanel() {
      _panelOpen = !_panelOpen;
      applyPanelState();
      if (!_panelOpen) stopLibraryPreview();
      updateLibraryKeys(); // the keys play Library's pick only while it shows
    }
    window.togglePanel = togglePanel;

    // Collapse / expand a rack section by clicking its title.
    document.getElementById('rightPanelBody')?.addEventListener('click', (e) => {
      const title = e.target.closest('.rack-title');
      if (!title) return;
      title.parentElement.classList.toggle('collapsed');
      if (title.hasAttribute('aria-expanded')) title.setAttribute('aria-expanded', String(!title.parentElement.classList.contains('collapsed')));
    });

    // -----------------------------------------------------------------------
    // Channel strips: mute / solo (driven by the compiled score)
    // -----------------------------------------------------------------------
    // Score channel name (head) → short strip label: the name's first letter
    // and its numbers ("fm3-1" → "F3-1", "sqr2" → "S2"); the CSM strip is
    // "CSM", the one noise is "N1"; a channel its target labels has that
    // label (the Famicom's expansions: "vrc6-sqr1" → "V1", targets/fc.js).
    function channelLabelOf(head) {
      const label = channelVoice(head)?.label ?? (head === 'fm3-csm' ? 'csm' : head === 'noise' ? 'n1'
        : head.replace(/^([a-z])[a-z]*/, '$1'));
      return label.toUpperCase();
    }

    // Per-head routing, computed once per strip:
    //  - volKind/volIndex: where the live vol fader writes (FM channel / PSG ch /
    //    PCM track). fm3, fm3-1..4 and fm3-csm all share hardware FM3.
    //  - slot: the page's channel the strip selects (FM_SLOTS / TONE_SLOTS),
    //    null for a sample voice. csm edits CH3, the voice it keys.
    // A head's place on the chip, from the score's target (targets/): its
    // part's kind and the voice index — the FM channel, the PSG channel, the
    // PCM slot. Null for a name the target has no channel of.
    function channelVoice(head) {
      return targetProfile(_lastGoodIR?.metadata?.target).channels[head] ?? null;
    }
    const isFmVoice = (c) => c?.part.kind === 'fm';
    const isPsgVoice = (c) => toneLaneOf(c) != null; // a tone lane's: the PSG's, a wave channel
    function channelRouting(head) {
      const c = channelVoice(head);
      if (c?.part.kind === 'sample') return { volKind: 'pcm', volIndex: null, slot: null };
      // The IR player's PSG lane: a tone's voice, the noise's lane 3.
      if (isPsgVoice(c)) return { volKind: 'psg', volIndex: toneLaneOf(c), slot: TONE_SLOTS[toneLaneOf(c)] };
      const fm = isFmVoice(c) ? c.voice : null;
      return { volKind: 'fm', volIndex: fm, slot: fm == null ? null : FM_SLOTS[fm] };
    }

    // Build the strip model from the IR's used channels, in the target's
    // channel order (targets/). fm3-csm-rate (Timer-A control) has no strip of
    // its own — it folds into the single "fm3-csm" (csm) strip, which targets
    // the sounding fm3-csm track.
    //
    // The YM2608's sample voices are the mixer's strips there, not the tracks
    // that key them: pcm1 is the ADPCM-B, and the rhythm tracks give way to
    // one strip per ROM sound the score plays (BD … RIM), whichever track hits
    // it — so one sound mutes, solos or fades alone. Each carries `voice`
    // (IRPlayer muteVoice / soloVoice / setVoiceVol) and its scope lane.
    function buildChStripModel(ir) {
      const target = targetProfile(ir?.metadata?.target);
      return mixerStrips(ir).map((strip) => {
        if (strip.rhythm) {
          // The part's sounds from the head's lane (targets.js scopeLane) — or
          // where the part puts each (`kitLane`: the OPLL's pairs share a
          // channel's); the roll's row is this sound's hits from every track.
          const { sound, role, k, head, rhythmTracks, samples } = strip.rhythm;
          const kitLane = target.partOf(head).kitLane;
          return { head: strip.head, label: sound.toUpperCase(), role, voice: sound, scope: target.scopeLane(head) + (kitLane?.[sound] ?? k),
            volKind: 'voice', volIndex: null, slot: null, trackIndex: rhythmTracks[0], rhythmTracks, samples };
        }
        const entry = { head: strip.head, label: channelLabelOf(strip.head), trackIndex: strip.trackIndex, ...channelRouting(strip.head) };
        // A chip's own sample voice is the IR player's voice to mute or fade.
        if (strip.voice) Object.assign(entry, { voice: strip.voice, volKind: 'voice' });
        return entry;
      });
    }

    function buildChStrips(ir) {
      _chStripModel = buildChStripModel(ir);
      // Persist mute/solo by channel name, but drop state for channels that are
      // no longer in the score (a removed-then-readded channel returns fresh).
      const present = new Set(_chStripModel.map((e) => e.head));
      for (const h of _mutedChannels) if (!present.has(h)) _mutedChannels.delete(h);
      for (const h of _soloChannels) if (!present.has(h)) _soloChannels.delete(h);
      for (const id of [..._panelCtl.keys()]) if (id.startsWith('vol:') && !present.has(id.slice(4))) _panelCtl.delete(id);
      // A strip's :vol is a control (panelControl). What the player takes a
      // strip as: its tracks, and a chip's sound several tracks share, its voice.
      for (const e of _chStripModel) {
        const tracks = e.rhythmTracks ?? (ir?.tracks ?? []).flatMap((t, i) => ((t.scoreChannel ?? t.channel) === e.head ? [i] : []));
        e.strip = { heads: [e.head], tracks, voice: e.voice };
        e.ctl = { id: `vol:${e.head}`, kind: 'vol', strip: e.strip };
        panelControl(e.ctl, (v) => {
          const knob = document.querySelector(`#chStrips .ch-knob[data-head="${e.head}"]`);
          if (knob) setKnobVisual(knob, v);
        }, () => VOL_UNITY);
      }
      if (selectedChannel != null && !present.has(selectedChannel)) {
        selectedChannel = null;
        selectedCh = null;
      }
      renderChStrips();
    }

    function renderChStrips() {
      const el = document.getElementById('chStrips');
      if (!el) return;
      // The row scrolls sideways when the channels outrun the panel; rebuilding
      // it (a mute, a solo, a pick) must not throw the view back to the start.
      const scrollLeft = el.querySelector('.ch-strips-row')?.scrollLeft ?? 0;
      el.innerHTML = '';
      const row = document.createElement('div');
      row.className = 'ch-strips-row';
      for (const entry of _chStripModel) {
        const h = entry.head;
        const selCls  = selectedChannel === h ? ' ch-sel' : '';
        const muteCls = _mutedChannels.has(h) ? ' muted' : '';
        const soloCls = _soloChannels.has(h) ? ' soloed' : '';
        const vol = ctlShown(`vol:${h}`, VOL_UNITY);
        const col = document.createElement('div');
        col.className = 'ch-col';
        col.innerHTML = `
          <div class="ch-btns">
            <button class="ms-btn${selCls}" onclick="selectCh('${h}')">${entry.label}</button>
            <button class="ms-btn${muteCls}" onclick="toggleMute('${h}')">M</button>
            <button class="ms-btn${soloCls}" onclick="toggleSolo('${h}')">S</button>
            <div class="ch-vu" data-head="${h}"></div>
          </div>
          <div class="ch-knob" title="vol (drag)" data-head="${h}">
            <div class="ch-knob-ind" style="transform: rotate(${volToKnobAngle(vol)}deg)"></div>
          </div>
          <div class="ch-vol-val">${vol}</div>
        `;
        row.appendChild(col);
      }
      el.appendChild(row);
      row.scrollLeft = scrollLeft;
      // Cache the VU overlay elements so the playback loop doesn't query per frame.
      _chVuEls = new Map();
      el.querySelectorAll('.ch-vu').forEach((vu) => _chVuEls.set(vu.dataset.head, vu));
    }

    function _trackIndexOf(head) {
      return _chStripModel.find((e) => e.head === head)?.trackIndex;
    }

    // Dynamic Parameters: one slider per (def-val …) slot, the `:public` ones
    // marked — `:public` says what the game may write (language.md §8), not
    // what the panel may. Each slot is a control (panelControl): its slider
    // shows the slot as the score plays it, from its init; moved, it stands in
    // for the game. The section auto-hides when the score declares no
    // def-vals.
    let _dynValDefs = [];                  // the last render's metadata.vals, for the pad's axes
    function renderDynParams(ir) {
      const vals = Array.isArray(ir?.metadata?.vals) ? ir.metadata.vals : [];
      const section = document.getElementById('dynParamSection');
      const body = document.getElementById('dynParamBody');
      if (!section || !body) return;
      _dynValDefs = vals;
      for (const id of [..._panelCtl.keys()]) if (id.startsWith('val:')) _panelCtl.delete(id);
      section.hidden = vals.length === 0;
      body.innerHTML = '';
      for (const v of vals) {
        const wrap = document.createElement('div');
        wrap.className = 'knob-wrap';
        // A slot's value while a run plays it, else its init.
        const c = { id: `val:${v.name}`, kind: 'val', name: v.name };
        const cur = (player?.isPlaying?.() ? player.read(c)?.v : null) ?? v.init;
        const rtl = v.reversed ? ' style="direction:rtl"' : '';
        const pub = v.public ? '<span class="pub" title="The game writes this value too">public</span>' : '';
        wrap.innerHTML =
          `<div class="knob-label">${v.name} ${pub}<span class="val" id="dynval-${v.name}">${cur}</span></div>` +
          `<input type="range" min="${v.min}" max="${v.max}" step="${v.step ?? 1}" value="${cur}"${rtl} ` +
          `data-midi-key="val:${v.name}" data-ctl="val:${v.name}">`;
        body.appendChild(wrap);
        const slider = wrap.querySelector('input'), disp = wrap.querySelector('.val');
        panelControl(c, (val) => {
          slider.value = String(val);
          disp.textContent = val;
          if (v.name === _dynPadAxes?.x || v.name === _dynPadAxes?.y) refreshDynPad();
        }, () => v.init);
        _panelCtl.get(c.id).shown = cur;
      }
      refreshMidiBadges();
      renderDynPad();
      renderSeButtons();
    }

    // ---- The XY pad: one pointer plays two values ----
    // Two of the score's def-vals are the pad's axes (X across, Y up), each
    // running the way its slider does (`90..10` runs its axis backwards, as
    // the slider runs right-to-left). A drag moves both slots' controls, so
    // their sliders follow; a slider or a learned CC moving one of them moves
    // the dot. The pad is shown on request (the XY
    // button in the section's title) once the score has two values; the
    // choice and the axes are this browser's, as MIDI assignments are.
    let _dynPadOn = null;                            // read from the prefs on the first render
    let _dynPadAxes = null;                          // { x: name, y: name } — likewise
    let _dynPadPointer = null;                       // the pointer that holds the pad
    function dynPadAxisDef(axis) {
      return _dynValDefs.find((v) => v.name === _dynPadAxes?.[axis]) ?? null;
    }
    function renderDynPad() {
      const toggle = document.getElementById('dynPadToggle');
      const pad = document.getElementById('dynPad');
      if (!toggle || !pad) return;
      _dynPadOn ??= loadPref('dynPad', 'off') === 'on'; // the prefs helpers follow in this module
      _dynPadAxes ??= loadPref('dynPadAxes', {});
      const enough = _dynValDefs.length >= 2;
      toggle.hidden = !enough;
      toggle.classList.toggle('active', _dynPadOn);
      pad.hidden = !(enough && _dynPadOn);
      if (pad.hidden) return;
      // The remembered axes where the score has them, else the first two.
      const names = _dynValDefs.map((v) => v.name);
      if (!names.includes(_dynPadAxes.x)) _dynPadAxes.x = names[0];
      if (!names.includes(_dynPadAxes.y) || _dynPadAxes.y === _dynPadAxes.x) {
        _dynPadAxes.y = names.find((n) => n !== _dynPadAxes.x);
      }
      for (const axis of ['x', 'y']) {
        const sel = document.getElementById(axis === 'x' ? 'dynPadX' : 'dynPadY');
        sel.innerHTML = '';
        for (const n of names) {
          const o = document.createElement('option');
          o.value = n; o.textContent = n;
          sel.appendChild(o);
        }
        sel.value = _dynPadAxes[axis];
      }
      refreshDynPad();
    }
    function toggleDynPad(e) {
      e?.stopPropagation();                          // the title's click collapses the section
      _dynPadOn = !_dynPadOn;
      savePref('dynPad', _dynPadOn ? 'on' : 'off');
      renderDynPad();
    }
    window.toggleDynPad = toggleDynPad;
    function setDynPadAxis(axis, name) {
      const other = axis === 'x' ? 'y' : 'x';
      if (_dynPadAxes[other] === name) _dynPadAxes[other] = _dynPadAxes[axis]; // swap, not a doubled axis
      _dynPadAxes[axis] = name;
      savePref('dynPadAxes', { ..._dynPadAxes });
      renderDynPad();
    }
    window.setDynPadAxis = setDynPadAxis;
    // A value's place along its axis, 0..1, and back — the slider's travel,
    // its step and its direction.
    function dynPadPos(v, val) {
      const span = v.max - v.min;
      const t = span ? Math.max(0, Math.min(1, (val - v.min) / span)) : 0;
      return v.reversed ? 1 - t : t;
    }
    function dynPadValue(v, t) {
      if (v.reversed) t = 1 - t;
      const step = v.step || 1;
      const val = v.min + Math.round((t * (v.max - v.min)) / step) * step;
      return Math.max(v.min, Math.min(v.max, val));
    }
    function refreshDynPad() {
      const pad = document.getElementById('dynPad');
      if (!pad || pad.hidden) return;
      const vx = dynPadAxisDef('x'), vy = dynPadAxisDef('y');
      if (!vx || !vy) return;
      const x = dynPadPos(vx, ctlShown(`val:${vx.name}`, vx.init)) * 100;
      const y = (1 - dynPadPos(vy, ctlShown(`val:${vy.name}`, vy.init))) * 100;
      pad.querySelector('.dyn-pad-v').style.left = `${x}%`;
      pad.querySelector('.dyn-pad-h').style.top = `${y}%`;
      const dot = pad.querySelector('.dyn-pad-dot');
      dot.style.left = `${x}%`;
      dot.style.top = `${y}%`;
    }
    function setDynVal(name, val) {
      if (ctlShown(`val:${name}`) !== val) panelHold(`val:${name}`, val);
    }
    function dynPadPoint(e) {
      const vx = dynPadAxisDef('x'), vy = dynPadAxisDef('y');
      if (!vx || !vy) return;
      const r = e.currentTarget.getBoundingClientRect();
      const tx = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      const ty = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / Math.max(1, r.height)));
      setDynVal(vx.name, dynPadValue(vx, tx));
      setDynVal(vy.name, dynPadValue(vy, ty));
    }
    {
      const surface = document.getElementById('dynPadSurface');
      surface?.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        _dynPadPointer = e.pointerId;
        surface.setPointerCapture(e.pointerId);
        dynPadPoint(e);
      });
      surface?.addEventListener('pointermove', (e) => {
        if (e.pointerId === _dynPadPointer) dynPadPoint(e);
      });
      const release = (e) => {
        if (e.pointerId !== _dynPadPointer) return;
        _dynPadPointer = null;
        for (const axis of ['x', 'y']) { const v = dynPadAxisDef(axis); if (v) panelRelease(`val:${v.name}`); }
      };
      surface?.addEventListener('pointerup', release);
      surface?.addEventListener('pointercancel', release);
    }

    // ---- Sound Effects: the score's def-se as buttons (MMLispDRV only) ----
    // A tap plays an effect as the game does (MMLisp_playSe): over the
    // running song, suspending the parts it takes and giving them back at its
    // end (driver.md §2.5); stopped, it plays alone, as Play with the cursor
    // in the def-se does. An effect that holds (a `:len 0` note — its track
    // waits there for the stop; a `:gate 0` track runs on and ends) sounds
    // while the button is held. The IR player plays an effect alone
    // only, so the section shows with the MMLispDRV backend.
    let _seDefs = [];            // [{ index, name, hold }] from the last good IR
    const _seHeld = new Set();   // indices whose button is down
    function renderSeButtons() {
      const section = document.getElementById('seSection');
      const body = document.getElementById('seBody');
      if (!section || !body) return;
      const byIndex = new Map();
      for (const t of _lastGoodIR?.tracks ?? []) {
        if (!t.se) continue;
        const d = byIndex.get(t.se.index) ?? { index: t.se.index, name: t.se.name, hold: false };
        if (t.events?.some((e) => e.cmd === 'NOTE_ON' && e.args?.length === 0)) d.hold = true;
        byIndex.set(t.se.index, d);
      }
      _seDefs = [...byIndex.values()].sort((a, b) => a.index - b.index);
      section.hidden = !(_drvBackend && _seDefs.length);
      body.innerHTML = '';
      for (const d of _seDefs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tb-btn se-btn';
        b.dataset.se = String(d.index);
        b.title = `MMLisp_playSe(${d.index})` + (d.hold ? ' — held while the button is' : '');
        const num = document.createElement('span');
        num.className = 'se-num';
        num.textContent = String(d.index);
        b.append(num, d.name);
        b.onpointerdown = (e) => { e.preventDefault(); seDown(d); };
        b.onpointerup = b.onpointercancel = b.onpointerleave = () => seUp(d);
        body.appendChild(b);
      }
      body.ontouchstart ??= (e) => e.preventDefault(); // no iOS long-press menu on a held button
      refreshSeLit();
    }

    async function seDown(d) {
      _seHeld.add(d.index);
      if (player instanceof DrvPlayer && player.isPlaying()) {
        player.playSe(d.index);
        return;
      }
      await onPlay(null, { se: d.index }); // stopped: the effect alone
      if (d.hold && !_seHeld.has(d.index)) player?.stopSe?.(d.index); // let go while it started
    }

    function seUp(d) {
      if (!_seHeld.delete(d.index)) return;
      if (d.hold) player?.stopSe?.(d.index);
    }

    function refreshSeLit() {
      for (const b of document.querySelectorAll('#seBody .se-btn')) {
        b.classList.toggle('active', !!player?.sePlaying?.(Number(b.dataset.se)));
      }
    }

    // A strip's mute / solo onto the player: a voice strip's (the YM2608's
    // sample voices) by voice, the rest by track.
    // (stems.js: the stems solo a strip by the same rule.)
    function applyMute(p, entry, on) {
      if (p && entry) muteStrip(p, entry, on);
    }
    function applySolo(p, entry, on) {
      if (p && entry) soloStrip(p, entry, on);
    }

    function toggleMute(head) {
      const on = !_mutedChannels.has(head);
      if (on) _mutedChannels.add(head); else _mutedChannels.delete(head);
      applyMute(player, _chStripModel.find((e) => e.head === head), on);
      renderChStrips();
    }

    function toggleSolo(head) {
      const on = !_soloChannels.has(head);
      if (on) _soloChannels.add(head); else _soloChannels.delete(head);
      applySolo(player, _chStripModel.find((e) => e.head === head), on);
      renderChStrips();
    }

    // -----------------------------------------------------------------------
    // The panel's controls
    // -----------------------------------------------------------------------
    // A control is one thing the panel shows and the hand can take: a
    // song-wide word (MASTER, TEMPO, the LFO's), a strip's :vol, a value slot.
    // Each is a descriptor the players answer hold / release / read for
    // (IRPlayer "the panel's controls"), and here one entry: how its value is
    // shown, and what it shows with nothing playing. Every input — a slider
    // (its data-ctl), a knob, the XY pad, a typed value, a MIDI CC — moves a
    // control through panelHold and lets go through panelRelease; every
    // display follows through syncPanelControls. Shown, a control's value is
    // the score's as it plays; moved, it is the control's and the score's
    // writes of it wait; let go, it stays until the score writes it again.
    // Stopped, the keys play on a player of their own at unity
    // (initParamOnlyPlayer): the panel shows what a key sounds at, and moving
    // a control moves the keys' sound. Nothing is written to the score.
    function panelControl(c, show, idle) {
      _panelCtl.set(c.id, { c, show, idle, shown: _panelCtl.get(c.id)?.shown, held: false });
    }
    function ctlShown(id, fallback) {
      return _panelCtl.get(id)?.shown ?? fallback;
    }
    function showControl(pc, v) {
      pc.shown = v;
      pc.show(v);
    }
    function panelHold(id, v) {
      const pc = _panelCtl.get(id);
      if (!pc) return;
      if (!player) initParamOnlyPlayer();
      pc.held = true;
      showControl(pc, v);
      player?.hold(pc.c, v);
      if (pc.c.kind === 'val') midiOutReplan();
    }
    function panelRelease(id) {
      const pc = _panelCtl.get(id);
      if (!pc) return;
      pc.held = false;
      player?.release(pc.c);
    }
    // The displays follow the player; a control the hand holds is the hand's.
    function syncPanelControls() {
      if (!player) return;
      for (const pc of _panelCtl.values()) {
        if (pc.held) continue;
        const v = player.read(pc.c)?.v;
        if (v != null && v !== pc.shown) showControl(pc, v);
      }
    }
    // A control's value now, for what plays beside the score (the keys, a
    // sample's audition, the VU).
    function ctlNow(c, fallback) {
      return (c && player?.read?.(c)?.v) ?? fallback;
    }
    function stripVolNow(head) {
      return ctlNow(_chStripModel.find((e) => e.head === head)?.ctl, VOL_UNITY);
    }
    function masterNow() {
      return ctlNow(_panelCtl.get('MASTER').c, VOL_UNITY);
    }

    document.addEventListener('input', (e) => {
      const id = e.target?.dataset?.ctl;
      if (id) panelHold(id, Number(e.target.value));
    });
    // A slider let go (its change), or set in one step (a typed value, a CC).
    function letGoOf(el) {
      if (el?.dataset?.ctl) panelRelease(el.dataset.ctl);
      else if (el?.closest?.('#fmParamSection')) {
        for (const c of _heldRegs.values()) player?.release(c);
        _heldRegs.clear();
      }
    }
    document.addEventListener('change', (e) => letGoOf(e.target));

    // Map vol 0-31 to the knob indicator angle (-135°…+135°).
    function volToKnobAngle(vol) {
      const v = Math.max(0, Math.min(31, vol));
      return -135 + (v / 31) * 270;
    }
    function setKnobVisual(knob, vol) {
      const ind = knob.querySelector('.ch-knob-ind');
      if (ind) ind.style.transform = `rotate(${volToKnobAngle(vol)}deg)`;
      const val = knob.parentElement?.querySelector('.ch-vol-val');
      if (val) val.textContent = vol;
    }

    // Rotary vol knobs: vertical drag changes 0-31. Delegated on the persistent
    // #chStrips container so it survives strip re-renders.
    let _knobDrag = null;
    document.getElementById('chStrips')?.addEventListener('pointerdown', (e) => {
      const knob = e.target.closest('.ch-knob');
      if (!knob) return;
      const entry = _chStripModel.find((x) => x.head === knob.dataset.head);
      if (!entry) return;
      e.preventDefault();
      _knobDrag = { entry, startY: e.clientY, startVol: ctlShown(entry.ctl.id, VOL_UNITY) };
      knob.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointermove', (e) => {
      if (!_knobDrag) return;
      const { entry } = _knobDrag;
      const dy = _knobDrag.startY - e.clientY; // up = louder
      const vol = Math.max(0, Math.min(31, Math.round(_knobDrag.startVol + dy * 0.2)));
      if (vol !== ctlShown(entry.ctl.id, VOL_UNITY)) panelHold(entry.ctl.id, vol);
    });
    const endKnobDrag = () => {
      if (_knobDrag) panelRelease(_knobDrag.entry.ctl.id);
      _knobDrag = null;
    };
    window.addEventListener('pointerup', endKnobDrag);
    window.addEventListener('pointercancel', endKnobDrag);
    // The drag is vertical, so a finger on a knob must never pan the panel.
    // .ch-knob has touch-action: none too; cancelling touchstart is the form
    // every mobile browser honours.
    document.getElementById('chStrips')?.addEventListener('touchstart', (e) => {
      if (e.target.closest('.ch-knob')) e.preventDefault();
    }, { passive: false });

    // Push the strips' mute and solo (kept by channel name) onto a freshly
    // loaded player, names → track indices from the model. Levels are not
    // pushed: a run starts with the score's own.
    function applyPlayerChannelState(p) {
      if (!p) return;
      p.clearChannelStates();
      for (const entry of _chStripModel) {
        if (_mutedChannels.has(entry.head)) applyMute(p, entry, true);
        if (_soloChannels.has(entry.head)) applySolo(p, entry, true);
      }
    }

    window.toggleMute = toggleMute;
    window.toggleSolo = toggleSolo;
    window.selectCh   = selectCh;

    // -----------------------------------------------------------------------
    // Horizontal divider drag
    // -----------------------------------------------------------------------
    (() => {
      const divider = document.getElementById('hDivider');
      const consolePane = document.getElementById('consolePane');
      let dragging = false, startY = 0, startH = 0;
      divider.addEventListener('mousedown', (e) => {
        dragging = true;
        startY = e.clientY;
        startH = consolePane.offsetHeight;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'row-resize';
      });
      document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const delta = startY - e.clientY;
        const newH = Math.max(40, Math.min(startH + delta, window.innerHeight * 0.6));
        consolePane.style.height = newH + 'px';
      });
      document.addEventListener('mouseup', () => {
        dragging = false;
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
      });
    })();

    // -----------------------------------------------------------------------
    // Audio
    // -----------------------------------------------------------------------
    // A timed register write joins the batch the worklet gets in one message
    // a scheduler pass — port, addr, data, when, four numbers a write — not
    // one message each: every message is a task on the audio thread. The
    // port's postMessage sends the batch ahead of anything else (see where
    // workletNode is made), so the worklet sees every message in order.
    let _writeBatch = [];
    let _postToWorklet = null; // the port's own postMessage
    function flushWriteBatch() {
      if (!_writeBatch.length) return;
      const w = new Float64Array(_writeBatch);
      _writeBatch = [];
      _postToWorklet?.({ type: 'writes', w }, [w.buffer]);
    }
    function writeToWorklet(portOrMsg, addr, data, when) {
      if (!workletNode) return;
      if (portOrMsg && typeof portOrMsg === 'object' && !Array.isArray(portOrMsg)) {
        workletNode.port.postMessage(portOrMsg);
        return;
      }
      if (when == null) {
        workletNode.port.postMessage({ type: 'write', port: portOrMsg, addr, data });
        return;
      }
      if (!_writeBatch.length) queueMicrotask(flushWriteBatch);
      _writeBatch.push(portOrMsg ?? 0, addr, data, when);
    }
    // A run stopped: the worklet drops its scheduled writes first, then the
    // player's silencing writes follow. The other way round, a block the
    // worklet renders between the two applies the silence and then a
    // scheduled write already due, and a level it raised rings on.
    function stopRun(p) {
      workletNode?.port.postMessage({ type: 'flush' });
      p?.stop();
    }
    // A run of writes at a fixed rate (the PC Engine's DDA): one message, the
    // worklet writing each tick at its own sample.
    writeToWorklet.stream = (s) => workletNode?.port.postMessage({ type: 'stream', ...s }, [s.bytes.buffer]);

    let _workletReady = false;

    function isCoarsePointerDevice() {
      return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    }
    // An iPhone or iPad (iPadOS reports itself as a Mac, with touch).
    function isIOS() {
      return /iP(?:hone|ad|od)/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    // ── Sound behind another app (iOS) ─────────────────────────────────────
    // Safari on iPhone and iPad stops a hidden page's Web Audio unless a media
    // element of the page is playing: an <audio> plays from the Play tap
    // (before anything awaits), fed silence from a
    // MediaStreamAudioDestinationNode, and the lock screen's controls reach
    // the page through the Media Session. The synth itself plays to the
    // context's own output, hidden or not: through the element its sound was
    // resampled at a varying rate to hold the element's buffer — a late
    // quantum heard as the pitch bending — and moving it there and back on
    // each hide and show broke the sound off.
    let _bgAudio = null, _bgDest = null, _outBus = null;
    function synthOutput() {
      if (!isIOS()) return audioCtx.destination;
      if (!_outBus) {
        _bgDest = audioCtx.createMediaStreamDestination();
        _bgAudio = document.createElement('audio');
        _bgAudio.setAttribute('playsinline', '');
        _bgAudio.srcObject = _bgDest.stream;
        document.body.appendChild(_bgAudio);
        // The synth's bus, to the output; to the element at no level, so its
        // stream runs on the context's clock.
        _outBus = audioCtx.createGain();
        _outBus.connect(audioCtx.destination);
        const hush = audioCtx.createGain();
        hush.gain.value = 0;
        _outBus.connect(hush).connect(_bgDest);
        // Sound with the ring / silent switch on.
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
      }
      return _outBus;
    }
    // What the preview sounds on: the chips' worklet, and the GM output's
    // while it plays (a video's sound takes both).
    function soundingNodes() {
      return [workletNode, _gm?.output.node].filter(Boolean);
    }
    function startBackgroundAudio() {
      if (!isIOS() || !audioCtx) return;
      synthOutput();
      if (!_bgAudio.paused) return;
      // A paused element would go on from where it stopped: attached again,
      // it starts at the stream's now.
      _bgAudio.srcObject = null;
      _bgAudio.srcObject = _bgDest.stream;
      _bgAudio.play().catch(() => {});
    }
    function stopBackgroundAudio() {
      _bgAudio?.pause();
    }
    function setMediaSession(state) {
      const ms = navigator.mediaSession;
      if (!ms) return;
      try {
        if (state === 'playing' && !ms.metadata) {
          // The icons as absolute URLs: the lock screen shows them, and they
          // name the site the sound comes from.
          const artwork = [['./icons/icon-192.png', '192x192'], ['./icons/icon-512.png', '512x512']]
            .map(([src, sizes]) => ({ src: new URL(src, location.href).href, sizes, type: 'image/png' }));
          ms.metadata = new MediaMetadata({ title: _lastFileName.replace(/\.mmlisp$/, ''), artist: 'MMLisp Live', artwork });
          ms.setActionHandler('play', () => { if (_paused) onResume(); else if (!player) playAtCursor(); });
          ms.setActionHandler('pause', () => onPause());
          ms.setActionHandler('stop', () => onStop());
        } else if (state === 'playing') {
          ms.metadata.title = _lastFileName.replace(/\.mmlisp$/, '');
        }
        ms.playbackState = state;
      } catch (_) { /* a browser without the Media Session's actions */ }
    }

    function audioWorkletUnavailableReason() {
      const protocol = window.location?.protocol ?? 'unknown';
      const host = window.location?.host ?? 'unknown';
      return !window.isSecureContext && protocol !== 'https:'
        ? `insecure context (${protocol}//${host})`
        : 'AudioWorklet API not supported in this browser runtime';
    }

    // Reject if a promise doesn't settle in `ms`. On iOS Safari resume() /
    // addModule() can hang forever; turning that into a visible, recoverable
    // error beats a forever-pending promise that wedges all audio for the
    // session (initAudio's finally would never run to clear _initAudioPromise).
    function withTimeout(promise, ms, label) {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        promise.then(
          (v) => { clearTimeout(t); resolve(v); },
          (e) => { clearTimeout(t); reject(e); },
        );
      });
    }

    async function ensureWorkletNode() {
      if (_workletReady) return;
      if (!audioCtx?.audioWorklet || typeof audioCtx.audioWorklet.addModule !== 'function') {
        throw new Error(`AudioWorklet unavailable: ${audioWorkletUnavailableReason()}`);
      }
      log('Loading worklet module…', 'info');
      await withTimeout(audioCtx.audioWorklet.addModule('./worklet.js'), 5000, 'worklet addModule');
      workletNode = new AudioWorkletNode(audioCtx, 'ym2612-processor', {
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      // Every message, wherever it is posted, goes out behind the pending
      // write batch (writeToWorklet): a 'flush' must not overtake the writes
      // it is meant to drop, nor a key's audition the song's writes before it.
      _postToWorklet = workletNode.port.postMessage.bind(workletNode.port);
      workletNode.port.postMessage = (msg, transfer) => {
        flushWriteBatch();
        _postToWorklet(msg, transfer);
      };
      workletNode.port.onmessage = (event) => {
        const msg = event.data;
        if (msg?.type === 'error') {
          log('Worklet error: ' + msg.message, 'err');
        } else if (msg?.type === 'ready') {
          log('Synth ready @ ' + msg.sampleRate + ' Hz', 'info');
        } else if (msg?.type === 'machine') {
          _machineWaiters.splice(0).forEach((resolve) => resolve(msg.name));
        } else if (msg?.type === 'scope') {
          onScopeBatch(msg);
        }
      };
      workletNode.connect(synthOutput());
      // Apply the current analog-LPF state to the fresh node, and keep the
      // per-channel tap stream on for its lifetime (feeds scope + VU).
      workletNode.port.postMessage({ type: 'set-analog-lpf', on: analogLpfOn, cutoffHz: ANALOG_LPF_CUTOFF });
      workletNode.port.postMessage({ type: 'scope-enable', on: true });
      if (_rhythmRom) workletNode.port.postMessage({ type: 'rhythm-rom', rom: _rhythmRom });
      _workletReady = true;
      startGmOutput(); // the GM output chosen before there was a context
    }

    // Mega Drive Model 1 analog output low-pass (~3 kHz). Switchable.
    // User preferences persisted to localStorage. Values are stored as named
    // strings (not booleans) so future options — Analog LPF console models,
    // say — can be added without migrating saved data.
    const PREFS_KEY = 'mmlisp.prefs';
    function readPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (_) { return {}; } }
    function loadPref(key, fallback) { const v = readPrefs()[key]; return v == null ? fallback : v; }
    function savePref(key, value) {
      const p = readPrefs();
      p[key] = value;
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {}
    }

    // The machines as they are had (targets.js `options`: fc's cartridges,
    // msx's, pc88's board, x68k's PCM8) — what a conversion and a song
    // import onto one fill, set in their dialog and kept for the next song.
    function machineOptionsOf(name) { return loadPref('machine', {})?.[name] ?? {}; }
    function setMachineOption(name, key, on) {
      const all = loadPref('machine', {}) ?? {};
      all[name] = { ...(all[name] ?? {}), [key]: on };
      savePref('machine', all);
    }

    const ANALOG_LPF_CUTOFF = 3000;
    // 'off' | 'model1' (only Model 1 is modeled today; more may follow).
    let analogLpfOn = loadPref('analogLpf', 'model1') !== 'off';
    function updateAnalogLpfCheck() {
      const el = document.getElementById('analogLpfCheck');
      if (el) el.textContent = analogLpfOn ? '✓' : '';
    }
    function toggleAnalogLpf() {
      analogLpfOn = !analogLpfOn;
      updateAnalogLpfCheck();
      savePref('analogLpf', analogLpfOn ? 'model1' : 'off');
      workletNode?.port.postMessage({ type: 'set-analog-lpf', on: analogLpfOn, cutoffHz: ANALOG_LPF_CUTOFF });
    }
    // Module-scope functions aren't global; expose for the inline onclick.
    window.toggleAnalogLpf = toggleAnalogLpf;
    updateAnalogLpfCheck(); // reflect the restored state in the menu

    // File > Import > YM2608 Rhythm ROM…: the YM2608 reads its six rhythm sounds from
    // a ROM of Yamaha's, which does not ship. The user brings theirs, kept in
    // this browser (src/app/recent-files.js); :target pc88's rhythm plays from it,
    // in the worklet and the WAV export. Without one the score's kit stands in
    // (chips/rhythm-rom.js), and a role with no :file is silent.
    const RHYTHM_ROM_KEY = 'ym2608-rhythm';
    const RHYTHM_ROM_BYTES = 0x2000;
    let _rhythmRom = null;
    loadRom(RHYTHM_ROM_KEY).then((rom) => {
      if (rom?.length !== RHYTHM_ROM_BYTES || _rhythmRom) return;
      _rhythmRom = rom;
      updateRhythmRomCheck();
      workletNode?.port.postMessage({ type: 'rhythm-rom', rom });
    });
    function updateRhythmRomCheck() {
      const el = document.getElementById('rhythmRomCheck');
      if (el) el.textContent = _rhythmRom ? '✓' : '';
    }
    async function chooseRhythmRom() {
      let file;
      try {
        file = await pickFileWithInput(['.bin', '.rom']);
      } catch (e) {
        if (e?.name !== 'AbortError') log('Rhythm ROM: ' + e.message, 'err');
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length !== RHYTHM_ROM_BYTES) {
        log(`${file.name}: a YM2608 rhythm ROM is 8 KB (8192 bytes); this file is ${bytes.length}`, 'err');
        return;
      }
      _rhythmRom = bytes;
      updateRhythmRomCheck();
      workletNode?.port.postMessage({ type: 'rhythm-rom', rom: bytes });
      const kept = await saveRom(RHYTHM_ROM_KEY, bytes);
      log(`YM2608 rhythm ROM: ${file.name}${kept ? ', kept in this browser' : ' (this session only: the browser keeps no storage here)'}`, 'info');
    }
    window.chooseRhythmRom = chooseRhythmRom;
    // The rhythm ROM `ir` plays from: the user's, else its kit's stand-in
    // (null for none), baked once per IR — and said once: which roles stand
    // in and which are silent. `blobs` are the score's decoded samples.
    const _standInByIr = new WeakMap();
    function rhythmRomFor(ir, machine, blobs) {
      if (_rhythmRom) return _rhythmRom;
      if (_standInByIr.has(ir)) return _standInByIr.get(ir);
      const heads = new Set(machine.headsOf('rhythm'));
      const played = new Set();
      for (const t of ir?.tracks ?? [])
        if (heads.has(t.scoreChannel ?? t.channel))
          for (const e of t.events ?? []) if (e.cmd === 'PCM_NOTE_ON') played.add(e.args?.sample);
      const standIn = played.size ? bakeRhythmStandIn(ir, blobs) : null;
      const silent = [...played].filter((n) => !standIn?.roles.includes(n));
      if (standIn) log(`No YM2608 rhythm ROM: the kit's ${standIn.roles.join(', ')} stand in, cut to the ROM's lengths`, 'info');
      if (silent.length) log(`No YM2608 rhythm ROM: ${silent.join(', ')} ${silent.length > 1 ? 'are' : 'is'} silent (no :file) — File > Import > YM2608 Rhythm ROM… loads yours`, 'warn');
      _standInByIr.set(ir, standIn?.rom ?? null);
      return standIn?.rom ?? null;
    }

    // Editor font size (px), MMLisp > Font Size: the panel's number popup, so it
    // is typed or stepped like any other value. Wide on purpose — a projector
    // or a recording wants it huge. Small sizes hold on touch screens too: the
    // viewport's maximum-scale keeps iOS from zooming into a focused field
    // under 16 px.
    const FONT_SIZE_MIN = 8, FONT_SIZE_MAX = 96, FONT_SIZE_DEFAULT = 14;
    let _fontSize = FONT_SIZE_DEFAULT;
    function applyFontSize(px) {
      _fontSize = Math.round(Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Number(px) || FONT_SIZE_DEFAULT)));
      document.documentElement.style.setProperty('--editor-font-size', _fontSize + 'px');
      const el = document.getElementById('fontSizeValue');
      if (el) el.textContent = _fontSize + ' px';
      editorView?.requestMeasure();
    }
    function openFontSizePopup() {
      closeMenus();
      // No min/max here: the popup snaps the field to its range on every
      // keystroke, which would turn the "2" of a typed "24" into 8.
      // applyFontSize clamps instead.
      openPanelValuePopup(document.querySelector('#menuMMLisp .menu-btn'), {
        step: 1,
        get: () => _fontSize,
        set: (v) => { applyFontSize(v); savePref('fontSize', _fontSize); },
      });
    }
    window.openFontSizePopup = openFontSizePopup;
    applyFontSize(loadPref('fontSize', FONT_SIZE_DEFAULT));

    // Follow Playback (the logic sits with the playhead highlights).
    _follow = loadPref('follow', 'on') !== 'off';
    function updateFollowCheck() {
      const el = document.getElementById('followCheck');
      if (el) el.textContent = _follow ? '✓' : '';
    }
    function toggleFollow() {
      _follow = !_follow;
      _followHoldUntil = 0;
      updateFollowCheck();
      savePref('follow', _follow ? 'on' : 'off');
      if (_follow) followSchedule(editorView);
    }
    window.toggleFollow = toggleFollow;
    updateFollowCheck();

    // MMLispDRV reference backend: A/B listening against the IR player
    // (docs/driver.md §12.5).
    let _drvBackend = loadPref('drvBackend', 'off') !== 'off';
    function updateDrvBackendCheck() {
      const el = document.getElementById('drvBackendCheck');
      if (el) el.textContent = _drvBackend ? '✓' : '';
    }
    function toggleDrvBackend() {
      _drvBackend = !_drvBackend;
      updateDrvBackendCheck();
      savePref('drvBackend', _drvBackend ? 'on' : 'off');
      log('Playback backend: ' + (_drvBackend ? 'MMLispDRV reference' : 'IR player'), 'info');
      renderSeButtons();
    }
    window.toggleDrvBackend = toggleDrvBackend;
    updateDrvBackendCheck();

    const hasDrv = (ir) => targetProfile(ir?.metadata?.target).driver === 'mmlispdrv';

    // WHAT THE PAGE SHOWS IS THE SCORE'S MACHINE'S. An element names what it
    // needs in `data-needs`, read against the target's profile (targets.js):
    //   kind:K   a part of kind K (fm, tone, noise, sample)
    //   formants File > Import > Audio as Formants: a machine it writes for
    //   part:P   the part named P (rhythm, adpcm-b …)
    //   word:W   the IR word W (LFO_RATE, FM_DT2_1 …), as the compiler reads it
    //   driver   MMLispDRV: the MMB, its backend, a game's key-off
    //   analogLpf the machine's output filter (the Mega Drive Model 1's)
    // and `a|b` either of two.
    // A panel element the machine lacks is hidden; a menu item is disabled,
    // so the menus keep their places and still say what the app can do.
    // Global's title names the machine.
    function targetHas(target, need) {
      if (need.includes('|')) return need.split('|').some((n) => targetHas(target, n));
      const [what, arg] = need.split(':');
      if (what === 'kind') return target.headsOfKind(arg).length > 0;
      if (what === 'formants') return resynthFits(target);
      if (what === 'part') return target.hasPart(arg);
      if (what === 'word') return target.hasWord(arg);
      if (what === 'driver') return target.driver === 'mmlispdrv';
      // A sound of its own, its chips' (not `:target midi`'s, a MIDI output's).
      if (what === 'sound') return target.sound === 'chips';
      return !!target[what];
    }
    // A score whose sound is a MIDI output's (`:target midi`, targets.js
    // `sound`): what the page does by it — the GM output's oscilloscope, the
    // Channels meters off its notes, its WAV on the SoundFont, no voice or
    // sample import — reads this one.
    function midiSound(ir) {
      return targetProfile(ir?.metadata?.target).sound === 'midi';
    }
    function applyTargetUi(ir) {
      const target = targetProfile(ir?.metadata?.target);
      // A score whose sound is a MIDI output's scopes the GM output's
      // channels, and takes the output (its bank loaded the first time).
      _gm?.output.scope(target.sound === 'midi');
      if (target.sound === 'midi') startGmOutput();
      renderMidiOutMenu();
      for (const el of document.querySelectorAll('[data-needs]')) {
        const has = targetHas(target, el.dataset.needs);
        if (el.classList.contains('menu-item')) el.disabled = !has;
        else el.hidden = !has;
      }
      // The FDS modulation has wider rate and narrower depth registers.
      const waveLfo = target.parts.find((p) => p.lfoTable);
      document.getElementById('sl-lfo-freq').max = waveLfo ? 4095 : 255;
      document.getElementById('sl-lfo-pmd').max = waveLfo ? 63 : 127;
      // The FM panel on the machine's FM part: a 2-op chain where it has no
      // algorithm (the OPLL's), each operator slider on its register's range.
      // There the diagram and FB move into the operators' free columns.
      const fmPart = target.parts.find((p) => p.kind === 'fm');
      const twoOp = !!fmPart && !target.hasWord('FM_ALG');
      const repaint = twoOp !== _fmTwoOp;
      _fmTwoOp = twoOp;
      document.getElementById('fmParamSection')?.classList.toggle('two-op', twoOp);
      // An operator toggle where the FM part keys its operators one by one
      // (chips/parts.js `opKeys`: the OPN's, the OPM's; the OPLL keys its two
      // together).
      for (let op = 1; op <= 4; op++) {
        const chk = document.getElementById(`chk-op${op}`);
        if (chk) chk.hidden = chk.disabled = !fmPart?.opKeys;
      }
      const algGrid = document.getElementById('algGrid');
      (twoOp ? document.getElementById('opGrid') : document.getElementById('algHome'))?.appendChild(algGrid);
      // A row one operator lacks and another has (the OPLL's op2 TL) keeps
      // its place, so each row lines up across the operators.
      for (const pp of OP_PARAMS) {
        const wraps = [1, 2, 3, 4]
          .filter((op) => !document.getElementById(`op-col-${op}`)?.hidden)
          .map((op) => document.getElementById(`sl-op${op}-${pp.key}`)?.closest('.knob-wrap'));
        const some = wraps.some((w) => w && !w.hidden);
        for (const w of wraps) {
          if (!w) continue;
          const gap = some && w.hidden;
          w.classList.toggle('op-gap', gap);
          if (gap) w.hidden = false;
        }
      }
      for (let op = 1; op <= 4; op++)
        for (const pp of OP_REG_PARAMS) {
          const sl = document.getElementById(`sl-op${op}-${pp.key}`);
          const base = pp.param(op).replace(/\d+$/, '');
          const range = fmPart?.ranges?.[base];
          if (sl) sl.max = range ? range[1] : pp.max;
        }
      if (repaint && _themeReady) syncParamUI();
      const badge = document.getElementById('targetBadge');
      if (badge) {
        badge.textContent = target.name.toUpperCase();
        badge.title = target.system;
      }
    }

    // Headless A/B hook: compile the current source (or the given one) and
    // diff the IR player's and the driver reference's register logs.
    // Returns the result object; the formatted report goes to the console.
    window.__abCompare = (src) => {
      const source = src ?? editorView.state.doc.toString();
      const result = abCompare(source, { filename: _lastFileName });
      console.log(formatAbReport(result));
      return result;
    };

    // Pre-load the worklet module on page load (no user gesture needed).
    // AudioContext starts suspended — we only need to resume() on first click.
    (async () => {
      if (isCoarsePointerDevice()) {
        // On mobile Safari, create/resume in a user gesture chain for reliability.
        return;
      }
      try {
        audioCtx = new AudioContext();
        log('AudioContext @ ' + audioCtx.sampleRate + ' Hz', 'info');
        await ensureWorkletNode();
      } catch (e) {
        log('Worklet preload failed: ' + e.message, 'err');
      }
    })();

    function initAudio() {
      if (_initAudioPromise) return _initAudioPromise;
      _initAudioPromise = (async () => {
        try {
          // If preload hasn't finished yet, wait for it (or retry)
          if (!audioCtx) {
            audioCtx = new AudioContext();
            log('AudioContext @ ' + audioCtx.sampleRate + ' Hz', 'info');
            audioCtx.onstatechange = () => log('AudioContext state: ' + audioCtx.state, 'info');
          }
          startBackgroundAudio(); // iOS: in the tap, before any await
          // On iOS/Safari this is safest inside the click/touch handler chain.
          // A bare resume() can hang on iOS, so bound it — a timeout settles the
          // promise so a later tap can retry instead of being stuck forever.
          if (audioCtx.state !== 'running') {
            log('Resuming AudioContext (state: ' + audioCtx.state + ')…', 'info');
            await withTimeout(audioCtx.resume(), 5000, 'AudioContext.resume()');
          }
          if (audioCtx.state !== 'running') {
            log('AudioContext still ' + audioCtx.state + ' after resume — tap again to retry', 'err');
            return false;
          }
          await ensureWorkletNode();
          return true;
        } catch (e) {
          if (!audioCtx?.audioWorklet || typeof audioCtx.audioWorklet.addModule !== 'function') {
            log(`AudioWorklet unavailable: ${audioWorkletUnavailableReason()}`, 'err');
            log(`Hint: open over HTTPS (or localhost) and use Safari/iOS 14.5+`, 'err');
          }
          log('Audio init failed: ' + e.message, 'err');
          return false;
        } finally {
          _initAudioPromise = null;
        }
      })();
      return _initAudioPromise;
    }

    function setPlayIcon(playing) {
      document.getElementById('iconPlay').style.display  = playing ? 'none' : '';
      document.getElementById('iconPause').style.display = playing ? '' : 'none';
    }

    // The user's Play (the button, Space, the lock screen's): with the cursor
    // in a (def-se …) it auditions that effect, else the song.
    function playAtCursor(opts = {}) {
      const state = editorView.state;
      return onPlay(null, { ...opts, se: seDefAtLine(state.doc.lineAt(state.selection.main.head).number) });
    }
    // A tap on a line number: from that line's first note, in what the line
    // is of — an effect's def, or the song.
    function playFromLineNumber(line) {
      return onPlay(line, { exactLine: true, se: seDefAtLine(line) });
    }

    function onPlayToggle() {
      // The song stopped for a score still opening or starting: this is its Pause.
      if (!player?.isPlaying?.() && (_resuming || (!player && _resumeOnOpen))) { onStop(); return; }
      if (!player || (!player.isPlaying() && !_paused)) {
        playAtCursor(_timeCue != null ? { fromSec: _timeCue } : {});
      } else if (_paused) {
        onResume();
      } else {
        onPause();
      }
    }

    // fromLine: play from that line's first note (the nearest line above with
    // one, unless `exactLine`, when a line with no note plays nothing);
    // fromSec: from that far into the song. Both chase the run (IRPlayer.seek).
    // se: an effect to play alone — its index, or its name (read once the
    // source is built); left out, the song. Nothing here looks at the cursor:
    // the entry that means the cursor's effect passes it (playAtCursor).
    async function onPlay(fromLine = null, { fromSec = null, exactLine = false, se: seAsked = null, prepared = null, guard = () => true } = {}) {
      const request = ++_playEpoch;
      const epoch = _docEpoch;
      const current = () => request === _playEpoch && epoch === _docEpoch && guard();
      hideSharedPlay();
      _timeCue = null; // a cue set on the time bar is spent by any Play
      const ok = await initAudio();
      if (!ok || !current()) return;
      stopLibraryScorePreview(); // one score owns the chip at a time
      // Manual-compile model: starting from stopped always rebuilds from the
      // current source, so Play reflects the latest edits. On error, the compile
      // keeps the last good IR; only binary/URL presets with no editable source
      // (currentIrURL set, nothing compiled yet) are left to the loader below.
      const failed = !prepared && (_lastGoodIR || !currentIrURL) && !(await refreshImportsAndCompile()).ok;
      if (!current()) return;
      // What plays then is not the text on screen: say so, not just the error.
      if (failed && _lastGoodIR) log('The source has errors: playing the last version that compiled', 'warn');
      if (exactLine && !_lastSourceMap?.some((e) => e.line === fromLine)) return;
      if (player) {
        stopRun(player);
      }
      // An effect plays alone — the song never starts its effects; the game
      // does (driver.md §2.5).
      const seTrack = seAsked == null ? null
        : _lastGoodIR?.tracks.find((t) => t.se && (typeof seAsked === 'string' ? t.se.name === seAsked : t.se.index === seAsked)) ?? null;
      const se = seTrack ? seTrack.se.index : null;
      const seName = seTrack?.se.name ?? null;
      _runSe = se; // of every kind of run: Resume and a rebuild on another machine play it again
      _runIr = _runBankIr = null;
      const playIr = _lastGoodIR ? songOrEffectIr(_lastGoodIR, se) : null;
      // Nothing to hear (a new score's empty tracks): do not start a silent run
      // whose clock would race past a bar with no length. The Library's ▶ says
      // the same for a score with no notes.
      if (playIr && !hasNotes(playIr)) {
        onStop();
        log('No notes to play', 'info');
        return;
      }

      // MMLispDRV reference backend: compile → MMB → frame-stepped
      // decoder (drv-player.js). Same worklet, different scheduler — the
      // audible form of the A/B comparison. Mute/solo, live vol/master, the
      // tempo fader and Dynamic Parameters are supported (re-applied from the
      // persisted UI state below). Still IR-player-only here: line highlight,
      // pause-resume and PCM per-track gain.
      const drvBackend = _drvBackend && hasDrv(_lastGoodIR);
      if (drvBackend || (currentIrURL && /\.mmb(?:$|\?)/i.test(currentIrURL))) {
        try {
          let mmbBytes;
          let mmbSampleBank = null;
          if (_lastGoodIR && drvBackend) {
            // PCM blobs ride a separate sample bank now (docs/mmb.md §10); pass it to
            // the player alongside the control MMB. (In the JS player this is a
            // plain array read — on hardware the Z80 engine reads the bank
            // through its window.)
            const samples = await pcmSampleBlobsForMmb(_lastGoodIR);
            if (!current()) return;
            const { bytes, sampleBank, diagnostics } = encodeMmb(
              _lastGoodIR,
              samples ? { samples } : {},
            );
            mmbBytes = bytes;
            mmbSampleBank = sampleBank;
            reportMmbDiagnostics(diagnostics);
          } else if (currentIrURL && /\.mmb(?:$|\?)/i.test(currentIrURL)) {
            log('Loading ' + currentIrURL + '…');
            const res = await fetch(currentIrURL);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            mmbBytes = new Uint8Array(await res.arrayBuffer());
            if (!current()) return;
          } else {
            throw new Error('No compiled IR available for the current source');
          }
          player = new DrvPlayer(writeToWorklet);
          player.loadMMB(mmbBytes, mmbSampleBank);
          if (_lastGoodIR) {
            buildChStrips(playIr);
            renderDynParams(_lastGoodIR);
            rebuildVizNotes();
            applyPlayerChannelState(player); // re-apply persisted mute/solo
          }
          // play() resets the run (a power-on): the persisted mixer (mute/solo,
          // vol, master) goes back in from its hook, ahead of the first frame.
          const drv = player;
          player.setOnRunStart(() => applyPlayerChannelState(drv));
          if (!current()) return;
          player.play(audioCtx, { se });
          _auditionCue = 0;
          _auditionEffect = seName;
          if (prepared && fromSec > 0) log('A/B: MMLispDRV reference has no seek; playing from the beginning.', 'info');
          playingStarted();
          refreshTimeBar(player.playedIr?.() ?? _lastGoodIR, false); // the reference driver cannot seek
          // After play(): the driver's reset is a power-on, reseeding every value
          // slot from its def-val init, so the live slider values go in behind it
          // (the IR player seeds slots on load instead, hence the earlier call there).
          log(se != null ? `Playing effect ${seName} (MMLispDRV reference)` : 'Playing (MMLispDRV reference)', 'info');
          setPlayIcon(true);
          document.getElementById('btnPlay').classList.add('active');
          startFmLiveLoop();
        } catch (e) {
          log('Error: ' + e.message, 'err');
        }
        return;
      }

      try {
        // Use last successfully compiled IR if available, else load from URL
        if (_lastGoodIR) {
          player = soundingPlayer(_lastGoodIR, { se });
          _runSrc = _lastGoodSrc;
          _runIr = _runBankIr = _lastGoodIR; // (readyRun bakes its samples)
          if (!(await readyRun(player, _lastGoodIR, { se, current }))) return;
          log(se != null ? `Playing effect ${seName}` : 'Playing (compiled source)', 'info');
        } else if (currentIrURL) {
          player = soundingPlayer();
          log('Loading ' + currentIrURL + '…');
          await player.loadURL(currentIrURL);
          if (!current()) return;
          if (!(await readyRun(player, player.playedIr(), { current }))) return;
          log('Playing', 'info');
        } else {
          throw new Error('No compiled IR available for the current source');
        }
        player.setOnLine(highlightTrackLine);
        player.setOnSeq(highlightSeq);
        player.setOnPosition?.(notePosition);
        // The FM panel tracks live registers via the playback refresh loop
        // (startFmLiveLoop), so no per-PARAM_SET UI callback is needed.
        // Rebuild strips from the IR actually loaded (covers URL/.mmb sources
        // that never went through a compile), then push persisted mute/solo.
        buildChStrips(player.playedIr());
        renderDynParams(player.playedIr());
        applyPlayerChannelState(player); // playFromLine keeps the run state
        // play() resets the run; the strips' mute and solo go back on from its
        // hook, before the first event is scheduled.
        const irp = player;
        player.setOnRunStart(() => { clearPlayMarks(); applyPlayerChannelState(irp); });
        rebuildVizNotes(); // note model for the piano roll / VU (matches the playing IR)
        // From a point in the song, chased; an effect always plays from its top.
        if (fromSec != null && se == null) {
          _auditionCue = player.seek(audioCtx, { sec: fromSec });
        } else if (fromLine != null && _lastSourceMap && se == null) {
          _auditionCue = player.playFromLine(audioCtx, fromLine, _lastSourceMap);
        } else {
          player.play(audioCtx);
          _auditionCue = 0;
        }
        _auditionEffect = seName;
        playingStarted();
        _paused = false;
        _vizFrozen = null;
        refreshTimeBar(player.playedIr());
        setPlayIcon(true);
        document.getElementById('btnPlay').classList.add('active');
        syncParamUI();
        startFmLiveLoop();
      } catch (e) {
        log('Error: ' + e.message, 'err');
      }
    }

    // A (trig N) cue has no sound, so the log is where it shows: the moment a
    // game polling MMLisp_trig(track) would see the status byte change.
    // A `:len 0` note stops its track until a key-off (language.md §17), which
    // in a game is the host's; here it is Tools > Release Holds.
    function logHold(ir, trackIdx) {
      const ch = ir?.tracks?.[trackIdx];
      log(`${ch ? (ch.scoreChannel ?? ch.channel) + ' ' : ''}is holding (:len 0) \u2014 Tools > Release Holds plays on`, 'info');
    }
    function releaseHoldsAction() {
      soundingRun()?.player.releaseHolds?.();
    }
    window.releaseHoldsAction = releaseHoldsAction;

    function logTrig(ir, trackIdx, code) {
      const ch = ir?.tracks?.[trackIdx];
      log(`trig ${code}` + (ch ? ` \u2014 ${ch.scoreChannel ?? ch.channel}` : ''), 'info');
    }

    // ── Playing on a phone ──────────────────────────────────────────────────
    // The screen stays on while the song plays (Screen Wake Lock; released by
    // the browser when the page is hidden, taken again when it is back), and a
    // hidden page runs its scheduler deeper: the browser lets a hidden page's
    // timers fire about once a second, so the 0.2 s the players queue ahead
    // would run dry between two of them.
    const LOOKAHEAD_VISIBLE = 0.2, LOOKAHEAD_HIDDEN = 3;
    let _wakeLock = null;
    async function holdScreen() {
      if (_wakeLock || !navigator.wakeLock || document.hidden) return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { if (_wakeLock === lock) _wakeLock = null; });
        _wakeLock = lock;
      } catch (_) { /* denied (low battery, a setting): the screen behaves as usual */ }
    }
    function releaseScreen() {
      _wakeLock?.release().catch(() => {});
      _wakeLock = null;
    }
    function playingStarted() {
      holdScreen();
      startBackgroundAudio(); // a lock-screen Play arrives with no tap
      setMediaSession('playing');
    }
    const pageLookahead = () => (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE);
    document.addEventListener('visibilitychange', () => {
      const run = soundingRun();
      if (!run?.player.isPlaying?.()) return;
      run.player.setLookahead?.(pageLookahead());
      if (!document.hidden && run.own) holdScreen();
    });

    // The run that sounds: the Library's ▶ while it has one, else the
    // editor's (playing or paused). What follows a run as it sounds — the
    // MIDI output, the look-ahead, Release Holds — reads this, so no road to
    // a run is left out of it. `own`: the editor's, which the panel, the
    // strips and the lock screen are for; `se`: the effect it plays, or null.
    function soundingRun() {
      if (_libraryScorePlayer) return { player: _libraryScorePlayer, se: null, own: false };
      return player ? { player, se: _runSe, own: true } : null;
    }

    // A player whose writes are heard — the page's one place that makes one
    // (tools `check:owners`), so every run says its trigs and holds and queues
    // as far ahead as the page needs. With `ir`, loaded with it (`se`: one of
    // its effects alone); a machine with no emulator yet throws, saying so.
    function soundingPlayer(ir = null, { se = null } = {}) {
      const no = ir && notYet(targetProfile(ir.metadata?.target), 'play');
      if (no) throw new Error(no);
      const p = new IRPlayer(writeToWorklet);
      p.setOnTrig((t, code) => logTrig(p.playedIr(), t, code));
      p.setOnHold((t) => logHold(p.playedIr(), t));
      p.setLookahead(pageLookahead());
      if (ir) p.loadJSON(ir, { se });
      return p;
    }
    // What a loaded run needs outside its player before it plays: its
    // machine's chips and samples in the worklet, and — for a machine whose
    // sound is a MIDI output's — the GM output loaded and its plan made.
    // False when `current` says the request is no longer the latest.
    async function readyRun(p, ir, { se = null, current = () => true } = {}) {
      await syncPcmBankToWorklet(ir, p, current);
      if (!current()) return false;
      if (se == null) await gmReadyFor(ir);
      if (!current()) return false;
      // A score whose sound is a MIDI output's sounds on one only.
      if (se == null && midiSound(ir) && !_midiOutName)
        log('This machine has no sound of its own: choose MMLisp > MIDI > Output (GM, or a MIDI port) to hear it', 'warn');
      return true;
    }

    function onStop() {
      cancelResume();
      stopPlayback();
    }

    function stopPlayback({ quiet = false } = {}) {
      _playEpoch++;
      stopLibraryScorePreview();
      stopFmLiveLoop();
      clearPlayMarks();
      resetChannelVu();
      _vizFrozen = null;
      const wasRunning = !!player; // playing or paused
      stopRun(player);
      player = null;
      _paused = false; // a pause is over with the run it held
      releaseScreen();
      stopBackgroundAudio();
      setMediaSession('none');
      _seHeld.clear();
      refreshSeLit();
      _timeCue = null;
      showTime(0);
      if (wasRunning && !quiet) log('Stopped');
      document.getElementById('btnPlay').classList.remove('active');
      setPlayIcon(false);
      dropPlayheadFx();
      editorView.dispatch({ effects: [setTrackLine.of({ trackIdx: -1 }), setSeq.of({ clear: true })] });
      showIdleValues();
    }

    // Stopped, the keys play on a player of their own at unity, its LFO off
    // (initParamOnlyPlayer): the panel shows those values — what a key sounds
    // at — and a Play then shows the score's.
    function showIdleValues() {
      for (const pc of _panelCtl.values()) {
        pc.held = false;
        showControl(pc, pc.idle());
      }
    }

    // -----------------------------------------------------------------------
    // Menus
    // -----------------------------------------------------------------------
    function toggleMenu(id) {
      const wrap = document.getElementById(id);
      const isOpen = wrap.classList.contains('open');
      closeMenus();
      if (!isOpen) wrap.classList.add('open');
    }
    function closeMenus() {
      document.querySelectorAll('.menu-wrap').forEach(el => el.classList.remove('open'));
    }

    // Open a submenu, closing any sibling submenu under the same parent. Closing
    // a sibling also closes ITS descendants (querySelectorAll is recursive), so
    // moving between top-level submenus never leaves a deeper one dangling.
    function openSubmenu(wrap) {
      const parentWrap = wrap.parentElement?.closest('.menu-wrap');
      if (parentWrap) {
        parentWrap.querySelectorAll('.menu-wrap.open').forEach(el => {
          if (el !== wrap && !el.contains(wrap)) el.classList.remove('open');
        });
      }
      wrap.classList.add('open');
      // No room on the right (a phone, a narrow window): unfold it in place,
      // under its own row, instead of past the screen's edge.
      wrap.classList.remove('inline');
      const sub = wrap.querySelector(':scope > .submenu-dropdown');
      if (sub && sub.getBoundingClientRect().right > window.innerWidth) {
        wrap.classList.add('inline');
        // The menu it unfolds in now scrolls (style.css): bring the new rows
        // into view, as far as they fit under the menu's top.
        sub.scrollIntoView({ block: 'nearest' });
      }
    }

    function toggleSubmenu(id) {
      const wrap = document.getElementById(id);
      if (!wrap) return;
      if (wrap.classList.contains('open')) wrap.classList.remove('open');
      else openSubmenu(wrap);
    }

    // Hover-to-open: a submenu opens on its own after a short dwell, and closes
    // when the pointer leaves. Click still works and opens immediately. The
    // delay keeps a menu from flickering open as the pointer passes over it.
    const SUBMENU_HOVER_DELAY = 250;
    for (const wrap of document.querySelectorAll('.submenu-wrap')) {
      let timer = null;
      const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
      wrap.addEventListener('mouseenter', () => {
        cancel();
        // Only auto-open once this submenu's own menu chain is showing, so a
        // hidden top-level menu is never popped open by a stray hover.
        if (!wrap.parentElement?.closest('.menu-wrap.open')) return;
        timer = setTimeout(() => { timer = null; openSubmenu(wrap); }, SUBMENU_HOVER_DELAY);
      });
      wrap.addEventListener('mouseleave', () => {
        cancel();
        wrap.classList.remove('open');
      });
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-wrap')) closeMenus();
    });
    window.toggleMenu  = toggleMenu;
    window.toggleSubmenu = toggleSubmenu;
    window.closeMenus  = closeMenus;

    const THEME_STORE_KEY = 'mmlisp.theme';
    let _themeState = { id: DEFAULT_THEME_ID, custom: { ...THEMES.default } };
    let _themeReady = false; // true once init finished, so applyColors can repaint canvases

    function applyColors(colors) {
      const root = document.documentElement.style;
      root.setProperty('--background', colors.background);
      root.setProperty('--foreground', colors.foreground);
      root.setProperty('--accent', colors.accent);
      root.setProperty('--error', colors.error);
      const contrast = contrastPole(colors.background);
      root.setProperty('--contrast', contrast);
      // Persist the resolved colors flat so the pre-paint head script can apply
      // them before first paint (no theme math duplicated outside the module).
      try {
        localStorage.setItem('mmlisp.theme.css', JSON.stringify({
          background: colors.background, foreground: colors.foreground,
          accent: colors.accent, error: colors.error, contrast,
        }));
      } catch (_) {}
      // Canvases sample theme colors when they draw; repaint them on theme change.
      if (_themeReady) {
        drawAlgDiagram();
        for (let op = 1; op <= 4; op++) drawOpEnvelope(op);
        _vecEditor?.draw();
        _vizColors = null; // piano roll re-samples colors on its next frame
      }
    }
    function saveThemeState() {
      try { localStorage.setItem(THEME_STORE_KEY, JSON.stringify(_themeState)); } catch (_) {}
    }
    function setTheme(id) {
      _themeState.id = id;
      applyColors(colorsForState(_themeState));
      saveThemeState();
      buildThemeMenu();
    }
    function buildThemeMenu() {
      const list = document.getElementById('themeMenuList');
      if (!list) return;
      const check = id => `<span class="menu-item-shortcut">${_themeState.id === id ? '✓' : ''}</span>`;
      let html = '';
      for (const id of Object.keys(THEMES)) {
        html += `<button class="menu-item" onclick="setTheme('${id}');closeMenus()"><span>${THEMES[id].name}</span>${check(id)}</button>`;
      }
      html += `<button class="menu-item" onclick="openThemeModal()"><span>Custom…</span>${check('custom')}</button>`;
      list.innerHTML = html;
    }
    function buildThemeModal() {
      const wrap = document.getElementById('themeFields');
      if (!wrap || wrap.childElementCount) return;
      wrap.innerHTML = THEME_FIELDS.map(([key, label]) => `
        <div class="theme-field">
          <label for="ct-${key}">${label}</label>
          <input type="color" id="ct-${key}" data-key="${key}">
          <input type="text" id="ct-${key}-hex" data-key="${key}" spellcheck="false">
        </div>`).join('');
      for (const [key] of THEME_FIELDS) {
        const swatch = document.getElementById(`ct-${key}`);
        const text = document.getElementById(`ct-${key}-hex`);
        swatch.addEventListener('input', () => { text.value = swatch.value; onCustomFieldChange(key, swatch.value); });
        text.addEventListener('input', () => {
          const v = text.value.trim();
          if (parseHexRGB(v)) { swatch.value = toHex6(v); onCustomFieldChange(key, v); }
        });
      }
    }
    function onCustomFieldChange(key, value) {
      _themeState.id = 'custom';
      _themeState.custom = { ..._themeState.custom, [key]: value };
      applyColors(_themeState.custom);
      saveThemeState();
      buildThemeMenu();
    }
    function openThemeModal() {
      closeMenus();
      buildThemeModal();
      const seed = { ...colorsForState(_themeState) };
      _themeState = { id: 'custom', custom: seed };
      for (const [key] of THEME_FIELDS) {
        document.getElementById(`ct-${key}`).value = toHex6(seed[key]);
        document.getElementById(`ct-${key}-hex`).value = seed[key];
      }
      applyColors(seed);
      saveThemeState();
      buildThemeMenu();
      document.getElementById('themeModal').hidden = false;
    }
    function closeThemeModal() {
      document.getElementById('themeModal').hidden = true;
    }
    function resetCustomTheme() {
      const base = THEMES[DEFAULT_THEME_ID];
      _themeState.custom = { ...base };
      for (const [key] of THEME_FIELDS) {
        document.getElementById(`ct-${key}`).value = toHex6(base[key]);
        document.getElementById(`ct-${key}-hex`).value = base[key];
      }
      applyColors(_themeState.custom);
      saveThemeState();
    }
    function initTheme() {
      try {
        const parsed = JSON.parse(localStorage.getItem(THEME_STORE_KEY) || 'null');
        if (parsed && typeof parsed === 'object') {
          if (parsed.id) _themeState.id = parsed.id;
          if (parsed.custom) _themeState.custom = { ...THEMES.default, ...parsed.custom };
        }
      } catch (_) {}
      if (_themeState.id !== 'custom' && !THEMES[_themeState.id]) _themeState.id = DEFAULT_THEME_ID;
      applyColors(colorsForState(_themeState));
      buildThemeMenu();
    }
    document.getElementById('themeModal').addEventListener('click', (e) => {
      if (e.target.id === 'themeModal') closeThemeModal();
    });
    // Generic info modals (About / Licenses): open/close by id, close on overlay click.
    window.openInfoModal = (id) => { closeMenus(); document.getElementById(id).hidden = false; };
    window.closeInfoModal = (id) => { document.getElementById(id).hidden = true; };
    for (const id of ['aboutModal', 'licenseModal', 'shareModal', 'videoModal', 'newModal']) {
      document.getElementById(id).addEventListener('click', (e) => {
        if (e.target.id === id) window.closeInfoModal(id);
      });
    }
    window.setTheme = setTheme;

    // MMLisp > Language: the reference's summaries and the snippets'
    // descriptions (i18n.js). The Library's items carry the texts, so the
    // list is read again; the completion and the hover read at show time.
    function buildLanguageMenu() {
      const list = document.getElementById('languageMenuList');
      list.innerHTML = LANGUAGES.map(([id, name]) =>
        `<button class="menu-item" onclick="setUiLanguage('${id}');closeMenus()"><span>${name}</span>` +
        `<span class="menu-item-shortcut">${language() === id ? '\u2713' : ''}</span></button>`).join('');
    }
    function setUiLanguage(id) {
      setLanguage(id);
      buildLanguageMenu();
      _libLoad = null;
      if (_libList) ensureLibrary();
      renderLessons(); // their texts, in the pane and the bar over the editor
    }
    buildLanguageMenu();
    window.setUiLanguage = setUiLanguage;
    window.openThemeModal = openThemeModal;
    window.closeThemeModal = closeThemeModal;
    window.resetCustomTheme = resetCustomTheme;
    initTheme();

    // -----------------------------------------------------------------------
    // Keyboard shortcuts (Cmd on macOS, Ctrl elsewhere): O open, S save,
    // ⇧S save as, B build, K Library, J params, Enter play/pause, . full stop.
    // The editor's own keys are its keymap.
    // -----------------------------------------------------------------------
    let _paused = false;
    let _pausedSec = 0; // where pause left the song (IRPlayer.positionSec)
    let _pausedAsLeft = false; // nothing done since the pause: the resume goes on as it was, the panel's values too
    let _runSrc = null; // the source the playing (or paused) run was compiled from
    let _runSe = null;  // the effect it plays, or null for the song
    let _runIr = null;  // the build it plays (the whole score's, an effect's run too): a swap reads its effect's name
    let _runBankIr = null; // the build whose samples the run has (null: unknown, bake again)
    let _vizFrozen = null; // per-track clocks the piano roll holds when not playing (pause, TIME bar)

    // quiet: a pause the piano roll's drag takes and gives back, not the
    // user's — no log line.
    function onPause({ quiet = false } = {}) {
      if (!quiet) cancelResume();
      _playEpoch++;
      if (!player || !player.isPlaying()) return;
      // The MMLispDRV reference cannot seek; pause degrades to stop.
      if (!(player instanceof IRPlayer)) { onStop(); return; }
      _pausedSec = player.positionSec();
      _pausedAsLeft = true;
      // Freeze each track's playhead so the piano roll stops in place (not reset).
      _vizFrozen = new Map(_vizNotes.map((cell) => [cell.trackIndex, player.trackClock(cell.trackIndex)]));
      stopRun(player);
      releaseScreen();
      setMediaSession('paused'); // the element plays on (silence): the lock screen keeps its controls
      _paused = true;
      if (!quiet) log('Paused');
      setPlayIcon(false);
      document.getElementById('btnPlay').classList.remove('active');
    }

    function onResume({ quiet = false } = {}) {
      if (!player || !_paused) return;
      // Edited while paused: build, and play the new score from the same point
      // (a phone has no Build shortcut, so ▶ is the one tap that applies it).
      if (editorView.state.doc.toString() !== _runSrc) {
        onPlay(null, { fromSec: _pausedSec, se: _runSe });
        return;
      }
      // Resume is a seek back to where pause left it: the song's clock and state
      // pick up from there.
      // Nothing done since the pause: the panel's values go on as they were.
      // (Anything else — a seek, an edit — reads the score's.)
      player.seek(audioCtx, { sec: _pausedSec, hands: _pausedAsLeft ? player.hands() : [] });
      _paused = false;
      _vizFrozen = null;
      playingStarted();
      if (!quiet) log('Resumed', 'info');
      setPlayIcon(true);
      document.getElementById('btnPlay').classList.add('active');
    }

    document.addEventListener('keydown', async (e) => {
      const isMac = navigator.platform.toUpperCase().includes('MAC');
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (!mod) return;

      if (e.key === 'o' && !e.shiftKey) {
        e.preventDefault();
        await openFile();
      } else if (e.key === 's' && e.shiftKey) {
        e.preventDefault();
        await saveFileAs();
      } else if (e.key === 's' && !e.shiftKey) {
        e.preventDefault();
        await saveFile();
      } else if (e.key === 'b' && !e.shiftKey) {
        e.preventDefault();
        buildAction();
      } else if (e.key === 'k' && !e.shiftKey) {
        // Library's search box, from anywhere — the editor included.
        e.preventDefault();
        openLibrary();
      } else if (e.key === 'j' && !e.shiftKey) {
        e.preventDefault();
        toggleParams();
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onPlayToggle();
      } else if (e.key === '.') {
        e.preventDefault();
        _paused = false;
        _pausedSec = 0;
        onStop();
      }
    });


    // -----------------------------------------------------------------------
    // Library (the side panel's second tab; Tools > Library / ⌘K opens it)
    // -----------------------------------------------------------------------
    // One list over what the app ships: the preset sets, the example scores
    // and the snippets. A set's contents are parsed out of the very file a
    // score imports, so a listed name can never drift from the def behind it.
    // The index.json files exist only because a directory cannot be listed
    // over HTTP; they hold paths and nothing else.
    const LIBRARY_SETS_INDEX = '/presets/index.json';
    const LIBRARY_SCORES_INDEX = '/examples/index.json';
    const LIBRARY_SNIPPETS_INDEX = '/snippets/index.json';
    // The machines each snippet plays on, ported (snippet-port.js) — written by
    // tools `npm run gen:snippet-targets`.
    const LIBRARY_SNIPPET_TARGETS = '/snippets/targets.json';

    let _libraryCatalog = null;              // { sets, scores, snippets: [path] }
    const _libraryFileCache = new Map();     // score/snippet path -> { text, about }
    const _librarySetCache = new Map();      // set path -> { path, text, defs }
    let _sideAudition = null;               // the sample preview playing beside the song (playAuditionBlob)
    let _libraryPreviewTimers = [];          // note on/off timers for the FM audition

    async function fetchText(path) {
      const res = await fetch(toFetchablePath(path));
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
      return res.text();
    }

    // Read once, by the panel or by the editor's completion (which lists
    // every set's names), whichever asks first.
    let _libraryCatalogLoad = null;
    function loadLibraryCatalog() {
      _libraryCatalogLoad ??= (async () => {
        const read = async (url) => {
          try { return JSON.parse(await fetchText(url)); }
          catch (e) { log('Library: ' + e.message, 'err'); return []; }
        };
        const [sets, scores, snippets, snippetTargets] = await Promise.all(
          [read(LIBRARY_SETS_INDEX), read(LIBRARY_SCORES_INDEX), read(LIBRARY_SNIPPETS_INDEX), read(LIBRARY_SNIPPET_TARGETS)]);
        _libraryCatalog = { sets, scores, snippets, snippetTargets };
        return _libraryCatalog;
      })();
      return _libraryCatalogLoad;
    }

    function librarySetName(path) {
      return path.replace(/\/[^/]*$/, '').replace(/^presets\//, '');
    }

    function setLibraryNote(text) {
      setTextWithIcons(document.getElementById('libNote'), text);
    }

    // ---- the panel's tabs and the Library list -----------------------------

    // The tab and Library's filters last while the app runs: the gear reopens
    // the panel as it was left, and a fresh launch starts on Params, All.
    let _panelTab = 'params';              // 'params', 'library' or 'lessons'
    let _libList = null;                   // catalog-list.js, made on first open
    let _libLoad = null;                   // the items, read once
    let _libKeyTarget = null;              // the highlighted voice or sample the keys play
    let _libFitsKind;                      // the cursor's track kind the list was filtered for
    const _libFilter = {
      source: 'all',
      fits: false,
      order: 'group',
    };

    function selectPanelTab(tab) {
      _panelTab = tab === 'library' || tab === 'lessons' ? tab : 'params';
      for (const b of document.querySelectorAll('#panelTabs .panel-tab'))
        b.classList.toggle('active', b.dataset.pane === _panelTab);
      document.getElementById('rightPanelBody').hidden = _panelTab !== 'params';
      document.getElementById('libraryPane').hidden = _panelTab !== 'library';
      document.getElementById('lessonPane').hidden = _panelTab !== 'lessons';
      renderLessons();
      if (_panelTab === 'library') {
        ensureLibrary();
        if (libraryStale()) showLibraryItems();
        else if (_libFilter.fits) applyLibFilter(); // the cursor moved while it was away
      }
      else stopLibraryPreview();
      updateLibraryKeys();
    }

    // Tools > Library and ⌘K: the panel, on Library, its search box taking the
    // keys.
    async function openLibrary() {
      if (!_panelOpen) togglePanel();
      selectPanelTab('library');
      if (_isMobile) return; // focusing the box would pop up the phone's keyboard
      const box = document.getElementById('libSearch');
      box.focus();
      box.select();
    }

    // Tools > Params and ⌘J: the panel on Params, or — Params already showing —
    // closed again, as the ⚙ button closes it.
    function toggleParams() {
      if (_panelOpen && _panelTab === 'params') { togglePanel(); editorView.focus(); return; }
      if (!_panelOpen) togglePanel();
      selectPanelTab('params');
    }

    function libraryShown() {
      return _panelOpen && _panelTab === 'library';
    }

    // The keys play the highlighted preset while Library shows — an FM voice
    // or a sample; the dock hides for anything else (a macro has no sound of
    // its own to play: the keys write a key-on and run no macro).
    function libraryKeyTarget() {
      return libraryShown() ? _libKeyTarget : null;
    }

    function updateLibraryKeys() {
      const dock = document.getElementById('keyboardDock');
      // Library without a voice or sample picked, and Guide, play nothing of
      // their own on the keys: the keyboard goes, and the pane has the room.
      if (dock) dock.hidden = (libraryShown() && !_libKeyTarget) || (_panelOpen && _panelTab === 'lessons');
      updateKeyboardUiState();
    }

    function libHint(item) {
      if (item) return '';
      if (_isMobile) return '▶ plays · Insert puts it at the cursor · a voice, sample or wave plays on the keys';
      return '↑↓ select · ←→ fold · Space play · Enter insert · Esc back to the score';
    }

    function setLibSource(source) {
      _libFilter.source = source;
      applyLibFilter();
    }

    // What the track at the cursor takes: an fm… track voices, a pcm… track
    // samples, a PSG track macros (trackKindAt, as the completion asks), and
    // nothing marked as lacking on the score's machine.
    function libFitsFn() {
      if (!_libFilter.fits) { _libFitsKind = undefined; return null; }
      const { state } = editorView;
      const track = trackKindAt(state.doc.toString(), state.selection.main.head);
      _libFitsKind = track;
      // Outside a track, what the score's machine can play.
      if (track == null) return (it) => it.source !== 'presets' || !it.mark;
      const chip = { voice: 'fm', sample: 'pcm', psg: 'psg', wave: 'wave', midi: 'midi' }[track];
      return (it) => it.source === 'ref' ? !it.tracks || it.tracks.includes(chip)
        : it.source !== 'presets' ? true
        : !it.mark && (it.kind === 'macro' || ((track === 'voice' || track === 'midi') && it.kind === 'fm')
          || (track === 'sample' && it.kind === 'pcm') || (track === 'wave' && it.kind === 'wave'));
    }

    // A chip that means nothing for the source picked is disabled, and its
    // setting rests until a source it applies to comes back: Fits track has
    // nothing to sort in the snippets and scores, which fit any track. (What
    // a kind of def is to look for, the presets' groups are: a set is one
    // kind, and Fits track narrows to what the track at the cursor takes.)
    function applyLibFilter() {
      const { source } = _libFilter;
      const fitsApply = source !== 'snippets' && source !== 'scores';
      for (const b of document.querySelectorAll('#libSources .lib-seg-btn')) {
        b.classList.toggle('active', b.dataset.source === source);
        b.setAttribute('aria-checked', String(b.dataset.source === source));
      }
      const fits = document.getElementById('libFits');
      fits.disabled = !fitsApply;
      fits.classList.toggle('active', fitsApply && _libFilter.fits);
      document.getElementById('libOrder').classList.toggle('active', _libFilter.order === 'az');
      _libList?.setFilter({
        source,
        fits: fitsApply ? libFitsFn() : null,
        order: _libFilter.order,
      });
    }

    // The cursor moved: re-filter only when it moved into another kind of track.
    function libraryCursorMoved() {
      if (libraryShown() && libraryStale()) showLibraryItems();
      if (!_libFilter.fits || !libraryShown()) return;
      const { state } = editorView;
      if (trackKindAt(state.doc.toString(), state.selection.main.head) !== _libFitsKind) applyLibFilter();
    }

    function initLibrary() {
      const box = document.getElementById('libSearch');
      for (const chip of document.querySelectorAll('#libraryPane .lib-chip')) chip.dataset.label = chip.textContent;
      _libList = createCatalogList({
        list: document.getElementById('libList'),
        note: document.getElementById('libNote'),
        hint: libHint,
        onHighlight: (item) => {
          _libKeyTarget = item?.keys ?? null;
          updateLibraryKeys();
        },
      });
      box.addEventListener('input', () => _libList.setFilter({ query: box.value }));
      document.getElementById('libSources').addEventListener('click', (e) => {
        const b = e.target.closest('.lib-seg-btn');
        if (b) setLibSource(b.dataset.source);
      });
      document.getElementById('libKinds').addEventListener('click', (e) => {
        const b = e.target.closest('.lib-chip');
        if (!b) return;
        if (b.id === 'libFits') _libFilter.fits = !_libFilter.fits;
        else if (b.id === 'libOrder') _libFilter.order = _libFilter.order === 'az' ? 'group' : 'az';
        applyLibFilter();
      });
      // The list's keys, from the search box (where Space and ←→ stay text)
      // and from the list. Esc empties the search, then goes back to the score.
      document.getElementById('libraryPane').addEventListener('keydown', (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          if (box.value) {
            box.value = '';
            _libList.setFilter({ query: '' });
          } else {
            if (_isMobile && _panelOpen) togglePanel();
            editorView.focus();
          }
          return;
        }
        if (_libList.key(e, e.target === box)) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
      applyLibFilter();
    }

    function ensureLibrary() {
      if (!_libList) initLibrary();
      _libLoad ??= loadLibraryItems()
        .then((loaded) => { _libLoaded = loaded; showLibraryItems(); })
        .catch((e) => log('Library: ' + e.message, 'err'));
      return _libLoad;
    }

    // The language reference (reference.js) as Library items: Insert writes the
    // entry's form at the cursor, ▶ plays its example on the Library's own player,
    // and the note line shows the syntax, the summary and the example.
    function referenceItems() {
      const label = new Map(REFERENCE_CATEGORIES);
      const kindOf = (e) => e.cat === 'curves' ? 'curve' : e.cat === 'fx' ? 'effect'
        : e.cat === 'channels' ? 'channel' : e.name.startsWith(':') ? 'keyword'
        : /^\(?def\b/.test(e.name) ? 'def' : e.name.startsWith('(') ? 'form' : 'syntax';
      return REFERENCE.map((e) => {
        const file = { path: `reference/${e.name}`, text: e.example, snippet: true };
        return {
          key: 'ref:' + e.name,
          source: 'ref',
          group: 'ref:' + e.cat,
          groupLabel: refCategoryLabel(e.cat, label.get(e.cat)),
          name: e.name,
          aliases: namesOf(e), // a form's head first: `x` finds (x …) by its start
          kind: kindOf(e),
          tracks: e.tracks,
          about: refSummary(e),
          detail: `${e.syntax}\n${refSummary(e)}\n\n${e.example}\n\u2014 language ${e.section}`,
          audition: () => toggleLibraryScorePreview(file),
          keys: null,
          actions: [{ label: 'Insert', title: `Insert ${e.insert.split('\n')[0]} at the cursor`,
            run: () => insertReferenceText(e) }],
        };
      });
    }

    function insertReferenceText(e) {
      const { from, to } = editorView.state.selection.main;
      editorView.dispatch({ changes: { from, to, insert: e.insert } });
      setLibraryNote(`Inserted ${e.name}`);
      showInserted(from, from + e.insert.length);
    }

    // Every source as one array of items (catalog-list.js). A preset's
    // description is the comment line above its def, as the completion shows.
    // Does the list still go by the score's machine and imports?
    function libraryStale() {
      return _builtTarget !== _libTarget || _importSources !== _libImports;
    }

    // The list for the score's machine: its built-in names first, and what
    // each row lacks there as a mark. Nothing is hidden for the machine; Fits
    // track does that, when asked.
    function showLibraryItems() {
      if (!_libLoaded) return;
      _libTarget = _builtTarget;
      _libImports = _importSources;
      const target = targetProfile(_libTarget);
      const items = _libLoaded.items.map((it) => {
        const mark = it.markOn?.(target) ?? null;
        // A machine with no wave channel has nothing to play a wave on.
        return it.keys?.kind === 'wave' && mark ? { ...it, mark, keys: null, audition: null } : { ...it, mark };
      });
      _libList.setItems([...builtinLibraryItems(target), ...items], _libLoaded.groupActions);
      applyLibFilter();
    }

    // A built-in name is the row's whole text: a track writes it, nothing else.
    // One an import's voice hides is not what a track of that name plays.
    function builtinLibraryItems(target) {
      const score = `(def-score :target ${target.name})`;
      const hidden = importedDefs().fm;
      return builtinNames(target).filter((d) => d.kind !== 'voice' || !hidden.has(d.name)).map((d) => {
        const voice = d.kind === 'voice';
        const name = d.name;
        const part = target.parts.find((p) => p.kit && !voice);
        const head = part ? target.headsOf(part.name)[0] : null;
        const regs = voice ? parseFmDefRegs(parse(`(def-fm voice ${name})`)[0], () => null, target.name) : null;
        return {
          key: `builtin#${name}`, source: 'presets', group: 'built-in', groupLabel: 'Built-in', name,
          kind: voice ? 'fm' : 'pcm', about: d.about, detail: `${d.about} (${d.from}): needs no def and no import`,
          audition: voice ? () => previewLibraryFm({ name, regs })
            : () => toggleLibraryScorePreview({ path: `builtin/${name}`, snippet: true, text: `${score}\n(${head} ${name} :len 2 c)\n` }),
          keys: voice ? { kind: 'fm', def: { name, regs } } : null,
          actions: [{ label: 'Insert', title: 'Write the name at the cursor', run: () => insertLibraryName(name) }],
        };
      });
    }

    function insertLibraryName(name) {
      const { from, to } = editorView.state.selection.main;
      editorView.dispatch({ changes: { from, to, insert: name } });
      setLibraryNote(`Inserted ${name}`);
      showInserted(from, from + name.length);
    }

    async function loadLibraryItems() {
      const catalog = await loadLibraryCatalog();
      const items = referenceItems();
      const groupActions = {};
      const sets = await Promise.all(catalog.sets.map((path) => loadLibrarySet(path)
        .catch((e) => { log('Library: ' + e.message, 'err'); return null; })));
      for (const set of sets.filter(Boolean)) {
        const label = librarySetName(set.path);
        const about = new Map(scanDefNames(set.text, label).map((d) => [d.name, d.about]));
        const importSet = { label: 'Import set', title: `Add (import "${set.path}") to the top of the score`,
          run: () => insertLibraryImport(set.path) };
        groupActions[set.path] = [importSet];
        for (const def of set.defs) {
          // A voice, a macro and a sample read the same pasted (ownDefText).
          const copy = def.kind === 'fm' || def.kind === 'macro' || def.kind === 'pcm' || def.kind === 'wave';
          items.push({
            key: `${set.path}#${def.name}`,
            source: 'presets',
            group: set.path,
            groupLabel: label,
            name: def.name,
            kind: def.kind,
            about: about.get(def.name) ?? '',
            audition: def.kind === 'def' ? null : () => previewLibraryDef(set, def),
            markOn: (target) => assetMark(target, wavesOf(set, def) ? 'wave' : def.kind),
            keys: def.kind === 'fm' || def.kind === 'pcm' ? { kind: def.kind, set, def } : waveKeys(set, def),
            actions: copy
              ? [{ label: 'Insert', title: 'Insert the def at the cursor', run: () => insertLibraryDefText(set, def) }]
              : [importSet],
          });
        }
      }
      for (const [source, paths] of [['snippets', catalog.snippets], ['scores', catalog.scores]]) {
        const snippet = source === 'snippets';
        const loaded = await Promise.all(paths.map(async (path) => {
          try { return { path, ...(await loadLibraryFile(path)) }; }
          catch (e) { log('Library: ' + e.message, 'err'); return null; }
        }));
        for (const f of loaded.filter(Boolean)) {
          const dir = f.path.replace(/\/[^/]*$/, '');
          const file = { path: f.path, text: f.text, snippet };
          // A snippet plays where its port compiles (targets.json); a score
          // where every channel it writes is the machine's.
          const plays = (snippet && catalog.snippetTargets?.[f.path]) || targetsWith(channelHeads(f.text));
          const open = { label: 'Open', title: 'Open in the editor, replacing what is there',
            run: async () => {
              if (!snippet) return openLibraryScore(f.path, libraryCompileName(file));
              const ported = await portedSnippet(file);
              if (ported) openLibraryScore(f.path, libraryCompileName(file), ported.score);
            } };
          items.push({
            key: f.path,
            source,
            group: dir,
            groupLabel: snippet ? dir.replace(/^snippets\//, '') : dir,
            name: f.path.split('/').pop().replace(/\.mmlisp$/, ''),
            kind: snippet ? 'snippet' : 'score',
            about: snippet ? snippetAbout(f.path, f.about) : f.about,
            audition: async () => {
              if (!snippet) return toggleLibraryScorePreview(file);
              const ported = await portedSnippet(file);
              if (ported) toggleLibraryScorePreview({ ...file, text: ported.score });
            },
            markOn: (target) => (plays.includes(target.name) ? null : `not ${target.name}`),
            keys: null,
            actions: snippet
              ? [{ label: 'Insert', title: 'Insert at the cursor (its imports go to the top)', run: async () => {
                const ported = await portedSnippet(file);
                if (ported) insertLibrarySnippet({ ...file, text: ported.text });
              } }, open]
              : [open],
          });
        }
      }
      items.push(...await guideItems());
      return { items, groupActions };
    }

    // The Guide's steps (tutorial/), so a search finds how the app is used —
    // `export`, `tap tempo` — as it finds the language: Open goes to the step.
    // Reference as the language's entries are (under All and Ref, their
    // groups after the entries'); the Guide tab is their own list.
    async function guideItems() {
      let lessons;
      try { lessons = await loadLessons(); } catch (e) { log('Library: ' + e.message, 'err'); return []; }
      const steps = lessons.flatMap((l, li) => l.steps.map((st, si) => ({ l, li, st, si, key: stepKey(l, st) })));
      const texts = await Promise.all(steps.map(({ key }) =>
        fetchText(`tutorial/${key}.mmlisp`).then(parseStep).catch(() => null)));
      return steps.flatMap(({ l, li, st, si, key }, i) => texts[i] ? [{
        key: 'guide:' + key,
        source: 'ref',
        group: 'guide:' + l.id,
        groupLabel: `Guide · ${lessonText(l.id, l.title)}`,
        name: lessonText(textKeys(key).title, st.title),
        kind: 'lesson',
        about: lessonText(textKeys(key).about, texts[i].about),
        audition: null,
        keys: null,
        actions: [{ label: 'Open', title: 'Open this step in the Guide', run: () => openGuideAt(li, si) }],
      }] : []);
    }

    // The channels a file writes to, whatever machine has them.
    function channelHeads(text) {
      let roots = [];
      try { roots = parse(text); } catch (_) { /* a broken file writes to none */ }
      return [...new Set(roots.filter((n) => n?.kind === 'list' && ALL_CHANNEL_NAMES.has(n.items[0]?.value)).map((n) => n.items[0].value))];
    }

    // A set is read straight from its source: every top-level (def …) becomes a
    // row, classified the way the FM panel already classifies the def under the
    // cursor.
    async function loadLibrarySet(path) {
      const cached = _librarySetCache.get(path);
      if (cached) return cached;
      const entry = librarySetFromText(path, await fetchText(path));
      _librarySetCache.set(path, entry);
      return entry;
    }

    function librarySetFromText(path, text) {
      const defs = [];
      const roots = parse(text);
      for (const node of roots) {
        if (!node || node.kind !== 'list') continue;
        const head = node.items?.[0];
        if (!head || head.kind !== 'atom' || !/^def(-fm|-pcm|-wave)?$/.test(head.value)) continue;
        const nameNode = node.items[1];
        if (!nameNode || nameNode.kind !== 'atom') continue;
        const name = nameNode.value;
        if (isFmVoiceDefNode(node)) {
          defs.push({ name, kind: 'fm', regs: parseFmDefRegs(node, fmDefIn(roots)), node });
        } else if (head.value === 'def-pcm') {
          defs.push({ name, kind: 'pcm', node });
        } else if (head.value === 'def-wave') {
          defs.push({ name, kind: 'wave', node });
        } else {
          // `(def name (macro …))` and nothing else: a named macro, an envelope.
          const body = node.items[2];
          const macro = node.items.length === 3 && body?.kind === 'list' && body.items?.[0]?.value === 'macro';
          defs.push({ name, kind: macro ? 'macro' : 'def', node });
        }
      }
      return { path, text, defs };
    }

    // A lookup for parseFmDefRegs: the top-level def-fm of that name in the
    // parsed `roots`.
    function fmDefIn(roots) {
      return (name) => roots.find((n) => isFmVoiceDefNode(n) && n.items[1]?.value === name) ?? null;
    }

    // A SNIPPET IS WRITTEN AS IF IT SAT AT THE SITE ROOT, next to a new score:
    // its imports read `presets/…`, so the text resolves the same way when it
    // is played from here, opened, or pasted into the score in the editor. An
    // example score keeps its own folder (its imports are relative to it).
    function libraryCompileName(file) {
      return file.snippet ? file.path.split('/').pop() : file.path;
    }

    // A snippet on the score's machine (snippet-port.js): its tracks moved to
    // that machine's channels. `text` is what Insert puts in; `score` adds the
    // machine, for playing and opening it on its own. Null when it has no
    // port there — the note says why.
    async function portedSnippet(file) {
      const target = _builtTarget;
      const name = libraryCompileName(file);
      const imports = await readImportSources(file.text, name).catch(() => new Map());
      const res = portSnippet(file.text, target, portMode(file.path), fmVoiceNames([file.text, ...imports.values()]), imports);
      if (res.error) {
        setLibraryNote(`${file.path.split('/').pop()}: ${res.error}`);
        return null;
      }
      const named = /\(def-score[^)]*:target/.test(res.text);
      return { text: res.text, score: named || target === 'md' ? res.text : `(def-score :target ${target})\n${res.text}` };
    }

    // The leading comment block is the file's description; the first sentence
    // of it is what the note line shows.
    async function loadLibraryFile(path) {
      const cached = _libraryFileCache.get(path);
      if (cached) return cached;
      const text = await fetchText(path);
      const lead = [];
      for (const line of text.split('\n')) {
        const m = /^\s*;+\s?(.*)$/.exec(line);
        if (!m) break;
        lead.push(m[1]);
      }
      const about = lead.join(' ').replace(/\s+/g, ' ').trim();
      const entry = { text, about };
      _libraryFileCache.set(path, entry);
      return entry;
    }

    // ---- preview ----------------------------------------------------------

    // A PREVIEW IS ONE `len 4` c4: enough to tell a sound. Its range is the
    // keyboard's to play, with the cursor on the def.
    const PREVIEW_NOTE_SEC = 0.5;          // len 4 at the default 120 BPM
    const PREVIEW_GAP_SEC = 0.02;          // key-off before the slot ends
    const PREVIEW_MIDI = 60;

    function previewLibraryDef(set, def) {
      if (def.kind === 'fm') return previewLibraryFm(def, set);
      if (def.kind === 'pcm') return previewLibraryPcm(set, def);
      if (wavesOf(set, def)) return previewLibraryWave(set, def);
      if (def.kind === 'macro') return previewLibraryMacro(set, def);
      setLibraryNote(`${def.name} is not a voice, a sample or a macro \u2014 nothing to sound.`);
    }

    // Does a def step waves: a wave, or a macro over them?
    function wavesOf(set, def) {
      return def.kind === 'wave' || (def.kind === 'macro' && /:wave\b/.test(ownDefText(set.text, def.node, set.path)));
    }

    // What the keys play for a wave's row: the wave, and for its role's macro
    // (`wave-piano`) the role's wave, as the keys play no macro.
    function waveKeys(set, def) {
      const name = def.kind === 'wave' ? def.name : def.name.replace(/^wave-/, '');
      const steps = wavesOf(set, def) ? vectorOfWave(set.text, name)?.values : null;
      return steps ? { kind: 'wave', def: { name, steps, set } } : null;
    }

    // A wave's role on the keys: its macro's frames, read off a note of it on
    // the machine the keys are on. The one kind of macro the keys play: a role
    // is that wave's sound, and held still it is not.
    const _keyRoles = new Map(); // `${machine}:${name}` → { level, wave, waves } | null
    function keyRole({ name, set }) {
      const role = `wave-${name}`;
      if (!set.defs.some((d) => d.name === role)) return null;
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      const key = `${machine.name}:${name}`;
      if (_keyRoles.has(key)) return _keyRoles.get(key);
      const { ir } = compileText(`(def-score :target ${machine.name})\n${set.text}\n(${machine.headsOfKind('wave')[0]} ${role} c)`, set.path);
      const note = ir?.tracks[0]?.events.find((e) => e.cmd === 'NOTE_ON')?.args;
      const got = note ? { level: note.velMacro && macroFrames(note.velMacro), wave: note.wave && macroFrames(note.wave), waves: ir.metadata.waves } : null;
      _keyRoles.set(key, got);
      return got;
    }

    // The keys' wave roles, a frame at a time: lane → what it is playing.
    const _keyVoices = new Map();
    let _keyVoiceTimer = 0;
    function startKeyVoice(lane, role, vel = 15) {
      _keyVoices.set(lane, { role, vel, frame: 0, off: false, released: 0 });
      stepKeyVoice(lane);
      _keyVoiceTimer ||= setInterval(() => {
        for (const l of [..._keyVoices.keys()]) stepKeyVoice(l);
        if (!_keyVoices.size) { clearInterval(_keyVoiceTimer); _keyVoiceTimer = 0; }
      }, 1000 / 60);
    }
    function stepKeyVoice(lane) {
      const v = _keyVoices.get(lane);
      if (!player) { _keyVoices.delete(lane); return; } // gone with a new score
      const { level, wave, waves } = v.role;
      const at = (f) => {
        if (!f) return null;
        if (v.off) return f.released[v.released] ?? null;
        if (v.frame < f.held.length) return f.held[v.frame];
        return f.loop == null ? null : f.held[f.loop + ((v.frame - f.loop) % (f.held.length - f.loop))];
      };
      const w = at(wave);
      if (w != null) player.previewWave(lane, waves[w].data, waves[w].name);
      const l = at(level);
      // The role's level is a note's :vel macro: on the key's velocity, under its strip and MASTER.
      if (l != null) player.keyToneLevel(lane, Math.round(l) - (15 - v.vel), audioCtx?.currentTime);
      if (v.off && ++v.released >= (level?.released.length ?? 0)) { _keyVoices.delete(lane); previewPsgNoteOff(lane); }
      else if (!v.off) v.frame++;
    }
    // A key let go: its release plays out, and true if there was a voice.
    function releaseKeyVoice(lane) {
      const v = _keyVoices.get(lane);
      if (!v) return false;
      if (v.off) return true;
      v.off = true;
      if (!v.role.level?.released.length) { _keyVoices.delete(lane); return false; }
      return true;
    }

    // A wave sounds as notes on the score's machine's first wave channel, under
    // its role's macro where its set has one (`piano`, `wave-piano`): alone, a
    // level that does not move, every wave is an organ.
    function previewLibraryWave(set, def) {
      const target = targetProfile(_builtTarget);
      const [head] = target.headsOfKind('wave');
      if (!head) { setLibraryNote(`${def.name} \u2014 ${target.system} has no wave channel to sound it on`); return; }
      const role = set.defs.find((d) => d.name === `wave-${def.name}`) ?? def;
      const text = `(def-score :target ${target.name})\n${set.text}\n(${head} ${role.name} :len 4 c e g > c)\n`;
      return toggleLibraryScorePreview({ path: `wave/${def.name}`, snippet: true, text });
    }

    // The completion list's audition (↑ / ↓ over a voice or sample): the Library's
    // preview, on the def read from wherever the name lives — a preset set, an
    // imported file, or the score itself.
    async function auditionName(d) {
      let set;
      try {
        if (d.set) set = await loadLibrarySet(d.set);
        else if (d.path) set = librarySetFromText(d.path, _importSources.get(d.path) ?? '');
        else set = ownSet();
      } catch { return; }
      const def = set.defs.find((x) => x.name === d.name);
      if (def) previewLibraryDef(set, def);
    }

    // The score's own defs, from its text as it stands — mid-edit, with the
    // form the list is open in (`(pcm1 @`) closed.
    function ownSet() {
      const text = editorView.state.doc.toString();
      for (let close = 0; ; close++) {
        try { return librarySetFromText(null, text + ')'.repeat(close)); }
        catch (e) { if (close >= 16 || !/^Unclosed \(/.test(e.message)) throw e; }
      }
    }

    // Cancel whatever the panel has in flight. The FM run is a JS timer; the
    // PCM hit is already queued inside the worklet, so only a flush recalls it
    // (safe here because during playback a sample preview plays on the side
    // player instead, which stops on its own).
    function stopLibraryPreview() {
      stopLibraryScorePreview();
      for (const t of _libraryPreviewTimers) clearTimeout(t);
      _libraryPreviewTimers = [];
      previewNoteOff(CURSOR_DEF_PREVIEW_CH);
      _sideAudition?.stop();
    }

    // Same path the algorithm-diagram tap uses for the def under the cursor:
    // push the registers onto the preview channel, then play one c4 — which a
    // `:key` voice sounds at its key. A timer rather than a scheduled write, so
    // a second press can cancel the first without flushing a song that may be
    // playing underneath.
    // A machine whose sound is a MIDI output's has no registers to push: the
    // voice sounds as a track naming it does — a GM instrument's name as its
    // program — on a one-note score, as a macro's preview is.
    async function previewLibraryFm(def, set = null) {
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      if (machine.sound === 'midi') {
        const head = machine.headsOf(machine.parts.find((p) => p.programNames).name)[0];
        const defs = !set ? '' : set.path ? `(import "${set.path}")\n` : scoreDefsText(set.text) + '\n';
        const text = `(def-score :target ${machine.name})\n${defs}(${head} :oct 4 :len 2 ${def.name} c)\n`;
        const imports = set?.path ? new Map([[set.path, set.text]]) : set ? _importSources : new Map();
        if (await playLibrarySource(text, set && !set.path ? _lastFileName : 'library-preview.mmlisp', 'fm:' + def.name, imports))
          setLibraryNote(`${def.name} \u2014 c4 on ${head}`);
        return;
      }
      const midi = def.regs.key ?? PREVIEW_MIDI;
      if (!(await initAudio())) return;
      if (!claimPreviewPlayer()) {
        setLibraryNote(`${def.name} \u2014 not sounded while the MMLispDRV backend plays`);
        return;
      }
      applyFmRegsToChannel(CURSOR_DEF_PREVIEW_CH.ch, def.regs);
      _openingVoiceOn = null;
      stopLibraryPreview();
      previewNoteOn(CURSOR_DEF_PREVIEW_CH, midi);
      _libraryPreviewTimers.push(setTimeout(
        () => previewNoteOff(CURSOR_DEF_PREVIEW_CH), (PREVIEW_NOTE_SEC - PREVIEW_GAP_SEC) * 1000));
      setLibraryNote(`${def.name} \u2014 c4${def.regs.key != null ? ` (:key ${def.regs.key})` : ''} on ${CURSOR_DEF_PREVIEW_CH.label}`);
    }

    // A sample sounds on the open score's machine: a c4 on its sample part's
    // first channel, as a one-note score on the Library's own player (as a
    // macro's preview is); while the song plays, its bake on the side player
    // beside it, as the keys' audition does. A machine with no sample part
    // has none to sound it on.
    async function previewLibraryPcm(set, def) {
      if (!(await initAudio())) return;
      stopLibraryPreview();
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      const sp = machine.parts.find((p) => p.bank);
      if (!sp) { setLibraryNote(`${def.name}: the ${machine.system} has no sample channel`); return; }
      const head = machine.headsOf(sp.name)[0];
      const defs = set.path ? `(import "${set.path}")` : scoreDefsText(set.text);
      const text = `(def-score :target ${machine.name})\n${defs}\n(${head} :oct 4 :len 4 ${def.name} c)\n`;
      const name = set.path ? 'library-preview.mmlisp' : _lastFileName;
      const imports = set.path ? new Map([[set.path, set.text]]) : _importSources;
      try {
        if (_fmLiveRaf != null) {
          const { ir, diagnostics } = compileText(text, name, imports);
          const errors = diagnostics.filter((d) => d.severity === 'error');
          if (errors.length > 0) throw new Error(`${errors[0].code} ${errors[0].message}`);
          const samples = await pcmSampleBlobsForMmb(ir);
          if (!samples) throw new Error('sample did not load');
          const blob = bakeAuditionBlob(ir, samples, def.name, PREVIEW_MIDI);
          playAuditionBlob(blob, false, 15);
          setLibraryNote(`${def.name} \u2014 c4, ${blob.data.length} bytes baked`);
          return;
        }
        if (await playLibrarySource(text, name, 'pcm:' + def.name, imports)) setLibraryNote(`${def.name} \u2014 c4 on ${head}`);
      } catch (e) {
        log('Library: ' + e.message, 'err');
        setLibraryNote(String(e.message));
      }
    }

    // A macro shapes a note, so sound one: the def's own lines, then a half
    // note and a rest, so a release section is heard too, on the open score's
    // machine \u2014 on its first square-like channel, which has no voice of
    // its own (what an envelope is for), else a wave's, an FM one, a MIDI
    // channel. It plays on the Library's own player, as a score does.
    const MACRO_PREVIEW_KINDS = ['tone', 'wave', 'fm', 'midi'];
    async function previewLibraryMacro(set, def) {
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      const part = MACRO_PREVIEW_KINDS.map((k) => machine.parts.find((p) => p.kind === k)).find(Boolean);
      const head = part && machine.headsOf(part.name)[0];
      if (!head) { setLibraryNote(`${def.name}: the ${machine.system} has no channel to sound it on`); return; }
      const source = `(def-score :target ${machine.name})\n` + ownDefText(set.text, def.node, set.path) + `\n(${head} :oct 4 :len 2 :vel 15 ${def.name} c _)\n`;
      if (await playLibrarySource(source, 'library-preview.mmlisp', 'macro:' + def.name))
        setLibraryNote(`${def.name} \u2014 c4 on ${head}`);
    }

    // A SCORE PLAYS ON ITS OWN PLAYER, never through the editor's: the song
    // being written keeps its IR, its source map and its mixer state, and the
    // next Play or Build puts its PCM bank back (as a sample preview does).
    // The chip is one chip, so the song stops first.
    async function toggleLibraryScorePreview(file) {
      if (_libraryScorePlayer && _libraryScorePath === file.path) {
        stopLibraryScorePreview();
        setLibraryNote('Stopped.');
        return;
      }
      const ir = await playLibrarySource(file.text, libraryCompileName(file), file.path);
      if (!ir) return;
      const sliders = ir.metadata?.vals?.some((v) => v.public)
        ? ' Its sliders appear once you open it.' : '';
      setLibraryNote(`\u25b6 ${file.path.split('/').pop()} \u2014 Space stops.${sliders}`);
    }

    // Compile `text` under `name` and play it on the Library's player; `key` is
    // what a second \u25b6 on the same thing stops. Returns the IR, or null when
    // nothing played \u2014 the note then says why.
    // `imports`: the sources it imports, when the caller has them.
    async function playLibrarySource(text, name, key, imports = null) {
      if (!(await initAudio())) return null;
      stopLibraryPreview();
      cancelResume();
      if (player) onStop();
      // A second ▶ (or a Stop) while this one loads takes its place.
      const request = ++_libraryPlayEpoch;
      const current = () => request === _libraryPlayEpoch;
      try {
        imports ??= await readImportSources(text, name);
        if (!current()) return null;
        const { ir, diagnostics } = compileText(text, name, imports);
        const errors = diagnostics.filter((d) => d.severity === 'error');
        if (errors.length > 0) throw new Error(`${errors[0].code} ${errors[0].message}`);
        if (!hasNotes(songOrEffectIr(ir, null))) {
          setLibraryNote('No tracks to play.');
          return null;
        }
        _irSource.set(ir, { src: text, name, imports });
        const p = soundingPlayer(ir);
        if (!(await readyRun(p, ir, { current }))) return null;
        p.play(audioCtx);
        _libraryScorePlayer = p;
        _libraryScorePath = key;
        return ir;
      } catch (e) {
        log('Library: ' + e.message, 'err');
        setLibraryNote(String(e.message));
        return null;
      }
    }

    function stopLibraryScorePreview() {
      _libraryPlayEpoch++; // one still loading does not start
      if (!_libraryScorePlayer) return;
      stopRun(_libraryScorePlayer);
      _libraryScorePlayer = null;
      _libraryScorePath = null;
    }

    // ---- insert / open ----------------------------------------------------

    // After an insert the editor takes the focus with the new text selected, so
    // writing goes on from there; a phone's full-screen panel closes to show it.
    function showInserted(from, to) {
      editorView.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      if (_isMobile && _panelOpen) togglePanel();
      editorView.focus();
    }

    function insertLibraryImport(path) {
      const doc = editorView.state.doc.toString();
      const line = `(import "${path}")`;
      if (doc.includes(line)) { setLibraryNote('Already imported.'); return; }
      editorView.dispatch({ changes: { from: 0, to: 0, insert: line + '\n' } });
      setLibraryNote(`Inserted ${line}`);
      showInserted(0, line.length);
    }

    function insertLibraryDefText(set, def) {
      const text = ownDefText(set.text, def.node, set.path, { fileName: _lastFileName });
      const { from, to } = editorView.state.selection.main;
      editorView.dispatch({ changes: { from, to, insert: text + '\n' } });
      setLibraryNote(`Inserted ${def.name} (${text.split('\n').length} lines)`);
      showInserted(from, from + text.length);
    }

    // A snippet's imports go to the top of the score, each once; the rest of
    // it lands at the cursor. Both edits are one transaction, so one undo
    // takes the whole snippet back out.
    function insertLibrarySnippet(file) {
      const importLine = /^\s*\(import\s+"([^"]+)"\)\s*(;.*)?$/;
      const lines = file.text.split('\n');
      const have = new Set(collectImports(editorView.state.doc.toString()));
      const imports = lines
        .filter((l) => importLine.test(l) && !have.has(importLine.exec(l)[1]))
        .map((l) => l.trim());
      const body = lines.filter((l) => !importLine.test(l)).join('\n').trim() + '\n';
      const sel = editorView.state.selection.main;
      const changes = [];
      const head = imports.length ? imports.join('\n') + '\n' : '';
      if (head) changes.push({ from: 0, insert: head });
      changes.push({ from: sel.from, to: sel.to, insert: body });
      editorView.dispatch({ changes });
      const name = file.path.split('/').pop();
      setLibraryNote(`Inserted ${name}` + (imports.length ? ` and ${imports.length} import${imports.length > 1 ? 's' : ''}` : ''));
      const at = sel.from + head.length; // the imports went in above it
      showInserted(at, at + body.trimEnd().length);
    }

    // Open a served score. Its full path becomes the compile filename, so its
    // imports and its samples' `:file` resolve against its own folder rather
    // than the site root (docs/language.md §9.2, §16). A snippet is written
    // for the root, so it opens under its bare name, like a new score.
    async function openLibraryScore(path, compileName = path, text = null) {
      try {
        const src = text ?? await fetchText(path);
        if (!mayReplaceDoc(path.split('/').pop())) return;
        replaceScore({ text: src, name: path.split('/').pop(), path: compileName, resume: false });
        await refreshImportsAndCompile();
        showInserted(0, 0);
        log('Opened ' + path, 'info');
      } catch (e) {
        log('Library: ' + e.message, 'err');
        setLibraryNote(String(e.message));
      }
    }

    // -----------------------------------------------------------------------
    // Guide (Tools > Guide, the panel's Guide tab): the tutorial's steps
    // (lessons.js), each played in a working copy of its own.
    //
    // The session (_lesson): the score set aside when it began (its editor
    // state, undo and all, its file and its name; the draft keeps it
    // meanwhile), the learner's working copy of each step visited, the steps
    // whose answer was shown, and where it is: the step, its parsed file, its
    // Try's state, and whether the list is showing over it. End Lesson puts
    // the score back; opening any other score drops the session
    // (setEditorDoc), as opening it over the score would have.
    //
    // Every change to the session or the progress ends in renderLessons(),
    // which draws the pane and the bar over the editor from one view of them.
    // -----------------------------------------------------------------------
    const LESSONS_INDEX = 'tutorial/lessons.json';

    async function loadLessons() {
      _lessons ??= JSON.parse(await fetchText(LESSONS_INDEX));
      return _lessons;
    }
    function markLessonDone(key) {
      if (_lessonProgress.done.has(key)) return;
      _lessonProgress.done.add(key);
      saveLessonProgress(_lessonProgress);
    }
    // The open step: its lesson, index, def in lessons.json and key.
    function lessonAt() {
      if (!_lesson?.lesson) return null;
      const { lesson, si } = _lesson;
      return { lesson, si, st: lesson.steps[si], key: stepKey(lesson, lesson.steps[si]) };
    }

    // --- the document --------------------------------------------------------
    // What the editor holds, and holding another: the score set aside, a
    // step's working copy, the score put back.
    function currentDocument() {
      return { state: editorView.state, handle: _sourceHandle, name: _sourceFileName, path: _lastFileName, dirty: _docDirty };
    }
    async function swapDocument({ state, handle, name, path, dirty }) {
      // (A step has no handle: Save never writes it over the score's file.)
      replaceScore({ state, handle, name, path, dirty, folder: 'keep', bank: 'keep', resume: false });
      await refreshImportsAndCompile();
    }

    // --- the session ---------------------------------------------------------
    async function startLesson(li, si) {
      if (currentIrURL) { log('Guide: close the .mmb first (File > New).', 'err'); return; }
      const lessons = await loadLessons();
      if (!_lesson) {
        saveDraft(); // the score as it stands is what a reload comes back to
        _lesson = { aside: currentDocument(), copies: new Map(), shown: new Set() };
      }
      await openLessonStep(lessons[li], si);
    }
    // A step's text, and its code as the learner left it (or `code`: its own
    // again, or the answer).
    async function openLessonStep(lesson, si, code = null) {
      const st = lesson.steps[si];
      const key = stepKey(lesson, st);
      const path = `tutorial/${key}.mmlisp`;
      let parsed;
      try { parsed = parseStep(await fetchText(path)); }
      catch (e) { log('Guide: ' + e.message, 'err'); return; }
      const here = lessonAt();
      if (here) _lesson.copies.set(here.key, editorView.state);
      Object.assign(_lesson, { lesson, si, parsed, list: false, status: { state: 'fresh', why: null } });
      if (!st.check) markLessonDone(key); // a step with no Try is done once read
      const kept = code == null ? _lesson.copies.get(key) : null;
      renderLessons();
      await swapDocument({ state: kept ?? newEditorState(code ?? parsed.code), handle: null,
        name: path.split('/').pop(), path, dirty: !!kept });
    }
    async function leaveLesson() {
      if (!_lesson) return;
      const { aside } = _lesson;
      _lesson = null;
      renderLessons();
      await swapDocument(aside);
    }
    // Another score was opened over the lesson: it is the one worked on now.
    function dropLesson() {
      _lesson = null;
      renderLessons();
    }

    // Every compile of the step, Play's and Build's or the quiet one below.
    function lessonCompiled(src, ir, diagnostics) {
      const at = lessonAt();
      if (!at || src !== editorView.state.doc.toString()) return; // a step left behind
      const { st, key } = at;
      _lesson.status = stepState({ check: st.check, code: _lesson.parsed.code, answer: st.answer,
        shown: _lesson.shown.has(key) }, { src, ir, diagnostics });
      if (_lesson.status.state === 'correct') markLessonDone(key);
      renderLessons();
    }
    // An edit in a step is checked as the learner types: a quiet compile of
    // its own — the log and the strips wait for Play or Build, as anywhere.
    let _lessonCheckTimer = null;
    function scheduleLessonCheck() {
      clearTimeout(_lessonCheckTimer);
      _lessonCheckTimer = setTimeout(async () => {
        const src = editorView.state.doc.toString();
        try {
          const r = await compileOffThread(src, _lastFileName, _importSources);
          lessonCompiled(src, r.ir, r.diagnostics);
        } catch (_) { /* Play or Build says what is wrong */ }
      }, 400);
    }

    // --- the buttons ---------------------------------------------------------
    async function openLessons() {
      if (!_panelOpen) togglePanel();
      selectPanelTab('lessons');
    }
    window.openLessons = openLessons;
    // Start Lesson / End Lesson.
    window.toggleLesson = async () => {
      if (_lesson) return leaveLesson();
      const lessons = await loadLessons();
      await startLesson(...(firstUndone(lessons, _lessonProgress.done) ?? [0, 0]));
    };
    window.clearLessonProgress = () => {
      if (!window.confirm(uiText('clear-progress'))) return;
      _lessonProgress.done.clear();
      saveLessonProgress(_lessonProgress);
      renderLessons();
    };
    // The list with the lesson still open: its step is where it was left.
    window.showLessonList = () => {
      if (!_lesson) return;
      _lesson.list = true;
      renderLessons();
    };
    window.stepLesson = async (dir) => {
      const at = lessonAt();
      const to = at && neighbor(_lessons, _lessons.indexOf(at.lesson), at.si, dir);
      if (to) await openLessonStep(_lessons[to[0]], to[1]);
    };
    window.resetLessonStep = () => {
      const at = lessonAt();
      if (!at) return;
      _lesson.shown.delete(at.key); // trying it again, as their own
      openLessonStep(at.lesson, at.si, _lesson.parsed.code);
    };
    window.showLessonAnswer = () => {
      const at = lessonAt();
      if (!at?.st.answer) return;
      _lesson.shown.add(at.key);
      openLessonStep(at.lesson, at.si, at.st.answer + '\n');
    };

    // --- drawing ---------------------------------------------------------------
    // One view of the session and the progress, for the pane and the bar.
    // A Try's or a Tip's text follows its label in the file; alone it starts a sentence.
    const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    function lessonView() {
      const at = lessonAt();
      const step = at && (() => {
        const { lesson, si, st, key } = at;
        const keys = textKeys(key);
        const task = lessonText(keys.task, _lesson.parsed.task);
        const li = _lessons.indexOf(lesson);
        return {
          title: `${lessonText(lesson.id, lesson.title)} · ${lessonText(keys.title, st.title)}`,
          count: `${si + 1} / ${lesson.steps.length}`,
          about: lessonText(keys.about, _lesson.parsed.about),
          task: capital(task),
          // What the app does for it, once the Try is done or its answer shown.
          tip: _lesson.status.state === 'correct' || _lesson.status.state === 'answer'
            ? capital(lessonText(keys.tip, _lesson.parsed.tip)) : '',
          state: _lesson.status.state,
          status: statusText(_lesson.status, _lessonProgress.done.has(key), uiText),
          hasAnswer: !!st.answer,
          back: !!neighbor(_lessons, li, si, -1),
          next: !!neighbor(_lessons, li, si, 1),
        };
      })();
      return { open: !!_lesson, list: !step || _lesson.list, step };
    }

    async function renderLessons() {
      const view = lessonView();
      renderLessonBar(view);
      const pane = document.getElementById('lessonPane');
      if (pane.hidden) return; // drawn when the tab is shown (selectPanelTab)
      const go = document.getElementById('lessonGo');
      go.textContent = view.open ? 'End Lesson' : 'Start Lesson';
      go.title = view.open ? 'Back to your score, as you left it'
        : 'From the first step not done yet; your score waits until you end the lesson';
      const clear = document.getElementById('lessonClear');
      clear.hidden = !view.list; // the record, beside the list it ticks
      clear.disabled = !_lessonProgress.done.size;
      document.getElementById('lessonList').hidden = !view.list;
      document.getElementById('lessonStep').hidden = view.list;
      if (view.list) await renderLessonList();
      else renderLessonStep(view.step);
    }

    function renderLessonStep(step) {
      document.getElementById('lessonTitle').textContent = `‹ ${step.title}`;
      document.getElementById('lessonCount').textContent = step.count;
      document.getElementById('lessonAbout').textContent = step.about;
      const tryBox = document.getElementById('lessonTry');
      tryBox.hidden = !step.task;
      tryBox.dataset.state = step.state;
      document.getElementById('lessonTask').textContent = step.task;
      document.getElementById('lessonStatus').textContent = step.status;
      document.getElementById('lessonTip').hidden = !step.tip;
      document.getElementById('lessonTipText').textContent = step.tip;
      document.getElementById('lessonAnswer').hidden = !step.hasAnswer;
      document.getElementById('lessonPrev').disabled = !step.back;
      const next = document.getElementById('lessonNext');
      next.disabled = !step.next;
      next.classList.toggle('active', step.state === 'correct');
    }

    // The bar over the editor: the Try while the step is out of sight — the
    // panel closed (a phone, writing), another tab, or the list over it.
    function renderLessonBar(view) {
      const bar = document.getElementById('lessonBar');
      const step = view.step;
      bar.hidden = !step?.task || (_panelOpen && _panelTab === 'lessons' && !view.list);
      if (bar.hidden) return;
      bar.dataset.state = step.state;
      document.getElementById('lessonBarTask').textContent = step.task;
      document.getElementById('lessonBarStatus').textContent = step.status;
      document.getElementById('lessonBarAnswer').hidden = !step.hasAnswer;
      document.getElementById('lessonBarNext').hidden = step.state !== 'correct' || !step.next;
    }

    // The lessons numbered; a group's (the machines' tours) under its heading.
    async function renderLessonList() {
      const list = document.getElementById('lessonList');
      let lessons;
      try { lessons = await loadLessons(); }
      catch (e) { list.textContent = 'Guide: ' + e.message; return; }
      const at = lessonAt();
      let n = 0;
      list.replaceChildren(...lessons.flatMap((l, li) => {
        const group = document.createElement('div');
        group.className = 'lesson-group';
        const title = document.createElement('div');
        title.className = 'lesson-group-title';
        title.textContent = l.group ? lessonText(l.id, l.title) : `${++n}. ${lessonText(l.id, l.title)}`;
        group.append(title);
        l.steps.forEach((st, si) => {
          const key = stepKey(l, st);
          const row = document.createElement('button');
          row.className = 'lesson-row';
          row.classList.toggle('current', at?.key === key);
          const mark = document.createElement('span');
          mark.className = 'lesson-mark';
          mark.textContent = _lessonProgress.done.has(key) ? '✓' : '';
          const name = document.createElement('span');
          name.textContent = lessonText(textKeys(key).title, st.title);
          row.append(mark, name);
          row.onclick = () => startLesson(li, si);
          group.append(row);
        });
        if (!l.group || l.group === lessons[li - 1]?.group) return [group];
        const heading = document.createElement('div');
        heading.className = 'lesson-heading';
        heading.textContent = l.group;
        return [heading, group];
      }));
      // A group's column is as wide as its longest name, so each name is
      // one line (white-space: nowrap): in em, so it follows the type size.
      // Measured in the names' own font (Open Sans swaps in when it loads)
      // and while the list is shown (renderLessons draws it then).
      await document.fonts?.ready;
      if (!list.clientWidth) return;
      for (const group of list.querySelectorAll('.lesson-group')) {
        group.dataset.col = Math.max(8, ...[...group.querySelectorAll('.lesson-row')].map((row) => {
          const cs = getComputedStyle(row);
          const width = row.lastChild.getBoundingClientRect().right - row.getBoundingClientRect().left + parseFloat(cs.paddingRight);
          return (width + 1) / parseFloat(cs.fontSize);
        }));
      }
      layLessonColumns();
    }
    // As many columns as fit, then as few as keep that many rows, so the rows
    // come out even (2 + 2, not 3 + 1); again as the panel's width or the
    // type size changes.
    function layLessonColumns() {
      for (const group of document.querySelectorAll('#lessonList .lesson-group')) {
        const n = group.querySelectorAll('.lesson-row').length;
        const width = group.clientWidth;
        if (!n || !width || !group.dataset.col) continue;
        const cs = getComputedStyle(group);
        const gap = parseFloat(cs.columnGap) || 0;
        const fit = Math.max(1, Math.min(n, Math.floor((width + gap) / (group.dataset.col * parseFloat(cs.fontSize) + gap))));
        group.style.setProperty('--lesson-cols', Math.ceil(n / Math.ceil(n / fit)));
      }
    }
    new ResizeObserver(layLessonColumns).observe(document.getElementById('lessonList'));

    // -----------------------------------------------------------------------
    // Share (File > Share…): the score travels in the link's fragment,
    // deflate-raw + base64url, so posting it needs no server and the fragment
    // never reaches one. `n` keeps the compile name: a score from the served
    // tree (the Library) resolves its imports and samples against its own folder
    // there, exactly as it did for the sharer.
    // -----------------------------------------------------------------------

    function bytesToBase64Url(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function base64UrlToBytes(str) {
      const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }

    async function pipeBytes(bytes, transform) {
      const stream = new Blob([bytes]).stream().pipeThrough(transform);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }

    async function shareFor(src, name) {
      const packed = await pipeBytes(new TextEncoder().encode(src), new CompressionStream('deflate-raw'));
      const n = name && name !== 'untitled.mmlisp' ? name : '';
      const s = bytesToBase64Url(packed);
      const params = new URLSearchParams();
      if (n) params.set('n', n);
      // `s` last and unescaped: base64url is already fragment-safe.
      const head = params.toString();
      return { n, s, url: location.origin + location.pathname + '#' + (head ? head + '&' : '') + 's=' + s };
    }

    // The short form (/s/<id>) from the deployment's share store (live/worker/),
    // `f` the files it carries (a ZIP, base64url). null wherever there is none
    // — the dev server, offline, an unconfigured store — and the long link,
    // which needs no server, stands in.
    async function shortShareUrl({ n, s, f }) {
      try {
        const res = await fetch('/api/share', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(f ? { n, s, f } : { n, s }),
          signal: AbortSignal.timeout(f ? 20000 : 6000), // files: a phone's upload
        });
        if (!res.ok) return null;
        // On this page's own origin, not the server's idea of it: under
        // `wrangler dev` that is the deployment's domain.
        const { id } = await res.json();
        return typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id) ? `${location.origin}/s/${id}` : null;
      } catch {
        return null;
      }
    }

    // Imports and samples the link cannot carry: those that resolved only from
    // the opened folder or a drop, not from the served tree a viewer fetches.
    async function unsharedFiles(ir) {
      const paths = [..._importSources.keys()];
      for (const d of ir?.metadata?.samples ?? []) {
        const p = d.resolvedFile ?? d.file;
        if (p) paths.push(p);
      }
      const missing = [];
      for (const path of new Set(paths)) {
        let served = false;
        try { served = (await fetch(toFetchablePath(path), { method: 'HEAD' })).ok; } catch { /* not served */ }
        if (!served) missing.push(path);
      }
      return missing;
    }

    // The folder the score's paths are relative to, as the compile name says:
    // '' for an opened folder's score (its name is bare), the served tree's
    // folder for a Library score.
    const scoreDir = () => (_lastFileName.includes('/') ? _lastFileName.replace(/\/[^/]*$/, '') : '');

    // The files a share carries (share-files.js): each one unsharedFiles
    // finds, read from where the page holds it — the opened folder or
    // archive, a drop, an imported bank — and made ready to travel, at its
    // path from the score's folder. One outside that folder stays behind, and
    // so does one the page cannot read. A wav a def counts in frames or plays
    // at a :rate of its own keeps its rate. [{ path, bytes }].
    async function shareFiles(ir, paths) {
      const dir = scoreDir();
      const ownRate = new Set((ir?.metadata?.samples ?? [])
        .filter((d) => d.rate != null || d.offset != null || d.frames != null)
        .map((d) => d.resolvedFile ?? d.file));
      const files = [];
      for (const path of paths) {
        const rel = !dir ? path : path.startsWith(dir + '/') ? path.slice(dir.length + 1) : null;
        let bytes = null;
        try {
          if (rel == null) bytes = null;
          else if (/\.mmlisp$/i.test(path)) {
            const text = _importSources.get(path);
            if (text != null) bytes = new TextEncoder().encode(text);
          } else {
            const held = _pcmSampleCache.get(path);
            const file = (await sampleBytesFromSourceDir(path)) ?? (held ? wavBytes(held.data, held.sampleRate) : null);
            if (file) bytes = carriedWav(file, { keepRate: ownRate.has(path) });
          }
        } catch (e) {
          log(`Share: ${path}: ${e.message}`, 'err');
        }
        if (bytes) files.push({ path: rel, bytes });
      }
      return files;
    }

    const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;

    let _shareUrl = '';
    let _shareTitle = '';

    async function openShare() {
      if (currentIrURL && !_lastGoodIR) {
        log('Share: a binary MMB has no source to share', 'err');
        return;
      }
      const src = editorView.state.doc.toString();
      const { ir, ok } = await refreshImportsAndCompile();
      _shareTitle = (_sourceFileName || _lastFileName || 'untitled.mmlisp').replace(/\.[^.]*$/, '');
      const share = await shareFor(src, _lastFileName);
      // The local files go with a short link (the server keeps them beside
      // the score); a long one carries the text alone.
      const missing = ok ? await unsharedFiles(ir) : [];
      const files = missing.length ? await shareFiles(ir, missing) : [];
      const bundle = files.length ? await shareBundle(_lastFileName, src, files) : null;
      let shortUrl = null, carried = [];
      if (bundle?.zip) {
        shortUrl = await shortShareUrl({ ...share, f: bytesToBase64Url(bundle.zip) });
        if (shortUrl) carried = bundle.carried;
      }
      shortUrl ??= await shortShareUrl(share);
      _shareUrl = shortUrl || share.url;
      document.getElementById('shareUrl').value = _shareUrl;
      document.getElementById('shareMeta').textContent = shortUrl
        ? 'Short link — the score is stored on the server, unchanged for good.'
        : `${_shareUrl.length.toLocaleString()} characters in the link · ${src.length.toLocaleString()} in the source`;
      const filesEl = document.getElementById('shareFiles');
      filesEl.textContent = carried.length
        ? 'With its files: ' + carried.map((f) => `${f.path} (${kb(f.size)})`).join(', ')
        : '';
      filesEl.hidden = !carried.length;
      document.getElementById('shareNativeBtn').hidden = !navigator.share;
      const warnEl = document.getElementById('shareWarn');
      const warns = [];
      if (!ok) warns.push('The score does not compile right now — it will not play for others either.');
      const dir = scoreDir();
      const carriedPaths = new Set(carried.map((f) => (dir ? `${dir}/${f.path}` : f.path)));
      const notCarried = missing.filter((p) => !carriedPaths.has(p));
      if (notCarried.length) {
        warns.push((shortUrl ? 'Not included — files the link cannot carry (outside the score\'s folder, unreadable, or past its 256 KB): '
          : 'Not included — files go only with a short link, and the share server is not reachable here: ') + notCarried.join(', '));
      }
      if (_shareUrl.length > 8000) warns.push('This link is very long; some services may cut it off.');
      warnEl.textContent = warns.join('\n');
      warnEl.hidden = warns.length === 0;
      document.getElementById('shareCopyBtn').textContent = 'Copy link';
      window.openInfoModal('shareModal');
      document.getElementById('shareUrl').select();
    }

    async function copyShareUrl() {
      const btn = document.getElementById('shareCopyBtn');
      try {
        await navigator.clipboard.writeText(_shareUrl);
      } catch {
        const input = document.getElementById('shareUrl');
        input.select();
        document.execCommand('copy');
      }
      btn.textContent = 'Copied';
      log('Share link copied', 'info');
    }

    function postShare(where) {
      const text = `${_shareTitle} — MMLisp`;
      if (where === 'native') {
        navigator.share({ title: text, url: _shareUrl }).catch(() => { /* dismissed */ });
        return;
      }
      window.open('https://x.com/intent/post?' + new URLSearchParams({ text, url: _shareUrl }), '_blank', 'noopener');
    }

    // Open the score a share link carries. It opens like a new, unsaved score
    // (fresh mixer, no folder), stopped: a page may not start audio before a
    // gesture, so the prompt over the editor is that gesture.
    async function loadSharedFromHash() {
      const params = new URLSearchParams(location.hash.slice(1));
      const data = params.get('s');
      if (!data) return;
      let src;
      try {
        src = new TextDecoder().decode(await pipeBytes(base64UrlToBytes(data), new DecompressionStream('deflate-raw')));
      } catch (e) {
        log('Share link: could not read the score (' + e.message + ')', 'err');
        await refreshImportsAndCompile();
        return;
      }
      const name = params.get('n') || 'untitled.mmlisp';
      // The files it carries (share-files.js): the folder it opens in, read in
      // memory, the score at its root — so it compiles under its bare name.
      let folder = null;
      const filesId = params.get('f');
      if (filesId) {
        try {
          const res = await fetch(`/api/share/${encodeURIComponent(filesId)}/files`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          folder = await sharedFolder(new Uint8Array(await res.arrayBuffer()), name);
        } catch (e) {
          log('Share link: its files could not be read (' + e.message + ')', 'err');
        }
      }
      // Only looking at someone's score must not replace your own draft: it
      // becomes the draft at its first edit.
      const shown = name.split('/').pop();
      replaceScore({ text: src, name: shown, path: folder ? shown : name, folder: folder ?? 'clear', draft: false });
      if (folder) {
        await refreshFolderFiles();
        updateDocName(); // its place in the folder
      }
      await refreshImportsAndCompile();
      log('Opened shared score ' + _sourceFileName, 'info');
      document.getElementById('sharedPlayLabel').textContent = 'Play ' + _sourceFileName.replace(/\.mmlisp$/i, '');
      document.getElementById('sharedPlay').hidden = false;
    }

    function hideSharedPlay() {
      document.getElementById('sharedPlay').hidden = true;
    }

    function playSharedScore() {
      hideSharedPlay();
      onPlay();
    }

    // -----------------------------------------------------------------------
    // AI bridge (Tools > Connect to AI): an AI client on this computer — Claude
    // Code or Claude Desktop running tools/mcp/mmlisp-mcp.mjs — reads and edits
    // the score here and plays it, over 127.0.0.1 (src/app/ai-bridge.js). The ops
    // below are all it can do: read, edit (one undoable step, logged), build,
    // play, stop. Off until turned on; the choice is remembered, and
    // ?ai-bridge=<port> in the URL turns it on for that port.
    // -----------------------------------------------------------------------

    function lineOf(pos) {
      return editorView.state.doc.lineAt(pos).number;
    }

    // Everything the compiler says about the current text, for the AI link —
    // including the warnings applyCompile leaves unsaid when they repeat.
    async function aiDiagnostics() {
      const src = editorView.state.doc.toString();
      try {
        return (await compileDocFresh({ src })).diagnostics.map((d) => ({
          severity: d.severity, code: d.code, message: d.message, line: d.line, column: d.column, track: d.track,
        }));
      } catch (e) {
        return [{ severity: 'error', code: 'E_PARSE', message: e.message }];
      }
    }

    function aiPlaying() {
      return !!(player && typeof player.isPlaying === 'function' && player.isPlaying());
    }

    const aiBridgeOps = {
      status() {
        return {
          fileName: _lastFileName,
          playing: aiPlaying(),
          length: editorView.state.doc.length,
          lines: editorView.state.doc.lines,
          app: location.origin + location.pathname,
        };
      },

      async read() {
        const { doc, selection } = editorView.state;
        const main = selection.main;
        return {
          fileName: _lastFileName,
          text: doc.toString(),
          cursorLine: lineOf(main.head),
          selection: main.empty ? null : {
            fromLine: lineOf(main.from), toLine: lineOf(main.to), text: doc.sliceString(main.from, main.to),
          },
          playing: aiPlaying(),
          diagnostics: await aiDiagnostics(),
        };
      },

      // `source` replaces the whole score; `edits` are [{find, replace}], each
      // `find` an exact piece of the current text that occurs exactly once.
      // Either way it is one change in the editor's history, so Undo reverts it.
      async write({ source, edits, build = true }) {
        const doc = editorView.state.doc.toString();
        let changes;
        if (typeof source === 'string') {
          changes = [{ from: 0, to: doc.length, insert: source }];
        } else if (Array.isArray(edits) && edits.length) {
          changes = edits.map(({ find, replace }, i) => {
            if (typeof find !== 'string' || !find || typeof replace !== 'string') {
              throw new Error(`edit ${i + 1}: needs a non-empty "find" and a "replace" string`);
            }
            const at = doc.indexOf(find);
            if (at < 0) throw new Error(`edit ${i + 1}: "find" does not occur in the score — read it again`);
            if (doc.indexOf(find, at + 1) >= 0) throw new Error(`edit ${i + 1}: "find" occurs more than once — include more context`);
            return { from: at, to: at + find.length, insert: replace };
          }).sort((a, b) => a.from - b.from);
          changes.forEach((c, i) => {
            if (i && c.from < changes[i - 1].to) throw new Error('two edits overlap');
          });
        } else {
          throw new Error('give "source" (the whole score) or "edits" ([{find, replace}])');
        }
        editorView.dispatch({ changes, userEvent: 'input.ai', scrollIntoView: true });
        log(`AI edited the score (${typeof source === 'string' ? 'whole text' : changes.length + ' change(s)'}) — Undo reverts it`, 'info');
        if (build) await buildAction(); // hot-swaps at the next bar when playing
        return { applied: changes.length, lines: editorView.state.doc.lines, playing: aiPlaying(), diagnostics: await aiDiagnostics() };
      },

      // Audio may start only after the user has interacted with the page; until
      // then the AI gets a Play button put up for the user instead.
      async play({ line } = {}) {
        const unlocked = audioCtx?.state === 'running' || navigator.userActivation?.hasBeenActive;
        if (!unlocked) {
          document.getElementById('sharedPlayLabel').textContent = 'Play';
          document.getElementById('sharedPlay').hidden = false;
          return { started: false, reason: 'the browser only starts audio after a click on the page — a Play button is up for the user' };
        }
        if (aiPlaying()) onStop();
        await onPlay(Number.isInteger(line) ? line : null);
        return { started: aiPlaying(), fromLine: Number.isInteger(line) ? line : null };
      },

      stop() {
        if (aiPlaying()) onStop();
        return { playing: false };
      },
    };

    const aiBridge = createAiBridge({
      port: Number(loadPref('aiBridgePort', AI_BRIDGE_DEFAULT_PORT)) || AI_BRIDGE_DEFAULT_PORT,
      ops: aiBridgeOps,
      onState(state, detail) {
        const el = document.getElementById('aiBridgeCheck');
        if (el) el.textContent = state === 'connected' ? '✓' : state === 'connecting' ? '…' : '';
        if (detail) log('AI: ' + detail, 'info');
        else if (state === 'connected') log(`AI connected (127.0.0.1:${aiBridge.port})`, 'info');
        else if (state === 'off') log('AI disconnected', 'info');
      },
    });

    function toggleAiBridge() {
      if (aiBridge.state === 'off') {
        savePref('aiBridge', 'on');
        aiBridge.connect();
        log(`AI: waiting for the MMLisp MCP server on 127.0.0.1:${aiBridge.port} (tools/mcp/README.md)`, 'info');
      } else {
        savePref('aiBridge', 'off');
        aiBridge.disconnect();
      }
    }
    window.toggleAiBridge = toggleAiBridge;

    {
      const q = new URLSearchParams(location.search).get('ai-bridge');
      if (q != null) {
        const port = Number(q) || AI_BRIDGE_DEFAULT_PORT;
        savePref('aiBridge', 'on');
        savePref('aiBridgePort', port);
        aiBridge.connect(port);
      } else if (loadPref('aiBridge', 'off') === 'on') {
        aiBridge.connect();
      }
    }

    window.openShare = openShare;
    window.copyShareUrl = copyShareUrl;
    window.postShare = postShare;
    window.playSharedScore = playSharedScore;

    window.openLibrary = openLibrary;
    window.toggleParams = toggleParams;
    window.selectPanelTab = selectPanelTab;

    // The markup's onclick handlers call these.
    window.onPlayToggle = onPlayToggle;
    window.onStop       = onStop;
    window.newFile      = newFile;
    window.openFile     = openFile;
    window.openFolder   = openFolder;
    window.saveFile     = saveFile;
    window.saveFileAs   = saveFileAs;
    window.exportVgm    = exportVgm;
    window.exportMidiFile = exportMidiFile;
    window.exportStems = exportStems;
    window.exportMmb    = exportMmb;
    window.exportWav    = exportWav;

    let _fmTwoOp = false;
    const shownAlg = (alg) => (_fmTwoOp ? TWO_OP : alg);

    function updateOpRoles(alg) {
      alg = shownAlg(alg);
      const carriers = new Set(ALG_CARRIERS[alg] ?? []);
      for (let op = 1; op <= 4; op++) {
        const colEl = document.getElementById(`op-col-${op}`);
        if (colEl) {
          colEl.classList.toggle('carrier',   carriers.has(op));
          colEl.classList.toggle('modulator', !carriers.has(op));
        }
      }
      drawAlgDiagram(alg);
    }

    function drawAlgDiagram(alg) {
      if (alg == null) alg = parseInt(document.getElementById('sl-alg')?.value ?? '0', 10) || 0;
      alg = shownAlg(alg);
      const c = document.getElementById('algDiagram');
      const pos = ALG_LAYOUT[alg];
      if (!c || !pos) return;
      const dpr = window.devicePixelRatio || 1;
      const W = c.clientWidth, H = c.clientHeight;
      if (W < 2 || H < 2) return;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      }
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cs = getComputedStyle(document.documentElement);
      const fg = cs.getPropertyValue('--foreground').trim() || '#cfe';
      const accent = cs.getPropertyValue('--accent').trim() || '#7c9';
      const mid = cs.getPropertyValue('--mid').trim() || '#678';
      const carriers = new Set(ALG_CARRIERS[alg] ?? []);

      let cols = 1, rows = 1;
      for (const op in pos) { cols = Math.max(cols, pos[op][0] + 1); rows = Math.max(rows, pos[op][1] + 1); }

      // Box size is fixed by height so every algorithm uses the same square,
      // regardless of column count; the boxes + output region are then centered
      // horizontally (4-column algs simply use more of the width).
      const padY = 5, outW = 14, sidePad = 4;
      const box = Math.max(7, Math.min(16, (H - 2 * padY) / 3));
      const rowGap = rows > 1 ? (H - 2 * padY - box) / (rows - 1) : 0;
      const startY = (H - ((rows - 1) * rowGap + box)) / 2;
      const availW = W - 2 * sidePad - outW;
      const colGap = cols > 1 ? Math.min(box * 1.7, (availW - box) / (cols - 1)) : 0;
      const layoutW = (cols - 1) * colGap + box;
      const startX = (W - (layoutW + outW)) / 2;
      const cx = (op) => startX + pos[op][0] * colGap + box / 2;
      const cy = (op) => startY + pos[op][1] * rowGap + box / 2;
      const gridRight = startX + layoutW;          // right edge of the operator boxes
      const rightX = gridRight + outW;             // output line reaches here
      const busX = (gridRight + rightX) / 2;       // bend region (boxes→bus) == output line (bus→edge)

      // modulation edges — orthogonal (horizontal out, vertical, horizontal in)
      ctx.lineWidth = 1; ctx.strokeStyle = mid; ctx.globalAlpha = 0.85;
      for (const [a, b] of ALG_EDGES[alg]) {
        const ax = cx(a) + box / 2, ay = cy(a), bx = cx(b) - box / 2, by = cy(b);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        if (ay === by) { ctx.lineTo(bx, by); }
        else { const mx = (ax + bx) / 2; ctx.lineTo(mx, ay); ctx.lineTo(mx, by); ctx.lineTo(bx, by); }
        ctx.stroke();
      }

      // carriers → vertical output bus → final output line at the right edge
      ctx.strokeStyle = fg;
      let minY = H, maxY = 0;
      for (const op of carriers) {
        const y = cy(op);
        ctx.beginPath(); ctx.moveTo(cx(op) + box / 2, y); ctx.lineTo(busX, y); ctx.stroke();
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      if (carriers.size > 1) { ctx.beginPath(); ctx.moveTo(busX, minY); ctx.lineTo(busX, maxY); ctx.stroke(); }
      const midY = (minY + maxY) / 2;
      ctx.beginPath(); ctx.moveTo(busX, midY); ctx.lineTo(rightX, midY); ctx.stroke();

      // feedback always self-modulates op1; emphasise op1 below while FB is active.
      const fb = parseInt(document.getElementById('sl-fb')?.value ?? '0', 10) || 0;

      // operator boxes (op1 emphasised while feedback is active)
      ctx.font = `${Math.round(box * 0.62)}px ui-monospace, monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const op of Object.keys(pos).map(Number)) {
        const col = carriers.has(op) ? fg : accent;
        const emph = op === 1 && fb > 0;
        const ox = cx(op), oy = cy(op), x = ox - box / 2, y = oy - box / 2;
        if (emph) {
          ctx.globalAlpha = 0.2; ctx.fillStyle = col;
          ctx.fillRect(x, y, box, box);
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = emph ? 2 : 1.3;
        ctx.fillStyle = ctx.strokeStyle = col;
        ctx.strokeRect(x, y, box, box);
        ctx.fillText(String(op), ox, oy + 0.5);
      }
    }

    // `lookup(name)` finds the def-fm a voice extends, so a derived voice gets
    // its base's registers under its own; a base out of reach is skipped.
    // `regs.key` is the voice's `:key`.
    function parseFmDefRegs(defNode, lookup = null, target) {
      const regs = defaultFmRegs();
      const kv = new Map();
      const collect = (node, seen) => {
        const items = isFmVoiceDefNode(node) ? node.items : [];
        const base = items[2];
        if (lookup && base?.kind === 'atom' && !base.value.startsWith(':') && !seen.has(base.value)) {
          const baseNode = lookup(base.value);
          if (baseNode) collect(baseNode, new Set([...seen, base.value]));
          else for (const [word, v] of builtinFmVoice(base.value, target) ?? []) {
            // A built-in base (a ROM voice): its registers, as the compiler has them.
            const k = fmParamToDefKey(word);
            if (k) kv.set(k, v);
          }
        }
        for (let i = 2; i + 1 < items.length; i++) {
          const k = items[i];
          const v = items[i + 1];
          if (!k || k.kind !== 'atom' || !k.value.startsWith(':')) continue;
          if (!v || v.kind !== 'atom') continue;
          // A velocity sensitivity is a ratio 0–1, held as sixteenths.
          const n = /^:vel[1-4]$/.test(k.value) ? Math.round(parseFloat(v.value) * 16) : parseInt(v.value, 10);
          if (Number.isFinite(n)) kv.set(k.value, n);
        }
      };
      collect(defNode, new Set([defNode?.items?.[1]?.value]));
      if (kv.has(':key')) regs.key = Math.max(0, Math.min(127, kv.get(':key')));

      if (kv.has(':alg')) regs.algorithm = kv.get(':alg');
      if (kv.has(':fb')) regs.feedback = kv.get(':fb');
      if (kv.has(':ams')) regs.ams = kv.get(':ams');
      if (kv.has(':fms')) regs.fms = kv.get(':fms');

      for (let op = 1; op <= 4; op++) {
        const o = regs.ops[op - 1];
        for (const pp of OP_REG_PARAMS) {
          const k = fmParamToDefKey(pp.param(op));
          if (kv.has(k)) o[pp.key] = kv.get(k);
        }
        if (kv.has(`:am${op}`)) o.amen = kv.get(`:am${op}`) ? 1 : 0;
        if (kv.has(`:vel${op}`)) o.velK = Math.max(0, Math.min(15, kv.get(`:vel${op}`)));
      }

      return regs;
    }

    // A built-in voice's registers on the score's machine (init-fm, the
    // part's sine, and the OPLL's ROM voices: mmlisp2ir's own), or null.
    function builtinFmVoice(name, target = _lastGoodIR?.metadata?.target) {
      const part = targetProfile(target).parts.find((p) => p.kind === 'fm');
      if (name === 'init-fm') return fmInitVoice(part);
      return opllRomVoices(part).get(name) ?? null;
    }

    // The imported files' defs by name and kind, each file parsed once per
    // import set; in import order, so a later one (an `:over` layer) wins.
    const _importDefs = new WeakMap(); // an _importSources map -> { fm, wave, pcm }: Map(name -> { node, path, text, roots }), and waveSteps
    function importedDefs() {
      let defs = _importDefs.get(_importSources);
      if (!defs) {
        defs = { fm: new Map(), wave: new Map(), pcm: new Map() };
        for (const [path, text] of _importSources) {
          let roots = null;
          try { roots = parse(text); } catch (_) { continue; }
          for (const n of roots) {
            if (n?.kind !== 'list' || n.items[1]?.kind !== 'atom') continue;
            const kind = isFmVoiceDefNode(n) ? 'fm' : { 'def-wave': 'wave', 'def-pcm': 'pcm' }[n.items[0]?.value];
            if (kind) defs[kind].set(n.items[1].value, { node: n, path, text, roots });
          }
        }
        defs.waveSteps = [...defs.wave].flatMap(([name, { text, roots }]) => {
          const steps = vectorOfWave(text, name, { roots })?.values;
          return steps ? [[name, steps]] : [];
        });
        _importDefs.set(_importSources, defs);
      }
      return defs;
    }

    // Copy (the title of the editor showing something): what it shows, as text
    // the score can hold. An import's def starts an edit from there, in the
    // score, where it wins over the import.
    function shownText() {
      const doc = editorView.state.doc;
      const own = (name) => parseCached(doc)?.find((n) => n.kind === 'list' && /^def-(fm|wave|pcm)$/.test(n.items[0]?.value) && n.items[1]?.value === name);
      const defText = (s) => {
        const imp = s.copy;
        if (imp) return ownDefText(imp.text, imp.node, imp.path, { fileName: _lastFileName,
          fx: importFxChain(doc.toString(), _importSources, imp.path, { fileName: _lastFileName }) });
        const node = s.name && own(s.name);
        return node ? ownDefText(doc.toString(), node, '') : null;
      };
      // Dimmed, an editor keeps what it showed, and Copy copies that: the
      // score may have moved on, so a def is looked up again by name and a
      // macro's steps are its values, not its old place in the text.
      if (_editorKind === 'pcm') return _pcmSubject ? defText(_pcmSubject) : null;
      if (_editorKind === 'vector') {
        const s = _vecSubject;
        if (!s) return null;
        if (s.kind === 'wave') return defText(s) ?? `(def-wave ${s.name} :wave [${s.values.join(' ')}])`;
        return s.curve || !s.span || !_vecActive ? `[${s.values.map((v) => v ?? '_').join(' ')}]` : doc.sliceString(s.span.from, s.span.to);
      }
      const fm = _fmCursorDefContext ?? _fmCopied;
      if (fm) return defText(fm) ?? fmPanelDefText(`my-${fm.name}`);
      return _fmShownRegs ? fmPanelDefText('my-voice') : null;
    }

    // A voice with no def to copy (a built-in, a channel as it sounds), from
    // the panel's values. Named apart: a built-in's own name would change every
    // voice that extends it.
    function fmPanelDefText(name) {
      const target = targetProfile(_lastGoodIR?.metadata?.target);
      const values = new Map();
      const put = (param, value) => { if (target.hasWord(param)) values.set(param, value); };
      const value = (id) => document.getElementById(id)?.value;
      for (const [param, id] of [['FM_ALG', 'sl-alg'], ['FM_FB', 'sl-fb'], ['FM_AMS', 'sl-ams'], ['FM_FMS', 'sl-fms']]) put(param, value(id));
      for (const op of [1, 2, 3, 4]) {
        for (const pp of OP_REG_PARAMS) put(pp.param(op), value(`sl-op${op}-${pp.key}`));
        put(`FM_AMEN${op}`, document.getElementById(`chk-amen${op}`)?.checked ? 1 : 0);
      }
      return fmDefText(name, values);
    }

    window.copyShown = async () => {
      const text = shownText();
      if (!text) return;
      try {
        await writeClipboard(text);
        log(`Copied ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`.replace(/\s+/g, ' '), 'info');
      } catch (e) {
        log(`Copy: the browser refused the clipboard (${e.message})`, 'err');
      }
    };

    async function writeClipboard(text) {
      if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
      const area = document.body.appendChild(Object.assign(document.createElement('textarea'), { value: text }));
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('no clipboard here');
    }

    // The FM voice the panel shows when no channel is selected, or null:
    //  - the cursor inside a (def-fm …): that def, edited in place;
    //  - else the cursor on a voice's name (a track's voice switch, a def-mod
    //    :voice): the def it names — the score's own, else an import's, as the
    //    compiler resolves it (a local def wins), or a built-in voice. The last
    //    two are shown read only: nothing in the score to write to.
    // A voice extending another resolves its base the same way, across files.
    function findFmDefAtCursor() {
      const state = editorView.state;
      const head = state.selection.main.head;
      const cursorLine = state.doc.lineAt(head).number;
      const ast = parseCached(state.doc);
      if (!ast) return null;
      const imported = importedDefs().fm;
      const local = fmDefIn(ast);
      const lookup = (name) => local(name) ?? imported.get(name)?.node ?? null;

      let best = null;
      function visit(node) {
        if (!node || node.kind !== 'list') return;
        const start = node.line;
        const end = node.endLine ?? node.line;
        // Only a list spanning the cursor's line can hold one that does.
        if (start > cursorLine || cursorLine > end) return;
        if (isFmVoiceDefNode(node)) {
          const span = end - start;
          if (!best || span < (best.endLine - best.line)) {
            best = node;
          }
        }
        for (const item of node.items ?? []) visit(item);
      }
      for (const root of ast) visit(root);
      if (!best) {
        const name = findAtomAt(ast, state.doc, head, null)?.node?.value;
        if (typeof name !== 'string' || name.startsWith(':')) return null;
        const track = cursorTrackKind();
        const { wave, pcm } = importedDefs();
        if ((track === 'wave' && defNamed('def-wave', name, wave)) || (track === 'sample' && defNamed('def-pcm', name, pcm))) return null;
        best = local(name);
        if (!best) {
          const imp = imported.get(name);
          if (imp) return { name, origin: imp.path, copy: imp, readOnly: true, regs: parseFmDefRegs(imp.node, lookup) };
          // A def of the name is that def, whatever it is: on a track that
          // plays voices, a macro; anywhere else, a sample or a wave as well.
          const heads = track === 'voice' ? /^def$/ : /^def(-|$)/;
          const named = ast.some((n) => n.kind === 'list' && heads.test(n.items[0]?.value ?? '') && n.items[1]?.value === name);
          if (named || (!track && (pcm.has(name) || wave.has(name))) || !builtinFmVoice(name)) return null;
          return { name, readOnly: true, regs: parseFmDefRegs(parse(`(def-fm voice ${name})`)[0], lookup) };
        }
      }

      const from = state.doc.line(best.line).from;
      const to = state.doc.line(best.endLine ?? best.line).to;
      const nameNode = best.items[1];
      const name = nameNode && nameNode.kind === 'atom' ? nameNode.value : '';
      return {
        name,
        from,
        to,
        closeAt: defCloseAt(state.doc, best),
        regs: parseFmDefRegs(best, lookup),
      };
    }

    // ---- the vector editor (src/editor/vector-editor.js) ----
    // Its subject is the vector the cursor is on (edit-tools.js vectorAt), or
    // a selected wave strip's def-wave; a stroke is heard at once on the
    // channels playing that wave (IRPlayer.setWave) and lands in the score as
    // one edit when the pointer lets go.
    _vecEditor = new VectorEditor(document.getElementById('vecCanvas'), {
      onDraw: (values, done) => {
        const s = _vecSubject;
        if (!s || !_vecActive) return;
        if (s.kind === 'wave') player?.setWave?.(s.name, values);
        if (done) writeVectorToScore(s, values);
      },
      onHover: (step, value) => {
        document.getElementById('vecReadout').textContent =
          step == null ? '' : `${step + 1}: ${value == null ? '_' : value}`;
      },
    });

    // A stroke (or a length change) into the score, as one edit.
    function writeVectorToScore(s, values) {
      const changes = writeVector(editorView.state.doc.toString(), s, values);
      if (!changes.length) return;
      editorView.dispatch({ changes });
      scheduleHotSwap();
    }

    // The − / + under a macro's vector: one step fewer, or one more, a copy
    // of the last.
    function resizeVector(by) {
      const s = _vecSubject;
      if (!_vecActive || s?.kind !== 'macro' || !s.writable) return;
      const values = by < 0 ? _vecEditor.values.slice(0, Math.max(1, _vecEditor.values.length - 1))
        : [..._vecEditor.values, _vecEditor.values.at(-1) ?? null];
      writeVectorToScore(s, values);
    }
    window.resizeVector = resizeVector;

    // The wave lanes the score's machine has (targets.js toneLaneOf).
    function waveLanes() {
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      return machine.headsOfKind('wave').map((h) => toneLaneOf(machine.channels[h]));
    }

    // The def-waves by name the text alone does not give: a wave written as a
    // curve, or imported — as the imports read, the compile's over them.
    function compiledWaves() {
      return new Map([...importedDefs().waveSteps, ...(_lastGoodIR?.metadata?.waves ?? []).map((w) => [w.name, w.data])]);
    }

    // The song's opening tempo (its last tick-0 TEMPO_SET): what a macro
    // curve's lengths are read at when the editor shows it as steps. Asked
    // on every cursor move, so read once per IR (an import's runs long).
    let _openingBpmIR, _openingBpm = 120;
    function openingBpm() {
      if (_lastGoodIR === _openingBpmIR) return _openingBpm;
      _openingBpmIR = _lastGoodIR;
      return (_openingBpm = irInitialBpm(_lastGoodIR));
    }

    function findVectorAtCursor() {
      const state = editorView.state;
      const vec = vectorAt(state.doc.toString(), state.selection.main.head,
        { waves: compiledWaves(), bpm: openingBpm(), roots: parseCached(state.doc) });
      // A name is what the track at the cursor plays: `organ` on fm1 is a voice.
      const track = vec?.kind === 'wave' ? cursorTrackKind() : null;
      return track && track !== 'wave' ? null : vec;
    }

    // What kind of name the track at the cursor takes (trackKindAt), or null
    // outside a track. A name shared by a voice, a wave and a sample is told
    // apart by it, as the compiler tells them by the channel's part.
    function cursorTrackKind() {
      const { state } = editorView;
      return trackKindAt(state.doc.toString(), state.selection.main.head);
    }

    // Is `name` a def of this head, in the score or an import's?
    function defNamed(head, name, imported) {
      return imported.has(name) || !!parseCached(editorView.state.doc)?.some((n) => n.kind === 'list' && n.items[0]?.value === head && n.items[1]?.value === name);
    }

    // A selected wave strip's subject: the def-wave its channel plays now, else
    // the first its track names.
    function waveStripSubject() {
      const c = channelVoice(selectedChannel);
      if (c?.part.kind !== 'wave') return null;
      const ir = _lastGoodIR;
      let name = player?.laneWave?.(toneLaneOf(c)) ?? null;
      if (!name) {
        const tr = ir?.tracks?.find((t) => (t.scoreChannel ?? t.channel) === selectedChannel);
        const i = tr?.events?.find((e) => e.cmd === 'PARAM_SET' && e.args?.target === 'WAVE')?.args.value;
        name = ir?.metadata?.waves?.[i]?.name ?? null;
      }
      const doc = editorView.state.doc;
      return name ? vectorOfWave(doc.toString(), name, { waves: compiledWaves(), roots: parseCached(doc) }) : null;
    }

    // Which editor the panel shows, and the vector editor's subject: the
    // cursor's vector while it leads, else a wave strip's; an FM def or FM
    // strip brings the FM editor back. Leaving a subject dims the editor and
    // keeps it showing what it had.
    function syncVectorEditor(cursorVec, hasFm) {
      if (!_vecEditor) return;
      // A strip's, when no def under the cursor leads (they are set only then).
      const strip = !cursorVec && !_fmCursorDefContext && !_pcmCursorDef ? waveStripSubject() : null;
      let subject = cursorVec ?? strip;
      const sample = subject ? null : pcmSubjectOf(_pcmCursorDef);
      // An imported def-wave is shown read only; Copy starts an edit.
      if (subject?.kind === 'wave' && !subject.writable)
        subject = { ...subject, copy: importedDefs().wave.get(subject.name) };
      if (subject) _editorKind = 'vector';
      else if (sample) _editorKind = 'pcm';
      else if (_fmCursorDefContext || isFmSlot(selectedCh)) _editorKind = 'fm';
      else _editorKind ??= hasFm ? 'fm' : null;
      if (subject) _vecSubject = subject;
      // A dimmed def-wave the score no longer has is let go.
      else if (_vecSubject?.kind === 'wave' && !vectorOfWave(editorView.state.doc.toString(), _vecSubject.name,
        { waves: compiledWaves(), roots: parseCached(editorView.state.doc) }))
        _vecSubject = null;
      _vecActive = !!subject;
      const section = document.getElementById('vecSection');
      section.classList.toggle('editor-away', _editorKind !== 'vector' || !_vecSubject);
      document.getElementById('fmParamSection').classList.toggle('editor-away', _editorKind === 'vector' || _editorKind === 'pcm');
      syncPcmEditor(sample);
      section.classList.toggle('vec-off', !_vecActive);
      section.classList.toggle('vec-readonly', _vecActive && !_vecSubject?.writable);
      document.getElementById('vecLenCtl').hidden = !(_vecActive && _vecSubject?.kind === 'macro' && _vecSubject.writable);
      const s = _vecSubject;
      document.getElementById('vecKind').textContent = s?.label ?? 'Vector';
      document.getElementById('vecStatus').textContent = s?.name ?? '';
      document.getElementById('vecPencil').hidden = !(_vecActive && s?.writable);
      document.getElementById('vecMax').textContent = s ? String(s.max) : '';
      document.getElementById('vecMin').textContent = s ? String(s.min) : '';
      document.getElementById('vecCopy').hidden = !s;
      document.getElementById('vecLen').textContent = !s ? ''
        : `${s.values.length} steps${s.note ? ` · ${s.note}`
          : !s.writable ? ' · read only' : s.curve ? ' · a curve: drawing writes steps' : ''}`;
      // A dimmed subject is not drawn on (no span to write to). A stroke in
      // progress keeps its own values; a subject that still holds them only
      // takes the new spans.
      if (s && !_vecEditor._last) {
        const shown = _vecActive ? s : { ...s, writable: false };
        if (_vecEditor.subject?.key === s.key && _vecEditor.values.join() === s.values.join()) _vecEditor.subject = shown;
        else _vecEditor.show(shown);
      }
      _vecEditor.draw(); // a section just shown has its size only now
    }

    // ---- the sample editor (src/editor/pcm-editor.js) ----
    // Its subject is the def-pcm the cursor is in, drawn as the note bakes it:
    // the slice, `:fx` done, on the time its points are read in (`:rate`, else
    // the file's). A handle let go lands in the score as one edit.
    _pcmEditor = new PcmEditor(document.getElementById('pcmCanvas'), {
      onDrag: (handle, ms, done) => {
        const s = _pcmSubject;
        const moved = s && moveSamplePoint(s.written, handle, ms, s.dur);
        if (!moved) return;
        _pcmEditor.points = samplePoints(moved.written, s.dur);
        if (done) writePcmPoint(moved);
      },
      onHover: (text) => { document.getElementById('pcmReadout').textContent = text; },
    });

    function writePcmPoint({ key, ms }) {
      const text = editorView.state.doc.toString();
      const def = sampleDefOf(text, _pcmSubject.name, { roots: parseCached(editorView.state.doc) });
      if (!def) return;
      editorView.dispatch({ changes: samplePointEdit(def, key, ms) });
      scheduleHotSwap();
    }

    // Trim to Range (edit-tools.js): the score's text, one undo step.
    window.trimPcmToRange = () => {
      const s = _pcmSubject;
      const wave = _pcmWave;
      if (!_pcmActive || !s || !wave?.data) return;
      const text = editorView.state.doc.toString();
      const def = sampleDefOf(text, s.name, { roots: parseCached(editorView.state.doc) });
      const res = def && trimSampleEdits(text, def, s.written, { ir: s.ir, rate: wave.rate, frames: wave.frames, dur: s.dur });
      if (!res) return;
      if (res.error) { log(`Trim to Range: ${res.error}`, 'info'); return; }
      editorView.dispatch({ changes: res.changes });
      scheduleHotSwap();
      log(`Trimmed ${s.name}: ${res.cut} frames out of the bank`
        + (s.ir.fx?.length ? '; its :fx now runs on the trimmed slice, its times from the new start' : ''), 'info');
    };

    // What the score's sample parts do with a def's points: the part a def
    // sounds on is the track's, so a target's parts answer together.
    function samplePartsOf(target) {
      return targetProfile(target).parts.filter((p) => p.kind === 'sample' && p.points !== false);
    }

    // The score's samples as the text has them now: typing does not compile,
    // so with the cursor in a def the panel asks, off the page's thread, and
    // keeps what it had until the answer comes.
    function compiledSamples() {
      const doc = editorView.state.doc;
      if (_pcmCompiled?.doc === doc) return _pcmCompiled.metadata;
      const want = _pcmCompiled = { doc, metadata: _pcmCompiled?.metadata ?? _lastGoodIR?.metadata ?? null };
      compileOffThread(doc.toString(), _lastFileName, _importSources).then(({ ir }) => {
        if (ir) want.metadata = ir.metadata;
        if (want === _pcmCompiled && ir) syncParamUI({ repaint: false });
      }).catch(() => {});
      return want.metadata;
    }

    // The def-pcm `name` as the panel shows it, or null with no file to draw
    // (a built-in rhythm sound) or no compile of it yet.
    function pcmSubjectOf(name) {
      if (!name) return null;
      const ir = compiledSamples()?.samples?.find((d) => d.name === name);
      const path = ir?.resolvedFile ?? ir?.file;
      if (!path) return null;
      const doc = editorView.state.doc;
      const own = sampleDefOf(doc.toString(), name, { roots: parseCached(doc) });
      // An imported def is shown read only; Copy starts an edit.
      const copy = own ? null : importedDefs().pcm.get(name);
      const def = own ?? (copy && sampleDefOf(copy.text, name, { roots: copy.roots }));
      return def ? { name, ir, path, copy, written: writtenPoints(def, ir) } : null;
    }

    // The wave the panel has: one sample baked, kept while its slice, rate and
    // `:fx` are. A folder opened or a cache cleared reads it again.
    function requestPcmWave({ ir, path }) {
      const key = JSON.stringify([path, ir.offset, ir.frames, ir.rate, ir.fx]);
      const whole = _pcmSampleCache.get(path);
      if (_pcmWave?.key === key && _pcmWave.dir === _sourceDir && _pcmWave.whole === whole) return;
      const want = _pcmWave = { key, dir: _sourceDir, whole, data: null, failed: false };
      decodePcmSample(path).then((decoded) => {
        if (want !== _pcmWave) return;
        want.whole = _pcmSampleCache.get(path); // a slice that fails is not asked for again
        const slice = decoded && sliceSample(decoded, ir);
        if (!slice) throw new Error('no data');
        want.rate = slice.baseRate;
        want.frames = slice.data.length;
        want.data = applySampleEffects(slice.data, want.rate, ir.fx);
      }).catch(() => { want.failed = true; }).finally(() => {
        if (want === _pcmWave) syncParamUI({ repaint: false });
      });
    }

    function syncPcmEditor(sample) {
      _pcmActive = !!sample;
      if (sample) {
        _pcmSubject = sample;
        requestPcmWave(sample);
      }
      const s = _pcmSubject, section = document.getElementById('pcmSection');
      section.classList.toggle('editor-away', _editorKind !== 'pcm' || !s);
      section.classList.toggle('vec-off', !_pcmActive);
      document.getElementById('pcmPencil').hidden = !(s && _pcmActive && !s.copy);
      if (!s || _editorKind !== 'pcm') return;
      const wave = _pcmWave;
      const data = wave?.data ?? null;
      const dur = data ? (data.length / wave.rate) * 1000 : 0;
      s.dur = dur;
      const parts = samplePartsOf(_pcmCompiled?.metadata?.target);
      const points = data ? samplePoints(s.written, dur) : null;
      document.getElementById('pcmStatus').textContent = [s.name, s.copy && librarySetName(s.copy.path), s.copy && 'read only'].filter(Boolean).join(' \u00b7 ');
      document.getElementById('pcmCopy').hidden = false;
      document.getElementById('pcmTrim').hidden = !!s.copy;
      const info = document.getElementById('pcmInfo');
      info.textContent = wave?.failed ? `${s.path} did not load` : 'Loading…';
      document.getElementById('pcmLen').textContent = data ? `${Math.round(points.end - points.start)} of ${Math.round(dur)}ms` : '';
      document.getElementById('pcmTrim').disabled = !_pcmActive || !data;
      if (!_pcmEditor.dragging) _pcmEditor.show({
        data, dur, points, writable: _pcmActive && !s.copy && parts.length > 0,
        loop: parts.some((p) => !p.rangeLoops),
      });
      if (data) {
        const peak = _pcmEditor.peak;
        const db = Number((20 * Math.log10(peak)).toFixed(1)) || 0; // no -0.0
        info.textContent = `${wave.rate} Hz · ${data.length} frames · peak ${peak > 0 ? `${db > 0 ? '+' : ''}${db.toFixed(1)} dB` : 'silent'}`;
      }
      syncPcmFx(s);
    }

    // ---- effects as tabs: a def-pcm's :fx, and Audio as …'s pre-effects ----
    // A tab an effect; one open at a time, its controls below, the one open
    // chosen again closes it. `ui` is the tabs' elements ({ tabs, body, add }),
    // `st` what they show ({ tab, key }), and `model` the chain:
    //   effects  [{ type, spec, values }] (values null where they do not read)
    //   writable  controls move; readOnly  no + Effect / Remove at all
    //   sec, rate  the sample's length before the chain, in s, and its rate:
    //     a control's "dur" and "nyq" (sample-fx.js SAMPLE_EFFECTS reach)
    //   values(i)  effect i's values now; set(i, name, v), add(type, after), remove(i)
    const FX_POS = 1000; // a slider's positions
    function fxReach(p, model) {
      const at = (x) => (x === 'dur' ? Math.max(0.01, model.sec) : x === 'nyq' ? model.rate / 2 : x);
      const [lo, hi] = p.reach.map(at);
      return [lo, Math.max(hi, lo + (p.step ?? 0.001))];
    }
    const fxToPos = (p, [lo, hi], v) => Math.max(0, Math.min(FX_POS, Math.round(FX_POS *
      (p.log ? Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo)))));
    const fxFromPos = (p, [lo, hi], pos) => (p.log ? lo * (hi / lo) ** (pos / FX_POS) : lo + ((hi - lo) * pos) / FX_POS);
    // A value as the control shows it; a fade's :at left out is the end's.
    function fxShowValue(p, v) {
      if (p.kind === 'curve') return ''; // its select shows it
      if (v == null) return 'end';
      if (p.kind === 'time') return `${Math.round(v * 1000)} ms`;
      const n = fxValueText(p, v);
      return p.kind === 'db' ? `${n} dB` : p.unit ? `${n} ${p.unit}` : n;
    }
    // A param's value: as written, else its default, else what the panel adds it with.
    const fxValueOf = (e, name, p) => e?.values?.[name] ?? p.def ?? p.init ?? null;

    function syncFxTabs(ui, st, model) {
      const effects = model.effects;
      if (st.tab != null && st.tab >= effects.length) st.tab = null;
      if (ui.add.options.length === 1)
        for (const type of Object.keys(SAMPLE_EFFECTS)) ui.add.add(new Option(type, type));
      ui.add.hidden = model.readOnly;
      ui.add.disabled = !model.writable;
      ui.add.onchange = () => {
        const type = ui.add.value;
        ui.add.value = '';
        if (!type || !model.writable) return;
        const after = st.tab;
        st.tab = after == null ? effects.length : after + 1;
        model.add(type, after);
      };
      // Built again only when what it shows changes; a value moved is set in place,
      // so a slider under the pointer is not taken from it.
      const key = JSON.stringify([st.tab, effects.map((e) => e.type), model.writable]);
      if (key !== st.key) {
        st.key = key;
        ui.tabs.replaceChildren(...effects.map((e, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tb-btn tb-small' + (i === st.tab ? ' active' : '');
          b.textContent = e.type ?? '?';
          b.title = e.spec ? `${e.type}: show its controls (again: close them)` : 'Not an effect: see the score';
          b.setAttribute('aria-pressed', String(i === st.tab));
          b.onclick = () => { st.tab = st.tab === i ? null : i; syncFxTabs(ui, st, model); };
          return b;
        }));
        ui.body.replaceChildren();
        const e = effects[st.tab];
        ui.body.hidden = !e;
        if (e) buildFxControls(ui.body, e, st.tab, model);
      }
      const e = effects[st.tab];
      if (e?.spec) for (const [name, p] of Object.entries(e.spec.params)) {
        const v = fxValueOf(e, name, p);
        const wrap = ui.body.querySelector(`[data-fx-param="${name}"]`);
        if (!wrap) continue;
        wrap.querySelector('.val').textContent = fxShowValue(p, v);
        const ctl = wrap.querySelector('input, select');
        if (ctl === document.activeElement && ctl.matches(':active')) continue;
        if (p.kind === 'curve') ctl.value = v;
        else ctl.value = fxToPos(p, fxReach(p, model), v ?? (name === 'at' ? Math.max(0, model.sec - (e.values?.len ?? 0)) : 0));
      }
    }

    function buildFxControls(body, e, i, model) {
      if (!e.spec) {
        const note = document.createElement('div');
        note.className = 'fx-foot';
        note.textContent = `${e.type ?? 'this'} is not an effect: the score says what it takes`;
        body.appendChild(note);
        return;
      }
      for (const [name, p] of Object.entries(e.spec.params)) {
        const wrap = document.createElement('div');
        wrap.className = 'knob-wrap';
        wrap.dataset.fxParam = name;
        const label = document.createElement('div');
        label.className = 'knob-label';
        const val = document.createElement('span');
        val.className = 'val';
        label.append(name, val);
        wrap.appendChild(label);
        if (p.kind === 'curve') {
          const sel = document.createElement('select');
          for (const c of FX_CURVES) sel.add(new Option(c, c));
          sel.disabled = !model.writable;
          sel.onchange = () => model.set(i, name, sel.value);
          wrap.appendChild(sel);
        } else {
          const sl = document.createElement('input');
          sl.type = 'range';
          sl.min = 0; sl.max = FX_POS; sl.step = 1;
          sl.disabled = !model.writable;
          sl.oninput = () => {
            const v = fxFromPos(p, fxReach(p, model), Number(sl.value));
            val.textContent = fxShowValue(p, v);
            model.set(i, name, v);
          };
          wrap.appendChild(sl);
          // The number typed: in the unit shown (ms for a time), past the slider's reach
          // as far as the effect takes it.
          val.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (!model.writable) return;
            const ms = p.kind === 'time' ? 1000 : 1;
            openPanelValuePopup(val, {
              min: p.min != null ? p.min * ms : p.kind === 'time' ? 0 : NaN,
              max: p.max != null ? p.max * ms : NaN,
              step: p.kind === 'time' ? 1 : p.step ?? 1,
              get: () => Number(fxValueText(p, fxValueOf({ values: model.values(i) }, name, p) ?? 0).replace('ms', '')),
              set: (v) => model.set(i, name, v / ms),
            });
          });
        }
        body.appendChild(wrap);
      }
      const foot = document.createElement('div');
      foot.className = 'fx-foot';
      foot.append(e.values ? '' : 'A value here does not read: a control writes a new one');
      if (model.writable) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'tb-btn tb-small';
        rm.textContent = 'Remove';
        rm.title = `Take (${e.type} …) out of the chain`;
        rm.onclick = () => model.remove(i);
        foot.appendChild(rm);
      }
      body.appendChild(foot);
    }

    // The def-pcm's :fx (edit-tools.js fxChainOf): every control writes the
    // def's text as the FM panel's sliders do, and the wave above, drawn after
    // the chain, follows the compile. The cursor entering an effect's form
    // opens its tab, and that is the only link: a tab never moves the cursor.
    function pcmFxNow() {
      const s = _pcmSubject;
      if (!s) return null;
      const doc = editorView.state.doc;
      const text = s.copy ? s.copy.text : doc.toString();
      const def = sampleDefOf(text, s.name, { roots: s.copy ? s.copy.roots : parseCached(doc) });
      const chain = def && fxChainOf(text, def, { bpm: openingBpm() });
      return chain ? { text, def, chain } : null;
    }
    function pcmFxWrite(make) {
      const now = pcmFxNow();
      if (!now || _pcmSubject.copy || !_pcmActive) return;
      _fxOwnEdit = true;
      editorView.dispatch({ changes: make(now) });
      scheduleHotSwap();
    }
    const PCM_FX_UI = { tabs: document.getElementById('pcmFxTabs'), body: document.getElementById('pcmFxBody'), add: document.getElementById('pcmFxAdd') };

    function syncPcmFx(s) {
      const chain = pcmFxNow()?.chain ?? null;
      const writable = _pcmActive && !s.copy && !!chain;
      if (_fxShown?.name !== s.name) { _fxShown = { name: s.name, tab: null, key: null }; _fxCursorAt = null; }
      if (writable) {
        const at = fxAt(chain, editorView.state.selection.main.head);
        if (at != null && at !== _fxCursorAt && !_fxOwnEdit) _fxShown.tab = at;
        _fxCursorAt = at;
      }
      _fxOwnEdit = false;
      syncFxTabs(PCM_FX_UI, _fxShown, {
        effects: chain?.effects ?? [],
        writable, readOnly: !!s.copy,
        // the sample before its chain: a fade cuts what the panel draws, and a
        // span that shrank under a slider would move its value
        sec: _pcmWave?.frames ? _pcmWave.frames / _pcmWave.rate : 1,
        rate: _pcmWave?.rate ?? 44100,
        values: (i) => pcmFxNow()?.chain.effects[i]?.values ?? null,
        set: (i, name, v) => pcmFxWrite(({ chain }) => fxParamEdit(chain, i, name, fxValueText(chain.effects[i].spec.params[name], v))),
        add: (type, after) => pcmFxWrite(({ def, chain }) => fxAddEdit(def, chain, type, after)),
        remove: (i) => { _fxShown.tab = null; pcmFxWrite(({ text, chain }) => fxRemoveEdit(text, chain, i)); },
      });
    }

    // ---- the editors' playhead (IRPlayer.setOnPosition) ----
    // As it schedules a note, the player says where the note's macros and its
    // sample will be; each frame the panel marks, on the subject it shows, the
    // newest of them sounding now — a macro by its vector's place in the text
    // (mapped through edits as the source's playhead is), a sample by name.
    const _positionRecs = [];
    function notePosition(rec) {
      _positionRecs.push(rec);
      // A hidden tab draws no frames but schedules on: the past goes here.
      if (_positionRecs.length > 1024 && audioCtx) {
        const now = audioCtx.currentTime;
        let keep = 0;
        for (const r of _positionRecs) if (!positionOver(r, now)) _positionRecs[keep++] = r;
        _positionRecs.length = keep;
      }
    }
    function clearPlayMarks() {
      _positionRecs.length = 0;
      showPlayMarks(null, null);
    }
    function showPlayMarks(step, ms) {
      if (_vecEditor && _vecEditor.playStep !== step) { _vecEditor.playStep = step; _vecEditor.draw(); }
      if (_pcmEditor && _pcmEditor.playMs !== ms) { _pcmEditor.playMs = ms; _pcmEditor.draw(); }
    }
    // A record is over: a macro at its end, a sample at the next note (or a
    // minute on, a shot the track never follows).
    const positionOver = (r, now) => (r.kind === 'macro' ? r.end : Math.min(r.cut, r.when + 60)) < now;

    // A key's sample (previewPcmNoteOn) is a note too: keyed now, let go at
    // the key-off, cut by the next key. Stopped, a loop of its own draws it.
    let _auditionRec = null;
    let _playMarksRaf = 0;
    function auditionPosition(name, loop) {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      if (_auditionRec) _auditionRec.cut = Math.min(_auditionRec.cut, now);
      _auditionRec = { kind: 'sample', audition: true, name, when: now, mode: loop ? 'loop' : 'shot', off: Infinity, cut: Infinity };
      notePosition(_auditionRec);
      if (_playMarksRaf || _fmLiveRaf != null) return;
      const tick = () => {
        drawPlayMarks();
        _playMarksRaf = _positionRecs.length && _fmLiveRaf == null ? requestAnimationFrame(tick) : 0;
      };
      _playMarksRaf = requestAnimationFrame(tick);
    }
    function auditionPositionOff(cut) {
      const r = _auditionRec;
      if (!r || !audioCtx) return;
      const now = audioCtx.currentTime;
      if (cut) r.cut = Math.min(r.cut, now);
      else if (r.off === Infinity) r.off = now;
    }

    function drawPlayMarks() {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const playing = player instanceof IRPlayer && player.isPlaying();
      let keep = 0;
      // Stopped or paused, only a key's sample goes on.
      for (const r of _positionRecs) if ((playing || r.audition) && !positionOver(r, now)) _positionRecs[keep++] = r;
      _positionRecs.length = keep;
      const vec = _editorKind === 'vector' && _vecSubject?.kind === 'macro' && _vecSubject.span ? _vecSubject : null;
      const pcm = _editorKind === 'pcm' && _pcmSubject && _pcmEditor.points ? _pcmSubject : null;
      let step = null, ms = null, stepFrom = -Infinity, msFrom = -Infinity;
      for (const r of _positionRecs) {
        if (r.kind === 'macro' && vec) {
          const from = r.marks[0][1];
          if (from > now || from <= stepFrom || macroRecFrom(r) !== vec.span.from) continue;
          let lo = 0, hi = r.marks.length - 1; // the last mark at or before now
          while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (r.marks[mid][1] <= now) lo = mid; else hi = mid - 1; }
          step = r.marks[lo][0];
          stepFrom = from;
        } else if (r.kind === 'sample' && pcm && r.name === pcm.name && r.when <= now && r.when > msFrom) {
          const at = samplePlayMs(r, now);
          if (at == null) {
            if (r.audition) r.cut = Math.min(r.cut, now); // played out: its loop stops
            continue;
          }
          ms = at;
          msFrom = r.when;
        }
      }
      showPlayMarks(step, ms);
    }

    // Where a macro record's vector starts in the text now, or null (an
    // import's, or edited away); asked again only when the text changes.
    function macroRecFrom(r) {
      const doc = editorView.state.doc;
      if (r.at?.doc === doc) return r.at.from;
      const v = editorView.state.field(playheadField);
      const range = r.src.file ? null : resolvePlayhead(r.src, v.builtDoc, v.changes, doc);
      r.at = { doc, from: range ? range[0] : null };
      return r.at.from;
    }

    // A sample note's place in the def's points, in heard ms as the points
    // are: from :pcm-start on; a `loop` note round its loop while held (the
    // range, on a part that loops that), on to :pcm-end once let go; a
    // `gate` note cut at its gate. Null once it is past the range.
    function samplePlayMs(r, now) {
      const p = _pcmEditor.points;
      const e = (now - r.when) * 1000;
      if (r.mode === 'gate' && now >= r.off) return null;
      let at = p.start + e;
      if (r.mode === 'loop') {
        const [a, b] = _pcmEditor.subject?.loop ? [p.loopStart, p.loopEnd] : [p.start, p.end];
        const held = (x) => (x < b - p.start || b <= a ? p.start + x : a + ((x - (b - p.start)) % (b - a)));
        const eo = (r.off - r.when) * 1000;
        at = e < eo ? held(e) : held(eo) + (e - eo);
      }
      return at < p.end ? at : null;
    }

    // The sample under the cursor: the `(def-pcm name …)` it is in, or the
    // sample whose name it is on, the score's own or an import's. What it
    // sounds like is decided at the key, by compiling the text as it is then.
    function findSampleDefAtCursor() {
      const state = editorView.state;
      const cursorLine = state.doc.lineAt(state.selection.main.head).number;
      const ast = parseCached(state.doc);
      if (!ast) return null;
      for (const root of ast) {
        const it = root.kind === 'list' ? root.items.filter((n) => n.kind !== 'comment') : [];
        if (it[0]?.value !== 'def-pcm') continue;
        if (root.line <= cursorLine && cursorLine <= (root.endLine ?? root.line)) return it[1]?.value ?? null;
      }
      const name = findAtomAt(ast, state.doc, state.selection.main.head, null)?.node?.value;
      if (typeof name !== 'string' || name.startsWith(':')) return null;
      const track = cursorTrackKind();
      if (track && track !== 'sample') return null;
      return defNamed('def-pcm', name, importedDefs().pcm) ? name : null;
    }

    // The (def-se name …) a line is in, or null.
    function seDefAtLine(cursorLine) {
      const state = editorView.state;
      const ast = parseCached(state.doc);
      if (!ast) return null;
      for (const root of ast) {
        const it = root.kind === 'list' ? root.items.filter((n) => n.kind !== 'comment') : [];
        if (it[0]?.value !== 'def-se') continue;
        if (root.line <= cursorLine && cursorLine <= (root.endLine ?? root.line)) return it[1]?.value ?? null;
      }
      return null;
    }

    // The cursor's def / vector is the subject over a selected strip while it
    // leads (_subjectFrom).
    const cursorLeads = () => selectedChannel == null || _subjectFrom === 'cursor';

    function getFmParamMode() {
      if (_fmCursorDefContext) return 'cursor-def'; // set only while the cursor leads
      if (isFmSlot(selectedCh)) return 'channel';
      return 'disabled';
    }

    function updateFmParamStatus() {
      const statusEl = document.getElementById('fmParamStatus');
      if (!statusEl) return;
      // The pencil: these sliders write the def's text, not just the audition.
      document.getElementById('fmPencil').hidden = !_fmCursorDefContext?.name || !!_fmCursorDefContext.readOnly;
      // The cursor's def while the cursor leads, else the selected FM channel.
      if (_fmCursorDefContext?.name) {
        const { name, origin, readOnly } = _fmCursorDefContext;
        statusEl.textContent = [name, origin && librarySetName(origin), readOnly && 'read only'].filter(Boolean).join(' \u00b7 ');
        return;
      }
      if (isFmSlot(selectedCh)) {
        // The track's own name, as the score and the scope write it: the
        // strips' short label is for their narrow column only.
        statusEl.textContent = selectedChannel ?? selectedCh.label;
        return;
      }
      // Dimmed: the subject it showed last stays named.
    }

    function updateFmControlInteractivity(mode) {
      const section = document.getElementById('fmParamSection');
      if (!section) return;
      const controls = section.querySelectorAll('input');
      const enabled = mode !== 'disabled';
      const readOnly = !!_fmCursorDefContext?.readOnly;
      section.classList.toggle('fm-disabled', !enabled);
      section.classList.toggle('fm-readonly', readOnly);
      if (enabled) _fmCopied = _fmCursorDefContext;
      document.getElementById('fmCopy').hidden = !enabled && !_fmShownRegs;
      controls.forEach((el) => {
        // An operator's mute is the audition's, not the def's: it stays,
        // where the machine keys its operators (applyTargetUi).
        el.disabled = !enabled || el.hidden || (readOnly && !el.id.startsWith('chk-op'));
      });
    }

    function getKeyboardTargetContext() {
      // Audio as FM Voice's chosen candidate, while its modal is open.
      if (_fmVoiceAudition)
        return { slot: CURSOR_DEF_PREVIEW_CH, useCursorDef: true, defCtx: _fmVoiceAudition };
      // Library's highlighted voice or sample, while the list shows.
      const lib = libraryKeyTarget();
      if (lib?.kind === 'fm')
        return { slot: CURSOR_DEF_PREVIEW_CH, useCursorDef: true, defCtx: { name: lib.def.name, regs: lib.def.regs } };
      if (lib?.kind === 'pcm') return { slot: PCM_PREVIEW_CH, useCursorDef: false };
      if (lib?.kind === 'wave' && waveLanes().length)
        return { slot: TONE_SLOTS[waveLanes()[0]], useCursorDef: false, wave: lib.def };
      // The cursor's def while the cursor leads (its def-wave plays on the
      // first wave channel, written there with the key).
      if (_pcmCursorDef) return { slot: PCM_PREVIEW_CH, useCursorDef: false };
      if (_fmCursorDefContext?.regs) return { slot: CURSOR_DEF_PREVIEW_CH, useCursorDef: true, defCtx: _fmCursorDefContext };
      // A def-wave (the cursor's, or a wave strip's own) plays on the selected
      // wave channel, else the first.
      if (_vecActive && _vecSubject?.kind === 'wave' && waveLanes().length) {
        const picked = isToneSlot(selectedCh) && waveLanes().includes(selectedCh.lane);
        return { slot: picked ? selectedCh : TONE_SLOTS[waveLanes()[0]], useCursorDef: false, replaces: picked, wave: _vecSubject };
      }
      // A selected channel is a part the keys replace (previewPool plays it
      // before any other song channel); without one, slot only names where
      // the patch comes from.
      if (isFmSlot(selectedCh)) {
        return { slot: selectedCh, useCursorDef: false, replaces: true };
      }
      if (isToneSlot(selectedCh)) {
        return { slot: selectedCh, useCursorDef: false, replaces: true };
      }
      // A selected PCM part plays its own sample (previewPcmNoteOn).
      if (selectedPcmPart()) return { slot: PCM_PREVIEW_CH, useCursorDef: false };
      // Keep the keyboard usable even when PSG is selected or no channel is selected.
      // Fallback target is FM1 preview.
      return { slot: FM_SLOTS[0], useCursorDef: false };
    }

    function setLiveParamForChannel(paramName, value, ch) {
      if (!player) {
        initParamOnlyPlayer();
      }
      if (!player) return false;
      // Both players take live slider edits (the MMLispDRV reference through
      // its own PARAM_SET apply path).
      if (typeof player.setParam !== 'function') return false;
      player.setParam(paramName, value, ch);
      return true;
    }

    function applyFmRegsToChannel(ch, regs) {
      if (!regs) return false;
      const target = targetProfile(_lastGoodIR?.metadata?.target);
      let ok = true;
      ok = setLiveParamForChannel('FM_ALG', regs.algorithm, ch) && ok;
      ok = setLiveParamForChannel('FM_FB', regs.feedback, ch) && ok;
      ok = setLiveParamForChannel('FM_AMS', regs.ams ?? 0, ch) && ok;
      ok = setLiveParamForChannel('FM_FMS', regs.fms ?? 0, ch) && ok;
      for (let op = 1; op <= 4; op++) {
        const o = regs.ops?.[op - 1] ?? {};
        // Only the words the score's chip has (SSG-EG is the OPN's, DT2 the OPM's).
        for (const pp of OP_REG_PARAMS) {
          if (!target.hasWord(pp.param(op))) continue;
          ok = setLiveParamForChannel(pp.param(op), o[pp.key] ?? 0, ch) && ok;
        }
        ok = setLiveParamForChannel(`FM_AMEN${op}`, o.amen ?? 0, ch) && ok;
        ok = setLiveParamForChannel(`FM_VEL${op}`, o.velK ?? VEL_K_AUTO, ch) && ok;
      }
      return ok;
    }


    // `vel` (0-15) is given only by a MIDI keyboard with Velocity on; without
    // it a key plays at the lane's level — its last note's velocity — as an
    // FM key does. Either way under the lane's :vol and the master as the
    // panel shows them (IRPlayer keyTone): what is shown is what the key
    // plays at.
    function previewPsgNoteOn(psgCh, midi, vel) {
      if (!(player instanceof IRPlayer)) return;
      player.keyTone(psgCh, midi, vel ?? null, audioCtx?.currentTime);
    }

    function previewPsgNoteOff(psgCh) {
      if (!(player instanceof IRPlayer)) return;
      player.keyToneOff(psgCh, audioCtx?.currentTime);
    }

    // A preview's own register write: it reaches a channel the keys hold over
    // the song, where the song's writes do not (previewTake).
    function writePreview(port, addr, data) {
      workletNode?.port.postMessage({ type: 'write', port, addr, data, preview: true });
    }

    // The preview's writes for one FM operation, from the player's FM
    // encoder (src/machine/chips/): the score's chip, at its clock.
    function writePreviews(writes) {
      for (const [port, addr, data] of writes) writePreview(port, addr, data);
    }

    function previewFmNoteOn(ch, midi, vel) {
      if (!player) return;
      const fm = player.fmEncoder();
      const borrowed = _borrowedKeyMask.get(ch);
      if (borrowed != null && fm.held) { writePreviews(fm.held.note(ch, midi)); return; }
      // The carriers' TL at this velocity, composed as a note's would be (a
      // borrowed channel had its level written with its patch).
      if (vel != null && borrowed == null) player.keyFmLevel(ch, vel, audioCtx?.currentTime);
      writePreviews(fm.pitch(ch, midi));
      // An OPN's CH3 may be left in FM3 special mode (separate per-operator
      // frequencies) after editing/playing an fm3-N score; the channel's
      // pitch above only reaches OP4 in that mode. Mirror the pitch onto
      // every operator's F-number so all keyed operators play in unison.
      // These supplementary registers are inert in normal mode.
      if (ch === 2 && fm.csm) {
        player.keyFm3Unison(midi);
      }
      writePreviews(fm.key(ch, borrowed ?? player.getOpMask(ch)));
    }

    function previewFmNoteOff(ch) {
      if (!player) return;
      const fm = player.fmEncoder();
      player.keyFmOff?.(ch); // the key's velocity no longer holds the channel's level
      writePreviews(_borrowedKeyMask.has(ch) && fm.held ? fm.held.off(ch) : fm.key(ch, 0));
    }

    // The player an FM or PSG preview writes through. The MMLispDRV reference
    // plays the MMB as-is: it takes no live register edits (setParam), so a
    // preview could not put its patch on a channel and would key whatever is
    // there. While it plays, FM and PSG previews stay silent — said once per
    // run, so a silent key is not a mystery; step input still takes the keys.
    // Once it stops, the chip goes back to a param-only IR player.
    let _drvPreviewWarned = null;

    function claimPreviewPlayer() {
      if (player instanceof DrvPlayer) {
        if (player.isPlaying()) {
          if (_drvPreviewWarned !== player) {
            _drvPreviewWarned = player;
            log('The keys do not sound FM or PSG while the MMLispDRV backend plays (Tools > MMLispDRV Backend); they do once it stops.', 'info');
          }
          return false;
        }
        player = null;
      }
      // Keep the preview deterministic by ensuring default regs/state exist.
      initParamOnlyPlayer();
      return player != null;
    }

    // A key meant for an FM channel the score's chip lacks (none on the MSX)
    // plays sqr1 instead.
    function previewChannelOf(slot) {
      if (isToneSlot(slot) || slot.ch < (player?.fmEncoder?.().channels ?? 0)) return slot;
      return TONE_SLOTS[0];
    }

    function previewNoteOn(slot, midi, vel) {
      if (!workletNode) return;
      if (slot === PCM_PREVIEW_CH) { previewPcmNoteOn(midi, vel); return; }
      if (!claimPreviewPlayer()) return;
      slot = previewChannelOf(slot);

      if (isToneSlot(slot)) {
        // A def-wave the panel is on plays on the wave channel the key took.
        const wave = getKeyboardTargetContext().wave;
        if (wave && waveLanes().includes(slot.lane)) player.previewWave(slot.lane, wave.steps ?? _vecEditor.values, wave.name);
        previewPsgNoteOn(slot.lane, midi, vel);
        _keyVoices.delete(slot.lane);
        const role = wave?.set && waveLanes().includes(slot.lane) ? keyRole(wave) : null;
        if (role) startKeyVoice(slot.lane, role, vel ?? player.keyToneVel(slot.lane));
        return;
      }

      previewFmNoteOn(slot.ch, midi, vel);
    }

    function previewNoteOff(slot) {
      if (!workletNode) return;
      if (slot === PCM_PREVIEW_CH) { previewPcmNoteOff(); return; }
      // The MMLispDRV backend took no note on (claimPreviewPlayer): nothing to release.
      if (player instanceof DrvPlayer) return;
      slot = previewChannelOf(slot);

      if (isToneSlot(slot)) {
        if (!releaseKeyVoice(slot.lane)) previewPsgNoteOff(slot.lane);
        return;
      }

      previewFmNoteOff(slot.ch);
    }

    // A SAMPLE ON THE KEYBOARD: Library's highlighted one, else a selected PCM
    // part's — the one it last played, or opens with while stopped, as a
    // selected FM channel plays its voice — else the def under the cursor. A
    // sample is bytes in a bank, so each key compiles the text as it stands
    // and bakes that one def at that one note — effects, its base and the
    // import's chain included, through the export's own bake — and plays it on
    // the driver's engine. A def with loop points loops while the key is held.
    // Stopped, it takes over the engine's PCM bank (the next Play or Build puts
    // the score's back); during playback it plays beside the song on
    // playAuditionBlob.
    let _pcmAuditionSeq = 0;
    let _pcmReleasedSeq = 0;

    // The PCM strip selected in Channels (its head, e.g. "pcm1"), or null. A
    // ROM rhythm sound's strip ("rhythm-bd", buildChStripModel) counts.
    function selectedPcmPart() {
      if (channelVoice(selectedChannel)?.part.kind === 'sample') return selectedChannel;
      return selectedRhythmStrip() ? selectedChannel : null;
    }
    function selectedRhythmStrip() {
      const e = _chStripModel.find((e) => e.head === selectedChannel);
      return e?.rhythmTracks ? e : null;
    }

    async function previewPcmNoteOn(midi, vel = 15) {
      // An audition owes the score nothing: it always bakes for one voice (the
      // engine's best rate), and an error elsewhere in the score does not keep
      // the def from sounding.
      const lib = libraryKeyTarget();
      const libSample = lib?.kind === 'pcm' ? lib : null;
      // A ROM rhythm: a rhythm sound's strip keys its sound as a hit (while
      // the song plays, beside it) — the YM2608's from the user's ROM, the
      // OPLL's through the player's encoder, which writes a hit with no time
      // at once.
      const rhythm = libSample ? null : selectedRhythmStrip();
      if (rhythm) {
        const machine = targetProfile(_lastGoodIR?.metadata?.target);
        if (machine.hasPart('rhythm') && !_rhythmRom) { log('The rhythm plays from your ROM — File > Import > YM2608 Rhythm ROM…', 'err'); return; }
        const part = machine.parts.find((p) => p.kit);
        const enc = player?.rhythmEncoder?.() ?? machine.chipFor(part.name).rhythm;
        for (const [p, a, d] of enc.hit(rhythm.voice, part.level.steps - 1, 0)) writePreview(p, a, d);
        return;
      }
      const part = libSample ? null : selectedPcmPart();
      let name = libSample ? libSample.def.name : part ? null : _pcmCursorDef;
      if (!name && !part) return;
      const seq = ++_pcmAuditionSeq;
      try {
        // A Library sample sounds on the open score's machine, as it will
        // there once the score imports it.
        const { ir, diagnostics } = libSample
          ? compileText(`(def-score :target ${targetProfile(_lastGoodIR?.metadata?.target).name})\n(import "${libSample.set.path}")\n`, 'library-preview.mmlisp',
            new Map([[libSample.set.path, libSample.set.text]]))
          : compileDoc();
        if (part) {
          const playing = _fmLiveRaf != null ? player?.pcmSampleOf?.(channelVoice(part)?.voice) : null;
          const opening = ir.tracks.find((t) => !t.se && t.channel === part)
            ?.events.find((e) => e.cmd === 'PCM_NOTE_ON')?.args?.sample;
          name = playing ?? opening;
          if (!name) throw new Error(`${part} plays no sample`);
        }
        const def = ir.metadata.samples.find((d) => d.name === name);
        if (!def) {
          const err = diagnostics.find((d) => d.severity === 'error');
          throw new Error(err ? `${err.code} ${err.message}` : `"${name}" is not a sample`);
        }
        const machine = targetProfile(ir.metadata?.target);
        if (!machine.parts.some((p) => p.bank)) throw new Error(`the ${machine.system} has no sample channel`);
        const one = { ...ir, metadata: { ...ir.metadata, pcmVoices: 1 } };
        // The picked strip's :vol and the master, as the panel shows them.
        const stripVol = part ? stripVolNow(part) : VOL_UNITY;
        const master = masterNow();
        const faders = levelGain({ faders: [stripVol, master] });
        const samples = await pcmSampleBlobsForMmb(one, new Set([name]));
        if (!samples) throw new Error(`"${name}" did not load`);
        const loop = def.loopStartSec != null || def.loopEndSec != null;
        if (seq !== _pcmAuditionSeq || (loop && _pcmReleasedSeq === seq)) return; // superseded or let go
        auditionPosition(name, loop);
        // The machine's sample part (chips/parts.js `bank`) says how its
        // samples sound.
        const sp = machine.parts.find((p) => p.bank);
        // The X68000's PCM8: the def baked as the song's are, on a voice of
        // its own (the last), mixed and through the ADPCM as the chip plays.
        if (_fmLiveRaf == null && sp?.bank === 'pcm8') {
          const bank = bakePcm8(ir, samples, [name]);
          const s = bank.entries[name];
          if (!s) throw new Error(`"${name}" did not load`);
          await setWorkletMachine('x68k');
          workletNode.port.postMessage({ type: 'pcm8-bank', bank });
          workletNode.port.postMessage({
            type: 'pcm8', kind: 'on', voice: PCM8_VOICES - 1, sample: name, mode: loop ? 'loop' : 'shot',
            step: (s.rate * 2 ** ((midi - 60) / 12)) / PCM8_RATE, gain: faders * 10 ** (-(2 * (15 - Math.max(0, Math.min(15, vel)))) / 20),
          });
          return;
        }
        // A part that plays frames (the PC Engine's DDA, the 2A03's DMC):
        // the def as the chip sounds it (its part's `audition`), on a buffer
        // source of its own.
        if (sp?.bank === 'frames') {
          const s = bakePcm8(ir, samples, [name]).entries[name];
          if (!s) throw new Error(`"${name}" did not load`);
          playAuditionBlob(sp.audition(s, midi, { ir, target: machine, name }), false, vel, faders);
          return;
        }
        // The YM2608's ADPCM-B: the def baked into the chip's RAM as the song's
        // are, keyed at the note's Delta-N and its level (the next Play or
        // Build puts the song's RAM back).
        if (_fmLiveRaf == null && sp?.bank === 'adpcm') {
          const head = machine.headsOf(sp.name)[0];
          const solo = { ...ir, tracks: [{ channel: head, scoreChannel: head, events: [{ cmd: 'PCM_NOTE_ON', args: { sample: name } }] }] };
          const { image, entries } = bakeAdpcmB(solo, samples, machine);
          const entry = entries[name];
          if (!entry) throw new Error(`"${name}" did not load`);
          workletNode.port.postMessage({ type: 'adpcm-ram', image });
          const enc = machine.chipFor(sp.name).adpcm;
          const level = Math.round(255 * levelGain({ vel, faders: [stripVol, master] }));
          const deltaN = enc.deltaN(entry.rate * 2 ** ((midi - 60) / 12));
          for (const [p, a, d] of enc.note(entry, deltaN, level, 0, loop)) writePreview(p, a, d);
          _pcmAuditionChip = loop ? enc : null; // a shot plays its range out
          return;
        }
        // During playback the engine is the song's: the same bake plays on a
        // plain buffer source beside it, so the keys can play along.
        if (_fmLiveRaf != null) {
          playAuditionBlob(bakeAuditionBlob(one, samples, name, midi), loop, vel, faders);
          return;
        }
        const { sampleBank, entryIds } = bakeAuditionBank(one, samples, name, midi);
        workletNode.port.postMessage({
          type: 'pcm-set-bank', bank: sampleBank, pcmVoices: 1, entryIds,
        });
        workletNode.port.postMessage({ type: 'pcm-ev', kind: 'master', value: master });
        workletNode.port.postMessage({
          type: 'pcm-ev', kind: 'on', voice: 0, track: 0, sample: name, midi,
          mode: loop ? 'loop' : 'shot', vel, vol: stripVol,
        });
      } catch (e) {
        auditionPositionOff(true);
        log('PCM audition: ' + e.message, 'err');
      }
    }

    // The chip encoder a looping audition keyed on (the ADPCM-B's), which its key-off stops.
    let _pcmAuditionChip = null;
    function previewPcmNoteOff() {
      _pcmReleasedSeq = _pcmAuditionSeq;
      auditionPositionOff(false);
      if (_pcmAuditionChip) {
        for (const [p, a, d] of _pcmAuditionChip.stop()) writePreview(p, a, d);
        _pcmAuditionChip = null;
        return;
      }
      // A looping audition on the side player lets go: the loop ends and the
      // range plays out, as the engine's release does.
      if (_sideAudition) _sideAudition.loop = false;
      workletNode?.port.postMessage({ type: 'pcm-ev', kind: 'off', voice: 0, track: 0 });
      workletNode?.port.postMessage({ type: 'pcm8', kind: 'off', voice: PCM8_VOICES - 1 });
    }

    // The keys' sample audition while the song plays (previewPcmNoteOn): the
    // baked 8-bit blob at the engine's rate, its range and loop, on a buffer
    // source of its own — the engine and the song's bank stay untouched. One
    // at a time, as the engine's audition voice is; its level follows vel
    // linearly, not the driver's 6 dB rungs.
    function playAuditionBlob({ data, rateHz, range, loop: loopPts }, loop, vel, faders = 1) {
      _sideAudition?.stop();
      const [from, to] = range ?? [0, data.length];
      const buf = audioCtx.createBuffer(1, Math.max(1, to - from), rateHz);
      const ch = buf.getChannelData(0);
      for (let i = from; i < to; i++) ch[i - from] = data[i] / 128;
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      if (loop && loopPts) {
        src.loop = true;
        src.loopStart = (loopPts[0] - from) / rateHz;
        src.loopEnd = (loopPts[1] - from) / rateHz;
      }
      const gain = audioCtx.createGain();
      gain.gain.value = 0.5 * faders * Math.max(0, Math.min(15, vel)) / 15;
      src.connect(gain).connect(audioCtx.destination);
      src.onended = () => { if (_sideAudition === src) _sideAudition = null; };
      src.start();
      _sideAudition = src;
    }

    // Single entry point for note-on so every preview surface (on-screen keyboard,
    // physical keyboard, algorithm-diagram tap) records the last-played pitch.
    function startPreviewNote(slot, midi, vel, shift = previewKeyShift(slot)) {
      _lastPreviewMidi = midi;
      previewNoteOn(slot, Math.max(0, Math.min(127, midi + shift)), vel);
    }

    // A `:key` voice under the cursor moves what the keys play as the compiler
    // moves its notes: c4 sounds at the key (language.md §9).
    function previewKeyShift(slot) {
      const t = getKeyboardTargetContext();
      const key = t?.useCursorDef && t.slot === slot ? t.defCtx.regs.key : undefined;
      return key == null ? 0 : key - 60;
    }

    function midiToStepToken(midi) {
      const names = ['c', 'c+', 'd', 'd+', 'e', 'f', 'f+', 'g', 'g+', 'a', 'a+', 'b'];
      const note = ((midi % 12) + 12) % 12;
      return names[note];
    }

    function insertInlineTextAtCursor(text) {
      const state = editorView.state;
      const selection = state.selection.main;
      editorView.dispatch({
        changes: {
          from: selection.from,
          to: selection.to,
          insert: text,
        },
        selection: { anchor: selection.from + text.length },
      });
      editorView.focus();
    }

    function insertStepToken(token) {
      insertInlineTextAtCursor(`${token} `);
    }

    function getKeyboardOctaveSpan() {
      return _kbPcLikeQuery.matches ? 3 : 2;
    }

    // STEP INPUT WRITES THE OCTAVE RELATIVELY: before a note in another octave
    // than the one in force at the cursor it writes `>` / `<` (or `o+N` /
    // `o-N` for a bigger jump), never an :oct. The octave in force is asked of
    // the compiler — a probe note is compiled at the cursor — so :oct, earlier
    // shifts, (note …) and loops all count; it is then carried along while the
    // cursor stays where the last step left it.
    function stepOctaveAtCursor() {
      const state = editorView.state;
      const sel = state.selection.main;
      if (_stepOct != null && sel.empty && sel.head === _stepPos) return _stepOct;
      const doc = state.doc.toString();
      const line = state.doc.lineAt(sel.from);
      const col = sel.from - line.from + 2; // the probe sits after a space
      // The probe's pitch carries the octave plus whatever a :key voice moves
      // it by; a second probe, (note 60), carries only that move.
      const probe = (text) => {
        try {
          const src = doc.slice(0, sel.from) + ' ' + text + ' ' + doc.slice(sel.to);
          const { ir } = compileDoc({ src });
          for (const tr of ir?.tracks ?? []) {
            for (const ev of tr.events ?? []) {
              if (ev.cmd === 'NOTE_ON' && ev.src?.line === line.number && ev.src.column === col) {
                return pitchToMidi(ev.args?.pitch ?? 'c4');
              }
            }
          }
        } catch (_) { /* not a note position: no reference */ }
        return null;
      };
      const c = probe('c');
      if (c == null) return null;
      const shift = (probe('(note 60)') ?? 60) - 60;
      return Math.floor((c - shift) / 12) - 1;
    }

    // `vel` (MIDI Velocity on) writes a :vel when it changes.
    function insertStepNote(midi, vel) {
      const oct = Math.floor(midi / 12) - 1;
      const cur = stepOctaveAtCursor();
      const d = cur == null ? 0 : oct - cur;
      if (vel != null && vel !== _stepLastVel) {
        insertStepToken(`:vel ${vel}`);
        _stepLastVel = vel;
      }
      if (d === 1) insertStepToken('>');
      else if (d === -1) insertStepToken('<');
      else if (d) insertStepToken(`o${d > 0 ? '+' : '-'}${Math.abs(d)}`);
      insertStepToken(midiToStepToken(midi));
      _stepOct = oct;
      _stepPos = editorView.state.selection.main.head;
    }

    // Rest and tie keep the octave; their step moves the cursor with it.
    function insertStepKeepOctave(token) {
      const carried = _stepOct != null && editorView.state.selection.main.head === _stepPos;
      insertStepToken(token);
      if (carried) _stepPos = editorView.state.selection.main.head;
    }

    function deletePreviousStepToken() {
      const state = editorView.state;
      const pos = state.selection.main.from;
      if (pos <= 0) return;
      const before = state.doc.sliceString(0, pos);
      const tokenMatch = before.match(/(:vel\s+\d+)\s?$/) ?? before.match(/([^\s]+)\s?$/);
      if (!tokenMatch) return;
      const token = tokenMatch[1];
      if (!/^([a-g](\+)?|_|~|[<>]|o[+-]\d*|:vel\s+\d+)$/i.test(token)) return;
      _stepOct = null; // what is left decides the octave again
      if (token.startsWith(':vel')) _stepLastVel = null;
      const fullMatch = tokenMatch[0];
      const from = pos - fullMatch.length;
      editorView.dispatch({
        changes: { from, to: pos, insert: '' },
        selection: { anchor: from },
      });
    }

    function buildKeyboardKeys() {
      const keysEl = document.getElementById('kbKeys');
      if (!keysEl) return;
      keysEl.innerHTML = '';
      const whiteRow = document.createElement('div');
      whiteRow.className = 'kb-white-row';
      const blackRow = document.createElement('div');
      blackRow.className = 'kb-black-row';
      const octaveSpan = getKeyboardOctaveSpan();
      const totalWhite = octaveSpan * 7;
      whiteRow.style.gridTemplateColumns = `repeat(${totalWhite}, minmax(0, 1fr))`;

      const keyAtPoint = (clientX, clientY) => {
        const hit = document.elementFromPoint(clientX, clientY);
        if (!hit) return null;
        const key = hit.closest('.kb-key');
        if (!key || !keysEl.contains(key)) return null;
        return key;
      };

      const releasePointer = (pointerId) => {
        const info = _kbPointerMap.get(pointerId);
        if (!info) return;
        if (info.midi != null) previewRelease(info.voice);
        info.btn?.classList.remove('down');
        _kbPointerMap.delete(pointerId);
      };

      const movePointer = (e) => {
        const info = _kbPointerMap.get(e.pointerId);
        if (!info) return;

        const nextBtn = keyAtPoint(e.clientX, e.clientY);
        if (!nextBtn) {
          if (info.midi != null) {
            previewRelease(info.voice);
            info.btn?.classList.remove('down');
            info.btn = null;
            info.midi = null;
          }
          return;
        }

        const nextMidi = Number(nextBtn.dataset.midi);
        if (!Number.isFinite(nextMidi) || nextMidi === info.midi) return;

        if (info.midi != null) previewRelease(info.voice);
        info.btn?.classList.remove('down');

        const target = getKeyboardTargetContext();
        if (!target) return;
        info.voice = previewTake(target, nextMidi);
        nextBtn.classList.add('down');

        info.btn = nextBtn;
        info.midi = nextMidi;
      };

      for (let octOffset = 0; octOffset < octaveSpan; octOffset++) {
        const oct = _kbBaseOctave + octOffset;
        for (const semitone of KB_WHITE_SEMITONES) {
          const midi = (oct + 1) * 12 + semitone;
          const btn = document.createElement('button');
          btn.className = 'kb-key';
          btn.type = 'button';
          btn.dataset.midi = String(midi);
          btn.textContent = '';
          if (semitone === 0) { // C carries the octave number
            const marker = document.createElement('span');
            marker.className = 'kb-oct-marker';
            marker.textContent = String(oct);
            btn.appendChild(marker);
          }
          whiteRow.appendChild(btn);
        }
      }

      for (let octOffset = 0; octOffset < octaveSpan; octOffset++) {
        const oct = _kbBaseOctave + octOffset;
        for (const def of KB_BLACK_DEFS) {
          const midi = (oct + 1) * 12 + def.semitone;
          const btn = document.createElement('button');
          btn.className = 'kb-key black';
          btn.type = 'button';
          btn.dataset.midi = String(midi);
          const centerIndex = octOffset * 7 + def.whiteAfter;
          const leftPercent = (centerIndex / totalWhite) * 100;
          btn.style.left = `${leftPercent}%`;
          btn.style.width = `calc((100% / ${totalWhite}) - 2px)`;
          blackRow.appendChild(btn);
        }
      }

      keysEl.appendChild(whiteRow);
      keysEl.appendChild(blackRow);

      // A long press on a key holds the note; the context menu (desktop) and
      // the callout (iOS, with the CSS touch-callout) must not take it over.
      keysEl.oncontextmenu = (e) => e.preventDefault();
      keysEl.onpointerdown = async (e) => {
        const btn = e.target.closest('.kb-key');
        if (!btn || !keysEl.contains(btn)) return;

        e.preventDefault();

        const target = getKeyboardTargetContext();
        if (!target) return;

        const midi = Number(btn.dataset.midi);
        if (!Number.isFinite(midi)) return;

        // The key is held from here, before audio starts: a release that
        // arrives while it starts (the first tap of a session) is seen, or the
        // note would start after it and never stop.
        const info = { btn, midi, voice: null };
        btn.classList.add('down');
        _kbPointerMap.set(e.pointerId, info);
        try { keysEl.setPointerCapture?.(e.pointerId); } catch (_) { /* the pointer is gone already */ }

        const ok = await initAudio();
        if (!ok) { releasePointer(e.pointerId); return; }

        // Let go while audio was starting: not sounded, but still written.
        if (_kbPointerMap.get(e.pointerId) === info) info.voice = previewTake(target, midi);
        if (_stepInputEnabled) {
          insertStepNote(midi);
        }
      };

      keysEl.onpointermove = (e) => {
        if (!_kbPointerMap.has(e.pointerId)) return;
        e.preventDefault();
        movePointer(e);
      };
      keysEl.onpointerup = (e) => {
        e.preventDefault();
        releasePointer(e.pointerId);
        if (typeof keysEl.hasPointerCapture === 'function' && keysEl.hasPointerCapture(e.pointerId)) {
          keysEl.releasePointerCapture(e.pointerId);
        }
      };
      keysEl.onpointercancel = (e) => {
        e.preventDefault();
        releasePointer(e.pointerId);
        if (typeof keysEl.hasPointerCapture === 'function' && keysEl.hasPointerCapture(e.pointerId)) {
          keysEl.releasePointerCapture(e.pointerId);
        }
      };

      updateKeyboardUiState();
    }

    function updateKeyboardUiState() {
      const dock = document.getElementById('keyboardDock');
      if (!dock) return;
      const target = getKeyboardTargetContext();
      const enabled = !!target;
      dock.classList.toggle('kb-disabled', !enabled);
      for (const btn of dock.querySelectorAll('.kb-key')) {
        btn.disabled = !enabled;
      }
      const delBtn = document.getElementById('btnStepDel');
      const restBtn = document.getElementById('btnStepRest');
      const tieBtn = document.getElementById('btnStepTie');
      // The step-edit buttons only make sense while recording; hide them
      // entirely when REC is off.
      for (const btn of [delBtn, restBtn, tieBtn]) {
        if (!btn) continue;
        btn.hidden = !_stepInputEnabled;
        btn.disabled = !_stepInputEnabled;
      }
    }

    function initKeyboardControls() {
      const recBtn = document.getElementById('btnStepRec');
      const delBtn = document.getElementById('btnStepDel');
      const restBtn = document.getElementById('btnStepRest');
      const tieBtn = document.getElementById('btnStepTie');
      const octDownBtn = document.getElementById('btnOctDown');
      const octUpBtn = document.getElementById('btnOctUp');

      // iOS keeps its long-press callout and magnifier unless touchstart's
      // default is cancelled (the CSS alone did not stop it on an iPad); the
      // keys are driven by pointer events, which still fire.
      document.getElementById('kbKeys')?.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

      recBtn?.addEventListener('click', () => {
        _stepInputEnabled = !_stepInputEnabled;
        _stepLastVel = null;
        _stepOct = null;
        recBtn.classList.toggle('active', _stepInputEnabled);
        updateKeyboardUiState();
      });
      delBtn?.addEventListener('click', () => {
        if (!_stepInputEnabled) return;
        deletePreviousStepToken();
      });
      restBtn?.addEventListener('click', () => {
        if (!_stepInputEnabled) return;
        insertStepKeepOctave('_');
      });
      tieBtn?.addEventListener('click', () => {
        if (!_stepInputEnabled) return;
        insertStepKeepOctave('~');
      });
      octDownBtn?.addEventListener('click', () => {
        if (_kbBaseOctave <= KB_MIN_BASE_OCT) return;
        _kbBaseOctave -= 1;
        buildKeyboardKeys();
      });
      octUpBtn?.addEventListener('click', () => {
        if (_kbBaseOctave >= KB_MAX_BASE_OCT) return;
        _kbBaseOctave += 1;
        buildKeyboardKeys();
      });

      const onViewportModeChange = () => buildKeyboardKeys();
      if (typeof _kbPcLikeQuery.addEventListener === 'function') {
        _kbPcLikeQuery.addEventListener('change', onViewportModeChange);
      } else if (typeof _kbPcLikeQuery.addListener === 'function') {
        _kbPcLikeQuery.addListener(onViewportModeChange);
      }

      // Physical-keyboard piano (only while the editor is not focused) and the
      // click-to-preview algorithm diagram. Both reuse the same preview path as
      // the on-screen keyboard.
      document.addEventListener('keydown', onPhysicalKeyDown);
      document.addEventListener('keyup', onPhysicalKeyUp);
      window.addEventListener('blur', releaseAllPhysicalNotes);
      document.getElementById('algDiagram')?.addEventListener('pointerdown', onAlgDiagramPointerDown);

      buildKeyboardKeys();
    }

    // True while the user is typing (CodeMirror or a text-entry input/editable),
    // so the physical-keyboard piano stays out of the way of text entry. A
    // focused range slider (FM param knobs) is NOT editable text — the piano
    // uses letter keys only (KB_PHYSICAL_LAYOUT), which never overlap a slider's
    // arrow/page adjustment — so notes keep sounding while you tweak a slider.
    function isEditableTargetFocused() {
      if (editorView?.hasFocus) return true;
      const el = document.activeElement;
      if (!el) return false;
      if (el.isContentEditable || el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') return el.type !== 'range';
      return false;
    }

    // Push the cursor-def (or Library's) voice onto the preview channel before
    // auditioning. Every key does it, as a key taking a second channel does:
    // nothing else keeps that channel the def's — a run's end drops the player,
    // and the next one starts every channel from the default voice.
    function ensurePreviewDefApplied(target) {
      if (!target.useCursorDef) return;
      applyFmRegsToChannel(target.slot.ch, target.defCtx.regs);
      _openingVoiceOn = null;
    }

    // Stopped, nothing has put the song's voices on the chip (Stop drops the
    // player; the keys' own starts from the default voice). So a selected FM
    // channel gets its part's opening voice — the FM params its track sets
    // before its first note — once per player, score and channel: a panel
    // edit after that is the user's and stays.
    let _openingVoiceOn = null; // { player, ir, ch } it was put on

    function applyOpeningVoice(ch) {
      const on = _openingVoiceOn;
      if (on && on.player === player && on.ir === _lastGoodIR && on.ch === ch) return;
      const tr = _lastGoodIR?.tracks?.find((t) => !t.se && isFmVoice(channelVoice(t.channel)) && channelVoice(t.channel).voice === ch);
      for (const e of tr?.events ?? []) {
        if (e.cmd === 'NOTE_ON') break;
        const { target, value } = e.args ?? {};
        if (e.cmd === 'PARAM_SET' && /^FM_/.test(target ?? '') && Number.isFinite(value)) {
          setLiveParamForChannel(target, value, ch);
        }
      }
      _openingVoiceOn = { player, ir: _lastGoodIR, ch };
      syncParamUI();
    }

    // POLYPHONIC PREVIEW: a held key takes a channel of its own. The three
    // keyboards share one pool — the target channel, and every channel of its
    // kind the song leaves free: all of them while stopped, the trackless ones
    // while it plays (CH3 as a whole once the song puts it in its operator or
    // CSM mode). The target's patch and op mask are copied onto a pool channel
    // as a key takes it, through the player, so its shadow stays true. Past
    // the free channels the keys borrow the song's: the selected channel
    // first — the part they replace — then the least busy ones, so a chord
    // drops the quietest parts, never FM1 by default (most often the lead).
    // With every pool channel held, the oldest key gives its channel up.
    // A borrowed FM channel is held, as driver.md §2.5 suspends a part for an effect: the
    // song's writes stay off it (worklet hold-ch), the patch goes on as raw
    // writes that leave the player's shadow the song's, and when the key lets
    // go its release rings until the song's next note takes the channel back.
    // CH3 in operator or CSM mode is played over, not held. A sample (one
    // bank) and the noise channel stay one voice.
    const _previewVoices = new Map(); // slot → the voice (key) holding it
    const _borrowedKeyMask = new Map(); // a held song FM channel (its number) → the keys' op mask
    let _previewSeq = 0;

    // What the playing song does with each channel: NOTE_ONs per channel
    // (Infinity where the keys cannot sound), and whether CH3 is in operator
    // or CSM mode. Empty while stopped.
    function previewSongUse() {
      const notes = new Map();
      let fm3Mode = false;
      if (_fmLiveRaf != null) {
        for (const tr of _lastGoodIR?.tracks ?? []) {
          if (tr.se) continue;
          const n = tr.events?.filter((e) => e.cmd === 'NOTE_ON').length ?? 0;
          // A sample note that takes over an FM channel while it sounds (the
          // Mega Drive's DAC, fm6: chips/parts.js `claims`) keeps the keys off it.
          const cv = channelVoice(tr.channel);
          if (cv?.part.kind === 'sample') {
            const claim = cv.part.claims;
            if (claim?.kind === 'fm' && tr.events?.some((e) => e.cmd === 'PCM_NOTE_ON')) notes.set(FM_SLOTS[claim.voice], Infinity);
            continue;
          }
          // A track with no notes (a def-mod :keyon off) leaves its channel to
          // the keys — they take it first when it is the target.
          const fm3 = /^fm3-/.test(tr.scoreChannel ?? '');
          if (n === 0 && !fm3) continue;
          const c = fm3 ? FM_SLOTS[2] : slotOfChannel(cv);
          // CH3 in operator or CSM mode is never free, even with no notes.
          if (fm3) fm3Mode = true;
          if (c != null) notes.set(c, (notes.get(c) ?? 0) + Math.max(n, fm3 ? 1 : 0));
        }
      }
      return { notes, fm3Mode };
    }

    // A channel table entry's page slot: its FM channel's, its tone lane's.
    function slotOfChannel(c) {
      if (isFmVoice(c)) return FM_SLOTS[c.voice];
      return isPsgVoice(c) ? TONE_SLOTS[toneLaneOf(c)] : null;
    }

    // The page's channels of `t`'s kind the score's machine has (targets/):
    // its FM channels, its PSG's tones, or its wave channels.
    function previewKindChannels(t) {
      const machine = targetProfile(_lastGoodIR?.metadata?.target);
      const own = isFmSlot(t) ? 'fm'
        : Object.values(machine.channels).find((c) => isPsgVoice(c) && slotOfChannel(c) === t)?.part.kind ?? 'tone';
      return [...new Set(machine.headsOfKind(own).map((h) => slotOfChannel(machine.channels[h])))];
    }

    function previewPool(target, { notes, fm3Mode }) {
      const t = target.slot;
      // The noise is one channel: the keys play it alone.
      if (t === PCM_PREVIEW_CH || t === NOISE_SLOT) return [t];
      const fm = isFmSlot(t);
      const kind = previewKindChannels(t);
      const free = kind.filter((c) => !notes.has(c));
      if (free.includes(t)) return [t, ...free.filter((c) => c !== t)];
      // Song FM channels the keys can hold, least busy first: not CH3 in
      // operator or CSM mode, nor fm6 under the DAC. PSG is played over, so
      // it borrows one channel at most.
      const busy = kind.filter((c) => notes.has(c) && !(target.replaces && c === t))
        .sort((a, b) => notes.get(a) - notes.get(b));
      const held = fm ? busy.filter((c) => Number.isFinite(notes.get(c)) && !(c === FM_SLOTS[2] && fm3Mode)) : [];
      if (target.replaces) return [...free, t, ...held];
      if (free.length + held.length > 0) return [...free, ...held];
      // Nothing to hold: play over the least busy channel.
      return [busy[0] ?? t];
    }

    function previewTake(target, midi, vel) {
      if (midiSound(_lastGoodIR)) return midiKeyTake(midi, vel, libraryKeyTarget()?.kind === 'fm' ? libraryKeyTarget().def.name : null);
      // The driver's run keeps its channels (and op masks) to itself.
      if (target.slot !== PCM_PREVIEW_CH && !claimPreviewPlayer()) return null;
      const use = previewSongUse();
      const { notes, fm3Mode } = use;
      const pool = previewPool(target, use);
      let ch = pool.find((c) => !_previewVoices.has(c));
      if (ch == null) {
        ch = pool.reduce((a, b) => (_previewVoices.get(a).seq <= _previewVoices.get(b).seq ? a : b));
        _previewVoices.get(ch).ch = null; // its key no longer holds a channel
        previewNoteOff(ch);
      }
      if (_fmLiveRaf == null && target.replaces && isFmSlot(target.slot)) {
        applyOpeningVoice(target.slot.ch);
      }
      // The patch a key carries comes from the target's FM channel (none for a tone).
      const from = target.slot.ch;
      const borrow = isFmSlot(ch) && Number.isFinite(notes.get(ch)) && !(ch === FM_SLOTS[2] && fm3Mode);
      if (borrow) {
        workletNode.port.postMessage({ type: 'hold-ch', ch: ch.ch, on: true });
        const regs = target.useCursorDef ? target.defCtx.regs : player.getChRegs(from);
        writeBorrowedPatch(ch.ch, regs, vel);
        _borrowedKeyMask.set(ch.ch, player.getOpMask(from));
      } else if (ch === target.slot) {
        ensurePreviewDefApplied(target);
      } else if (isFmSlot(ch)) {
        const regs = target.useCursorDef ? target.defCtx.regs : player?.getChRegs(from);
        if (regs) applyFmRegsToChannel(ch.ch, { ...regs, ops: regs.ops.map((o) => ({ ...o, tl: o.voicedTl ?? o.tl })) });
        player?.setOpMask?.(ch.ch, player.getOpMask(from));
      }
      const voice = { ch, seq: ++_previewSeq };
      _previewVoices.set(ch, voice);
      startPreviewNote(ch, midi, vel, previewKeyShift(target.slot));
      return voice;
    }

    function previewRelease(voice) {
      if (voice?.midiCh != null) { _midiOutRun?.keyOff(voice.midiCh, voice.note, audioCtx?.currentTime ?? 0); return; }
      if (voice?.ch == null || _previewVoices.get(voice.ch) !== voice) return;
      _previewVoices.delete(voice.ch);
      previewNoteOff(voice.ch);
      if (isFmSlot(voice.ch) && _borrowedKeyMask.delete(voice.ch.ch)) {
        workletNode?.port.postMessage({ type: 'hold-ch', ch: voice.ch.ch, on: false });
      }
    }

    // `:target midi`'s keys: its sound is the MIDI output's, so a key goes
    // there (MidiOutRun keyOn), on the selected track's channel — a drum
    // track's is channel 10, the key a kit's — else the score's first
    // melodic one. Stopped, the channel takes its opening voice first.
    let _midiKeysWarned = false;
    function midiKeyTake(note, vel, voice = null) {
      if (!_midiOutRun) {
        if (!_midiOutName && !_midiKeysWarned) {
          _midiKeysWarned = true;
          log('The keys sound on a MIDI output on this machine: choose MMLisp > MIDI > Output (GM, or a MIDI port)', 'warn');
        }
        return null;
      }
      // The Library's highlighted voice: its GM program (as a track naming it
      // plays), on a channel the score leaves free, so the song's keep theirs.
      const program = voice == null ? null
        : targetProfile(_lastGoodIR?.metadata?.target).parts.find((p) => p.programOf)?.programOf(voice) ?? null;
      const used = new Set((_midiOutRun.plans.get(_lastGoodIR)?.tracks ?? []).filter((t) => !(t.port > 0)).map((t) => t.channel));
      const spare = program == null ? null : [...Array(16).keys()].find((c) => c !== 9 && !used.has(c));
      const ch = spare ?? midiKeyChannel();
      // Stopped, a key plays at the level the panel shows for its strip.
      const entry = _chStripModel.find((e) => e.head === selectedChannel) ?? _chStripModel.find((e) => channelVoice(e.head)?.voice === ch);
      const level = { vol: ctlNow(entry?.ctl, VOL_UNITY), master: masterNow() };
      _midiOutRun.keyOn(_lastGoodIR, ch, note, vel, audioCtx?.currentTime ?? 0, level, program);
      return { midiCh: ch, note };
    }
    function midiKeyChannel() {
      const c = selectedChannel ? channelVoice(selectedChannel) : null;
      if (c) return c.part.kind === 'midi' ? c.voice : 9;
      const plan = _midiOutRun?.plans.get(_lastGoodIR);
      return plan?.tracks.find((t) => t.port === 0 && !t.drums)?.channel ?? 0;
    }

    // A patch onto a borrowed channel, register by register, past the player:
    // its shadow stays the song's, which the song's own relative edits read
    // and the channel goes back to (IRPlayer keyPatchWrites).
    function writeBorrowedPatch(ch, regs, vel) {
      writePreviews(player.keyPatchWrites(ch, regs, vel, audioCtx?.currentTime));
    }

    async function onPhysicalKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave modifier shortcuts alone
      if (e.repeat) return;                            // ignore auto-repeat
      const semi = KB_PHYSICAL_LAYOUT[e.code];
      if (semi === undefined) return;                  // not a piano key
      if (isEditableTargetFocused()) return;           // typing, not playing
      if (_kbPhysicalMap.has(e.code)) return;          // already held

      e.preventDefault();
      const target = getKeyboardTargetContext();
      if (!target) return;
      const midi = (_kbBaseOctave + 1) * 12 + semi;

      // Reserve the slot before the async init so a keyup during init can cancel it.
      const entry = { voice: null, midi };
      _kbPhysicalMap.set(e.code, entry);
      const ok = await initAudio();
      if (!ok) { _kbPhysicalMap.delete(e.code); return; }
      if (_kbPhysicalMap.get(e.code) !== entry) return; // released during init

      entry.voice = previewTake(target, midi);
      if (_stepInputEnabled) insertStepNote(midi);
    }

    function onPhysicalKeyUp(e) {
      const info = _kbPhysicalMap.get(e.code);
      if (!info) return;
      _kbPhysicalMap.delete(e.code);
      previewRelease(info.voice);
    }

    function releaseAllPhysicalNotes() {
      for (const info of _kbPhysicalMap.values()) previewRelease(info.voice);
      _kbPhysicalMap.clear();
    }

    // Fire on pointer-down (not click) for immediate response. pointerdown grants
    // user activation, so initAudio() inside previewLastNoteTap still resumes audio
    // — the on-screen keyboard relies on the same behavior.
    function onAlgDiagramPointerDown(e) {
      if (e.button != null && e.button !== 0) return; // primary button / touch only
      e.preventDefault();
      previewLastNoteTap();
    }

    // Algorithm-diagram tap: preview the last-played note (initial C4) with a fixed
    // gate so the current voice can be re-auditioned without the keyboard.
    async function previewLastNoteTap() {
      const target = getKeyboardTargetContext();
      if (!target) return;
      const ok = await initAudio();
      if (!ok) return;
      ensurePreviewDefApplied(target);
      if (_algPreviewTimer) {           // stop the previous tap before retriggering
        clearTimeout(_algPreviewTimer);
        previewNoteOff(target.slot);
        _algPreviewTimer = null;
      }
      startPreviewNote(target.slot, _lastPreviewMidi);
      _algPreviewTimer = setTimeout(() => {
        previewNoteOff(target.slot);
        _algPreviewTimer = null;
      }, PREVIEW_GATE_MS);
    }

    // -----------------------------------------------------------------------
    // MIDI input: a keyboard plays where the on-screen keyboard plays (the
    // same target, the same step input); a knob drives the panel slider MIDI
    // Learn assigned it — an FM parameter writes where the panel writes (the
    // selected channel, or the def under the cursor), a def-val slider moves
    // its slot. Assignments are this browser's (pref 'midiCc'), never the
    // score's: they describe the hardware on the desk, not the music.
    // -----------------------------------------------------------------------
    function initMidi() {
      // The Output list is every browser's (the GM output needs no Web MIDI,
      // as on an iPhone); the input's items only where there is Web MIDI.
      document.getElementById('menuMMLispMidi').hidden = false;
      for (const el of document.querySelectorAll('[data-midi-in]')) el.hidden = !midiSupported;
      if (!midiSupported) {
        renderMidiOutMenu();
        if (isGmOut(loadPref('midiOut', ''))) selectMidiOut(loadPref('midiOut', ''), true);
        return;
      }
      _midiVelocity = loadPref('midiVelocity', 'off') === 'on';
      const map = loadPref('midiCc', {});
      _midiCcMap = map && typeof map === 'object' ? map : {};
      updateMidiChecks();
      refreshMidiBadges();
      const panel = document.getElementById('rightPanel');
      panel?.addEventListener('pointerdown', onMidiLearnPointerDown, true);
      panel?.addEventListener('click', (e) => {
        if (_midiLearn && e.target.closest('.knob-wrap')) { e.preventDefault(); e.stopPropagation(); }
      }, true);
      document.addEventListener('keydown', onMidiLearnKeyDown);
      if (loadPref('midi', 'off') === 'on') enableMidi();
      renderMidiOutMenu();
      const out = loadPref('midiOut', '');
      if (isGmOut(out)) selectMidiOut(out, true); // no MIDI access asked for
      else if (out) openMidiOut();
    }

    // ── MIDI output (src/midi/midi-output.js) ────────────────────────────────────
    // A `:target midi` score's sound (midiSound): a chip's score has its own,
    // which nothing turns down, so there the output is idle and its menu
    // items disabled (File > Export > MIDI is every machine's).
    // The preview played to a MIDI port as it plays: the MIDI export's plan of
    // the score the player runs, compiled off the page's thread (the compile
    // worker's 'midi'), sent ahead on the player's clock every 25 ms. The
    // output is kept by name (pref 'midiOut'); Off is none. Two are the
    // page's own (src/midi/gm-output.js): the GM output on the bundled bank, and
    // on the user's SoundFont (kept as ROM 'soundfont', its name pref
    // 'soundFont'); they take the run once their bank is loaded.
    let _midiOuts = null;      // openMidiOutputs(), once access is given
    let _midiOutName = '';     // the chosen output's name, '' off
    let _midiOutRun = null;
    let _midiOutTimer = 0;
    let _midiOutAsked = new WeakSet(); // the IRs a plan was asked for
    let _midiOutPortId = null; // the chosen output's id, while it is there
    let _midiOutReplanTimer = 0;
    let _perfAt = (t) => t * 1000;
    const GM_OUT = 'mmlisp:gm', SF_OUT = 'mmlisp:soundfont';
    const isGmOut = (name) => name === GM_OUT || name === SF_OUT;
    let _gm = null; // { source: GM_OUT | SF_OUT, output: GmOutput }
    // MMLisp > MIDI > GM Reverb: the GM output's reverb level (each channel's
    // send is its CC91, `:cc91`), on its playing and its renders (pref 'gmReverb').
    const GM_REVERB = { off: 0, half: 0.5, full: 1 };
    const gmReverb = () => GM_REVERB[loadPref('gmReverb', 'off')] ?? GM_REVERB.off;
    let _gmLateSaid = -Infinity;

    async function openMidiOut() {
      // A device plugged or a port opening on its first send changes the
      // list: the run goes on; only the chosen output coming or going moves it.
      _midiOuts ??= await openMidiOutputs(() => {
        renderMidiOutMenu();
        const here = _midiOuts.list().find((o) => o.name === _midiOutName);
        if (!!here !== !!_midiOutRun || (here && here.id !== _midiOutPortId)) selectMidiOut(_midiOutName, true);
      });
      if (!_midiOuts) { log('MIDI output: access refused', 'err'); return false; }
      selectMidiOut(loadPref('midiOut', ''), true);
      renderMidiOutMenu();
      return true;
    }

    function renderMidiOutMenu() {
      const el = document.getElementById('midiOutList');
      if (!el) return;
      const item = (label, on, action, title = '') => {
        const b = document.createElement('button');
        b.className = 'menu-item';
        if (title) b.title = title;
        b.innerHTML = '<svg class="menu-icon" aria-hidden="true"><use href="#mi-midi"/></svg><span></span><span class="menu-item-shortcut"></span>';
        b.children[1].textContent = label;
        b.children[2].textContent = on ? '✓' : '';
        b.addEventListener('click', () => { action(); closeMenus(); });
        b.disabled = idle;
        return b;
      };
      el.replaceChildren();
      const idle = !midiSound(_lastGoodIR);
      el.previousElementSibling.title = idle ? "A :target midi score's sound" : '';
      // The page's own: the GM output on the bundled bank, and on the user's.
      const sfName = loadPref('soundFont', '');
      el.append(item('Off', !_midiOutName, () => selectMidiOut('')),
        item('GM (FluidR3Mono)', _midiOutName === GM_OUT, () => selectMidiOut(GM_OUT),
          'Play the preview on a General MIDI SoundFont in the page (FluidR3Mono, 22.5 MB, fetched the first time)'),
        ...(sfName ? [item(`SoundFont: ${sfName}`, _midiOutName === SF_OUT, () => selectMidiOut(SF_OUT),
          'Play the preview on your SoundFont, kept in the browser')] : []),
        item('Load SoundFont…', false, chooseSoundFont, 'An .sf2 or .sf3 of your own to play the preview on, kept in the browser'));
      // The GM output's reverb (a channel's send is its :cc91).
      const level = loadPref('gmReverb', 'off');
      const rev = document.createElement('div');
      rev.className = 'menu-label';
      rev.textContent = 'GM Reverb';
      el.append(rev, ...[['off', 'Off'], ['half', 'Half'], ['full', 'Full']].map(([k, label]) =>
        item(label, level === k, () => setGmReverb(k), 'The GM SoundFont\'s reverb, as it plays and in a WAV; a channel\'s send is its :cc91')));
      if (!midiOutSupported) return;
      if (!_midiOuts) {
        el.append(item('Choose Output…', false, openMidiOut,
          "Play the preview to a MIDI output too: the MIDI export's channels, notes, programs and controllers, as the song plays"));
        return;
      }
      const outs = _midiOuts.list();
      el.append(...outs.map((o) => item(o.name, o.name === _midiOutName, () => selectMidiOut(o.name))));
      if (!outs.length) {
        const none = document.createElement('div');
        none.className = 'menu-label';
        none.textContent = 'no output connected';
        el.append(none);
      }
    }
    window.openMidiOut = openMidiOut;

    function selectMidiOut(name, quiet = false, reload = false) {
      const was = _midiOutName;
      _midiOutName = name || '';
      savePref('midiOut', _midiOutName);
      const out = _midiOutName && !isGmOut(_midiOutName) && _midiOuts?.list().find((o) => o.name === _midiOutName);
      const port = out ? _midiOuts.output(out.id) : null;
      _midiOutPortId = out?.id ?? null;
      // The GM output chosen again keeps its run; another output closes it.
      // (Chosen again after it failed, it tries again.)
      if (isGmOut(_midiOutName) && _gm?.source === _midiOutName && !_gm.failed && !reload) { renderMidiOutMenu(); return; }
      stopMidiOutRun();
      if (_gm) { _gm.output.close(); clearScope(); }
      _gm = null;
      if (port) {
        startMidiOutRun({
          send: (bytes, ms) => { try { port.send(bytes, ms); } catch (e) { /* a port gone mid-run */ } },
          clear: typeof port.clear === 'function' ? () => port.clear() : null,
          perfAt: (t) => _perfAt(t),
        });
        if (!quiet || was !== _midiOutName) log(`MIDI output: ${_midiOutName}`, 'info');
      } else if (isGmOut(_midiOutName)) {
        const source = _midiOutName;
        _gm = { source, output: new GmOutput({ loadBank: source === GM_OUT ? fetchGmBank : loadUserSoundFont, reverb: gmReverb(), onLate: gmLate, onScope: onScopeBatch }) };
        _gm.output.scope(midiSound(_lastGoodIR));
        // Chosen from the menu (a tap), the context can start and the bank
        // load now, not under the first Play; restored at launch, it waits.
        if (!quiet && !audioCtx) initAudio().then(() => startGmOutput());
        else startGmOutput();
      } else if (!quiet && was) log('MIDI output: off', 'info');
      renderMidiOutMenu();
    }
    window.selectMidiOut = selectMidiOut;

    function stopMidiOutRun() {
      if (_midiOutRun) { _midiOutRun.stop(audioCtx?.currentTime ?? 0); }
      clearInterval(_midiOutTimer);
      _midiOutTimer = 0;
      _midiOutRun = null;
      _midiOutAsked = new WeakSet();
    }

    // A run to an output: `send`, `clear` and `perfAt`, MidiOutRun's.
    function startMidiOutRun(io) {
      _midiOutRun = new MidiOutRun({
        ...io,
        onSkip: (what) => log(`MIDI output: ${what}`, 'warn'),
        // The level the panel holds over a track (its strip's :vol, the
        // MASTER), which the output sends in place of the plan's.
        levelOf: (ti) => {
          if (!soundingRun()?.own) return null; // the panel is the editor's run's
          const entry = _chStripModel.find((e) => e.strip?.tracks.includes(ti));
          const vol = entry && player?.read?.(entry.ctl);
          const master = player?.read?.(_panelCtl.get('MASTER').c);
          if (!vol?.hand && !master?.hand) return null;
          return { vol: vol?.v ?? VOL_UNITY, master: master?.v ?? VOL_UNITY,
            scoreVol: vol?.score ?? VOL_UNITY, scoreMaster: master?.score ?? VOL_UNITY };
        },
      });
      _midiOutTimer = setInterval(midiOutTick, 25);
      // The score as it stands, planned ahead of its Play.
      if (_lastGoodIR) requestMidiPlan(_lastGoodIR);
    }

    // The GM output ready before a run starts: its bank loaded and the
    // score's voices decoded, so neither lands on the audio thread while the
    // song plays (heard as drop-outs; on a phone, whose output is a stream,
    // as a pitch that sags at the start while the stream catches up). A slow
    // fetch holds the song back no longer than GM_READY_MS.
    const GM_READY_MS = 8000;
    async function gmReadyFor(ir) {
      const gm = _gm;
      if (!gm || gm.failed || !midiSound(ir)) return;
      startGmOutput(ir);
      if (!gm.ready) return;
      const ready = (async () => {
        await gm.ready;
        if (_gm === gm && _midiOutRun) await requestMidiPlan(ir, { reuse: true });
      })().catch(() => {});
      await Promise.race([ready, new Promise((r) => setTimeout(r, GM_READY_MS))]);
    }

    // The GM output takes the run once there is a context (on a phone, the
    // first Play: ensureWorkletNode calls this) and its bank is loaded; a
    // run already playing picks it up from there, as an output turned on
    // mid-run does. Its bytes go stamped with their audio time.
    function startGmOutput(ir = _lastGoodIR) {
      const gm = _gm;
      if (!gm || !audioCtx || gm.attaching || !midiSound(ir)) return;
      gm.attaching = true;
      const what = gm.source === GM_OUT ? 'GM (FluidR3Mono)' : `SoundFont ${loadPref('soundFont', '')}`;
      log(`MIDI output: ${what}, loading…`, 'info');
      const t0 = performance.now();
      gm.ready = gm.output.attach(audioCtx, synthOutput()).then((r) => {
        if (_gm !== gm) return;
        startMidiOutRun({
          send: (bytes, ms) => gm.output.send(bytes, ms / 1000),
          clear: () => gm.output.clear(),
          perfAt: (t) => t * 1000,
        });
        log(`MIDI output: ${what}, ${r.presets} presets, ready in ${((performance.now() - t0) / 1000).toFixed(1)} s`, 'info');
      }).catch((e) => {
        if (_gm !== gm) return;
        gm.failed = true;
        log(`MIDI output: ${what} failed: ${e?.message ?? e}`, 'err');
      });
    }

    // The audio thread could not keep up with the GM output: said once in a
    // while, with what lightens it.
    function gmLate({ count, worst, budget }) {
      const t = performance.now();
      if (t - _gmLateSaid < 15000) return;
      _gmLateSaid = t;
      log(`GM output: ${count} audio block(s) rendered late (worst ${worst.toFixed(1)} ms of ${budget.toFixed(1)}) — heard as clicks; ` +
        (gmReverb() > 0 ? 'MMLisp > MIDI > GM Reverb Off lightens it' : 'the device is busy'), 'warn');
    }
    function setGmReverb(level) {
      savePref('gmReverb', level);
      _gm?.output.reverb(gmReverb());
      renderMidiOutMenu();
    }
    window.setGmReverb = setGmReverb;

    // The bank as the service worker keeps it, else the network's (which the
    // worker then keeps): its network-first fetch would store 22.5 MB again
    // on every launch. The file is never changed in place, only renamed.
    async function fetchGmBank() {
      const res = (await globalThis.caches?.match(GM_BANK_URL).catch(() => null)) ?? await fetch(GM_BANK_URL);
      if (!res.ok) throw new Error(`the SoundFont did not load (${res.status})`);
      return res.arrayBuffer();
    }
    // The SoundFont a render plays on where the machine's sound is a MIDI
    // output's (`:target midi`; null for a chip's): the one the GM output
    // plays (the user's, when that is the output chosen), else the bundled.
    async function gmBankForRender(machine) {
      if (machine.sound !== 'midi') return null;
      const own = _midiOutName === SF_OUT;
      log(`Rendering on ${own ? `SoundFont ${loadPref('soundFont', '')}` : 'GM (FluidR3Mono)'}`, 'info');
      return own ? loadUserSoundFont() : fetchGmBank();
    }
    async function loadUserSoundFont() {
      const bytes = _keptSoundFont ?? await loadRom('soundfont');
      if (!bytes) throw new Error('no SoundFont kept in this browser: MMLisp > MIDI > Load SoundFont…');
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }

    // MMLisp > MIDI > Load SoundFont…: an .sf2 / .sf3 kept in the browser
    // (as the YM2608 rhythm ROM is) and played on.
    function chooseSoundFont() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.sf2,.sf3';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const kept = await saveRom('soundfont', bytes);
        if (!kept) { log('SoundFont: this browser keeps nothing (a private window?); it plays until the page closes', 'warn'); }
        savePref('soundFont', file.name);
        _keptSoundFont = kept ? null : bytes;
        selectMidiOut(SF_OUT, false, true);
      };
      input.click();
    }
    let _keptSoundFont = null; // a SoundFont the browser would not keep, for this page
    window.chooseSoundFont = chooseSoundFont;

    function midiOutTick() {
      if (!_midiOutRun) return;
      // No player (Stop drops it), or the MMLispDRV backend's, which has no
      // IR clock to follow: the run sees a stop and lets everything go.
      // An effect's run (its tracks the def-se's) plays nothing on MIDI.
      const run = soundingRun(), p = run?.player;
      if (!audioCtx || typeof p?.loadedIr !== 'function' || run.se != null || !midiSound(p.loadedIr())) { _midiOutRun.pass(null, audioCtx?.currentTime ?? 0); return; }
      // Context time → the page's performance clock, where the audio is heard.
      const ts = audioCtx.getOutputTimestamp?.();
      if (ts?.performanceTime > 0) _perfAt = (t) => ts.performanceTime + (t - ts.contextTime) * 1000;
      else {
        const lead = audioCtx.outputLatency || audioCtx.baseLatency || 0, now = performance.now(), ct = audioCtx.currentTime;
        _perfAt = (t) => now + (t - ct + lead) * 1000;
      }
      // An IR the player runs that no plan was asked for (the output turned
      // on mid-run): ask now; the run waits for it.
      const ir = p.isPlaying() ? p.loadedIr() : null;
      if (ir && !_midiOutAsked.has(ir)) requestMidiPlan(ir);
      _midiOutRun.pass(p, audioCtx.currentTime);
    }

    // The plan of a compiled IR — asked as it is compiled (applyCompile), so
    // it is there by its Play or its swap at the bar: its source, the sliders'
    // values. A plan is for that IR only — its tracks, by name, the IR's.
    // Resolves when the plan is set (and, on the GM output, its voices
    // decoded); `reuse` takes a request already on its way for that IR.
    const _midiPlanPending = new WeakMap(); // IR → its latest request
    function requestMidiPlan(ir, { reuse = false } = {}) {
      if (!_midiOutRun || !midiSound(ir)) return Promise.resolve();
      if (reuse && _midiPlanPending.has(ir)) return _midiPlanPending.get(ir);
      _midiOutAsked.add(ir);
      // Only an IR the editor compiled has a plan: its own source, never
      // another's that happens to use the same channels.
      const from = _irSource.get(ir);
      if (!from) return Promise.resolve();
      const run = soundingRun();
      const failed = (why) => { if (!_midiOutAsked.has(ir)) return; log(`MIDI output: no plan for this score (${why}); nothing is sent for it`, 'warn'); };
      const asked = compileOffThread(from.src, from.name, from.imports, 'midi', { vals: (run?.player.loadedIr?.() === ir ? run.player : player)?.valsInHand?.() ?? {} }).then((r) => {
        if (!r?.plan) return failed('it did not compile');
        const names = (ir.tracks ?? []).map((t) => t.scoreChannel ?? t.channel);
        if (!r.plan.tracks.every((t) => names[t.trackIndex] === t.name)) return failed('its tracks differ');
        _midiOutRun?.setPlan(r.plan, ir);
        // The GM output decodes the plan's programs and keys now, not on
        // their first notes, where the audio thread would stall.
        return _gm?.output.preload(r.plan).catch(() => {});
      }).catch((e) => failed(e?.message ?? e));
      _midiPlanPending.set(ir, asked);
      return asked;
    }

    // A slider moved: the plan made again, the output going on from where it is.
    function midiOutReplan() {
      const ir = player?.loadedIr?.();
      if (!_midiOutRun || !ir) return;
      clearTimeout(_midiOutReplanTimer);
      _midiOutReplanTimer = setTimeout(() => requestMidiPlan(ir), 120);
    }

    function updateMidiChecks() {
      const set = (id, on) => { const el = document.getElementById(id); if (el) el.textContent = on ? '✓' : ''; };
      set('midiCheck', !!_midi?.enabled);
      set('midiVelocityCheck', _midiVelocity);
      set('midiLearnCheck', _midiLearn);
    }

    async function enableMidi() {
      _midi ??= createMidiInput({
        noteOn: onMidiNoteOn,
        noteOff: onMidiNoteOff,
        cc: onMidiCc,
        devices: (names) => {
          const list = names.join(', ');
          if (list === _midiDevices) return;
          _midiDevices = list;
          log(`MIDI: ${list || 'no input connected'}`, 'info');
        },
      });
      try {
        await _midi.enable();
      } catch (e) {
        log('MIDI: access refused (' + (e?.message || e) + ')', 'err');
        savePref('midi', 'off');
      }
      updateMidiChecks();
    }

    function toggleMidi() {
      if (_midi?.enabled) {
        _midi.disable();
        releaseAllMidiNotes();
        if (_midiLearn) toggleMidiLearn();
        savePref('midi', 'off');
        updateMidiChecks();
        return;
      }
      savePref('midi', 'on');
      initAudio(); // the menu click is the user gesture audio needs; a MIDI key is not one
      enableMidi();
    }
    window.toggleMidi = toggleMidi;

    function toggleMidiVelocity() {
      _midiVelocity = !_midiVelocity;
      _stepLastVel = null;
      savePref('midiVelocity', _midiVelocity ? 'on' : 'off');
      updateMidiChecks();
    }
    window.toggleMidiVelocity = toggleMidiVelocity;

    // Each held key is a voice of the polyphonic preview (previewTake).
    async function onMidiNoteOn(note, vel127) {
      if (_it) { tapImportTiming(); return; } // a key taps the beat
      flushParamSync();
      const target = getKeyboardTargetContext();
      if (!target) return;
      const vel = _midiVelocity ? midiVelToVel(vel127) : undefined;
      previewRelease(_midiHeld.get(note)?.voice); // the same key again: retrigger
      const entry = { voice: null };
      _midiHeld.set(note, entry);
      if (!(await initAudio())) return;
      // A key let go while audio was starting is not sounded, but still written.
      if (_midiHeld.get(note) === entry) entry.voice = previewTake(target, note, vel);
      if (_stepInputEnabled) insertStepNote(note, vel);
    }

    function onMidiNoteOff(note) {
      const entry = _midiHeld.get(note);
      if (!entry) return;
      _midiHeld.delete(note);
      previewRelease(entry.voice);
    }

    function releaseAllMidiNotes() {
      for (const entry of _midiHeld.values()) previewRelease(entry.voice);
      _midiHeld.clear();
    }

    // ---- CC → panel sliders ----
    function midiSliderKey(el) {
      return el.dataset.midiKey || el.id;
    }
    function midiSliderByKey(key) {
      return document.querySelector(`#rightPanel input[type=range][data-midi-key="${CSS.escape(key)}"]`)
        || document.getElementById(key);
    }
    function midiSliderName(el) {
      const label = el.closest('.knob-wrap')?.querySelector('.knob-label')?.firstChild?.textContent.trim() ?? midiSliderKey(el);
      const op = el.id.match(/^sl-op(\d)-/);
      return op ? `OP${op[1]} ${label}` : label;
    }
    function midiCcLabel(id) {
      const [ch, num] = id.split(':').map(Number);
      return ch ? `CC${num}/${ch + 1}` : `CC${num}`;
    }

    function onMidiCc(num, value, ch) {
      const id = `${ch}:${num}`;
      if (_midiLearn && _midiLearnTarget) {
        const key = midiSliderKey(_midiLearnTarget);
        for (const k in _midiCcMap) if (_midiCcMap[k] === key) delete _midiCcMap[k];
        _midiCcMap[id] = key;
        savePref('midiCc', _midiCcMap);
        log(`MIDI Learn: ${midiCcLabel(id)} → ${midiSliderName(_midiLearnTarget)}`, 'info');
        setMidiLearnTarget(null);
        refreshMidiBadges();
        return;
      }
      const key = _midiCcMap[id];
      if (!key) return;
      // A knob sends far more often than a frame: only the latest value of
      // each slider is applied, once per frame (an FM slider in def mode
      // rewrites the source on every input).
      _midiCcPending.set(key, value);
      _midiCcRaf ||= requestAnimationFrame(flushMidiCc);
    }

    function flushMidiCc() {
      _midiCcRaf = 0;
      flushParamSync();
      for (const [key, value] of _midiCcPending) {
        const el = midiSliderByKey(key);
        // Off, or a word the score's machine lacks (applyTargetUi hides it).
        if (!el || el.disabled || el.closest('[hidden]')) continue;
        const v = ccToSliderValue(value, Number(el.min), Number(el.max),
          Number(el.step) || 1, getComputedStyle(el).direction === 'rtl');
        if (Number(el.value) === v) continue;
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        letGoOf(el); // a CC has no let-go: its value stays until the score writes the word
      }
      _midiCcPending.clear();
    }

    // The CC a slider answers to, shown in its label.
    function refreshMidiBadges() {
      document.querySelectorAll('#rightPanel .midi-cc').forEach((b) => b.remove());
      for (const id in _midiCcMap) {
        const label = midiSliderByKey(_midiCcMap[id])?.closest('.knob-wrap')?.querySelector('.knob-label');
        if (!label) continue;
        const badge = document.createElement('span');
        badge.className = 'midi-cc';
        badge.textContent = midiCcLabel(id);
        // After the slider's name (before the value, whichever kind it is —
        // TIME's reads .time-val): the assignment rides with the name, in the
        // name's own colour, and the value keeps the right end and the eye.
        label.insertBefore(badge, label.querySelector('.val, .time-val'));
      }
    }

    function clearMidiAssignments() {
      _midiCcMap = {};
      savePref('midiCc', _midiCcMap);
      refreshMidiBadges();
      log('MIDI: CC assignments cleared', 'info');
    }
    window.clearMidiAssignments = clearMidiAssignments;

    // ---- MIDI Learn ----
    function toggleMidiLearn() {
      _midiLearn = !_midiLearn;
      document.body.classList.toggle('midi-learn', _midiLearn);
      setMidiLearnTarget(null);
      updateMidiChecks();
      if (_midiLearn) {
        if (!_midi?.enabled) toggleMidi();
        log('MIDI Learn: click a slider, then move a knob (Delete unassigns, Esc ends)', 'info');
      }
    }
    window.toggleMidiLearn = toggleMidiLearn;

    function setMidiLearnTarget(el) {
      _midiLearnTarget?.closest('.knob-wrap')?.classList.remove('midi-learn-target');
      _midiLearnTarget = el;
      el?.closest('.knob-wrap')?.classList.add('midi-learn-target');
    }

    // While learning, a slider is picked, not moved: the press is taken before
    // the slider (or the touch drag, or the value popup) sees it.
    function onMidiLearnPointerDown(e) {
      if (!_midiLearn) return;
      const el = e.target.closest('.knob-wrap')?.querySelector('input[type=range]');
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      document.activeElement?.blur(); // so Delete reaches the learn, not the editor
      setMidiLearnTarget(el === _midiLearnTarget ? null : el);
    }

    function onMidiLearnKeyDown(e) {
      if (!_midiLearn) return;
      if (e.key === 'Escape') {
        toggleMidiLearn();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && _midiLearnTarget && !isEditableTargetFocused()) {
        e.preventDefault();
        const key = midiSliderKey(_midiLearnTarget);
        for (const k in _midiCcMap) if (_midiCcMap[k] === key) delete _midiCcMap[k];
        savePref('midiCc', _midiCcMap);
        refreshMidiBadges();
      }
    }

    function setCursorDefParam(paramName, value) {
      const defKey = fmParamToDefKey(paramName);
      if (!defKey) return false;
      const ctx = _fmCursorDefContext ?? findFmDefAtCursor();
      if (!ctx) return false;
      const text = String(value);
      if (ctx.readOnly) return false;
      const state = editorView.state;
      const oldText = state.doc.sliceString(ctx.from, ctx.to);
      const next = replaceOrInsertDefParam(oldText, defKey, text, ctx.closeAt - ctx.from);
      if (next === oldText) return true;
      editorView.dispatch({ changes: { from: ctx.from, to: ctx.to, insert: next } });
      scheduleHotSwap();
      return true;
    }

    // An imported voice's first edit: its def, as written in its file, goes into
    // the score under the last top-level import — a local def of the same name
    // wins (language.md §9.2), so the tracks keep their name — with the edit
    // already in it. One change, so one undo takes the copy back out.
    // The selected FM channel's register is a control too, in the panel's
    // hand while its slider moves (letGoOf lets go): the score's writes of it
    // wait, and once let go it stays until the score writes it again. What
    // the sliders show is the channel's registers whole (applyRegsToFmSliders).
    function setLiveChannelParam(paramName, value) {
      const ch = selectedCh?.ch;
      if (!player) initParamOnlyPlayer();
      if (!player) return false;
      const c = { id: `reg:${ch}:${paramName}`, kind: 'reg', ch, word: paramName };
      _heldRegs.set(c.id, c);
      player.hold(c, value);
      return true;
    }

    function setLiveOperatorEnabled(op, enabled) {
      const mode = getFmParamMode();
      // 'channel' edits the selected channel's key mask; 'cursor-def' edits the
      // preview channel's mask so a voice def can be auditioned with operators
      // toggled (the mask is not part of the def, only the audition).
      if (mode === 'disabled') {
        syncParamUI();
        return false;
      }
      if (!player) {
        initParamOnlyPlayer();
      }
      if (!player) {
        syncParamUI();
        return false;
      }
      const ch = (mode === 'cursor-def' ? CURSOR_DEF_PREVIEW_CH : selectedCh).ch;
      const bit = 1 << (op + 3); // op1=bit4, op2=bit5, op3=bit6, op4=bit7
      const cur = player.getOpMask(ch);
      const next = enabled ? (cur | bit) : (cur & ~bit);
      player.setOpMask(ch, next);
      return true;
    }

    function handleParamWriteByMode(paramName, value, options = {}) {
      const mode = getFmParamMode();
      if (mode === 'disabled') {
        syncParamUI();
        return { handled: true, mode, success: false };
      }
      if (mode === 'cursor-def') {
        const ok = setCursorDefParam(paramName, value);
        if (!ok && options.syncOnCursorDefMiss) {
          syncParamUI();
        }
        return { handled: true, mode, success: ok };
      }
      const ok = setLiveChannelParam(paramName, value);
      return { handled: true, mode, success: ok };
    }

    // Select a channel strip (chStrips); selecting it again deselects.
    function selectCh(head) {
      if (selectedChannel === head) {
        selectedChannel = null;
        selectedCh = null;
      } else {
        selectedChannel = head;
        selectedCh = _chStripModel.find((e) => e.head === head)?.slot ?? null;
      }
      _subjectFrom = 'strip';
      renderChStrips();
      syncParamUI();
    }

    // Build operator grids
    const opGridEl = document.getElementById('opGrid');
    for (let op = 1; op <= 4; op++) {
      const col = document.createElement('div');
      col.className = 'op-col';
      col.id = `op-col-${op}`;
      col.dataset.needs = `word:FM_AR${op}`; // an operator the machine has
      col.innerHTML = `<div class="op-col-title" id="op-title-${op}">
        <input type="checkbox" id="chk-op${op}" checked
          onchange="onOpToggle(${op}, this.checked)">
        <label for="chk-op${op}">OP${op}</label>
        <input type="checkbox" id="chk-amen${op}"
          onchange="onAmenToggle(${op}, this.checked)">
        <label for="chk-amen${op}">AM</label>
      </div>`;

      const env = document.createElement('canvas');
      env.className = 'op-env';
      env.id = `op-env-${op}`;
      col.appendChild(env);

      for (const pp of OP_PARAMS) {
        const wrap = document.createElement('div');
        wrap.className = 'knob-wrap';
        wrap.dataset.needs = `word:${pp.param(op)}`;
        const labelId = `val-op${op}-${pp.key}`;
        const sliderId = `sl-op${op}-${pp.key}`;
        wrap.innerHTML = `
          <div class="knob-label">${pp.label} <span class="val" id="${labelId}">-</span></div>
          <input type="range" id="${sliderId}" min="${pp.min}" max="${pp.max}" value="${pp.min}"
            data-param="${pp.param(op)}" data-val-id="${labelId}"
            oninput="onOpParam(this)">
        `;
        col.appendChild(wrap);
      }
      opGridEl.appendChild(col);
    }
    applyTargetUi(null); // the default machine's rows until a score compiles
    syncParamUI(); // initialize sliders and op role colors on startup

    // Draw operator op's ADSR envelope (from its TL/AR/DR/SL/SR/RR sliders).
    function drawOpEnvelope(op) {
      const c = document.getElementById(`op-env-${op}`);
      const colEl = document.getElementById(`op-col-${op}`);
      if (!c || !colEl) return;
      const dpr = window.devicePixelRatio || 1;
      const W = c.clientWidth, H = c.clientHeight;
      if (W < 2 || H < 2) return;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      }
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // Each value on its slider's range (the OPLL's AR and DR are 0-15, its
      // TL 0-63), read as the OPN's 31 / 127; a row the machine lacks is 0.
      // An OPLL envelope that does not hold (EG 0) decays on at RR.
      const el = (k) => document.getElementById(`sl-op${op}-${k}`);
      const v = (k) => parseInt(el(k)?.value ?? '0', 10) || 0;
      const on = (k) => {
        const w = el(k)?.closest('.knob-wrap');
        return !!w && !w.hidden && !w.classList.contains('op-gap');
      };
      const scaled = (k, top) => (on(k) ? (v(k) * top) / (parseInt(el(k).max, 10) || top) : 0);
      const tl = scaled('tl', 127), ar = scaled('ar', 31), dr = scaled('dr', 31), sl = v('sl'), rr = v('rr');
      const d2r = on('eg') ? (v('eg') ? 0 : rr * 2) : scaled('d2r', 31);
      const color = getComputedStyle(colEl).getPropertyValue('--op-color').trim() || '#7c9';

      const pad = 2, x0 = pad, x1 = W - pad, y0 = pad, y1 = H - pad;
      const peak = (127 - tl) / 127;          // 0..1 peak level after TL
      const sus = peak * (15 - sl) / 15;      // sustain start level (SL)
      const susEnd = sus * (1 - d2r / 31);    // after the secondary decay (SR)
      const ta = (31 - ar) + 1;               // higher rate → shorter segment
      const td = (31 - dr) + 1;
      const ts = 16;                          // fixed sustain hold
      const tr = (15 - rr) * 2 + 1;
      const total = ta + td + ts + tr;
      const tx = (t) => x0 + (t / total) * (x1 - x0);
      const ly = (l) => y1 - l * (y1 - y0);
      const pts = [[0, 0], [ta, peak], [ta + td, sus], [ta + td + ts, susEnd], [total, 0]];

      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.18; ctx.lineWidth = 1;       // baseline
      ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.globalAlpha = 0.25;                           // key-off marker (release start)
      const koX = tx(ta + td + ts);
      ctx.beginPath(); ctx.moveTo(koX, y0); ctx.lineTo(koX, y1); ctx.stroke();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1.3;       // envelope curve
      ctx.beginPath();
      pts.forEach(([t, l], i) => { const X = tx(t), Y = ly(l); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // An import written since the last compile: its defs are read now, for the
    // panel and the completion, not at the next Build.
    function syncImportList() {
      const roots = parseCached(editorView.state.doc);
      if (!roots) return;
      const list = roots.filter((n) => n.kind === 'list' && n.items[0]?.value === 'import').map((n) => n.items[1]?.value).join('\n');
      if (list === _importList) return;
      _importList = list;
      refreshImportSources(editorView.state.doc.toString()).then(() => {
        _pcmCompiled = null; // read against the imports as they were
        syncParamUI({ repaint: false });
      }).catch(() => {});
    }

    // ---- sync slider display from player state ----
    // A caller snapping a moved slider back passes nothing: the slider no
    // longer shows what the cache holds, so everything is repainted. The
    // editor's edits and cursor moves pass { repaint: false } and repaint only
    // when the panel's subject (mode, def, channel) changed — otherwise the
    // change detection writes just what differs.
    function syncParamUI({ repaint = true } = {}) {
      clearTimeout(_paramSyncTimer); // this one is the sync an edit was waiting for
      _paramSyncTimer = 0;
      syncImportList();
      // A def-fm on a target with no FM (the MSX) has nothing to audition on.
      const hasFm = !!targetProfile(_lastGoodIR?.metadata?.target).chipForKind('fm');
      // What the cursor is on: a vector (a def-wave, a macro's steps), an FM
      // def, a sample def. Entering one makes the cursor lead; leaving it
      // hands the panel back to a selected strip.
      const cursorVec = findVectorAtCursor();
      const fmDef = !cursorVec && hasFm ? findFmDefAtCursor() : null;
      const sampleDef = !cursorVec && !fmDef ? findSampleDefAtCursor() : null;
      const cursorKey = cursorVec?.key ?? (fmDef ? `fm:${fmDef.name || fmDef.from}` : sampleDef ? `pcm:${sampleDef}` : null);
      if (cursorKey && cursorKey !== _cursorSubjectKey) _subjectFrom = 'cursor';
      else if (!cursorKey && _subjectFrom === 'cursor' && selectedChannel != null) _subjectFrom = 'strip';
      _cursorSubjectKey = cursorKey;
      const leads = cursorLeads();
      _fmCursorDefContext = leads ? fmDef : null;
      _pcmCursorDef = leads ? sampleDef : null;
      syncVectorEditor(leads ? cursorVec : null, hasFm);
      libraryCursorMoved();
      updateFmParamStatus();
      updateKeyboardUiState();

      const mode = getFmParamMode();
      updateFmControlInteractivity(mode);

      // Entering cursor-def — or moving the cursor onto a different def — resets
      // the preview channel's operator mask to all-on for a clean audition. While
      // staying on the same def (toggling OPs) the mask is left untouched.
      const cursorDefKey = mode === 'cursor-def'
        ? (_fmCursorDefContext.name ?? `${_fmCursorDefContext.from}:${_fmCursorDefContext.to}`)
        : null;
      if (mode === 'cursor-def'
          && (_prevFmParamMode !== 'cursor-def' || cursorDefKey !== _prevCursorDefKey)) {
        player?.setOpMask(CURSOR_DEF_PREVIEW_CH.ch, 0xf0);
      }
      _prevFmParamMode = mode;
      _prevCursorDefKey = cursorDefKey;
      const subjectKey = `${mode}|${cursorDefKey}|${selectedCh?.label}`;
      if (subjectKey !== _paramSubjectKey) repaint = true;
      _paramSubjectKey = subjectKey;

      // Dimmed, the panel keeps what it showed last.
      const regs = mode === 'cursor-def'
        ? _fmCursorDefContext.regs
        : (mode === 'channel' && player)
          ? player.getChRegs(selectedCh.ch)
          : _fmShownRegs ?? defaultFmRegs();
      if (mode !== 'disabled') _fmShownRegs = regs;

      // In cursor-def mode reflect the preview channel's mask so auditioned
      // operator toggles persist in the UI.
      const maskCh = (mode === 'cursor-def' ? CURSOR_DEF_PREVIEW_CH : selectedCh)?.ch;
      const mask = mode !== 'disabled' && player ? player.getOpMask(maskCh) : 0xf0;
      applyRegsToFmSliders(regs, mask, repaint);
    }

    // Apply a register snapshot to the FM panel sliders/checkboxes. Change-detected
    // against _fmSliderCache so an unchanged frame writes nothing to the DOM. Pass
    // force=true to repaint everything and reset the cache (on context change).
    function setSliderCached(sliderId, valId, value) {
      if (_fmSliderCache[sliderId] === value) return;
      _fmSliderCache[sliderId] = value;
      setSlider(sliderId, valId, value);
    }
    function applyRegsToFmSliders(regs, mask, force = false) {
      if (force) _fmSliderCache = {};
      setSliderCached('sl-alg', 'val-alg', regs.algorithm);
      setSliderCached('sl-fb',  'val-fb',  regs.feedback);
      setSliderCached('sl-ams', 'val-ams', regs.ams ?? 0);
      setSliderCached('sl-fms', 'val-fms', regs.fms ?? 0);
      const algChanged = _fmSliderCache._alg !== regs.algorithm;
      if (algChanged) {
        _fmSliderCache._alg = regs.algorithm;
        updateOpRoles(regs.algorithm); // redraws the diagram (incl. feedback)
        // A role is an envelope's colour: redraw all four below.
        for (let op = 1; op <= 4; op++) delete _fmSliderCache[`_env${op}`];
      }
      if (_fmSliderCache._fb !== regs.feedback) {
        _fmSliderCache._fb = regs.feedback;
        if (!algChanged) drawAlgDiagram(regs.algorithm);
      }
      for (let op = 1; op <= 4; op++) {
        const on = !!(mask & (1 << (op + 3)));
        if (_fmSliderCache[`_opchk${op}`] !== on) {
          _fmSliderCache[`_opchk${op}`] = on;
          const chk = document.getElementById(`chk-op${op}`);
          if (chk) chk.checked = on;
        }
        const amen = !!regs.ops[op - 1].amen;
        if (_fmSliderCache[`_amen${op}`] !== amen) {
          _fmSliderCache[`_amen${op}`] = amen;
          const amenChk = document.getElementById(`chk-amen${op}`);
          if (amenChk) amenChk.checked = amen;
        }
      }
      for (let op = 1; op <= 4; op++) {
        const o = regs.ops[op - 1];
        // A row shows the word it writes: TL the voice's :tl, not the level
        // the note composes from it (vel, :vol, MASTER — the strip shows those).
        for (const pp of OP_REG_PARAMS) setSliderCached(`sl-op${op}-${pp.key}`, `val-op${op}-${pp.key}`, (pp.key === 'tl' ? o.voicedTl ?? o.tl : o[pp.key]) ?? 0);
        // A voice that does not set it shows the role's own: 15 on a carrier, 0 on a modulator.
        setSliderCached(`sl-op${op}-vel`, `val-op${op}-vel`, o.velK ?? velKRole((ALG_CARRIERS[shownAlg(regs.algorithm ?? 0)] ?? []).includes(op)));
        // Redraw the envelope only when one of its parameters changed.
        const envSig = `${o.voicedTl ?? o.tl},${o.ar},${o.dr},${o.sl},${o.d2r},${o.rr}`;
        if (_fmSliderCache[`_env${op}`] !== envSig) {
          _fmSliderCache[`_env${op}`] = envSig;
          drawOpEnvelope(op);
        }
      }
    }

    // Live monitor while playing: the panel's controls, and the selected FM
    // channel's words as the score writes them (a sweep, a macro).
    // Change-detected (idle songs write nothing); slider thumbs are not moved
    // while the user drags one.
    function liveTick(ts) {
      _fmLiveRaf = requestAnimationFrame(liveTick);
      drawPlayMarks(); // every frame: a step lasts one
      if (ts - _fmLiveLast < 50) return; // ~20 fps
      _fmLiveLast = ts;
      if (!player) return;
      syncPanelControls();
      if (player instanceof IRPlayer && player.isPlaying()) {
        refreshTimeBar(player.playedIr()); // a hot-swapped edit is a new song to measure
        showTime(player.positionSec());
      }
      updateChannelVu();
      refreshSeLit();
      if (_fmPanelDragging || !isFmSlot(selectedCh) || getFmParamMode() !== 'channel') return;
      applyRegsToFmSliders(player.getChRegs(selectedCh.ch), player.getOpMask(selectedCh.ch));
    }
    function startFmLiveLoop() {
      if (_fmLiveRaf == null) _fmLiveRaf = requestAnimationFrame(liveTick);
    }

    // TIME (Global): where the song is. The bar spans one pass — the intro and
    // one loop, as the VGM export bounds it (captureRegisterLog) — with the
    // loop start marked; past the end the position wraps to the loop start.
    // Dragging or tapping seeks (IRPlayer.seek: chased, so the point sounds as
    // the song left it), and a drag re-seeks every TIME_SCRUB_MS so the point
    // can be found by ear. Stopped or paused, it only moves the point Play
    // starts (or resumes) from. The MMLispDRV reference cannot seek: the bar is
    // off while it plays.
    const TIME_SCRUB_MS = 120;
    let _timeSpan = null;      // { ir, loopStart, end } of the IR the bar measures
    let _timeDragging = false;
    let _timeScrubAt = 0;
    let _timeCue = null;       // stopped: where the bar was set, for the next Play

    function fmtTime(sec) {
      const m = Math.floor(sec / 60), s = sec - m * 60;
      return `${m}:${s.toFixed(1).padStart(4, '0')}`;
    }
    function placeLoopMark() {
      const mark = document.getElementById('time-loop');
      const sl = document.getElementById('sl-time');
      if (!(_timeSpan?.loopStart > 0.001) || !(_timeSpan.end > 0)) { mark.hidden = true; return; }
      const thumb = sl.offsetHeight - 3; // the thumb is 3px shy of the track (style.css)
      mark.hidden = false;
      mark.style.left = `${thumb / 2 + (_timeSpan.loopStart / _timeSpan.end) * Math.max(0, sl.offsetWidth - thumb)}px`;
    }
    // The bar follows one IR — the playing one; stopped, the last compiled —
    // measured once, by a probe player, so a run is never touched. A score
    // with no note has nothing to seek, and the reference driver cannot: the
    // bar is off for both.
    const hasNotes = (ir) => (ir?.tracks ?? []).some((t) =>
      (t.events ?? []).some((e) => e.cmd === 'NOTE_ON' || e.cmd === 'PCM_NOTE_ON'));
    // A player that is never heard, on one IR at a time: it measures the bar,
    // chases to a point on it, and expands the IR for the piano roll while
    // stopped. A run is never touched.
    let _timeProbe = null; // { ir, player }
    function timeProbe(ir) {
      if (_timeProbe?.ir !== ir) {
        const p = new IRPlayer(() => {});
        p.loadJSON(ir);
        _timeProbe = { ir, player: p };
      }
      return _timeProbe.player;
    }
    // Safari has no requestIdleCallback.
    // The measure plays the whole song through, so it runs in a worker
    // (src/player/time-worker.js); until it answers, the bar shows time but has no
    // length. Where no worker starts, or the IR does not clone, it runs here.
    let _timeWorker;           // undefined: not tried yet; null: unavailable
    let _timeMeasureId = 0;
    let _timeMeasuring = false; // the worker is on a measure
    function measureTimeSpan(ir, done) {
      const id = ++_timeMeasureId;
      const fallback = () => {
        try { done(timeProbe(ir).captureRegisterLog()); } catch (_) { done(null); }
      };
      if (_timeWorker && _timeMeasuring) { // a rebuild mid-measure: not queued behind it
        _timeWorker.terminate();
        _timeWorker = undefined;
      }
      if (_timeWorker === undefined) {
        try { _timeWorker = new Worker('./src/player/time-worker.js', { type: 'module' }); }
        catch (_) { _timeWorker = null; }
      }
      if (!_timeWorker) { fallback(); return; }
      _timeWorker.onmessage = (e) => {
        _timeMeasuring = false;
        if (e.data.id !== _timeMeasureId) return; // a newer song is being measured
        done(e.data.error ? null : e.data);
      };
      _timeWorker.onerror = () => { _timeWorker = null; _timeMeasuring = false; if (id === _timeMeasureId) fallback(); };
      try { _timeWorker.postMessage({ id, ir }); _timeMeasuring = true; }
      catch (_) { fallback(); }
    }
    function refreshTimeBar(ir, seekable = true) {
      const sl = document.getElementById('sl-time');
      if (_timeSpan?.ir === ir && _timeSpan.seekable === seekable) return;
      const on = seekable && hasNotes(ir);
      const span = { ir, seekable, loopStart: null, end: 0 };
      _timeSpan = span;
      placeLoopMark();
      if (!on) { _timeMeasureId++; sl.disabled = true; sl.max = '0.01'; showTime(0); return; }
      // Until the measure lands the bar keeps its length: the thumb stays put
      // through a rebuild while playing.
      measureTimeSpan(ir, (cap) => {
        if (_timeSpan !== span) return;
        if (cap) {
          // A loop from the very top has no intro to mark.
          span.end = Math.max(0, cap.endSec);
          if (cap.loopStartSec != null) span.loopStart = Math.max(0, cap.loopStartSec);
        } // else unmeasured: the bar shows time but has no length
        sl.disabled = false;
        sl.max = String(Math.max(0.01, span.end));
        placeLoopMark();
        if (!player?.isPlaying?.()) {
          showTime(_paused ? _pausedSec : _timeCue ?? 0);
          if (!_paused && _timeCue != null) holdRollAt(ir, _timeCue); // the song changed under the cue
        }
      });
    }
    // A position as the bar shows it: wrapped into the loop once past one pass.
    function wrapTime(pos) {
      const span = _timeSpan;
      if (span?.end > 0 && pos > span.end) {
        pos = span.loopStart != null && span.end > span.loopStart
          ? span.loopStart + ((pos - span.loopStart) % (span.end - span.loopStart))
          : span.end;
      }
      return pos;
    }
    function showTime(pos) {
      const span = _timeSpan;
      pos = wrapTime(pos);
      if (!_timeDragging) document.getElementById('sl-time').value = String(pos);
      document.getElementById('val-time').textContent =
        span?.end > 0 ? `${fmtTime(pos)} / ${fmtTime(span.end)}` : fmtTime(pos);
    }
    function seekTo(sec) {
      _auditionCue = sec;
      // The pitch trace is what sounded before the jump, laid out on the clock
      // as it ran then: it no longer lines up with the roll, so it goes.
      _rollTrace = null;
      if (player instanceof IRPlayer && player.isPlaying() && player.playedIr()) {
        stopRun(player);
        player.seek(audioCtx, { sec });
        _vizFrozen = null;
        startFmLiveLoop();
      } else if (_paused) {
        _pausedSec = sec; // Resume picks up here
        _pausedAsLeft = false;
        holdRollAt(player.playedIr(), sec);
      } else {
        _timeCue = sec;   // Play starts here
        holdRollAt(_timeSpan?.ir, sec);
      }
    }
    // Stopped or paused, the piano roll shows the point the bar is set to.
    function holdRollAt(ir, sec) {
      if (!ir) return;
      const clocks = timeProbe(ir).clocksAtSec(sec);
      _vizFrozen = new Map(clocks.map((c, i) => [i, c]));
      _rollLoops.clear(); // a point within one pass: no loop has come round
    }
    function initTimeBar() {
      const sl = document.getElementById('sl-time');
      const seekHere = () => seekTo(Number(sl.value));
      sl.addEventListener('input', () => {
        _timeDragging = true;
        document.getElementById('val-time').textContent = fmtTime(Number(sl.value))
          + (_timeSpan?.end > 0 ? ` / ${fmtTime(_timeSpan.end)}` : '');
        const now = performance.now();
        if (now - _timeScrubAt < TIME_SCRUB_MS) return;
        _timeScrubAt = now;
        seekHere();
      });
      sl.addEventListener('change', () => { _timeDragging = false; _timeScrubAt = 0; seekHere(); });
      window.addEventListener('resize', placeLoopMark);
    }
    initTimeBar();
    function stopFmLiveLoop() {
      if (_fmLiveRaf != null) { cancelAnimationFrame(_fmLiveRaf); _fmLiveRaf = null; }
    }
    document.getElementById('rightPanelBody')?.addEventListener('pointerdown', (e) => {
      // On a touch screen the range itself takes no touches; its .knob-wrap does.
      const el = e.target.closest?.('.knob-wrap')?.querySelector('input[type=range]');
      if (!el) return;
      // Only an FM-panel slider blocks the FM live refresh: a MASTER or a
      // strip's drag still live-updates the FM TL sliders.
      if (el.closest('#fmParamSection')) _fmPanelDragging = true;
    });
    window.addEventListener('pointerup', () => { _fmPanelDragging = false; });

    // Touch sliders. A native range is fiddly under a finger — only its small
    // thumb grabs, and a drag that wanders off horizontal scrolls the panel
    // instead. On a touch screen the panel's ranges take no touches themselves
    // (style.css, pointer: coarse); the whole .knob-wrap (label and track) is
    // the target, and the first movement decides: sideways drives the slider,
    // with the value following the finger's x, and up/down scrolls the panel as
    // usual. Once a drag is the slider's, the page cannot pan until it lifts.
    let _rangeTouch = null; // { wrap, input, id, x0, y0, claimed }
    function setRangeFromX(input, x) {
      const r = input.getBoundingClientRect();
      const thumb = r.height - 3; // style.css: the thumb is 3px shy of the track
      let t = (x - r.left - thumb / 2) / Math.max(1, r.width - thumb);
      t = Math.max(0, Math.min(1, t));
      if (getComputedStyle(input).direction === 'rtl') t = 1 - t;
      const min = Number(input.min || 0), max = Number(input.max || 100);
      const prev = input.value;
      input.value = String(min + t * (max - min)); // the input snaps to its step
      if (input.value !== prev) input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      const wrap = e.target.closest?.('.knob-wrap');
      const input = wrap?.querySelector('input[type=range]');
      if (!input || input.disabled || e.target.closest('.val')) return;
      _rangeTouch = { wrap, input, id: e.pointerId, x0: e.clientX, y0: e.clientY, claimed: false };
    });
    document.addEventListener('pointermove', (e) => {
      const t = _rangeTouch;
      if (t?.id !== e.pointerId) return;
      if (!t.claimed) {
        const dx = Math.abs(e.clientX - t.x0), dy = Math.abs(e.clientY - t.y0);
        if (dx < 6 && dy < 6) return;
        if (dy >= dx) { _rangeTouch = null; return; } // a scroll: leave it be
        t.claimed = true;
        t.wrap.setPointerCapture?.(e.pointerId);
      }
      setRangeFromX(t.input, e.clientX);
    });
    // touch-action: pan-y already keeps a sideways start from panning; this
    // covers browsers that honour it loosely.
    document.addEventListener('touchmove', (e) => {
      if (_rangeTouch?.claimed || _knobDrag) e.preventDefault();
    }, { passive: false });
    const endRangeTouch = (e) => {
      const t = _rangeTouch;
      if (t?.id !== e.pointerId) return;
      // TIME also takes a tap, as a seek bar does; the others move only on a
      // sideways drag, so a touch meant as a scroll never changes a value.
      if (!t.claimed && t.input.id === 'sl-time' && e.type === 'pointerup') setRangeFromX(t.input, e.clientX);
      if (t.claimed || t.input.id === 'sl-time') t.input.dispatchEvent(new Event('change', { bubbles: true }));
      _rangeTouch = null;
    };
    document.addEventListener('pointerup', endRangeTouch);
    document.addEventListener('pointercancel', endRangeTouch);

    // =====================================================================
    // Playback visualizers. The piano roll (a pane under the editor) is driven
    // from the IR's note events + the live per-track playhead
    // (player.trackClock()); the oscilloscope (behind the editor text) and the
    // channel VU read real chip output from the audio taps.
    // =====================================================================
    let _vizNotes = [];          // per strip-channel: { head, trackIndex, notes[], loMidi, hiMidi }
    let _vizRaf = null;
    let _vizColors = null;
    const VIZ_MIN_CELL_W = 360;   // min cell width (px); cols = floor(editorW / this), capped at 3
    // …unless the cells come out flat, past 3:1 (a phone's width): then
    // more columns, down to VIZ_NARROW_CELL_W, until a cell is about 2:1.
    const VIZ_FLAT_ASPECT = 3, VIZ_AIM_ASPECT = 2, VIZ_NARROW_CELL_W = 160;

    function vizPpqn() {
      return (player?.playedIr?.() ?? _lastGoodIR)?.ppqn || 96;
    }

    function buildVizNotes(getEvents) {
      const model = [];
      for (const entry of _chStripModel) {
        const evs = entry.rhythmTracks
          ? entry.rhythmTracks.flatMap((ti) => getEvents(ti) ?? [])
            .filter((ev) => entry.samples.has(ev.args?.sample)).sort((a, b) => a.tick - b.tick)
          : getEvents(entry.trackIndex);
        if (!evs) continue;
        const notes = [];
        let lo = 127, hi = 0;
        for (const ev of evs) {
          let midi, len, gate, vel;
          if (ev.cmd === 'NOTE_ON') {
            midi = pitchToMidi(ev.args?.pitch ?? 'c4');
            len = ev.args?.length ?? 0;
            gate = ev.args?.gate ?? len;
            vel = ev.args?.vel ?? 15;
          } else if (ev.cmd === 'PCM_NOTE_ON') {
            const rate = Number(ev.args?.rate) || 1;
            midi = Math.round(60 + 12 * Math.log2(rate));
            len = ev.args?.length ?? 0;
            gate = ev.args?.gate ?? len;
            vel = ev.args?.vel ?? 15;
          } else continue;
          notes.push({
            startTick: ev.tick, midi, lenTicks: len, gateTicks: Math.max(1, gate), vel,
            src: ev.src, sample: ev.args?.sample, legato: !!ev.args?.legato,
          });
          if (midi < lo) lo = midi;
          if (midi > hi) hi = midi;
        }
        // In start order, with the longest a note sounds: the roll finds a
        // frame's notes by search (rollEachNote).
        notes.sort((a, b) => a.startTick - b.startTick);
        let maxSpan = 0;
        for (const n of notes) maxSpan = Math.max(maxSpan, n.lenTicks, n.gateTicks);
        // A ROM rhythm row is one sound's hits, named by the score's word for it.
        model.push({ head: entry.head, name: entry.role ?? entry.head, kit: !!entry.rhythmTracks,
          trackIndex: entry.trackIndex, notes, maxSpan, loMidi: lo, hiMidi: hi });
      }
      return model;
    }
    function rebuildVizNotes() {
      // EXPANDED events, so (x N …) repeats are unrolled and align with
      // trackClock: the player's, or — stopped — the probe's on the last
      // compiled IR, which the TIME bar's point is chased on.
      const src = player?.playedIr?.() ? player : _lastGoodIR ? timeProbe(_lastGoodIR) : null;
      const getEvents = src ? (ti) => src.expandedTrackEvents(ti) : () => [];
      _vizNotes = buildVizNotes(getEvents);
      rollModelChanged();
    }

    // ---- per-channel VU (real levels from the audio taps) ----
    // Peak of the latest scope batch (~21ms of chip output), so envelopes,
    // LFO, TL and mute/solo all show as they actually sound. dB-scaled bar
    // (a full-scale channel tops out, VU_RANGE_DB below it hits zero) so the
    // useful dynamic range spreads over the bar instead of pinning at the
    // top. Instant attack; the release decays the displayed level per VU
    // tick, i.e. a constant fall in dB like a hardware peak meter.
    const VU_FULL_SCALE = 1 / 16; // mix-contribution units of a full-scale channel
    const VU_RANGE_DB = 40;       // bar spans [-VU_RANGE_DB, 0] dB
    const VU_RELEASE = 0.9;       // displayed-level decay per VU tick
    const _vuLevels = new Map();  // head → displayed level
    const _vuShown = new WeakMap(); // .ch-vu element → the transform last written to it
    // A machine with no taps (`:target midi`: its sound is a MIDI output's,
    // a port's or the GM SoundFont's) meters its notes instead — the note sounding at the
    // track's playhead, at its :vel (2 dB a step) under the strip's fader and
    // the master's, nothing muted — not a level heard. A note's start is its
    // peak; held, it settles under it (a hit, a drum's, falls away).
    const NOTE_VU_HELD = 0.7;
    const _vuNotes = new Map(); // head → the note metered last
    function noteVu(head) {
      const cell = _vizNotes.find((c) => c.head === head);
      const clock = cell && player?.trackClock?.(cell.trackIndex);
      const n = clock && rollSoundingAt(cell, clock.tick);
      const fresh = n && n !== _vuNotes.get(head);
      _vuNotes.set(head, n);
      if (!n || player.isTrackAudible?.(cell.trackIndex) === false) return 0;
      const fader = (v) => (v <= 0 ? -Infinity : (Math.min(31, v) - 31) * 2);
      const db = (Math.max(0, Math.min(15, n.vel)) - 15) * 2 + fader(stripVolNow(head)) + fader(masterNow());
      const level = Math.max(0, Math.min(1, 1 + db / VU_RANGE_DB));
      return fresh ? level : n.sample ? 0 : level * NOTE_VU_HELD;
    }
    function updateChannelVu() {
      const byNotes = midiSound(_lastGoodIR);
      for (const [head, el] of _chVuEls) {
        const k = byNotes ? null : scopeChannelOf(head);
        const peak = k != null ? _scopePeaks[k] : 0;
        const target = byNotes ? noteVu(head) : peak > 0
          ? Math.max(0, Math.min(1, 1 + (20 * Math.log10(peak / VU_FULL_SCALE)) / VU_RANGE_DB))
          : 0;
        const lvl = Math.max(target, (_vuLevels.get(head) ?? 0) * VU_RELEASE);
        _vuLevels.set(head, lvl);
        // Written only when it moves: a silent strip, or a held level, costs
        // no style or paint (keyed by element: a rebuilt strip is written anew).
        const t = `scaleY(${lvl.toFixed(3)})`;
        if (_vuShown.get(el) !== t) { _vuShown.set(el, t); el.style.transform = t; }
      }
    }
    function resetChannelVu() {
      _vuLevels.clear();
      _vuNotes.clear();
      _chVuEls.forEach((el) => { el.style.transform = 'scaleY(0)'; _vuShown.delete(el); });
    }

    // ---- visualizer colors and the oscilloscope canvas ----
    function sampleVizColors() {
      const cs = getComputedStyle(document.documentElement);
      _vizColors = {
        fg: cs.getPropertyValue('--foreground').trim() || '#cfe',
        mid: cs.getPropertyValue('--mid').trim() || '#678',
        sub: cs.getPropertyValue('--sub').trim() || '#9bc', // text: note and lane names
        label: getComputedStyle(document.getElementById('vizCanvas')).fontSize, // the type size: canvases draw it
      };
    }
    function resizeVizCanvas() {
      const c = document.getElementById('vizCanvas');
      const wrap = document.getElementById('editorWrap');
      if (!c || !wrap) return;
      const dpr = _vizPixelRatio || window.devicePixelRatio || 1;
      const w = wrap.clientWidth, h = wrap.clientHeight;
      // Pin the CSS display size to the container (a canvas with no CSS size
      // displays at its backing attribute size, which would feed back and grow).
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      _scopeDrawnKey = null; // a resize clears the canvas
      c.width = Math.max(1, Math.round(w * dpr));
      c.height = Math.max(1, Math.round(h * dpr));
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    // ---- piano roll (a pane under the editor) ----
    // Every pitched channel on one pitch axis, so what the tracks play at one
    // moment reads at a glance; noise and PCM as onset lanes underneath (a PCM
    // rate is no pitch). Two colors only: the focus channel — the editor
    // cursor's track, or a clicked note's — in the foreground, the rest in
    // --mid; the notes written at the cursor are drawn solid. Over the part
    // already played, the focus's real pitch (the chip's latched frequency)
    // is traced, so glide, vibrato and arpeggios show as they sound. The grid
    // is even quarters from tick 0: MMLisp has no meter,
    // and `|` sits wherever each track's writer put it, so there are no bars.
    // Zoom is a scale (px per quarter), so a wider pane shows more time.
    // Noise and sample tracks have no pitch lane (the target's parts), nor
    // the ROM rhythm's sounds.
    const rollUnpitched = (head) => ['noise', 'sample'].includes(channelVoice(head)?.part.kind);
    const ROLL_KEY_W = 40;      // key gutter (px)
    const ROLL_LANE_H = 16;     // one noise / PCM lane (px), while they fit
    const ROLL_LANE_MIN = 6;    // the thinnest a lane gets when many share the pane
    const ROLL_LANE_SHARE = 1 / 3; // the most of the pane the lanes take
    const ROLL_LANE_NAMED = 12; // thinner than this, only the focus lane is named
    const ROLL_HEAD_AT = 0.3;   // the playhead's place across the plot
    const ROLL_ROW_MAX = 12;    // tallest pitch row (px); a narrower span widens to fill
    const ROLL_ZOOMS = [24, 48, 96]; // px per quarter: 1×, 2×, 4×
    const ROLL_NOTE_NAMES = ['c', 'c+', 'd', 'd+', 'e', 'f', 'f+', 'g', 'g+', 'a', 'a+', 'b'];
    let _rollPxPerBeat = 48;
    let _rollFocus = null;      // strip head of the focus channel
    let _rollRange = { lo: 48, hi: 72 };
    let _rollHits = [];         // this frame's notes, for the pointer: { x, y, w, h, n, cell }
    const _rollLoops = new Map(); // trackIndex → { last, wrapped }: has its loop come round
    let _rollTrace = null;      // the focus's pitch trace: { head, last, now, note, time, start, pts: [{ u: raw tick, p } | null] }
    let _rollSel = new Set();   // notes written at the cursor (drawn solid)
    let _rollDrawnKey = null;   // what the still picture on the canvas was drawn from (drawRoll)
    let _rollSelStale = false;  // the model was rebuilt: re-match on the next frame

    function rollPitched(cell) { return !cell.kit && !rollUnpitched(cell.head); }
    function rollNoteName(m) { return ROLL_NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
    function rollLenName(ticks) {
      const whole = vizPpqn() * 4;
      const d = whole / ticks;
      return Number.isInteger(d) && d >= 1 ? `len ${d}` : `${ticks}t`;
    }
    function rollModelChanged() {
      let lo = 127, hi = 0;
      for (const cell of _vizNotes) {
        if (!rollPitched(cell)) continue;
        lo = Math.min(lo, cell.loMidi);
        hi = Math.max(hi, cell.hiMidi);
      }
      _rollRange = hi >= lo ? { lo, hi } : { lo: 48, hi: 72 };
      if (!_vizNotes.some((c) => c.head === _rollFocus && c.notes.length)) _rollFocus = null;
      _rollTrace = null;
      _rollSel = new Set();
      _rollSelStale = true;
    }

    // The roll follows the editor cursor. The notes written at it (or inside
    // the selection) are drawn solid — every pass, on every channel that plays
    // them, so a def's note lights wherever the def is used. The focus is the
    // channel form the cursor sits in (or has just closed); outside one (in a
    // def), the first channel, pitched before unpitched, that plays a note
    // under it; with neither, there is no focus.
    // Where each note is written, resolved as the playhead resolves it: it
    // moves only with the build and the edits since, not with the cursor.
    let _rollSrcs = null; // { notes, builtDoc, changes, ranges: [from, to, …], refs: [n, cell, range index, …] }
    function rollSourceRanges(state) {
      const ph = state.field(playheadField);
      const c = _rollSrcs;
      if (c && c.notes === _vizNotes && c.builtDoc === ph.builtDoc && c.changes === ph.changes) return c;
      const ranges = [], refs = [], index = new Map(); // src → range index (a loop's passes share one)
      for (const cell of _vizNotes) {
        for (const n of cell.notes) {
          if (!n.src || n.src.file) continue;
          let i = index.get(n.src);
          if (i === undefined) {
            const r = resolvePlayhead(n.src, ph.builtDoc, ph.changes, state.doc);
            i = r ? ranges.push(r[0], r[1]) / 2 - 1 : -1;
            index.set(n.src, i);
          }
          if (i >= 0) refs.push(n, cell, i);
        }
      }
      return (_rollSrcs = { notes: _vizNotes, builtDoc: ph.builtDoc, changes: ph.changes, ranges, refs });
    }
    function rollFollowCursor(state) {
      _rollSelStale = false;
      const { from, to, head: pos } = state.selection.main;
      const { ranges, refs } = rollSourceRanges(state);
      const hits = new Uint8Array(ranges.length / 2);
      for (let i = 0; i < hits.length; i++) {
        const a = ranges[2 * i], b = ranges[2 * i + 1];
        hits[i] = from === to ? a <= pos && pos <= b : a < to && from < b;
      }
      const sel = new Set();
      let firstHead = null, firstPitched = null;
      for (let j = 0; j < refs.length; j += 3) {
        if (!hits[refs[j + 2]]) continue;
        const n = refs[j], cell = refs[j + 1];
        sel.add(n);
        firstHead ??= cell.head;
        if (rollPitched(cell)) firstPitched ??= cell.head;
      }
      _rollSel = sel;
      let top = null; // the outermost form around the cursor, or just closed by it
      for (const p of state.field(bracketField).pairs) {
        if (p.from < pos && pos <= p.to + 1 && (!top || p.from < top.from)) top = p;
      }
      let head = null;
      if (top && state.doc.sliceString(top.from, top.from + 1) === '(') {
        const m = /^\s*([^\s()[\];"]+)/.exec(state.doc.sliceString(top.from + 1, Math.min(top.to, top.from + 40)));
        head = m?.[1] === 'fm3-csm-rate' ? 'fm3-csm' : m?.[1];
      }
      if (!(head && _vizNotes.some((c) => c.head === head))) head = firstPitched ?? firstHead;
      _rollFocus = head; // null: no channel in focus, the whole song in view
    }

    // A clicked note selects its token, resolved as the playhead resolves it
    // (against the build's document, mapped through the edits since).
    function revealNoteSource(src) {
      if (!src || src.file) return;
      const v = editorView.state.field(playheadField);
      const r = resolvePlayhead(src, v.builtDoc, v.changes, editorView.state.doc);
      if (!r) return;
      editorView.dispatch({
        selection: EditorSelection.range(r[0], r[1]),
        effects: EditorView.scrollIntoView(r[0], { y: 'nearest' }),
      });
      if (_sourceOn && !isCoarsePointerDevice()) editorView.focus(); // a tap must not raise the keyboard
    }

    // Playing, the run's clock; paused or stopped, the point the song holds or
    // the TIME bar was set to (_vizFrozen), else nothing (the top).
    function rollClock(cell) {
      if (!player?.isPlaying?.() && _vizFrozen) return _vizFrozen.get(cell.trackIndex);
      return player?.trackClock?.(cell.trackIndex);
    }
    // A looping track's clock runs from its loop start again each pass; once it
    // has, the intro is gone and the past is the loop body's previous pass.
    function rollLoopState(cell, clock) {
      let st = _rollLoops.get(cell.trackIndex);
      if (!st) { st = { last: null, wrapped: false }; _rollLoops.set(cell.trackIndex, st); }
      if (!clock) { st.last = null; st.wrapped = false; return st; }
      if (clock.loopTicks && st.last != null && clock.tick < st.last - clock.loopTicks / 2) st.wrapped = true;
      else if (st.last != null && clock.tick < st.last - 1 && !_paused) st.wrapped = false; // a seek
      st.last = clock.tick;
      return st;
    }
    // The first of notes[lo, hi) — sorted by start — starting at `tick` or later.
    function rollFirstFrom(notes, lo, hi, tick) {
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (notes[m].startTick < tick) lo = m + 1;
        else hi = m;
      }
      return lo;
    }
    // Calls fn(n, start) for every pass of every note that overlaps [from, to):
    // the intro's notes once, the loop body's once a pass (none of the intro
    // once the song has wrapped). A frame looks only at the notes that can
    // reach the window — none starts more than the cell's maxSpan before it —
    // so a long song costs no more a frame than a short one.
    function rollEachNote(cell, clock, st, from, to, fn) {
      const loop = clock?.loopTicks ?? null;
      const ls = clock?.loopStartTick ?? 0;
      const notes = cell.notes;
      const body = loop ? rollFirstFrom(notes, 0, notes.length, ls) : notes.length;
      // A pass's notes start before `to`; the intro's, strictly.
      const reach = (lo, hi, offset, strict) => {
        for (let i = rollFirstFrom(notes, lo, hi, from - cell.maxSpan - offset); i < hi; i++) {
          const n = notes[i], s = n.startTick + offset;
          if (strict ? s >= to : s > to) break;
          if (s + Math.max(n.lenTicks, n.gateTicks) >= from) fn(n, s);
        }
      };
      if (!loop || !st.wrapped) reach(0, body, 0, true);
      if (!loop || body >= notes.length) return;
      const kMin = Math.max(st.wrapped ? -Infinity : 0,
        Math.ceil((from - cell.maxSpan - notes[notes.length - 1].startTick) / loop));
      const kMax = Math.floor((to - notes[body].startTick) / loop);
      for (let k = kMin; k <= kMax; k++) reach(body, notes.length, k * loop, false);
    }
    function rollSoundingAt(cell, t) {
      const notes = cell.notes;
      for (let i = rollFirstFrom(notes, 0, notes.length, t - cell.maxSpan); i < notes.length; i++) {
        const n = notes[i];
        if (n.startTick > t) break;
        if (t < n.startTick + n.gateTicks) return n;
      }
      return null;
    }

    // The focus's real pitch, one sample per audio batch: the frequency
    // latched at the batch's end, filed at the track's position at that audio
    // time (player.trackTickAt), so the line sits under the notes it belongs
    // to. Its x is the raw tick, which keeps counting across loop passes, so
    // the trace runs on behind the playhead. The line breaks at every key-on
    // (a new note jumps) and wherever playback stopped; a slur, which moves
    // the pitch without one, stays joined, so its glide reads as one slope.
    const ROLL_TRACE_GAP_S = 0.1; // batches further apart than this: playback stopped between
    // While stopped the chip keeps its last pitch latched, and for a batch or
    // two after playback starts it still reads that: such samples are skipped
    // for up to ROLL_TRACE_SETTLE_S of a start.
    const ROLL_TRACE_SETTLE_S = 0.15;
    let _rollKeepTicks = 4096; // how far back the trace is kept (the roll's left side)
    let _rollIdleHz = 0;       // the focus channel's latch while not playing
    function rollTraceBatch(batchTime) {
      const cell = _vizNotes.find((c) => c.head === _rollFocus);
      if (!cell || !rollPitched(cell) || cell.head.startsWith('fm3-')) return;
      const k = scopeChannelOf(cell.head);
      const hz = k != null ? _scopeFreqs[k] : 0;
      const at = !_paused && batchTime != null ? player?.trackTickAt?.(cell.trackIndex, batchTime) : null;
      if (!at) {
        _rollIdleHz = hz;
        if (!_paused) _rollTrace = null; // stopped: the next play starts afresh
        return;
      }
      if (!_rollTrace || _rollTrace.head !== cell.head) {
        _rollTrace = { head: cell.head, last: null, now: null, note: null, time: null, start: batchTime, pts: [] };
      }
      const tr = _rollTrace;
      const resumed = tr.time != null && batchTime - tr.time > ROLL_TRACE_GAP_S;
      if (resumed) tr.start = batchTime;
      tr.time = batchTime;
      if (tr.last != null && at.raw < tr.last) tr.pts = []; // restarted earlier in the song
      tr.last = at.raw;
      const settling = hz === _rollIdleHz && batchTime - tr.start < ROLL_TRACE_SETTLE_S;
      const n = hz > 0 && !settling && at.raw >= 0 ? rollSoundingAt(cell, at.tick) : null;
      const keyOn = n !== tr.note && !(n?.legato && tr.note);
      if ((keyOn || resumed) && tr.pts.length && tr.pts[tr.pts.length - 1]) tr.pts.push(null);
      tr.note = n;
      if (n) tr.pts.push({ u: at.raw, p: 69 + 12 * Math.log2(hz / 440) });
      let drop = 0;
      while (drop < tr.pts.length && (!tr.pts[drop] || tr.pts[drop].u < at.raw - _rollKeepTicks)) drop++;
      if (drop) tr.pts.splice(0, drop);
    }

    // The pitch axis spans the focus's range plus ROLL_MARGIN semitones each
    // side (every pitched track's with no focus or a noise/PCM one), widened
    // to fill the pane wherever rows would pass ROLL_ROW_MAX. The other tracks
    // show what falls inside it. A new span eases in over ROLL_VIEW_MS.
    const ROLL_MARGIN = 3;
    const ROLL_VIEW_MS = 200;
    let _rollView = null; // { from: { lo, hi }, to: { lo, hi }, t0 }
    const _reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function rollTargetRange(focusCell, avail) {
      const src = focusCell && rollPitched(focusCell) && focusCell.hiMidi >= focusCell.loMidi
        ? { lo: focusCell.loMidi, hi: focusCell.hiMidi } : _rollRange;
      let lo = src.lo - ROLL_MARGIN, hi = src.hi + ROLL_MARGIN;
      const rowH = Math.min(ROLL_ROW_MAX, avail / (hi - lo + 1));
      const extra = Math.floor(avail / rowH) - (hi - lo + 1);
      if (extra > 0) { lo -= Math.floor(extra / 2); hi += Math.ceil(extra / 2); }
      return { lo, hi };
    }
    function rollViewNow(focusCell, avail) {
      const to = rollTargetRange(focusCell, avail);
      const now = performance.now();
      const at = (v) => {
        const p = Math.min(1, (now - v.t0) / ROLL_VIEW_MS);
        const e = 1 - Math.pow(1 - p, 3); // ease out
        return { lo: v.from.lo + (v.to.lo - v.from.lo) * e, hi: v.from.hi + (v.to.hi - v.from.hi) * e };
      };
      if (!_rollView || _reducedMotion.matches) _rollView = { from: to, to, t0: now };
      else if (to.lo !== _rollView.to.lo || to.hi !== _rollView.to.hi) _rollView = { from: at(_rollView), to, t0: now };
      return at(_rollView);
    }

    function drawRoll() {
      const c = document.getElementById('rollCanvas');
      const wrap = document.getElementById('rollWrap');
      if (!c || !wrap) return;
      const dpr = window.devicePixelRatio || 1;
      const W = wrap.clientWidth, H = wrap.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.max(1, Math.round(W * dpr));
        c.height = Math.max(1, Math.round(H * dpr));
      }
      if (_rollSelStale) rollFollowCursor(editorView.state);
      if (!_vizColors) sampleVizColors();
      // Not playing and not easing, the picture changes only with what it is
      // drawn from; each is replaced, never changed in place, so identity
      // says enough.
      const easing = _rollView && performance.now() - _rollView.t0 < ROLL_VIEW_MS;
      const key = player?.isPlaying?.() || easing ? null : [W, H, dpr, _vizNotes, _vizColors, _rollFocus,
        _rollSel, _rollPxPerBeat, _vizFrozen, _paused, player, _rollTrace, _rollTrace?.pts.length,
        _rollTrace?.now, _rollView];
      if (key && _rollDrawnKey?.every((x, i) => x === key[i])) return;
      _rollDrawnKey = key;
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      _rollHits = [];
      const { fg, mid, sub: subText } = _vizColors;
      const cells = _vizNotes.filter((cl) => cl.notes.length);
      const pitched = cells.filter(rollPitched);
      const lanes = cells.filter((cl) => !rollPitched(cl));
      const focusCell = cells.find((cl) => cl.head === _rollFocus) ?? null;

      const ppq = vizPpqn();
      const ppt = _rollPxPerBeat / ppq;
      const plotX = ROLL_KEY_W, plotW = Math.max(1, W - ROLL_KEY_W);
      const headX = plotX + Math.round(plotW * ROLL_HEAD_AT);
      const leftTicks = (headX - plotX) / ppt, rightTicks = (W - headX) / ppt;
      // Many lanes (x68k's pcm1–8, pc88's rhythm) thin out rather than
      // crowd out the pitches: together they take at most a third of the pane.
      const laneH = lanes.length
        ? Math.max(ROLL_LANE_MIN, Math.min(ROLL_LANE_H, Math.floor(H * ROLL_LANE_SHARE / lanes.length)))
        : ROLL_LANE_H;
      const lanePad = Math.max(1, Math.round(laneH * 0.2)); // a mark's inset, 3px at full height
      const laneTop = H - laneH * lanes.length;
      const avail = Math.max(1, laneTop - 4);
      const { lo, hi } = rollViewNow(focusCell, avail); // fractional while easing
      const rowH = avail / (hi - lo + 1);
      const yOf = (m) => 2 + (hi - m) * rowH;
      const mLo = Math.max(0, Math.floor(lo)), mHi = Math.min(127, Math.ceil(hi));
      const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
      // Pitched drawing stays above the lanes: rows past the span are cut off.
      const clipPitched = () => { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, laneTop); ctx.clip(); };

      // The quarter grid (fainter 8ths at 2×, 16ths at 4×), then black-key rows.
      // The grid follows the focus's clock (every track's quarters coincide).
      const fClock = focusCell ? rollClock(focusCell) : null;
      const gT = fClock?.tick ?? 0;
      const sub = _rollPxPerBeat >= 96 ? ppq / 4 : _rollPxPerBeat >= 48 ? ppq / 2 : ppq;
      ctx.strokeStyle = mid;
      for (let b = Math.floor((gT - leftTicks) / sub) * sub; b <= gT + rightTicks; b += sub) {
        const x = Math.round(headX + (b - gT) * ppt) + 0.5;
        if (x < plotX) continue;
        ctx.globalAlpha = b % ppq === 0 ? 0.6 : 0.25;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      clipPitched();
      ctx.fillStyle = fg;
      ctx.globalAlpha = 0.06;
      for (let m = mLo; m <= mHi; m++) if (isBlack(m)) ctx.fillRect(plotX, yOf(m), plotW, rowH);
      ctx.globalAlpha = 1;

      // Notes: the others first in --mid, the focus on top in the foreground.
      // Sounding = filled (the focus translucent, so its trace shows through).
      const order = pitched.filter((cl) => cl !== focusCell);
      if (focusCell && rollPitched(focusCell)) order.push(focusCell);
      const lit = new Set();
      for (const cell of order) {
        const f = cell === focusCell || !focusCell; // no focus: every channel alike
        const clock = rollClock(cell);
        const st = rollLoopState(cell, clock);
        const t = clock?.tick ?? 0;
        ctx.strokeStyle = ctx.fillStyle = f ? fg : mid;
        rollEachNote(cell, clock, st, t - leftTicks, t + rightTicks, (n, s) => {
          const x = headX + (s - t) * ppt;
          const w = Math.max(2, n.lenTicks * ppt - 1);
          const x0 = Math.max(x, plotX), w0 = x + w - x0;
          if (w0 <= 0) return;
          const y = yOf(n.midi), h = Math.max(2, rowH - 1);
          const sounding = s <= t && t < s + n.gateTicks;
          if (sounding) {
            ctx.globalAlpha = f ? 0.35 : 0.8;
            ctx.fillRect(x0, y, w0, h);
            ctx.globalAlpha = 1;
            if (cell === focusCell) lit.add(n.midi);
          }
          if (f || !sounding) ctx.strokeRect(x0 + 0.5, y + 0.5, Math.max(1, w0 - 1), Math.max(1, h - 1));
          if (_rollSel.has(n)) { ctx.fillStyle = fg; ctx.fillRect(x0, y, w0, h); ctx.fillStyle = f ? fg : mid; }
          if (y + h > 0 && y < laneTop) _rollHits.push({ x: x0, y, w: w0, h, n, cell }); // only what shows
        });
      }

      // The focus's real pitch, behind the playhead only (it is what sounded).
      _rollKeepTicks = leftTicks;
      if (focusCell && rollPitched(focusCell)) {
        const tr = _rollTrace;
        if (tr && tr.head === focusCell.head && !_paused && audioCtx) {
          tr.now = player?.trackTickAt?.(focusCell.trackIndex, audioCtx.currentTime)?.raw ?? tr.now;
        }
        if (tr && tr.head === focusCell.head && tr.pts.length && tr.now != null) {
          const uNow = tr.now; // held while paused, as the notes are
          ctx.strokeStyle = fg;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let pen = false, lastPt = null;
          for (const pt of tr.pts) {
            if (!pt) { pen = false; continue; }
            const x = headX + (pt.u - uNow) * ppt, y = yOf(pt.p) + rowH / 2;
            if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
            lastPt = pt;
          }
          ctx.stroke();
          ctx.lineWidth = 1;
          if (lastPt && pen && uNow - lastPt.u < ppq / 4) {
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.arc(headX + (lastPt.u - uNow) * ppt, yOf(lastPt.p) + rowH / 2, 2.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      ctx.restore(); // the pitched clip

      // Noise / PCM lanes: a tick at each onset, wider while it sounds.
      lanes.forEach((cell, i) => {
        const y = laneTop + i * laneH;
        const f = cell === focusCell || !focusCell;
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = mid;
        ctx.beginPath(); ctx.moveTo(plotX, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
        ctx.globalAlpha = 1;
        const clock = rollClock(cell);
        const st = rollLoopState(cell, clock);
        const t = clock?.tick ?? 0;
        ctx.fillStyle = f ? fg : mid;
        rollEachNote(cell, clock, st, t - leftTicks, t + rightTicks, (n, s) => {
          const x = Math.round(headX + (s - t) * ppt);
          if (x < plotX || x > W) return;
          const sounding = s <= t && t < s + Math.max(n.gateTicks, ppq / 4);
          if (_rollSel.has(n)) { ctx.fillStyle = fg; ctx.fillRect(x - 1, y + lanePad - 1, 4, laneH - 2 * lanePad + 2); ctx.fillStyle = f ? fg : mid; }
          else ctx.fillRect(x, y + lanePad, sounding ? 3 : 2, laneH - 2 * lanePad);
          _rollHits.push({ x: x - 3, y, w: 8, h: laneH, n, cell });
        });
      });

      // Key gutter: C names, black keys, the focus's sounding keys lit.
      ctx.clearRect(0, 0, ROLL_KEY_W, H);
      ctx.font = `${_vizColors.label} ui-monospace, monospace`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      clipPitched();
      for (let m = mLo; m <= mHi; m++) {
        const y = yOf(m);
        if (lit.has(m)) { ctx.fillStyle = fg; ctx.fillRect(ROLL_KEY_W - 14, y, 12, rowH); }
        else if (isBlack(m)) { ctx.fillStyle = mid; ctx.fillRect(ROLL_KEY_W - 14, y + 1, 12, Math.max(1, rowH - 2)); }
        if (m % 12 === 0 && rowH * 12 >= 10) { // C names stand an octave apart
          ctx.fillStyle = m === 60 ? fg : subText;
          ctx.fillText(rollNoteName(m), ROLL_KEY_W - 17, y + rowH / 2);
        }
      }
      ctx.restore();
      lanes.forEach((cell, i) => {
        if (laneH < ROLL_LANE_NAMED && cell !== focusCell) return;
        ctx.fillStyle = cell === focusCell ? fg : subText;
        ctx.fillText(cell.name, ROLL_KEY_W - 4, laneTop + i * laneH + laneH / 2);
      });
      ctx.strokeStyle = mid;
      ctx.beginPath(); ctx.moveTo(ROLL_KEY_W + 0.5, 0); ctx.lineTo(ROLL_KEY_W + 0.5, H); ctx.stroke();

      // Playhead and the focus's name, left of the zoom control over the
      // corner and on the baseline of its labels.
      ctx.strokeStyle = fg;
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(headX + 0.5, 0); ctx.lineTo(headX + 0.5, H); ctx.stroke();
      ctx.globalAlpha = 1;
      if (focusCell) {
        const zoom = rollZoomGeometry();
        ctx.fillStyle = fg;
        ctx.font = `600 ${_vizColors.label} ui-monospace, monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(focusCell.name, W - zoom.width - 14, zoom.baseline);
      }
    }

    // The zoom control's width and its labels' baseline (px from the roll's
    // top), measured with a zero-size probe on the baseline of a label. The
    // layout is fixed, so it is measured once the pane is first shown.
    let _rollZoomGeom = null;
    function rollZoomGeometry() {
      if (_rollZoomGeom) return _rollZoomGeom;
      const zoom = document.getElementById('rollZoom');
      const btn = zoom?.querySelector('.lib-seg-btn');
      if (!btn || !zoom.offsetWidth) return { width: 0, baseline: 14 };
      const probe = document.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      btn.appendChild(probe);
      const baseline = probe.getBoundingClientRect().top - document.getElementById('rollWrap').getBoundingClientRect().top;
      probe.remove();
      _rollZoomGeom = { width: zoom.offsetWidth, baseline };
      return _rollZoomGeom;
    }

    // Rows can be a few px tall: a note takes the pointer within ROLL_HIT_SLOP
    // of its box, the last drawn (the focus) winning an overlap.
    const ROLL_HIT_SLOP = 2;
    function rollHitAt(x, y) {
      const p = ROLL_HIT_SLOP;
      for (let i = _rollHits.length - 1; i >= 0; i--) {
        const h = _rollHits[i];
        if (x >= h.x - p && x <= h.x + h.w + p && y >= h.y - p && y <= h.y + h.h + p) return h;
      }
      return null;
    }
    (() => {
      const c = document.getElementById('rollCanvas');
      const tip = document.getElementById('rollTip');
      const at = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || e.buttons) return; // a press is a click or a drag
        const [x, y] = at(e);
        const hit = rollHitAt(x, y);
        c.style.cursor = hit ? 'pointer' : '';
        if (!hit) { tip.hidden = true; return; }
        const { n, cell } = hit;
        const what = rollPitched(cell) ? rollNoteName(n.midi) : (n.sample ?? 'note');
        tip.textContent = [cell.name, what, rollLenName(n.lenTicks)].filter((t, i, a) => a.indexOf(t) === i).join(' · ');
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(x + 12, c.clientWidth - tip.offsetWidth - 4)) + 'px';
        tip.style.top = Math.max(2, y - 24) + 'px';
      });
      c.addEventListener('pointerleave', () => { tip.hidden = true; });

      // Dragging the roll sideways seeks, as the TIME bar does (seekTo): the
      // song follows the hand one to one — no fling. Playing, the drag pauses
      // the song and resumes it where it lets go, so the roll holds still
      // under the hand. The roll is re-held every TIME_SCRUB_MS and once more
      // where the drag ends. Ticks turn into seconds at the tempo the press
      // began in. A press that moves less than ROLL_DRAG_PX is a click.
      const ROLL_DRAG_PX = 4;
      let drag = null; // { x0, sec0, spt, moved, resume, seekAt }
      let dragged = false; // the click that ends a drag is not a note's
      const rollSeekable = () => !document.getElementById('sl-time').disabled && _timeSpan?.ir;
      const nowSec = () => wrapTime(player?.isPlaying?.() ? player.positionSec() : _paused ? _pausedSec : _timeCue ?? 0);
      const dragSec = (e) => {
        const sec = drag.sec0 - ((e.clientX - drag.x0) / (_rollPxPerBeat / vizPpqn())) * drag.spt;
        const end = _timeSpan?.end;
        return Math.max(0, end > 0 ? Math.min(end, sec) : sec);
      };
      const dragSeek = (sec) => { seekTo(sec); showTime(sec); };
      c.addEventListener('pointerdown', (e) => {
        dragged = false;
        if (e.button !== 0 || !rollSeekable()) return;
        const spt = (player?.isPlaying?.() ? player : timeProbe(_timeSpan.ir))._secsPerTick;
        if (!(spt > 0)) return;
        drag = { x0: e.clientX, sec0: 0, spt, moved: false, resume: false, seekAt: 0 };
        c.setPointerCapture(e.pointerId);
      });
      c.addEventListener('pointermove', (e) => {
        if (!drag) return;
        if (!drag.moved) {
          if (Math.abs(e.clientX - drag.x0) < ROLL_DRAG_PX) return;
          drag.moved = true;
          tip.hidden = true;
          c.style.cursor = 'grabbing';
          if (player?.isPlaying?.()) { drag.resume = true; onPause({ quiet: true }); }
          // The drag starts here, from where the song is now: no jump for
          // the threshold, or for the time it took to cross it.
          drag.x0 = e.clientX;
          drag.sec0 = nowSec();
        }
        const now = performance.now();
        if (now - drag.seekAt < TIME_SCRUB_MS) return;
        drag.seekAt = now;
        dragSeek(dragSec(e));
      });
      const endDrag = (e) => {
        if (!drag) return;
        const { moved, resume } = drag;
        if (moved) { dragged = true; dragSeek(dragSec(e)); c.style.cursor = ''; }
        drag = null;
        if (resume) onResume({ quiet: true }); // plays on from where the drag let go
      };
      c.addEventListener('pointerup', endDrag);
      c.addEventListener('pointercancel', endDrag);

      c.addEventListener('click', (e) => {
        if (dragged) { dragged = false; return; }
        const hit = rollHitAt(...at(e));
        if (!hit) return;
        revealNoteSource(hit.n.src);
        _rollFocus = hit.cell.head; // the clicked channel, even for a note a def shares
      });

      // Zoom: a scale, kept across launches like the other view prefs.
      const zoomBtns = document.querySelectorAll('#rollZoom .lib-seg-btn');
      const showZoom = () => zoomBtns.forEach((b) => {
        const on = Number(b.dataset.zoom) === _rollPxPerBeat;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', String(on));
      });
      const z = Number(loadPref('rollZoom', 48));
      _rollPxPerBeat = ROLL_ZOOMS.includes(z) ? z : 48;
      showZoom();
      zoomBtns.forEach((b) => b.addEventListener('click', () => {
        _rollPxPerBeat = Number(b.dataset.zoom);
        savePref('rollZoom', _rollPxPerBeat);
        showZoom();
      }));

      // The divider between the editor and the roll sets the roll's height.
      const divider = document.getElementById('rollDivider');
      const pane = document.getElementById('rollPane');
      const h = Number(loadPref('rollHeight', 0));
      if (h > 0) pane.style.height = h + 'px';
      divider.addEventListener('pointerdown', (e) => {
        divider.setPointerCapture(e.pointerId);
        const startY = e.clientY, startH = pane.offsetHeight;
        document.body.style.cursor = 'row-resize';
        const move = (ev) => {
          const newH = Math.max(80, Math.min(startH + (startY - ev.clientY), window.innerHeight * 0.7));
          pane.style.height = newH + 'px';
        };
        const up = () => {
          divider.removeEventListener('pointermove', move);
          document.body.style.cursor = '';
          savePref('rollHeight', pane.offsetHeight);
        };
        divider.addEventListener('pointermove', move);
        divider.addEventListener('pointerup', up, { once: true });
        divider.addEventListener('pointercancel', up, { once: true });
      });
    })();

    // ---- per-channel audio taps (oscilloscope + VU) ----
    // Per-channel waveforms tapped inside the synth (see synth-md.js), batched
    // by the worklet and accumulated here in rings. The stream is enabled for
    // the node's lifetime: the scope draws from the rings and the Channels VU
    // reads the per-batch peaks, so both always show real chip output.
    // Channel order is fixed: 0-5 FM 1-6 (FM6 carries the DAC while PCM
    // plays — the sum of the PCM voices), 6-8 PSG tone, 9 noise, 10-12 PCM
    // voices 1-3 (pcm1-pcm3, each its own term of the DAC byte).
    const SCOPE_CH = 32; // at least the most lanes a synth posts (synths.js SCOPE_MAX)
    const SCOPE_RING = 16384;       // ~340ms at 48k: 2+ periods of any audible pitch
    const SCOPE_DISPLAY_GAIN = 10;  // mix-contribution units → pane half-height
    const _scopeRings = Array.from({ length: SCOPE_CH }, () => new Float32Array(SCOPE_RING));
    const _scopePeaks = new Float32Array(SCOPE_CH); // |peak| of the latest batch
    // Silence draws one picture: once every tap has held one value for a whole
    // ring of batches, the scope stops redrawing until a tap moves or the
    // picture's inputs (size, cells, colours, taps) change (drawScope).
    const SCOPE_STILL_BATCHES = SCOPE_RING / 1024;
    const _scopeLastLevel = new Float32Array(SCOPE_CH).fill(NaN);
    let _scopeStill = 0;       // consecutive batches with every tap held still
    let _scopeDrawnKey = null; // what the picture on the canvas was drawn from, or null
    let _scopeAbs = 0;              // absolute sample count at the ring write head
    let _scopeFreqs = new Array(SCOPE_CH).fill(0); // latched pitch per channel (Hz)
    let _scopeSR = 48000;           // worklet sample rate (updates per batch)
    // One correlation trigger per channel (src/synth/scope-trigger.js), rebuilt if
    // the audio context turns out to run at another rate.
    let _scopeTriggers = null;
    let _scopeTrigSR = 0;
    function scopeTrigger(k) {
      if (!_scopeTriggers || _scopeTrigSR !== _scopeSR) {
        _scopeTriggers = Array.from({ length: SCOPE_CH }, () => new CorrelationTrigger(_scopeSR, SCOPE_DISPLAY_GAIN));
        _scopeTrigSR = _scopeSR;
      }
      return _scopeTriggers[k];
    }
    function resetScopeTriggers() {
      _scopeTriggers?.forEach((t) => t.reset());
    }
    // The lanes emptied: the GM output closed on a `:target midi` score,
    // whose lanes nothing else fills, would leave its last waves standing.
    function clearScope() {
      for (const r of _scopeRings) r.fill(0);
      _scopePeaks.fill(0);
      _scopeLastLevel.fill(NaN);
      resetScopeTriggers();
      _scopeDrawnKey = null; // drawn again, empty
    }

    // `giveBack` returns the batch's buffers to the worklet that posted it:
    // the chips', or the GM output's (a `:target midi` score's lanes).
    function onScopeBatch(msg, giveBack = (ch) => workletNode?.port.postMessage({ type: 'scope-return', ch }, ch)) {
      _scopeSR = msg.sampleRate || _scopeSR;
      _scopeFreqs = msg.freq || _scopeFreqs;
      // While PCM plays, FM6 carries the DAC: its fnum/block latch describes a
      // note that is not sounding, so the trigger must treat it as unpitched.
      if (msg.fm6IsDac) _scopeFreqs[5] = 0;
      _scopePcmVoices = !!msg.fm6IsDac;
      if (_vizRoll) rollTraceBatch(msg.time);
      const pos = _scopeAbs % SCOPE_RING;
      let len = 0, still = true;
      // Batch length (1024) divides SCOPE_RING, so a copy never wraps.
      for (let c = 0; c < SCOPE_CH && c < msg.ch.length; c++) {
        const v = new Float32Array(msg.ch[c]);
        _scopeRings[c].set(v, pos);
        let pk = 0, lo = v[0], hi = v[0];
        for (let i = 0; i < v.length; i++) {
          const x = v[i], a = Math.abs(x);
          if (a > pk) pk = a;
          if (x < lo) lo = x; else if (x > hi) hi = x;
        }
        _scopePeaks[c] = pk;
        if (!(lo === hi && lo === _scopeLastLevel[c])) still = false;
        _scopeLastLevel[c] = lo === hi ? lo : NaN;
        len = v.length;
      }
      _scopeStill = still ? _scopeStill + 1 : 0;
      _scopeAbs += len;
      // Recycle the transferred buffers back to the worklet.
      giveBack(msg.ch);
    }
    // The strip head's scope channel, the target's (targets.js scopeLane), a
    // rhythm sound's its strip's. A Mega Drive PCM track has its voice's own
    // tap while the worklet's engine feeds the DAC; under MMLispDRV the driver
    // streams the DAC itself, so the voices are not taken apart and every PCM
    // track shows FM6's tap, their sum. The fm3 variants share hardware FM3.
    let _scopePcmVoices = false; // the latest batch's taps 10-12 are live
    function scopeChannelOf(head) {
      const entry = _chStripModel.find((e) => e.head === head);
      if (entry?.scope != null) return entry.scope;
      const target = targetProfile(_lastGoodIR?.metadata?.target);
      // A lane the channel table names is the synth's (the MIDI drums' channel 10).
      if (target.channels[head]?.scope != null) return target.channels[head].scope;
      // A chip's own sample voice (PCM8's, the ADPCM-B) is 'voice', its own lane.
      if ((entry ?? channelRouting(head)).volKind === 'pcm' && !_scopePcmVoices) return 5;
      return target.scopeLane(head);
    }
    // One cell per lane, in the strips' order: channels the target puts on
    // one lane (the MIDI drums' channel 10, the fm3 parts' FM3) show one
    // wave, so they share a cell, named together (drum1–3). Grouped by the
    // table's lane, which holds still — not the lane drawn, where a Mega
    // Drive PCM track moves to FM6's and back as the DAC stops and starts.
    function scopeCells() {
      const cells = [], byLane = new Map();
      const target = targetProfile(_lastGoodIR?.metadata?.target);
      for (const cl of _vizNotes) {
        if (!cl.notes.length) continue;
        const group = _chStripModel.find((e) => e.head === cl.head)?.scope ?? target.scopeLane(cl.head);
        const had = group != null ? byLane.get(group) : null;
        if (had) { had.heads.push(cl.head); continue; }
        const cell = { lane: scopeChannelOf(cl.head), heads: [cl.head] };
        cells.push(cell);
        if (group != null) byLane.set(group, cell);
      }
      for (const cell of cells) cell.label = headsLabel(cell.heads);
      return cells;
    }
    // drum1 drum2 drum3 → drum1–3; heads with no common stem, side by side.
    function headsLabel(heads) {
      if (heads.length === 1) return heads[0];
      const parts = heads.map((h) => /^(.*?)(\d+)$/.exec(h));
      const stem = parts[0]?.[1];
      if (!parts.every((m) => m && m[1] === stem)) return heads.join(' ');
      const ns = parts.map((m) => Number(m[2])).sort((x, y) => x - y);
      const runs = [];
      for (const n of ns) {
        const r = runs.at(-1);
        if (r && n === r[1] + 1) r[1] = n; else runs.push([n, n]);
      }
      return stem + runs.map(([a, b]) => (a === b ? a : b === a + 1 ? `${a},${b}` : `${a}–${b}`)).join(',');
    }
    function drawScope() {
      const c = document.getElementById('vizCanvas');
      const wrap = document.getElementById('editorWrap');
      if (!c || !wrap) return;
      const dpr = _vizPixelRatio || window.devicePixelRatio || 1;
      const W = wrap.clientWidth, H = wrap.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        resizeVizCanvas();
      }
      if (!_vizColors) sampleVizColors();
      // The same inputs draw the same picture: a frame with no new batch, or
      // silence held for a ring, leaves the canvas as it is.
      const key = [W, H, dpr, _vizNotes, _vizColors, _scopePcmVoices,
        _scopeStill >= SCOPE_STILL_BATCHES ? -1 : _scopeAbs];
      if (_scopeDrawnKey?.every((x, i) => x === key[i])) return;
      _scopeDrawnKey = key;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      if (!_scopeRings) return;
      const cells = scopeCells();
      if (!cells.length) return;
      const C = cells.length;
      let cols = Math.max(1, Math.min(3, C, Math.floor(W / VIZ_MIN_CELL_W)));
      const aspect = (n) => (W / n) / (H / Math.ceil(C / n));
      if (aspect(cols) > VIZ_FLAT_ASPECT)
        while (cols < Math.min(3, C) && W / (cols + 1) >= VIZ_NARROW_CELL_W && aspect(cols) > VIZ_AIM_ASPECT) cols++;
      const rows = Math.ceil(C / cols);
      const cellW = W / cols, cellH = H / rows;
      const latest = _scopeAbs;
      for (let p = 0; p < C; p++) {
        const cell = cells[p];
        const k = cell.lane;
        const x0 = (p % cols) * cellW, y0 = Math.floor(p / cols) * cellH;
        const midY = y0 + cellH / 2;
        const ring = k != null ? _scopeRings[k] : null;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, cellW, cellH);
        ctx.clip();
        // pane border + center line
        ctx.globalAlpha = 0.2;
        ctx.strokeStyle = _vizColors.fg;
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, cellW - 1, cellH - 1);
        ctx.globalAlpha = 0.15;
        ctx.beginPath();
        ctx.moveTo(x0, midY + 0.5);
        ctx.lineTo(x0 + cellW, midY + 0.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (ring) {
          // Window selection is the correlation trigger's job: it picks the
          // sample the pane centers on, so the wave's reference point stays
          // put while a note holds and re-locks quickly when it changes.
          const trig = scopeTrigger(k);
          const freq = _scopeFreqs[k] || 0;
          const t0 = trig.getTrigger(ring, latest, freq);
          const win = trig.renderLength(freq);
          const start = t0 - (win >> 1);
          // trigger mark (the wave is aligned to the pane's vertical center)
          ctx.globalAlpha = 0.15;
          ctx.beginPath();
          ctx.moveTo(x0 + cellW / 2 + 0.5, y0);
          ctx.lineTo(x0 + cellW / 2 + 0.5, y0 + cellH);
          ctx.stroke();
          // waveform — a polyline, one point per sample of the window; or,
          // where the window holds more samples than the pane has pixels (a
          // bass note's 40 ms), each pixel column filled from its lowest to
          // its highest sample: the same trace, and no wide stroke over a
          // dense zigzag (which the GPU's raster spends whole frames on —
          // even at two samples a pixel, an FM tone's or the noise's).
          ctx.globalAlpha = 0.9;
          const amp = cellH / 2 - 4;
          const yOf = (i) => {
            const s = ring[(((start + i) % SCOPE_RING) + SCOPE_RING) % SCOPE_RING];
            return midY - Math.max(-1, Math.min(1, s * SCOPE_DISPLAY_GAIN)) * amp;
          };
          const cols = Math.max(1, Math.floor(cellW));
          if (win <= cols) {
            ctx.strokeStyle = _vizColors.fg;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            const sx = cellW / win;
            for (let i = 0; i < win; i++) {
              if (i === 0) ctx.moveTo(x0, yOf(0));
              else ctx.lineTo(x0 + i * sx, yOf(i));
            }
            ctx.stroke();
          } else {
            ctx.fillStyle = _vizColors.fg;
            const per = win / cols, cw = cellW / cols;
            let prev = yOf(0);
            for (let col = 0; col < cols; col++) {
              // From the column before's last sample, so a steep edge joins.
              let lo = prev, hi = prev;
              for (let i = Math.floor(col * per), e = Math.floor((col + 1) * per); i < e; i++) {
                const y = yOf(i);
                if (y < lo) lo = y;
                if (y > hi) hi = y;
                prev = y;
              }
              ctx.fillRect(x0 + col * cw, lo - 0.75, Math.max(cw, 1.5), hi - lo + 1.5);
            }
          }
        }
        // channel name as the score writes it (bottom-right)
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = _vizColors.fg;
        ctx.font = `600 ${_vizColors.label} ui-monospace, monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(cell.label, x0 + cellW - 5, y0 + cellH - 4);
        ctx.restore();
      }
    }

    function vizTick() {
      _vizRaf = requestAnimationFrame(vizTick);
      if (_vizScope) drawScope();
      if (_vizRoll) drawRoll();
    }
    function clearVizCanvas() {
      const c = document.getElementById('vizCanvas');
      if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
      _scopeDrawnKey = null;
    }
    // The piano roll (a pane under the editor) and the oscilloscope (behind the
    // editor text) are independent; one frame loop draws whichever are on.
    function vizChanged() {
      document.getElementById('pianoRollCheck').textContent = _vizRoll ? '✓' : '';
      document.getElementById('scopeCheck').textContent = _vizScope ? '✓' : '';
      if (!_vizRoll && !_vizScope) {
        if (_vizRaf != null) { cancelAnimationFrame(_vizRaf); _vizRaf = null; }
        return;
      }
      rebuildVizNotes(); // cell list shared by both
      sampleVizColors();
      if (_vizRaf == null) _vizRaf = requestAnimationFrame(vizTick);
    }
    function setPianoRoll(on) {
      if (!!on === _vizRoll) return;
      _vizRoll = !!on;
      document.getElementById('rollPane').hidden = !_vizRoll;
      document.getElementById('rollDivider').hidden = !_vizRoll;
      savePref('pianoRoll', _vizRoll ? 'on' : 'off');
      if (_vizRoll) rollFollowCursor(editorView.state);
      vizChanged();
    }
    function setScope(on) {
      if (!!on === _vizScope) return;
      _vizScope = !!on;
      document.getElementById('editorWrap')?.classList.toggle('viz-on', _vizScope);
      document.getElementById('leftCol').classList.toggle('scope-off', !_vizScope);
      savePref('scope', _vizScope ? 'on' : 'off');
      if (_vizScope) resizeVizCanvas();
      else { resetScopeTriggers(); clearVizCanvas(); }
      vizChanged();
    }
    // Source (MMLisp > View): the score's text and line numbers. Hidden, the
    // editor keeps its place (the oscilloscope and the video crop use it) but
    // takes no focus; with the oscilloscope off too, the editor area folds
    // away and the piano roll takes the column (style.css, #leftCol.source-off).
    function setSource(on) {
      _sourceOn = !!on;
      document.getElementById('leftCol').classList.toggle('source-off', !_sourceOn);
      document.getElementById('sourceCheck').textContent = _sourceOn ? '✓' : '';
      savePref('source', _sourceOn ? 'on' : 'off');
      if (!_sourceOn) editorView.contentDOM.blur();
    }
    const toggleSource = () => setSource(!_sourceOn);
    window.toggleSource = toggleSource;
    window.setSource = setSource;
    const togglePianoRoll = () => setPianoRoll(!_vizRoll);
    const toggleScope = () => setScope(!_vizScope);
    window.togglePianoRoll = togglePianoRoll;
    window.toggleScope = toggleScope;
    window.setPianoRoll = setPianoRoll;
    window.setScope = setScope;

    const _vizResizeObs = new ResizeObserver(() => { if (_vizScope) resizeVizCanvas(); });
    _vizResizeObs.observe(document.getElementById('editorWrap'));

    function setSlider(sliderId, valId, value) {
      const sl = document.getElementById(sliderId);
      const vl = document.getElementById(valId);
      if (sl) sl.value = value;
      if (vl) vl.textContent = value;
    }

    function setValueTextById(valId, value) {
      const el = document.getElementById(valId);
      if (el) el.textContent = value;
    }

    function setSliderDisplayValue(slider, value) {
      setValueTextById(slider.id.replace('sl-', 'val-'), value);
    }

    function setDataBoundDisplayValue(slider, value) {
      setValueTextById(slider.dataset.valId, value);
    }

    // ---- slider change handlers ----
    window.onChParam = function(paramName, slider) {
      const val = parseInt(slider.value, 10);
      setSliderDisplayValue(slider, val);

      if (paramName === 'FM_ALG') {
        updateOpRoles(val);
      } else if (paramName === 'FM_FB') {
        drawAlgDiagram(); // feedback loop visibility depends on FB
      }

      const writeState = handleParamWriteByMode(paramName, val, { syncOnCursorDefMiss: true });
      if (writeState.handled) return;
    };

    window.onAmenToggle = function(op, checked) {
      const writeState = handleParamWriteByMode(`FM_AMEN${op}`, checked ? 1 : 0);
      if (!writeState.handled || !writeState.success) return;
      const amenChk = document.getElementById(`chk-amen${op}`);
      if (amenChk) amenChk.checked = checked;
    };

    window.onOpToggle = function(op, checked) {
      setLiveOperatorEnabled(op, checked);
    };

    window.onOpParam = function(slider) {
      const paramName = slider.dataset.param;
      const val = parseInt(slider.value, 10);
      setDataBoundDisplayValue(slider, val);

      const om = slider.id.match(/^sl-op(\d)-/);
      if (om) drawOpEnvelope(+om[1]);

      const writeState = handleParamWriteByMode(paramName, val);
      if (writeState.handled) return;
    };

    // The keys play the score's machine. While no run plays or holds a pause,
    // a param-only player made for another machine is let go (the next key
    // makes one on this one) and the worklet's synth follows the score.
    function keysFollowTarget(ir) {
      if (player?.isPlaying?.() || _paused) return;
      const name = targetProfile(ir?.metadata?.target).name;
      if (player instanceof IRPlayer && player.machine() !== name) player = null;
      if (workletNode) setWorkletMachine(name);
    }

    function initParamOnlyPlayer() {
      if (player) return;
      if (!workletNode) return;
      player = soundingPlayer();
      // The score's machine, so the keys write its chip at its clock.
      const target = _lastGoodIR?.metadata?.target;
      const encodes = target && !notYet(targetProfile(target), 'encode');
      player.loadJSON({ ppqn: 120, tracks: [], ...(encodes ? { metadata: { target } } : {}) });
      player.initVoices();
      syncParamUI();
    }

    initKeyboardControls();
    selectPanelTab(_panelTab);
    initMidi();
    initRecent();
    // A browser that cannot open a folder (iOS, Firefox) gets no Open Folder…;
    // Files in Folder only ever appears with one open (a folder, or an archive
    // through Open…, which any browser can do).
    // Without a save picker (iOS, Firefox) a score keeps no file to write
    // back to: every Save asks where, so Save As… would be the same thing.
    if (typeof window.showSaveFilePicker !== 'function') document.getElementById('saveAsItem').hidden = true;
    if (typeof window.showDirectoryPicker !== 'function') {
      document.getElementById('openFolderItem').hidden = true;
      document.getElementById('openFolderSep').hidden = true;
    }
    initLaunchQueue();
    initFileDrop();

    // Restore the three views (MMLisp > View), each on or off.
    setSource(loadPref('source', 'on') !== 'off');
    setPianoRoll(loadPref('pianoRoll', 'off') === 'on');
    // The tools come back open, not their contents. A phone's would cover the score.
    if (loadPref('abCompare', 'off') === 'on') { _abVisible = true; renderABCompare(); }
    if (!toolMedia.matches) {
      if (loadPref('logicalEditor', 'off') === 'on') openLogicalEditor();
      if (loadPref('tapTempo', 'off') === 'on') openImportTiming();
      editorView.focus();
    }
    setScope(loadPref('scope', 'on') === 'on');
    vizChanged(); // the checks, both off included

    _themeReady = true; // init done — applyColors may now repaint canvases on theme change
    log('Ready.', 'info');
    window.__hideLoading?.(); // reveal the fully-built UI

    // Register the service worker for installability + fast repeat loads. Do it
    // on load so it never competes with the initial render, and swallow errors
    // so an unsupported/insecure context leaves normal operation untouched.
    // This runs after the module's top-level awaits, so on a fast load the
    // 'load' event has already fired — register at once then.
    if ('serviceWorker' in navigator) {
      // Each launch then fetches, through the worker, anything it does not
      // hold yet (src/app/offline-cache.js), and says when the app is ready to
      // run offline.
      const registerSw = () => navigator.serviceWorker.register('./sw.js')
        .then(async () => {
          if (!navigator.serviceWorker.controller) {
            await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }));
          }
          const { cached, missing } = await precacheApp();
          log(missing.length
            ? `Offline: ${cached} files ready, ${missing.length} not reachable (retried next launch): `
              + missing.slice(0, 3).join(', ') + (missing.length > 3 ? ', …' : '')
            : `Offline: ready (${cached} files)`, missing.length ? 'warn' : 'info');
        })
        .catch(() => {});
      if (document.readyState === 'complete') registerSw();
      else window.addEventListener('load', registerSw);
    }
