#!/usr/bin/env node
// What a try sounds, on every machine, headless: one thing asked for — "let
// me hear this" — reached by four roads (a Library row's ▶, the keys with the
// row highlighted, the keys with the cursor in a def, the algorithm diagram's
// tap there), for every kind of thing (a voice, a sample, a wave, a macro, a
// snippet, a built-in name), on every machine's sound (chips' registers, the
// GM output's events).
//
// For each machine it builds one score, then takes a few rows of each kind
// and tries the Library's roads; then, in the scores that define a voice or
// a wave, the cursor's. A cell is one of:
//
//   sound   the worklet got chip writes (the GM output its MIDI events);
//   said    nothing sounded and the Library's note says why;
//   SILENT  nothing sounded and nothing was said;
//   ERROR   the page threw.
//
// ERROR and SILENT fail the run: a road that leaves the thing out.
// Not covered: a def-pcm under the cursor (its file needs a folder granted),
// the MMLispDRV backend.
//
//   cd live && npm run smoke:audition            every machine
//   cd live && npm run smoke:audition -- midi    one machine's name

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png",
  ".webmanifest": "application/manifest+json", ".mmlisp": "text/plain", ".wav": "audio/wav",
};
const SCORES = {
  md: "examples/daisy-bell.mmlisp",
  pc88: "tools/tests/pc88/fm.mmlisp", x68k: "tools/tests/x68k/fm.mmlisp", msx: "tools/tests/msx/psg.mmlisp",
  pce: "tools/tests/pce/wave.mmlisp", fc: "tools/tests/fc/apu.mmlisp", gb: "tools/tests/gb/apu.mmlisp",
  midi: "tools/tests/midi/channels.mmlisp",
};
// The scores whose defs the cursor's roads are tried on.
const CURSOR = {
  md: ["examples/daisy-bell.mmlisp"], pc88: ["tools/tests/pc88/fm.mmlisp"], x68k: ["tools/tests/x68k/fm.mmlisp"],
  msx: ["tools/tests/msx/scc.mmlisp", "tools/tests/msx/fm-pac.mmlisp"], pce: ["tools/tests/pce/wave.mmlisp"],
  fc: ["tools/tests/fc/n163.mmlisp", "tools/tests/fc/vrc7.mmlisp"], gb: ["tools/tests/gb/wave.mmlisp"],
};
// The Library's search, to bring rows of every kind up; a kind's first rows
// under each are tried.
const QUERIES = ["piano", "kick", "bass", "env", "saw", "echo"];
const PER_KIND = 2;
const only = process.argv.slice(2);

const server = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(root, url));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const cells = []; // { machine, kind, row, road, result, detail }
const browser = await chromium.launch({ executablePath: CHROME, args: ["--autoplay-policy=no-user-gesture-required"] });
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.addInitScript(() => {
    window.__sound = 0;
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (m, ...rest) {
      // A chip's register writes (one, a batch, a stream), a sample's events
      // in the worklet's mix, or the GM output's MIDI events.
      if (m && typeof m === "object" && /^(write|writes|stream|midi|pcm-ev|pcm8)$/.test(String(m.type))) window.__sound++;
      return post.call(this, m, ...rest);
    };
    // A sample auditioned beside the song is a buffer played on the context.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { window.__sound++; return start.apply(this, a); };
  });
  const page = await context.newPage();
  let thrown = [];
  page.on("pageerror", (e) => thrown.push(e.message));
  await page.goto(`${base}/live/`);
  await page.waitForFunction(() => typeof window.releaseHoldsAction === "function", null, { timeout: 30000 });
  await page.waitForTimeout(500);
  const closeDialogs = () => page.evaluate(() => {
    for (const m of document.querySelectorAll(".modal-overlay")) if (!m.hidden && m.id) window.closeInfoModal(m.id);
  });
  // The Library's list where a click reaches it (its panel may be shut).
  const shown = () => page.evaluate(() => {
    const el = document.getElementById("libSearch"), r = el.getBoundingClientRect();
    return el.offsetParent != null && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  const sound = () => page.evaluate(() => window.__sound);
  const note = () => page.evaluate(() => document.getElementById("libNote")?.textContent ?? "");
  const logLen = () => page.locator("#log > div").count();
  const logErrs = (n) => page.evaluate((n) =>
    [...document.querySelectorAll("#log > div")].slice(n).filter((d) => d.classList.contains("err")).map((d) => d.textContent), n);
  // What one try came to.
  const outcome = async (s0, n0, said0) => {
    const heard = (await sound()) - s0;
    const errs = [...thrown, ...(await logErrs(n0))];
    thrown = [];
    const said = await note();
    if (errs.length) return { result: "ERROR", detail: errs[0] };
    if (heard > 0) return { result: "sound", detail: "" };
    // The log says it too: a MIDI machine's example with no output chosen.
    const warned = await page.evaluate((n) =>
      [...document.querySelectorAll("#log > div")].slice(n).filter((d) => d.classList.contains("warn")).map((d) => d.textContent), n0);
    if (warned.length) return { result: "said", detail: warned[0] };
    return said && said !== said0 && !/^▶|c4 on|Space stops/.test(said) ? { result: "said", detail: said } : { result: "SILENT", detail: said };
  };

  for (const [machine, path] of Object.entries(SCORES)) {
    if (only.length && !only.includes(machine)) continue;
    await page.evaluate(() => window.onStop?.());
    await closeDialogs();
    await page.click(".cm-content");
    await page.keyboard.press("Meta+A");
    await page.keyboard.insertText(await readFile(join(root, path), "utf8"));
    await page.evaluate(() => window.buildAction());
    await page.waitForTimeout(400);
    if (machine === "midi") {
      await page.evaluate(() => window.selectMidiOut("mmlisp:gm"));
      await page.waitForFunction(() => /ready in/.test(document.getElementById("log").innerText), null, { timeout: 40000 }).catch(() => {});
    }
    // The Library showing, on every source (a row's click may leave it).
    const library = async () => {
      if (await shown()) return;
      await page.evaluate(() => window.openLibrary());
      await page.waitForTimeout(600);
    };
    await library();
    await page.waitForTimeout(600);
    await page.click('[data-source="all"]');
    const tried = new Map(); // kind → rows tried
    for (const q of QUERIES) {
      await library();
      await page.fill("#libSearch", q);
      await page.waitForTimeout(700);
      const rows = await page.evaluate(() => [...document.querySelectorAll(".lib-row")].map((r, i) => ({
        i, name: r.querySelector(".lib-name")?.textContent ?? "",
        kind: (r.querySelector(".lib-kind")?.textContent ?? "").split(" · ").filter((p) => !/^(no |not )/.test(p)).slice(0, 2)
          .map((p, i) => (i === 0 || /^(Built-in|Channels)$/.test(p) ? p : "preset")).join(" · "),
        mark: /(?:^| · )(no |not )/.test(r.querySelector(".lib-kind")?.textContent ?? ""),
        play: !!r.querySelector(".lib-mini"),
      })));
      for (const row of rows) {
        if (!row.play || row.mark) continue; // no ▶, or marked as not this machine's
        if (/^lesson/.test(row.kind)) continue;   // its ▶ opens the lesson's score in the editor
        const n = tried.get(row.kind) ?? 0;
        if (n >= PER_KIND) continue;
        tried.set(row.kind, n + 1);
        await library();
        const nth = (sel) => page.evaluate(([i, sel]) => document.querySelectorAll(".lib-row")[i]?.querySelector(sel)?.click(), [row.i, sel]);
        // The row's ▶.
        let s0 = await sound(), n0 = await logLen(), said0 = await note();
        await nth(".lib-mini");
        await page.waitForTimeout(1300);
        cells.push({ machine, kind: row.kind, row: row.name, road: "▶", ...(await outcome(s0, n0, said0)) });
        await page.evaluate(() => window.onStop?.());
        await page.waitForTimeout(250);
        // The keys, the row highlighted — where the keys' dock shows for it.
        await library();
        await nth(".lib-name");
        await page.waitForTimeout(250);
        const dock = await page.evaluate(() => !document.getElementById("keyboardDock")?.hidden);
        if (dock) {
          await page.evaluate(() => document.activeElement?.blur());
          s0 = await sound(); n0 = await logLen(); said0 = await note();
          await page.keyboard.down("KeyA");
          await page.waitForTimeout(350);
          await page.keyboard.up("KeyA");
          await page.waitForTimeout(250);
          const got = await outcome(s0, n0, said0);
          cells.push({ machine, kind: row.kind, row: row.name, road: "keys", ...(got.result === "said" ? { result: "SILENT", detail: got.detail } : got) });
        }
      }
    }
    // The cursor in a def: the keys, and the algorithm diagram's tap where it shows.
    await library();
    await page.evaluate(() => window.selectPanelTab("params")); // the panel on Params, where the diagram is
    for (const path of CURSOR[machine] ?? []) {
      const text = await readFile(join(root, path), "utf8");
      const lines = text.split("\n");
      await page.evaluate(() => window.onStop?.());
      await page.click(".cm-content");
      await page.keyboard.press("Meta+A");
      await page.keyboard.insertText(text);
      await page.evaluate(() => window.buildAction());
      await page.waitForTimeout(400);
      for (const head of ["def-fm", "def-wave"]) {
        const at = lines.findIndex((l) => l.startsWith(`(${head} `));
        if (at < 0) continue;
        const row = lines[at].split(/\s+/)[1];
        await page.click(".cm-content");
        await page.keyboard.press("Meta+ArrowUp");
        for (let i = 0; i < at; i++) await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Home");
        for (let i = 0; i < head.length + 3; i++) await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(400);
        await page.evaluate(() => document.activeElement?.blur());
        let s0 = await sound(), n0 = await logLen(), said0 = await note();
        await page.keyboard.down("KeyA");
        await page.waitForTimeout(350);
        await page.keyboard.up("KeyA");
        await page.waitForTimeout(250);
        cells.push({ machine, kind: head, row, road: "cursor keys", ...(await outcome(s0, n0, said0)) });
        if (await page.evaluate(() => document.getElementById("algDiagram")?.offsetParent != null)) {
          s0 = await sound(); n0 = await logLen(); said0 = await note();
          await page.click("#algDiagram");
          await page.waitForTimeout(700);
          cells.push({ machine, kind: head, row, road: "diagram", ...(await outcome(s0, n0, said0)) });
        }
      }
    }
    await page.evaluate(() => window.onStop?.());
    const mine = cells.filter((c) => c.machine === machine);
    console.log(`${machine.padEnd(5)} ${mine.length} tries: ` +
      ["sound", "said", "SILENT", "ERROR"].map((r) => `${mine.filter((c) => c.result === r).length} ${r}`).join(", "));
  }
} finally {
  await browser.close();
  server.close();
}

const bad = cells.filter((c) => c.result === "SILENT" || c.result === "ERROR");
for (const c of bad) console.log(`  ${c.result.padEnd(6)} ${c.machine.padEnd(5)} ${c.road.padEnd(11)} ${c.kind.padEnd(28)} ${c.row.padEnd(22)} ${c.detail.slice(0, 110)}`);
const said = new Map();
for (const c of cells.filter((c) => c.result === "said")) said.set(`${c.machine} ${c.kind}: ${c.detail.replace(c.row, "…").slice(0, 90)}`, 1);
if (said.size) console.log("\nsaid, not sounded:\n" + [...said.keys()].map((s) => "  " + s).join("\n"));
const errors = cells.filter((c) => c.result === "ERROR").length;
console.log(`\nsmoke:audition: ${cells.length} tries, ${errors} error(s), ${bad.length - errors} silent`);
process.exit(bad.length ? 1 : 0);
