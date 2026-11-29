# Chords

Chords and scales as vectors of semitones from their root. Arithmetic on a
vector goes element by element (language.md §7.1), so a chord is placed by
adding its root: `(+ 60 maj7)` is the chord on C, `(+ 57 m7)` on A. Each is
a plain `(def name [ … ])`, so it goes wherever a word takes several values.
Named as chord symbols are — `m` is minor, `dom7` the dominant seventh (C7) —
since a def cannot be `min` (the evaluator's) or a bare number.
Original work, MIT like the rest of the repository.

```
maj m dim aug sus2 sus4            triads
maj6 m6 maj7 m7 dom7 m7b5          sixths and sevenths
dim7 m-maj7 aug7
add9 maj9 m9 dom9                  added tones and ninths
major minor dorian phrygian lydian scales
mixolydian locrian harmonic-minor
melodic-minor pentatonic minor-pentatonic blues whole-tone
```

```lisp
(import "presets/chords/set.mmlisp")

(fm1 :len 16 (for [n (+ 60 maj7)] (note n)))             ; an arpeggio, written out
(fm2 :len 2 (macro :step 16 :semi maj7 :keyon 1) c a)    ; the same, one note a chord
(fm3 :len 8 :snap minor c d e f g a b > c)               ; a run kept in C minor
(fm4 :len 16 (delay :vel+ [-2 -4 -6] :semi+ [4 7 11] :time 16) c _ _ _) ; a note that returns as maj7
(sqr1 :len 16 :vel [15 9 12 9] (for [n (+ 48 m9)] (note n))) ; a m9, accented
```

`(max chord)` is a chord's top note, `(+ maj7 [12 0 0 0])` an inversion with
the root up an octave, and `(- 72 maj)` the chord hung down from C5.
