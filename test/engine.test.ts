import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baselineEngine } from '../src/engine/baseline.js';
import { siteboardEngine } from '../src/engine/siteboard.js';
import { sheetPairs } from '../src/gen/pair.js';
import { DEFAULT_SEED, SCALES } from '../src/gen/scales.js';
import { isNotImplemented } from '../src/notimpl.js';
import { Scorer } from '../src/score/scorer.js';

const tiny = { seed: DEFAULT_SEED, scale: SCALES.tiny! };

test('baseline gets unchanged markups right and nothing else that moved', () => {
  const s = new Scorer();
  for (const p of sheetPairs(tiny, 1)) s.add(p.truths, baselineEngine.reanchor(p.oldText, p.newText, p.markupsText));
  const r = s.report();
  assert.equal(r.byCase.moved.hits, 0);
  assert.equal(r.orphansFlagged, 0);
  assert.ok(r.byCase.unchanged.hits > 0);
  assert.equal(r.pass.all, false);
});

test('the real engine is still a stub that names its task', () => {
  const p = sheetPairs(tiny, 0).next().value!;
  assert.throws(() => siteboardEngine.reanchor(p.oldText, p.newText, p.markupsText), (e: unknown) => isNotImplemented(e) && e.task === 'SB-401');
});
