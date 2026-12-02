import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Element } from '../src/format/types.js';
import { anchorPoint, apply, compose, simAbout, transformElement, translation } from '../src/geometry.js';

const near = (a: { x: number; y: number }, b: { x: number; y: number }): void => {
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-9, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
};

// Hand-worked anchor positions.
test('line anchor: fraction along, offset to the left', () => {
  const el: Element = { kind: 'L', handle: 'a', layer: 'x', x1: 0, y1: 0, x2: 10, y2: 0 };
  near(anchorPoint(el, { u: 0.3, v: 2 }), { x: 3, y: 2 });
  near(anchorPoint(el, { u: 1, v: -1 }), { x: 10, y: -1 });
});

test('polyline anchor follows total length', () => {
  // L-shape: 10 along x then 10 up y; u = 0.75 is 5 up the second leg.
  const el: Element = { kind: 'P', handle: 'a', layer: 'x', closed: false, pts: [0, 0, 10, 0, 10, 10] };
  near(anchorPoint(el, { u: 0.75, v: 0 }), { x: 10, y: 5 });
  near(anchorPoint(el, { u: 0.75, v: 1 }), { x: 9, y: 5 });
});

test('circle, text and insert anchors', () => {
  near(anchorPoint({ kind: 'C', handle: 'a', layer: 'x', cx: 1, cy: 1, r: 2 }, { u: Math.PI / 2, v: 1 }), { x: 1, y: 4 });
  near(anchorPoint({ kind: 'T', handle: 'a', layer: 'x', x: 5, y: 5, size: 2, rot: 90, text: 'A' }, { u: 2, v: 0 }), { x: 5, y: 7 });
  near(anchorPoint({ kind: 'I', handle: 'a', layer: 'x', sym: 's', x: 0, y: 0, rot: 180, scale: 2, tag: '' }, { u: 1, v: 1 }), { x: -2, y: -2 });
});

test('similarity compose and about-point rotation', () => {
  const r = simAbout(10, 0, 90, 1);
  near(apply(r, { x: 11, y: 0 }), { x: 10, y: 1 });
  const c = compose(translation(5, 0), r);
  near(apply(c, { x: 11, y: 0 }), { x: 15, y: 1 });
});

test('transforming an insert moves its anchors like the similarity', () => {
  const el: Element = { kind: 'I', handle: 'a', layer: 'x', sym: 's', x: 3, y: 4, rot: 30, scale: 1.5, tag: 'T' };
  const s = compose(translation(7, -2), simAbout(1, 1, 75, 1.8));
  const m = { u: 2.5, v: -1.5 };
  near(anchorPoint(transformElement(el, s), m), apply(s, anchorPoint(el, m)));
  assert.equal(el.x, 3, 'input is not mutated');
});
