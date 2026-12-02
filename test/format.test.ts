import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkups, parseSheet } from '../src/format/reader.js';
import { FormatError, type Sheet } from '../src/format/types.js';
import { fmt, writeMarkups, writeSheet } from '../src/format/writer.js';

const sheet: Sheet = {
  id: 'S00042',
  rev: 3,
  width: 841,
  height: 594,
  symbols: [{ name: 'door-l', prims: [{ kind: 'L', handle: '-', layer: '0', x1: 0, y1: 0, x2: 4, y2: 0 }, { kind: 'C', handle: '-', layer: '0', cx: 0, cy: 0, r: 0.3 }] }],
  elements: [
    { kind: 'L', handle: 'e1', layer: 'A-WALL', x1: 10, y1: 20.5, x2: 110.125, y2: 20.5 },
    { kind: 'P', handle: 'e2', layer: 'A-FURN', closed: true, pts: [0, 0, 5, 0, 5, 5] },
    { kind: 'C', handle: 'e3', layer: 'A-CIRC', cx: 1, cy: 2, r: 3 },
    { kind: 'T', handle: 'e4', layer: 'A-ANNO', x: 5, y: 6, size: 2.5, rot: 90, text: 'ROOM 101 back\\slash' },
    { kind: 'I', handle: 'e5', layer: 'A-SYMB', sym: 'door-l', x: 50, y: 60, rot: 180, scale: 1.5, tag: 'D-1' },
    { kind: 'I', handle: 'e6', layer: 'A-SYMB', sym: 'door-l', x: 70, y: 60, rot: 0, scale: 1, tag: '' },
  ],
};

test('sheet round-trips through text unchanged', () => {
  const text = writeSheet(sheet);
  assert.deepEqual(parseSheet(text), sheet);
  assert.equal(writeSheet(parseSheet(text)), text);
});

test('numbers are rounded to 0.001 mm with no negative zero', () => {
  assert.equal(fmt(1.23456), '1.235');
  assert.equal(fmt(-0.0001), '0');
  assert.equal(fmt(100), '100');
});

test('markups round-trip', () => {
  const set = { sheetId: 'S00042', rev: 3, markups: [{ id: 'm1', handle: 'e1', u: 0.5, v: -1.25, note: 'check clearance' }, { id: 'm2', handle: 'e5', u: 1, v: 2, note: '' }] };
  assert.deepEqual(parseMarkups(writeMarkups(set)), set);
});

const bad: readonly [string, string][] = [
  ['SBS2 S1 0 10 10\nEND 0\n', 'expected header'],
  ['SBS1 S1 0 10 10\nL e1 A 0 0 1 1\n', 'missing END'],
  ['SBS1 S1 0 10 10\nL e1 A 0 0 1 1\nEND 2\n', 'END says 2'],
  ['SBS1 S1 0 10 10\nL e1 A 0 0 1 1\nL e1 A 0 0 1 1\nEND 2\n', 'duplicate handle'],
  ['SBS1 S1 0 10 10\nL e1 A 0 0 x 1\nEND 1\n', 'bad number'],
  ['SBS1 S1 0 10 10\nQ e1 A 0 0\nEND 1\n', 'unknown record'],
  ['SBS1 S1 0 10 10\nI e1 A nope 0 0 0 1 -\nEND 1\n', 'unknown symbol'],
  ['SBS1 S1 0 10 10\nC e1 A 0 0 -1\nEND 1\n', 'radius'],
  ['SBS1 S1 0 10 10\nP e1 A 1 3 0 0 1 1\nEND 1\n', 'expects 3 points'],
  ['SBS1 S1 0 10 10\nD s 2\nL - 0 0 0 1 1\n', 'truncated'],
  ['SBS1 S1 0 10 10\nEND 0\nL e1 A 0 0 1 1\n', 'after END'],
  ['SBS1 S1 0 10 10\nL - A 0 0 1 1\nEND 1\n', 'only allowed inside a symbol'],
];

for (const [text, msg] of bad) {
  test(`rejects: ${msg}`, () => {
    assert.throws(() => parseSheet(text), (e: unknown) => e instanceof FormatError && e.message.includes(msg));
  });
}

test('markup file rejects a wrong count', () => {
  assert.throws(() => parseMarkups('SBM1 S1 0 2\nM m1 e1 0 0 x\nEND\n'), /header says 2/);
});
