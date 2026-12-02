import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseMarkups, parseSheet } from '../src/format/reader.js';
import type { LineEl, Vec } from '../src/format/types.js';
import { setPairs, sheetPairs, sheetText } from '../src/gen/pair.js';
import { DEFAULT_SEED, SCALES, setTotals } from '../src/gen/scales.js';
import { CASES, type Case } from '../src/score/types.js';

const tiny = { seed: DEFAULT_SEED, scale: SCALES.tiny! };
const dev = { seed: DEFAULT_SEED, scale: SCALES.dev! };

function digest(cfg: typeof tiny): string {
  const h = createHash('sha256');
  for (const p of setPairs(cfg)) h.update(p.oldText).update(p.newText).update(p.markupsText).update(JSON.stringify(p.truths));
  return h.digest('hex');
}

test('the tiny set is byte-for-byte pinned', () => {
  const pinned = readFileSync(new URL('../../test/fixtures/tiny.sha256', import.meta.url), 'utf8').trim();
  assert.equal(digest(tiny), pinned);
});

test('a different seed gives a different set', () => {
  assert.notEqual(digest({ ...tiny, seed: 'other' }), digest(tiny));
});

test('full scale has at least 2 million markups and 20 revisions', () => {
  const t = setTotals(SCALES.full!);
  assert.ok(t.markups >= 2_000_000);
  assert.equal(SCALES.full!.revisions, 20);
  assert.equal(SCALES.full!.sheets, 20000);
});

test('sheet 0 of a scale always has the maximum element count', () => {
  const s = parseSheet(sheetText(dev, 0, 0));
  assert.equal(s.elements.length, SCALES.dev!.maxElements);
});

test('a revision can be produced on its own and matches the walk', () => {
  const pairs = [...sheetPairs(dev, 2)];
  assert.equal(sheetText(dev, 2, 2), pairs[1]!.newText);
});

test('files parse, handles change between revisions, and markups point at old handles', () => {
  for (const p of setPairs(dev, 3)) {
    const old = parseSheet(p.oldText);
    const next = parseSheet(p.newText);
    const set = parseMarkups(p.markupsText);
    assert.equal(set.markups.length, SCALES.dev!.markupsPerPair);
    const oldHandles = new Set(old.elements.map((e) => e.handle));
    for (const m of set.markups) assert.ok(oldHandles.has(m.handle));
    // Handles are re-drawn each revision, so most do not keep their element.
    const same = old.elements.slice(0, 200).filter((e, i) => next.elements[i]?.handle === e.handle).length;
    assert.ok(same < 20, `handles look stable: ${same}`);
  }
});

test('every case shows up in the dev set', () => {
  const seen = new Set<Case>();
  let replot = 0;
  for (const p of setPairs(dev)) {
    for (const t of p.truths) {
      seen.add(t.case);
      if (t.replot) replot++;
      assert.equal(t.orphan, t.case === 'deleted' || t.case === 'replaced');
      assert.equal(t.orphan, t.x === undefined);
    }
  }
  for (const c of CASES) assert.ok(seen.has(c), `missing case ${c}`);
  assert.ok(replot > 0, 'no re-plotted pair');
});

function distToSegment(p: Vec, l: LineEl): number {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const t = Math.max(0, Math.min(1, ((p.x - l.x1) * dx + (p.y - l.y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (l.x1 + t * dx), p.y - (l.y1 + t * dy));
}

// Independent check on the truth: for markups on lines that were not
// rescaled or re-plotted, the expected point must sit |v| mm (or closer) from
// some line in the new file. This catches truth that does not follow the
// geometry the engine will actually see.
test('truth for line markups lands next to real geometry in the new revision', () => {
  let checked = 0;
  for (const p of setPairs(dev, 4)) {
    const old = parseSheet(p.oldText);
    const next = parseSheet(p.newText);
    const oldBy = new Map(old.elements.map((e) => [e.handle, e]));
    const lines = next.elements.filter((e): e is LineEl => e.kind === 'L');
    const { markups } = parseMarkups(p.markupsText);
    for (let i = 0; i < markups.length; i++) {
      const m = markups[i]!;
      const t = p.truths[i]!;
      if (t.orphan || t.replot || t.case === 'rescaled' || oldBy.get(m.handle)?.kind !== 'L') continue;
      const best = Math.min(...lines.map((l) => distToSegment({ x: t.x!, y: t.y! }, l)));
      assert.ok(best <= Math.abs(m.v) + 0.01, `${m.id} (${t.case}) is ${best.toFixed(3)} mm from any line, v=${m.v}`);
      checked++;
    }
  }
  assert.ok(checked > 50, `only ${checked} markups checked`);
});
