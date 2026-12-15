// The language reference the Library panel lists (its Ref source): one entry
// per feature, in English. docs/language.md is the full text and wins where
// the two differ; this is the short form, written to be searched and
// inserted. `cd tools && npm run check:reference` compiles every example.
//
// An entry:
//   name     what the list shows and the search matches first; a form's is
//            how it is written, `(def-fm …)`, and its head finds it too
//   aliases  other names it is found by (`:vel+` finds :vel)
//   prefixes word starts that belong to it (`:tl` covers :tl1–:tl4)
//   cat      its category (REFERENCE_CATEGORIES)
//   syntax   how it is written
//   summary  one or two sentences: what it does, its range and default
//   tracks   the tracks it applies to — 'fm' / 'psg' / 'pcm' / 'wave' — or null for
//            anywhere (Library's Fits track filter reads it)
//   insert   the text Insert puts at the cursor
//   example  a whole score that compiles clean; ▶ plays it
//   section  the language.md section that has the rest

export const REFERENCE_CATEGORIES = [
  ['score', 'Score and song-wide'],
  ['channels', 'Channels'],
  ['notes', 'Notes and lengths'],
  ['track', 'Track keywords'],
  ['fm', 'FM voices and registers'],
  ['defs', 'Definitions and values'],
  ['macros', 'Macros'],
  ['curves', 'Curves'],
  ['effects', 'Echo, delay, glide'],
  ['flow', 'Loops and flow'],
  ['fm3', 'FM3 and CSM'],
  ['pcm', 'PCM samples'],
  ['fx', 'Sample effects (:fx)'],
];

const FM = ['fm'];
const PSG = ['psg'];
const PCM = ['pcm'];
const FM_PSG = ['fm', 'psg'];
const WAVE = ['wave'];
const MIDI = ['midi'];

export const REFERENCE = [
  // ---- score and song-wide -------------------------------------------------
  {
    name: '(def-score …)', aliases: [':title', ':composer', ':author', ':pcm-voices'], cat: 'score', section: '§1', tracks: null,
    syntax: '(def-score :title "…" :composer "…" :author "…" :pcm-voices N)',
    summary: 'The score\'s settings: its metadata, and how many PCM voices the driver plays (0–3; fewer voices, a higher DAC rate). Every key is optional.',
    insert: '(def-score :title "" :composer "" :author "")',
    example: '(def-score :title "Demo" :composer "Me")\n(fm1 c e g)',
  },
  {
    name: '(import …)', aliases: [':over'], cat: 'score', section: '§9.2', tracks: null,
    syntax: '(import "path/set.mmlisp")  ·  (import "path" :over)  ·  (import "path" :fx [...])',
    summary: 'Folds another file\'s defs in at compile time, under this file\'s own. Its def-val, def-score, def-mod and tracks are not imported. Two imports defining one name conflict, unless the later one says :over — then it replaces the earlier ones\' defs and the rest stay.',
    insert: '(import "presets/gm/set.mmlisp")',
    example: '(import "presets/gm-drums/set.mmlisp")\n(import "presets/tr808/set.mmlisp" :over)\n(pcm1 :len 8 kick c cabasa c)',
  },
  {
    name: ':tempo', cat: 'score', section: '§5', tracks: null,
    syntax: ':tempo BPM  ·  :tempo (curve …)  ·  :tempo+ N  ·  :tempo* N  ·  :tempo none',
    summary: 'Song-wide tempo, written on any track; a curve sweeps it. Default 120.',
    insert: ':tempo 120',
    example: '(fm1 :tempo 90 c e g :tempo (linear 90..180 :len 1) c e g c e g)',
  },
  {
    name: ':master', cat: 'score', section: '§6', tracks: null,
    syntax: ':master 0–31  ·  :master (curve …)',
    summary: 'Song-wide fader with unity at 31; 0 is a hard mute. A curve fades it.',
    insert: ':master 31',
    example: '(fm1 :len 4 c e g :master (linear 31..10 :len 1) c e g c)',
  },
  {
    name: ':lfo-rate', cat: 'score', section: '§1', tracks: null,
    syntax: ':lfo-rate 0–8',
    summary: 'The chip\'s one LFO, song-wide; 0 is off. A voice takes it through :ams (level) and :fms (pitch). On x68k it sets the OPM\'s LFO to the nearest frequency at full depth.',
    insert: ':lfo-rate 5',
    example: '(fm1 :lfo-rate 5 :fms 5 :len 2 c e)',
  },
  {
    name: ':lfo-freq', aliases: [':lfo-pmd', ':lfo-amd', ':lfo-wave'], cat: 'score', section: '§19', tracks: null,
    syntax: ':lfo-freq 0–255  ·  :lfo-pmd 0–127  ·  :lfo-amd 0–127  ·  :lfo-wave saw | square | triangle | noise  ·  fc: :lfo-wave [32 steps]',
    summary: 'x68k: the YM2151\'s LFO, song-wide — its frequency, how deep it moves pitch and level, and its waveform. A voice takes it through :fms and :ams as on the OPN. pce: :lfo-freq is the HuC6280\'s LFO speed (larger faster); wave1 takes it with :fms 0–3, its shape and speed are wave2\'s. fc: the FDS\'s modulation of fds-wave — :lfo-wave a table of 32 steps (0 1 2 4 -1 -2 -4 or reset) added up in a counter (one value: no macro), :lfo-pmd 0–63 its depth, :lfo-freq 0–4095 its rate.',
    insert: ':lfo-freq 200',
    example: '(def-score :target x68k)\n(fm1 :lfo-freq 200 :lfo-pmd 40 :lfo-wave triangle :fms 4 :len 2 c e)',
  },
  {
    name: ':lfo-sync', aliases: ['lfo sync', 'lfo reset'], cat: 'track', section: '§5', tracks: ['fm', 'wave'],
    syntax: ':lfo-sync on | off',
    summary: 'on: each key-on of the track (a note, a :keyon retrigger, an fm3-N operator — not a tie or slur) starts the song\'s LFO over, for every channel it sways, as MXDRV\'s MH sync does. Sticky, off at the start. On FM (md, pc88, x68k), pce\'s wave and noise channels and the FDS (its counter back to 0).',
    insert: ':lfo-sync on',
    example: '(fm1 :lfo-rate 3 :fms 6 :lfo-sync on :len 2 c e g c)',
  },
  {
    name: ':target', aliases: ['pc88', 'x68k', 'msx', 'pce', 'fc', 'gb', 'midi', 'md', 'target'], cat: 'score', section: '§19', tracks: null,
    syntax: '(def-score :target md | pc88 | x68k | msx | pce | fc | gb | midi)',
    summary: 'The machine the score is for. md, the Mega Drive, is the default; pc88 is the PC-8801 with Sound Board II (YM2608), which plays, renders WAV and exports VGM with FM, the SSG, the rhythm and the ADPCM-B; the rhythm plays from the user\'s own ROM (File > Import > YM2608 Rhythm ROM…), else from an imported kit\'s files. x68k is the X68000\'s YM2151: eight FM channels and the noise, as VGM and WAV. msx is the MSX\'s PSG, an AY-3-8910: sqr1–sqr3 and the noise as on pc88, as VGM and WAV. pce is the PC Engine\'s HuC6280: six wave channels, wave1–wave6, two of them noise, as VGM and WAV. gb is the Game Boy\'s APU: sqr1 / sqr2 the pulses, wave and noise, as VGM and WAV. fc is the Famicom\'s 2A03: sqr1 / sqr2 the pulses, tri, noise and pcm1 (the DMC), as VGM and WAV — and its expansion chips where a score names their channels, each named by its chip (vrc6-sqr1, fds-wave …); VGM leaves out a chip it has no command for, WAV plays it. midi is a General MIDI instrument: ch1–ch16 but ch10, and drum1–drum8 — no sound of its own: File > Export > MIDI… writes it, MMLisp > MIDI > Output plays it (a MIDI port, or a GM SoundFont in the page), and its WAV is rendered on that SoundFont.',
    insert: '(def-score :target pc88)',
    example: '(def-score :target pc88)\n(fm6 :len 8 c e g e)\n(rhythm1 :len 4 kick c c snare c c)',
  },
  {
    name: ':noise-rate', cat: 'score', section: '§19', tracks: null,
    syntax: ':noise-rate 1–31 (md: 1–1023)',
    summary: 'pc88, x68k, msx and fc\'s 5B: the chip\'s one noise period, song-wide; lower is higher, 9 to start (8 on msx and the 5B). On pc88 and msx a sqr track hears it with :mode noise or both (on fc a 5b-sqr track), and a note\'s (macro :noise-rate …) steps it through a drum hit; on x68k fm8 with :mode noise, or the noise track. On md it is the PSG\'s tone 3 period, 1–1023, which the noise takes in :mode white3 or periodic3: 1 the fastest, above any note\'s; a value or a sweep, and a noise note\'s (macro :noise-rate …) steps it through a drum hit there too. sqr3\'s notes write the same period, and the later write is heard.',
    insert: ':noise-rate 9',
    example: '(def-score :target pc88)\n(sqr1 :mode both :noise-rate 4 :len 8 c e :noise-rate (linear 4..31 :len 2) g e c e g e)',
  },
  {
    name: ':env', aliases: ['envelope', 'buzzer', ':env-rate', ':env-semi', ':env-detune'], cat: 'track', section: '§19', tracks: ['psg'],
    syntax: ':env 0–15 | none  ·  :env-rate Hz | note  ·  :env-semi n  ·  :env-detune n',
    summary: 'pc88 and msx: the SSG channel\'s level is the hardware envelope, the number its shape (8 and 12 saws, 10 and 14 triangles, 0 and 9 a decay), started over at each key-on; none gives the level back. A (macro :env [10 none]) steps it a frame: a frame of envelope as an attack; a step onto the shape running rides it, another starts it over. :env-rate is the song\'s one period, a cycle\'s Hz or note (the writing track\'s pitch), which the track\'s :env-semi moves by semitones and :env-detune by register steps (+ lower). With :mode env the envelope alone sounds: a buzzer; with :mode tone a step of detune beats the timbre.',
    insert: ':env 8 :env-rate note :mode env',
    example: '(def-score :target msx)\n(sqr1 :env 8 :env-rate note :mode env :oct 2 :len 8 c c g g a a g _)',
  },
  {
    name: ':prio', cat: 'score', section: '§1', tracks: null,
    syntax: '(fm1 :prio N …)',
    summary: 'Right after the channel name only. Forms of one channel with different :prio are layers on one voice: the lower number wins, a lower layer\'s note sounds in the higher one\'s gaps. The voice, :pan and :vol go to the higher layer that sets them. Default 8.',
    insert: ':prio 1',
    example: '(fm1 :prio 1 :len 4 c _ _ g _ _)\n(fm1 :prio 5 :len 16 e e e e e e e e e e e e e e e e e e e e e e e e)',
  },
  {
    name: '(def-mod …)', aliases: [':ch', ':voice'], cat: 'score', section: '§9.4', tracks: null,
    syntax: '(def-mod [:ch c|[c …]] [:voice v|[v …]] :keyon off | :vel V | :vel+ N | :vel* R)',
    summary: 'Rewrites every note it selects, score-wide: :keyon off turns them into rests (play the part yourself on the keys), the vel ops move their velocity, clamped to 0–15.',
    insert: '(def-mod :ch fm1 :keyon off)',
    example: '(def-mod :ch fm2 :keyon off)\n(fm1 :len 4 c e g e)\n(fm2 :len 4 g b > d < b)',
  },

  // ---- channels ------------------------------------------------------------
  {
    name: '(fm1 …)', aliases: ['fm2', 'fm3', 'fm4', 'fm5', 'fm6', 'fm7', 'fm8', 'fm9'], cat: 'channels', section: '§2', tracks: FM,
    syntax: '(fm1 …)',
    summary: 'The YM2612\'s six FM channels. fm6 shares the PCM\'s DAC in turn: a PCM note takes it, an fm6 note gives it back to FM. On x68k the YM2151 has eight, fm1–fm8; on msx the FM-PAC\'s YM2413 nine 2-op ones, fm1–fm9.',
    insert: '(fm1 :len 8 c d e f)',
    example: '(fm1 :len 8 c d e f g a b > c)',
  },
  {
    name: '(sqr1 …)', aliases: ['sqr2', 'sqr3', 'psg'], cat: 'channels', section: '§2', tracks: PSG,
    syntax: '(sqr1 …)',
    summary: 'The PSG\'s three square-wave channels. No voice of their own: shape a note with a macro. On fc and gb sqr1 and sqr2 are the chip\'s pulses, their shape :duty.',
    insert: '(sqr1 :len 8 c e g e)',
    example: '(sqr1 :oct 5 :len 8 c e g e)',
  },
  {
    name: '(wave1 …)', aliases: ['wave2', 'wave3', 'wave4', 'wave5', 'wave6', 'scc', 'wavetable'], cat: 'channels', section: '§19', tracks: WAVE,
    syntax: '(def-score :target msx) (wave1 name …)',
    summary: 'msx: the SCC\'s five wavetable channels, wave1–wave5; pce: the HuC6280\'s six. Each plays the def-wave named in it (a square until then) — at a 4-bit volume on the SCC, where wave4 and wave5 share one wave memory; at a 5-bit one on pce, where a wave named under a note starts it over.',
    insert: '(wave1 :len 8 c e g e)',
    example: '(def-score :target msx)\n(def-wave saw :wave (saw -128..127))\n(wave1 saw :len 8 c e g > c)',
  },
  {
    name: '(noise5 …)', aliases: ['noise6'], cat: 'channels', section: '§19', tracks: WAVE,
    syntax: '(def-score :target pce) (noise5 …)',
    summary: 'pce: the HuC6280\'s channels 5 and 6 turned to noise, the same channels as wave5 / wave6 (where their notes meet, the noise wins unless a :prio says otherwise). A note picks one of the 32 rates: c2 the slowest, each semitone the next, g4 the fastest; the level is the channel\'s.',
    insert: '(noise5 :len 8 :oct 3 c c c c)',
    example: '(def-score :target pce)\n(noise5 :len 8 :oct 2 c c :vel 10 c c :oct 4 c _ c c)',
  },
  {
    name: '(wave …)', aliases: ['gb-wave'], cat: 'channels', section: '§19', tracks: WAVE,
    syntax: '(def-score :target gb) (wave name …)',
    summary: 'gb: the Game Boy\'s wave channel. It plays def-waves at the chip\'s 4 bits, an octave below a pulse at the same period, at a level of 100, 50 or 25 %, the nearest of what vel, vol and master compose: only a fader at 0 silences it. A new wave stops the channel to load (a click on the hardware); the same steps do not load again.',
    insert: '(wave saw :len 4 :oct 3 c e g e)',
    example: '(def-score :target gb)\n(def-wave saw :wave (saw -128..127))\n(wave saw :len 4 :oct 3 c :vel 12 e :vel 8 g :vel 15 c)',
  },
  {
    name: '(tri …)', aliases: ['triangle'], cat: 'channels', section: '§19', tracks: PSG,
    syntax: '(def-score :target fc) (tri …)',
    summary: 'fc: the 2A03\'s triangle, an octave below a pulse at the same period. It has no level: a note sounds, a rest halts it; :vel and :vol only silence at 0 (a warning says so).',
    insert: '(tri :len 4 :oct 3 c e g e)',
    example: '(def-score :target fc)\n(tri :len 4 :oct 3 c _ g (macro :pitch (sin -30..30 :len 8f)) g)',
  },
  {
    name: '(vrc6-sqr1 …)', aliases: ['vrc6-sqr2', 'vrc6-saw', 'vrc6', 'sawtooth'], cat: 'channels', section: '§19', tracks: PSG,
    syntax: '(def-score :target fc) (vrc6-sqr1 …)',
    summary: 'fc: the VRC6 cartridge — two pulses, their shape :duty (1–8 sixteenths; a wider value its mirror), and a sawtooth whose level is the chip\'s 6-bit rate, :vel 15 = 63; above :vel 13.25 (42) the saw wraps — harsher, not louder. All take a pulse\'s pitch moves. VGM has no VRC6: an export leaves it out; WAV plays it.',
    insert: '(vrc6-saw :len 4 :oct 3 c e g e)',
    example: '(def-score :target fc)\n(vrc6-sqr1 :len 8 :duty 1 e g > c)\n(vrc6-saw :len 4 :oct 2 :vel 13.25 c e (glide 8) g (macro :vel (linear 15..0 :len 4)) c)',
  },
  {
    name: '(fds-wave …)', aliases: ['fds', 'disk system'], cat: 'channels', section: '§19', tracks: WAVE,
    syntax: '(def-score :target fc) (fds-wave name …)',
    summary: 'fc: the Disk System\'s wavetable channel. It plays def-waves in 64 steps of 6 bits (a 32-step one each step twice), its gain 0–32 as :vel; its modulation unit bends the pitch, set by the song\'s :lfo-wave (a table of 32 steps of 0 1 2 4 -1 -2 -4 reset), :lfo-pmd 0–63 (depth) and :lfo-freq 0–4095 (rate).',
    insert: '(fds-wave :len 8 c e g e)',
    example: '(def-score :target fc)\n(def-wave tri :wave (triangle -128..127))\n(fds-wave tri :len 4 c e g > c)',
  },
  {
    name: '(mmc5-sqr1 …)', aliases: ['mmc5-sqr2', 'mmc5'], cat: 'channels', section: '§19', tracks: PSG,
    syntax: '(def-score :target fc) (mmc5-sqr1 …)',
    summary: 'fc: the MMC5\'s two pulses — the 2A03\'s in the language (:duty 2 / 4 / 8 / 12, the 4-bit volume, every pitch move), with no sweep, and the highest notes go on sounding. VGM has no MMC5: an export leaves it out; WAV plays it.',
    insert: '(mmc5-sqr1 :len 8 c e g e)',
    example: '(def-score :target fc)\n(mmc5-sqr1 :len 8 :duty 2 e g > c e < :duty 12 g e c e)',
  },
  {
    name: '(5b-sqr1 …)', aliases: ['5b-sqr2', '5b-sqr3', '5b-noise', '5b', 'sunsoft'], cat: 'channels', section: '§19', tracks: PSG,
    syntax: '(def-score :target fc) (5b-sqr1 …)',
    summary: 'fc: the Sunsoft 5B, a YM2149 in a cartridge — the SSG as on msx: :mode tone / noise / both / env, the song\'s :noise-rate and :env-rate, :env; 5b-noise is 5b-sqr3 with its mixer on noise. Its tones run at half an AY\'s speed for its clock; its level 32 steps of 1.5 dB. VGM carries it as a YM2149.',
    insert: '(5b-sqr1 :len 8 c e g e)',
    example: '(def-score :target fc)\n(5b-sqr1 :len 8 e g > c e)\n(5b-noise :len 8 :noise-rate 4 c c :noise-rate 20 c c)',
  },
  {
    name: '(vrc7-fm1 …)', aliases: ['vrc7-fm2', 'vrc7-fm3', 'vrc7-fm4', 'vrc7-fm5', 'vrc7-fm6', 'vrc7', 'buzzy-bell', 'wurly', 'bells', 'vibes', 'tutti', 'fretless', 'sweep'], cat: 'channels', section: '§19', tracks: FM,
    syntax: '(def-score :target fc) (vrc7-fm1 voice …)',
    summary: 'fc: the VRC7, a YM2413 with six channels and no rhythm — the FM-PAC\'s 2-op FM, :sus and its one user voice. Its fifteen ROM voices are built in: buzzy-bell guitar wurly flute clarinet synth trumpet organ bells vibes vibraphone tutti fretless synth-bass sweep. VGM carries it as a YM2413 (its clock\'s bit 31).',
    insert: '(vrc7-fm1 wurly :len 8 c e g e)',
    example: '(def-score :target fc)\n(vrc7-fm1 wurly :len 8 e g > c e)\n(vrc7-fm2 synth-bass :oct 2 :len 4 c g e c)',
  },
  {
    name: '(n163-wave1 …)', aliases: ['n163-wave2', 'n163-wave3', 'n163-wave4', 'n163-wave5', 'n163-wave6', 'n163-wave7', 'n163-wave8', 'n163', 'namco'], cat: 'channels', section: '§19', tracks: WAVE,
    syntax: '(def-score :target fc) (n163-wave1 name …)',
    summary: 'fc: the N163\'s wavetable channels — def-waves in 4-bit steps at a 4-bit volume. The highest one the score names sets how many run; the chip plays them in turn, so more channels each sound quieter, and 7–8 whine as on the chip. Up to 5 running, each wave is 32 steps; at 6 or more, 16 (a warning says so). VGM has no N163: an export leaves it out; WAV plays it.',
    insert: '(n163-wave1 :len 8 c e g e)',
    example: '(def-score :target fc)\n(def-wave saw :wave (saw -128..127))\n(n163-wave1 saw :len 8 e g > c e)',
  },
  {
    name: '(ch1 …)', aliases: ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'ch11', 'ch12', 'ch13', 'ch14', 'ch15', 'ch16', 'midi channel'], cat: 'channels', section: '§19', tracks: MIDI,
    syntax: '(def-score :target midi) (ch1 …)',
    summary: 'midi: a General MIDI instrument\'s fifteen melodic channels, ch1–ch16 but ch10 (the drums). A track is its channel and plays one note at a time; a voice named for an instrument (gm-*, piano …) is its program, :vol its CC7, :pan its CC10, :pitch and glides its bend. It has no sound of its own: MMLisp > MIDI > Output plays it (a MIDI port, or a GM SoundFont in the page), File > Export > MIDI… writes it, and its WAV is rendered on the SoundFont.',
    insert: '(ch1 gm-piano :len 4 c e g e)',
    example: '(def-score :target midi)\n(ch1 gm-piano :len 4 c e g > c)',
  },
  {
    name: '(drum1 …)', aliases: ['drum2', 'drum3', 'drum4', 'drum5', 'drum6', 'drum7', 'drum8', 'drums', 'ch10', 'gm drums'], cat: 'channels', section: '§19', tracks: PCM,
    syntax: '(def-score :target midi) (drum1 kick …)',
    summary: 'midi: channel 10, the GM drums, as eight tracks — drum1–drum8 — so hits sound together (a kick under a hat). Its sounds are the kit\'s roles (kick, snare, hat, ride, crash …), built in, each at its GM key; a sample that is no role plays its written note as the key. Each hit\'s :vel and the track\'s :vol are its velocity.',
    insert: '(drum1 :len 4 kick c snare c kick c snare c)',
    example: '(def-score :target midi)\n(drum1 :len 4 kick c snare c kick c snare c)\n(drum2 :len 8 hat c c c c c c c c)',
  },
  {
    name: ':prog', aliases: ['program', 'program change', 'instrument'], cat: 'track', section: '§19', tracks: MIDI,
    syntax: ':prog 0–127',
    summary: 'midi: the channel\'s instrument, a GM program 0–127 (sticky). A voice named for an instrument writes it too: gm-piano is 0, flute 73. :bank picks the bank it reads from.',
    insert: ':prog 0',
    example: '(def-score :target midi)\n(ch1 :prog 81 :len 8 c e g e)',
  },
  {
    name: ':bank', aliases: ['bank select'], cat: 'track', section: '§19', tracks: MIDI,
    syntax: ':bank 0–16383',
    summary: 'midi: the bank the channel\'s :prog picks from, 14 bits — sent as CC0 (its MSB) and CC32 (its LSB) ahead of the program. Sticky.',
    insert: ':bank 0',
    example: '(def-score :target midi)\n(ch1 :bank 128 :prog 0 :len 4 c e)',
  },
  {
    name: ':cc74', prefixes: [':cc'], aliases: ['cc', 'control change', 'controller'], cat: 'track', section: '§19', tracks: MIDI,
    syntax: ':ccN 0–127  ·  (macro :ccN […])  ·  :ccN (curve …)',
    summary: 'midi: controller N (0–127) of the channel, a value 0–127 — a write, a sweep, or a note\'s macro, whose last step stays. :cc1 is the modulation wheel, :cc64 the sustain pedal, :cc74 the brightness, :cc91 the reverb send. A controller a word writes is that word\'s, and its :ccN an error: :vol is CC7, :pan CC10, :bank CC0 and CC32, :bend-range CC6, CC38, CC100 and CC101, a :vel macro CC11.',
    insert: ':cc74 64',
    example: '(def-score :target midi)\n(ch1 gm-lead-saw :len 8 (macro :cc74 (sin 30..100 :len 2)) c d e f)',
  },
  {
    name: ':pressure', aliases: ['aftertouch', 'channel pressure'], cat: 'track', section: '§19', tracks: MIDI,
    syntax: ':pressure 0–127  ·  (macro :pressure […])  ·  :pressure (curve …)',
    summary: 'midi: the channel\'s pressure (aftertouch), 0–127 — a write, a sweep, or a note\'s macro.',
    insert: ':pressure 64',
    example: '(def-score :target midi)\n(ch1 gm-strings1 :len 2 :pressure (linear 0..127 :len 2) c e)',
  },
  {
    name: ':bend-range', aliases: ['pitch bend range', 'rpn'], cat: 'track', section: '§19', tracks: MIDI,
    syntax: ':bend-range 1–24',
    summary: 'midi: how far the channel\'s pitch bend reaches, in semitones (RPN 0), sticky. Unwritten, it is the least of 2, 12 and 24 the track\'s :pitch, glides and :semi macros need; a pitch past it is held there.',
    insert: ':bend-range 12',
    example: '(def-score :target midi)\n(ch1 :bend-range 12 :len 2 c (glide 8) g)',
  },
  {
    name: ':duty', aliases: ['duty', 'pulse width'], cat: 'track', section: '§19', tracks: PSG,
    syntax: ':duty 0–16  ·  (macro :duty […])  ·  :duty (curve …)',
    summary: 'fc, gb: a pulse\'s duty in sixteenths of its cycle (sticky, default 8). The chip has 2, 4, 8 and 12 (12.5, 25, 50, 75 %; 75 sounds as 25); a value between is the nearest. The MMC5\'s pulses have the 2A03\'s four. The VRC6\'s pulses (vrc6-sqr1, vrc6-sqr2) have 1–8; a wider value is its mirror (12 sounds as 4).',
    insert: ':duty 4',
    example: '(def-score :target fc)\n(sqr1 :len 8 :duty 2 c e (macro :duty [2 4 8 12]) g e)',
  },
  {
    name: '(noise …)', ctx: 'track', cat: 'channels', section: '§2', tracks: PSG,
    syntax: '(noise :mode white0 …)',
    summary: 'The PSG\'s noise channel. :mode white0–white3 or periodic0–periodic3 (sticky); 3 follows tone 3\'s period — sqr3\'s notes, or the song\'s :noise-rate 1–1023 (1 the fastest). On x68k it is fm8\'s fourth operator alone, its period the song\'s :noise-rate (fm8\'s :mode noise plays it with a voice). On fc a note picks one of the 2A03\'s 16 rates (c2 the slowest, d#3 the fastest), :mode white or periodic.',
    insert: '(noise :mode white2 :len 8 c c c c)',
    example: '(noise :mode white2 :len 8 (macro :vel [12 6 0]) c c c c c c c c)',
  },
  {
    name: '(rhythm1 …)', aliases: ['rhythm2', 'rhythm3', 'rhythm4', 'rhythm5', 'rhythm6', 'rhythm', 'drums'], cat: 'channels', section: '§19', tracks: PCM,
    syntax: '(def-score :target pc88) (rhythm1 kick c …)',
    summary: 'pc88: the YM2608\'s ROM rhythm, its six sounds named by the kit roles (kick snare ride hat tom4 rim) with no def. A track is one line, its :prio layers competing as on any channel; sounds that ring together, each with its own :vol and :pan, go on tracks of their own. msx: the FM-PAC\'s five (no rim, no :pan) on rhythm1–rhythm5, sharing channels 7–9 with fm7–fm9 in turn (a hit holds them for its note); a hit\'s note tunes its sound, and :pitch, (glide …) and pitch macros move it on through its release (a kick\'s pitch-down).',
    insert: '(rhythm1 :len 4 kick c snare c)',
    example: '(def-score :target pc88)\n(rhythm1 :prio 1 :len 4 kick c c c c)\n(rhythm1 :prio 2 :len 8 hat c c c c c c c c)\n(rhythm2 :pan right :len 2 snare _ c)',
  },
  {
    name: '(pcm1 …)', aliases: ['pcm2', 'pcm3', 'pcm4', 'pcm5', 'pcm6', 'pcm7', 'pcm8'], cat: 'channels', section: '§16', tracks: PCM,
    syntax: '(pcm1 sample c …)',
    summary: 'Samples, soft-mixed on the fm6 DAC. Name a def-pcm sample before its notes; a note\'s pitch picks a resampled copy. On x68k pcm1–pcm8 are PCM8\'s voices, mixed into the MSM6258\'s ADPCM, and take :pitch moves. On pce pcm1–pcm6 are channels 1–6 as DDA: 5 bits at 6.99 kHz, each note baked at its pitch. On fc pcm1 is the DMC: 1-bit deltas at one rate a def-pcm, each note baked at its pitch with its key-on level; a loop is the whole range.',
    insert: '(pcm1 :len 8 kick c snare c)',
    example: '(import "presets/tr808/set.mmlisp")\n(pcm1 :len 8 kick c snare c kick c c snare c)',
  },

  // ---- notes and lengths ---------------------------------------------------
  {
    name: 'notes', aliases: ['c d e f g a b', 'sharp', 'flat'], cat: 'notes', section: '§3', tracks: null,
    syntax: 'c d e f g a b  ·  c+ (sharp)  ·  b- (flat)',
    summary: 'Note names at the track\'s :oct and :len. :oct 4 is middle C (MIDI 60). A note past what the channel\'s chip reaches plays the chip\'s end, with a warning.',
    insert: 'c d e f',
    example: '(fm1 :len 8 c d e f g a b > c)',
  },
  {
    name: '_ (rest)', aliases: ['_', 'rest'], cat: 'notes', section: '§3', tracks: null,
    syntax: '_  ·  _4  ·  _8.',
    summary: 'A rest at :len, or at its own length. `r` is not a rest.',
    insert: '_',
    example: '(fm1 :len 8 c _ e _ g _4)',
  },
  {
    name: 'length suffix', aliases: ['length', 'c4', 'dotted', 'ticks', 'frames', 'ms'], cat: 'notes', section: '§4', tracks: null,
    syntax: 'c4  ·  e8.  ·  g2/1  ·  c6t  ·  c16f  ·  c125ms',
    summary: 'A note\'s own length: a denominator (4 quarter), dotted, a fraction of a whole note, ticks (quarter = 96), frames, milliseconds. Affects that note only.',
    insert: 'c4',
    example: '(fm1 c4 e8. g16 c2/1)',
  },
  {
    name: '> < (octave)', aliases: ['>', '<', 'o+', 'o-', 'octave shift'], cat: 'notes', section: '§3', tracks: null,
    syntax: '>  ·  <  ·  o+2  ·  o-1',
    summary: 'Octave up / down by one, or by N — sticky, like :oct.',
    insert: '>',
    example: '(fm1 :len 8 c e g > c < g e c)',
  },
  {
    name: 'v+ v- (velocity)', aliases: ['v+', 'v-', 'velocity shift'], cat: 'notes', section: '§3', tracks: null,
    syntax: 'v+2  ·  v-1',
    summary: 'Velocity up / down by N (default 1) — sticky, like :vel+.',
    insert: 'v-2',
    example: '(fm1 :len 8 c v-3 c v-3 c v-3 c)',
  },
  {
    name: '~ (tie, slur)', aliases: ['~', 'tie', 'slur', 'legato'], cat: 'notes', section: '§3', tracks: null,
    syntax: 'c ~ c  ·  c ~ e',
    summary: 'Same pitch: a tie, one attack held (PCM too). Another pitch: a slur, the pitch moves with no new attack (FM / PSG). Beside a rest or at a track\'s end it joins nothing: a warning, and it is dropped.',
    insert: '~',
    example: '(fm1 :len 4 c ~ c e ~ g c2)',
  },
  {
    name: '(t …) tuplet', aliases: ['tuplet', 'triplet'], cat: 'notes', section: '§3', tracks: null,
    syntax: '(t c e g)',
    summary: 'Divides one :len slot evenly among its notes and rests, which take no length of their own. Anything that takes no time (:vel, :tl1, a voice, ~) may go between them.',
    insert: '(t c e g)',
    example: '(fm1 :len 4 c (t e g a) f (t :vel 12 c :vel 8 _ c))',
  },
  {
    name: '| (bar)', aliases: ['|', 'bar'], cat: 'notes', section: '§18', tracks: null,
    syntax: '… |',
    summary: 'A bar marker at the end of each bar: plays nothing, and is checked against the tracks\' lengths.',
    insert: '|',
    example: '(fm1 :len 4 c e g e | c e g e |)',
  },

  // ---- track keywords ------------------------------------------------------
  {
    name: ':oct', aliases: [':oct+', ':oct*'], cat: 'track', section: '§5', tracks: null,
    syntax: ':oct N  ·  :oct+ N  ·  :oct* N',
    summary: 'The octave notes are read in, 0 up. Default 4 (middle C); under 0 is an error. :oct+ and :oct* are arithmetic on it.',
    insert: ':oct 4',
    example: '(fm1 :oct 3 :len 8 c e g :oct 5 c e g)',
  },
  {
    name: ':len', aliases: [':len+', ':len*'], cat: 'track', section: '§5', tracks: null,
    syntax: ':len L  ·  :len [L …]  ·  :len (curve)  ·  :len+ L  ·  :len* N',
    summary: 'The default note length. Default 8; 0 holds a note and the track waits for the key-off (Tools > Release Holds in the editor). A vector or a curve is a rhythm: each note or rest written without a length takes the next — a tuplet and an echo one for all — and a note with its own length takes none. :len+ adds a length (-16 takes one away), :len* scales it.',
    insert: ':len 8',
    example: '(fm1 :len 8 c e :len 16 g g g g :len 4 c)',
  },
  {
    name: ':gate', aliases: [':gate-ratio', ':gate-cut', ':gate+', ':gate*', ':gate-ratio+', ':gate-ratio*', ':gate-cut+', ':gate-cut*', 'staccato'], cat: 'track', section: '§5', tracks: null,
    syntax: ':gate L  ·  :gate-ratio 0.0–1.0  ·  :gate-cut L  ·  :gate+ L  ·  :gate-ratio* N …',
    summary: 'How long a note sounds in its slot: an absolute length, a ratio, or the slot minus a length — one value, the one written last. Every note keys off at its gate, so the next re-attacks. A vector or a curve on any of the three moves it note by note; + and * are on the kind it holds (:gate 8 :gate+ 16), a length\'s + adding a length.',
    insert: ':gate-ratio 0.5',
    example: '(fm1 :len 8 c e g e :gate-ratio 0.3 c e g e)',
  },
  {
    name: ':vel', aliases: [':vel+', ':vel*', 'velocity'], cat: 'track', section: '§6', tracks: null,
    syntax: ':vel 0–15  ·  :vel+ N  ·  :vel* R',
    summary: 'Note-on velocity, 2 dB a step, 15 = the voice\'s own level; eighths of a step are written as fractions (14.5, 13.625). Attenuation only — never a mute. Default 15.',
    insert: ':vel 12',
    example: '(fm1 :len 8 :vel 15 c :vel 11 c :vel 7 c :vel 3 c)',
  },
  {
    name: 'note by note', aliases: ['accent', 'crescendo', 'humanize', 'pattern'], cat: 'track', section: '§5.4', tracks: null,
    syntax: ':vel (curve …)  ·  :vel [v …]  ·  :oct …  ·  :gate-ratio …',
    summary: 'A curve or a vector on :vel, :oct or :gate-ratio moves it from note to note: a curve gives its value at each note\'s time, a vector one element a key-on, a noise curve one draw. Ties, rests and echo taps take none; a loop plays its first pass\'s values.',
    insert: ':vel [15 9 12 9]',
    example: '(fm1 :len 8 :vel (linear 8..15 :len 1/1) c d e f g a b > c)\n(fm2 :len 16 :vel [15 9 12 9] c c c c c c c c)',
  },
  {
    name: 'a word\'s vector', aliases: ['pattern', 'per note', 'auto pan', 'ping pong'], cat: 'track', section: '§5.4', tracks: null,
    syntax: ':pan [v …]  ·  :tl1 [v …]  ·  :mode [sym …]  ·  :voice [name …]',
    summary: 'Any other word holds a vector as its value, and each note reads its next element: what writing it by hand before the note compiles to, one write a note. An element is anything the word takes. A + or * written after it is arithmetic on it (:tl1 [30 45] :tl1+ 5 holds [35 50]); a value written to the word itself ends it. A word whose value is a list (:snap) takes a list of them.',
    insert: ':pan [left right]',
    example: '(fm1 :len 16 :pan [left right] :tl1 [30 45] c e g e c e g e)',
  },
  {
    name: ':voice', aliases: ['voice', 'patch', 'kit', 'drum pattern', 'instrument'], cat: 'track', section: '§5.4', tracks: null,
    syntax: ':voice name  ·  :voice [name …]',
    summary: 'A voice\'s name as a word: a def-fm, a def-pcm on a pcm track, a def-wave on a wave channel. A vector writes the name before each note, the voice already on too: words written on it since go back to the patch. On FM the driver writes only the registers that differ; a sample costs nothing.',
    insert: ':voice [kick hat]',
    example: '(def-fm bright init-fm :tl1 20)\n(def-fm dull init-fm :tl1 45)\n(fm1 :len 8 :voice [bright dull] c e g e)',
  },
  {
    name: ':vol', aliases: ['volume', 'fader'], cat: 'track', section: '§6', tracks: null,
    syntax: ':vol 0–31  ·  :vol (curve …)',
    summary: 'The channel fader, unity at 31; 0 is a hard mute. A curve fades it.',
    insert: ':vol 24',
    example: '(fm1 :len 4 c e :vol (linear 31..8 :len 1) g e c e g e)',
  },
  {
    name: ':pan', cat: 'track', section: '§5', tracks: [...FM, ...PCM],
    syntax: ':pan left | center | right | −1..1  ·  :pan (curve …)',
    summary: 'FM stereo: one side, both, or a curve snapping between them. On md a pcm track\'s :pan is fm6\'s, the DAC\'s one pan for every voice. On pce a wave or noise channel takes −1..1 whole, on its own left and right levels.',
    insert: ':pan left',
    example: '(fm1 :len 8 :pan left c e :pan right g e :pan center c)',
  },
  {
    name: ':snap', aliases: ['scale', 'quantize'], cat: 'track', section: '§5.3', tracks: ['fm', 'psg'],
    syntax: ':snap [0 2 4 5 7 9 11]  ·  :snap $slot  ·  :snap none',
    summary: 'The scale the channel stays in: every note, arp step and glide snaps down onto these pitch classes (0 = C). A $slot lets the game change the mode.',
    insert: ':snap [0 2 4 5 7 9 11]',
    example: '(fm1 :len 16 :snap [0 2 4 5 7 9 11] c c+ d d+ e f f+ g (macro :step 2f :semi [#sus 0 1 2 3 4 5 6 7]) :len 2 c)',
  },
  {
    name: ':mode', aliases: ['shot', 'loop', 'gate', 'white0', 'periodic0', 'tone', 'both'], cat: 'track', section: '§5', tracks: ['psg', 'pcm'],
    syntax: ':mode white0–3 | periodic0–3 | 0–7  ·  :mode shot | loop | gate | 0–2  ·  :mode tone | noise | both | env | 0–3',
    summary: 'The part\'s mode, a symbol or the chip\'s number (white1 is 5), written as any word: + *, a $value, a curve, a macro. On noise: the noise mode (sticky). On pcm1–pcm3, fixed when the score compiles: whether a note plays the sample once, loops while held, or plays once and is cut at its gate. On a pc88 or msx sqr track: its mixer, tone, noise, both, or env (neither: the hardware envelope alone), which a (macro :mode [both noise]) steps. On x68k fm8: tone, or noise — its fourth operator the noise, the voice whole. On fc\'s noise: white, or periodic (the 93-step loop).',
    insert: ':mode white2',
    example: '(noise :len 8 :mode white0 c c :mode white2 c c :mode periodic1 c c)',
  },
  {
    name: ':shuffle', aliases: [':shuffle-base', 'swing'], cat: 'track', section: '§5.2', tracks: null,
    syntax: ':shuffle 1–99 | [w1 … wN] | none  ·  :shuffle-base L  ·  :shuffle-base+ L  ·  :shuffle-base* N',
    summary: 'Swing: warps the base-length grid (default a sixteenth) — each pair splits R : 100−R, or a cycle of N steps in the weights; any length lands on it.',
    insert: ':shuffle 66',
    example: '(sqr1 :shuffle 66 :len 16 c c c c c c c c)',
  },

  // ---- FM voices and registers ---------------------------------------------
  {
    name: '(def-fm …)', aliases: ['voice', 'patch', 'init-fm'], cat: 'fm', section: '§9', tracks: FM,
    syntax: '(def-fm name init-fm :alg N :fb N :tl1 N …)',
    summary: 'An FM voice: the channel\'s :alg :fb :ams :fms and the operator params. A leading name is the voice it extends (init-fm is the blank one). Name it in a track to switch to it.',
    insert: '(def-fm lead init-fm :alg 4 :fb 3 :tl1 30 :tl2 0 :tl3 30 :tl4 0)',
    example: '(def-fm lead init-fm :alg 4 :fb 3 :tl1 30 :tl2 0 :tl3 30 :tl4 0)\n(fm1 lead :len 8 c e g > c)',
  },
  {
    name: '(def-wave …)', aliases: [':wave'], cat: 'defs', section: '§19', tracks: WAVE,
    syntax: '(def-wave name :wave [v1 … v32])  ·  (def-wave name :wave (curve A..B))  ·  (wave1 :wave expr …)  ·  :wave+ expr  ·  :wave* expr',
    summary: 'A wave for the wave channels: 32 steps (or 64, fc\'s FDS memory; every other one on a 32-step chip), each -128..127, one cycle of a curve, or + - * / over def-waves, curves and numbers. Name it in a track to switch to it; a track\'s :wave takes an expression, and one with a $value follows it as it moves; (macro :wave [a b #sus c]) steps a note through def-waves a frame at a time.',
    insert: '(def-wave soft :wave (sin -100..100))',
    example: '(def-score :target msx)\n(def-wave soft :wave (sin -100..100))\n(wave1 soft :len 8 c e g > c)',
  },
  {
    name: ':key (voice)', aliases: [':key', 'drum voice'], cat: 'fm', section: '§9', tracks: FM,
    syntax: '(def-fm name base :key N)',
    summary: 'In a def-fm: c4 sounds at MIDI note N, and every note on the voice moves by N − 60 — how a drum voice is tuned.',
    insert: ':key 35',
    example: '(def-fm thud init-fm :alg 7 :key 35)\n(fm1 thud :len 4 c c d c)',
  },
  {
    name: ':vel1–:vel4 (velocity sensitivity)', aliases: [':vel1', ':vel2', ':vel3', ':vel4', 'velocity sensitivity'],
    cat: 'fm', section: '§6', tracks: FM,
    syntax: ':vel1–:vel4 0–15  ·  :vel1+ 2  ·  :vel1 (curve …)  ·  (macro :vel1 […])',
    summary: 'How much of a note\'s velocity reaches one operator. Unset, a carrier takes all of it and a modulator none; on a modulator it makes a softer note darker too. 0–15, 15 all of it. vol and master still reach the carriers only. In a def-fm, or a word as :tl1 is: a value, + and *, a curve, a $slot, a macro.',
    insert: ':vel1 8',
    example: '(def-fm keys init-fm :alg 4 :fb 5 :tl1 28 :vel1 8 :tl2 0 :tl3 32 :tl4 0)\n(fm1 keys :len 8 :vel 15 c :vel 9 e :vel 4 g e)',
  },
  {
    name: ':alg :fb :ams :fms', aliases: [':alg', ':fb', ':ams', ':fms', 'algorithm', 'feedback'], cat: 'fm', section: '§10', tracks: FM,
    syntax: ':alg 0–7  ·  :fb 0–7  ·  :ams 0–3  ·  :fms 0–7',
    summary: 'The channel\'s algorithm, operator-1 feedback, and how much of the LFO reaches its level (:ams) and pitch (:fms). Inline, as a macro, or in a def-fm.',
    insert: ':fb 5',
    example: '(fm1 :len 8 c e :fb 6 c e :alg 7 c e)',
  },
  {
    name: 'operator params', aliases: [':tl1', ':ar1', ':dr1', ':sr1', ':rr1', ':sl1', ':ml1', ':dt1', ':ks1', ':ssg1', ':am1', 'tl', 'ar'],
    prefixes: [':tl', ':ar', ':dr', ':sr', ':rr', ':sl', ':ml', ':dt', ':ks', ':ssg', ':am'],
    cat: 'fm', section: '§10', tracks: FM,
    syntax: ':tl1–:tl4 0–127  ·  :ar :dr :sr 0–31  ·  :rr :sl :ml 0–15  ·  :dt −3–3  ·  :ks 0–3  ·  :ssg 0–15  ·  :am 0–1  (1–4)',
    summary: 'One operator\'s register: a value, a curve (a sweep), none (stop a sweep), $slot, or :tl1+ N / :tl1* R relative to its live value.',
    insert: ':tl1 30',
    example: '(fm1 :len 8 c e :tl1 (linear 0..60 :len 1) g e c e g e)',
  },
  {
    name: ':dt2-1', aliases: [':dt2-2', ':dt2-3', ':dt2-4'], cat: 'fm', section: '§19', tracks: FM,
    syntax: ':dt2-1–:dt2-4 0–3',
    summary: 'x68k only: one operator\'s DT2, the YM2151\'s coarse detune (×1, ×1.41, ×1.57, ×1.73 on its multiple) — :dtN is its fine one. Inline, as a macro, or in a def-fm; a voice without it states 0.',
    insert: ':dt2-1 1',
    example: '(def-score :target x68k)\n(def-fm bell init-fm :alg 4 :ml1 3 :dt2-1 2 :tl1 30 :tl3 127)\n(fm1 bell :len 4 c e g e)',
  },
  {
    name: ':ws1', aliases: [':ws2', ':eg1', ':eg2', ':ksl1', ':ksl2', ':vib1', ':vib2'], prefixes: [':ws', ':eg', ':ksl', ':vib'],
    cat: 'fm', section: '§19', tracks: FM,
    syntax: ':ws1 :ws2 0–1  ·  :eg1 :eg2 0–1  ·  :ksl1 :ksl2 0–3  ·  :vib1 :vib2 0–1',
    summary: 'msx only, the FM-PAC\'s two operators: the half-wave rectified sine (:ws 1), a sustained envelope (:eg 1; 0 decays on at RR), the level\'s key scale and the vibrato. Its :ar :dr are 0–15, :tl1 0–63 (op1, the modulator), :ks 0–1.',
    insert: ':ws1 1',
    example: '(def-score :target msx)\n(def-fm reed clarinet :ws1 1 :eg2 0 :rr2 6)\n(fm1 reed :len 4 c e g e)',
  },
  {
    name: ':sus', cat: 'fm', section: '§19', tracks: FM,
    syntax: ':sus 0|1',
    summary: 'msx only: a channel of the FM-PAC whose notes, keyed off, release at the slow rate 5 rather than their voice\'s RR — a piano\'s pedal. Sticky, 0 to start.',
    insert: ':sus 1',
    example: '(def-score :target msx)\n(fm1 piano :sus 1 :len 4 :gate 1/2 c e g e)',
  },
  {
    name: 'ROM voices', aliases: ['violin', 'guitar', 'piano', 'flute', 'clarinet', 'oboe', 'trumpet', 'organ', 'horn', 'synth', 'harpsichord', 'vibraphone', 'synth-bass', 'acoustic-bass', 'electric-guitar', 'fm-pac voices'],
    cat: 'fm', section: '§19', tracks: FM,
    syntax: 'violin guitar piano flute clarinet oboe trumpet organ horn synth harpsichord vibraphone synth-bass acoustic-bass electric-guitar',
    summary: 'The YM2413\'s fifteen ROM voices, built in as init-fm is; a def of the same name is the score\'s own. On msx a channel plays the ROM\'s own; a def-fm that extends one is the chip\'s one user voice. On fc the VRC7\'s own fifteen are built in instead (vrc7-fm1). Elsewhere each is read as a 4-op voice, op1 into op2.',
    insert: 'piano',
    example: '(def-score :target msx)\n(fm1 piano :len 8 c e g > c)\n(fm2 synth-bass :oct 2 :len 4 c c g g)',
  },

  // ---- definitions and values ----------------------------------------------
  {
    name: '(def …)', aliases: ['snippet', 'constant'], cat: 'defs', section: '§9', tracks: null,
    syntax: '(def name item …)',
    summary: 'A snippet: its items are pasted wherever the name is written — a phrase, a macro, a constant. Don\'t name one like a note (a–g, e8): the note wins.',
    insert: '(def riff c e g e)',
    example: '(def riff c e g e)\n(fm1 :len 8 riff riff > riff <)',
  },
  {
    name: '(def (name …) …)', aliases: ['function', 'fn'], cat: 'defs', section: '§9.1', tracks: null,
    syntax: '(def (name param …) item …)',
    summary: 'A snippet with parameters: (name arg …) pastes the body with each argument in place of its parameter.',
    insert: '(def (beat n) (x 4 > n < n))',
    example: '(def (beat n) (x 2 > n < n))\n(fm1 :len 8 (beat c) (beat e))',
  },
  {
    name: '(def name (ch …) …)', aliases: ['section', 'song structure', 'intro', 'verse', 'chorus'], cat: 'defs', section: '§9.5', tracks: null,
    syntax: '(def name (channel …) …)  ·  name  ·  (name arg …)  — written at the top level',
    summary: 'A section: a def of channel forms. Its name, written at the top level, appends each form to its channel at once — a song arranged in one line, a chord on fm3-1–fm3-4 as one name.',
    insert: '(def intro\n  (fm1 :len 8 c e g e)\n  (fm2 :oct 2 :len 2 c))',
    example: '(def intro (fm1 :len 8 c e g e) (fm2 :oct 2 :len 2 c))\n(def verse (fm1 :len 8 d f a f) (fm2 :oct 2 :len 2 g))\nintro verse verse',
  },
  {
    name: '(def-val …)', aliases: ['$', 'slot', 'runtime value', ':unit', ':public', 'variable'], cat: 'defs', section: '§8', tracks: null,
    syntax: '(def-val name init [A..B] [:public])  ·  $name  ·  :name value|curve',
    summary: 'A runtime value: $name reads it where a value goes, :name writes or sweeps it from any track, and a Live slider moves it; :public lets the game write it too.',
    insert: '(def-val bright 20 0..40 :public)',
    example: '(def-val bright 20 0..40 :public)\n(def-val swell 0)\n(fm1 :len 8 :swell (linear 0..20 :len 1) (x 2 :tl1 (+ $bright $swell) c e g e))',
  },
  {
    name: '(def-se …)', aliases: ['sound effect', 'se'], cat: 'defs', section: '§9.3', tracks: null,
    syntax: '(def-se name [:prio N] [:tempo T] (channel …) …)',
    summary: 'A sound effect: parts the game starts by number, taking channels from the song while they play.',
    insert: '(def-se jump :prio 3 (sqr3 :oct 5 :len 32 c e g > c))',
    example: '(def-se jump :prio 3 (sqr3 :oct 5 :len 32 c e g > c))\n(fm1 c e g)',
  },
  {
    name: '(let …)', cat: 'defs', section: '§7.2', tracks: null,
    syntax: '(let [name expr …] body …)',
    summary: 'Local values for the body, evaluated at compile time.',
    insert: '(let [root 60] (note root) (note (+ root 7)))',
    example: '(fm1 :len 8 (let [root 60] (note root) (note (+ root 4)) (note (+ root 7))))',
  },
  {
    name: '(for …)', aliases: ['loop over', 'generate'], cat: 'defs', section: '§7.5', tracks: null,
    syntax: '(for [name values …] body …)',
    summary: 'The body written out once for each value: a range like 0..7, or a list of numbers. Notes are MIDI numbers, so a chord is offsets from a let root.',
    insert: '(for [i 0..7] (note (+ 60 i)))',
    example: '(fm1 :len 16 (for [i 0..7] (note (+ 60 i))) (let [root 48] (for [n [0 4 7 12]] (note (+ root n)))))',
  },
  {
    name: '(if …)', aliases: ['when', 'condition', 'compare', 'not', '=', '<', '>', '<=', '>='], cat: 'defs', section: '§7.6', tracks: null,
    syntax: '(if test then [else])',
    summary: 'A branch chosen when the score compiles: then when test is non-zero, else otherwise. Comparisons (= < > <= >=) and not give 1 or 0; a $value cannot be tested, since the driver does not branch.',
    insert: '(if (= (mod i 4) 0) (note 72) (note 60))',
    example: '(fm1 :len 16 (for [i 0..15] (if (= (mod i 4) 0) (note 72) (note 60))))',
  },
  {
    name: 'vector', aliases: ['[ ]', 'chord', 'list', 'elementwise'], cat: 'defs', section: '§7.1', tracks: null,
    syntax: '[a b c]  ·  (+ 60 [0 4 7])',
    summary: 'Several numbers as one value. Arithmetic goes element by element, so (+ 60 maj7) is the chord on C: a number is every element, and a shorter vector leaves the rest as they are — (+ maj7 [12]) lifts the root alone. A let names one, for walks one, :vel steps through one.',
    insert: '(let [maj7 [0 4 7 11]] (for [n (+ 60 maj7)] (note n)))',
    example: '(fm1 :len 8 (let [maj7 [0 4 7 11]]\n  (for [n (+ 60 maj7)] (note n))\n  (for [n (+ 57 maj7)] (note n))))',
  },
  {
    name: '(note …)', aliases: ['midi'], cat: 'defs', section: '§7.3', tracks: null,
    syntax: '(note expr [len])',
    summary: 'A note at a computed MIDI number (60 = middle C); a noise curve in it is one draw — a random key, fixed by the score.',
    insert: '(note 60)',
    example: '(fm1 :len 8 (note 60) (note 64) (note 67) (note 72 4)\n  (note (+ 60 (noise 0..12))) (note (+ 60 (noise 0..12))))',
  },
  {
    name: 'arithmetic', aliases: ['+', '-', '*', '/', 'min', 'max', 'abs', 'round', 'floor', 'mod', 'ticks', 'frames', 'midi', 'hz', 'mtof'],
    cat: 'defs', section: '§7.1', tracks: null,
    syntax: '(+ a b)  (- a b)  (* a b)  (/ a b)  (min …)  (max …)  (abs x)  (round x)  (floor x)  (mod x n)  (midi c4)  (hz a4)',
    summary: 'Compile-time arithmetic wherever a value goes; with a $slot inside it becomes a runtime expression. (ticks n) / (frames n) make a length; (midi c+4) is a note\'s MIDI number, (hz a4) its frequency.',
    insert: '(+ 20 10)',
    example: '(def depth 20)\n(fm1 :len 8 :tl1 (+ depth 10) c e g e)',
  },

  // ---- macros --------------------------------------------------------------
  {
    name: '(macro …)', aliases: ['envelope'], cat: 'macros', section: '§10', tracks: null,
    syntax: '(macro :target spec …)  ·  (macro :target none)  ·  (macro none)',
    summary: 'Per-note automation, sticky: every following note runs it until cleared. Targets: :vel :vol :pitch :semi :keyon :pan :mode, the FM registers, and the song-wide words (:master, :lfo-rate, a def-val), moved while the note sounds.',
    insert: '(macro :vel [15 12 9 6 3])',
    example: '(def pluck (macro :vel [15 12 9 6 3]))\n(sqr1 :oct 5 :len 8 pluck c e g e)',
  },
  {
    name: '#sus #rel', aliases: ['#sus', '#rel', 'sustain', 'release', 'loop point'], cat: 'macros', section: '§10', tracks: null,
    syntax: '[15 #sus 13 #rel 8 4 0]',
    summary: 'Marks in a step vector: the steps after #sus loop until key-off, then the run from #rel plays. A curve right after #rel without its :from falls from where the macro is at the key-off. With no #rel a pitch or timbre loop runs on to the next note; an empty #rel stops it.',
    insert: '(macro :vel [15 #sus 13 #rel 8 4 0])',
    example: '(sqr1 :oct 5 :len 4 :gate-ratio 0.6 (macro :vel [15 #sus 13 #rel 8 4 0]) c e g e)',
  },
  {
    name: ':step', cat: 'macros', section: '§10', tracks: null,
    syntax: '(macro :step L …)',
    summary: 'How long each macro value lasts: frames (2f) or a note length (16, on the beat). Default one frame.',
    insert: ':step 2f',
    example: '(sqr1 :oct 5 :len 4 (macro :step 4f :vel [15 12 9 6 3 0]) c e g e)',
  },
  {
    name: ':pitch', aliases: [':pitch+', 'vibrato', 'bend'], cat: 'macros', section: '§10', tracks: FM_PSG,
    syntax: ':pitch cents  ·  (macro :pitch spec)',
    summary: 'A pitch offset in cents, with no new attack — vibrato as a macro, a bend inline. :pitch+ adds to the live offset.',
    insert: '(macro :pitch (sin -30..30 :len 8f))',
    example: '(fm1 :len 2 (macro :pitch (sin -30..30 :len 8f :wait 8)) c e)',
  },
  {
    name: ':semi', aliases: [':semi+', 'arpeggio'], cat: 'macros', section: '§10', tracks: FM_PSG,
    syntax: '(macro :semi [0 4 7])  ·  :semi n  ·  :semi+ n',
    summary: 'Semitone steps (±48) with no new attack — the chiptune arpeggio. Inline, :pitch in semitones: :semi 7 is :pitch 700.',
    insert: '(macro :step 1/16 :semi [#sus 0 4 7])',
    example: '(sqr1 :oct 5 :len 2 (macro :step 2f :semi [#sus 0 4 7]) c f)',
  },
  {
    name: ':keyon', aliases: ['retrigger'], cat: 'macros', section: '§10', tracks: null,
    syntax: '(macro :keyon [1 0 …])',
    summary: 'Re-attacks the note wherever the value is 1 — with :semi, an arpeggio that re-keys.',
    insert: ':keyon 1',
    example: '(fm1 :len 2 (macro :step 1/16 :semi [#sus 0 4 7] :keyon 1) c f)',
  },
  {
    name: '(wait …)', cat: 'macros', section: '§10', tracks: null,
    syntax: '[v (curve …) (wait L) …]  ·  (wait key-off)',
    summary: 'A stage in a macro vector: holds the value for a length, or until the note\'s key-off.',
    insert: '(wait 8)',
    example: '(sqr1 :oct 5 :len 2 (macro :vel [15 (wait 8) (linear 15..0 :len 8)]) c e)',
  },

  // ---- curves --------------------------------------------------------------
  {
    name: '(linear …)', cat: 'curves', section: '§11', tracks: null,
    syntax: '(linear A..B :len L)',
    summary: 'A straight ramp from A to B over L. Where a value goes: inline it sweeps the register, in a macro it shapes each note.',
    insert: '(linear 0..100 :len 8)',
    example: '(fm1 :len 4 :tl1 (linear 0..60 :len 1) c e g e)',
  },
  {
    name: '(ease-* …)', aliases: ['ease-in', 'ease-out', 'ease-inout', 'easing'], prefixes: ['ease-'], cat: 'curves', section: '§11', tracks: null,
    syntax: '(ease-out A..B :len L)  ·  ease-{in,out,inout}-{sine,quad,cubic,quart,quint,expo,circ,back,elastic,bounce}',
    summary: 'Eased ramps: slow at the start (in), the end (out) or both.',
    insert: '(ease-out 0..100 :len 8)',
    example: '(fm1 :len 4 :vol (ease-out-expo 31..4 :len 1) c e g e)',
  },
  {
    name: 'loop waves', aliases: ['sin', 'triangle', 'square', 'saw', 'ramp', 'lfo'], cat: 'curves', section: '§11', tracks: null,
    syntax: '(sin A..B :len L)  ·  triangle  ·  square [:duty]  ·  saw  ·  ramp  [:skew]',
    summary: 'Waves that cycle until key-off — on a pitch or timbre word with no release after them, on to the next note — one period per :len; :phase, :rate and :mode shot shape them.',
    insert: '(sin -20..20 :len 16)',
    example: '(fm1 :len 2 (macro :pitch (sin -25..25 :len 8f)) c e)',
  },
  {
    name: 'noise curves', ctx: 'value',
    aliases: ['noise', 'pink', 'perlin', 'brown', 'random', ':seed', ':hold', ':jitter', ':beta',
      ':octaves', ':lacunarity', ':persistence', ':leak'], cat: 'curves', section: '§11', tracks: null,
    syntax: '(noise A..B :len L [:seed N] [:hold L])  ·  pink  ·  perlin  ·  brown',
    summary: 'Random curves: in a macro, a delay, a note\'s word or an inline sweep — MMLispDRV plays a sweep\'s sequence from a table. :seed picks the sequence — the curve\'s, else the track\'s :seed, else (def-score :seed); :hold L keeps each value for the length L. With no :len, noise is one draw from its range.',
    insert: '(macro :pitch (perlin -30..30 :len 8))',
    example: '(sqr1 :oct 5 :len 2 (macro :pitch (brown -40..40 :len 16f :seed 7)) c e)',
  },
  {
    name: 'curve options', aliases: [':phase', ':rate', ':wait', ':duty', ':skew', ':from', ':to'], cat: 'curves', section: '§11', tracks: null,
    syntax: ':from :to  ·  :len  ·  :phase 0–255  ·  :rate R  ·  :mode loop|shot  ·  :wait L|key-off',
    summary: 'Options every curve takes: endpoints (A..B), length, start phase, speed, looping, and a delay before it starts.',
    insert: ':wait 8',
    example: '(fm1 :len 2 (macro :pitch (sin -30..30 :len 8f :wait 4 :rate 2)) c e)',
  },

  // ---- echo, delay, glide --------------------------------------------------
  {
    name: '(echo …)', aliases: ['repeat', ':back'], cat: 'effects', section: '§12', tracks: null,
    syntax: '(echo N :vel+ step | :vel* ratio [:back B])',
    summary: 'Replays the last note (or the one B back) N times, each as long as the last note written and quieter — it takes time.',
    insert: '(echo 3 :vel+ -2)',
    example: '(fm1 :len 8 c (echo 3 :vel+ -3) e (echo 2 :vel* 0.6))',
  },
  {
    name: '(delay …)', cat: 'effects', section: '§12', tracks: null,
    aliases: [':time', ':semi+', 'ping-pong'],
    syntax: '(delay N :vel+ step | :vel* ratio [:semi+ … :gate* … :pan …] :time T)  ·  (delay none)',
    summary: 'Sticky: every following note echoes at +k·T into the gaps the part leaves, cut at the next written note; the dry note\'s :gate lets them in. Each tap may move its pitch (:semi+), length (:gate*) and pan (:pan, written back after it), each read as :vel+ is.',
    insert: '(delay 3 :vel+ -4 :time 1/8)',
    example: '(fm1 (delay 3 :vel+ -4 :time 1/8) :len 4 :gate 8 c _ e _)\n(fm2 :len 16 (delay 4 :vel+ -2 :semi+ 12 :pan [right left right left] :time 16) g _ _ _ _)',
  },
  {
    name: '(glide …)', aliases: ['portamento'], cat: 'effects', section: '§14', tracks: FM_PSG,
    syntax: '(glide T)  ·  (glide from T)  ·  (glide none)',
    summary: 'Portamento into each following note over T, from the pitch sounding (a T longer than the notes lags behind them); from sets the next glide\'s start pitch.',
    insert: '(glide 8)',
    example: '(fm1 :len 4 (glide 16) c g e > c (glide none) < c)',
  },

  // ---- loops and flow ------------------------------------------------------
  {
    name: '(x …)', aliases: ['repeat'], cat: 'flow', section: '§13', tracks: null,
    syntax: '(x N body …)  ·  (x body …)',
    summary: 'Plays the body N times (forever without N). The body compiles once: (x 4 c >) plays c c c c.',
    insert: '(x 4 c e g e)',
    example: '(fm1 :len 8 (x 2 c e g e) (x 2 d f a f))',
  },
  {
    name: '#label (go …)', aliases: ['#', 'go', 'label', 'song loop'], cat: 'flow', section: '§13', tracks: null,
    syntax: '#name … (go name)  ·  (go name N)',
    summary: 'A position, and a jump back to it: forever — the song loop — or so the section plays N times.',
    insert: '#top\n  \n  (go top)',
    example: '(fm1 :len 8 #verse c e g e (go verse 2) c2)',
  },
  {
    name: '(break)', cat: 'flow', section: '§13', tracks: null,
    syntax: '(x N … (break) …)',
    summary: 'On the last pass of the enclosing counted loop, leaves it here.',
    insert: '(break)',
    example: '(fm1 :len 8 (x 3 c e (break) g e) c2)',
  },
  {
    name: '(trig N)', aliases: ['cue', 'sync'], cat: 'flow', section: '§13', tracks: null,
    syntax: '(trig N)',
    summary: 'A cue the game reads (N 0–63) — music-to-game sync. The Live log shows it as it passes.',
    insert: '(trig 1)',
    example: '(fm1 :len 4 c e (trig 1) g e)',
  },

  // ---- FM3 and CSM ---------------------------------------------------------
  {
    name: '(fm3-1 …)', aliases: ['fm3-2', 'fm3-3', 'fm3-4', 'independent operator'], cat: 'fm3', section: '§15', tracks: FM,
    syntax: '(fm3 voice)  (fm3-1 …) … (fm3-4 …)',
    summary: 'FM3 with one pitch per operator: each fm3-N track plays one operator; a note-less (fm3 voice) gives the shared patch.',
    insert: '(fm3-1 :len 8 c e g e)',
    example: '(def-fm kit init-fm :alg 7 :tl1 20 :tl2 30 :tl3 25 :tl4 0)\n(fm3 kit)\n(fm3-1 :oct 5 :len 8 c c)\n(fm3-2 :oct 3 :len 4 c _)',
  },
  {
    name: '(fm3-csm …)', aliases: ['csm', 'fm3-csm-rate', ':csm-rate', 'formant', 'vocoder'], cat: 'fm3', section: '§15', tracks: FM,
    syntax: '(fm3-csm voice …)  ·  (fm3-csm-rate …)  ·  :csm-rate Hz  ·  (fm3-csm voice) (fm3-1 …) … (fm3-csm-rate …)',
    summary: 'CSM: the fm3-csm note is the formant, Timer A\'s rate the buzz pitch — from :csm-rate or an fm3-csm-rate track of notes. Beside fm3-1–fm3-4 a note-less (fm3-csm voice) makes each operator a formant track and the rate track the voice.',
    insert: '(fm3-csm-rate :oct 6 :len 1 c d e f)',
    example: '(def-fm vowel init-fm :alg 7 :rr1 15 :rr2 15 :rr3 15 :rr4 15)\n(fm3-csm vowel)\n(fm3-1 :oct 5 :len 2 c+ ~ c+)\n(fm3-2 :oct 6 :len 2 f+ (macro :vol [31 28 24 20]) a)\n(fm3-csm-rate :oct 2 :len 4 g g _ a)',
  },

  // ---- PCM -----------------------------------------------------------------
  {
    name: '(def-pcm …)', aliases: ['sample', 'wav', ':file', ':rate'], cat: 'pcm', section: '§16', tracks: PCM,
    syntax: '(def-pcm name :file "x.wav" [:rate Hz] …)  ·  (def-pcm name base …)',
    summary: 'A sample from a WAV, relative to the score; a leading name extends another sample. Baked to 8-bit at each pitch played.',
    insert: '(def-pcm hit :file "sounds/hit.wav")',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm big-snare snare :fx [(gain 4)])\n(pcm1 :len 8 kick c big-snare c)',
  },
  {
    name: 'range points', aliases: [':pcm-start', ':pcm-end', ':pcm-len', 'trim'], cat: 'pcm', section: '§16', tracks: PCM,
    syntax: ':pcm-start L  ·  :pcm-end L  ·  :pcm-len L',
    summary: 'The part of the sample a note plays, as lengths (100ms) — on the def, or on the track as a value or curve.',
    insert: ':pcm-start 20ms',
    example: '(import "presets/orch/set.mmlisp")\n(def-pcm hit-tail orch-hit :pcm-start 80ms)\n(pcm1 :len 4 orch-hit c hit-tail c)',
  },
  {
    name: 'loop points', aliases: [':loop-start', ':loop-end', ':loop-len', 'sustain loop'], cat: 'pcm', section: '§16', tracks: PCM,
    syntax: ':loop-start L  ·  :loop-end L  ·  :loop-len L  (with :mode loop)',
    summary: 'The loop a held :mode loop note repeats inside the range, then it runs on to the end after its note-off.',
    insert: ':loop-start 300ms :loop-len 100ms',
    example: '(import "presets/orch/set.mmlisp")\n(def-pcm held orch-hit :loop-start 60ms :loop-len 40ms)\n(pcm1 held :mode loop :len 2 c _)',
  },
  {
    name: ':offset :frames', aliases: [':offset', ':frames', 'sample bank', 'slice'], cat: 'pcm', section: '§16', tracks: PCM,
    syntax: '(def-pcm name :file "kit.wav" :offset F :frames N)',
    summary: 'Cut one sample out of a file that holds several, in frames.',
    insert: ':offset 0 :frames 4000',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm kick-short kick :frames 2000)\n(pcm1 :len 8 kick c kick-short c)',
  },

  // ---- sample effects ------------------------------------------------------
  {
    name: ':fx', aliases: ['effects', 'fx chain'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: ':fx [(effect :param v …) …]',
    summary: 'A def-pcm\'s processing chain, run in order when the sample is baked — no driver cost.',
    insert: ':fx [(normalize)]',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm loud-snare snare :fx [(comp :threshold -30 :ratio 8) (normalize)])\n(pcm1 :len 8 snare c loud-snare c)',
  },
  {
    name: '(gain …)', aliases: [':db'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(gain dB)',
    summary: 'Scales the level by dB, positive louder. Nothing clips until the chain ends.',
    insert: '(gain 6)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm loud snare :fx [(gain 6)])\n(pcm1 :len 8 snare c loud c)',
  },
  {
    name: '(normalize …)', aliases: [':peak'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(normalize [:peak dBFS])',
    summary: 'Scales so the peak lands on :peak (default 0 dBFS).',
    insert: '(normalize)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm full clap :fx [(normalize)])\n(pcm1 :len 8 clap c full c)',
  },
  {
    name: '(comp …)', aliases: ['compressor', ':threshold', ':ratio', ':attack', ':release', ':knee', ':makeup'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(comp :threshold dB :ratio R :attack L :release L :knee dB :makeup dB)',
    summary: 'A compressor: above the threshold the level rises 1/ratio as fast.',
    insert: '(comp :threshold -18 :ratio 4)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm fat kick :fx [(comp :threshold -30 :ratio 8) (normalize)])\n(pcm1 :len 8 kick c fat c)',
  },
  {
    name: '(limit …)', aliases: ['limiter', ':ceiling'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(limit [:ceiling dBFS])',
    summary: 'A brickwall limiter: the peak never passes the ceiling.',
    insert: '(limit)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm hot snare :fx [(gain 12) (limit)])\n(pcm1 :len 8 snare c hot c)',
  },
  {
    name: '(crush …)', aliases: ['bitcrush', 'lo-fi', ':bits'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(crush :bits N)',
    summary: 'Quantizes to N bits — the lo-fi step.',
    insert: '(crush :bits 4)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm lofi snare :fx [(crush :bits 3)])\n(pcm1 :len 8 snare c lofi c)',
  },
  {
    name: '(hpf …)', aliases: ['high-pass', 'low cut', ':freq'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(hpf :freq Hz)',
    summary: 'High-pass filter, 12 dB/oct: cuts below :freq — a low cut also buys level headroom.',
    insert: '(hpf 100)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm thin snare :fx [(hpf 800)])\n(pcm1 :len 8 snare c thin c)',
  },
  {
    name: '(lpf …)', aliases: ['low-pass', 'high cut', 'filter'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(lpf :freq Hz)',
    summary: 'Low-pass filter, 12 dB/oct: cuts above :freq — darker, duller.',
    insert: '(lpf 3000)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm dull snare :fx [(lpf 1500)])\n(pcm1 :len 8 snare c dull c)',
  },
  {
    name: '(drive …)', aliases: ['saturation', 'distortion', 'overdrive'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(drive :db N)',
    summary: 'Soft saturation (tanh): N dB into it; a full-scale peak stays full scale, quieter parts come up.',
    insert: '(drive 12)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm dirty snare :fx [(drive 18)])\n(pcm1 :len 8 snare c dirty c)',
  },
  {
    name: '(fade …)', aliases: [':at', ':curve'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(fade :at L :len L [:curve name])',
    summary: 'Fades to silence from :at over :len and cuts the sample there — it saves bank bytes.',
    insert: '(fade :at 120ms :len 80ms)',
    example: '(import "presets/orch/set.mmlisp")\n(def-pcm short orch-hit :fx [(fade :at 60ms :len 60ms)])\n(pcm1 :len 4 orch-hit c short c)',
  },
  {
    name: '(reverb …)', aliases: ['room', ':size', ':damp', ':mix', ':predelay', ':tail'], cat: 'fx', section: '§16', tracks: PCM,
    syntax: '(reverb :size :damp :mix :predelay :tail L)',
    summary: 'A Freeverb-style room; grows the sample by :tail and fades the tail out.',
    insert: '(reverb :tail 250ms)',
    example: '(import "presets/tr808/set.mmlisp")\n(def-pcm roomy clap :fx [(reverb :tail 300ms)])\n(pcm1 :len 4 clap c roomy c)',
  },
];

// The entry a word of the language belongs to — a form head, a keyword, a
// track name — by its name, an alias or a prefix; null when none does. The
// completion's info and the editor's hover read it.
//
// One word can belong to two entries, read apart by where it stands: `noise`
// heads the PSG channel at the top of a score and a random curve where a
// value goes. Such an entry carries `ctx` ('track' or 'value'), and the
// caller says which it is looking at; an entry without `ctx` answers
// anywhere, and with no `ctx` asked for, the first entry wins.
let _index = null;
/** The head of a form's name — `(def-fm …)` is def-fm's — or null. */
export const formHead = (name) => /^\(([^\s(),]+)/.exec(name)?.[1] ?? null;
/** The names an entry is found by besides its own: a form's head, its aliases. */
export const namesOf = (e) => [...(formHead(e.name) ? [formHead(e.name)] : []), ...(e.aliases ?? [])];

export function referenceFor(word, ctx = null) {
  if (!_index) {
    _index = { exact: new Map(), prefixes: [] };
    for (const e of REFERENCE) {
      for (const n of [e.name, ...namesOf(e)]) {
        const at = _index.exact.get(n);
        if (at) at.push(e); else _index.exact.set(n, [e]);
      }
      for (const p of e.prefixes ?? []) _index.prefixes.push([p, e]);
    }
  }
  const found = _index.exact.get(word)
    ?? _index.prefixes.filter(([p]) => word.startsWith(p)).map(([, e]) => e);
  if (!found || found.length === 0) return null;
  return (ctx && found.find((e) => e.ctx === ctx)) ?? found.find((e) => !e.ctx) ?? found[0];
}
