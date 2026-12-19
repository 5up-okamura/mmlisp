// The pair transport's host gate: 68k/mmlpairs.c against tools/pairs-model.mjs
// (docs/driver.md §12.3).
//
//   node tools/pairs-gate.mjs [score.mmlisp …] [--frames N]
//
// With no score named it runs c-gate's corpus. A banked score (the MMB's
// MULTIBANK_PCM flag) goes through the banked converter, which has no JS twin
// here: its frames and its view path are held, its pair streams are
// banked:gate's (tests/banked-pairs.c, and the wire recorded in
// tests/banked-pairs.sums).
//
// Both sides take the SAME frames — the sequencer's, rendered by gate_main
// --frames: every write in the sequencer's order, uncapped, as the SGDK host
// takes them — and turn them into what the 68000 would put on the wire: for every grab the destination and the pair bytes, and the PSG
// bytes released. A modelled engine advances its published index by 17 pairs a
// grab in both. The two streams have to be identical byte for byte; a
// disagreement names the score, the grab and the first byte.
//
// The frames themselves are held to the JS reference first: drv-player's own
// write order (FrameRecorder) against gate_main's, byte for byte. c-gate
// compares the two sequencers through the slot, which buckets by port and so
// cannot see the order the converter now depends on (an fm4-6 key edge).
//
// THE HOLD (mmlpairs.h): no score sends a PCM_HOLD yet, so frames written
// here do — every channel kind, CH3 in its special mode, among other writes —
// on the operator image's figures; C and JS have to agree on them over the
// same schedules, late grabs and all, and every run has to leave in one grab
// with its stop a lap of pairs after its key-on.
//
// KEY ORDER: then the converter's FM queue is held to that order where it
// matters — an fm4-6 key-on ($28 is port 0) goes out after every port-1 write
// its channel's sequencer made before it (its F-number, level, patch).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMmb } from "./mmb-build.mjs";
import { generatedTables } from "./c-tables.mjs";
import { FrameRecorder, PairsModel, PCM_HOLD, inTime, pairsCfgForImage } from "./pairs-model.mjs";
import { buildOpsImage } from "./build-engine.mjs";
import { DrvPlayer } from "../../live/src/driver/drv-player.js";
import { engineImage } from "../../live/src/driver/engine-images.js";
import { HEADER_FLAG, headerPcmVoices } from "../../live/src/driver/mmb.js";
import { corpus } from "./c-gate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const c68k = join(here, "..", "68k");
const argv = process.argv.slice(2);
const fIdx = argv.indexOf("--frames");
const FRAMES = fIdx >= 0 ? Number(argv[fIdx + 1]) : 400;
let scores = argv.filter((a, i) => !a.startsWith("--") && !(fIdx >= 0 && i === fIdx + 1));
if (!scores.length) scores = corpus();

const ctab = generatedTables();
const tmp = mkdtempSync(join(tmpdir(), "pairsgate-"));
const gateExe = join(tmp, "gate_main"), pairsExe = join(tmp, "pairs_main"), viewExe = join(tmp, "view_main");
try {
  execFileSync(process.env.CC ?? "cc", ["-std=c99", "-O1", "-Wall", "-Wextra", "-Werror", "-o", gateExe,
    ...ctab.flags, join(c68k, "gate_main.c"), join(c68k, "mmlispseq.c"), ctab.tables], { stdio: "pipe" });
  execFileSync(process.env.CC ?? "cc", ["-std=c99", "-O1", "-Wall", "-Wextra", "-Werror", "-o", pairsExe,
    ...ctab.flags, join(c68k, "pairs_main.c"), join(c68k, "mmlpairs.c"), join(c68k, "mmlispseq.c"), ctab.tables], { stdio: "pipe" });
  execFileSync(process.env.CC ?? "cc", ["-std=c99", "-O1", "-Wall", "-Wextra", "-Werror", "-o", viewExe,
    ...ctab.flags, join(c68k, "view_main.c"), join(c68k, "mmlpairs.c"), join(c68k, "mmlispseq.c"), ctab.tables], { stdio: "pipe" });
} catch (e) {
  console.error(e.stderr?.toString() ?? e.message);
  console.error("FAIL: the C did not compile");
  process.exit(1);
}

/** The converter's configuration for a score: its engine image's (MMB header flags). */
const cfgOf = (mmb) => pairsCfgForImage(engineImage(headerPcmVoices(mmb[6] | (mmb[7] << 8))));
const cArgsOf = (cfg) => [cfg.fifo, cfg.fifoPairs, cfg.pairsPerGrab, cfg.lutPage, cfg.opPort,
  cfg.voices, cfg.idleAfterGen].map(String);

/** The JS side: the same frames, the same modelled engine, the same records. */
function jsStream(cfg, frames, lead = -1, pumps = 2) {
  const m = new PairsModel(cfg);
  const advance = pumps === 1 ? 34 : 17, LATE_BY = 10;
  const out = [];
  let consumer = 0, ngrab = 0;
  // As pairs_main.c grabs: the engine has moved on, the host reads its index
  // and plans past it; every seventh grab the engine moves LATE_BY more between
  // the read and the write, so the in-grab test fails and the pairs go back.
  const grab = (release = m.framesIn) => {
    consumer = (consumer + advance) % cfg.fifoPairs;
    const fresh = 2 * consumer;
    const g = m.plan(fresh, release);
    if (ngrab++ % 7 === 6) consumer = (consumer + LATE_BY) % cfg.fifoPairs;
    const fifoLo = 2 * consumer;
    let bytes = g.bytes;
    if (bytes.length && !inTime(fresh, g.dst, fifoLo)) { m.abort(); bytes = []; out.push(0x4c); }
    out.push(0x47, g.dst & 0xff, g.dst >> 8, bytes.length, ...bytes);
    const psg = m.psgTake(256, release);
    out.push(0x50, psg.length, ...psg);
  };
  if (lead < 0) for (const f of frames) { m.frame(f); for (let g = 0; g < pumps; g++) grab(); }
  else {
    // The SGDK host's schedule (pairs_main.c has the note): queue `lead`
    // frames ahead, then two grabs passing the frame count.
    let i = 0, release = 0;
    for (;;) {
      while (i < frames.length && m.framesIn < release + lead) m.frame(frames[i++]);
      release++;
      for (let g = 0; g < pumps; g++) grab(release);
      if (i >= frames.length && release >= m.framesIn) break;
    }
  }
  for (let g = 0; g < 4096 && m.pending; g++) grab();
  return { bytes: Uint8Array.from(out), model: m };
}

/** fm4-6 key-ons the converter's FM queue sends ahead of a port-1 write the
 * sequencer made for the same channel before them (mmlpairs.c writes_body). */
function keyOrder(cfg, frames) {
  const m = new PairsModel(cfg);
  let keyons = 0, early = 0;
  for (const r of frames) {
    const before = m.q.length;
    m.frame(r);
    const out = m.q.slice(before);
    // The frame's writes in the sequencer's order, $2B aside (it rides the lane).
    const seq = [];
    let i = 1;
    for (let n = r[0]; n > 0; n--) i += [0, 9, 0, 3, 6, 2][r[i]];
    for (; i + 3 <= r.length; i += 3)
      if (r[i] < 2 && !(r[i] === 0 && r[i + 1] === 0x2b)) seq.push({ port: r[i], op: r[i + 1], val: r[i + 2] });
    // Each write's place in the output: the first unclaimed entry of its port
    // with its register and value (a frame's key-ons leave last, so port 0 is
    // not in the sequencer's order).
    const used = new Set();
    const at = seq.map((w) => {
      const j = out.findIndex((e, n) => !used.has(n) && e.port === w.port && e.op === w.op && e.val === w.val);
      used.add(j);
      return j;
    });
    seq.forEach((w, k) => {
      if (w.port !== 0 || w.op !== 0x28 || !(w.val & 0xf0) || (w.val & 7) < 4) return;
      keyons++;
      const ch = (w.val & 7) - 4;
      for (let q = 0; q < k; q++) {
        const x = seq[q];
        if (x.port === 1 && x.op >= 0x30 && (x.op & 3) === ch && at[q] > at[k]) { early++; break; }
      }
    });
  }
  return { keyons, early };
}

function parseFrames(buf) {
  const out = [];
  for (let i = 0; i + 2 <= buf.length;) {
    const n = buf[i] | (buf[i + 1] << 8);
    i += 2;
    out.push(buf.subarray(i, i + n));
    i += n;
  }
  return out;
}

let failed = 0;
const pad = (s, n) => String(s).padEnd(n);
for (const score of scores) {
  const name = basename(score, ".mmlisp");
  const { bytes, sampleBank } = buildMmb(score);
  const cfg = cfgOf(bytes), cArgs = cArgsOf(cfg);
  const mmb = join(tmp, `${name}.mmb`);
  writeFileSync(mmb, bytes);
  const gateArgs = [mmb, String(FRAMES), "--frames"];
  if (sampleBank) { const smp = join(tmp, `${name}.smp`); writeFileSync(smp, sampleBank); gateArgs.push("--samples", smp); }
  let framesBuf;
  try { framesBuf = execFileSync(gateExe, gateArgs, { maxBuffer: 1 << 26 }); }
  catch (e) { console.log(`FAIL  ${pad(name, 24)} gate_main: ${e.stderr?.toString().trim()}`); failed++; continue; }
  const framesFile = join(tmp, `${name}.frames`);
  writeFileSync(framesFile, framesBuf);
  const parsed = parseFrames(framesBuf);
  const rows = [];
  let scoreBad = false;
  // The frames against the JS reference's, in the sequencer's own order.
  {
    const drv = new DrvPlayer();
    drv.loadMMB(bytes, sampleBank);
    const ref = drv.captureSlotLog({ maxFrames: FRAMES, builder: new FrameRecorder() }).slots;
    let bad = -1;
    for (let f = 0; f < Math.max(ref.length, parsed.length) && bad < 0; f++)
      if (!ref[f] || !parsed[f] || Buffer.compare(Buffer.from(ref[f]), Buffer.from(parsed[f])) !== 0) bad = f;
    if (bad >= 0) { scoreBad = true; rows.push(`frames: C and the reference differ at frame ${bad} (${parsed.length} C, ${ref.length} JS)`); }
    else rows.push(`frames ≡ ref`);
  }
  {
    const k = keyOrder(cfg, parsed);
    if (k.early) { scoreBad = true; rows.push(`KEY ORDER: ${k.early} of ${k.keyons} fm4-6 key-ons ahead of their own port-1 writes`); }
    else if (k.keyons) rows.push(`${k.keyons} fm4-6 key-ons in order`);
  }
  // Three schedules: every frame sent as soon as it is queued, and the SGDK
  // host's render-ahead of one and two frames with release by frame count.
  let asap = null;
  const banked = ((bytes[6] | (bytes[7] << 8)) & HEADER_FLAG.MULTIBANK_PCM) !== 0;
  if (banked) rows.push("banked: pairs in banked:gate");
  for (const [lead, pumps] of banked ? [] : [[-1, 2], [1, 2], [2, 2], [1, 1]]) {
    let cOut;
    try { cOut = execFileSync(pairsExe, [framesFile, ...cArgs, String(lead), String(pumps)], { maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }); }
    catch (e) { rows.push(`pairs_main (lead ${lead}): ${e.stderr?.toString().trim()}`); scoreBad = true; continue; }
    const js = jsStream(cfg, parsed, lead, pumps);
    let bad = -1;
    for (let i = 0; i < Math.max(cOut.length, js.bytes.length); i++)
      if (cOut[i] !== js.bytes[i]) { bad = i; break; }
    const m = js.model;
    const tag = lead < 0 ? "asap" : pumps === 1 ? `one grab/frame` : `lead ${lead}`;
    // Rendering ahead must change nothing on the wire: with the same grabs, a
    // frame queued early still leaves on its own frame's grabs.
    if (lead < 0) asap = js.bytes;
    else if (pumps === 2 && Buffer.compare(Buffer.from(asap), Buffer.from(js.bytes)) !== 0) {
      scoreBad = true;
      rows.push(`${tag}: the wire differs from sending as soon as queued — a frame left before its time`);
    }
    if (bad >= 0) {
      scoreBad = true;
      rows.push(`${tag}: C and JS differ at byte ${bad}: C ${cOut[bad]} JS ${js.bytes[bad]} (C ${cOut.length} B, JS ${js.bytes.length} B)`);
    } else rows.push(`${tag} ${cOut.length} B` + (lead < 0 ? ` — ${m.grabs} grabs (${m.late} late), ${m.pairsWritten} pairs, ${m.psg.length} psg left`
      + (m.fault ? `, ${m.fault} FAULTS` : "")
      + (m.overflow ? `, ${m.overflow} OVERFLOW` : "") : ""));
  }
  // THE SGDK HOST'S PATH (mmlp_render, straight from the queue) against the
  // record path, state for state, plain and primed at load.
  for (const prime of [-1, 12]) {
    const smpArgs = sampleBank ? ["--samples", join(tmp, `${name}.smp`)] : [];
    try {
      execFileSync(viewExe, [mmb, String(FRAMES), ...smpArgs, ...(prime >= 0 ? ["--prime", String(prime)] : []), ...cArgs], { stdio: "pipe" });
      rows.push(prime < 0 ? "view ≡ record" : "primed");
    } catch (e) { scoreBad = true; rows.push(`view path: ${(e.stdout ?? "").toString().trim() || e.message}`); }
  }
  if (scoreBad) failed++;
  console.log(`${scoreBad ? "FAIL" : "ok  "}  ${pad(name, 24)} ${rows.join(" · ")}`);
}
if (!argv.some((a) => !a.startsWith("--") && a !== String(FRAMES))) {
  const desc = buildOpsImage().descriptor, cfg = pairsCfgForImage(desc);
  const fm = (port, reg, val) => [port, reg, val];
  const hold = (ch, ops, mul = [0x05, 0x32, 0x02, 0x71]) => [PCM_HOLD, ch, ops, ...mul];
  const rec = (pcm, writes) => Uint8Array.from([pcm.length, ...pcm.flat(), ...writes.flat()]);
  const burst = (port, n) => [0x30, 0x34, 0x38, 0x3c, 0x40, 0x44, 0x48, 0x4c, 0x50, 0x54].map((r, i) => fm(port, r + n, i * 7 + n));
  const frames = [
    rec([], [fm(0, 0x27, 0x40), ...burst(0, 2)]),
    rec([hold(2, 0x69)], [fm(0, 0xad, 0x22), fm(0, 0xa9, 0x69)]),          // CH3, special mode, two voices
    rec([], burst(1, 1)),
    rec([hold(4, 0x21), hold(0, 0x08)], [...burst(0, 0), fm(1, 0xa5, 0x1c), fm(1, 0xa1, 0x80), fm(0, 0x28, 0xf5)]),
    rec([], [fm(0, 0x27, 0x00)]),
    rec([hold(2, 0x12), hold(5, 0x84), hold(1, 0x01)], burst(1, 2)),       // CH3 now in the normal mode
    rec([hold(6, 0x01)], []),                                             // no such channel: a fault, nothing sent
    ...Array.from({ length: 12 }, (_, i) => rec([hold(i % 6, i & 1 ? 0x48 : 0x12)], burst(i % 2, i % 3))),
  ];
  const HOLDS = 6 + 12;
  const file = join(tmp, "hold.frames");
  writeFileSync(file, Buffer.concat(frames.map((r) => Buffer.from([r.length & 255, r.length >> 8, ...r]))));
  const rows = [];
  let bad = false;
  for (const [lead, pumps] of [[-1, 2], [1, 2], [2, 2], [1, 1]]) {
    const tag = lead < 0 ? "asap" : pumps === 1 ? "one grab/frame" : `lead ${lead}`;
    const js = jsStream(cfg, frames, lead, pumps);
    let cOut;
    try { cOut = execFileSync(pairsExe, [file, ...cArgsOf(cfg), String(lead), String(pumps), String(cfg.lapPairs), String(cfg.holdFnum)], { maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }); }
    catch (e) { bad = true; rows.push(`pairs_main (${tag}): ${e.stderr?.toString().trim()}`); continue; }
    const at = Buffer.compare(Buffer.from(cOut), Buffer.from(js.bytes)) === 0 ? -1 : [...js.bytes].findIndex((x, i) => x !== cOut[i]);
    if (at !== -1) { bad = true; rows.push(`${tag}: C and JS differ at byte ${at} (C ${cOut.length} B, JS ${js.bytes.length} B)`); continue; }
    // The runs on the wire: a grab's pairs, a key-on behind the hold's
    // F-number, and the stop's low byte a lap of pairs after it.
    let runs = 0, late = 0;
    for (let i = 0; i < js.bytes.length;) {
      if (js.bytes[i] === 0x4c) { late++; i++; continue; }
      if (js.bytes[i] === 0x50) { i += 2 + js.bytes[i + 1]; continue; }
      const len = js.bytes[i + 3], g = js.bytes.subarray(i + 4, i + 4 + len);
      i += 4 + len;
      for (let k = 2; k < len; k += 2) {
        if (g[k] !== 0x28 || !(g[k + 1] & 0xf0)) continue;
        const lo = g[k - 2] === 0x20 ? k - 4 : k - 2;                     // fm4-6: a PORT pair between
        if (lo < 2 || (g[lo] & 0xfc) !== 0xa0 || g[lo + 1] !== (cfg.holdFnum & 0xff) || g[lo - 1] !== (0x08 | (cfg.holdFnum >> 8))) continue;
        const stop = k + 2 * cfg.lapPairs;
        if (stop + 1 < len && g[stop] === g[lo] && g[stop + 1] === 0 && g[stop - 1] === 0) runs++;
      }
    }
    if (runs !== HOLDS) { bad = true; rows.push(`${tag}: ${runs} of ${HOLDS} holds went whole, the stop a lap after the key-on`); }
    else if (js.model.fault !== 1 || js.model.overflow) { bad = true; rows.push(`${tag}: ${js.model.fault} faults (1 meant), ${js.model.overflow} overflow`); }
    else rows.push(`${tag} ${cOut.length} B, ${runs} runs whole${lead < 0 ? ` (${late} late grabs)` : ""}`);
  }
  if (bad) failed++;
  console.log(`${bad ? "FAIL" : "ok  "}  ${pad("the hold", 24)} ${rows.join(" · ")}`);
}
rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `FAIL: ${failed} of ${scores.length} scores` : `${scores.length} scores: C ≡ JS`);
process.exit(failed ? 1 : 0);
