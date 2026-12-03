# Project memory (cross-session, in-repo)

State and reasoning that the code and docs do **not** record — checked in, so a
cloud session and a local one share it. Not documentation (that is `docs/`), not
personal workflow preferences.

Rules:

- **The goal is an empty directory.** Work that is done is deleted; what a
  user or composer needs moves into the matching document (`docs/`, a
  README, the roadmap for what is ahead); only what serves development alone
  — rulings not to re-propose, measurements, reasons the docs state as bare
  facts — stays here.

- **One file per AREA, not per feature** — driver, PCM, language, the live
  app. A new feature's reasons go into its
  area's file as a section; a new file only for a new area. Keep each current:
  edit in place, delete an item when the work lands and the repo records the
  outcome. (2026-10-09: thirteen per-feature files had piled up again.)
- **A file here must never assert something the docs also assert.** When it
  does, the docs win and this copy rots — which is exactly what happened to the
  five driver files merged away on 2026-09-22.
- If a file describes a build that no longer exists, say so in its first
  sentence or delete it.
- **Record known faults and work, not checks.** No "not yet listened to /
  not run on hardware" lines: the user listens to every machine and reports
  what is off (2026-11-26), and a fine difference can only be judged on a
  song that shows it. Nor "the user listened and accepted it". A listening
  verdict stays only as the reason for a decision.

## Index

- [driver-decisions.md](driver-decisions.md) — why MMLispDRV is shaped as it
  is, the figures to reopen a question with, and the user's rulings.
- [pcm.md](pcm.md) — PCM rulings and what is open. Read before touching PCM.
- [language-open.md](language-open.md) — the language's rulings not to
  re-propose.
- [live-app.md](live-app.md) — the live app: decided against, and lessons; how the players are built and what is open; the note path's design; how to work here.
- [targets.md](targets.md) — machines beyond the Mega Drive, `:target midi`
  and the machine conversion: rulings, traps, what is open.
- [survey.md](survey.md) — the 2026-12-03 survey of `live/`: every
  exception, limit and copy found, with what it is for and a proposal. A
  work list: a point is deleted when it is settled.
