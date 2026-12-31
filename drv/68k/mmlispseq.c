/* MMLispDRV sequencer — 68000 half of the split (docs/driver.md §4).
 *
 * Ported from live/src/driver/drv-player.js, which is the normative spec: the gate
 * (tools/c-gate.mjs) diffs the two slot streams at zero tolerance. Comments
 * here explain *why* a rule exists; the JS carries the same reasoning.
 */
#include "mmlispseq.h"

/* THE WRITE PATH IS INLINED. m68k-gcc passes every argument on the stack and
 * saves registers per call; for a function as small as ym() that was most of
 * the cost of a register write (~150 of ~350 cycles, measured). The 68000 has
 * no cache to overflow, so the small hot helpers are forced inline. */
#if defined(__GNUC__)
#define MML_HOT static inline __attribute__((always_inline))
#else
#define MML_HOT static inline
#endif

/* No libc. `memset`/`memcpy` would be the only calls, and reaching for them
 * costs more than they are worth here: SGDK's <string.h> is not standalone-
 * includable (it types its prototypes with SGDK's own u16/s8 and assumes
 * <types.h> came first), and its memcpy has a different signature from the
 * standard one, so a local declaration would clash. Two loops keep this file
 * exactly as freestanding as its header comment claims. */
static void mml_zero(void *dst, uint32_t n) {
  uint8_t *p = (uint8_t *)dst;
  while (n--) *p++ = 0;
}
static void mml_copy(uint8_t *dst, const uint8_t *src, uint16_t n) {
  while (n--) *dst++ = *src++;
}

#define MAGIC0 0x4d
#define MAGIC1 0x4d
#define MAGIC2 0x42
#define MAGIC3 0x30
#define SEC_TRACK_TABLE 0x0001
#define SEC_EVENT_STREAM 0x0002
#define SEC_VAL_TABLE 0x0005
#define SEC_VOICE_TABLE 0x0006
#define SEC_MACRO_TABLE 0x0007
#define SEC_SE_TABLE 0x0008
#define SEC_CURVE_TABLE 0x0009
#define TRACK_FLAG_IS_CSM 0x02
#define TRACK_FLAG_IS_SE 0x08

/* PCM command opcodes (driver.md §6.3; slot-builder.js is the definition). */
#define PCM_START 1
#define PCM_VOL 3
#define PCM_RETARGET 4
#define PCM_MASTER 5
#define PCM_START_BANKED 6

/* Channel ids beyond the 10 register channels (mmb.md §6.1). */
#define CH_PCM1 20
#define CH_PCM3 22

#define DUR_HOLD 0x00
#define DUR_EXT 0xff
#define VOL_UNITY 31
/* Every channel holds vel in eighths of a step (driver.md §7.1, mmlispseq.h
 * MML_VEL_FINE): the stream carries eighths, a host write whole steps, and
 * the level tables are indexed by it. */
#define VEL_FINE MML_VEL_FINE
#define VEL_MAX MML_VEL_MAX

/* Opcodes (opcodes.md) */
enum {
  OP_END_OF_TRACK = 0x00,
  OP_NOTE_ON = 0x10,
  OP_REST = 0x11,
  OP_TIE = 0x12,
  OP_NOTE_ON_EX = 0x13,
  OP_VOICE_SET = 0x14,
  OP_LOOP_BEGIN = 0x40,
  OP_LOOP_END = 0x41,
  OP_TRIG = 0x42,
  OP_JUMP = 0x43,
  OP_CALL = 0x44,
  OP_RET = 0x45,
  OP_LOOP_BREAK = 0x46,
  OP_PARAM_SET = 0x60,
  OP_PARAM_SWEEP = 0x61,
  OP_PARAM_ADD = 0x62,
  OP_PARAM_MUL = 0x63,
  OP_PARAM_FROM_VAL = 0x64,
  OP_PARAM_SWEEP_STOP = 0x65,
  OP_TEMPO_SET = 0x80,
  OP_TEMPO_SWEEP = 0x81,
  OP_CSM_ON = 0xa0,
  OP_CSM_OFF = 0xa1,
  OP_CSM_RATE = 0xa2,
  OP_FM3_MODE = 0xa3,
  OP_FM3_OP_PITCH = 0xa4,
  OP_PCM_NOTE_ON = 0xc0,
  OP_PCM_NOTE_OFF = 0xc1,
  OP_PCM_NOTE_CUT = 0xc2,
  OP_MACRO_SET = 0xe0,
  OP_PARAM_ADD_VAL = 0xe1,
  OP_PARAM_MUL_VAL = 0xe2,
  OP_MACRO_CLEAR = 0xe3
};

/* Target ids (opcodes.md §7) */
enum {
  T_NOTE_PITCH = 0x01,
  T_TEMPO_SCALE = 0x03,
  T_VOL = 0x04,
  T_MASTER = 0x05,
  T_VEL = 0x06,
  T_NOTE_SEMI = 0x07,
  T_KEYON = 0x08,
  T_GATE = 0x09,
  T_SNAP = 0x0a,
  T_FM_FB = 0x10,
  T_FM_TL1 = 0x11,
  T_FM_ALG = 0x15,
  T_FM_AR1 = 0x16,
  T_FM_DR1 = 0x1a,
  T_FM_SR1 = 0x1e,
  T_FM_RR1 = 0x22,
  T_FM_SL1 = 0x26,
  T_FM_KS1 = 0x2a,
  T_FM_ML1 = 0x2e,
  T_FM_DT1 = 0x32,
  T_FM_SSG1 = 0x36,
  T_FM_AMEN1 = 0x3a,
  T_FM_AMEN4 = 0x3d,
  T_FM_AMS = 0x3e,
  T_FM_FMS = 0x3f,
  T_PAN = 0x40,
  T_LFO_RATE = 0x41,
  T_LFO_SYNC = 0x4d,
  T_NOISE_RATE = 0x4e, /* tone 3's period, 1-1023: the noise's in white3 / periodic3 */
  T_NOISE_MODE = 0x42,
  T_LOOP_START = 0x43,
  T_LOOP_END = 0x44,
  T_LOOP_LEN = 0x45,
  T_RANGE_START = 0x46,
  T_RANGE_END = 0x47,
  T_RANGE_LEN = 0x48,
  T_FM_VEL1 = 0x49, /* FM_VEL1-FM_VEL4: velocity sensitivity, -128 = the role's */
  T_VAL0 = 0x50, /* VAL0-VAL15: the value slots as write targets */
  T_VAL15 = 0x5f
};
#define T_IS_VAL(t) ((t) >= T_VAL0 && (t) <= T_VAL15)

/* The bank entry's flags (mmb.md §10): which points the def set. */
enum { SF_RANGE = 1, SF_LOOP_START = 2, SF_LOOP_END = 4 };

/* The six PCM points: a note's loop (:loop-*) and its range (:pcm-*). */
static int target_point(int target) {
  return target >= T_LOOP_START && target <= T_RANGE_LEN;
}

/* The i16 targets (mmb.md §7.4), mirroring WIDE_TARGET_IDS in
 * live/src/driver/mmb.js: cents, the reserved tempo scale, the snap mask, and the
 * PCM points (byte offsets into a blob, up to the bank's 32 KB window). */
static int target_wide(int target) {
  return target == T_NOTE_PITCH || target == T_TEMPO_SCALE || target == T_SNAP ||
         target_point(target) || T_IS_VAL(target) || target == T_NOISE_RATE;
}

MML_HOT uint16_t rd16(const uint8_t *b, uint32_t o) {
  return (uint16_t)(b[o] | (b[o + 1] << 8));
}
static uint32_t rd32(const uint8_t *b, uint32_t o) {
  return (uint32_t)b[o] | ((uint32_t)b[o + 1] << 8) | ((uint32_t)b[o + 2] << 16) |
         ((uint32_t)b[o + 3] << 24);
}

MML_HOT int clampi(int v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : v; }

/* ── 68000 arithmetic ──────────────────────────────────────────────────────
 * `int` is 32 bits under m68k-gcc and the 68000 has no 32-bit multiply or
 * divide, so `a * b`, `a / b` and `a % b` on ints are calls into libgcc
 * (__mulsi3, __divsi3, __modsi3: hundreds of cycles each). Measured in the
 * SGDK build, a key edge cost ~1,400 cycles for its `ch % 3`. The values here
 * fit the 68000's own 16-bit forms, which truncate toward zero exactly as C
 * does, so these change nothing but the time. */
static const uint8_t MML_MOD3[32] = {0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0,
                                     1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1};
MML_HOT uint8_t mod3(int ch) { return (unsigned)ch < 32 ? MML_MOD3[ch] : ch % 3; }
/* a * b for operands that fit 16 bits (muls.w / mulu.w). In asm, like the
 * divide: written in C, GCC widened the operands and called __mulsi3 anyway
 * for most of these (the ease-in curve, every sweep step, a gated note's
 * length, a scaled macro sample); only where it could see the range itself
 * (255 - t, squared) did it pick mulu.w on its own. */
MML_HOT int32_t mml_muls(int16_t a, int16_t b) {
#if defined(__m68k__)
  int32_t r = a;
  __asm__("muls.w %1,%0" : "+d"(r) : "dmi"(b) : "cc");
  return r;
#else
  return (int32_t)a * (int32_t)b;
#endif
}
MML_HOT uint32_t mml_mulu(uint16_t a, uint16_t b) {
#if defined(__m68k__)
  uint32_t r = a;
  __asm__("mulu.w %1,%0" : "+d"(r) : "dmi"(b) : "cc");
  return r;
#else
  return (uint32_t)a * (uint32_t)b;
#endif
}
/* n / d for a quotient that fits 16 bits (divs.w). */
MML_HOT int16_t mml_divs(int32_t n, int16_t d) {
#if defined(__m68k__)
  __asm__("divs.w %1,%0" : "+d"(n) : "dmi"(d) : "cc");
  return (int16_t)n;
#else
  return (int16_t)(n / d);
#endif
}

/* ── Write paths ───────────────────────────────────────────────────────────
 * Everything the sequencer emits lands in the slot queue. $2A is the exception:
 * the engine writes the DAC (driver.md §14). It still updates the shadow — an
 * unwritten shadow entry would let a later write of 0 be suppressed — but it
 * never crosses the bus. $2B does: the sequencer claims fm6 for PCM.
 */
/* The queue indices wrap with a mask, so its size is a power of two. */
typedef char mml_write_queue_is_pow2[(MML_WRITE_QUEUE & (MML_WRITE_QUEUE - 1)) == 0 ? 1 : -1];
MML_HOT void q_push(MMLSeq *s, uint8_t port, uint8_t addr, uint8_t data) {
  if (port == 0 && addr == 0x2a) return;
  uint16_t next = (uint16_t)((s->q_head + 1) & (MML_WRITE_QUEUE - 1));
  if (next == s->q_tail) return; /* queue full: cannot happen on real scores */
  s->q[s->q_head].port = port;
  s->q[s->q_head].addr = addr;
  s->q[s->q_head].data = data;
  s->q_head = next;
}

/* A displaced part plays on into a ghost of its channel (ghost_swap): while
 * it does, a write addressed to that channel is dropped — the chip and its
 * shadow are the effect's. The song-wide registers ($22-$2B) and the other
 * channels' are not the ghost's, and go out.
 * The channel a YM write addresses (0-5), or -1 for a song-wide register:
 * $30-$B6 carry it in their low two bits and the port; $A8-$AE are CH3's
 * operator F-numbers. drv-player.js ymWriteCh / keyWriteCh. */
MML_HOT int ym_write_ch(uint8_t port, uint8_t addr) {
  if (addr < 0x30) return -1;
  if (port == 0 && addr >= 0xa8 && addr <= 0xae) return 2;
  uint8_t c = addr & 3;
  return c == 3 ? -1 : port * 3 + c;
}
MML_HOT int key_write_ch(uint8_t data) {
  uint8_t c = data & 3;
  return c == 3 ? -1 : ((data >> 2) & 1) * 3 + c;
}
MML_HOT int ghost_muted(const MMLSeq *s, uint8_t port, uint8_t addr) {
  return s->ghost_on && ym_write_ch(port, addr) == s->ghost_on - 1;
}

/* YM parameter write, change-only through the shadow. */
MML_HOT void ym(MMLSeq *s, uint8_t port, uint8_t addr, uint8_t data) {
  if (ghost_muted(s, port, addr)) return;
  if (s->shadow_set[port][addr] && s->shadow[port][addr] == data) return;
  s->shadow_set[port][addr] = 1;
  s->shadow[port][addr] = data;
  q_push(s, port, addr, data);
}

/* YM write that always emits but keeps the shadow current. For the F-number
 * pair $A4-A6/$A0-A2: the high byte latches into a register the chip shares
 * across a port's three channels and the low byte commits {latch, low} to one
 * of them, so suppressing the high byte would let another channel's
 * intervening write pick the wrong octave (driver.md §8). */
MML_HOT void ym_always(MMLSeq *s, uint8_t port, uint8_t addr, uint8_t data) {
  if (ghost_muted(s, port, addr)) return;
  s->shadow_set[port][addr] = 1;
  s->shadow[port][addr] = data;
  q_push(s, port, addr, data);
}

/* $28 is a key EDGE, not state. */
MML_HOT void ym_key(MMLSeq *s, uint8_t data) {
  if (s->ghost_on && key_write_ch(data) == s->ghost_on - 1) return;
  q_push(s, 0, 0x28, data);
}

/* The SN76489 has no readable state; its bytes always go out. A data byte
 * belongs to the channel its latch byte named. */
MML_HOT void psg_byte(MMLSeq *s, uint8_t byte) {
  if (byte & 0x80) s->psg_latch = (uint8_t)(7 + ((byte >> 5) & 3));
  if (s->ghost_on && s->psg_latch == s->ghost_on) return;
  q_push(s, 2, 0, byte);
}

/* ── PCM command emission (driver.md §6.3) ─────────────────────────────────
 * Every field is resolved HERE: the engine receives register-ready values and
 * does no per-note arithmetic at all. Commands are appended to the frame's PCM
 * run in order; unlike register writes they are never capped, because a
 * deferred PCM_START would mean a note that simply did not play.
 */
static void pcm_emit(MMLSeq *s, const uint8_t *bytes, uint16_t n) {
  /* A displaced part's voice is its ghost (ghost_swap): its commands are
   * dropped, as its channel's register writes are (ghost_muted). */
  if (s->ghost_on > CH_PCM1 && bytes[0] != PCM_MASTER && bytes[1] == s->ghost_on - 1 - CH_PCM1) return;
  if (s->pcm_len + n > MML_SLOT_SIZE) return; /* cannot happen: 3 voices max */
  for (uint16_t i = 0; i < n; i++) s->pcm_buf[s->pcm_len++] = bytes[i];
  s->pcm_count++;
}

/* MUTE (8): the host sends the silence page for it (driver.md §14). */
static uint8_t pcm_shift_byte(const MMLPcmVoice *v) {
  return (uint8_t)(v->muted ? 8 : v->shift);
}

static void put16(uint8_t *c, uint16_t x) {
  c[0] = (uint8_t)(x & 0xff);
  c[1] = (uint8_t)(x >> 8);
}

/* vel + vol compose to a per-voice attenuation on the 6 dB grid, in eighths
 * of a 2 dB step (vel is held in eighths) and rounded once:
 *   n = (120-vel) + 8(31-vol);  shift = min(MML_PCM_MAX_SHIFT, round(n/24)).
 * MASTER IS NOT IN HERE (driver.md §14.1) — the host folds it into each voice's
 * level page. What master still decides here is the mute: `master 0`, `vol 0`,
 * and a total past MML_PCM_TOTAL_MAX_SHIFT are the three hard mutes; vel alone
 * never mutes. */
static void pcm_compose_shift(MMLSeq *s, int vi) {
  MMLPcmVoice *v = &s->pcm[vi];
  int n = (VEL_MAX - v->vel) + VEL_FINE * (31 - v->vol);
  int shift = mml_divs(n + 12, 24); /* round(n/24); n is 0..368, so divs.w */
  v->shift = (uint8_t)(shift > MML_PCM_MAX_SHIFT ? MML_PCM_MAX_SHIFT : shift);
  v->muted = (uint8_t)(v->vol == 0 || s->master == 0
                       || v->shift + s->pcm_master_shift
                            >= MML_PCM_TOTAL_MAX_SHIFT);
  uint8_t byte = pcm_shift_byte(v);
  /* A voice that never started has no level to change: its START carries it. */
  if (v->started && byte != v->sent_shift) {
    v->sent_shift = byte;
    uint8_t c[3] = {PCM_VOL, (uint8_t)vi, byte};
    pcm_emit(s, c, 3);
  }
}

/* Master's own shift, on the same 6 dB grid and its own deeper ceiling. Emitted
 * only when the SHIFT moves, not when master does. */
static void pcm_compose_master(MMLSeq *s) {
  int n = 31 - s->master;
  int shift = mml_divs(n + 1, 3); /* round(n/3); n is 0..31, so divs.w */
  s->pcm_master_shift = (uint8_t)(shift > MML_PCM_MASTER_MAX_SHIFT
                                    ? MML_PCM_MASTER_MAX_SHIFT
                                    : shift);
  if (s->pcm_master_shift != s->pcm_sent_master) {
    s->pcm_sent_master = s->pcm_master_shift;
    uint8_t c[2] = {PCM_MASTER, s->pcm_master_shift};
    pcm_emit(s, c, 2);
  }
}

/* ── Register encoders (machine/chips/opn-regs.js) ───────────────────────────────────────── */
MML_HOT uint8_t enc_b0(const MMLFmCh *c) {
  return (uint8_t)(((c->feedback & 7) << 3) | (c->algorithm & 7));
}
MML_HOT uint8_t enc_b4_pan(const MMLFmCh *c, int8_t p) {
  uint8_t pan = p < 0 ? 2 : p > 0 ? 1 : 3;
  return (uint8_t)((pan << 6) | ((c->ams & 3) << 4) | (c->fms & 7));
}
/* The DAC comes out on fm6's L / R: while a PCM SE plays they are the
 * effect's pan, the song's again at its end (driver.md §14). */
static int se_pan_live(const MMLSeq *s) {
  for (uint8_t i = 0; i < s->track_count; i++)
    if (s->trk[i].is_se && s->trk[i].channel_id >= CH_PCM1 && s->trk[i].channel_id <= CH_PCM3) return 1;
  return 0;
}
static uint8_t b4_of(const MMLSeq *s, int ch) {
  const MMLFmCh *c = &s->fm[ch];
  return enc_b4_pan(c, ch == 5 && se_pan_live(s) ? s->se_pan : c->pan);
}
/* DT is signed (-3..+3) everywhere above the register; the chip field is
 * sign-magnitude (0-3 = 0,+1,+2,+3 / 4-7 = -0,-1,-2,-3). */
MML_HOT uint8_t dt_to_reg(int8_t dt) {
  return (uint8_t)(dt < 0 ? (4 | ((-dt) & 3)) : (dt & 3));
}
MML_HOT int8_t dt_from_reg(uint8_t reg) {
  uint8_t r = (uint8_t)(reg & 7);
  return (int8_t)((r & 4) ? -(int8_t)(r & 3) : (int8_t)r);
}
MML_HOT uint8_t enc_30(const MMLOp *o) {
  return (uint8_t)((dt_to_reg(o->dt) << 4) | (o->mul & 0x0f));
}
MML_HOT uint8_t enc_60(const MMLOp *o) {
  return (uint8_t)(((o->amen & 1) << 7) | (o->dr & 0x1f));
}
MML_HOT uint8_t enc_80(const MMLOp *o) {
  return (uint8_t)(((o->sl & 0x0f) << 4) | (o->rr & 0x0f));
}

/* ── Curves and sweeps (driver.md §4 step 3) ───────────────────────────────
 * Integer-only and single-sourced: mmb.js curveUnit8 is THE definition, and
 * this is a hand-port of it, so the two cannot disagree. Ids 0-3 are one-shot
 * easings, 4-7 periodic loop shapes, 8 + n the score's n-th CURVE_TABLE: a
 * byte a phase step, 64 the curve's 0 and 192 its 1 (opcodes.md §8.2). The
 * unit is 256 = 1, and a table's lies in -128..382. */
static int curve_unit8(const MMLSeq *s, int id, int t) {
  t &= 0xff;
  switch (id) {
    /* t is 0..255, so every product fits muls.w (not a __mulsi3 call). */
    case 1: return (int)(mml_muls((int16_t)t, (int16_t)t) >> 8);                  /* ease-in  */
    case 2: return 255 - (int)(mml_muls((int16_t)(255 - t), (int16_t)(255 - t)) >> 8); /* ease-out */
    case 3: return t < 128 ? (int)(mml_muls((int16_t)(2 * t), (int16_t)t) >> 8)
                           : 255 - (int)(mml_muls((int16_t)(2 * (255 - t)), (int16_t)(255 - t)) >> 8);
    case 4: return MML_SIN_LUT[t];
    case 5: return t < 128 ? t << 1 : (255 - t) << 1;             /* triangle */
    case 6: return t < 128 ? 0 : 255;                             /* square   */
    case 0: case 7: return t;                                     /* linear/saw */
    default:
      id -= 8;
      return id < (int)s->curve_count ? ((int)s->curve_tables[(uint32_t)id * 256 + t] - 64) << 1 : t;
  }
}
/* from + trunc((to-from)*unit/256) — truncating TOWARD ZERO, which is what
 * the Z80's sign-magnitude shift does. */
static int sweep_value(int from, int to, int unit) {
  /* muls.w when the span fits 16 bits — every level and most pitch sweeps. */
  int d = to - from;
  int32_t p = (d >= -32768 && d <= 32767) ? mml_muls((int16_t)d, (int16_t)unit)
                                          : (int32_t)d * unit;
  return from + (p < 0 ? -((-p) >> 8) : p >> 8);
}
static uint16_t sweep_step(int len, int loop) {
  int n = len < 1 ? 1 : len;
  long v;
  if (loop) v = 65536L / n;
  else if (n <= 1) return 0;
  else v = 65536L / (n - 1);
  return (uint16_t)(v > 0xffff ? 0xffff : v);
}

/* ── Level model (driver.md §7) ────────────────────────────────────────────
 * Offsets are stored in quarter steps and summed before a single rounding, so
 * the runtime stays integer-only while landing inside the documented band. */
MML_HOT uint8_t carrier_tl(const MMLSeq *s, uint8_t voiced_tl, uint8_t vel, uint8_t vol) {
  int off4 = MML_VEL_TL4[vel] + MML_VOL_TL4[vol] + MML_VOL_TL4[s->master];
  int tl = voiced_tl + ((off4 + (off4 >= 0 ? 2 : -2)) >> 2);
  return (uint8_t)clampi(tl, 0, 127);
}
/* An operator's velocity sensitivity, 0-15: its own (`velk1`, the channel's
 * byte for it, holds it plus one), else the role's. */
static int op_vel_sens(uint8_t velk1, int carrier) {
  return velk1 ? velk1 - 1 : carrier ? 15 : 0;
}
/* The same in sixteenths, as the level's sum takes it: the nearest to k/15. */
static int op_velk(uint8_t velk1, int carrier) {
  int k = op_vel_sens(velk1, carrier);
  return k + (k >> 3);
}
/* An operator's composed TL. At sensitivity 16 a carrier is carrier_tl; any
 * other holds the sum in 64ths of a step (vel x k, the faders x 16) and rounds
 * it once. A modulator takes its scaled vel only: vol and master are the mix's
 * faders, and a fader must not move the timbre. Mirrors drv-player _levelTl. */
static uint8_t level_tl(const MMLSeq *s, uint8_t voiced_tl, uint8_t velk1, uint8_t vel, uint8_t vol,
                        int carrier) {
  int k = op_velk(velk1, carrier);
  if (k == 16 && carrier) return carrier_tl(s, voiced_tl, vel, vol);
  int off = (int)mml_muls(MML_VEL_TL4[vel], (int16_t)k);
  if (carrier) off += (MML_VOL_TL4[vol] + MML_VOL_TL4[s->master]) << 4;
  int tl = voiced_tl + ((off + (off >= 0 ? 32 : -32)) >> 6);
  return (uint8_t)clampi(tl, 0, 127);
}
MML_HOT uint8_t psg_att(const MMLSeq *s, uint8_t vel, uint8_t vol) {
  if (vol == 0 || s->master == 0) return 15; /* hard mute (language.md §6) */
  int off4 = MML_VEL_PSG4[vel] + MML_VOL_PSG4[vol] + MML_VOL_PSG4[s->master];
  int att = (off4 + (off4 >= 0 ? 2 : -2)) >> 2;
  return (uint8_t)clampi(att, 0, 15);
}

MML_HOT int fm3_op_for(const MMLSeq *s, int ch);
MML_HOT int macro_ch(int ch);
static int vel_release_pending(const MMLSeq *s, int ch);
static int macro_desc(const MMLSeq *s, int id, MMLMacro *m);
static int scale_macro_sample(int sample, int slot_value);
static int read_slot(const MMLSeq *s, uint8_t slot);
static int macro_value(const MMLMacro *m, int idx, int *hold);
static void pcm_apply_loop(MMLSeq *s, int vi);

/* A note-on's level: the live vel and vol go back to their bases — the
 * score's sticky velocity (driver.md §7.1) and the fader (§7.2) — or to this
 * note's own velocity (NOTE_ON_EX), so no macro of the previous note carries
 * into it. Composition is left to the caller. `target` is T_VEL or T_VOL;
 * `ex_vel` (T_VEL only, <0 = none) is in eighths, as the stream carries it.
 * A bound VEL / VOL macro wins: the note-on retrigger re-instantiates it and
 * its first sample lands in this same frame, so the note takes that sample
 * rather than write a level overwritten a moment later — unless it has none
 * (a leading hold, `[#rel …]`: the base), or is additive (the live
 * level stays). Mirrors drv-player.js _restoreLevelBase. */
static void restore_level_base(MMLSeq *s, int ch, int target, int ex_vel) {
  int is_vel = target == T_VEL, max = is_vel ? VEL_MAX : 31;
  uint8_t *live = 0, base = 0;
  int op = fm3_op_for(s, ch);
  if (op) {
    live = is_vel ? &s->fm3_op_vel[op - 1] : &s->fm3_op_vol[op - 1];
    base = is_vel ? s->fm3_op_vel_base[op - 1] : s->fm3_op_vol_base[op - 1];
  } else if (ch < 6) {
    live = is_vel ? &s->fm[ch].vel : &s->fm[ch].vol;
    base = is_vel ? s->fm[ch].vel_base : s->fm[ch].vol_base;
  } else if (ch < 10) {
    MMLPsgCh *p = &s->psg[ch - 6];
    live = is_vel ? &p->vel : &p->vol;
    base = is_vel ? p->vel_base : p->vol_base;
  } else if (ch >= CH_PCM1 && ch <= CH_PCM3) {
    MMLPcmVoice *v = &s->pcm[ch - CH_PCM1];
    live = is_vel ? &v->vel : &v->vol;
    base = is_vel ? v->vel_base : v->vol_base;
  }
  if (!live) return;
  if (ex_vel < 0) {
    int mc = macro_ch(ch);
    if (mc >= 0)
      for (int i = 0; i < s->bind_count[mc]; i++)
        if (s->binds[mc][i].target == target) {
          MMLMacro d;
          int hold = 1;
          if (!macro_desc(s, s->binds[mc][i].macro_id, &d) || (d.flags & 2)) return;
          int v = d.release == 0 ? 0 : macro_value(&d, 0, &hold);
          if (!hold && d.has_scale) v = scale_macro_sample(v, read_slot(s, d.scale_slot));
          *live = hold ? base : (uint8_t)clampi(v, 0, max);
          return;
        }
  }
  *live = ex_vel >= 0 ? (uint8_t)clampi(ex_vel, 0, max) : base;
}


/* ── Pitch (driver.md §8) ─────────────────────────────────────────────────── */
static void fold_cents(int *note, int *cents) {
  int c = *cents;
  /* Below a whole semitone either way the quotient is 0: no division at all,
   * which is every note without a detune and most of a vibrato. */
  if (c >= 100 || c <= -100) {
    /* C truncates toward zero, like Math.trunc — and so does divs.w */
    int whole = (c > -3276800 && c < 3276800) ? mml_divs(c, 100) : c / 100;
    *note += whole;
    c -= (whole > -32768 && whole < 32768) ? mml_muls((int16_t)whole, 100) : whole * 100;
  }
  if (c < 0) {
    *note -= 1;
    c += 100;
  }
  *cents = c;
  *note = clampi(*note, 0, 126);
}
static uint16_t fnum_block_for(int note, int cents) {
  fold_cents(&note, &cents);
  if (cents == 0) return MML_FNUM_BLOCK[note];
  uint16_t e0 = MML_FNUM_BLOCK[note], e1 = MML_FNUM_BLOCK[note + 1];
  int block = e0 >> 11, fnum0 = e0 & 0x7ff;
  int shift = (e1 >> 11) - block;
  if (shift < 0) shift = 0; /* 0 or 1 for adjacent notes */
  int v1 = (e1 & 0x7ff) << shift; /* e1's F-number in block0 units */
  /* round half up; |v1 - fnum0| < 4096 and 0 < cents < 100 after the fold */
  int fnum = fnum0 + mml_divs(mml_muls((int16_t)(v1 - fnum0), (int16_t)cents) + 50, 100);
  while (fnum > 1023 && block < 7) {
    block++;
    fnum >>= 1;
  }
  return (uint16_t)(((block & 7) << 11) | (fnum & 0x7ff));
}
static uint16_t psg_period_for(int note, int cents) {
  fold_cents(&note, &cents);
  if (cents == 0) return MML_PSG_PERIOD[note];
  /* Period falls as pitch rises, so the numerator stays non-negative — the
   * same form drv-player.js uses, which is what keeps the players bit-equal. */
  int p0 = MML_PSG_PERIOD[note];
  int diff = p0 - MML_PSG_PERIOD[note + 1];
  int p = p0 - mml_divs(mml_muls((int16_t)diff, (int16_t)cents) + 50, 100); /* |diff| < 1024 */
  return (uint16_t)clampi(p, 1, 1023);
}

/* `:snap` (language.md §5.3): the whole-semitone note a channel is about to
 * write, moved DOWN to the nearest pitch class whose bit is set in the
 * channel's mask (bit 0 = C); mask 0 is off. Runs before fold_cents, so the
 * cents — a vibrato, a glide — ride the snapped note. At most 11 steps, each a
 * shift and a test; nothing on a channel with no mask. Mirrors snapNote in
 * live/src/ir/ranges.js. */
static int snap_note(int note, uint16_t mask) {
  if (!(mask & 0xfff)) return note;
  for (int n = note, i = 0; i < 12; n--, i++) {
    int pc = n % 12;
    if (pc < 0) pc += 12;
    if (mask & (1 << pc)) return n;
  }
  return note;
}

static void write_fm3_op_pitch(MMLSeq *s, int op, int note, int cents);
static void write_fm_pitch(MMLSeq *s, int ch, int note, int cents) {
  note = snap_note(note, s->fm[ch].snap);
  /* CSM (driver.md §9): in this mode CH3's operators 1-3 read their own
   * F-numbers ($A8-$AE) and only op4 the channel's, so the note that sets the
   * channel's pitch sets all four — each operator rings at the note times its
   * own multiple, as in normal mode, which is the formant the voice defines. */
  if (ch == 2 && (s->reg27 & 0x80)) {
    for (int op = 1; op <= 4; op++) write_fm3_op_pitch(s, op, note, cents);
    return;
  }
  uint8_t port = ch >= 3 ? 1 : 0, off = mod3(ch);
  uint16_t fb = fnum_block_for(note, cents);
  ym_always(s, port, (uint8_t)(0xa4 + off),
            (uint8_t)((((fb >> 11) & 7) << 3) | ((fb >> 8) & 7)));
  ym_always(s, port, (uint8_t)(0xa0 + off), (uint8_t)(fb & 0xff));
}
static void write_psg_pitch(MMLSeq *s, int pc, int note, int cents) {
  uint16_t p = psg_period_for(snap_note(note, s->psg[pc].snap), cents);
  psg_byte(s, (uint8_t)(0x80 | ((pc & 3) << 5) | (p & 0x0f)));
  psg_byte(s, (uint8_t)((p >> 4) & 0x3f));
}
static void write_psg_att(MMLSeq *s, int pc, uint8_t att) {
  s->psg[pc].sounding = (att & 0x0f) < 15;
  psg_byte(s, (uint8_t)(0x90 | ((pc & 3) << 5) | (att & 0x0f)));
}
static void write_noise_cfg(MMLSeq *s) {
  psg_byte(s, (uint8_t)(0x80 | (3 << 5) | (s->noise_mode & 7)));
}

/* ── FM3 independent-OP mode (driver.md §13.4, opcodes 0xA3/0xA4) ──────────
 * With the operators as tracks (FM3_MODE 1, or 3 under CSM) CH3's four
 * operators carry independent F-numbers, levels and keys. The four operator
 * tracks are channel ids 16-19; channel 2 is the shared CH3 (patch + channel
 * level). Returns the 1-based operator, or 0 when this channel is an ordinary
 * one. */
MML_HOT int fm3_op_for(const MMLSeq *s, int ch) {
  if (!s->fm3_ops) return 0;
  if (ch >= 16 && ch <= 19) return ch - 15;
  return 0;
}
static void write_fm3_op_tl(MMLSeq *s, int op);
/* `:lfo-sync` (language.md §5): the LFO off holds its counter at 0, then on
 * again at its rate — written ahead of the key-on, which the pair transport
 * sends last in the frame, its writes 139 µs apart at the closest. */
static void lfo_reset(MMLSeq *s) {
  if (!s->lfo_rate) return;
  ym(s, 0, 0x22, 0x00);
  ym(s, 0, 0x22, (uint8_t)(0x08 | ((s->lfo_rate - 1) & 7)));
}
/* Whether an FM channel's notes key nothing: its fader or the song's master at
 * 0 (language.md §6). The score's values, not a macro's level — a macro's 0
 * attenuates. An fm3 operator's channel is CH3: the group fader. */
static int fm_muted(const MMLSeq *s, int ch) {
  return s->fm[ch].vol_base == 0 || s->master_song == 0;
}
static void fm3_key_op(MMLSeq *s, int op, int on) {
  uint8_t bit = (uint8_t)(0x10 << (op - 1)); /* OP1=0x10 .. OP4=0x80 */
  if (on && fm_muted(s, 2)) return;
  /* As a channel's (key_off): an operator not keyed has no key to lift. */
  if (!on && !(s->fm3_op_mask & bit) && !(s->reg27 & 0x80)) return;
  /* An operator keyed that was not, under CH3's :lfo-sync (not under CSM,
   * whose $28 holds no operator). */
  if (on && !(s->fm3_op_mask & bit) && s->fm[2].lfo_sync && !(s->reg27 & 0x80)) lfo_reset(s);
  if (on) s->fm3_op_mask |= bit;
  else s->fm3_op_mask &= (uint8_t)~bit;
  /* CSM (driver.md §9): Timer A keys CH3 and $28 must hold no operator, so the
   * operator's key is its level — its TL from the note, 127 off (fm3_op_tl).
   * As a PSG note's (channel_off), a level macro's release is the decay: the
   * operator sounds on through it and falls silent at its end (macro_sample). */
  if (s->reg27 & 0x80) {
    if (on) s->fm3_op_sound |= bit;
    else if (!vel_release_pending(s, 15 + op)) s->fm3_op_sound &= (uint8_t)~bit;
    write_fm3_op_tl(s, op);
    return;
  }
  ym_key(s, (uint8_t)(s->fm3_op_mask | 0x02)); /* ch2 key = 0x02 */
}
static void write_fm3_op_pitch(MMLSeq *s, int op, int note, int cents) {
  /* An operator's note snaps on CH3's mask (:snap on an fm3-N track is CH3's). */
  uint16_t fb = fnum_block_for(snap_note(note, s->fm[2].snap), cents);
  uint8_t high = (uint8_t)((((fb >> 11) & 7) << 3) | ((fb >> 8) & 7));
  uint8_t low = (uint8_t)(fb & 0xff);
  if (op == 4) {
    ym_always(s, 0, 0xa6, high); /* op4 uses CH3's own F-number pair */
    ym_always(s, 0, 0xa2, low);
  } else {
    static const uint8_t map[3] = {1, 2, 0}; /* OP1->A9/AD, OP2->AA/AE, OP3->A8/AC */
    uint8_t idx = map[op - 1];
    ym_always(s, 0, (uint8_t)(0xac + idx), high);
    ym_always(s, 0, (uint8_t)(0xa8 + idx), low);
  }
}

static void key_on(MMLSeq *s, int ch) {
  MMLFmCh *c = &s->fm[ch];
  uint8_t port = ch >= 3 ? 1 : 0;
  uint8_t chkey = (uint8_t)((port << 2) | mod3(ch));
  if (fm_muted(s, ch)) return;
  /* CSM keys CH3 from Timer A's overflow, a key-on that lasts one sample and
   * falls back to $28. Held on through $28, the operators would see no edge
   * and every retrigger would be lost — so the note writes no key, and is
   * keyed 2: sounding (its macros run while it does) with nothing in $28. */
  if (ch == 2 && (s->reg27 & 0x80)) {
    c->keyed = 2;
    return;
  }
  c->keyed = 1;
  if (c->lfo_sync) lfo_reset(s);
  /* fm6 keyed while the DAC has it takes it back (language.md §16): $2B off,
   * which the converter sends ahead of the frame's FM; the PCM voices play on
   * unheard until a PCM note turns it on again. */
  if (ch == 5 && s->pcm_dac_on) {
    s->pcm_dac_on = 0;
    ym(s, 0, 0x2b, 0x00);
  }
  ym_key(s, (uint8_t)(0xf0 | chkey));
}
static void key_off(MMLSeq *s, int ch) {
  MMLFmCh *c = &s->fm[ch];
  uint8_t port = ch >= 3 ? 1 : 0;
  uint8_t chkey = (uint8_t)((port << 2) | mod3(ch));
  uint8_t was = c->keyed;
  c->keyed = 0;
  if (was == 1) ym_key(s, chkey); /* a CSM note (2) has no key in $28 to lift */
}
static void channel_off(MMLSeq *s, int ch) {
  /* A tick-clocked release counts from the key-off's tick (§13.2). */
  int mc = macro_ch(ch);
  if (mc >= 0) s->off_acc[mc] = s->cur_acc;
  int op = fm3_op_for(s, ch);
  if (op) {
    fm3_key_op(s, op, 0);
    return;
  }
  if (ch < 6) {
    key_off(s, ch);
  } else if (ch < 10) {
    s->psg[ch - 6].keyed = 0;
    /* A :vel macro with a release is the note's decay: it takes the level from
     * here (release[0] lands this frame) and silences at its end. */
    if (s->psg[ch - 6].sounding && !vel_release_pending(s, ch)) write_psg_att(s, ch - 6, 15);
  } else if (ch >= CH_PCM1 && ch <= CH_PCM3) {
    /* A PCM key-off (opcodes.md §6): a shot plays to its end regardless; a
     * loop's release moves END to the range's end and WRAP to silence, and
     * the tail plays out. Either way the note's macros take their release —
     * and a `:len 0` loop is let go by the host's KEY_OFF or STOP_TRACK. */
    MMLPcmVoice *v = &s->pcm[ch - CH_PCM1];
    v->keyed = 0;
    if (v->started && v->looping) {
      v->looping = 0;
      pcm_apply_loop(s, ch - CH_PCM1);
    }
  }
}

/* An FM3 operator's TL in special mode: its OWN vel and vol, the shared CH3's
 * vol (the group fader the note-less `(fm3 …)` track writes) and the global
 * master, on the same dB ladder every other level uses. Whether the operator
 * is a carrier under the current algorithm is not consulted: on alg 7 — four
 * independent voices, the reason the mode exists — this is its volume, and on
 * a modulator it is its modulation depth, which is a level too (§13.4). */
static uint8_t fm3_op_tl(const MMLSeq *s, int op) {
  int i = op - 1;
  /* CSM: an operator that is not sounding — or any, while a rate rest holds
   * Timer A: the voice's breath — is held at TL 127 (driver.md §9). */
  if ((s->reg27 & 0x80) && (s->csm_hold || !(s->fm3_op_sound & (0x10 << i)))) return 127;
  uint8_t voiced = s->fm[2].ops[i].voiced_tl;
  int k = op_velk(s->fm[2].velk1[i], 1); /* the role's own is 16 on every operator here */
  int faders4 = MML_VOL_TL4[s->fm3_op_vol[i]] + MML_VOL_TL4[s->fm[2].vol] + MML_VOL_TL4[s->master];
  int tl;
  if (k == 16) {
    int off4 = MML_VEL_TL4[s->fm3_op_vel[i]] + faders4;
    tl = voiced + ((off4 + (off4 >= 0 ? 2 : -2)) >> 2);
  } else {
    int off = (int)mml_muls(MML_VEL_TL4[s->fm3_op_vel[i]], (int16_t)k) + (faders4 << 4);
    tl = voiced + ((off + (off >= 0 ? 32 : -32)) >> 6);
  }
  return (uint8_t)clampi(tl, 0, 127);
}
static void write_fm3_op_tl(MMLSeq *s, int op) {
  MMLOp *o = &s->fm[2].ops[op - 1];
  o->tl = fm3_op_tl(s, op);
  ym(s, 0, (uint8_t)(0x40 + MML_OP_ADDR_OFFSET[op - 1] + 2), o->tl);
}
static void recompose_fm3_ops(MMLSeq *s) {
  for (int op = 1; op <= 4; op++) write_fm3_op_tl(s, op);
}

/* An operator's $40 value under the channel's CURRENT level rule (§7). A :tl is
 * a VOICED level, not a register value — what reaches the chip is that level
 * plus vel/vol/master — so every path that writes $40 has to compose here, or a
 * mid-song :tl (and a VOICE_SET) silently discards the level the channel is
 * playing at until the next note-on recomposes it. On a sustaining note there
 * is no next note-on, so it never comes back. CH3's operators in special mode
 * each carry their own level; a normal channel composes its carriers and leaves
 * its modulators raw, where the level is modulation depth, not volume.
 * `alg` is a parameter because VOICE_SET composes against the voice's NEW
 * algorithm, which is decided before its $B0 goes out. */
static uint8_t op_level(const MMLSeq *s, int ch, int idx, uint8_t alg) {
  const MMLFmCh *c = &s->fm[ch];
  if (ch == 2 && s->fm3_ops) return fm3_op_tl(s, idx + 1);
  int carrier = (MML_CARRIER_MASK[alg & 7] >> idx) & 1;
  if (!carrier && !c->velk1[idx]) return c->ops[idx].voiced_tl; /* a modulator, the role's own: raw */
  return level_tl(s, c->ops[idx].voiced_tl, c->velk1[idx], c->vel, c->vol, carrier);
}

/* A full-gate note meets the next note-on: the key-off it was holding fires
 * here, before that note's writes, so the FM envelope sees the transition it
 * needs to attack. A slur (NOTE_ON_EX bit3) cancels it instead. PSG re-asserts
 * its attenuation and PCM restarts its sample on every note-on, so for those
 * the pending key-off is simply dropped. Mirrors drv-player _resolvePendingOff. */
static void resolve_pending_off(MMLSeq *s, MMLTrack *t, int legato) {
  int ch;
  if (!t->pending_off) return;
  t->pending_off = 0;
  if (legato) return;
  ch = t->channel_id;
  if (!fm3_op_for(s, ch) && ch >= 6) return; /* PSG/PCM re-attack on their own */
  channel_off(s, ch);
}

static void recompose_fm3_ops(MMLSeq *s);

static void recompose_carriers(MMLSeq *s, int ch) {
  /* In special mode CH3's four operators are independent voices with their own
   * levels, so the channel's carrier set is not what decides its TLs (§13.4). */
  if (ch == 2 && s->fm3_ops) { recompose_fm3_ops(s); return; }
  MMLFmCh *c = &s->fm[ch];
  uint8_t port = ch >= 3 ? 1 : 0, off = mod3(ch);
  uint8_t mask = MML_CARRIER_MASK[c->algorithm & 7];
  for (int op = 0; op < 4; op++) {
    /* Its carriers, and a modulator its voice makes velocity-sensitive. */
    int carrier = (mask >> op) & 1;
    if (!carrier && op_velk(c->velk1[op], 0) == 0) continue;
    uint8_t tl = level_tl(s, c->ops[op].voiced_tl, c->velk1[op], c->vel, c->vol, carrier);
    c->ops[op].tl = tl;
    ym(s, port, (uint8_t)(0x40 + MML_OP_ADDR_OFFSET[op] + off), tl);
  }
}

/* ── PARAM_SET (opcodes.md §7) ─────────────────────────────────────────────
 * `force` marks a macro-driven write. A macro is the channel's envelope
 * authority, so its PSG attenuation has to land even after key-off — the
 * release region (`:off`) runs entirely while keyed is false and IS the decay
 * tail. Everything else (sweeps, the host API) keeps the keyed guard, so it can
 * never un-mute a silenced channel.
 */
static void pcm_restart(MMLSeq *s, int vi);

static void ghost_swap(MMLSeq *s, int ch);

/* A song word's index in song_moved, or -1 for a channel's word. */
static int song_word(int target) {
  if (target == T_MASTER) return 0;
  if (target == T_LFO_RATE) return 1;
  if (target == T_NOISE_RATE) return 2;
  if (T_IS_VAL(target)) return 3 + (target - T_VAL0);
  return -1;
}

static void param_set_ex(MMLSeq *s, int ch, int target, int value, int force) {
  /* A macro (force) writes eighths, a host or relative write whole steps. */
  if (target == T_VEL && !force) value *= VEL_FINE;
  /* Cents are held in 16 bits: a sum past them stops at the end, never wraps. */
  if (target == T_NOTE_PITCH) value = clampi(value, -32768, 32767);
  /* A song word: a note's macro (force) moves it off the song's value, which
   * any other write sets — the later write winning (language.md §10). */
  {
    int w = song_word(target);
    if (w >= 0) s->song_moved[w] = force ? (uint8_t)(ch + 1) : 0;
  }
  if (target == T_MASTER) {
    s->master = (uint8_t)clampi(value, 0, 31);
    if (!force) s->master_song = s->master;
    /* Every channel takes it now, an effect's too: written by a part an
     * effect displaced, its ghost is swapped out for the recompose, so the
     * effect follows the song's fader as it does when any other part writes
     * it; the ghost's levels take it at the restore (§2.5). */
    const int ghost = s->ghost_on ? s->ghost_on - 1 : -1;
    if (ghost >= 0) ghost_swap(s, ghost);
    for (int c = 0; c < 6; c++) recompose_carriers(s, c);
    for (int p = 0; p < 4; p++) {
      if (!s->psg[p].sounding) continue;
      write_psg_att(s, p, psg_att(s, s->psg[p].vel, s->psg[p].vol));
    }
    /* PCM: master rides the SUM, so the voices' shifts do not move — but the
     * master shift does, and it decides their mute, so both are recomposed and
     * in that order (the mute reads the new master shift). */
    pcm_compose_master(s);
    for (int vi = 0; vi < MML_PCM_VOICES; vi++) pcm_compose_shift(s, vi);
    if (ghost >= 0) ghost_swap(s, ghost);
    return;
  }
  if (T_IS_VAL(target)) {
    s->val[target - T_VAL0] = (int16_t)clampi(value, -32768, 32767);
    if (!force) s->val_song[target - T_VAL0] = s->val[target - T_VAL0];
    return;
  }
  if (target == T_LFO_RATE) {
    int rate = clampi(value, 0, 8);
    if (!force) s->lfo_rate = (uint8_t)rate;
    ym(s, 0, 0x22, (uint8_t)(rate == 0 ? 0x00 : 0x08 | ((rate - 1) & 7)));
    return;
  }
  if (target == T_NOISE_RATE) {
    /* Tone 3's period: sqr3's notes write the same register, the later heard. */
    uint16_t p = (uint16_t)clampi(value, 1, 1023);
    if (!force) s->noise_rate = p;
    psg_byte(s, (uint8_t)(0x80 | (2 << 5) | (p & 0x0f)));
    psg_byte(s, (uint8_t)((p >> 4) & 0x3f));
    return;
  }
  if (target == T_NOISE_MODE) {
    /* The channel's mode, which every noise note re-asserts. A macro's step
     * is written as it steps, through a rest and a level of 0 as a timbre
     * word's macro runs, and stays as any channel word's (language.md §10). */
    s->noise_mode = (uint8_t)clampi(value, 0, 7);
    if (force || s->psg[3].sounding) write_noise_cfg(s);
    return;
  }
  if (target == T_GATE) {
    uint8_t g = (uint8_t)clampi(value, 0, 8);
    if (ch < 6) s->fm[ch].gate = g;
    else if (ch < 10) s->psg[ch - 6].gate = g;
    return;
  }
  {
    /* FM3 independent-OP: :pitch on an fm3-N track detunes that operator's
     * F-number alone, and :vel/:vol are its own level; the patch is the shared
     * CH3's, below (driver.md §13.4). */
    int op = fm3_op_for(s, ch);
    if (op && target == T_NOTE_PITCH) {
      s->fm3_op_cents[op - 1] = (int16_t)value;
      write_fm3_op_pitch(s, op, s->fm3_op_note[op - 1], value);
      return;
    }
    if (op && target == T_SNAP) {
      /* The mask is CH3's (every operator snaps on it); this operator's note
       * moves onto it now, as its NOTE_PITCH would. */
      s->fm[2].snap = (uint16_t)clampi(value, 0, 0xfff);
      write_fm3_op_pitch(s, op, s->fm3_op_note[op - 1], s->fm3_op_cents[op - 1]);
      return;
    }
    if (op && (target == T_VEL || target == T_VOL)) {
      if (target == T_VEL) {
        s->fm3_op_vel[op - 1] = (uint8_t)clampi(value, 0, VEL_MAX);
        /* score's vel; a macro moves only the live one */
        if (!force) s->fm3_op_vel_base[op - 1] = s->fm3_op_vel[op - 1];
      } else {
        s->fm3_op_vol[op - 1] = (uint8_t)clampi(value, 0, 31);
        if (!force) s->fm3_op_vol_base[op - 1] = s->fm3_op_vol[op - 1];
      }
      write_fm3_op_tl(s, op);
      return;
    }
  }
  if (ch >= 6 && ch < 10) {
    int pc = ch - 6;
    MMLPsgCh *st = &s->psg[pc];
    if (target == T_VOL || target == T_VEL) {
      if (target == T_VOL) {
        st->vol = (uint8_t)clampi(value, 0, 31);
        if (!force) st->vol_base = st->vol; /* score's fader; a macro moves only the live one */
      } else {
        st->vel = (uint8_t)clampi(value, 0, VEL_MAX);
        if (!force) st->vel_base = st->vel; /* score's vel; a macro moves only the live one */
      }
      /* Re-apply on a keyed note even when currently silent, so a level macro
       * can bring it back up (driver.md §13.3). */
      if (st->keyed || force) write_psg_att(s, pc, psg_att(s, st->vel, st->vol));
    } else if (target == T_NOTE_PITCH) {
      st->pitch_cents = (int16_t)value;
      if (pc < 3) write_psg_pitch(s, pc, st->current_note, value);
    } else if (target == T_SNAP) {
      /* Sticky mask (language.md §5.3); the sounding note moves onto it. */
      st->snap = (uint16_t)clampi(value, 0, 0xfff);
      if (pc < 3) write_psg_pitch(s, pc, st->current_note, st->pitch_cents);
    }
    return;
  }
  /* A pcm channel's PAN here is an effect's (param_ch: the song's is fm6's):
   * the DAC's while the effect plays. */
  if (target == T_PAN && ch >= CH_PCM1 && ch <= CH_PCM3) {
    s->se_pan = (int8_t)clampi(value, -1, 1);
    if (se_pan_live(s)) ym(s, 1, 0xb6, b4_of(s, 5));
    return;
  }
  /* PCM soft-mix levels: per-voice state, composed into the mixer's shift. */
  if (ch >= CH_PCM1 && ch <= CH_PCM3) {
    MMLPcmVoice *v = &s->pcm[ch - CH_PCM1];
    if (target == T_VEL) {
      v->vel = (uint8_t)clampi(value, 0, VEL_MAX);
      if (!force) v->vel_base = v->vel; /* score's vel; a macro moves only the live one */
    } else if (target == T_VOL) {
      v->vol = (uint8_t)clampi(value, 0, 31);
      if (!force) v->vol_base = v->vol; /* score's fader; a macro moves only the live one */
    }
    else if (target_point(target)) {
      /* A POINT, as a byte offset into the playing blob: an …_LEN keeps the
       * length when its start moves; an …_END pins the end instead. Kept for
       * the track's next notes too (pcm_note_on lays them over the def's). */
      uint32_t x = (uint32_t)clampi(value, 0, MML_PCM_WINDOW);
      if (target == T_RANGE_START) { v->o_has_rs = 1; v->o_rs = v->rs = x; }
      else if (target == T_LOOP_START) { v->o_has_ls = 1; v->o_ls = v->ls = x; v->ls_set = 1; }
      else if (target == T_RANGE_END || target == T_RANGE_LEN) {
        v->o_r_kind = v->r_kind = (uint8_t)target;
        v->o_r_bound = v->r_bound = x;
      } else {
        v->o_l_kind = v->l_kind = (uint8_t)target;
        v->o_l_bound = v->l_bound = x;
      }
      pcm_apply_loop(s, ch - CH_PCM1);
      return;
    } else return;
    pcm_compose_shift(s, ch - CH_PCM1);
    return;
  }
  /* An FM3 operator track's other targets are the shared CH3's — the patch
   * (alg, fb, every operator's params), pan, the LFO bits: written on fm3-N
   * they apply to fm3, as if written there (driver.md §13.4). */
  if (ch >= 16 && ch <= 19) ch = 2;
  if (ch >= 6) return;

  MMLFmCh *c = &s->fm[ch];
  uint8_t port = ch >= 3 ? 1 : 0, off = mod3(ch);
  if (target == T_NOTE_PITCH) {
    c->pitch_cents = (int16_t)value;
    write_fm_pitch(s, ch, c->current_note, value);
    return;
  }
  if (target == T_SNAP) {
    /* Sticky mask (language.md §5.3); the sounding note moves onto it. */
    c->snap = (uint16_t)clampi(value, 0, 0xfff);
    write_fm_pitch(s, ch, c->current_note, c->pitch_cents);
    return;
  }
  if (target == T_VEL || target == T_VOL) {
    if (target == T_VEL) {
      c->vel = (uint8_t)clampi(value, 0, VEL_MAX);
      if (!force) c->vel_base = c->vel; /* score's vel; a macro moves only the live one */
    } else {
      c->vol = (uint8_t)clampi(value, 0, 31);
      if (!force) c->vol_base = c->vol; /* score's fader; a macro moves only the live one */
    }
    recompose_carriers(s, ch);
    return;
  }
  if (target == T_FM_FB) {
    c->feedback = (uint8_t)clampi(value, 0, 7);
    ym(s, port, (uint8_t)(0xb0 + off), enc_b0(c));
    return;
  }
  if (target == T_FM_ALG) {
    c->algorithm = (uint8_t)clampi(value, 0, 7);
    ym(s, port, (uint8_t)(0xb0 + off), enc_b0(c));
    return;
  }
  if (target == T_LFO_SYNC) {
    c->lfo_sync = (uint8_t)(value > 0);
    return;
  }
  if (target == T_FM_AMS || target == T_FM_FMS || target == T_PAN) {
    if (target == T_FM_AMS) c->ams = (uint8_t)clampi(value, 0, 3);
    else if (target == T_FM_FMS) c->fms = (uint8_t)clampi(value, 0, 7);
    else c->pan = (int8_t)clampi(value, -1, 1);
    ym(s, port, (uint8_t)(0xb4 + off), b4_of(s, ch));
    return;
  }

#define OPRANGE(base) (target >= (base) && target <= (base) + 3)
  int idx = -1;
  if (OPRANGE(T_FM_TL1)) idx = target - T_FM_TL1;
  else if (OPRANGE(T_FM_VEL1)) idx = target - T_FM_VEL1;
  else if (OPRANGE(T_FM_AR1)) idx = target - T_FM_AR1;
  else if (OPRANGE(T_FM_DR1)) idx = target - T_FM_DR1;
  else if (OPRANGE(T_FM_SR1)) idx = target - T_FM_SR1;
  else if (OPRANGE(T_FM_RR1)) idx = target - T_FM_RR1;
  else if (OPRANGE(T_FM_SL1)) idx = target - T_FM_SL1;
  else if (OPRANGE(T_FM_KS1)) idx = target - T_FM_KS1;
  else if (OPRANGE(T_FM_ML1)) idx = target - T_FM_ML1;
  else if (OPRANGE(T_FM_DT1)) idx = target - T_FM_DT1;
  else if (OPRANGE(T_FM_SSG1)) idx = target - T_FM_SSG1;
  else if (OPRANGE(T_FM_AMEN1)) idx = target - T_FM_AMEN1;
  if (idx < 0) return;
  MMLOp *o = &c->ops[idx];
  uint8_t oo = (uint8_t)(MML_OP_ADDR_OFFSET[idx] + off);
  if (OPRANGE(T_FM_TL1) || OPRANGE(T_FM_VEL1)) {
    /* A sensitivity has no register of its own: it re-composes the level.
     * 0-15; -128, a voice's, is the role's own. */
    if (OPRANGE(T_FM_TL1)) o->voiced_tl = (uint8_t)clampi(value, 0, 127);
    else c->velk1[idx] = (uint8_t)(value == -128 ? 0 : clampi(value, 0, 15) + 1);
    o->tl = op_level(s, ch, idx, c->algorithm);
    ym(s, port, (uint8_t)(0x40 + oo), o->tl);
  } else if (OPRANGE(T_FM_AR1) || OPRANGE(T_FM_KS1)) {
    if (OPRANGE(T_FM_AR1)) o->ar = (uint8_t)clampi(value, 0, 0x1f);
    else o->rs = (uint8_t)clampi(value, 0, 3);
    ym(s, port, (uint8_t)(0x50 + oo), (uint8_t)((o->rs << 6) | o->ar));
  } else if (OPRANGE(T_FM_DR1) || OPRANGE(T_FM_AMEN1)) {
    if (OPRANGE(T_FM_DR1)) o->dr = (uint8_t)clampi(value, 0, 0x1f);
    else o->amen = (uint8_t)clampi(value, 0, 1);
    ym(s, port, (uint8_t)(0x60 + oo), enc_60(o));
  } else if (OPRANGE(T_FM_SR1)) {
    o->d2r = (uint8_t)clampi(value, 0, 0x1f);
    ym(s, port, (uint8_t)(0x70 + oo), (uint8_t)(o->d2r & 0x1f));
  } else if (OPRANGE(T_FM_RR1) || OPRANGE(T_FM_SL1)) {
    if (OPRANGE(T_FM_RR1)) o->rr = (uint8_t)clampi(value, 0, 0x0f);
    else o->sl = (uint8_t)clampi(value, 0, 0x0f);
    ym(s, port, (uint8_t)(0x80 + oo), enc_80(o));
  } else if (OPRANGE(T_FM_ML1) || OPRANGE(T_FM_DT1)) {
    if (OPRANGE(T_FM_ML1)) o->mul = (uint8_t)clampi(value, 0, 0x0f);
    else o->dt = (int8_t)value; /* signed -3..+3; enc_30 maps it to the register */
    ym(s, port, (uint8_t)(0x30 + oo), enc_30(o));
  } else if (OPRANGE(T_FM_SSG1)) {
    o->ssg = (uint8_t)clampi(value, 0, 0x0f);
    ym(s, port, (uint8_t)(0x90 + oo), o->ssg);
  }
#undef OPRANGE
}

static void param_set(MMLSeq *s, int ch, int target, int value) {
  param_set_ex(s, ch, target, value, 0);
}

/* ── Reads (driver.md §6.4, §4.1) ─────────────────────────────────────────── */
static int read_slot(const MMLSeq *s, uint8_t slot) {
  /* Slot 0xFF is the built-in $time — frames since start, low 16 bits. */
  if (slot == 0xff) return (int)(s->frame & 0xffff);
  return s->val[slot & 0x0f];
}

/* The rate stamp of the engine image that plays this score (mmb.md §10). */
static uint16_t pcm_stamp(const MMLSeq *s) {
  static const uint16_t STAMP[2][4] = {
    {MML_PCM_STAMP_1, MML_PCM_STAMP_1, MML_PCM_STAMP_2, MML_PCM_STAMP_3},
    {MML_PCM_STAMP_PAL_1, MML_PCM_STAMP_PAL_1, MML_PCM_STAMP_PAL_2, MML_PCM_STAMP_PAL_3}};
  return s->pcm_banked ? MML_BANKED_STAMPS[s->frame_hz == 50][s->pcm_voices ? s->pcm_voices - 1 : 0]
                       : STAMP[s->frame_hz == 50][s->pcm_voices & 3];
}

/* A slot as a write's value, a `+`'s operand or a sweep's end, on the target
 * written (opcodes.md §7): an inline :semi's is semitones, x100 onto the
 * pitch (slot_target); a PCM point's is milliseconds, to the image's bytes
 * (pcm_ms_k). Mirrors drv-player.js _slotOperand. */
static uint8_t slot_target(uint8_t target) {
  return target == T_NOTE_SEMI ? T_NOTE_PITCH : target;
}
static int slot_value(const MMLSeq *s, uint8_t target, uint8_t slot) {
  int v = read_slot(s, slot);
  if (target == T_NOTE_SEMI) return v * 100;
  if (target_point(target))
    return (int)(mml_mulu((uint16_t)clampi(v, 0, 0x7fff), s->pcm_ms_k) >> 8);
  return v;
}

/* The logical current value of a target, for the read-modify-write PARAM_ADD
 * takes. Op-param fields mirror drv-player's _readParam: the family selects
 * the field, the low two bits the operator — reading state the sequencer
 * already keeps, so a relative write has a real base instead of a silent 0. */
static int read_param(const MMLSeq *s, int ch, int target) {
  /* (a song word's is the song's, under a note's macro) */
  if (target == T_MASTER) return s->master_song;
  if (target == T_LFO_RATE) return s->lfo_rate;
  if (target == T_NOISE_RATE) return s->noise_rate;
  if (target == T_NOISE_MODE) return s->noise_mode;
  if (T_IS_VAL(target)) return s->val_song[target - T_VAL0];
  {
    int op = fm3_op_for(s, ch);
    if (op) {
      if (target == T_NOTE_PITCH) return s->fm3_op_cents[op - 1];
      if (target == T_VEL) return (s->fm3_op_vel[op - 1] + VEL_FINE / 2) >> 3;
      if (target == T_VOL) return s->fm3_op_vol_base[op - 1];
    }
  }
  if (target == T_VOL)
    return ch < 6 ? s->fm[ch].vol_base : ch < 10 ? s->psg[ch - 6].vol_base
         : ch >= CH_PCM1 && ch <= CH_PCM3 ? s->pcm[ch - CH_PCM1].vol_base : 31;
  if (target == T_VEL)
    return ((ch < 6 ? s->fm[ch].vel : ch < 10 ? s->psg[ch - 6].vel
             : ch >= CH_PCM1 && ch <= CH_PCM3 ? s->pcm[ch - CH_PCM1].vel : VEL_MAX)
            + VEL_FINE / 2) >> 3;
  if (target == T_GATE)
    return ch < 6 ? s->fm[ch].gate : ch < 10 ? s->psg[ch - 6].gate : 8;
  if (target == T_PAN && ch >= CH_PCM1 && ch <= CH_PCM3) return s->se_pan; /* an effect's (param_ch) */
  int fc = ch >= 16 && ch <= 19 ? 2 : ch; /* an operator track's patch is CH3's */
  if (fc < 6) {
    const MMLFmCh *c = &s->fm[fc];
    if (target == T_NOTE_PITCH) return c->pitch_cents;
    if (target == T_SNAP) return c->snap;
    if (target == T_LFO_SYNC) return c->lfo_sync;
    if (target == T_FM_FB) return c->feedback;
    if (target == T_FM_ALG) return c->algorithm;
    if (target == T_PAN) return c->pan; /* a sweep without :from, a + or a * starts from it */
    if (target >= T_FM_TL1 && target <= T_FM_TL1 + 3)
      return c->ops[target - T_FM_TL1].voiced_tl;
    if (target >= T_FM_VEL1 && target <= T_FM_VEL1 + 3)
      return op_vel_sens(c->velk1[target - T_FM_VEL1], (fc == 2 && s->fm3_ops) || /* (fm3_op_tl) */
                         ((MML_CARRIER_MASK[c->algorithm & 7] >> (target - T_FM_VEL1)) & 1));
    if (target >= T_FM_AR1 && target <= T_FM_AMEN4) {
      int fam = (target - T_FM_AR1) >> 2, op = (target - T_FM_AR1) & 3;
      const MMLOp *o = &c->ops[op];
      switch (fam) {
        case 0: return o->ar;
        case 1: return o->dr;
        case 2: return o->d2r;
        case 3: return o->rr;
        case 4: return o->sl;
        case 5: return o->rs;
        case 6: return o->mul;
        case 7: return o->dt;
        case 8: return o->ssg;
        default: return o->amen;
      }
    }
  } else if (ch < 10 && target == T_NOTE_PITCH) {
    return s->psg[ch - 6].pitch_cents;
  } else if (ch < 10 && target == T_SNAP) {
    return s->psg[ch - 6].snap;
  }
  return 0;
}

/* ── CSM (driver.md §9) ───────────────────────────────────────────────────── */
static void set_reg27(MMLSeq *s, uint8_t value) {
  /* Timer A runs exactly while CSM is on. LOAD A (bit 0) is what makes the
   * counter count, and the CSM key-on is its overflow: without it the mode is
   * set and nothing ever retriggers. The shipped engine keeps no timer, so
   * $24-$27 are this sequencer's alone. */
  /* A rate rest holds it stopped with CSM still on (csm_hold, §9): the buzz
   * rests, and the next rate starts it. Leaving CSM ends the hold. */
  if (!(value & 0x80)) s->csm_hold = 0;
  value = (uint8_t)((value & ~0x01) | ((value & 0x80) && !s->csm_hold ? 0x01 : 0));
  /* Leaving CSM with the operators as tracks silences them: their key was
   * their level, and no key-off reaches an operator Timer A keyed — with a
   * slow RR it would ring on at its last level (§9). */
  if ((s->reg27 & 0x80) && !(value & 0x80) && s->fm3_ops) {
    s->fm3_op_sound = 0;
    for (int op = 0; op < 4; op++) {
      s->fm[2].ops[op].tl = 127;
      ym(s, 0, (uint8_t)(0x40 + MML_OP_ADDR_OFFSET[op] + 2), 127);
    }
  }
  /* With the operators as tracks, the hold is also the formants' silence
   * (fm3_op_tl): their levels follow LOAD A up and down. */
  int breath = s->fm3_ops && (value & 0x80) && ((s->reg27 ^ value) & 0x01);
  s->reg27 = value;
  ym(s, 0, 0x27, s->reg27);
  if (breath) recompose_fm3_ops(s);
}
static void write_timer_a(MMLSeq *s, int period) {
  period = clampi(period, 0, 1023); /* a curve past its ends (opcodes.md §8.2) */
  ym(s, 0, 0x24, (uint8_t)((period >> 2) & 0xff));
  ym(s, 0, 0x25, (uint8_t)(period & 0x03));
}

/* ── Sweep slots ──────────────────────────────────────────────────────────── */
/* A channel's sweep bank: the ten register channels (0-9) are their own, the three PCM
 * voices follow them (their loop points sweep like any other param), then
 * FM3's four operators (ids 16-19) — a glide on an fm3-N track bends that
 * operator alone. -1 = no bank. */
static int sweep_bank(int ch) {
  if (ch < 10) return ch;
  if (ch >= CH_PCM1 && ch <= CH_PCM3) return 10 + (ch - CH_PCM1);
  if (ch >= 16 && ch <= 19) return 13 + (ch - 16);
  return -1;
}
/* The inverse, for the frame loop. */
static int sweep_bank_ch(int bank) {
  if (bank < 10) return bank;
  if (bank < 13) return CH_PCM1 + (bank - 10);
  return 16 + (bank - 13);
}
/* The macro engine's channel index: 0-9 are their own, FM3's four operators
 * (ids 16-19) are 10-13. -1 = no macro engine (PCM). */
MML_HOT int macro_ch(int ch) {
  if (ch < 10) return ch;
  if (ch >= 16 && ch <= 19) return 10 + (ch - 16);
  if (ch >= CH_PCM1 && ch <= CH_PCM3) return 14 + (ch - CH_PCM1);
  return -1;
}
static int macro_ch_id(int mc) {
  return mc < 10 ? mc : mc < 14 ? 16 + (mc - 10) : CH_PCM1 + (mc - 14);
}
/* A song-wide target's own sweep slot, or -1 for a channel's target. */
static int global_sweep(int target) {
  if (target == T_MASTER) return 0;
  if (target == T_LFO_RATE) return 1;
  if (T_IS_VAL(target)) return 2 + (target - T_VAL0);
  if (target == T_NOISE_RATE) return 18;
  return -1;
}
static void start_sweep(MMLSeq *s, int ch, uint8_t target, uint8_t curve, int loop,
                        int from, int to, int len) {
  int g = global_sweep(target);
  MMLSweep *sw;
  if (g >= 0) {
    sw = &s->gsweeps[g];
    s->gsweep_live |= 1u << g;
  } else {
    int bank = sweep_bank(ch);
    if (bank < 0) return;
    MMLSweep *sl = s->sweeps[bank];
    int idx = -1;
    for (int i = 0; i < 2; i++)
      if (sl[i].active && sl[i].target == target) { idx = i; break; }
    if (idx < 0)
      for (int i = 0; i < 2; i++)
        if (!sl[i].active) { idx = i; break; }
    if (idx < 0) idx = 0; /* overflow: evict slot 0, deterministically */
    sw = &sl[idx];
    s->sweep_live |= 1u << bank;
  }
  sw->active = 1;
  sw->target = target;
  sw->curve_id = curve;
  sw->loop = (uint8_t)(loop ? 1 : 0);
  sw->from = from;
  sw->to = to;
  sw->len = (uint16_t)(len < 1 ? 1 : len);
  sw->frame = 0;
  sw->phase16 = 0;
  sw->step16 = sweep_step(len, loop);
}
static void stop_sweep(MMLSeq *s, int ch, uint8_t target) {
  int g = global_sweep(target);
  if (g >= 0) {
    s->gsweeps[g].active = 0;
    return;
  }
  int bank = sweep_bank(ch);
  if (bank < 0) return;
  for (int i = 0; i < 2; i++)
    if (s->sweeps[bank][i].active && s->sweeps[bank][i].target == target)
      s->sweeps[bank][i].active = 0;
}
/* A VOICE_SET is the burst of PARAM_SETs it folds (driver.md §10): like each
 * of them it ends the sweep on its target — the parameters a coalesced burst
 * always carries, FB to DT4 (0x10..0x35), in the bank the stream's PARAM_SET
 * would have used; SSG and AMEN a voice may omit, so theirs are left alone.
 * Mirrors drv-player _stopVoiceSweeps. */
static void stop_voice_sweeps(MMLSeq *s, int ch) {
  int bank = sweep_bank(ch);
  if (bank < 0) return;
  for (int i = 0; i < 2; i++)
    if (s->sweeps[bank][i].active && s->sweeps[bank][i].target >= 0x10 &&
        s->sweeps[bank][i].target <= 0x35)
      s->sweeps[bank][i].active = 0;
}
/* CLAIMING A CHANNEL WIPES ITS MODULATORS (driver.md §2.2). Macro binds and
 * sweeps are channel state, not track state, and nothing but the stream's own
 * MACRO_CLEAR ever cleared them — so an evicted track's macro went on playing
 * whoever took the channel, and so did its sweep. Stopping a track is
 * deliberately NOT this: a release-region macro (`:off`) runs entirely after
 * key-off and IS the decay tail. Claiming is the line, because the new owner is
 * a different part. */
static void clear_channel_modulators(MMLSeq *s, int ch) {
  int mc = macro_ch(ch);
  if (mc >= 0) {
    /* A PSG :vel release was the channel's decay, and silenced it at its
     * end: cut short, it would leave the tone at the level it had reached. */
    if (ch >= 6 && ch < 10 && !s->psg[ch - 6].keyed && s->psg[ch - 6].sounding &&
        s->macro_slot_count[mc])
      write_psg_att(s, ch - 6, 15);
    s->bind_count[mc] = 0;
    s->macro_slot_count[mc] = 0;
  }
  int bank = sweep_bank(ch);
  if (bank < 0) return;
  for (int i = 0; i < 2; i++) s->sweeps[bank][i].active = 0;
}

/* ── Macro engine (driver.md §13) ──────────────────────────────────────────
 * A macro is a per-frame value stream bound to a target. MACRO_SET binds it
 * (sticky, one bind per target), NOTE_ON re-instantiates every bind into a
 * fresh running slot, and step 3 advances each slot one frame.
 *
 * Descriptors are decoded from MACRO_TABLE when a note instantiates its slots,
 * into the slots (the values stay in the table, ROM on the target): the RAM
 * cost of a song is its running slots alone, and a step decodes nothing.
 */
static int macro_desc(const MMLSeq *s, int id, MMLMacro *m) {
  if (!s->macro_table || id < 0 || id >= (int)s->macro_count) return 0;
  const uint8_t *e = s->macro_table + 2 + (uint32_t)id * 8;
  uint32_t blob_base = 2 + (uint32_t)s->macro_count * 8;
  m->target = e[0];
  m->flags = e[1];
  m->step = e[2];
  m->loop_start = e[3];
  m->release = e[4];
  m->count = e[5];
  m->values = s->macro_table + blob_base + rd16(e, 6);
  /* Scaled macro (flags bit2): one value-slot id follows the values. */
  m->has_scale = (uint8_t)((m->flags & 4) != 0);
  m->scale_slot = m->has_scale ? m->values[(uint32_t)m->count * ((m->flags & 1) ? 2 : 1)] : 0;
  return 1;
}

/* A release from where the macro is (flags bit4): its :to, after the values
 * and the scale slot. */
static int macro_rel_to(const MMLMacro *m) {
  int wide = m->flags & 1;
  const uint8_t *p = m->values + ((uint32_t)m->count << wide) + m->has_scale;
  return wide ? (int16_t)rd16(p, 0) : (int8_t)p[0];
}

/* One sample. The hold sentinel (0x80 / 0x8000) means "no write this step" —
 * which is how a macro leaves a parameter alone without knowing its value. */
static int macro_value(const MMLMacro *m, int idx, int *hold) {
  *hold = 1;
  if (idx < 0 || idx >= (int)m->count) return 0;
  if (m->flags & 1) {
    uint16_t raw = rd16(m->values, (uint32_t)idx * 2);
    if (raw == 0x8000) return 0;
    *hold = 0;
    return (int16_t)raw;
  }
  uint8_t raw = m->values[idx];
  if (raw == 0x80) return 0;
  *hold = 0;
  return (int8_t)raw;
}

/* Whether a running level macro (:vel or :vol) on the channel will play a
 * release region at key-off — PSG key-off then leaves the level to it
 * (channel_off). */
static int vel_release_pending(const MMLSeq *s, int ch) {
  int mc = macro_ch(ch);
  if (mc < 0) return 0;
  for (int i = 0; i < s->macro_slot_count[mc]; i++) {
    const MMLMacroSlot *sl = &s->macro_slots[mc][i];
    const MMLMacro *d = &sl->d;
    /* ...or is playing it: a second key-off (a rest) must not cut it. */
    if (!d->values || (d->target != T_VEL && d->target != T_VOL)) continue;
    if (sl->state == MML_MACRO_RELEASE) return 1;
    if ((sl->state == MML_MACRO_RUN || sl->state == MML_MACRO_HOLD) && d->release != 0xff &&
        d->release < d->count)
      return 1;
  }
  return 0;
}

/* Scaled-macro sample (mmb.md §15): `(sample x depth) >> 8`, depth = the slot's low
 * byte. Magnitude-then-resign, so the truncation is toward zero and matches
 * sweep_value — all three players agree bit for bit. */
static int scale_macro_sample(int sample, int slot_value) {
  int depth = slot_value & 0xff;
  int a = sample < 0 ? -sample : sample;
  /* |sample| <= 32768 and depth <= 255: mulu.w, not a __mulsi3 call */
  int mag = a <= 0xffff ? (int)(mml_mulu((uint16_t)a, (uint16_t)depth) >> 8) : (a * depth) >> 8;
  return sample < 0 ? -mag : mag;
}

static int channel_keyed(const MMLSeq *s, int ch) {
  int op = fm3_op_for(s, ch);
  if (op) return (s->fm3_op_mask >> (op - 1)) & 0x10;
  if (ch < 6) return s->fm[ch].keyed;
  if (ch < 10) return s->psg[ch - 6].keyed;
  if (ch >= CH_PCM1 && ch <= CH_PCM3) return s->pcm[ch - CH_PCM1].keyed;
  return 0;
}

static void macro_bind(MMLSeq *s, int ch, uint8_t target, uint8_t macro_id) {
  ch = macro_ch(ch);
  if (ch < 0) return;
  for (int i = 0; i < s->bind_count[ch]; i++) {
    if (s->binds[ch][i].target == target) {
      s->binds[ch][i].macro_id = macro_id; /* replace in place: order is §13.3 */
      return;
    }
  }
  if (s->bind_count[ch] >= MML_MACRO_BINDS) return;
  s->binds[ch][s->bind_count[ch]].target = target;
  s->binds[ch][s->bind_count[ch]].macro_id = macro_id;
  s->bind_count[ch]++;
}
static void macro_unbind(MMLSeq *s, int ch, uint8_t target) {
  ch = macro_ch(ch);
  if (ch < 0) return;
  for (int i = 0; i < s->bind_count[ch]; i++) {
    if (s->binds[ch][i].target != target) continue;
    for (int k = i + 1; k < s->bind_count[ch]; k++) s->binds[ch][k - 1] = s->binds[ch][k];
    s->bind_count[ch]--;
    return;
  }
}
static int macro_bound(const MMLSeq *s, int ch, uint8_t target) {
  ch = macro_ch(ch);
  if (ch < 0) return 0;
  for (int i = 0; i < s->bind_count[ch]; i++)
    if (s->binds[ch][i].target == target) return 1;
  return 0;
}

/* A note on `ch`: each song word its last note's macro moved is the song's
 * again where this note has no macro on it (language.md §10). */
static void restore_song_words(MMLSeq *s, int ch) {
  static const uint8_t TARGET[3] = { T_MASTER, T_LFO_RATE, T_NOISE_RATE };
  for (int w = 0; w < 3 + 16; w++) {
    if (s->song_moved[w] != ch + 1) continue;
    int target = w < 3 ? TARGET[w] : T_VAL0 + (w - 3);
    if (macro_bound(s, ch, (uint8_t)target)) continue;
    param_set(s, ch, target, w == 0 ? s->master_song : w == 1 ? s->lfo_rate
              : w == 2 ? s->noise_rate : s->val_song[w - 3]);
  }
}

/* NOTE_ON re-instantiates every bind into a fresh slot, in bind order (§13.1).
 * `acc` is the note's track accumulator after its tick: a tick-clocked slot
 * counts the track's ticks from there (§13.2). */
static void macro_trigger(MMLSeq *s, int ch, uint16_t acc, const MMLTrack *t) {
  ch = macro_ch(ch);
  if (ch < 0) return;
  /* A ghost's note runs no macros: its binds come back at SE-end, and the
   * restore re-instantiates them as the note-on it is (ghost_restore). */
  if (s->ghost_on) return;
  s->mc_se[ch] = (uint8_t)(t && (t->flags & TRACK_FLAG_IS_SE) ? (t - s->trk) + 1 : 0);
  for (int i = 0; i < s->bind_count[ch]; i++) {
    MMLMacroSlot *sl = &s->macro_slots[ch][i];
    sl->macro_id = s->binds[ch][i].macro_id;
    sl->state = MML_MACRO_RUN;
    sl->dead = 0;
    sl->fresh = 1;
    sl->cursor = 0;
    sl->step_clock = 0;
    sl->acc = acc;
    sl->last = MML_MACRO_NONE;
    /* An empty attack/sustain (`[#rel …]`) writes nothing until key-off. */
    if (macro_desc(s, sl->macro_id, &sl->d)) {
      if (sl->d.release == 0) sl->state = MML_MACRO_HOLD;
    } else {
      sl->d.target = 0xff; /* an unknown id: no slot is a KEYON one, and step_macro ends it */
      sl->d.values = 0;
    }
  }
  s->macro_slot_count[ch] = s->bind_count[ch];
  if (s->bind_count[ch]) s->macro_live |= 1u << ch;
}

/* NOTE_SEMI apply: write the pitch register at (current note + semitones)
 * without touching the channel's sticky :pitch offset — a chiptune arpeggio is
 * a key-on offset, not a detune that should outlive the macro. `add` rides the
 * live offset instead of overriding it to 0. */
static void write_note_semi(MMLSeq *s, int ch, int semi, int add) {
  int op = fm3_op_for(s, ch);
  if (op) {
    write_fm3_op_pitch(s, op, s->fm3_op_note[op - 1] + semi,
                       add ? s->fm3_op_cents[op - 1] : 0);
  } else if (ch < 6) {
    write_fm_pitch(s, ch, s->fm[ch].current_note + semi, add ? s->fm[ch].pitch_cents : 0);
  } else if (ch < 10) {
    int p = ch - 6;
    if (p < 3) write_psg_pitch(s, p, s->psg[p].current_note + semi, add ? s->psg[p].pitch_cents : 0);
  }
}

/* KEYON retrigger (driver.md §13): re-attack the note. Restart the channel's
 * envelope macros — level and timbre, the soft envelope — and, on FM, re-key
 * the hardware EG. PSG has no hardware EG, so there the macro restart is the
 * whole effect. :pitch and :semi run on: a retriggered arp keeps its place;
 * so does :pan, a place rather than an envelope. */
/* A channel's frame share of ticks for a tick-clocked macro (§13.2): the
 * song's, or that of the effect part whose note triggered the macros. */
static uint16_t chan_frame_inc(const MMLSeq *s, int mc) {
  uint8_t k = s->mc_se[mc];
  return k ? s->trk[k - 1].inc : s->frame_inc;
}

static void keyon_retrigger(MMLSeq *s, int ch, int restart, const MMLMacroSlot *src, int src_step) {
  int mc = macro_ch(ch);
  for (int i = 0; restart && mc >= 0 && i < s->macro_slot_count[mc]; i++) {
    MMLMacroSlot *sl = &s->macro_slots[mc][i];
    if (sl->dead) continue;
    const MMLMacro *d = &sl->d;
    if (!d->values || d->target == T_KEYON ||
        d->target == T_NOTE_SEMI || d->target == T_NOTE_PITCH || d->target == T_PAN)
      continue;
    sl->cursor = 0;
    sl->step_clock = 0;
    sl->state = MML_MACRO_RUN;
    /* A tick clock restarts on the retrigger's tick: the KEYON slot (tick
     * clocked, stepped first this frame) is that many ticks past it, which
     * this slot's own step then takes up, less the frame's share it adds. */
    if (src && (d->flags & 8)) {
      int past = src_step - src->step_clock;
      if (past < 0) past = 0;
      sl->acc = (uint16_t)(src->acc + (past << 8) - chan_frame_inc(s, mc));
    }
  }
  int op = fm3_op_for(s, ch);
  if (op) {
    fm3_key_op(s, op, 0);
    fm3_key_op(s, op, 1);
  } else if (ch < 6) {
    key_off(s, ch);
    key_on(s, ch);
  } else if (ch >= CH_PCM1 && ch <= CH_PCM3) {
    /* PCM re-attacks by playing the blob from its start — once the frame's
     * level steps are in, so the START carries the restarted envelope's
     * level (step_channel_macros). */
    s->pcm[ch - CH_PCM1].retrig = 1;
  }
}

/* One step's sample of a running slot: write values[cursor] (skipping the
 * hold sentinel) and advance by the region rules. Returns 1 when the slot is
 * finished. */
static int macro_sample(MMLSeq *s, int ch, MMLMacroSlot *sl, const MMLMacro *d, int keyed) {
  if (sl->state == MML_MACRO_HOLD) return 0; /* one-shot: hold, await key-off */
  if (sl->state == MML_MACRO_TAIL) {
    if (d->target == T_KEYON) channel_off(s, ch); /* the echo tail's last tap ends */
    else if (!keyed && ch >= 6 && ch < 10 && s->psg[ch - 6].sounding) write_psg_att(s, ch - 6, 15);
    else if (!keyed && fm3_op_for(s, ch)) { /* a CSM operator's release was its decay (§9) */
      int op = fm3_op_for(s, ch);
      s->fm3_op_sound &= (uint8_t)~(0x10 << (op - 1));
      write_fm3_op_tl(s, op);
    }
    return 1;
  }

  int hold;
  int v = macro_value(d, (int)sl->cursor, &hold);
  if (!hold) {
    /* A release from where the macro is (flags bit4): the step is the share
     * still to go of the way from that value to :to — r/128, or r/32768 on an
     * i16 macro — toward zero. */
    if (sl->state == MML_MACRO_RELEASE && (d->flags & 16)) {
      int to = macro_rel_to(d), span = sl->last - to;
      /* |span| fits 16 bits, r 15: one mulu.w. */
      int mag = (int)(mml_mulu((uint16_t)(span < 0 ? -span : span), (uint16_t)v) >> ((d->flags & 1) ? 15 : 7));
      v = to + (span < 0 ? -mag : mag);
    } else {
      sl->last = (int16_t)v;
    }
    if (d->has_scale) v = scale_macro_sample(v, read_slot(s, d->scale_slot));
    int add = (d->flags & 2) != 0;
    if (d->target == T_NOTE_SEMI) {
      write_note_semi(s, ch, v, add);
    } else if (d->target == T_KEYON) {
      /* The first sample lands in the note's own frame, where the note has
       * just attacked — re-attacking there is a write with nothing behind it,
       * so a leading nonzero step is a no-op (ir-player skips the t=0 sample
       * the same way). Later steps are the roll. */
      /* After key-off (an echo tail) the envelopes play their release through
       * the taps: only the EG re-keys. */
      if (v != 0 && !sl->fresh)
        keyon_retrigger(s, ch, sl->state != MML_MACRO_RELEASE, (d->flags & 8) ? sl : 0, d->step);
    } else if (d->target == T_NOTE_PITCH) {
      /* Pitch macro: write the register every frame but never store back to
       * pitch_cents, which holds the :pitch directive's base. An override macro
       * that clobbered it would leave a residual detune on every later note. */
      int op = fm3_op_for(s, ch);
      if (op) {
        int base = add ? s->fm3_op_cents[op - 1] : 0;
        write_fm3_op_pitch(s, op, s->fm3_op_note[op - 1], base + v);
      } else if (ch < 6) {
        int base = add ? s->fm[ch].pitch_cents : 0;
        write_fm_pitch(s, ch, s->fm[ch].current_note, base + v);
      } else if (ch - 6 < 3) {
        int p = ch - 6;
        int base = add ? s->psg[p].pitch_cents : 0;
        write_psg_pitch(s, p, s->psg[p].current_note, base + v);
      }
    } else {
      param_set_ex(s, ch, d->target, v, 1); /* the macro owns the envelope */
    }
  }
  sl->fresh = 0;
  if (sl->state == MML_MACRO_RUN) {
    sl->cursor++;
    int sustain_end = d->release == 0xff ? d->count : d->release;
    if (sl->cursor >= (uint16_t)sustain_end) {
      if (d->loop_start != 0xff) sl->cursor = d->loop_start; /* sustain loop */
      else sl->state = MML_MACRO_HOLD;                     /* hold last value */
    }
  } else {
    sl->cursor++;
    if (sl->cursor >= (uint16_t)d->count) { /* release finished */
      /* A PSG level release was the decay: silence the channel a step on. A
       * KEYON release (an echo tail) re-keyed the channel: key it off a step
       * after its last tap, as the note's gate would. */
      if (((d->target == T_VEL || d->target == T_VOL) && !keyed &&
           ((ch >= 6 && ch < 10) || (fm3_op_for(s, ch) && (s->reg27 & 0x80)))) ||
          d->target == T_KEYON) {
        sl->state = MML_MACRO_TAIL;
        return 0;
      }
      return 1;
    }
  }
  return 0;
}

/* One running slot, one frame. Returns 1 when the slot is finished.
 * Regions (mmb.md §15): attack [0..loop_start), sustain [loop_start..release)
 * cycled while keyed, release [release..count) once after key-off.
 *
 * The clock is frames, or (flags bit3) the ticks of the note's track: the
 * slot runs its own copy of the track's accumulator from the note's tick, so
 * its steps land on the track's beat grid whatever the tempo, and keep
 * counting through a held note. step_clock is then ticks to the next step;
 * a frame that crosses several steps takes each in turn. */
static int step_macro(MMLSeq *s, int ch, int mc, MMLMacroSlot *sl, int keyed) {
  const MMLMacro *d = &sl->d;
  if (!d->values) return 1;
  /* Key-off leaves attack/sustain for the release region — or ends the slot. */
  if ((sl->state == MML_MACRO_RUN || sl->state == MML_MACRO_HOLD) && !keyed) {
    if (d->release != 0xff && d->release < d->count) {
      sl->state = MML_MACRO_RELEASE;
      sl->cursor = d->release;
      sl->step_clock = 0; /* release[0] fires on the key-off frame */
      /* A release from where the macro is starts from its last value (none
       * yet: from its end); `last` holds it through the release. */
      if ((d->flags & 16) && sl->last == MML_MACRO_NONE) sl->last = (int16_t)macro_rel_to(d);
      /* ...and a tick clock restarts from the key-off's tick: this frame's
       * ticks after it, less the share the next line adds back. */
      if (d->flags & 8)
        sl->acc = (uint16_t)(s->off_acc[mc] - chan_frame_inc(s, mc));
    } else if (d->release != 0xff || d->target == T_VEL || d->target == T_VOL || d->target == T_KEYON) {
      return 1; /* an empty release section, or none on a level or a :keyon: it ends here */
    } else {
      /* No release section on a pitch or timbre word: the key-off is not its
       * — a vibrato runs on through the release, until the channel's next
       * note re-instantiates its slots (driver.md §13.2). */
      keyed = 1;
    }
  }
  if (d->flags & 8) {
    /* The note's own frame already holds its ticks after the note. */
    if (!sl->fresh) sl->acc = (uint16_t)(sl->acc + chan_frame_inc(s, mc));
    int ticks = sl->acc >> 8;
    sl->acc &= 0xff;
    int n = 0;
    if (sl->step_clock <= 0) { /* due now: the note, a retrigger, the release */
      n = 1;
      sl->step_clock = d->step;
    }
    sl->step_clock = (int16_t)(sl->step_clock - ticks);
    while (sl->step_clock <= 0) {
      n++;
      sl->step_clock = (int16_t)(sl->step_clock + d->step);
    }
    for (; n > 0; n--)
      if (macro_sample(s, ch, sl, d, keyed)) return 1;
    return 0;
  }
  if (sl->step_clock > 0) {
    sl->step_clock--;
    return 0;
  }
  int held = sl->state == MML_MACRO_HOLD || sl->state == MML_MACRO_TAIL;
  if (macro_sample(s, ch, sl, d, keyed)) return 1;
  if (!held) sl->step_clock = (int16_t)(d->step - 1);
  return 0;
}

/* One channel's running slots, one step. Split out of process_macros because a
 * note-on past sub-tick 0 has to step its own channel on the spot (§3.5). */
static void step_channel_macros(MMLSeq *s, int ch) {
  int mc = macro_ch(ch);
  if (mc < 0) return;
  int n = s->macro_slot_count[mc];
  if (!n) return;
  int keyed = channel_keyed(s, ch);
  int dead = 0;
  MMLPcmVoice *pv = ch >= CH_PCM1 && ch <= CH_PCM3 ? &s->pcm[ch - CH_PCM1] : 0;
  uint8_t started = 0;
  /* A KEYON step can reach back into this array (keyon_retrigger), so slots
   * are marked dead in place and compacted only after the whole pass. The
   * KEYON slots step first, so an envelope a retrigger restarts takes its
   * first step in the retrigger's own frame, whatever the bind order. */
  /* The KEYON pass only when the channel has a KEYON slot: nothing else sets
   * a PCM retrig (keyon_retrigger is its one writer), so a pass that would
   * only skip every slot is skipped whole. */
  int first = 1;
  for (int i = 0; i < n; i++)
    if (s->macro_slots[mc][i].d.target == T_KEYON) { first = 0; break; }
  for (int pass = first; pass < 2; pass++) {
    /* A PCM retrigger's START carries the level its frame's steps set: they
     * compose as for a voice not yet started, and send no PCM_VOL of their own. */
    if (pass == 1 && pv && pv->retrig) {
      started = pv->started;
      pv->started = 0;
    }
    for (int i = 0; i < n; i++) {
      MMLMacroSlot *sl = &s->macro_slots[mc][i];
      int is_keyon = sl->d.target == T_KEYON;
      if (sl->dead || is_keyon != (pass == 0)) continue;
      if (step_macro(s, ch, mc, sl, keyed)) {
        sl->dead = 1;
        dead = 1;
      }
    }
  }
  if (pv && pv->retrig) {
    pv->retrig = 0;
    pv->started = started;
    pcm_restart(s, ch - CH_PCM1);
  }
  if (!dead) return;
  int w = 0;
  for (int i = 0; i < n; i++) {
    if (s->macro_slots[mc][i].dead) continue;
    if (w != i) s->macro_slots[mc][w] = s->macro_slots[mc][i];
    w++;
  }
  s->macro_slot_count[mc] = (uint8_t)w;
}

static void process_macros(MMLSeq *s) {
  for (uint32_t live = s->macro_live, mc = 0; live; live >>= 1, mc++) {
    if (!(live & 1)) continue;
    if (s->macro_slot_count[mc]) step_channel_macros(s, macro_ch_id((int)mc));
    if (!s->macro_slot_count[mc]) s->macro_live &= ~(1u << mc);
  }
}

/* ── PCM voices (driver.md §14) ────────────────────────────────────────────
 * The 68k resolves a note into window addresses the engine acts on with no
 * arithmetic: where the blob is, where the voice wraps (END) and where it goes
 * then (WRAP). It never touches a sample byte and keeps no position — the
 * engine owns the pointer. The loop and shot contracts are
 * live/src/driver/pcm-model.js, whose pcmNotePoints / pcmLoopPoints / pcmRangePoints
 * these twin.
 */
static const uint8_t *find_sample(const MMLSeq *s, int id) {
  /* The first entry with this id, from the index the load built; 0xff is
   * "none" or entry 255, which the scan tells apart. */
  if (!s->sample_entries || id < 0 || id > 255) return 0;
  if (s->sample_index[id] != 0xff) return s->sample_entries + (uint32_t)s->sample_index[id] * MML_SAMPLE_ENTRY;
  for (uint16_t i = 0; i < s->sample_count; i++) {
    const uint8_t *e = s->sample_entries + (uint32_t)i * MML_SAMPLE_ENTRY;
    if (e[0] == (uint8_t)id) return e;
  }
  return 0;
}

/* A shot over the range [ls, le) baked bytes, widened to whole blocks — the
 * start down, the end up — so it plays at least its range, and the whole blob
 * when the range is the whole sample:
 *   ls' = 16·floor(ls/16) within 0..len−16;  le' = 16·ceil(le/16) within ls'+16..len
 * exactly pcmRangePoints. */
static void pcm_range_points(uint16_t src, uint32_t len, uint32_t ls, uint32_t le,
                             uint16_t *start, uint16_t *end, uint16_t *wrap) {
  uint32_t ls2 = (ls >> 4) << 4;
  if (ls2 > len - MML_PCM_BLOCK) ls2 = len - MML_PCM_BLOCK;
  uint32_t le2 = ((le + 15) >> 4) << 4;
  if (le2 > len) le2 = len;
  if (le2 < ls2 + MML_PCM_BLOCK) le2 = ls2 + MML_PCM_BLOCK;
  *start = (uint16_t)(src + ls2);
  *end = (uint16_t)(src + le2 - MML_PCM_BLOCK);
  *wrap = MML_PCM_SILENCE;
}

/* A loop over [ls, le) baked bytes, rounded to whole blocks so every pass
 * plays [ls', le') after a first pass from the note's start up to le':
 *   le' = 16·round(le/16) within 16..len;  ls' = le' − 16·max(1, round((le−ls)/16)), ≥ 0
 * round is half-up, (x + 8) >> 4 — exactly pcmLoopPoints. */
static void pcm_loop_points(uint16_t src, uint32_t len, uint32_t ls, uint32_t le,
                            uint16_t *end, uint16_t *wrap) {
  uint32_t le2 = ((le + 8) >> 4) << 4;
  if (le2 > len) le2 = len;
  if (le2 < MML_PCM_BLOCK) le2 = MML_PCM_BLOCK;
  uint32_t span = le > ls ? ((le - ls + 8) >> 4) << 4 : 0;
  if (span < MML_PCM_BLOCK) span = MML_PCM_BLOCK;
  uint32_t ls2 = le2 > span ? le2 - span : 0;
  *end = (uint16_t)(src + le2 - MML_PCM_BLOCK);
  *wrap = (uint16_t)(src + ls2);
}

/* Send END/WRAP, but only when they actually moved. A swept loop point is
 * recomputed every frame and mostly lands inside the same 16-byte block, and an
 * unguarded RETARGET would spend six bytes of the slot on it sixty times a
 * second — starving the register writes it shares the slot with. */
static void pcm_retarget(MMLSeq *s, int vi, uint16_t end, uint16_t wrap) {
  MMLPcmVoice *v = &s->pcm[vi];
  if (v->sent_pts && end == v->sent_end && wrap == v->sent_wrap) return;
  uint8_t c[6];
  c[0] = PCM_RETARGET;
  c[1] = (uint8_t)vi;
  put16(c + 2, end);
  put16(c + 4, wrap);
  pcm_emit(s, c, 6);
  v->sent_end = end;
  v->sent_wrap = wrap;
  v->sent_pts = 1;
}

static uint32_t clampu(uint32_t x, uint32_t lo, uint32_t hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

/* The engine's START/END/WRAP for what the voice plays now, from its four
 * points clamped to rs ≤ ls ≤ le ≤ re within the blob: a shot, and a loop
 * note once released, the range once; a held loop note from the range's start
 * into its loop — exactly pcmNotePoints. */
static void pcm_points(const MMLPcmVoice *v, uint16_t *start, uint16_t *end, uint16_t *wrap) {
  uint32_t len = v->len;
  uint32_t re = v->r_kind == T_RANGE_END ? v->r_bound : v->rs + v->r_bound;
  uint32_t ls = v->ls_set ? v->ls : v->rs;
  uint32_t le = v->l_kind == T_LOOP_END ? v->l_bound
              : v->l_kind == T_LOOP_LEN ? ls + v->l_bound : re;
  uint32_t RS = clampu(v->rs, 0, len), RE = clampu(re, RS, len);
  if (!v->looping) {
    pcm_range_points(v->src, len, RS, RE, start, end, wrap);
    return;
  }
  uint32_t LS = clampu(ls, RS, RE), LE = clampu(le, LS, RE);
  pcm_loop_points(v->src, len, LS, LE, end, wrap);
  uint32_t s0 = (RS >> 4) << 4, lw = (uint16_t)(*wrap - v->src);
  *start = (uint16_t)(v->src + (s0 < lw ? s0 : lw));
}

/* The live points → the engine's END/WRAP. The pointer is the engine's, so a
 * moved start reaches only the next START. */
static void pcm_apply_loop(MMLSeq *s, int vi) {
  MMLPcmVoice *v = &s->pcm[vi];
  if (!v->started) return;
  uint16_t start, end, wrap;
  pcm_points(v, &start, &end, &wrap);
  pcm_retarget(s, vi, end, wrap);
}

/* A `:mode gate` note's cut: END at the window's start, which every pointer
 * is past, and WRAP to silence — the voice parks at its next block edge. */
static void pcm_cut(MMLSeq *s, int vi) {
  MMLPcmVoice *v = &s->pcm[vi];
  if (!v->started) return;
  v->looping = 0;
  pcm_retarget(s, vi, MML_PCM_WINDOW, MML_PCM_SILENCE);
}

/* `loop`: the NOTE loops (`:mode loop`, PCM_NOTE_ON's note bit 7); a shot
 * plays the range once. Every entry carries a range — the def's, or the whole
 * sample — and a loop, the def's or the range, so a note always has both. */
static void pcm_note_on(MMLSeq *s, int channel_id, int sample_id, int loop) {
  int vi = channel_id - CH_PCM1;
  if (vi < 0 || vi >= MML_PCM_VOICES) return;
  restore_song_words(s, channel_id);
  const uint8_t *e = find_sample(s, sample_id);
  if (!e) return;
  uint32_t len = rd32(e, 8);
  if (len == 0) return;
  MMLPcmVoice *v = &s->pcm[vi];
  /* Same per-note velocity restore as the FM/PSG note_on (driver.md §7.1).
   * The level is composed as for a voice that never started: the START
   * below carries it, so a PCM_VOL ahead of it would be spent for nothing. */
  restore_level_base(s, channel_id, T_VEL, -1);
  restore_level_base(s, channel_id, T_VOL, -1);
  v->started = 0;
  pcm_compose_shift(s, vi);
  /* A PCM note takes fm6 as the DAC: $2B on, an ordinary register write, where
   * it is off (its first note, or after an fm6 note took it: key_on). */
  if (!s->pcm_dac_on) {
    s->pcm_dac_on = 1;
    ym(s, 0, 0x2b, 0x80);
  }
  uint32_t abs = s->sample_rom_base + s->sample_blob_base + rd32(e, 4);
  v->started = 1;
  v->looping = (uint8_t)(loop != 0);
  v->bank = (uint16_t)(abs >> 15);
  v->src = (uint16_t)(MML_PCM_WINDOW + (abs & 0x7fff));
  v->len = (uint16_t)len;
  /* The def's points, with the track's own writes laid over them. A def's
   * bound is a length from the start it pairs with, so a track's start slides
   * it, as a write during the note would (the point param path). */
  uint8_t flags = e[1];
  uint32_t drs = rd16(e, 16), dre = rd16(e, 18), dls = rd16(e, 20), dle = rd16(e, 22);
  v->rs = v->o_has_rs ? v->o_rs : drs;
  if (v->o_r_kind) { v->r_kind = v->o_r_kind; v->r_bound = v->o_r_bound; }
  else { v->r_kind = T_RANGE_LEN; v->r_bound = dre > drs ? dre - drs : 0; }
  v->ls_set = (uint8_t)(v->o_has_ls || (flags & SF_LOOP_START));
  v->ls = v->o_has_ls ? v->o_ls : dls;
  if (v->o_l_kind) { v->l_kind = v->o_l_kind; v->l_bound = v->o_l_bound; }
  else if (flags & SF_LOOP_END) {
    uint32_t from = (flags & SF_LOOP_START) ? dls : drs;
    v->l_kind = T_LOOP_LEN;
    v->l_bound = dle > from ? dle - from : 0;
  } else v->l_kind = 0;
  v->keyed = 1;
  v->retrig = 0;
  pcm_restart(s, vi);
}

/* START the voice at the level and points it holds now: a note-on, and a
 * :keyon retrigger, which after a loop's release plays the range once, as the
 * released note would. */
static void pcm_restart(MMLSeq *s, int vi) {
  MMLPcmVoice *v = &s->pcm[vi];
  if (!v->started) return;
  uint16_t start, end, wrap;
  pcm_points(v, &start, &end, &wrap);
  uint8_t c[11];
  c[0] = s->pcm_banked ? PCM_START_BANKED : PCM_START;
  c[1] = (uint8_t)vi;
  c[2] = pcm_shift_byte(v);
  put16(c + 3, start);
  put16(c + 5, end);
  put16(c + 7, wrap);
  put16(c + 9, v->bank);
  pcm_emit(s, c, s->pcm_banked ? 11 : 9);
  v->sent_shift = c[2];
  v->sent_end = end;
  v->sent_wrap = wrap;
  v->sent_pts = 1;
}


/* ── VOICE_SET (driver.md §10) ──────────────────────────────────────────────
 * Apply a 29-byte VOICE_TABLE entry (or an SE snapshot's patch, which has the
 * same shape): the register-order block that a
 * full-voice PARAM_SET burst was coalesced into. Change-only is taken against
 * the STRUCTURED shadow, not the register shadow — the burst only wrote a
 * register some PARAM_SET touched, so e.g. $90/SSG (which the neutral patch
 * never writes) has to stay unwritten when the voice omits it. The old byte is
 * derived from the current op fields before they are overwritten.
 */
static void apply_patch(MMLSeq *s, int ch, const uint8_t *e) {
  MMLFmCh *c = &s->fm[ch];
  uint8_t port = ch >= 3 ? 1 : 0, off = mod3(ch);
  /* TL goes out COMPOSED, not raw — op_level() holds that rule (§7). Raw would
   * step the level by up to +10 dB on whatever note is still sounding:
   * inaudible at track start (a start silences the channel's owner) but
   * audible at every loop point and every mid-song patch change that
   * re-applies a voice.
   * The voice's own algorithm is passed in, because it decides the carriers
   * here even though its $B0 still goes out last. */
  for (int op = 0; op < 4; op++) {
    MMLOp *o = &c->ops[op];
    uint8_t oo = (uint8_t)(MML_OP_ADDR_OFFSET[op] + off);
    uint8_t b;
    b = e[0 + op];
    if (b != enc_30(o)) ym(s, port, (uint8_t)(0x30 + oo), b);
    o->dt = dt_from_reg((uint8_t)(b >> 4));
    o->mul = (uint8_t)(b & 0x0f);
    o->voiced_tl = e[4 + op];
    b = op_level(s, ch, op, e[28]);
    if (b != o->tl) ym(s, port, (uint8_t)(0x40 + oo), b);
    o->tl = b;
    b = e[8 + op];
    if (b != (uint8_t)((o->rs << 6) | o->ar)) ym(s, port, (uint8_t)(0x50 + oo), b);
    o->rs = (uint8_t)((b >> 6) & 3);
    o->ar = (uint8_t)(b & 0x1f);
    b = e[12 + op];
    if (b != enc_60(o)) ym(s, port, (uint8_t)(0x60 + oo), b);
    o->amen = (uint8_t)((b >> 7) & 1);
    o->dr = (uint8_t)(b & 0x1f);
    b = e[16 + op];
    if (b != o->d2r) ym(s, port, (uint8_t)(0x70 + oo), b);
    o->d2r = (uint8_t)(b & 0x1f);
    b = e[20 + op];
    if (b != enc_80(o)) ym(s, port, (uint8_t)(0x80 + oo), b);
    o->sl = (uint8_t)((b >> 4) & 0x0f);
    o->rr = (uint8_t)(b & 0x0f);
    b = e[24 + op];
    if (b != o->ssg) ym(s, port, (uint8_t)(0x90 + oo), b);
    o->ssg = (uint8_t)(b & 0x0f);
  }
  uint8_t b0 = e[28];
  if (b0 != (uint8_t)((c->feedback << 3) | c->algorithm))
    ym(s, port, (uint8_t)(0xb0 + off), b0);
  c->feedback = (uint8_t)((b0 >> 3) & 7);
  c->algorithm = (uint8_t)(b0 & 7);
}

static void voice_set(MMLSeq *s, int ch, uint8_t voice_id) {
  if (ch >= 16 && ch <= 19) ch = 2; /* an operator track's patch is CH3's */
  if (ch >= 6 || voice_id >= s->voice_count) return;
  apply_patch(s, ch, s->voices + (uint32_t)voice_id * 29);
}

/* ── Note on (opcodes.md §3.1) ─────────────────────────────────────────────── */
/* The stream's PARAM_SET VEL: the base and the live value, no write — the
 * next note_on composes it (driver.md §7.1). */
static void store_vel(MMLSeq *s, int ch, int value) {
  /* Only the base: the sounding note keeps its velocity (a vol or master
   * change recomposes it with that), and the next note_on takes the base up. */
  /* The stream's vel is in eighths (driver.md §7.1). */
  uint8_t v = (uint8_t)clampi(value, 0, VEL_MAX);
  int op = fm3_op_for(s, ch);
  if (op) s->fm3_op_vel_base[op - 1] = v;
  else if (ch < 6) s->fm[ch].vel_base = v;
  else if (ch < 10) s->psg[ch - 6].vel_base = v;
  else if (ch >= CH_PCM1 && ch <= CH_PCM3) s->pcm[ch - CH_PCM1].vel_base = v;
}

/* `ex_vel` < 0 means "no per-note velocity" — take the sticky base. */
/* The pitch a note sounds from its key-on (driver.md §13.1). A NOTE_PITCH
 * sweep (a glide) and the bound :semi / :pitch macros write this frame's pitch
 * in step 3, after the key-on — so the note-on writes that pitch itself, and
 * the key-on never sounds the plain note first; step 3 then writes the same.
 * The sweep's value is the one step 3 is about to write (at sub-tick 0 only:
 * past it, step 3 has run and `cents` already holds what it wrote); the
 * macros' is their first sample, the later bind winning as in step 3. As
 * restore_level_base does for a level. Mirrors drv-player.js _onsetPitch. */
static void onset_pitch(MMLSeq *s, int ch, int *note, int *cents) {
  int bank = sweep_bank(ch);
  for (int i = 0; s->sub == 0 && bank >= 0 && i < 2; i++) {
    const MMLSweep *sw = &s->sweeps[bank][i];
    if (!sw->active || sw->target != T_NOTE_PITCH) continue;
    *cents = (!sw->loop && sw->frame >= sw->len - 1)
                 ? sw->to
                 : sweep_value(sw->from, sw->to, curve_unit8(s, sw->curve_id, sw->phase16 >> 8));
  }
  int base = *cents, n0 = *note;
  int mc = macro_ch(ch);
  for (int i = 0; mc >= 0 && i < s->bind_count[mc]; i++) {
    int tg = s->binds[mc][i].target;
    if (tg != T_NOTE_SEMI && tg != T_NOTE_PITCH) continue;
    MMLMacro d;
    int hold = 1;
    if (!macro_desc(s, s->binds[mc][i].macro_id, &d) || d.release == 0) continue;
    int v = macro_value(&d, 0, &hold);
    if (hold) continue;
    if (d.has_scale) v = scale_macro_sample(v, read_slot(s, d.scale_slot));
    int add = (d.flags & 2) != 0;
    if (tg == T_NOTE_SEMI) {
      *note = n0 + v;
      *cents = add ? base : 0;
    } else {
      *note = n0;
      *cents = (add ? base : 0) + v;
    }
  }
}

static void note_on(MMLSeq *s, MMLTrack *t, int note, int32_t dur, int32_t ex_gate,
                    int has_ex_gate, int legato, int ex_vel) {
  int ch = t->channel_id;
  int fm3op = fm3_op_for(s, ch);
  if (!fm3op && ch > CH_PCM3) return; /* no such channel: timeline only */
  /* Every note starts from the score's velocity (driver.md §7.1). The stream
   * carries VEL as change-only sticky state, so once a macro has driven the
   * live vel nothing is left to re-assert it — without this copy the macro's
   * last sample would be the channel's velocity for the rest of the song,
   * which is how a level macro anywhere in a loop left every following note at
   * full volume. ir-player does the same with `regs.vel = noteVel`. */
  restore_level_base(s, ch, T_VEL, ex_vel);
  restore_level_base(s, ch, T_VOL, -1); /* and the fader (§7.2) */
  restore_song_words(s, ch);
  if (fm3op) {
    /* FM3 independent-OP: the F-number came from the preceding FM3_OP_PITCH.
     * The patch is the shared CH3's, but the LEVEL is this operator's own and
     * is recomposed on every note, so a level change between notes always
     * lands — exactly as a channel's carriers are (§13.4). */
    write_fm3_op_tl(s, fm3op);
    fm3_key_op(s, fm3op, 1);
  } else if (ch < 6) {
    MMLFmCh *c = &s->fm[ch];
    c->current_note = (uint8_t)note;
    /* Carrier TL is recomposed on every note, so a level change between notes
     * always lands (matching the IR player). */
    recompose_carriers(s, ch);
    int n = note, cents = c->pitch_cents;
    onset_pitch(s, ch, &n, &cents);
    write_fm_pitch(s, ch, n, cents);
    if (!legato) key_on(s, ch);
  } else if (ch < 10) {
    int pc = ch - 6;
    MMLPsgCh *st = &s->psg[pc];
    st->current_note = (uint8_t)note;
    if (!legato) st->keyed = 1;
    if (pc == 3) {
      write_noise_cfg(s);
    } else {
      int n = note, cents = st->pitch_cents;
      onset_pitch(s, ch, &n, &cents);
      write_psg_pitch(s, pc, n, cents);
    }
    /* Legato keeps the tone sounding — the attenuation IS the PSG's key — but a
     * silent channel still has to start its attenuation. */
    if (!legato || !st->sounding) write_psg_att(s, pc, psg_att(s, st->vel, st->vol));
  }

  /* Re-trigger the channel's bound macros (driver.md §13.1). Their first step
   * fires this frame in step 3, overriding the note-on's base level. */
  if (fm3op || ch < 10) {
    macro_trigger(s, ch, t->acc, t);
    /* Past the frame's first sub-tick the step pass has already run, so the
     * first step fires HERE instead (§3.5). §13.1 requires it in the same frame
     * and after the note-on; leaving it to sub-tick 0 of the next frame would
     * invert that order. A channel that stepped at sub-tick 0 and then takes a
     * note-on steps twice in the frame — correct, because the note-on
     * re-instantiated the macros: those are two different instances. */
    if (s->sub > 0) step_channel_macros(s, ch);
  }

  int gate = fm3op ? 8 : ch < 6 ? s->fm[ch].gate : ch < 10 ? s->psg[ch - 6].gate : 8;
  if (dur == 0) {
    t->held = 1; /* len 0: an indefinite hold, the dispatcher waits for KEY_OFF */
    t->gate_left = -1;
    return;
  }
  t->wait = dur;
  t->keyed_now = 1;
  t->off_next = 0; /* this note-on keys the channel; an off held for the last is moot */
  if (has_ex_gate && ex_gate == 0) {
    /* gate 0: the note holds until a runtime KEY_OFF or the next note, and the
     * track keeps time by its length (language.md §17). */
    t->gate_left = -1;
    t->pending_off = 0;
  } else if (has_ex_gate) {
    /* Absolute ticks from note-on. Counts across TIE segments (a tie extends
     * `wait` and never touches this), so a gate outlasting its own note keys
     * off mid-tie rather than being clamped to the first segment. */
    t->gate_left = ex_gate;
    t->pending_off = 0;
  } else if (gate < 8) {
    int32_t g = (dur <= 0x7fff ? mml_muls((int16_t)dur, (int16_t)gate) : dur * gate) >> 3;
    t->gate_left = g < 1 ? 1 : g;
    t->pending_off = 0;
  } else {
    t->gate_left = -1;
    t->pending_off = 1; /* full gate: key-off waits on the next event */
  }
}

/* ── Dispatch ─────────────────────────────────────────────────────────────── */
typedef struct {
  int32_t ticks;
  uint32_t next;
} MMLDur;
static MMLDur read_dur(const uint8_t *b, uint32_t o) {
  MMLDur d;
  if (b[o] == DUR_HOLD) {
    d.ticks = 0;
    d.next = o + 1;
  } else if (b[o] == DUR_EXT) {
    d.ticks = b[o + 1] | (b[o + 2] << 8);
    d.next = o + 3;
  } else {
    d.ticks = b[o];
    d.next = o + 1;
  }
  return d;
}

static void reclaim_se(MMLSeq *s, MMLTrack *se);
/* CH3 — the shared channel 2 and the operator ids 16-19 — is one channel its
 * tracks share, so the ownership rule leaves it alone; an effect never plays
 * there (the compiler refuses it, E_SE_PART). */
static int ch3_group(int ch) { return ch == 2 || (ch >= 16 && ch <= 19); }
/* The channels a track owns, which an effect displaces it from into a ghost
 * (driver.md §2.5): the register channels but CH3, and the PCM voices — and
 * a channel's place among the ghosts. */
static int owned_ch(int ch) { return (ch < 10 && !ch3_group(ch)) || (ch >= CH_PCM1 && ch <= CH_PCM3); }
static int ghost_ix(int ch) { return ch < 10 ? ch : 10 + ch - CH_PCM1; }
/* A displaced part's channel (§2.5), defined with the SE code below. */
static void ghost_swap(MMLSeq *s, int ch);
static int ghost_in(MMLSeq *s, const MMLTrack *t);
static void ghost_out(MMLSeq *s, int ch);

/* The channel a track's word writes: its own, but a pcm track's PAN — the
 * song's is fm6's (the DAC comes out on its L / R, driver.md §14); an
 * effect's is its own, the DAC's while it plays (se_pan). */
static int param_ch(const MMLTrack *t, int target) {
  int ch = t->channel_id;
  return target == T_PAN && ch >= CH_PCM1 && ch <= CH_PCM3 && !t->is_se ? 5 : ch;
}
static void dispatch(MMLSeq *s, MMLTrack *t) {
  const uint8_t *st = s->stream;
  int guard = 0;
  while (t->running && !t->held && guard++ < 4096) {
    uint8_t op = st[t->pc];
    /* A fresh track runs the score's leading setup and stops at the first
     * opcode that sounds or consumes time (driver.md §4.2). */
    if (t->fresh && ((op >= OP_NOTE_ON && op <= OP_NOTE_ON_EX) || op == OP_PCM_NOTE_ON)) return;
    switch (op) {
      case OP_END_OF_TRACK:
        t->pending_off = 0;
        channel_off(s, t->channel_id);
        /* Stopping the fm3-csm track must clear CSM — the flag exists in the
         * track table precisely so stopping never leaves the chip in it (§9).
         * Only the track that turned it on: a rate track ending while the
         * formant plays on leaves the buzz alone. */
        if (t->csm_on) set_reg27(s, (uint8_t)(s->reg27 & ~0x80));
        t->running = 0;
        /* A single-shot SE self-cleans here: the BGM owner it stole the
         * channel from is restored (a held or looping SE ends on STOP). */
        reclaim_se(s, t);
        return;
      case OP_NOTE_ON: {
        int note = st[t->pc + 1];
        MMLDur d = read_dur(st, t->pc + 2);
        resolve_pending_off(s, t, 0);
        note_on(s, t, note, d.ticks, 0, 0, 0, -1);
        t->pc = (uint16_t)d.next;
        if (d.ticks == 0) return;
        t->wait = d.ticks;
        return;
      }
      case OP_NOTE_ON_EX: {
        uint32_t pc = t->pc + 1;
        uint8_t flags = st[pc++];
        int note = st[pc++];
        int has_vel = (flags & 1) != 0;
        int ex_vel = has_vel ? st[pc++] : 0;
        MMLDur d = read_dur(st, pc);
        pc = d.next;
        int has_gate = (flags & 2) != 0;
        int32_t ex_gate = 0;
        if (has_gate) {
          MMLDur g = read_dur(st, pc);
          ex_gate = g.ticks;
          pc = g.next;
        }
        resolve_pending_off(s, t, (flags & 8) != 0);
        note_on(s, t, note, d.ticks, ex_gate, has_gate, (flags & 8) != 0,
                has_vel ? ex_vel : -1);
        t->pc = (uint16_t)pc;
        if (d.ticks == 0) return; /* len 0: held */
        t->wait = d.ticks;
        return;
      }
      case OP_REST: {
        t->pending_off = 0;
        t->gate_left = -1; /* a rest cancels a gate still counting */
        channel_off(s, t->channel_id);
        MMLDur d = read_dur(st, t->pc + 1);
        t->pc = (uint16_t)d.next;
        t->wait = d.ticks == 0 ? 1 : d.ticks; /* defensive: no zero rests */
        return;
      }
      case OP_TIE: {
        /* An extension, not a retrigger: the note keeps sounding and keeps
         * its pending key-off, which the event after the tie resolves. */
        MMLDur d = read_dur(st, t->pc + 1);
        t->pc = (uint16_t)d.next;
        t->wait = d.ticks == 0 ? 1 : d.ticks;
        return;
      }
      case OP_LOOP_BEGIN: {
        uint8_t count = st[t->pc + 1];
        t->pc += 2;
        if (t->depth >= MML_LOOP_DEPTH) break;
        t->ctrl[t->depth].resume_pc = t->pc;
        t->ctrl[t->depth].remaining = (int16_t)(count - 1);
        t->depth++;
        break;
      }
      case OP_LOOP_END: {
        t->pc += 1;
        if (!t->depth) break;
        MMLCtrl *top = &t->ctrl[t->depth - 1];
        if (top->remaining > 0) {
          top->remaining--;
          t->pc = top->resume_pc;
        } else {
          t->depth--;
        }
        break;
      }
      case OP_LOOP_BREAK: {
        uint16_t skip = rd16(st, t->pc + 1);
        t->pc += 3;
        if (t->depth && t->ctrl[t->depth - 1].remaining == 0) {
          t->pc = (uint16_t)(t->pc + skip); /* final pass: leave the loop */
          t->depth--;
        }
        break;
      }
      case OP_TRIG: {
        /* The track's game-readable status byte (opcodes.md 0x42): a 2-bit
         * firing counter in bits 7-6, the id in bits 5-0. The counter runs
         * 1->2->3->1 from 0, so 0x00 means "never fired" and a repeat of the
         * same id still moves the byte. No register effect. */
        uint8_t c = (uint8_t)((t->trig_byte >> 6) & 3);
        t->trig_byte = (uint8_t)((((c >= 3) ? 1 : c + 1) << 6)
                                 | (st[t->pc + 1] & 0x3f));
        t->pc += 2;
        break;
      }
      case OP_JUMP:
        t->pc = rd16(st, t->pc + 1); /* EVENT_STREAM-relative */
        break;
      case OP_CALL: {
        uint16_t dest = rd16(st, t->pc + 1);
        uint16_t resume = (uint16_t)(t->pc + 3);
        if (t->depth >= MML_LOOP_DEPTH) {
          t->pc = resume;
          break;
        }
        /* CALL and LOOP share the control stack; -1 tags a call (§5.2). */
        t->ctrl[t->depth].resume_pc = resume;
        t->ctrl[t->depth].remaining = -1;
        t->depth++;
        t->pc = dest;
        break;
      }
      case OP_RET: {
        if (t->depth && t->ctrl[t->depth - 1].remaining == -1) {
          t->depth--;
          t->pc = t->ctrl[t->depth].resume_pc;
        } else {
          t->pc += 1; /* malformed stream: step past */
        }
        break;
      }
      case OP_PARAM_SET: {
        uint8_t target = st[t->pc + 1];
        if (target == T_VEL) {
          /* The score's velocity is note-on scoped (language.md §5): stored
           * here, composed by the next note_on, never applied to a note that
           * is already sounding. The host's own writes stay immediate. */
          store_vel(s, t->channel_id, (int8_t)st[t->pc + 2]);
          t->pc += 3;
        } else if (target_wide(target)) {
          stop_sweep(s, param_ch(t, target), target); /* a write ends the target's sweep */
          param_set(s, param_ch(t, target), target, (int16_t)rd16(st, t->pc + 2));
          t->pc += 4;
        } else {
          stop_sweep(s, param_ch(t, target), target);
          param_set(s, param_ch(t, target), target, (int8_t)st[t->pc + 2]);
          t->pc += 3;
        }
        break;
      }
      case OP_VOICE_SET:
        stop_voice_sweeps(s, t->channel_id);
        voice_set(s, t->channel_id, st[t->pc + 1]);
        t->pc += 2;
        break;
      case OP_PARAM_SWEEP: {
        uint8_t curve = st[t->pc + 2], flags = st[t->pc + 3];
        uint8_t written = st[t->pc + 1], target = slot_target(written);
        /* Dynamic endpoints: flags bit1/bit2 mark from/to as slot ids in the
         * field's low byte, read live at dispatch (the note-on tier). */
        /* bit3: no :from — start where the parameter is now. */
        int from = (flags & 8) ? read_param(s, param_ch(t, target), target)
                 : (flags & 2) ? slot_value(s, written, st[t->pc + 4])
                               : (int16_t)rd16(st, t->pc + 4);
        int to = (flags & 4) ? slot_value(s, written, st[t->pc + 6])
                             : (int16_t)rd16(st, t->pc + 6);
        int len = rd16(st, t->pc + 8);
        t->pc += 10;
        start_sweep(s, param_ch(t, target), target, curve, flags & 1, from, to, len);
        break;
      }
      case OP_PARAM_SWEEP_STOP:
        stop_sweep(s, param_ch(t, st[t->pc + 1]), st[t->pc + 1]);
        t->pc += 2;
        break;
      case OP_PARAM_ADD: {
        uint8_t target = st[t->pc + 1];
        int wide = target_wide(target);
        int delta = wide ? (int16_t)rd16(st, t->pc + 2) : (int8_t)st[t->pc + 2];
        t->pc += (uint16_t)(2 + (wide ? 2 : 1));
        param_set(s, param_ch(t, target), target,
                  read_param(s, param_ch(t, target), target) + delta);
        break;
      }
      /* ── Value machine: the stream ops (driver.md §6.4, opcodes.md §6) ──
       * The compiler lowers an expression to a left fold, so every one of these
       * is "current value OP operand" and the driver never needs a stack. */
      case OP_PARAM_MUL: {
        uint8_t target = st[t->pc + 1];
        int factor = rd16(st, t->pc + 2); /* unsigned 8.8 */
        t->pc += 4;
        param_set(s, param_ch(t, target), target,
                  (read_param(s, param_ch(t, target), target) * factor) >> 8);
        break;
      }
      case OP_PARAM_FROM_VAL: {
        uint8_t target = slot_target(st[t->pc + 1]);
        int v = slot_value(s, st[t->pc + 1], st[t->pc + 2]);
        t->pc += 3;
        param_set(s, param_ch(t, target), target, v);
        break;
      }
      case OP_PARAM_ADD_VAL: {
        uint8_t target = slot_target(st[t->pc + 1]);
        int v = slot_value(s, st[t->pc + 1], st[t->pc + 2]);
        t->pc += 3;
        param_set(s, param_ch(t, target), target,
                  read_param(s, param_ch(t, target), target) + v);
        break;
      }
      case OP_PARAM_MUL_VAL: {
        uint8_t target = st[t->pc + 1];
        int factor = read_slot(s, st[t->pc + 2]); /* 8.8 */
        t->pc += 3;
        param_set(s, param_ch(t, target), target,
                  (read_param(s, param_ch(t, target), target) * factor) >> 8);
        break;
      }
      case OP_TEMPO_SWEEP: {
        int from = rd16(st, t->pc + 1), to = rd16(st, t->pc + 3);
        int len = rd16(st, t->pc + 5);
        uint8_t curve = st[t->pc + 7];
        t->pc += 8;
        s->tempo_sweep.active = 1;
        s->tempo_sweep.curve_id = curve;
        s->tempo_sweep.from = from;
        s->tempo_sweep.to = to;
        s->tempo_sweep.len = (uint16_t)(len < 1 ? 1 : len);
        s->tempo_sweep.frame = 0;
        s->tempo_sweep.phase16 = 0;
        s->tempo_sweep.step16 = sweep_step(len, 0);
        break;
      }
      case OP_CSM_ON:
        t->pc += 1;
        t->csm_on = 1;
        set_reg27(s, (uint8_t)(s->reg27 | 0x80));
        break;
      case OP_CSM_OFF:
        t->pc += 1;
        set_reg27(s, (uint8_t)(s->reg27 & ~0x80));
        break;
      case OP_CSM_RATE: {
        uint8_t flags = st[t->pc + 1];
        if (flags & 2) {
          /* Gate form: bit2 clear = a rate rest stops Timer A, set = it runs
           * again at the period it had (§9). */
          t->pc += 2;
          s->csm_hold = (uint8_t)!(flags & 4);
          set_reg27(s, s->reg27);
          break;
        }
        if (s->csm_hold) { /* a rate after a rest: the buzz starts again */
          s->csm_hold = 0;
          set_reg27(s, s->reg27);
        }
        if (!(flags & 1)) {
          /* The period reaches the driver precomputed; Hz never does. A
           * const rate ends a running sweep, as PARAM_SET ends its target's. */
          int period = rd16(st, t->pc + 2);
          t->pc += 4;
          s->csm_sweep.active = 0;
          write_timer_a(s, period);
        } else {
          int from = rd16(st, t->pc + 2), to = rd16(st, t->pc + 4);
          int len = rd16(st, t->pc + 6);
          uint8_t curve = st[t->pc + 8];
          t->pc += 9;
          s->csm_sweep.active = 1;
          s->csm_sweep.curve_id = curve;
          s->csm_sweep.from = from;
          s->csm_sweep.to = to;
          s->csm_sweep.len = (uint16_t)(len < 1 ? 1 : len);
          s->csm_sweep.frame = 0;
          s->csm_sweep.phase16 = 0;
          s->csm_sweep.step16 = sweep_step(len, 0);
        }
        break;
      }
      case OP_FM3_MODE: {
        /* 0 normal, 1 special (per-op), 2 CSM, 3 CSM with the operators as
         * tracks. The chip keys CSM in mode 2 alone, so mode 3 writes CSM and
         * keeps "the operators are tracks" in fm3_ops (driver.md §9). */
        uint8_t mode = st[t->pc + 1];
        t->pc += 2;
        s->fm3_ops = (uint8_t)(mode == 1 || mode == 3);
        uint8_t r = (uint8_t)(s->reg27 & ~0xc0);
        if (mode == 1) r |= 0x40;
        else if (mode == 2 || mode == 3) r |= 0x80;
        set_reg27(s, r);
        break;
      }
      case OP_FM3_OP_PITCH: {
        int opn = st[t->pc + 1], note = st[t->pc + 2];
        t->pc += 3;
        if (opn >= 1 && opn <= 4) {
          s->fm3_op_note[opn - 1] = (uint8_t)note;
          write_fm3_op_pitch(s, opn, note, s->fm3_op_cents[opn - 1]);
        }
        break;
      }
      case OP_PCM_NOTE_ON: {
        int sample_id = st[t->pc + 1], note = st[t->pc + 2];
        MMLDur d = read_dur(st, t->pc + 3);
        t->pc = (uint16_t)d.next;
        /* The entry carries the pitch; bit 7 of `note` says the note loops. */
        pcm_note_on(s, t->channel_id, sample_id, note & 0x80);
        /* Its macros re-instantiate as an FM/PSG note's do (driver.md §13.1). */
        macro_trigger(s, t->channel_id, t->acc, t);
        if (s->sub > 0) step_channel_macros(s, t->channel_id);
        /* A held (dur 0) PCM note suspends the dispatcher like any hold; the
         * sample keeps feeding from step 3 either way. */
        if (d.ticks == 0) {
          t->held = 1;
          return;
        }
        t->wait = d.ticks;
        return;
      }
      case OP_PCM_NOTE_OFF:
        t->pc += 1;
        channel_off(s, t->channel_id); /* a PCM key-off: the loop's release */
        break;
      case OP_PCM_NOTE_CUT:
        t->pc += 1;
        /* A key-off that also silences the voice (`:mode gate`). */
        channel_off(s, t->channel_id);
        if (t->channel_id >= CH_PCM1 && t->channel_id <= CH_PCM3) pcm_cut(s, t->channel_id - CH_PCM1);
        break;
      case OP_MACRO_SET: {
        uint8_t macro_id = st[t->pc + 1];
        t->pc += 2;
        MMLMacro d;
        /* Sticky: this becomes the channel's macro for that target, replacing
         * whatever was bound there (driver.md §13.1). */
        if (macro_desc(s, macro_id, &d))
          macro_bind(s, t->channel_id, d.target, macro_id);
        break;
      }
      case OP_MACRO_CLEAR: {
        uint8_t target = st[t->pc + 1];
        t->pc += 2;
        if (macro_ch(t->channel_id) >= 0) {
          if (target == 0xff) s->bind_count[macro_ch(t->channel_id)] = 0;
          else macro_unbind(s, t->channel_id, target);
        }
        break;
      }
      case OP_TEMPO_SET:
        /* Tempo is score-global: a TEMPO_SET on any track replaces the
         * increment for every track of its MMB (driver.md §3.2), and ends a
         * tempo sweep under way — except an effect's, which sets its own
         * part's clock, the same in every song. */
        if (t->flags & TRACK_FLAG_IS_SE) t->inc = rd16(st, t->pc + 1);
        else {
          s->increment = rd16(st, t->pc + 1);
          s->tempo_sweep.active = 0;
        }
        t->pc += 3;
        break;
      default:
        /* Fail-safe, the unknown-opcode rule (mmb.md §13): stop the track
         * rather than mis-decode a length and walk into noise. */
        t->running = 0;
        if (!s->stopped) {
          s->stopped = 1;
          s->stopped_op = op;
          s->stopped_frame = s->frame;
        }
        return;
    }
  }
}

/* ── Frame step 3: the engines (driver.md §4) ──────────────────────────────
 * One sweep slot, one frame. Returns 1 when a one-shot completes and the
 * caller should free the slot; loop sweeps never complete on their own. */
static int process_sweep(MMLSeq *s, int ch, MMLSweep *sl) {
  if (!sl->loop && sl->frame >= sl->len - 1) {
    param_set(s, ch, sl->target, sl->to); /* land exactly on the endpoint */
    return 1;
  }
  int unit = curve_unit8(s, sl->curve_id, sl->phase16 >> 8);
  param_set(s, ch, sl->target, sweep_value(sl->from, sl->to, unit));
  sl->phase16 = (uint16_t)(sl->phase16 + sl->step16);
  if (!sl->loop) sl->frame++;
  return 0;
}
static int process_global_sweep(const MMLSeq *s, MMLGlobalSweep *g, int *out) {
  if (g->frame >= g->len - 1) {
    *out = g->to;
    return 1;
  }
  int unit = curve_unit8(s, g->curve_id, g->phase16 >> 8);
  *out = sweep_value(g->from, g->to, unit);
  g->phase16 = (uint16_t)(g->phase16 + g->step16);
  g->frame++;
  return 0;
}
static void stop_track(MMLSeq *s, MMLTrack *t) {
  channel_off(s, t->channel_id);
  if (t->csm_on) set_reg27(s, (uint8_t)(s->reg27 & ~0x80)); /* see END_OF_TRACK */
  t->running = 0;
  t->fading = 0;
}
static void process_fades(MMLSeq *s) {
  for (uint32_t live = s->fade_live, i = 0; live; live >>= 1, i++) {
    if (!(live & 1)) continue;
    MMLTrack *t = &s->trk[i];
    if (!t->fading) { s->fade_live &= ~(1u << i); continue; }
    t->fade_frame++;
    t->fade_err += t->fade_vol;
    while (t->fade_err >= (int32_t)t->fade_n) {
      t->fade_err -= (int32_t)t->fade_n;
      t->fade_cur--;
    }
    int gh = ghost_in(s, t); /* a displaced part fades in its ghost */
    param_set(s, t->channel_id, T_VOL, t->fade_cur < 0 ? 0 : (int)t->fade_cur);
    if (t->fade_frame >= t->fade_n) {
      stop_track(s, t);
      /* A faded-out effect gives its channel back, exactly as one that ended or
       * was stopped does. Without this the displaced part stays suspended for
       * good and the channel keeps the effect's last registers. */
      reclaim_se(s, t);
    }
    ghost_out(s, gh);
  }
}

/* ── Frame ────────────────────────────────────────────────────────────────── */
/* How many queued writes this frame's slot takes: up to the cap, and then the
 * longest PREFIX that fits the slot's bytes — the byte budget can bind before
 * the write budget when PCM commands are dense (three PCM_STARTs are 54 B).
 * What is not taken stays queued, in order, and leads the next frame. */
/* An F-number high byte ($A4-$A6, $AC-$AE) whose low byte is the next write. */
static int pitch_hi_pair(const MMLWrite *w, const MMLWrite *next) {
  if (w->port == 2 || next->port != w->port) return 0;
  int hi = (w->addr >= 0xa4 && w->addr <= 0xa6) || (w->addr >= 0xac && w->addr <= 0xae);
  return hi && next->addr == (uint8_t)(w->addr - 4);
}

static uint16_t slot_take(const MMLSeq *s) {
  uint16_t queued = mml_pending(s);
  uint16_t take = queued < MML_SLOT_MAX_WRITES ? queued : MML_SLOT_MAX_WRITES;
  /* n_writes + n_pcm + the commands + one run-length triple per sub-slot */
  uint32_t size = 2 + 3 * MML_SLOT_SUBS + s->pcm_len;
  /* If every write could be FM (two bytes each) and still fit, they all do:
   * the walk below is only for a slot that might not. */
  if (size + 2u * take > MML_SLOT_SIZE) {
    uint16_t fit = 0, scan = s->q_tail;
    for (uint16_t i = 0; i < take; i++) {
      uint32_t cost = s->q[scan].port == 2 ? 1 : 2; /* PSG is a bare byte */
      if (size + cost > MML_SLOT_SIZE) break;
      size += cost;
      fit++;
      scan = (uint16_t)((scan + 1) & (MML_WRITE_QUEUE - 1));
    }
    take = fit;
  }
  /* THE CUT NEVER SPLITS AN F-NUMBER PAIR: $A4 only latches the high byte,
   * $A0 writes both, and the transport sends them as one unit (mmlpairs.c).
   * A cut between them held the high byte back with its low byte. Mirrors
   * slot-builder.js endFrame. */
  if (take > 0 && take < queued) {
    const MMLWrite *w = &s->q[(s->q_tail + take - 1) & (MML_WRITE_QUEUE - 1)];
    const MMLWrite *next = &s->q[(s->q_tail + take) & (MML_WRITE_QUEUE - 1)];
    if (pitch_hi_pair(w, next)) take--;
  }
  return take;
}

/* Where sub-slot j's run ends, in writes from the frame's first: the last
 * sub-slot closes the frame whatever was marked (a drain frame has no marks),
 * and no run ends before the one ahead of it. */
static uint16_t sub_end(const MMLSeq *s, int j, uint16_t take, uint16_t done) {
  uint16_t end = j == MML_SLOT_SUBS - 1 ? take : s->sub_mark[j];
  if (end > take) end = take;
  if (end < done) end = done;
  return end;
}

/* What a frame's slot has spilled, for the host's readout. */
static void note_spill(MMLSeq *s) {
  uint16_t left = mml_pending(s);
  if (left) {
    s->spill_frames++;
    if (left > s->spill_peak) s->spill_peak = left;
  }
}

static uint32_t encode_slot(MMLSeq *s, uint8_t *out) {
  /* Take up to the cap, in order, then bucket into the three runs of whichever
   * sub-slot the write was generated in. Bucketing loses cross-port order
   * within a sub-slot, which is safe by construction: everything whose order
   * carries meaning is port-0-local (driver.md §4).
   *
   * The cap is a FRAME total — it bounds the Z80's cycles per frame, not per
   * sub-slot — so the queue is walked exactly once and the sub-slots fill in
   * order. What does not fit stays queued and leads the next frame's sub-slot
   * 0, as it always did. */
  uint16_t take = slot_take(s);
  uint16_t cur = s->q_tail;

  uint32_t o = 0;

  /* The frame-level fields lead. The engine wants both at the frame head — the
   * PCM commands before it mixes, the write count before it sizes the frame's
   * pad — while sub-slots 1..K-1 are not consumed until a third and two thirds
   * of the way in. Trailing them would cost the engine a walk past every
   * sub-slot plus a tally of every run: ~1,700 cycles a frame, measured. */
  out[o++] = (uint8_t)take;
  out[o++] = s->pcm_count;
  mml_copy(out + o, s->pcm_buf, s->pcm_len); o += s->pcm_len;
  s->pcm_count = 0;
  s->pcm_len = 0;

  uint16_t done = 0; /* writes already placed in an earlier sub-slot */
  for (int j = 0; j < MML_SLOT_SUBS; j++) {
    /* The last sub-slot always closes the frame, whatever was marked: nothing
     * may be left behind the marks (a drain frame has none at all). */
    uint16_t end = sub_end(s, j, take, done);
    /* Counted first, then written straight to where each run lands — the
     * runs used to be built in three local arrays and copied out a byte at a
     * time, which on the 68000 cost more than the bucketing itself. */
    uint16_t np = 0, n0 = 0, n1 = 0, scan = cur;
    for (uint16_t i = done; i < end; i++) {
      uint8_t port = s->q[scan].port;
      if (port == 2) np++;
      else if (port == 1) n1++;
      else n0++;
      scan = (uint16_t)((scan + 1) & (MML_WRITE_QUEUE - 1));
    }
    uint8_t *wp = out + o + 1;                  /* the PSG run */
    uint8_t *w0 = wp + np + 1;                  /* the port 0 run */
    uint8_t *w1 = w0 + 2 * n0 + 1;              /* the port 1 run */
    out[o] = (uint8_t)np;
    w0[-1] = (uint8_t)n0;
    w1[-1] = (uint8_t)n1;
    for (uint16_t i = done; i < end; i++) {
      const MMLWrite *q = &s->q[cur];
      if (q->port == 2) *wp++ = q->data;
      else if (q->port == 1) { *w1++ = q->addr; *w1++ = q->data; }
      else { *w0++ = q->addr; *w0++ = q->data; }
      cur = (uint16_t)((cur + 1) & (MML_WRITE_QUEUE - 1));
    }
    done = end;
    o = (uint32_t)(w1 - out);
  }
  s->q_tail = cur;
  note_spill(s);
  return o;
}

/* ── The frame as a VIEW (for the pair host) ──────────────────────────────
 * encode_slot packs a frame into slot bytes for a consumer on the other side
 * of a bus; the SGDK host's consumer (mmlpairs.c) is on this side and only
 * unpacks them again. A view describes the same slot without writing it: the
 * PCM commands, and for each sub-slot the run of the write queue it takes —
 * the same take, the same runs, so a consumer that walks the view sees
 * exactly what it would have read from the bytes (pairs-gate checks the two
 * paths agree on every score). The queue is left as it is until the consumer
 * calls mml_view_done. */
static void fill_view(MMLSeq *s, MMLFrameView *v) {
  /* The whole queue: the 95-write cap is the slot format's (a frame's bytes
   * bounded for the Z80 that read slots); the pair host's wire paces itself,
   * sixteen pairs a grab, so capping here only delayed writes a frame more. */
  const uint16_t take = mml_pending(s);
  v->q = s->q;
  v->first = s->q_tail;
  uint16_t done = 0;
  for (int j = 0; j < MML_SLOT_SUBS; j++) done = v->end[j] = sub_end(s, j, take, done);
  v->pcm = s->pcm_buf;
  v->pcm_len = s->pcm_len;
  v->pcm_count = s->pcm_count;
}

void mml_view_done(MMLSeq *s, const MMLFrameView *v) {
  s->pcm_count = 0;
  s->pcm_len = 0;
  s->q_tail = (uint16_t)((v->first + v->end[MML_SLOT_SUBS - 1]) & (MML_WRITE_QUEUE - 1));
  note_spill(s);
}

uint16_t mml_pending(const MMLSeq *s) {
  return (uint16_t)((s->q_head + MML_WRITE_QUEUE - s->q_tail) & (MML_WRITE_QUEUE - 1));
}

/* Sub-tick share of a frame's tempo increment (driver.md §3.5). Bresenham:
 * step_j = ((j+1)·inc)/K − (j·inc)/K, so the K steps sum to exactly `inc` and
 * §3.2's zero-drift-over-loops property is untouched — the frame advances the
 * same number of ticks it always did, only in K instalments. */
static uint16_t sub_increment(uint16_t inc, int sub) {
  /* 16 x 16 -> 32 (mulu.w), not a __mulsi3 call */
  uint32_t hi = ((uint32_t)(uint16_t)(sub + 1) * (uint32_t)inc) / MML_SLOT_SUBS;
  uint32_t lo = ((uint32_t)(uint16_t)sub * (uint32_t)inc) / MML_SLOT_SUBS;
  return (uint16_t)(hi - lo);
}

static void run_frame(MMLSeq *s) {
  for (int sub = 0; sub < MML_SLOT_SUBS; sub++) {
    s->sub = (uint8_t)sub;
    /* A started track's leading setup runs at the head of its first frame,
     * before the tempo step below is taken: a head TEMPO_SET governs the frame
     * the track starts in. The track then accumulates in this same frame. */
    if (sub == 0)
      for (uint8_t i = 0; i < s->track_count; i++) {
        MMLTrack *t = &s->trk[i];
        /* A key-off held over from a note keyed in the last frame (gate). */
        if (t->off_next) {
          s->cur_acc = 0;
          int gh = ghost_in(s, t);
          channel_off(s, t->channel_id);
          ghost_out(s, gh);
          t->off_next = 0;
        }
        t->keyed_now = 0;
        if (t->running && t->fresh) {
          int gh = ghost_in(s, t);
          dispatch(s, t);
          ghost_out(s, gh);
          t->fresh = 0;
        }
      }
    uint16_t step = sub_increment(s->increment, sub);
    if (sub == 0) s->frame_inc = step; /* a tick-clocked macro's share (§13.2) */
    for (uint8_t i = 0; i < s->track_count; i++) {
      MMLTrack *t = &s->trk[i];
      if (!t->running || t->held) continue;
      t->acc = (uint16_t)(t->acc + ((t->flags & TRACK_FLAG_IS_SE) ? sub_increment(t->inc, sub) : step));
      while (t->acc >= 0x100) {
        /* STRAIGHT TO THE NEXT TICK THAT DOES SOMETHING. The ticks before the
         * gate or the wait runs out only count both down, so they go at once:
         * k is the tick where one runs out (a zero wait dispatches on the
         * first), or every tick in hand when neither does this frame. */
        int32_t k = t->acc >> 8;
        if (t->gate_left > 0 && t->gate_left < k) k = t->gate_left;
        if (t->wait < k) k = t->wait > 0 ? t->wait : 1;
        t->acc = (uint16_t)(t->acc - (k << 8));
        s->cur_acc = t->acc; /* the tick's place in the frame, for a key-off */
        /* Gate countdown first, then the wait countdown / dispatch. */
        if (t->gate_left > 0) {
          t->gate_left -= k;
          if (t->gate_left == 0) {
            if (t->keyed_now) t->off_next = 1; /* keyed this frame: off at the next */
            else {
              int gh = ghost_in(s, t);
              channel_off(s, t->channel_id);
              ghost_out(s, gh);
            }
            t->gate_left = -1;
          }
        }
        if (t->wait > 0) t->wait -= k;
        if (t->wait == 0) {
          int gh = ghost_in(s, t);
          dispatch(s, t);
          ghost_out(s, gh);
          if (!t->running || t->held) break;
        }
      }
    }
    if (sub == 0) {
      /* Step 3, in the normative order: sweeps ascending channel then slot,
       * then the macros (same write path, §13.3), the global tempo and CSM-rate
       * sweeps, and the fades. Once a frame — subdividing them would multiply
       * 99% of the frame's write traffic by K (driver-decisions.md §3). */
      for (uint32_t live = s->sweep_live, bank = 0; live; live >>= 1, bank++) {
        if (!(live & 1)) continue;
        int ch = sweep_bank_ch((int)bank);
        for (int i = 0; i < 2; i++) {
          MMLSweep *sl = &s->sweeps[bank][i];
          if (sl->active && process_sweep(s, ch, sl)) sl->active = 0;
        }
        if (!s->sweeps[bank][0].active && !s->sweeps[bank][1].active)
          s->sweep_live &= ~(1u << bank);
      }
      /* A ghost's sweeps move on with it, unheard, after the live ones. */
      for (int k = 0; k < 13; k++) {
        const int ch = k < 10 ? k : CH_PCM1 + k - 10; /* (ghost_ix) */
        const MMLGhost *gh = &s->ghost[k];
        if (!gh->live || !(gh->sweeps[0].active || gh->sweeps[1].active)) continue;
        ghost_swap(s, ch);
        MMLSweep *sl = s->sweeps[sweep_bank(ch)];
        for (int i = 0; i < 2; i++)
          if (sl[i].active && process_sweep(s, ch, &sl[i])) sl[i].active = 0;
        ghost_swap(s, ch);
      }
      /* The song-wide targets' sweeps, after every channel's, in slot order. */
      for (uint32_t live = s->gsweep_live, g = 0; live; live >>= 1, g++) {
        if (!(live & 1)) continue;
        MMLSweep *sw = &s->gsweeps[g];
        if (sw->active && process_sweep(s, 0, sw)) sw->active = 0;
        if (!sw->active) s->gsweep_live &= ~(1u << g);
      }
      if (s->macro_live) process_macros(s);
      if (s->tempo_sweep.active) {
        int v;
        if (process_global_sweep(s, &s->tempo_sweep, &v)) s->tempo_sweep.active = 0;
        s->increment = (uint16_t)clampi(v, 1, 0xffff); /* a curve past its ends */
      }
      if (s->csm_sweep.active) {
        int v;
        if (process_global_sweep(s, &s->csm_sweep, &v)) s->csm_sweep.active = 0;
        write_timer_a(s, v);
      }
      process_fades(s);
    }
    s->sub_mark[sub] = mml_pending(s);
  }
  s->cur_acc = 0; /* a host key-off, between frames, lands on a frame's head */
  s->frame++;
}

uint32_t mml_render_frame(MMLSeq *s, uint8_t *slot_out) {
  run_frame(s);
  return encode_slot(s, slot_out);
}

void mml_render_frame_view(MMLSeq *s, MMLFrameView *v) {
  run_frame(s);
  fill_view(s, v);
}

uint32_t mml_drain_frame(MMLSeq *s, uint8_t *slot_out) {
  /* Nothing was dispatched, so nothing marked a boundary: what the cap held
   * back leads sub-slot 0, which is exactly where a spill belongs. */
  for (int j = 0; j < MML_SLOT_SUBS; j++) s->sub_mark[j] = mml_pending(s);
  return encode_slot(s, slot_out);
}

void mml_drain_frame_view(MMLSeq *s, MMLFrameView *v) {
  for (int j = 0; j < MML_SLOT_SUBS; j++) s->sub_mark[j] = mml_pending(s);
  fill_view(s, v);
}

uint8_t mml_track_count(const MMLSeq *s) { return s->track_count; }
uint8_t mml_track_id(const MMLSeq *s, uint8_t index) {
  return index < s->track_count ? s->trk[index].track_id : 0;
}

int mml_done(const MMLSeq *s) {
  /* Every track idle or held, and no macro still playing a release — the
   * decay tail after the last key-off (an echo tail, a PSG fade) is part of
   * the song. The engine owns PCM playback, so a shot's tail is not the
   * sequencer's to wait for (drv-player _done reads the same). */
  for (uint8_t i = 0; i < s->track_count; i++)
    if (s->trk[i].running && !s->trk[i].held) return 0;
  for (int mc = 0; mc < MML_MACRO_CHANNELS; mc++)
    for (int i = 0; i < s->macro_slot_count[mc]; i++) {
      uint8_t st = s->macro_slots[mc][i].state;
      if (st == MML_MACRO_RELEASE || st == MML_MACRO_TAIL) return 0;
    }
  /* ...nor a one-shot sweep (a closing fade, a last glide); a loop curve never
   * ends, so it does not hold the song open. */
  for (int b = 0; b < MML_SWEEP_BANKS; b++)
    for (int i = 0; i < 2; i++)
      if (s->sweeps[b][i].active && !s->sweeps[b][i].loop) return 0;
  for (int g = 0; g < MML_GLOBAL_SWEEPS; g++)
    if (s->gsweeps[g].active && !s->gsweeps[g].loop) return 0;
  if (s->tempo_sweep.active || s->csm_sweep.active) return 0;
  return 1;
}

/* ── Load / start ─────────────────────────────────────────────────────────── */
static void emit_init_writes(MMLSeq *s) {
  /* The neutral power-on patch. It has to cover every register anything writes
   * through the change-only layer: an unwritten shadow entry would let a first
   * write of 0 be suppressed, and on hardware a power-on SSG-EG bit would never
   * be cleared. */
  for (int ch = 0; ch < 6; ch++) {
    uint8_t port = ch >= 3 ? 1 : 0, off = mod3(ch);
    MMLFmCh *c = &s->fm[ch];
    ym(s, port, (uint8_t)(0xb0 + off), enc_b0(c));
    ym(s, port, (uint8_t)(0xb4 + off), 0xc0);
    for (int slot = 0; slot < 4; slot++) {
      uint8_t oo = (uint8_t)(MML_OP_ADDR_OFFSET[slot] + off);
      MMLOp *o = &c->ops[slot];
      ym(s, port, (uint8_t)(0x30 + oo), enc_30(o));
      ym(s, port, (uint8_t)(0x40 + oo), 0);
      ym(s, port, (uint8_t)(0x50 + oo), 31);
      ym(s, port, (uint8_t)(0x60 + oo), 0);
      ym(s, port, (uint8_t)(0x70 + oo), 0);
      ym(s, port, (uint8_t)(0x80 + oo), enc_80(o));
      ym(s, port, (uint8_t)(0x90 + oo), 0);
    }
  }
  ym(s, 0, 0x22, 0); /* LFO off */
  ym(s, 0, 0x27, 0); /* CH3 normal mode, timers off */
  ym(s, 0, 0x2a, 0); /* DAC data 0 (the DAC is off) — shadow only, the mixer owns it */
  ym(s, 0, 0x2b, 0); /* DAC off — likewise */
}

/* rescomp hands the host a bare `const u8[]` with no length, so the container
 * has to say how big it is: the end of the last section is the end of the file.
 * `max_len` is only a sanity bound — pass the ROM size, or 0 for none. */
uint32_t mml_mmb_size(const uint8_t *mmb, uint32_t max_len) {
  if (!mmb || mmb[0] != MAGIC0 || mmb[1] != MAGIC1 || mmb[2] != MAGIC2 ||
      mmb[3] != MAGIC3)
    return 0;
  uint16_t section_count = rd16(mmb, 8), header_size = rd16(mmb, 10);
  uint32_t end = header_size + (uint32_t)section_count * 12;
  for (uint16_t i = 0; i < section_count; i++) {
    uint32_t at = header_size + (uint32_t)i * 12;
    uint32_t off = rd32(mmb, at + 4), size = rd32(mmb, at + 8);
    if (off + size > end) end = off + size;
  }
  if (max_len && end > max_len) return 0;
  return end;
}

int mml_load(MMLSeq *s, const uint8_t *mmb, uint32_t len) {
  mml_zero(s, (uint32_t)sizeof(*s));
  if (len < 12 || mmb[0] != MAGIC0 || mmb[1] != MAGIC1 || mmb[2] != MAGIC2 ||
      mmb[3] != MAGIC3)
    return -1;
  uint16_t section_count = rd16(mmb, 8), header_size = rd16(mmb, 10);
  /* Header flags bits 2-3: the score's PCM voice count (mmb.md §4). */
  s->pcm_voices = (uint8_t)((rd16(mmb, 6) >> 2) & 3);
  s->pcm_banked = (uint8_t)((rd16(mmb, 6) & 0x10) != 0);
  if (s->pcm_banked && (s->pcm_voices > MML_BANKED_VOICES ||
      !MML_BANKED_STAMPS[(rd16(mmb,6)&2)!=0][s->pcm_voices ? s->pcm_voices-1 : 0])) return -1;
  /* Bit 1, PAL_TIMEBASE: the frame clock this score's numbers were baked for
   * (driver.md §3.3). The dispatcher never reads it — it counts frames, and
   * every frame-counted number already arrives baked — but the increment it
   * starts from, before the score's own TEMPO_SET, has to be on that clock. */
  s->frame_hz = (uint8_t)((rd16(mmb, 6) & 2) ? 50 : 60);
  /* The bytes a millisecond is at the image's rate, 8.8: a slot's PCM point
   * (slot_value). Mirrors mmb.js pcmMsK. */
  s->pcm_ms_k = (uint16_t)mml_divs((int32_t)pcm_stamp(s) << 8, 1000);
  const uint8_t *track_table = 0;
  uint32_t track_table_len = 0;
  for (uint16_t i = 0; i < section_count; i++) {
    uint32_t at = header_size + (uint32_t)i * 12;
    uint16_t id = rd16(mmb, at);
    uint32_t off = rd32(mmb, at + 4), size = rd32(mmb, at + 8);
    if (off + size > len) return -2;
    if (id == SEC_TRACK_TABLE) { track_table = mmb + off; track_table_len = size; }
    else if (id == SEC_EVENT_STREAM) { s->stream = mmb + off; s->stream_len = size; }
    else if (id == SEC_VAL_TABLE && size >= 2) {
      uint16_t vn = rd16(mmb, off);
      if (vn > 16) vn = 16;
      for (uint16_t k = 0; k < vn; k++)
        s->val[k] = s->val_song[k] = (int16_t)rd16(mmb, off + 2 + (uint32_t)k * 2);
    }
    else if (id == SEC_VOICE_TABLE && size >= 2) {
      s->voice_count = rd16(mmb, off);
      s->voices = mmb + off + 2;
    }
    else if (id == SEC_MACRO_TABLE && size >= 2) {
      s->macro_table = mmb + off;
      s->macro_count = rd16(mmb, off);
    }
    else if (id == SEC_SE_TABLE && size >= 1) {
      s->se_count = mmb[off];
      s->se_table = mmb + off + 1;
    }
    else if (id == SEC_CURVE_TABLE && size >= 2) {
      s->curve_count = rd16(mmb, off);
      s->curve_tables = mmb + off + 2;
    }
  }
  if (!track_table || !s->stream || track_table_len < 2) return -3;

  uint16_t n = rd16(track_table, 0);
  if (n > MML_MAX_TRACKS) n = MML_MAX_TRACKS;
  s->track_count = (uint8_t)n;
  for (int i = 0; i < 256; i++) s->track_index[i] = 0xff;
  for (uint16_t i = 0; i < n; i++) {
    uint32_t at = 2 + (uint32_t)i * 5;
    s->trk[i].track_id = track_table[at];
    s->track_index[track_table[at]] = (uint8_t)i;
    s->trk[i].channel_id = track_table[at + 1];
    s->trk[i].flags = track_table[at + 2];
    s->trk[i].event_offset = rd16(track_table, at + 3);
    s->trk[i].pc = s->trk[i].event_offset;
    s->trk[i].displaced = 0xff;
    s->trk[i].se_index = 0xff;
  }

  /* bpmToTickIncrement(120, frame_hz): round(120 * 96 * 256 / (hz * 60)). */
  s->increment = (uint16_t)((120u * 96u * 256u + (uint32_t)s->frame_hz * 30u)
                            / ((uint32_t)s->frame_hz * 60u));
  for (uint8_t i = 0; i < s->track_count; i++) s->trk[i].inc = s->increment;
  s->master = s->master_song = VOL_UNITY;
  s->pcm_master_shift = 0;
  /* The engine resets its emit sites to unity, so 0 is what it already has:
   * a score that merely restates `master 31` must emit nothing. */
  s->pcm_sent_master = 0;
  s->noise_mode = 4; /* white0; the compiler emits an explicit tick-0 set */
  s->noise_rate = 9; /* where a sweep with no :from starts before any write */
  for (int w = 0; w < 3 + 16; w++) s->song_moved[w] = 0;
  for (int ch = 0; ch < 6; ch++) {
    MMLFmCh *c = &s->fm[ch];
    c->algorithm = 7;
    c->vel_base = VEL_MAX;
    c->vel = VEL_MAX;
    c->vol = VOL_UNITY;
    c->vol_base = VOL_UNITY;
    c->gate = 8;
    c->current_note = 60;
    for (int o = 0; o < 4; o++) {
      c->ops[o].ar = 31;
      c->ops[o].rr = 15;
      c->ops[o].mul = 1;
    }
  }
  for (int i = 0; i < 4; i++) {
    s->fm3_op_vel_base[i] = VEL_MAX;
    s->fm3_op_vel[i] = VEL_MAX;
    s->fm3_op_vol[i] = VOL_UNITY;
    s->fm3_op_vol_base[i] = VOL_UNITY;
    s->fm3_op_note[i] = 60;
  }
  for (int p = 0; p < 4; p++) {
    s->psg[p].vel_base = VEL_MAX;
    s->psg[p].vel = VEL_MAX;
    s->psg[p].vol = VOL_UNITY;
    s->psg[p].vol_base = VOL_UNITY;
    s->psg[p].gate = 8;
    s->psg[p].current_note = 60;
  }
  for (int v = 0; v < MML_PCM_VOICES; v++) {
    s->pcm[v].vel_base = VEL_MAX;
    s->pcm[v].vel = VEL_MAX;
    s->pcm[v].vol = VOL_UNITY;
    s->pcm[v].vol_base = VOL_UNITY;
    s->pcm[v].sent_shift = 0xff; /* no PCM_VOL sent yet */
  }
  emit_init_writes(s);
  return 0;
}

int mml_load_samples(MMLSeq *s, const uint8_t *bank, uint32_t len, uint32_t rom_base) {
  s->sample_count = 0;
  s->sample_entries = 0;
  if (!bank || (len && len < 4)) return -1;
  uint16_t n = rd16(bank, 0);
  /* The bank stamps the image rate its blobs were baked at (mmb.md §10). Baked
   * data is bound to that rate; under another the pitch is quietly wrong, so a
   * bank baked for a different engine image is refused here, not heard later. */
  if ((rd16(bank, 2) & 0x8000) != (s->pcm_banked ? 0x8000 : 0)) return -3;
  if ((rd16(bank, 2) & 0x7fff) != pcm_stamp(s)) return -3;
  if (len && 4 + (uint32_t)n * MML_SAMPLE_ENTRY > len) return -2;
  if (n > 256 || (s->pcm_banked && ((rom_base & 0x7fff) || (len && (len & 0x7fff))))) return -2;
  const uint32_t blobs = s->pcm_banked ? 0x8000 : 4 + (uint32_t)n * MML_SAMPLE_ENTRY;
  for (uint16_t i = 0; i < n; i++) {
    const uint8_t *e = bank + 4 + (uint32_t)i * MML_SAMPLE_ENTRY;
    const uint32_t off = rd32(e, 4), size = rd32(e, 8);
    if (s->pcm_banked && (e[0] != i || !size || size > 0x7f00 || (size & 15) ||
        (off & 0x7fff) + size > 0x7f00 ||
        off > 0x400000 || rom_base + blobs + off + size > 0x400000 ||
        (len && (blobs > len || off > len - blobs || size > len - blobs - off)))) return -2;
  }
  s->sample_count = n;
  s->sample_entries = bank + 4;
  /* id -> its first entry, so a note finds its sample without a scan. */
  for (uint16_t i = 0; i < 256; i++) s->sample_index[i] = 0xff;
  for (uint16_t i = n; i-- > 0;) s->sample_index[s->sample_entries[(uint32_t)i * MML_SAMPLE_ENTRY]] = (uint8_t)i;
  /* Entry offsets are relative to the blob region, which follows the table. */
  s->sample_blob_base = blobs;
  s->sample_rom_base = rom_base;
  return 0;
}

int mml_needs_samples(const MMLSeq *s) {
  if (s->sample_count) return 0;
  for (uint8_t i = 0; i < s->track_count; i++)
    if (s->trk[i].channel_id >= CH_PCM1 && s->trk[i].channel_id <= CH_PCM3) return 1;
  return 0;
}

/* ── Host control (driver.md §6.5) ────────────────────────────────────────── */
void mml_key_off(MMLSeq *s, uint8_t channel_id) {
  channel_off(s, channel_id);
  /* Release a len=0 hold: the track's dispatcher resumes. */
  for (uint8_t i = 0; i < s->track_count; i++)
    if (s->trk[i].channel_id == channel_id && s->trk[i].held) s->trk[i].held = 0;
}
void mml_set_param(MMLSeq *s, uint8_t channel_id, uint8_t target, int value) {
  /* (the host's pan of a pcm channel is the song's: fm6's) */
  if (target == T_PAN && channel_id >= CH_PCM1 && channel_id <= CH_PCM3) channel_id = 5;
  param_set(s, channel_id, target, value);
}
void mml_fade_track(MMLSeq *s, uint8_t track_id, uint16_t frames) {
  for (uint8_t i = 0; i < s->track_count; i++) {
    MMLTrack *t = &s->trk[i];
    if (t->track_id != track_id || !t->running) continue;
    if (frames == 0) {
      stop_track(s, t);
      reclaim_se(s, t); /* a zero-frame fade is a stop (§6.5) */
      return;
    }
    /* Bresenham vol ramp to 0 over `frames`, then stop — division-free. */
    t->fading = 1;
    s->fade_live |= 1u << i;
    t->fade_n = frames;
    t->fade_err = 0;
    t->fade_vol = read_param(s, t->channel_id, T_VOL);
    t->fade_cur = t->fade_vol;
    t->fade_frame = 0;
    return;
  }
}
void mml_set_val(MMLSeq *s, uint8_t slot, int16_t value) {
  /* The latest write wins: a host write ends the score's sweep of the slot. */
  if (slot < 16) {
    s->gsweeps[2 + slot].active = 0;
    s->val[slot] = s->val_song[slot] = value;
    s->song_moved[3 + slot] = 0;
  }
}

void mml_command(MMLSeq *s, uint8_t cmd, uint8_t a0, uint8_t a1, uint8_t a2) {
  switch (cmd) {
    case 0x01: mml_start_track(s, a0); break;
    case 0x02: mml_stop_track(s, a0); break;
    case 0x03: mml_key_off(s, a0); break;
    case 0x04: mml_set_param(s, a0, a1, (int8_t)a2); break;
    case 0x05: mml_fade_track(s, a0, a1); break;
    case 0x06: mml_set_val(s, a0, (int16_t)(a1 | (a2 << 8))); break;
    case 0x08: mml_prime_tracks(s); break;
    case 0x09: mml_play_se(s, a0, a2 ? a1 : MML_SE_PRIO_DEFAULT); break;
    case 0x0a: mml_stop_se(s, a0); break;
    default: break;
  }
}

void mml_start_all(MMLSeq *s) {
  for (uint8_t i = 0; i < s->track_count; i++) {
    if (s->trk[i].flags & TRACK_FLAG_IS_SE) continue; /* the game starts those */
    s->trk[i].running = 1;
    s->trk[i].fresh = 1; /* the leading setup runs at the next frame's head */
    s->trk[i].gate_left = -1;
    s->trk[i].keyed_now = s->trk[i].off_next = 0;
  }
}

/* ── SE: suspend and restore (driver.md §2.5) ──────────────────────────────
 * Mirrors drv-player _ghostCapture / _restoreGhost / _reclaimSe. The
 * restore's write order — the patch, then the carrier level — is normative:
 * the gate diffs it byte for byte.
 */
/* The patch an FM channel's structured shadow encodes, in VOICE_TABLE order
 * — the shadow is what the chip has, whatever wrote it. drv-player fmPatchOf. */
static void encode_patch(const MMLFmCh *c, uint8_t *patch) {
  for (int op = 0; op < 4; op++) {
    const MMLOp *o = &c->ops[op];
    patch[0 + op] = enc_30(o);
    patch[4 + op] = o->voiced_tl;
    patch[8 + op] = (uint8_t)((o->rs << 6) | o->ar);
    patch[12 + op] = enc_60(o);
    patch[16 + op] = o->d2r;
    patch[20 + op] = enc_80(o);
    patch[24 + op] = o->ssg;
  }
  patch[28] = enc_b0(c);
}
/* A ghost's patch back on the chip: the voice entry change-only against the
 * structured shadow, as VOICE_SET does it, then $B4 the same way. */
static void restore_patch(MMLSeq *s, int ch, const MMLFmCh *gc) {
  MMLFmCh *c = &s->fm[ch];
  uint8_t patch[29];
  encode_patch(gc, patch);
  apply_patch(s, ch, patch);
  uint8_t old = b4_of(s, ch);
  c->ams = gc->ams;
  c->fms = gc->fms;
  c->pan = gc->pan;
  if (b4_of(s, ch) != old) ym(s, ch >= 3 ? 1 : 0, (uint8_t)(0xb4 + mod3(ch)), b4_of(s, ch));
}

/* ── The displaced part plays on, unheard ──────────────────────────────────
 * It keeps its clock: it dispatches, its gates run out and its sweeps and
 * fade move on, into its channel's ghost (MMLGhost), while every write
 * addressed to the channel is dropped (ghost_muted). The ghost and the live
 * channel trade places only around what the part does to its channel
 * (ghost_in / ghost_out), so in between the effect's own state is the live
 * one. drv-player _ghostCapture / _ghostSwap / _ghostIn / _ghostOut. */
static void ghost_capture(MMLSeq *s, int ch) {
  MMLGhost *g = &s->ghost[ghost_ix(ch)];
  int bank = sweep_bank(ch), mc = macro_ch(ch);
  if (ch < 6) g->c.fm = s->fm[ch];
  else if (ch < 10) g->c.psg = s->psg[ch - 6];
  else g->c.pcm = s->pcm[ch - CH_PCM1];
  g->sweeps[0] = s->sweeps[bank][0];
  g->sweeps[1] = s->sweeps[bank][1];
  g->bind_count = s->bind_count[mc];
  for (int i = 0; i < g->bind_count; i++) g->binds[i] = s->binds[mc][i];
  g->slot_count = 0; /* a ghost runs no macros (macro_trigger) */
  g->off_acc = s->off_acc[mc];
  g->mc_se = s->mc_se[mc];
  g->noise_mode = s->noise_mode;
  g->live = 1;
}
/* Exchange two blocks in place, a word at a time: one pass, no temporary
 * copy (struct assignment through a temporary is three memcpy calls). The
 * blocks are structs, so word-aligned and of even size on the 68000. */
static void swap_words(void *a, void *b, unsigned bytes) {
  uint16_t *x = a, *y = b;
  for (unsigned n = bytes >> 1; n; n--) {
    uint16_t t = *x;
    *x++ = *y;
    *y++ = t;
  }
}
typedef char mml_ghost_blocks_even[(sizeof(MMLFmCh) % 2 == 0 && sizeof(MMLPsgCh) % 2 == 0 &&
                                    sizeof(MMLPcmVoice) % 2 == 0 &&
                                    sizeof(MMLSweep) % 2 == 0 && sizeof(MMLMacroBind) % 2 == 0)
                                       ? 1 : -1];
/* Trade the live channel and its ghost; the same call trades them back. */
static void ghost_swap(MMLSeq *s, int ch) {
  MMLGhost *g = &s->ghost[ghost_ix(ch)];
  int bank = sweep_bank(ch), mc = macro_ch(ch);
  if (ch < 6) {
    swap_words(&s->fm[ch], &g->c.fm, sizeof(MMLFmCh));
  } else if (ch >= CH_PCM1) {
    swap_words(&s->pcm[ch - CH_PCM1], &g->c.pcm, sizeof(MMLPcmVoice));
  } else {
    swap_words(&s->psg[ch - 6], &g->c.psg, sizeof(MMLPsgCh));
    if (ch == 9) {
      uint8_t m = s->noise_mode;
      s->noise_mode = g->noise_mode;
      g->noise_mode = m;
    }
  }
  swap_words(s->sweeps[bank], g->sweeps, sizeof g->sweeps);
  int n = s->bind_count[mc] > g->bind_count ? s->bind_count[mc] : g->bind_count;
  swap_words(s->binds[mc], g->binds, (unsigned)n * sizeof(MMLMacroBind));
  uint8_t u = s->bind_count[mc];
  s->bind_count[mc] = g->bind_count;
  g->bind_count = u;
  u = s->macro_slot_count[mc];
  s->macro_slot_count[mc] = g->slot_count;
  g->slot_count = u;
  u = s->mc_se[mc];
  s->mc_se[mc] = g->mc_se;
  g->mc_se = u;
  uint16_t a = s->off_acc[mc];
  s->off_acc[mc] = g->off_acc;
  g->off_acc = a;
  s->ghost_on = (uint8_t)(s->ghost_on ? 0 : ch + 1);
}
/* Around what a track does to its channel: a displaced one does it to its
 * ghost. Returns the channel traded in, or -1, for ghost_out. */
static int ghost_in(MMLSeq *s, const MMLTrack *t) {
  int ch = t->channel_id;
  if (!t->suspended || !owned_ch(ch) || !s->ghost[ghost_ix(ch)].live) return -1;
  ghost_swap(s, ch);
  return ch;
}
static void ghost_out(MMLSeq *s, int ch) {
  if (ch >= 0) ghost_swap(s, ch);
}

/* SE-end: the ghost's state back on the channel — the part's patch, levels,
 * pitch, pan, noise mode, a PCM voice's points, its sweeps (which went on
 * from where they were) and its macro binds — but not its sound: a note it
 * held under the effect stays silent, and the part sounds again from its next
 * note, which starts its macros as any note-on does (driver.md §2.5). An FM
 * envelope, a PSG :vel macro or a sample's head would only be a new attack. */
static void ghost_restore(MMLSeq *s, int ch) {
  MMLGhost *g = &s->ghost[ghost_ix(ch)];
  if (!g->live) return;
  g->live = 0;
  /* Whatever the SE left bound or sweeping goes first — the channel is
   * changing hands again, and the rule is the claim's. */
  clear_channel_modulators(s, ch);
  if (ch < 6) {
    MMLFmCh *c = &s->fm[ch];
    const MMLFmCh *gc = &g->c.fm;
    restore_patch(s, ch, gc);
    c->vel_base = gc->vel_base;
    c->vel = gc->vel;
    c->vol_base = gc->vol_base;
    c->vol = gc->vol;
    c->gate = gc->gate;
    c->pitch_cents = gc->pitch_cents;
    c->current_note = gc->current_note;
    c->snap = gc->snap;
    c->lfo_sync = gc->lfo_sync; /* the part's, which the claim left behind */
    /* Carrier level as note_on composes it, so a vel/vol below unity lands. */
    recompose_carriers(s, ch);
  } else if (ch < 10) {
    MMLPsgCh *p = &s->psg[ch - 6];
    const MMLPsgCh *gp = &g->c.psg;
    p->vel_base = gp->vel_base;
    p->vel = gp->vel;
    p->vol_base = gp->vol_base;
    p->vol = gp->vol;
    p->gate = gp->gate;
    p->pitch_cents = gp->pitch_cents;
    p->current_note = gp->current_note;
    p->snap = gp->snap;
    if (ch == 9) s->noise_mode = g->noise_mode; /* the effect set its own */
  } else {
    /* A PCM voice's levels and the track's own points; what the engine plays
     * (the effect's tail, if any) is left to it. */
    MMLPcmVoice *v = &s->pcm[ch - CH_PCM1];
    const MMLPcmVoice *gv = &g->c.pcm;
    v->vel_base = gv->vel_base;
    v->vel = gv->vel;
    v->vol_base = gv->vol_base;
    v->vol = gv->vol;
    v->o_has_rs = gv->o_has_rs;
    v->o_r_kind = gv->o_r_kind;
    v->o_has_ls = gv->o_has_ls;
    v->o_l_kind = gv->o_l_kind;
    v->o_rs = gv->o_rs;
    v->o_r_bound = gv->o_r_bound;
    v->o_ls = gv->o_ls;
    v->o_l_bound = gv->o_l_bound;
  }
  int bank = sweep_bank(ch), mc = macro_ch(ch);
  s->sweeps[bank][0] = g->sweeps[0];
  s->sweeps[bank][1] = g->sweeps[1];
  if (g->sweeps[0].active || g->sweeps[1].active) s->sweep_live |= 1u << bank;
  for (int i = 0; i < g->bind_count; i++) s->binds[mc][i] = g->binds[i];
  s->bind_count[mc] = g->bind_count;
  s->off_acc[mc] = g->off_acc;
}

/* A suspended track's only way back is the reclaim of the effect that
 * displaced it. Anything that takes the channel away from that arrangement has
 * to DISSOLVE it: otherwise the track is stranded — suspended forever, never
 * dispatching — and the effect's own end would later restore it over whoever
 * owns the channel by then. */
static void release_suspended(MMLSeq *s, MMLTrack *t) {
  if (!t->suspended) return;
  t->suspended = 0;
  t->running = 0; /* its ghost is all it had of the channel */
  t->fading = 0;
  s->ghost[ghost_ix(t->channel_id)].live = 0;
  uint8_t idx = (uint8_t)(t - s->trk);
  for (uint8_t i = 0; i < s->track_count; i++)
    if (s->trk[i].is_se && s->trk[i].displaced == idx) s->trk[i].displaced = 0xff;
}

/* SE-end: give back what the SE stole. Hooked at the SE track's END_OF_TRACK,
 * at mml_stop_track and at a fade's terminal stop (a held or looping SE ends
 * on one of the latter two). */
static void reclaim_se(MMLSeq *s, MMLTrack *se) {
  if (!se->is_se) return;
  const uint8_t d = se->displaced;
  se->is_se = 0;
  se->displaced = 0xff;
  /* The DAC's pan the song's again (another effect's while one plays). */
  if (se->channel_id >= CH_PCM1 && se->channel_id <= CH_PCM3) ym(s, 1, 0xb6, b4_of(s, 5));
  if (d >= s->track_count) return; /* 0xFF, or a track that is gone */
  MMLTrack *owner = &s->trk[d];
  if (!owner->suspended) return;
  owner->suspended = 0;
  /* A part that ended under the effect leaves the channel as the effect did. */
  if (owner->running) ghost_restore(s, owner->channel_id);
  else s->ghost[ghost_ix(owner->channel_id)].live = 0;
}

/* ── Track lifecycle (driver.md §6.5, §2.2, §2.5) ──────────────────────────
 * Ported from drv-player's _startTrack. START_TRACK evicts the channel's
 * owner (a scene transition); an effect's part (mml_play_se) suspends it
 * instead, playing on into a ghost of the channel, so the effect's end can put
 * it back — that difference is the whole SE story.
 */
static void start_track_ex(MMLSeq *s, MMLTrack *t, int as_se, uint8_t prio) {
  int ch = t->channel_id;
  /* What this track displaced LAST time is not what it displaces now. Both are
   * cleared before the branches below so that a start which takes neither
   * branch — an effect on a free channel, or a plain start — cannot inherit a
   * stale one and hand a channel back to a part that no longer owns it. */
  t->displaced = 0xff;
  if (!as_se) t->se_index = 0xff;
  /* Channel ownership, on every channel a track owns (owned_ch). */
  if (owned_ch(ch)) {
    /* The channel's current owner: running and not suspended. For an SE it is
     * either the BGM (a fresh steal) or an SE already playing (preempt). */
    MMLTrack *owner = 0;
    for (uint8_t i = 0; i < s->track_count; i++) {
      MMLTrack *o = &s->trk[i];
      if (o != t && o->running && !o->suspended && o->channel_id == ch) {
        owner = o;
        break;
      }
    }
    if (as_se) {
      if (owner && owner->is_se) {
        /* Same-channel priority. A lower-priority SE is DROPPED, and the drop
         * must not touch the one playing — so the return is before any write.
         * Equal or higher preempts: silence the old SE, inherit the BGM it
         * displaced (whose ghost stays on the channel; only the last SE
         * restores it). */
        if (prio < owner->se_prio) return;
        channel_off(s, ch);
        t->displaced = owner->displaced;
        owner->displaced = 0xff; /* the duty moves; it is not shared */
        owner->running = 0;
        owner->is_se = 0;
      } else if (owner) {
        /* A fresh steal: the owner is suspended and plays on into a ghost of
         * the channel as it leaves it — taken before the note is silenced, so
         * the ghost's note is still keyed, and before the level reset below. */
        ghost_capture(s, ch);
        channel_off(s, ch);
        owner->suspended = 1;
        t->displaced = (uint8_t)(owner - s->trk);
      }
      t->se_prio = prio;
    } else if (owner) {
      stop_track(s, owner); /* a scene transition evicts */
    }
    /* Claiming a channel resets its level state to defaults, so a track that
     * relies on the default velocity (no PARAM_SET of its own) sounds right
     * after stealing a channel someone else had faded — and its :lfo-sync, the
     * part's: an effect's key-ons never restart the song's LFO. */
    if (ch < 6) {
      s->fm[ch].lfo_sync = 0;
      s->fm[ch].vel_base = VEL_MAX;
      s->fm[ch].vel = VEL_MAX;
      s->fm[ch].vol = VOL_UNITY;
      s->fm[ch].vol_base = VOL_UNITY;
      s->fm[ch].gate = 8;
    } else if (ch < 10) {
      s->psg[ch - 6].vel_base = VEL_MAX;
      s->psg[ch - 6].vel = VEL_MAX;
      s->psg[ch - 6].vol = VOL_UNITY;
      s->psg[ch - 6].vol_base = VOL_UNITY;
      s->psg[ch - 6].gate = 8;
    } else {
      /* A PCM voice's: its levels, and no points of the track's own. */
      MMLPcmVoice *v = &s->pcm[ch - CH_PCM1];
      v->vel_base = v->vel = VEL_MAX;
      v->vol_base = v->vol = VOL_UNITY;
      v->o_has_rs = v->o_r_kind = v->o_has_ls = v->o_l_kind = 0;
    }
    /* …and its modulators, for the same reason: they belong to the part that
     * just lost the channel. An SE put the owner's in its ghost a few lines
     * up, so this is also what stops the displaced BGM's macro from playing the
     * SE through. */
    clear_channel_modulators(s, ch);
    /* Any OTHER part still suspended on this channel loses it for good —
     * everything except the one this start just took charge of, which is either
     * the owner it suspended or the one it inherited by preempting. */
    for (uint8_t i = 0; i < s->track_count; i++) {
      MMLTrack *o = &s->trk[i];
      if (o != t && o->suspended && o->channel_id == ch && i != t->displaced)
        release_suspended(s, o);
    }
    /* A plain start owns the channel outright; a part it restarts that was
     * displaced plays from the top, not out of its ghost. */
    if (!as_se) s->ghost[ghost_ix(ch)].live = 0;
  }

  t->pc = t->event_offset;
  t->acc = 0;
  t->wait = 0;
  t->gate_left = -1;
  t->pending_off = 0;
  t->keyed_now = t->off_next = 0;
  t->trig_byte = 0;
  t->csm_on = 0;
  t->depth = 0;
  t->held = 0;
  t->fading = 0;
  t->running = 1;
  t->fresh = 1; /* the leading setup runs at the next frame's head (§4.2) */
  t->suspended = 0;
  t->is_se = (uint8_t)as_se;
  /* A PCM effect: the DAC's pan is its own from here, at centre. */
  if (as_se && ch >= CH_PCM1 && ch <= CH_PCM3) {
    s->se_pan = 0;
    ym(s, 1, 0xb6, b4_of(s, 5));
  }
}

static MMLTrack *track_by_id(MMLSeq *s, uint8_t track_id) {
  uint8_t i = s->track_index[track_id];
  return i != 0xff ? &s->trk[i] : 0;
}
const MMLTrack *mml_track_by_id(const MMLSeq *s, uint8_t track_id) {
  return track_by_id((MMLSeq *)s, track_id);
}

void mml_start_track(MMLSeq *s, uint8_t track_id) {
  MMLTrack *t = track_by_id(s, track_id);
  if (t) start_track_ex(s, t, 0, 0);
}

/* A def-se, by its number (mmb.md §16): every part starts as an SE — the
 * channel's owner suspended, not evicted (driver.md §2.5) — at the effect's
 * own priority, or the one the host passes. */
void mml_play_se(MMLSeq *s, uint8_t se, int priority) {
  if (se >= s->se_count) return;
  const uint8_t *e = s->se_table + (uint32_t)se * 3;
  uint8_t prio = priority == MML_SE_PRIO_DEFAULT ? e[0] : (uint8_t)priority;
  for (uint8_t k = 0; k < e[2]; k++) {
    MMLTrack *t = track_by_id(s, (uint8_t)(e[1] + k));
    if (!t) continue;
    t->se_index = se;
    start_track_ex(s, t, 1, prio);
  }
}
void mml_stop_se(MMLSeq *s, uint8_t se) {
  if (se >= s->se_count) return;
  const uint8_t *e = s->se_table + (uint32_t)se * 3;
  for (uint8_t k = 0; k < e[2]; k++) mml_stop_track(s, (uint8_t)(e[1] + k));
}
uint8_t mml_se_count(const MMLSeq *s) { return s->se_count; }
void mml_start_song(MMLSeq *s) {
  for (uint8_t i = 0; i < s->track_count; i++)
    if (!(s->trk[i].flags & TRACK_FLAG_IS_SE)) start_track_ex(s, &s->trk[i], 0, 0);
}
int mml_se_playing(const MMLSeq *s, uint8_t se) {
  if (se >= s->se_count) return 0;
  const uint8_t *e = s->se_table + (uint32_t)se * 3;
  for (uint8_t i = 0; i < s->track_count; i++) {
    const MMLTrack *t = &s->trk[i];
    if (t->running && t->track_id >= e[1] && t->track_id < e[1] + e[2]) return 1;
  }
  return 0;
}

/* PRIME (host command 0x08): every idle track's leading setup, now.
 *
 * A track's first frame is its setup — VOICE_SET, PARAM_SETs — and every write
 * of it has to cross the wire before the first note can sound behind it
 * (driver.md §4.1: ~30 writes a channel, 960 a second). Run at load, while
 * nothing plays, the setup reaches the chip early: each track is started, its
 * leading setup dispatched up to the first note, and stopped again before
 * it sounds. The real start later does everything it always did; the change-
 * only write path finds the registers already holding those values and sends
 * only what differs. So the chip is in the same state at every point after the
 * start as without priming — the writes simply left earlier.
 *
 * An effect's part is primed too when it is the first effect part on a channel
 * no song track uses: its voice is then in place before the game fires it, and
 * the effect writes only its levels, pitch and key-on. One a channel — a later
 * part there would replace that voice. Its head TEMPO_SET reaches only its
 * own clock (the flag routes it, dispatch), so the song's tempo is untouched.
 *
 * Skipped: a channel a running track owns (priming would rewrite a sounding
 * voice), channels without a block (FM3 ops, PCM), and CSM tracks, whose setup
 * switches CH3 into CSM mode. The setup's sweeps are cleared after it: the real
 * start runs them again, from the register the setup left. */
void mml_prime_tracks(MMLSeq *s) {
  for (uint8_t i = 0; i < s->track_count; i++) {
    MMLTrack *t = &s->trk[i];
    const int ch = t->channel_id;
    if (ch >= 10 || (t->flags & TRACK_FLAG_IS_CSM) || t->running) continue;
    int owned = 0;
    for (uint8_t j = 0; j < s->track_count; j++) {
      const MMLTrack *o = &s->trk[j];
      if (o->channel_id != ch) continue;
      if (o->running) owned = 1;
      /* an effect part gives way to any song track there and to an earlier part */
      if ((t->flags & TRACK_FLAG_IS_SE) && (j < i || !(o->flags & TRACK_FLAG_IS_SE))) owned = 1;
    }
    if (owned) continue;
    mml_start_track(s, t->track_id);
    dispatch(s, t); /* fresh: the leading setup, up to the first note */
    t->fresh = 0;
    t->running = 0; /* never keyed, so stopping writes nothing */
    clear_channel_modulators(s, ch);
  }
}

void mml_stop_track(MMLSeq *s, uint8_t track_id) {
  for (uint8_t i = 0; i < s->track_count; i++) {
    MMLTrack *t = &s->trk[i];
    if (t->track_id != track_id) continue;
    if (t->suspended) {
      /* A part an effect displaced, and the game asked it to stop: it must not
       * come back when that effect ends. Its channel is the effect's — nothing
       * is written. */
      release_suspended(s, t);
    } else if (t->running) {
      stop_track(s, t);
      /* An SE stopped by the host gives its channel back like one that ended. */
      reclaim_se(s, t);
    }
  }
}
