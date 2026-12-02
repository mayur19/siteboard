// Revision 0 of a generated sheet: rooms, walls, hatching, furniture,
// labels and grids of repeated symbols, on a paper-sized sheet in mm.
//
// Internally every element has a stable uid. Uids are never written out:
// handles in the files are re-drawn for every revision (see pair.ts), the
// same way a CAD export gives no stable ids between issues.

import type { Element, LineEl } from '../format/types.js';
import { Rng, rngFor } from './rng.js';
import type { GenConfig } from './scales.js';
import { SYMBOL_NAMES } from './symbols.js';

export type Role = 'wall' | 'furn' | 'hatch' | 'circle' | 'text' | 'symbol';

export interface GEl {
  readonly uid: number;
  readonly el: Element;
  readonly role: Role;
  /** For the first segment of a mergeable wall pair: uid of the second. */
  readonly mergeWith?: number;
  /** True for the second segment of a mergeable pair. */
  readonly mergeSecond?: boolean;
  readonly grid?: number;
}

export interface Grid {
  readonly id: number;
  readonly uids: readonly number[];
  readonly tagged: boolean;
  /** Step between instances, as a vector in sheet mm. */
  readonly stepX: number;
  readonly stepY: number;
}

export interface SheetState {
  readonly index: number;
  readonly id: string;
  readonly rev: number;
  readonly width: number;
  readonly height: number;
  readonly els: ReadonlyMap<number, GEl>;
  readonly grids: ReadonlyMap<number, Grid>;
  readonly nextUid: number;
  readonly nextTag: number;
}

const SIZES: readonly (readonly [number, number])[] = [
  [1189, 841],
  [841, 594],
  [594, 420],
  [420, 297],
];

export function sheetId(index: number): string {
  return 'S' + String(index + 1).padStart(5, '0');
}

/** Element count for a sheet. Sheet 0 is always the largest allowed. */
export function elementTarget(cfg: GenConfig, index: number): number {
  const max = cfg.scale.maxElements;
  if (index === 0) return max;
  const rng = rngFor(cfg.seed, 'count', index);
  const n = Math.round(Math.exp(rng.normal() * 0.8) * max * 0.22);
  return Math.min(max, Math.max(Math.min(200, max), n));
}

class Builder {
  readonly els = new Map<number, GEl>();
  readonly grids = new Map<number, Grid>();
  uid = 1;
  tag = 1;
  gridId = 1;
  constructor(readonly rng: Rng, readonly w: number, readonly h: number) {}

  add(el: Element, role: Role, extra: Partial<Pick<GEl, 'mergeWith' | 'mergeSecond' | 'grid'>> = {}): number {
    const uid = this.uid++;
    this.els.set(uid, { uid, el, role, ...extra });
    return uid;
  }

  pos(margin: number): [number, number] {
    return [this.rng.range(margin, this.w - margin), this.rng.range(margin, this.h - margin)];
  }
}

function line(layer: string, x1: number, y1: number, x2: number, y2: number): LineEl {
  return { kind: 'L', handle: '', layer, x1, y1, x2, y2 };
}

function addWall(b: Builder, x1: number, y1: number, x2: number, y2: number): void {
  const r = b.rng;
  if (!r.chance(0.2)) {
    b.add(line('A-WALL', x1, y1, x2, y2), 'wall');
    return;
  }
  // A mergeable pair: two collinear-ish pieces with a small gap and a small
  // sideways jog on the second piece (docs/SPEC.md §4.3 "merged").
  const f = r.range(0.3, 0.7);
  const gap = r.range(0, 2);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const jog = r.range(1.5, 4) * r.sign();
  const mx = x1 + f * (x2 - x1);
  const my = y1 + f * (y2 - y1);
  const second = b.uid + 1;
  b.add(line('A-WALL', x1, y1, mx, my), 'wall', { mergeWith: second });
  b.add(line('A-WALL', mx + gap * ux - jog * uy, my + gap * uy + jog * ux, x2 - jog * uy, y2 + jog * ux), 'wall', { mergeSecond: true });
}

function rooms(b: Builder): void {
  const r = b.rng;
  const rows = r.int(2, 6);
  const cols = r.int(2, 7);
  const cw = r.range(25, 70);
  const ch = r.range(25, 60);
  const [x0, y0] = b.pos(40);
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < cols; j++) addWall(b, x0 + j * cw, y0 + i * ch, x0 + (j + 1) * cw, y0 + i * ch);
  }
  for (let j = 0; j <= cols; j++) {
    for (let i = 0; i < rows; i++) addWall(b, x0 + j * cw, y0 + i * ch, x0 + j * cw, y0 + (i + 1) * ch);
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      if (!r.chance(0.5)) continue;
      const text = `ROOM ${r.int(100, 999)}`;
      b.add({ kind: 'T', handle: '', layer: 'A-ANNO', x: x0 + (j + 0.3) * cw, y: y0 + (i + 0.5) * ch, size: 2.5, rot: 0, text }, 'text');
    }
  }
}

function hatch(b: Builder): void {
  const r = b.rng;
  const n = r.int(10, 80);
  const spacing = r.range(2, 4);
  const len = r.range(10, 40);
  const ang = r.pick([45, 135, 0, 90]) * (Math.PI / 180);
  const [x0, y0] = b.pos(60);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  for (let i = 0; i < n; i++) {
    const ox = x0 - dy * spacing * i;
    const oy = y0 + dx * spacing * i;
    b.add(line('A-HATCH', ox, oy, ox + dx * len, oy + dy * len), 'hatch');
  }
}

function furniture(b: Builder): void {
  const r = b.rng;
  const [x, y] = b.pos(30);
  const w = r.range(5, 30);
  const h = r.range(5, 20);
  const pts = r.chance(0.7) ? [x, y, x + w, y, x + w, y + h, x, y + h] : [x, y, x + w, y, x + w, y + h / 2, x + w / 2, y + h / 2, x + w / 2, y + h, x, y + h];
  b.add({ kind: 'P', handle: '', layer: 'A-FURN', closed: true, pts }, 'furn');
}

function circle(b: Builder): void {
  const [x, y] = b.pos(20);
  b.add({ kind: 'C', handle: '', layer: 'A-CIRC', cx: x, cy: y, r: b.rng.range(1, 10) }, 'circle');
}

function label(b: Builder): void {
  const r = b.rng;
  const [x, y] = b.pos(30);
  const words = ['NOTE', 'SEE DETAIL', 'TYP', 'RISER', 'DUCT', 'FIRE EXIT', 'STORE', 'PLANT'];
  const text = `${r.pick(words)} ${r.int(1, 99)}`;
  b.add({ kind: 'T', handle: '', layer: 'A-ANNO', x, y, size: r.pick([1.8, 2.5, 3.5]), rot: r.pick([0, 0, 0, 90]), text }, 'text');
}

function symbolGrid(b: Builder): void {
  const r = b.rng;
  const sym = r.pick(SYMBOL_NAMES);
  const count = r.int(4, 21);
  const pitch = r.range(8, 25);
  const horizontal = r.chance(0.5);
  const stepX = horizontal ? pitch : 0;
  const stepY = horizontal ? 0 : pitch;
  const tagged = r.chance(0.6);
  const [x0, y0] = b.pos(40);
  const id = b.gridId++;
  const uids: number[] = [];
  const rot = r.pick([0, 90, 180, 270]);
  for (let i = 0; i < count; i++) {
    const tag = tagged ? `${sym.slice(0, 1).toUpperCase()}-${b.tag++}` : '';
    uids.push(b.add({ kind: 'I', handle: '', layer: 'A-SYMB', sym, x: x0 + i * stepX, y: y0 + i * stepY, rot, scale: 1, tag }, 'symbol', { grid: id }));
  }
  b.grids.set(id, { id, uids, tagged, stepX, stepY });
}

function loneSymbol(b: Builder): void {
  const r = b.rng;
  const [x, y] = b.pos(20);
  const tag = r.chance(0.5) ? `X-${b.tag++}` : '';
  b.add({ kind: 'I', handle: '', layer: 'A-SYMB', sym: r.pick(SYMBOL_NAMES), x, y, rot: r.range(0, 360), scale: r.pick([1, 1, 1.5, 2]), tag }, 'symbol');
}

const CLUSTERS: readonly ((b: Builder) => void)[] = [rooms, hatch, furniture, circle, label, symbolGrid, loneSymbol];
// Rough share of elements: walls ~15%, hatch ~35%, symbols ~25%.
const WEIGHTS: readonly number[] = [0.6, 1.4, 6, 3, 6, 1.2, 4];

export function initialState(cfg: GenConfig, index: number): SheetState {
  const rng = rngFor(cfg.seed, 'sheet', index);
  const [w, h] = SIZES[rng.weighted([1, 3, 3, 2])] as readonly [number, number];
  const b = new Builder(rng, w, h);
  const target = elementTarget(cfg, index);
  // Large clusters until we are close, then single circles to land exactly.
  while (b.els.size < target - 200) CLUSTERS[rng.weighted(WEIGHTS)]!(b);
  while (b.els.size < target) circle(b);
  trimTo(b, target);
  return {
    index,
    id: sheetId(index),
    rev: 0,
    width: w,
    height: h,
    els: b.els,
    grids: b.grids,
    nextUid: b.uid,
    nextTag: b.tag,
  };
}

/** Drop the newest elements past the target, keeping pairs and grids intact. */
function trimTo(b: Builder, target: number): void {
  const uids = [...b.els.keys()].sort((a, c) => c - a);
  for (const uid of uids) {
    if (b.els.size <= target) break;
    const g = b.els.get(uid);
    if (g === undefined) continue;
    if (g.mergeSecond === true || g.mergeWith !== undefined || g.grid !== undefined) {
      removeWithPartners(b, g);
    } else {
      b.els.delete(uid);
    }
  }
  while (b.els.size < target) circle(b);
}

function removeWithPartners(b: Builder, g: GEl): void {
  if (g.grid !== undefined) {
    const grid = b.grids.get(g.grid);
    if (grid !== undefined) {
      for (const u of grid.uids) b.els.delete(u);
      b.grids.delete(g.grid);
    }
    return;
  }
  b.els.delete(g.uid);
  if (g.mergeWith !== undefined) b.els.delete(g.mergeWith);
  if (g.mergeSecond === true) {
    for (const [u, o] of b.els) if (o.mergeWith === g.uid) b.els.delete(u);
  }
}
