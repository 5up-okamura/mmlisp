/* MMLispDRV — the sequencer's frames turned into the pair transport (docs/driver.md §6.6).
 *
 * The sequencer (mmlispseq.c) renders each frame into a queue of register
 * writes in the order it made them, and the PCM commands docs/driver.md §6.3
 * describes. This module is what the host does with a frame now that the Z80
 * consumes {op, val} PAIRS:
 *
 *   FM writes    -> pairs, port 0 in order, port 1 held back to the frame's
 *                   end or to an fm4-6 key edge (mmlpairs.c writes_body), a
 *                   PORT pair where the port changes and a pitch pair
 *                   ($A4-$A6 then $A0-$A2, either port) kept whole
 *   PCM commands -> pairs into the engine's state block (driver.md §6.1): a
 *                   start is the voice's level page (the master folded in),
 *                   the staged source, END and WRAP that changed, and a new
 *                   start generation; a retarget the END and WRAP and a new
 *                   end generation. A generation pair is followed by the
 *                   image's `idle_after_gen` IDLE pairs before any staged
 *                   store for the same voice. A hold (the operator image) is
 *                   FM pairs: see THE HOLD below
 *   PSG bytes    -> a queue the host writes straight to $C00011, one grab
 *                   period late so they land with the FM they were cued with
 *
 * THE PCM LANE. The PCM pairs (and the DAC enable, $2B, which a start must not
 * overtake) go into a queue of their own that a grab drains BEFORE the FM
 * queue, frame by frame: a drum's start waits for the frames before it, never
 * behind a burst's FM backlog (a voice change over six channels is ~200 pairs,
 * twelve grabs). The FM writes keep their order among themselves.
 *
 * THE HOLD (the operator image: PCM on an FM channel's operators). An operator
 * at F-number 0 keeps its phase, and one stopped at its peak is a DAC whose
 * level is its TL. PCM_HOLD names a channel and its sample operators, and the
 * converter stops them there: MUL 1 on the positive operators and MUL 3 on the
 * negative, a key-off, then THE RUN — the image's hold F-number, the key-on
 * and, a lap of pairs after it, F-number 0 — then the patch's DT/MUL back. A
 * quarter period of that F-number is a lap, so the one write stops MUL 1 at
 * 90° and MUL 3 at 270°. The run's pairs are timed by the engine's lap, so
 * they are queued as a run a grab takes whole or not at all, its PORT pairs
 * its own. On CH3 in its special mode the run is made in the normal mode (one
 * F-number stops all four; four stops a pair apart lose the hold): $27's bits
 * off, the sample operators' own F-numbers at 0, and the bits back after.
 *
 * Portable C99 with no SGDK dependency, like the sequencer, so it is gated on
 * the host against its JS twin (tools/pairs-model.mjs, `npm run pairs-gate`).
 */
#ifndef MMLPAIRS_H
#define MMLPAIRS_H

/* The same type source as mmlispseq.h: SGDK's own under SGDK_GCC, the
 * standard header on the host. Pulling <stdint.h> into an SGDK build collides
 * with types.h's s8. */
#ifdef SGDK_GCC
#include <types.h>
#else
#include <stdint.h>
#endif
#include "mmlispseq.h"   /* MMLSeq, MMLFrameView: mmlp_render reads the sequencer */

/* What the engine image's header says (sgdk/mmlispdrv_bin.h); passed in so
 * this file compiles on the host without SGDK's types. The state block's ops
 * are fixed by the ABI: voice v's LEVEL is 1 + 9v, SRC 2..3, END 4..5, WRAP
 * 6..7, START 8, RETARGET 9 (+ 9v); 0 is IDLE. */
typedef struct {
  uint16_t fifo;         /* the pair page in Z80 RAM */
  uint8_t fifo_pairs;    /* 128 */
  uint8_t pairs_per_grab;/* what one grab writes, IDLE-padded */
  uint8_t lut_page;      /* the rung pages' first page: + 0 silence .. + 7 unity */
  uint8_t op_port;       /* $20 */
  uint8_t voices;        /* PCM voices the image plays */
  uint8_t idle_after_gen;/* IDLE pairs after a generation pair, per image */
  uint8_t ahead;         /* pairs past the engine's index a grab writes at, the
                            index read just before the plan; 0 = MMLP_AHEAD */
  uint8_t banked;        /* block-banked image: fresh index, banked_writes' FM order */
  uint8_t lap_pairs;     /* the operator image: pairs the engine reads a lap; 0 = no hold */
  uint16_t hold_fnum;    /* …and the F-number (block 1) whose quarter period is a lap */
} MMLPairsCfg;

#define MMLP_VOICES 3

#define MMLP_QUEUE 1024   /* pairs the host holds while the wire catches up */
#define MMLP_LANE  256    /* the PCM lane's pairs */
#define MMLP_PSG   256    /* PSG bytes held for one grab period */
#define MMLP_FRAMES 8     /* frames queued ahead whose ends are remembered (a power of two) */
/* WHERE A GRAB WRITES: this many pairs past the engine's index, read by the
 * host just before it plans (a poll grab). Everything past the index waits on
 * the wire — at 1 pair a millisecond on the light images and ~0.55 on the
 * banked ones, 8 is 5–8 ms of latency on every write. What has to fit inside
 * is the 68000's time between the poll and the write (the plan, a few
 * thousand cycles) plus any interrupt that lands between them; a grab delayed
 * past it finds out itself (mmlp_in_time) and copies nothing. */
#define MMLP_AHEAD 8
#define MMLP_MAX_GRAB 32  /* the largest pairs_per_grab mmlp_plan will be asked for */
/* A RUN's head in the pair queue: the next `op` entries are pairs as they go
 * on the wire, all in one grab, and leave the engine writing port `val`. */
#define MMLP_RUN 0xfe

typedef struct {
  MMLPairsCfg cfg;
  /* The pair queue: {port, reg, val} entries, port 0xff for a pair sent as it
   * is (a state store, a run's pairs), MMLP_RUN for a run's head. */
  uint8_t q_port[MMLP_QUEUE], q_op[MMLP_QUEUE], q_val[MMLP_QUEUE];
  uint16_t q_head, q_tail;
  uint16_t q_work;       /* the producer's cursor while a frame is taken in */
  /* The PCM lane, the same way: state stores (port 0xff) and $2B (port 0). */
  uint8_t l_port[MMLP_LANE], l_op[MMLP_LANE], l_val[MMLP_LANE];
  uint16_t l_head, l_tail, l_work;
  /* The PSG queue, released one grab late. */
  uint8_t psg[MMLP_PSG];
  uint16_t psg_head, psg_tail, psg_mark, psg_work;
  /* FRAMES. Where each queued frame ends in every queue,
   * so a grab sends only the frames whose time has come (mmlp_plan). */
  uint16_t frames_in;               /* frames taken in: the next frame's number */
  uint16_t end_q[MMLP_FRAMES], end_psg[MMLP_FRAMES], end_l[MMLP_FRAMES];
  /* The producer's state. */
  uint8_t chip_port;     /* the port the engine's RAW arm currently writes */
  uint8_t head;          /* H: the next pair position in the page (0..127) */
  uint8_t last_fifo;
  uint8_t head_valid;    /* H has been placed relative to a read index */
  uint8_t fm_mod[6];
  uint8_t mode27;        /* the last $27 seen: CH3 special/CSM bits 6-7 */
  uint8_t master_shift;  /* the last PCM_MASTER */
  /* Per voice: the last shift byte (0xFF = none yet), the level page sent, the
   * staged bytes as last sent (src, end, wrap; lo/hi) once a start has sent them
   * all, the two generations, and the pairs planned since the voice's last
   * generation pair (saturating). */
  uint8_t shift[MMLP_VOICES], page[MMLP_VOICES];
  uint8_t staged[MMLP_VOICES][6], staged_valid[MMLP_VOICES];
  uint16_t bank[MMLP_VOICES];
  uint8_t bank_valid[MMLP_VOICES];
  uint8_t start_gen[MMLP_VOICES], end_gen[MMLP_VOICES];
  uint8_t since_gen[MMLP_VOICES];
  /* Counters a host can show. */
  uint16_t fault;          /* PCM commands for a voice the image does not have */
  uint16_t overflow;       /* pairs that did not fit the queue */
  uint16_t grabs, pairs_written;
  uint16_t late;           /* grabs that found the engine already past `dst` */
  /* What the last plan took, so a grab that turns out late can give it back. */
  uint16_t undo_tail, undo_ltail;
  uint8_t undo_head, undo_head_valid;
  uint8_t undo_port, undo_n, undo_since[MMLP_VOICES];
} MMLPairs;

void mmlp_init(MMLPairs *p, const MMLPairsCfg *cfg);

/* Run one frame of the sequencer (or drain one) and take it into the queues —
 * what the SGDK host does. ONE PRODUCER, ONE CONSUMER: this may run in the
 * main loop while mmlp_plan / mmlp_psg_take run from an interrupt. The
 * producer publishes a whole frame with one store per queue, and each side
 * writes only its own cursor, so no lock is needed on a single CPU whose
 * interrupts run to completion. Two consumers must not overlap (the SGDK host
 * keeps a flag for that). */
void mmlp_render(MMLPairs *p, MMLSeq *s);
void mmlp_drain(MMLPairs *p, MMLSeq *s);

/* The same frame from bytes — how the gates hand one over (drv/68k/gate_main
 * --frames writes them; tools/pairs-model.mjs FrameRecorder makes them from
 * the JS reference): [n_pcm] [the PCM commands] then {port, addr, data} per
 * register write, in the sequencer's order, to the end of the record. Equal
 * to mmlp_render state for state (pairs-gate). */
void mmlp_frame(MMLPairs *p, const uint8_t *rec, uint16_t len);

/* WHICH FRAMES MAY GO. `release` is how many frames' time has come: frames
 * 0 .. release-1 may be written, later ones wait even if they are queued. So
 * the host can render ahead (the SGDK host renders two frames early) and the
 * pairs still leave on their own frame — a render that runs late delays
 * nothing that was ready, and nothing goes out early. Frames more than
 * MMLP_FRAMES ahead of `release` must not be queued; `release` = frames_in
 * sends whatever is queued. Counts wrap at 16 bits and compare as such. */

/* Plan one grab. `fifo_lo` is the byte the engine publishes (its next pair's
 * byte offset into the page), read just before the call, or 0xff for none
 * yet. Fills `ops[k]` and `vals[k]` for the grab's pairs_per_grab positions —
 * the real pairs, then IDLE — and returns how many are real; `*dst` is the Z80
 * address of the first. Zero means nothing to write this time (the host still
 * reads fifo_lo), and then the arrays are left as they were. Two arrays, not
 * one interleaved run, because that is how the SGDK host stores them: MOVEP
 * writes every other byte of the page (mmlispdrv.c). */
uint16_t mmlp_plan(MMLPairs *p, uint8_t fifo_lo, uint16_t release, uint8_t *ops, uint8_t *vals, uint16_t *dst);

/* THE IN-GRAB TEST. The destination was chosen MMLP_AHEAD pairs past the
 * index read just before the plan. A grab delayed between that read and its
 * write (an interrupt in between, a bus already held) can find the engine
 * already at or past `dst`; pairs written there would wait a whole page cycle
 * (~64 ms) and the next grab's pairs, placed from a fresh index, would be read
 * BEFORE them. So the grab reads the index again and copies only when the
 * engine has not reached `dst`: the index moved by less than `dst` was ahead
 * of it. One byte subtraction and compare, with the bus held; everything else
 * is planned. */
static inline int mmlp_in_time(uint8_t lo_prev, uint16_t dst, uint8_t lo_now) {
  return (uint8_t)(lo_now - lo_prev) < (uint8_t)((uint8_t)dst - lo_prev);
}

/* The grab was late and copied nothing: put the planned pairs back at the
 * front of the queue. Everything written before `dst` has been consumed (the
 * engine passed it), so the next plan places the head from the fresh index. */
void mmlp_abort(MMLPairs *p);

/* PSG bytes released for this grab period: those of released frames (as
 * mmlp_plan) that were already released at the previous call — one grab late,
 * so they land about when the FM they were cued with leaves the pair page.
 * Returns how many were copied into `out` (at most `max`). */
uint16_t mmlp_psg_take(MMLPairs *p, uint16_t release, uint8_t *out, uint16_t max);

/* Pairs still waiting, in both queues. */
uint16_t mmlp_pending(const MMLPairs *p);

/* The rung page a voice's shift byte (8 = mute) and the master's shift name. */
uint8_t mmlp_level_page(const MMLPairsCfg *cfg, uint8_t shift, uint8_t master_shift);

#endif
