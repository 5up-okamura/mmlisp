#!/usr/bin/env node
// A rule has one owner: a call that every entry must reach the same way is
// written in one function, and nowhere else in its file. The page's entries
// (a menu, a drag, a key, the AI's bridge) each grew a call of their own with
// options of their own, and what a score did then depended on the road taken
// to it; a new entry that writes the call again fails here.
//
// A rule: the file, the call (a regexp), and the functions that may hold it.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const RULES = [
  {
    file: "live/app.js",
    call: /\bcompileMMLisp\(/g,
    owners: ["compileText"],
    why: "the page compiles through compileText (compileDoc, compileDocFresh; a build through refreshImportsAndCompile)",
  },
  {
    file: "live/app.js",
    call: /\bcompileForMidi\(/g,
    owners: ["compileText"],
    why: "a MIDI reading compiles through compileText's { midi: true }",
  },
  {
    file: "live/app.js",
    call: /\bnew IRPlayer\(writeToWorklet\)/g,
    owners: ["soundingPlayer"],
    why: "a player that is heard is soundingPlayer's (then readyRun): its trigs, holds, look-ahead and machine check",
  },
  {
    file: "live/app.js",
    call: /\b_libraryScorePlayer\b(?!\s*=[^=])/g,
    owners: ["soundingRun", "stopLibraryScorePreview", "toggleLibraryScorePreview"],
    why: "what follows a run as it sounds reads soundingRun(), not the Library's player by name",
  },
  {
    file: "live/app.js",
    call: /(?<!function )\bseDefAtLine\(/g,
    owners: ["playAtCursor", "playFromLineNumber"],
    why: "Play is the song unless its entry names an effect: only the user's Play and a line number's tap read the score for one",
  },
  {
    file: "live/app.js",
    call: /(?<!let )\b_sourceHandle\s*=[^=]/g,
    owners: ["replaceScore", "setSourceContextFromHandle"],
    why: "the editor's score is replaced by replaceScore (its folder, held files, names and run in one order); Save's handle is setSourceContextFromHandle's",
  },
  {
    file: "live/app.js",
    call: /\.swapAtNextBar\(/g,
    owners: ["swapRun"],
    why: "a playing score is swapped by swapRun: the machine's change, the samples first, the last swap asked for, the song or the effect the run plays",
  },
];

// The lines of a function declared at some indent: from its `function name(`
// to the closing brace at that indent.
function spanOf(lines, name) {
  const at = lines.findIndex((l) => new RegExp(`^\\s*(?:async\\s+)?function\\s+${name}\\s*\\(`).test(l));
  if (at < 0) return null;
  const indent = lines[at].match(/^\s*/)[0];
  const end = lines.findIndex((l, i) => i > at && l === `${indent}}`);
  return end < 0 ? null : [at, end];
}

const bad = [];
for (const rule of RULES) {
  const lines = readFileSync(resolve(repo, rule.file), "utf8").split("\n");
  const spans = rule.owners.map((name) => {
    const span = spanOf(lines, name);
    if (!span) bad.push(`${rule.file}: the owner ${name} is not there`);
    return span;
  }).filter(Boolean);
  let inside = 0;
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|import\b)/.test(line)) return; // a comment, the import itself
    const n = [...line.matchAll(rule.call)].length;
    if (!n) return;
    if (spans.some(([a, b]) => i >= a && i <= b)) inside += n;
    else bad.push(`${rule.file}:${i + 1}: ${rule.call.source} outside ${rule.owners.join(" / ")} — ${rule.why}`);
  });
  if (spans.length && !inside) bad.push(`${rule.file}: ${rule.owners.join(" / ")} no longer holds ${rule.call.source}`);
}

if (bad.length) {
  console.error(`check:owners: ${bad.length} problem(s) — a rule written outside its owner:\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
console.log(`check:owners ok (${RULES.length} rules)`);
