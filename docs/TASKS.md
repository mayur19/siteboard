# Tasks

Everything still to build, grouped into milestones. Sizes are relative:
**S** is a small, contained change, **M** a solid piece of work in one
area, **L** a substantial feature touching several modules, **XL** a major
subsystem. Every task ends with a check that can be run.

The bars in `docs/SPEC.md` §5 do not move. A task that would make a bar
easier to meet (changing the generator's output, the tolerance, the case
floors or the budgets) is not a valid way to finish any task here.

Task IDs referenced from code: grep for `SB-` to find the stub each task replaces.

---

## M01 · Format and I/O

### SB-101 · M · Streaming sheet reader
Parse a sheet from a byte stream without holding the whole text in memory as one string. Same validation as `parseSheet`.
**Done when:** a 100,000-element sheet parses from a `Readable` with peak extra memory under 2× the parsed size, and all format tests pass against both readers.

### SB-102 · M · Columnar in-memory sheet
Store parsed elements as typed arrays per kind (coordinates in `Float64Array`, handles interned) instead of one object per element.
**Done when:** the parsed 100,000-element sheet uses under 25 MB of heap and every engine stage can read it through one accessor interface.

### SB-103 · L · Binary sheet format (SBB1)
A compact binary twin of SBS1 with a header, string table, per-kind blocks and a checksum. Lossless both ways.
**Done when:** SBS1 → SBB1 → SBS1 is byte-identical on the whole dev set, a flipped byte anywhere is detected, and the 100,000-element sheet loads in under 8 ms.

### SB-104 · L · Fast text parser
Replace `split(' ')` parsing with a single pass over bytes: hand-written number scanner, no per-line substrings, handles interned.
**Done when:** B01 (parse a 100,000-element sheet, median of 9) is ≤ 25 ms on the target machine and the parser passes the same rejection tests as today.

### SB-105 · M · Fast writer
Write sheets straight into a preallocated buffer with a custom number formatter that matches `fmt` exactly.
**Done when:** B02 ≤ 20 ms and the output is byte-identical to the current writer on the whole dev set plus 10,000 random numbers including edge cases (−0, 1e-4, 999999.9995).

### SB-106 · M · Validation report mode
Instead of stopping at the first problem, collect every error in a file with line numbers and categories.
**Done when:** a file with 50 planted errors of 10 kinds yields exactly those 50 in order.

### SB-107 · M · Symbol library files
Allow symbol definitions to live in a shared library file referenced by name and version from the sheet header.
**Done when:** a set can be generated with an external library, files shrink accordingly, and a missing or mismatched library version is a clear error.

### SB-108 · M · Arc and ellipse records
Add `A` (arc) and `E` (ellipse arc) records to the format, anchors on them, and transforms.
**Done when:** round-trip, anchor and transform tests cover both, with hand-worked positions for six anchors.

### SB-109 · S · Format version negotiation
Readers accept SBS1 and later minor versions, rejecting unknown majors with a clear message.
**Done when:** tests cover SBS1, SBS1.1 with an unknown optional record, and SBS2.

### SB-110 · M · Layer table and visibility
Add a layer table record with colour, line weight and an on/off flag; the viewer honours it.
**Done when:** layers round-trip and a test sheet with frozen layers renders without them.

### SB-111 · L · Import from a DXF subset
Read LINE, LWPOLYLINE, CIRCLE, ARC, TEXT and INSERT entities plus block definitions from ASCII DXF into a sheet.
**Done when:** six handwritten DXF fixtures convert to the expected SBS1 text exactly.

### SB-112 · M · Fuzzing the readers
A seeded mutator that corrupts valid files (truncation, swapped fields, huge counts, bad escapes).
**Done when:** 200,000 mutated files never crash or hang the reader; each either parses or throws `FormatError`.

## M02 · Geometry kernel

### SB-201 · M · Robust orientation and intersection predicates
Exact or adaptive-precision orientation, segment intersection and point-on-segment tests.
**Done when:** a set of near-degenerate cases (collinear within 1e-12, shared endpoints) gives consistent answers across permutations.

### SB-202 · M · Distance functions
Point–segment, segment–segment, point–polyline, point–circle distances with closest-point outputs.
**Done when:** each matches a brute-force sampled reference within 1e-9 on 100,000 random cases.

### SB-203 · M · Inverse anchors
Given an element and a world point, recover the (u, v) that produces it for every element kind.
**Done when:** `anchorPoint(el, inverse(el, p))` returns p within 1e-9 for 100,000 random elements and points.

### SB-204 · L · Similarity fitting
Least-squares and robust (Huber) fitting of a similarity transform from point correspondences, with residuals.
**Done when:** with 30% outliers and 0.05 mm noise, the fitted transform is within 0.01 mm over the sheet on 1,000 random trials.

### SB-205 · M · Element signatures
Translation-, rotation- and scale-invariant descriptors for each element kind (length ratios, angle sets, symbol name, text content).
**Done when:** signatures of an element and its moved/rotated/rescaled copies are equal within tolerance, and a look-alike's differs on the 5 look-alike kinds of SPEC §4.3.

### SB-206 · M · Bounding boxes and oriented boxes
Axis-aligned and minimum oriented bounding boxes for all kinds including symbol instances.
**Done when:** boxes contain every sampled point of the element and oriented boxes are within 1% of the brute-force minimum area.

### SB-207 · M · Polyline simplification and resampling
Arc-length resampling and Douglas-Peucker style simplification for polyline matching.
**Done when:** resampled curves keep length within 0.1% and simplification keeps Hausdorff error below its tolerance.

### SB-208 · M · Hausdorff and Fréchet distances
Discrete and segment-exact distances between two elements of the same kind.
**Done when:** results match a dense-sampling reference within 0.01 mm on 10,000 pairs.

### SB-209 · L · Single-operation explainer
Given an old and a new element, decide whether one move, rotation or rescale explains the change, and return it with its residual.
**Done when:** on 50,000 generated old/new element pairs the explainer recovers the operation exactly for moved/rotated/rescaled and refuses every look-alike.

### SB-210 · S · Angle and transform utilities
Normalised angle differences, transform inversion and interpolation.
**Done when:** property tests show `inverse(compose(a, b)) == compose(inverse(b), inverse(a))` within 1e-12.

### SB-211 · M · Symbol geometry expansion
Expand symbol instances into world-space primitives on demand, cached per (symbol, rot, scale).
**Done when:** expanded geometry renders identically to the viewer's path and a 25,000-instance sheet expands in under 40 ms.

## M03 · Spatial indexing

### SB-301 · L · Packed R-tree
Bulk-loaded R-tree over element bounding boxes (Hilbert or STR packing) stored in typed arrays.
**Done when:** builds over 100,000 elements in under 30 ms and box queries return exactly the brute-force answer on 10,000 random queries.

### SB-302 · M · k-nearest-neighbour queries
Best-first kNN on the R-tree using true element distances, not box distances.
**Done when:** kNN with k=1..16 matches brute force on 10,000 random points.

### SB-303 · M · Uniform grid index
A hash-grid alternative for dense small elements (hatching) with adaptive cell size.
**Done when:** a benchmark chooses grid vs R-tree per layer and both return identical query results.

### SB-304 · M · Index over transformed space
Query the new sheet's index with a region from the old sheet mapped through the alignment.
**Done when:** queries through a rotated, scaled alignment match brute force on 5,000 cases.

### SB-305 · M · Signature index
Hash elements by quantised signature so look-alikes and exact copies can be found fast.
**Done when:** finding all elements with matching signatures over 100,000 elements takes under 20 ms.

### SB-306 · L · Neighbourhood descriptors
For each element, a local context descriptor (relative positions and kinds of its k nearest neighbours) invariant to similarity.
**Done when:** descriptors of an unchanged element are identical across a re-plot and differ for 95% of hatching lines from their neighbours.

### SB-307 · S · Index statistics
Report depth, fill, overlap and query cost counters for debugging.
**Done when:** the bench prints index statistics for the 100,000-element sheet.

### SB-308 · M · Incremental index updates
Insert and remove elements without a full rebuild, for interactive editing in the viewer.
**Done when:** 10,000 random inserts/removes keep query results identical to a rebuilt index.

### SB-309 · M · Line direction index
Index lines by direction and offset (a Hough-like table) to find collinear partners for merges and splits.
**Done when:** every collinear partner within 5 mm and 2° is found on the dev set with no false negatives.

### SB-310 · M · Memory budget for indexes
Indexes for a 100,000-element pair fit in a fixed budget, reusing buffers across pairs.
**Done when:** running 1,000 pairs in a loop shows flat heap use and indexes use under 30 MB per pair.

## M04 · Sheet alignment

### SB-401 · XL · Sheet alignment
Estimate the similarity transform between the old and new sheet, detecting re-plots (shift, 90° turn, ×0.5/×2) when most elements are unchanged but every coordinate differs. Replaces the stub in `src/engine/siteboard.ts`.
**Done when:** on every re-plotted pair of the medium set the recovered transform maps unchanged elements within 0.05 mm, and on non-re-plotted pairs it returns identity within 0.01 mm.

### SB-402 · L · Feature extraction for alignment
Pick stable, distinctive features (symbol instances with tags, long walls, text) to drive alignment.
**Done when:** feature sets of consecutive revisions share at least 80% of members on the medium set.

### SB-403 · L · Robust hypothesis search
RANSAC-style search over feature correspondences with early termination and scoring by inlier count.
**Done when:** with 40% of features changed the correct transform wins on 99.9% of 10,000 synthetic trials.

### SB-404 · M · Discrete rotation candidates
Explicitly test 0/90/180/270° and the scale set before continuous search.
**Done when:** the right discrete candidate is chosen on every re-plotted dev pair.

### SB-405 · M · Alignment refinement
Refine the winning hypothesis with all inliers via SB-204.
**Done when:** refinement improves the median inlier residual below 0.005 mm.

### SB-406 · M · Alignment confidence
A calibrated confidence value; low confidence routes the pair to a slower exhaustive path.
**Done when:** on the medium set, every pair with confidence above 0.9 has a correct transform.

### SB-407 · L · Partial alignment
Handle revisions where only part of the sheet is re-plotted (a detail moved as a block), producing several regional transforms.
**Done when:** a hand-built test with two independently moved blocks yields two transforms and correct assignment of elements to them.

### SB-408 · M · Title block and border detection
Find the sheet border and title block and exclude them from alignment features.
**Done when:** a test sheet with a moved drawing but a fixed border aligns the drawing, not the border.

### SB-409 · S · Alignment debug output
Dump inliers, outliers and the transform for one pair as JSON the viewer can show.
**Done when:** the viewer can overlay the alignment for any pair.

### SB-410 · M · Alignment performance
Alignment of a 100,000-element pair under 150 ms.
**Done when:** the bench reports alignment time and it is within budget on the target machine.

### SB-411 · M · Mirror detection
Detect mirrored re-issues (a flipped plan) and report them as unsupported rather than mis-aligning.
**Done when:** a mirrored copy is reported as mirrored with no markups placed.

### SB-412 · M · Alignment regression corpus
A saved set of 200 hard alignment cases (sparse sheets, symmetric layouts) with expected transforms.
**Done when:** the corpus runs in CI and all 200 pass.

## M05 · Element matching

### SB-501 · XL · Element matching
Match old elements to new ones after alignment: one-to-one for most, one-to-many for splits, many-to-one for merges, none for deletions. Replaces the stub in `src/engine/siteboard.ts`.
**Done when:** on the medium set, match precision and recall are both ≥ 99.5% against ground truth correspondences exported by the generator (SB-1206).

### SB-502 · L · Exact-copy fast path
Hash quantised aligned geometry; elements that appear unchanged are matched in one pass.
**Done when:** the fast path matches every unchanged element on the dev set and takes under 40 ms on the 100,000-element pair.

### SB-503 · L · Candidate generation
For unmatched old elements, collect candidates by signature, by kind within a radius, and by neighbourhood descriptor.
**Done when:** the true match is among candidates for ≥ 99.9% of changed elements on the medium set, with a median of under 8 candidates.

### SB-504 · L · Match scoring
Score candidates by geometric fit, signature distance, layer, neighbourhood agreement and tag equality.
**Done when:** the top-scored candidate is correct for ≥ 99% of moved, rotated and rescaled elements on the medium set.

### SB-505 · XL · Global assignment
Resolve conflicts between candidate lists with an assignment solver (min-cost matching in connected components) instead of greedy picks.
**Done when:** on hatching-heavy sheets assignment beats greedy by at least 5 points of match accuracy and stays under 200 ms for the 100,000-element pair.

### SB-506 · M · Motion coherence
Neighbouring elements that moved together should be matched consistently; use local motion fields as a prior.
**Done when:** a test with a moved furniture group of 40 elements matches all 40 correctly despite look-alikes nearby.

### SB-507 · L · Look-alike rejection
Use SB-209 to reject matches that no single operation explains, leaving the old element unmatched.
**Done when:** every replaced element on the medium set ends unmatched and no moved element is rejected.

### SB-508 · M · Text matching
Match text by content, position and style; detect renumbered labels as look-alikes.
**Done when:** all text cases on the medium set are matched or rejected correctly.

### SB-509 · M · Polyline matching
Match polylines under vertex reordering, reversed direction and closing-point changes.
**Done when:** a reversed or re-started closed polyline is matched and anchors map correctly.

### SB-510 · M · Circle matching
Match circles by centre and radius under alignment, handling concentric groups.
**Done when:** concentric rings in sprinkler symbols are never cross-matched on the dev set.

### SB-511 · L · Hatching regions
Treat dense parallel-line regions as groups: match the region first, then lines inside it by order and offset.
**Done when:** moved lines inside hatching are matched correctly at ≥ 99% on the medium set.

### SB-512 · M · Match explanation
For any old element, report why it matched or didn't (candidates, scores, rejection reasons).
**Done when:** the viewer can show the explanation for a clicked element.

### SB-513 · M · Matching performance
Matching for the 100,000-element pair under 500 ms.
**Done when:** bench reports matching time within budget.

### SB-514 · M · Deterministic matching
Same inputs give the same matches regardless of element order or worker count.
**Done when:** shuffling element order of both files on 1,000 pairs produces identical results.

## M06 · Change classification

### SB-601 · XL · Change classification
Turn matches into the cases of SPEC §4.3 with fitted transforms. Replaces the stub in `src/engine/siteboard.ts`.
**Done when:** per-element case classification is ≥ 99.5% correct on the medium set against generator ground truth.

### SB-602 · M · Moved vs unchanged under alignment
Decide moved using aligned residuals with a noise model for 0.001 mm rounding.
**Done when:** no unchanged element is classified moved on the medium set.

### SB-603 · M · Rotation fitting
Recover the rotation angle and pivot for rotated elements, including symmetric shapes where the angle is ambiguous.
**Done when:** for symmetric symbols the chosen angle is consistent with neighbour cues, and anchors land within 0.1 mm.

### SB-604 · M · Rescale fitting
Recover scale and pivot for rescaled elements, separating rescale from re-plot scale.
**Done when:** rescaled elements inside a ×2 re-plot are classified rescaled with the right factor.

### SB-605 · L · Split detection
Find old lines that became two pieces, one of which jogged, and recover t0 and the jog.
**Done when:** every split on the medium set is found and t0 is within 0.01.

### SB-606 · L · Merge detection
Find pairs of old segments that became one straight line, and the projection that maps anchors.
**Done when:** every merge on the medium set is found and no unrelated collinear walls are merged.

### SB-607 · M · Deleted vs replaced
Distinguish pure deletion from replacement by a look-alike (both are orphans, but the review queue labels them differently).
**Done when:** labels are ≥ 99% correct on the medium set.

### SB-608 · L · Compound changes
Support elements that changed in two ways at once (moved and rescaled) for real-world drawings, without hurting the generated cases.
**Done when:** a hand-built set of 100 compound cases re-anchors within 1 mm and the medium-set accuracy does not drop.

### SB-609 · M · Polyline edits
Classify a polyline with an inserted or deleted vertex as edited, mapping anchors by arc length.
**Done when:** a hand-built set of 50 edits maps anchors within 0.5 mm.

### SB-610 · M · Classification confidence
Every classification carries a confidence; low-confidence ones go to the review queue.
**Done when:** on the medium set, classifications above 0.95 confidence are 99.9% correct.

### SB-611 · S · Case statistics per pair
Emit counts per case for each pair for monitoring.
**Done when:** the runner prints predicted vs true case counts.

### SB-612 · M · Classification performance
Classification for the 100,000-element pair under 150 ms.
**Done when:** bench reports it within budget.

## M07 · Repeated symbols and tags

### SB-701 · L · Symbol run detection
Find runs of identical symbol instances at a regular pitch in both revisions.
**Done when:** every generated grid is found on the dev set with its pitch and direction.

### SB-702 · L · Tag-based identity
Match tagged instances by tag first, geometry second; handle swapped and renumbered instances.
**Done when:** every swapped tagged pair on the medium set is re-anchored to the instance's new slot.

### SB-703 · L · Untagged run shifts
Recover a uniform shift of an untagged run that is a fraction of the pitch, without snapping to the wrong instance.
**Done when:** all untagged run shifts on the medium set are recovered within 0.05 mm.

### SB-704 · M · Run length changes
Handle runs that gain or lose instances at either end.
**Done when:** a hand-built set of 40 runs with additions and removals matches correctly.

### SB-705 · M · Tag collisions
Detect duplicate or reused tags and fall back to geometry.
**Done when:** a sheet with 5% duplicated tags still matches all unique-tag instances correctly.

### SB-706 · M · Look-alike symbol pairs
Use the symbol name and primitive shape to refuse door-l ↔ door-r style swaps.
**Done when:** every replaced symbol on the medium set is flagged orphan.

### SB-707 · M · Text tags next to symbols
Associate nearby text labels with symbol instances as an extra identity cue.
**Done when:** a test with untagged doors and nearby number labels resolves swaps correctly.

### SB-708 · S · Run visualisation
The viewer highlights detected runs and their pitch.
**Done when:** clicking a symbol highlights its run.

### SB-709 · M · Symbol frame ambiguity
Symmetric symbols (col-sq, sprinkler) have several valid rotations; pick the one that keeps markups consistent with the run.
**Done when:** no markup on a symmetric symbol in a run is rotated by a symmetry angle on the medium set.

### SB-710 · M · Run performance
Run detection on a sheet with 25,000 symbol instances under 60 ms.
**Done when:** bench reports it within budget.

## M08 · Markup re-anchoring

### SB-801 · L · Re-anchor markups
Map each markup through its element's classified change and the alignment, or flag it orphan. Replaces the stub in `src/engine/siteboard.ts`.
**Done when:** given ground-truth classifications, re-anchoring alone reaches 100% within 1 mm on the medium set.

### SB-802 · M · Split mapping
Send markups to the correct piece of a split line based on u and t0, with the jog applied.
**Done when:** all split markups on the medium set are within 0.01 mm given correct split detection.

### SB-803 · M · Merge mapping
Project markups onto the merged line per SPEC §4.3.
**Done when:** all merge markups on the medium set are within 0.01 mm given correct merge detection.

### SB-804 · M · Offset scaling
Scale normal offsets with the element's transform, per the truth rule.
**Done when:** rescaled and ×2 re-plotted markups land within 0.01 mm given correct transforms.

### SB-805 · M · Markups on text
Handle text that changed size or rotation; keep the markup in the text's local frame.
**Done when:** text markups across rotated and rescaled text land within 0.01 mm.

### SB-806 · L · Markups with leaders and clouds
Extend markups to leader lines and revision clouds (polygons) that move with their anchor.
**Done when:** the format, generator and scorer support clouds and the engine moves cloud vertices within 1 mm.

### SB-807 · M · Multi-element markups
Allow a markup to reference two elements (a dimension between them) and re-anchor both ends.
**Done when:** a hand-built set of 100 two-ended markups re-anchors correctly.

### SB-808 · M · Chained revisions
Carry markups through several revisions in a row and measure drift.
**Done when:** on the dev set, markups carried from rev 0 to rev 3 stay within 1 mm at ≥ 97%.

### SB-809 · S · Result confidence
Attach a confidence to every placed markup.
**Done when:** results include confidence and the scorer reports accuracy by confidence band.

### SB-810 · M · Re-anchoring explanation
For each markup, record the chain of decisions (alignment, match, case, transform).
**Done when:** the viewer shows the chain for a selected markup.

## M09 · Orphan detection

### SB-901 · L · Orphan decisions
Flag markups whose element has no acceptable match. The bar is zero missed orphans, so the default on doubt is orphan, balanced by false-orphan cost.
**Done when:** on the medium set there are zero missed orphans and false orphans are under 0.5% of positioned markups.

### SB-902 · M · Orphan reasons
Label every orphan with a reason (deleted, replaced by look-alike, ambiguous match, alignment failed).
**Done when:** reason labels are ≥ 98% correct against ground truth on the medium set.

### SB-903 · L · Ambiguity detection
Detect when two candidates fit almost equally well and route the markup to review instead of guessing.
**Done when:** a hand-built set of 200 truly ambiguous cases is all routed to review.

### SB-904 · M · Replacement suggestions
For replaced elements, suggest the look-alike as a possible new home without placing the markup.
**Done when:** the suggestion is the generator's replacement for ≥ 95% of replaced cases.

### SB-905 · M · Orphan threshold calibration
Tune thresholds on the medium set and lock them in a config file with the calibration report.
**Done when:** a calibration script reproduces the thresholds from the medium set.

### SB-906 · M · Orphan stress set
Generate sheets where 30% of markups are orphans, with dense look-alikes.
**Done when:** the engine keeps zero missed orphans on the stress set.

### SB-907 · M · Partial deletions
Handle lines shortened so the markup's anchor point no longer exists.
**Done when:** a hand-built set flags markups beyond the new end as orphan and keeps the rest.

### SB-908 · S · Orphan summary per sheet
Count orphans per sheet and per reason for the review queue.
**Done when:** the server returns orphan summaries.

### SB-909 · M · False-orphan analysis tool
List false orphans by case and sheet with images for debugging.
**Done when:** the runner can write a false-orphan report with viewer links.

### SB-910 · M · Orphan regression corpus
A saved set of 300 hard orphan cases with expected decisions.
**Done when:** the corpus runs in CI with zero missed orphans.

## M10 · Runtime and scale

### SB-1001 · L · Worker pool
A `worker_threads` pool that runs pairs on all 4 cores, transferring sheet bytes without copies where possible. Replaces the stub in `src/engine/pool.ts`.
**Done when:** the accuracy runner with 4 workers gives identical results to 1 worker on the medium set and scales at least 3.4×.

### SB-1002 · L · Parallel generation
Generate pairs inside workers so generation and engine run in parallel, sheet by sheet.
**Done when:** the full-set run keeps all 4 cores above 90% busy.

### SB-1003 · M · Back-pressure and ordering
Bound in-flight pairs and keep scoring order deterministic.
**Done when:** memory stays flat across a 20,000-pair run and reports are identical across runs.

### SB-1004 · M · Checkpoint and resume
A long run can stop and resume from the last finished sheet with identical final results.
**Done when:** killing a medium run at random points and resuming gives an identical report.

### SB-1005 · M · Single-pair timing loop
Time the engine on all 19 pairs of the 100,000-element sheet and report p50/p95.
**Done when:** B03 is measured by `npm run bench` and is ≤ 1,200 ms p95 with correct answers.

### SB-1006 · L · One-revision full-set run
Run rev 0→1 for all 20,000 sheets on 4 workers and time it.
**Done when:** B04 is measured and is ≤ 900 s with the accuracy bar passing on those pairs.

### SB-1007 · XL · Full accuracy run within budget
Run the whole full set (380,000 pairs, 2,280,000 markups) with generation, engine and scoring within 3 hours.
**Done when:** B05 is measured on the target machine, ≤ 10,800 s, and the §5.1 bar passes in the same run.

### SB-1008 · M · Memory monitoring
Sample resident memory of every worker during runs.
**Done when:** B07 is measured and is ≤ 1,024 MB per worker.

### SB-1009 · L · Engine profiling harness
Per-stage timings and allocation counts for each pair, aggregated across a run.
**Done when:** the runner prints a stage breakdown and the slowest 20 pairs with their sizes.

### SB-1010 · M · Pair size scheduling
Schedule large sheets first to avoid a long tail at the end of a run.
**Done when:** the last 5% of wall time of a medium run uses at least 3 cores.

### SB-1011 · M · Crash isolation
A worker crash on one pair is reported with the pair key and the run continues.
**Done when:** an injected crash on one pair yields a report with that pair failed and all others scored.

### SB-1012 · S · Run manifest
Every run writes engine version, seed, scale, machine and timings with its report.
**Done when:** reports include the manifest and the bench refuses to compare runs from different seeds.

## M11 · Accuracy tooling

### SB-1101 · M · Failure browser
Write the worst misses of a run (by error and by case) as a list the viewer can open.
**Done when:** clicking a failure opens the pair centred on the markup.

### SB-1102 · M · Per-case error histograms
Histograms of placement error per case, written as JSON and shown in the viewer.
**Done when:** the viewer shows the histograms for a saved report.

### SB-1103 · M · Report diff
Compare two accuracy reports and list regressions by case and by pair.
**Done when:** a planted regression in 10 pairs is listed exactly.

### SB-1104 · M · Truth export
The generator writes per-element correspondences (old handle → new handles and case) for engine development.
**Done when:** correspondences are written for the dev set and consumed by SB-501's precision/recall check.

### SB-1105 · M · Stage-level accuracy
Score alignment, matching and classification separately against ground truth.
**Done when:** the runner prints stage accuracies alongside markup accuracy.

### SB-1106 · S · Accuracy badge in README
A script that updates the README results table from the latest eligible report.
**Done when:** running it changes only the table.

### SB-1107 · M · Confidence calibration plot
Plot predicted confidence against observed accuracy.
**Done when:** the viewer shows the calibration curve for a report.

### SB-1108 · M · Sampling runs
Score a uniform random 1% of the full set quickly for day-to-day work, with confidence intervals.
**Done when:** the sampled estimate brackets the full-set result in 19 of 20 seeds tried.

### SB-1109 · M · Golden pairs
A hand-checked set of 50 pairs with drawings of every case, reviewed visually and frozen.
**Done when:** golden pairs have stored expected results and run in CI.

### SB-1110 · S · CI script
One command that builds, tests, runs the dev accuracy and the bench, and exits non-zero on regressions.
**Done when:** `npm run ci` exists and fails on a planted regression.

## M12 · Generator

### SB-1201 · M · Generator documentation
Document every cluster type and change operation with pictures from the viewer.
**Done when:** `docs/GENERATOR.md` covers all of them.

### SB-1202 · L · Realistic floor plans
Add corridors, stairs, doors cut into walls and room labels placed by room shape — as a second corpus (`v2`) that leaves the v1 bar untouched.
**Done when:** a v2 set exists with its own pinned digest and the v1 digest is unchanged.

### SB-1203 · M · Generator self-checks
Verify every generated pair: handles unique, truths reproducible from the files plus correspondences, no element outside numeric range.
**Done when:** the check runs on the medium set with no failures.

### SB-1204 · L · Generator throughput
Make generation fast enough not to dominate the full run: typed-array state, a faster writer, parallel workers.
**Done when:** B06 ≥ 6,000,000 elements per second across 4 workers and the tiny digest is unchanged.

### SB-1205 · M · Generator determinism across platforms
Prove output is identical on Linux and macOS and across Node 22 minors.
**Done when:** digests of the dev set match across two platforms in CI.

### SB-1206 · M · Correspondence export
Emit old→new element correspondences per pair (used by SB-1104 and SB-501).
**Done when:** correspondences are available in memory and on disk for any pair.

### SB-1207 · M · Disk sets
Write a capped portion of the full set to disk in SBB1 for the viewer, with a manifest.
**Done when:** the first 200 full-scale sheets write in SBB1 and verify against the manifest.

### SB-1208 · M · Case mix report
Report the distribution of cases, element kinds and sheet sizes for any scale.
**Done when:** the report for the full set is computed by sampling and matches the spec's stated proportions within 2 points.

### SB-1209 · S · Seed sweep
Run the accuracy runner on several seeds to check the engine is not tuned to one.
**Done when:** a sweep script runs 5 seeds at medium scale and reports the spread.

### SB-1210 · M · Edge-case sheets
Hand-designed sheets: empty, single element, all hatching, all symbols, every element changed.
**Done when:** the engine handles each without errors and the scorer reports them.

## M13 · Viewer

### SB-1301 · XL · Tiled renderer
Render sheets into cached tiles at several zoom levels so panning never redraws all elements.
**Done when:** panning a 100,000-element sheet does no full redraw and stays responsive.

### SB-1302 · L · Level of detail
Skip or simplify elements smaller than a pixel; draw hatching as fills when zoomed out.
**Done when:** zoomed-out frames draw under 20,000 primitives with no visible difference at that zoom.

### SB-1303 · L · Web Worker rendering
Parse and tile in a worker with OffscreenCanvas; the main thread only composites.
**Done when:** the main thread is never blocked for more than 16 ms during load or pan.

### SB-1304 · M · Binary transfer
Load SBB1 sheets over HTTP instead of text.
**Done when:** a 100,000-element sheet loads with 60% fewer bytes.

### SB-1305 · M · Compare modes
Overlay, side by side, and swipe views of old vs new, with changed elements highlighted by case.
**Done when:** all three modes work on any pair, verified by Playwright screenshots.

### SB-1306 · M · Markup layer
Draw markups as clouds and leaders with notes, moved markups as arrows from old to new position.
**Done when:** a Playwright test checks arrow endpoints against results.

### SB-1307 · M · Hit testing
Click an element or markup to select it, using the spatial index.
**Done when:** clicks resolve in under 2 ms on the 100,000-element sheet.

### SB-1308 · M · Search and jump
Search by tag, text content or markup note and jump to the result.
**Done when:** search over 100,000 elements returns in under 50 ms.

### SB-1309 · M · Explanation panel
Show alignment, match and case explanations for a selected element or markup.
**Done when:** panels render the explanation data from SB-512 and SB-810.

### SB-1310 · M · First-paint budget
Measure first paint for the 100,000-element sheet with Playwright.
**Done when:** B08 ≤ 400 ms is measured by the bench.

### SB-1311 · M · Pan frame budget
Measure pan frame times with Playwright and the Performance API.
**Done when:** B09 p95 ≤ 16.7 ms is measured by the bench.

### SB-1312 · M · Compare view budget
Measure compare view frames with old, new and 5,000 markups.
**Done when:** B10 p95 ≤ 33 ms is measured by the bench.

### SB-1313 · M · Markup editing
Add, move and delete markups in the viewer and save them in SBM1.
**Done when:** a Playwright test creates five markups and the saved file round-trips.

### SB-1314 · M · Accessibility basics
Keyboard pan/zoom, focusable lists and labels for all controls.
**Done when:** every control is reachable by keyboard and has an accessible name.

### SB-1315 · S · Print to PDF
Print the current view with markups through the browser's print path.
**Done when:** printing produces one page with the visible region at scale.

### SB-1316 · M · Viewer test suite
Playwright tests for load, pan, zoom, compare and markup flows.
**Done when:** `npm run test:e2e` passes headless.

## M14 · Server and storage

### SB-1401 · L · Set storage
Store sheet sets, revisions and markups on disk in SBB1 with an index file, independent of the generator.
**Done when:** a set can be imported, listed, and read back byte-identically.

### SB-1402 · L · Revision ingest
Upload a new revision of a sheet; the server re-anchors its markups and stores the results.
**Done when:** ingesting a revision through the API produces results identical to the runner.

### SB-1403 · M · Markup store
A SQLite (`node:sqlite`) store for markups, their history across revisions and review state.
**Done when:** markups carried through 5 revisions keep their full history.

### SB-1404 · M · Batch ingest
Ingest a revision for many sheets at once, queued across workers.
**Done when:** ingesting 1,000 sheets runs on all cores and reports progress.

### SB-1405 · M · Re-anchor endpoint budget
Time the HTTP re-anchor request for the 100,000-element pair end to end.
**Done when:** B11 ≤ 1,500 ms is measured by the bench.

### SB-1406 · M · API schema and validation
Document request/response shapes and validate all inputs at the boundary.
**Done when:** malformed requests get 400 with a reason, covered by tests.

### SB-1407 · M · Server-sent progress
Stream progress of long ingests to the browser.
**Done when:** the viewer shows live progress for a batch ingest.

### SB-1408 · S · Health and metrics
A health endpoint and counters for requests, pairs processed and errors.
**Done when:** `/api/health` and `/api/metrics` respond with the counters.

### SB-1409 · M · Export
Export markups for a sheet set with their current positions as CSV and SBM1.
**Done when:** exports round-trip into the markup store.

### SB-1410 · M · Concurrency safety
Two ingests of the same sheet cannot interleave; the second waits or is rejected.
**Done when:** a test with concurrent ingests shows consistent stored results.

### SB-1411 · M · Storage compaction
Compact old revisions while keeping markup history.
**Done when:** a compacted store returns identical histories and is at least 40% smaller.

### SB-1412 · S · Server tests
Integration tests for every endpoint.
**Done when:** all endpoints are covered and pass.

## M15 · Review workflow

### SB-1501 · L · Review queue
A queue of orphans and low-confidence markups per sheet set, ordered by priority.
**Done when:** the queue lists every orphan and low-confidence result of an ingest.

### SB-1502 · M · Accept, move, or retire
Reviewers accept a placement, drag a markup to the right place, or retire it.
**Done when:** each action updates the store and the history.

### SB-1503 · M · Suggested homes
Show the engine's best guesses for an orphan (SB-904) and let the reviewer pick one.
**Done when:** picking a suggestion re-anchors the markup to that element.

### SB-1504 · M · Bulk review
Accept all high-confidence results on a sheet in one action, with undo.
**Done when:** bulk accept and undo restore the exact prior state.

### SB-1505 · M · Review statistics
Track how often reviewers override the engine, by case.
**Done when:** a statistics page shows override rates per case.

### SB-1506 · M · Feedback export
Export reviewer corrections as labelled cases for the regression corpora.
**Done when:** exported corrections load into SB-910's corpus format.

### SB-1507 · S · Keyboard review
Move through the queue and act with the keyboard only.
**Done when:** a Playwright test reviews ten items without the mouse.

### SB-1508 · M · Revision timeline
Show a markup's position across every revision of its sheet.
**Done when:** the timeline renders for a markup carried through 19 revisions.

### SB-1509 · M · Sheet set dashboard
Per-set summary: sheets, revisions, markups, orphans and accuracy of the last run.
**Done when:** the dashboard loads for the medium set in under one second.

### SB-1510 · L · Review end-to-end test
A Playwright flow: ingest a revision, review its orphans, export the results.
**Done when:** the flow passes headless against the dev set.
