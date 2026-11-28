// The app's own words that stop the user to ask — the dialogs — and the
// Guide's Try box (lessons.js statusText), in English, keyed for the
// language packs (i18n.js uiText, tools/scripts/i18n-sync.mjs).
// `{name}` marks where a value goes; a translation keeps every mark.
export const UI_TEXTS = {
  "replace-file": "{name} has unsaved edits. Replace it with {next}?",
  "replace-new": "{name} has unsaved edits. Replace it with a new score?",
  "replace-shared": "{name} has unsaved edits. Replace it with the shared score?",
  "clear-progress": "Clear every lesson step you have done?",
  "lesson-fresh": "Checked as you type.",
  "lesson-fresh-done": "✓ Done before. Checked as you type.",
  "lesson-notyet": "Not yet.",
  "lesson-notyet-why": "Not yet — {why}.",
  "lesson-correct": "✓ Correct! On to Next.",
  "lesson-answer": "This is one answer. Start Over to try it yourself.",
  "lesson-why-error": "the score has an error: {error}",
  "lesson-why-notes": "{n} notes so far; it needs {min}",
  "lesson-why-tracks": "{n} tracks play; it needs {min}",
  "lesson-why-lengths": "the tracks' lengths in bars: {list}",
  "lesson-why-vels": "every note is struck at {vels}",
  "lesson-why-tempo": "the tempo is {bpm}; it needs {min} or more",
};
