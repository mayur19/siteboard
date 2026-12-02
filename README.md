# Siteboard

On a big project the drawings never stop changing. A set can run to
thousands of sheets, each re-issued again and again, and every issue comes
covered in markups: a cloud around a clash, a note on a door, a question
about a wall. When revision D replaces revision C, those markups need to
move with the things they point at. The door moved 40 mm, so the note goes
with it. The wall was split to make room for a riser, so the note follows
whichever half it was on. The column was deleted, so its markup gets
flagged for someone to look at, not quietly left floating over empty
paper.

Siteboard is the engine that does that, plus a browser viewer to see the
result. It's built for sets of **20,000 sheets** with up to **100,000
elements** per sheet and **20 revisions** each, carrying **over 2 million
markups**.

It is early. The file formats, the test corpus generator, the scorer and the
benchmarks are here. The engine itself is not written yet — see the table
below.

## The bar

Everything is measured on generated sheet sets with known answers, and the
bar doesn't move (details in [docs/SPEC.md](docs/SPEC.md) §5):

- **≥ 98%** of markups land within **1 mm** of where they should be.
- **Every** markup whose subject was deleted or replaced is flagged as an
  orphan. Zero missed.
- No case may hide behind the average: each kind of change (moved, rotated,
  rescaled, split, merged, repeated symbols) must reach 95% on its own, and
  both orphan cases 100%.
- Run time at full scale on a 4-core machine: one revision pair of the
  largest sheet in ≤ 1.2 s, a new revision of all 20,000 sheets in ≤ 15
  minutes, and the full 380,000-pair accuracy run in ≤ 3 hours
  ([bench/budgets.json](bench/budgets.json)).

The generated revisions are built to be awkward. Handles change every
revision, so elements can't be matched by id. About one revision in seven
re-plots the whole sheet at a new origin or scale. Deleted elements are
often replaced by a look-alike a few millimetres away. Dense hatching is
full of identical lines. Tagged symbols in a row swap places so that the
geometry looks untouched.

## Where things stand

| Area | Done | Pending |
|---|---|---|
| Sheet format (SBS1) | Strict reader and deterministic writer, round-trip and rejection tests | Fast byte-level parser and writer (B01, B02), binary format, streaming, DXF import |
| Markup format (SBM1) | Reader, writer, anchor geometry for every element kind | Leaders, clouds, two-ended markups |
| Corpus generator | Seeded, any sheet or revision on its own; all nine cases; re-plots; tiny set pinned by digest | Parallel generation (B06), correspondence export, realistic floor-plan corpus |
| Scorer | 1 mm placement, orphan recall, false orphans, per-case floors, re-plot subset, error percentiles | Stage-level scoring, report diffs, failure browser |
| Accuracy runner | Single-threaded, in memory, marks small runs NOT ELIGIBLE | Worker pool, checkpointing, full-set run within budget |
| Engine | Identity baseline (for reference) and the pipeline outline | Alignment, spatial indexes, matching, change classification, symbol runs and tags, re-anchoring, orphan detection — all of it |
| Bench | Harness and 11 budgets; B01, B02, B06 measured | B03–B05, B07–B11 |
| Viewer | Canvas shell: old/new overlay, pan and zoom, markups vs truth | Tiled level-of-detail renderer, compare modes, frame budgets, editing |
| Server | Local server generating pairs on request | Set storage, revision ingest, markup history, review queue |

### Current numbers

The real engine is a stub, so it scores 0. For reference, the identity
baseline (leave every markup where it was, flag nothing) gives this on the
medium set (400 sheets, 2,800 pairs, 112,000 markups):

| | baseline | bar |
|---|---|---|
| within 1 mm | 48.5% | ≥ 98% |
| orphans flagged | 0 of 16,933 | all |
| unchanged | 84.1% | ≥ 95% |
| moved | 0.0% | ≥ 95% |
| split / merged | ~41% | ≥ 95% |
| repeated symbols | ~0% | ≥ 95% |

Budgets met: **0 of 11**. Parsing the 100,000-element sheet takes about 67
ms against a 25 ms budget, writing it about 42 ms against 20 ms, and the
generator writes about 1 million elements per second on one core against a
6 million budget for four. The rest need code that doesn't exist yet.

The work left is listed in [docs/TASKS.md](docs/TASKS.md): 171 tasks in 15
milestones (16 S, 112 M, 37 L, 6 XL).

## Stack

- **TypeScript on Node 22.** The engine, generator, scorer, bench and
  server. No runtime dependencies; the only dev dependencies are
  `typescript` and `@types/node`. `worker_threads` is the plan for using all
  four cores.
- **Browser viewer** in plain TypeScript and Canvas 2D, compiled by `tsc`
  and served by the local server. It shares the format reader with the
  engine.
- **Playwright** (from the target's toolchain) for the viewer's frame-time
  budgets and end-to-end tests, still to be written.

## Getting started

```sh
npm install
npm test                     # build + unit tests
npm run accuracy -- --scale dev --engine baseline
npm run accuracy -- --scale dev --engine siteboard   # blocked until SB-401
npm run bench
npm run gen -- --scale dev   # write a dev set to data/dev for inspection
npm run serve                # viewer on http://127.0.0.1:8460/
```

Scales are `tiny`, `dev`, `medium` and `full`. The full set is generated in
memory as the runner goes; it would take hundreds of gigabytes on disk.

## Layout

```
src/format/     SBS1 and SBM1 reader and writer
src/geometry.ts anchors, similarity transforms
src/gen/        seeded corpus generator
src/score/      truth records and the scorer
src/engine/     engine contract, baseline, pipeline stubs, worker pool stub
src/cli/        gen, accuracy, bench, serve
web/            viewer
bench/          budgets
docs/           SPEC.md and TASKS.md
```

## License

MIT, see [LICENSE](LICENSE).
