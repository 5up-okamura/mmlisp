#!/usr/bin/env node
// A tracker module (.fur, .dmf) as Furnace plays it against our import of it,
// register by register: each chip's registers one side writes and the other
// never does — a part of the music the import leaves out (an AY's envelope,
// an OPLL's user voice, a DMC's samples) shows as a register Furnace writes
// and ours never does. Not a gate: it needs Furnace (FURNACE, else the macOS
// app) and the modules are the user's. Writes alike but with other values (a
// slide's speed, a vibrato) do not show here; compare the chips' pitches for
// those.
//   node tools/scripts/ab-furnace.mjs <file-or-dir>… [--json out.json]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
const R = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FURNACE = process.env.FURNACE ?? "/Applications/Furnace/Furnace.app/Contents/MacOS/Furnace";
const { parseFur } = await import(join(R, "live/src/import/import-fur.js"));
const { parseDmf } = await import(join(R, "live/src/import/import-dmf.js"));
const { analyzeTracker, defaultTrackerOptions, trackerToMmlisp } = await import(join(R, "live/src/import/import-tracker.js"));
const { compileMMLisp } = await import(join(R, "live/src/lang/mmlisp2ir.js"));
const { IRPlayer } = await import(join(R, "live/src/player/ir-player.js"));
const { renderVgm } = await import(join(R, "live/src/export/export-vgm.js"));
const { readImportSources } = await import(join(R, "drv/tools/mmb-build.mjs"));

// A VGM's writes by chip: { chip: Map(register → count) }.
const CHIPS = { 0x50: "sn76489", 0x51: "ym2413", 0x52: "ym2612:0", 0x53: "ym2612:1", 0x54: "ym2151", 0x55: "ym2203", 0x56: "ym2608:0", 0x57: "ym2608:1",
  0x58: "ym2610:0", 0x59: "ym2610:1", 0x5a: "ym3812", 0x5e: "ymf262:0", 0x5f: "ymf262:1", 0xa0: "ay8910", 0xb3: "gb", 0xb4: "nes", 0xb9: "huc6280", 0xd2: "scc" };
export function vgmRegs(buf) {
  let b = Buffer.from(buf); if (b[0] === 0x1f) b = gunzipSync(b);
  const u32 = (o) => b.readUInt32LE(o);
  let p = u32(0x34) ? 0x34 + u32(0x34) : 0x40, latch = 0;
  const out = {};
  const hit = (chip, reg) => { const m = (out[chip] ??= new Map()); m.set(reg, (m.get(reg) ?? 0) + 1); };
  while (p < b.length) {
    const c = b[p];
    if (c === 0x66) break;
    if (c === 0x50) { const d = b[p + 1]; if (d & 0x80) latch = (d >> 4) & 7; hit("sn76489", latch); p += 2; continue; } // ch*2 + (1 = volume)
    if (c === 0xd2) { hit("scc", `${b[p + 1]}:${b[p + 2] >> (b[p + 1] === 0 ? 5 : 0)}`); p += 4; continue; }
    if (CHIPS[c]) { hit(CHIPS[c], c === 0xa0 ? b[p + 1] & 0x7f : b[p + 1]); p += 3; continue; }
    if (c === 0x61) p += 3; else if (c === 0x62 || c === 0x63 || (c >= 0x70 && c <= 0x8f)) p++;
    else if (c === 0x67) p += 7 + u32(p + 3); else if (c === 0x4f) p += 2; else if (c >= 0x30 && c <= 0x3f) p += 2;
    else if ((c >= 0x40 && c <= 0x4e) || (c >= 0x51 && c <= 0x5f) || (c >= 0xa0 && c <= 0xbf)) p += 3;
    else if (c >= 0xc0 && c <= 0xdf) p += 4; else if (c >= 0xe0) p += 5; else if (c >= 0x90 && c <= 0x95) p += [5, 5, 6, 11, 2, 5][c - 0x90]; else p++;
  }
  return out;
}
const hex = (r) => (typeof r === "number" ? r.toString(16).padStart(2, "0") : r);
const only = (a, b) => [...(a ?? new Map()).keys()].filter((r) => !(b ?? new Map()).has(r)).sort((x, y) => (x > y ? 1 : -1));

export async function compare(file, tmp) {
  const row = { file: basename(file) };
  let t;
  try { t = await (/\.dmf$/i.test(file) ? parseDmf : parseFur)(new Uint8Array(readFileSync(file))); } catch (e) { return { ...row, skip: `not read: ${e.message}` }; }
  row.system = t.system;
  let res, a;
  try { a = analyzeTracker(t); res = trackerToMmlisp(t, defaultTrackerOptions(a), a); row.target = a.target; } catch (e) { return { ...row, skip: `not converted: ${e.message}` }; }
  row.warnings = res.warnings;
  const fake = join(R, "tools/tests/_ab.mmlisp");
  let ours;
  try {
    const { ir, diagnostics } = compileMMLisp(res.source, fake, { imports: readImportSources(fake, res.source) });
    const errs = diagnostics.filter((d) => d.severity === "error");
    if (errs.length) return { ...row, skip: `does not compile: ${errs[0].code} ${errs[0].message}` };
    ours = vgmRegs(renderVgm(new IRPlayer(() => {}).loadJSON(ir), { title: "t" }).bytes);
  } catch (e) { return { ...row, skip: `not rendered: ${e.message}` }; }
  const ref = join(tmp, "ref.vgm");
  rmSync(ref, { force: true });
  try { execFileSync(FURNACE, ["-loglevel", "error", "-loops", "0", "-vgmout", ref, file], { stdio: "ignore", timeout: 90000, cwd: tmp }); } catch (e) { if (!existsSync(ref)) return { ...row, skip: "Furnace wrote no VGM" }; }
  const theirs = vgmRegs(readFileSync(ref));
  row.chips = {};
  for (const chip of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
    const f = only(theirs[chip], ours[chip]), o = only(ours[chip], theirs[chip]);
    row.chips[chip] = { furnaceOnly: f.map(hex), oursOnly: o.map(hex), furnace: theirs[chip] ? [...theirs[chip].values()].reduce((x, y) => x + y, 0) : 0, ours: ours[chip] ? [...ours[chip].values()].reduce((x, y) => x + y, 0) : 0 };
  }
  return row;
}

if (process.argv[1]?.endsWith("ab-furnace.mjs")) {
  const args = process.argv.slice(2), jsonAt = args.indexOf("--json");
  const json = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
  const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((f) => walk(join(p, f))) : /\.(fur|dmf)$/i.test(p) ? [p] : []);
  const tmp = join(tmpdir(), "ab-furnace-" + process.pid); mkdirSync(tmp, { recursive: true });
  const rows = [];
  for (const f of args.flatMap(walk)) {
    const r = await compare(f, tmp); rows.push(r);
    if (r.skip) { console.log(`${r.file.padEnd(38)} ${r.system ?? ""} — ${r.skip}`); continue; }
    const parts = Object.entries(r.chips).map(([chip, c]) => `${chip} F${c.furnace}/O${c.ours}` + (c.furnaceOnly.length ? ` furnace-only[${c.furnaceOnly.join(" ")}]` : "") + (c.oursOnly.length ? ` ours-only[${c.oursOnly.join(" ")}]` : ""));
    console.log(`${r.file.padEnd(38)} ${r.system}→${r.target}  ${parts.join("  ")}`);
  }
  if (json) writeFileSync(json, JSON.stringify(rows, null, 1));
  rmSync(tmp, { recursive: true, force: true });
}
