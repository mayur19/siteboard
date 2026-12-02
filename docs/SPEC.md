# Siteboard specification

Siteboard keeps markups attached to drawings when a new revision arrives.
Someone circles a door on revision C, the architect issues revision D in
which the door has moved, the corridor has been re-plotted at a new origin
and half the room labels have been renumbered. The circle should now sit on
the door, not on the empty wall where the door used to be. If the door is
gone, the circle should be flagged so that a person looks at it.

This document defines the file formats, the engine contract, the generated
test corpus, and the bars the engine is held to. Section numbers are cited
from the code and from `docs/TASKS.md`.

## 1. Scope and scale

| | full scale |
|---|---|
| sheets in a set | 20,000 |
| elements per sheet | up to 100,000 (sheet S00001 always has exactly 100,000) |
| revisions per sheet | 20, so 19 revision pairs per sheet |
| revision pairs in the set | 380,000 |
| markups | 6 per pair, 2,280,000 in all |

Smaller scales (`tiny`, `dev`, `medium`) exist for development. Numbers from
them are useful for spotting trouble but never count against a bar.

Units are millimetres on paper. The y axis points up.

## 2. Sheet format (SBS1)

A UTF-8 text file, one record per line. Fields are separated by a single
space. Empty lines and lines starting with `#` are ignored.

```
SBS1 <sheet-id> <rev> <width> <height>
D <symbol-name> <primitive-count>        symbol definitions, before any element
  <primitive lines, handle "-">
L <handle> <layer> x1 y1 x2 y2           line
P <handle> <layer> <closed 0|1> <n> x1 y1 ... xn yn   polyline (n >= 2)
C <handle> <layer> cx cy r               circle (r > 0)
T <handle> <layer> x y size rot <text>   text; rest of the line, with \\ and \n escapes
I <handle> <layer> <symbol> x y rot scale <tag | ->   symbol instance (scale > 0)
END <element-count>
```

- Angles are degrees, counter-clockwise.
- Numbers are written rounded to 0.001 mm in their shortest form. The writer
  is deterministic: the same sheet always produces the same bytes.
- Symbol primitives may be `L`, `P` or `C` and use the handle `-`.
- Handles are unique within a file. **Handles are not stable between
  revisions.** Every revision gets fresh handles and a fresh element order,
  just like a CAD export, so an engine cannot match elements by id.
- `END` carries the element count; a missing or wrong `END` means the file
  was truncated and is rejected.
- Tags (`I` records) are stable identifiers that a drawing carries in its own
  data, such as a door number. They survive revisions unless the element is
  replaced.

The reader rejects anything else with a `FormatError` that names the line.

## 3. Markups (SBM1)

```
SBM1 <sheet-id> <rev> <count>
M <markup-id> <handle> <u> <v> <note>
END
```

A markup is anchored to one element of revision `rev` by handle, plus a
local position `(u, v)`.

### 3.1 Why anchors are local

A markup belongs to the thing it points at, not to a spot on the paper. The
local position says where on the element it sits, so the engine can carry it
along when the element changes.

### 3.2 Anchor positions

| kind | u | v |
|---|---|---|
| L | fraction along the line, 0 at (x1, y1) | offset along the left normal, mm |
| P | fraction of total length (closing edge included when closed) | normal offset of that segment, mm |
| C | angle in radians | offset outside the circle, mm |
| T | local x in the text frame, mm | local y, mm |
| I | local x in the symbol frame (multiplied by scale) | local y |

`anchorPoint` in `src/geometry.ts` is the reference implementation.

## 4. Re-anchoring

### 4.1 Engine contract

An engine receives three texts — the old sheet, the new sheet, and the
markups placed on the old sheet — and returns one result per markup:

```
{ id, orphan: false, x, y }    position on the new sheet, mm
{ id, orphan: true }           the thing the markup pointed at is gone
```

The engine sees nothing else. Ground truth is only seen by the scorer.

### 4.2 What changes between revisions

Each step from revision r to r+1 changes about 4% of elements. Each changed
element gets exactly one of the operations below. In addition, about 1% new
elements are added, and in about 15% of steps the whole sheet is
**re-plotted**: one similarity transform (a shift of up to 100 mm, sometimes
a 90° turn, sometimes a scale of 0.5 or 2) is applied to every element after
the changes.

### 4.3 Cases and their truth

The rule for truth: *a markup moves as if it were drawn on its element.*
When an element undergoes a similarity transform S, the markup point p goes
to S(p), including scaling of the offset. A re-plot R is then applied on top.

| case | what the generator does | expected result |
|---|---|---|
| unchanged | nothing | p (then R) |
| moved | translate 2–80 mm in any direction | S(p) |
| rotated | rotate about the element's reference point, by 90/180/270° or any angle 5–355° | S(p) |
| rescaled | scale about the reference point by 0.5–0.8 or 1.25–2 | S(p) |
| split | a wall line is cut at t0 in [0.3, 0.7]; the far piece jogs 2–30 mm sideways | p if u < t0, else p + jog |
| merged | two nearly collinear wall pieces (gap 0–2 mm, second piece offset 1.5–4 mm sideways) become one straight line | the markup's base point projected onto the merged line, plus v along its normal |
| deleted | removed | orphan |
| replaced | removed, and a look-alike added 3–15 mm away (see below) | orphan |
| repeated | symbol runs: in a tagged run two instances swap places; in an untagged run the whole run shifts by 0.2–0.8 of its pitch | S(p) for the instance itself |

The reference point is the line midpoint, polyline vertex mean, circle
centre, or the insertion point of text and symbols.

**Look-alikes.** A replacement is close to the original but cannot be
reached from it by any single move, rotation or rescale:

- a line shifted, with its length changed by 5–15% and its angle by 1–4°;
- a polyline shifted with one vertex nudged 1–4 mm;
- a circle shifted with its radius grown 10–40%;
- a text shifted with its last character changed (ROOM 101 → ROOM 107);
- a symbol swapped for its look-alike partner (door-l ↔ door-r, …) with a new tag.

So "moved" and "replaced" can always be told apart from geometry and tags,
but only by an engine that checks which single operation explains a match.

**Swapped tagged instances** look unchanged to geometry alone. Only the
tags reveal that the markup should travel one pitch along the run.

**Dense look-alike regions.** Hatching produces dozens of identical parallel
lines a few millimetres apart. Matching by nearest similar element there is
wrong more often than right.

## 5. Bars

### 5.1 Accuracy (`npm run accuracy -- --scale full --engine siteboard`)

Measured over every pair of the full set with the default seed:

1. **Placement:** at least **98%** of markups whose truth is a position are
   placed (not flagged orphan) within **1.0 mm** of the truth.
2. **Orphans:** **every** markup whose truth is orphan is flagged. Zero
   missed orphans. False orphans count as placement misses and are reported.
3. **No easy-case padding:** every positional case is at least **95%**, and
   both orphan cases are **100%**.

The runner reports overall and per-case accuracy, the re-plotted subset, and
error percentiles. Runs that are not the full set, the default seed and a
4-core machine are reported as NOT ELIGIBLE.

### 5.2 Time and memory (`npm run bench`)

The budgets are in `bench/budgets.json` with the machine they apply to. The
key ones:

| id | budget |
|---|---|
| B03 | one revision pair of the 100,000-element sheet, parse included, p95 ≤ 1,200 ms |
| B04 | one new revision for all 20,000 sheets ≤ 900 s wall on 4 workers |
| B05 | the full accuracy run (380,000 pairs, generation included) ≤ 3 h wall |
| B07 | ≤ 1,024 MB resident per worker |

B03–B05 count only when the same run passes §5.1.

## 6. Engine design (intended)

1. **Parse** both sheets (B01 budget ≤ 25 ms per 100,000 elements).
2. **Align** the sheets: detect re-plots and estimate the sheet-level
   similarity from stable features (SB-401..).
3. **Match** old elements to new ones after alignment, using spatial
   indexes, shape descriptors and tags; one-to-many for splits, many-to-one
   for merges (SB-501..).
4. **Classify** each match as one of the cases and fit its transform; refuse
   matches that no single operation explains (SB-601..).
5. **Re-anchor** markups through the classified change, or flag them
   orphan (SB-801.., SB-901..).
6. **Run** pairs on a worker pool across 4 cores, streaming, with bounded
   memory (SB-1001..).

## 7. Viewer

`npm run serve` starts a local server on 127.0.0.1:8460. The viewer loads
any pair of any scale (generated on request), draws old and new revisions
over each other, and shows where the engine put each markup against the
truth.
