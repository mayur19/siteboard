// The symbol library every generated sheet carries. Symbols come in
// look-alike pairs (door-l / door-r and so on); a "replaced" change swaps an
// instance for its partner, which is close but not the same thing.

import type { Primitive, SymbolDef } from '../format/types.js';

const L = (x1: number, y1: number, x2: number, y2: number): Primitive => ({ kind: 'L', handle: '-', layer: '0', x1, y1, x2, y2 });
const C = (cx: number, cy: number, r: number): Primitive => ({ kind: 'C', handle: '-', layer: '0', cx, cy, r });
const R = (x0: number, y0: number, x1: number, y1: number): Primitive => ({
  kind: 'P',
  handle: '-',
  layer: '0',
  closed: true,
  pts: [x0, y0, x1, y0, x1, y1, x0, y1],
});

export const SYMBOLS: readonly SymbolDef[] = [
  { name: 'door-l', prims: [L(0, 0, 4, 0), L(0, 0, 0, 4), C(0, 0, 0.3)] },
  { name: 'door-r', prims: [L(0, 0, 4, 0), L(4, 0, 4, 4), C(4, 0, 0.3)] },
  { name: 'win-s', prims: [R(-2, -0.5, 2, 0.5), L(-2, 0, 2, 0)] },
  { name: 'win-d', prims: [R(-2, -0.5, 2, 0.5), L(0, -0.5, 0, 0.5)] },
  { name: 'col-sq', prims: [R(-1, -1, 1, 1), L(-1, -1, 1, 1)] },
  { name: 'col-rd', prims: [C(0, 0, 1), L(-1, -1, 1, 1)] },
  { name: 'outlet', prims: [C(0, 0, 1), L(-0.5, 0, 0.5, 0)] },
  { name: 'sensor', prims: [C(0, 0, 1), L(0, -0.5, 0, 0.5)] },
  { name: 'valve', prims: [L(-1.5, -1, 1.5, 1), L(-1.5, 1, 1.5, -1), L(-1.5, -1, -1.5, 1)] },
  { name: 'fan', prims: [L(-1.5, -1, 1.5, 1), L(-1.5, 1, 1.5, -1), L(1.5, -1, 1.5, 1)] },
  { name: 'sprinkler', prims: [C(0, 0, 0.6), C(0, 0, 0.2)] },
  { name: 'light', prims: [C(0, 0, 0.6), L(-0.6, 0, 0.6, 0)] },
];

const PARTNERS: Readonly<Record<string, string>> = {
  'door-l': 'door-r',
  'door-r': 'door-l',
  'win-s': 'win-d',
  'win-d': 'win-s',
  'col-sq': 'col-rd',
  'col-rd': 'col-sq',
  outlet: 'sensor',
  sensor: 'outlet',
  valve: 'fan',
  fan: 'valve',
  sprinkler: 'light',
  light: 'sprinkler',
};

export function lookalike(sym: string): string {
  const p = PARTNERS[sym];
  if (p === undefined) throw new Error(`no look-alike for symbol ${sym}`);
  return p;
}

export const SYMBOL_NAMES: readonly string[] = SYMBOLS.map((s) => s.name);
