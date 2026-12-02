// One revision step: pick about 4% of elements and change each in exactly
// one way, add a few new elements, and sometimes re-plot the whole sheet.
// Every change is recorded so ground truth can be computed (pair.ts).

import type { Element, LineEl, Vec } from '../format/types.js';
import { centroid, compose, simAbout, transformElement, translation, type Sim } from '../geometry.js';
import { Rng, rngFor } from './rng.js';
import type { GenConfig } from './scales.js';
import type { GEl, Grid, SheetState } from './sheet.js';
import { lookalike } from './symbols.js';

export type Change =
  | { readonly case: 'moved' | 'rotated' | 'rescaled' | 'repeated'; readonly sim: Sim }
  | { readonly case: 'split'; readonly t0: number; readonly offset: Vec }
  | { readonly case: 'merged'; readonly a: Vec; readonly b: Vec }
  | { readonly case: 'deleted' | 'replaced' };

export interface Step {
  readonly next: SheetState;
  /** Keyed by uid in the old revision. Missing means unchanged. */
  readonly changes: ReadonlyMap<number, Change>;
  readonly replot: Sim | null;
}

const OPS = ['moved', 'rotated', 'rescaled', 'split', 'merged', 'deleted', 'replaced', 'repeated'] as const;
type Op = (typeof OPS)[number];
const OP_WEIGHTS: readonly number[] = [25, 12, 12, 10, 8, 12, 11, 10];

class Stepper {
  readonly els: Map<number, GEl>;
  readonly grids: Map<number, Grid>;
  readonly changes = new Map<number, Change>();
  readonly uids: number[];
  nextUid: number;
  nextTag: number;

  constructor(readonly rng: Rng, readonly prev: SheetState) {
    this.els = new Map(prev.els);
    this.grids = new Map(prev.grids);
    this.uids = [...prev.els.keys()];
    this.nextUid = prev.nextUid;
    this.nextTag = prev.nextTag;
  }

  add(el: Element, role: GEl['role']): void {
    const uid = this.nextUid++;
    this.els.set(uid, { uid, el, role });
  }

  /** A random untouched element passing `ok`, or undefined after 30 tries. */
  sample(ok: (g: GEl) => boolean): GEl | undefined {
    for (let i = 0; i < 30; i++) {
      const g = this.prev.els.get(this.rng.pick(this.uids));
      if (g !== undefined && !this.changes.has(g.uid) && ok(g)) return g;
    }
    return undefined;
  }
}

const plain = (g: GEl): boolean => g.grid === undefined && g.mergeWith === undefined && g.mergeSecond !== true;

function lineLength(el: LineEl): number {
  return Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
}

function similarityOp(s: Stepper, op: 'moved' | 'rotated' | 'rescaled'): void {
  const g = s.sample(plain);
  if (g === undefined) return;
  const r = s.rng;
  const c = centroid(g.el);
  let sim: Sim;
  if (op === 'moved') {
    const ang = r.range(0, 2 * Math.PI);
    const d = r.range(2, 80);
    sim = translation(d * Math.cos(ang), d * Math.sin(ang));
  } else if (op === 'rotated') {
    const deg = r.chance(0.5) ? r.pick([90, 180, 270]) : r.range(5, 355);
    sim = simAbout(c.x, c.y, deg, 1);
  } else {
    const k = r.chance(0.5) ? r.range(0.5, 0.8) : r.range(1.25, 2);
    sim = simAbout(c.x, c.y, 0, k);
  }
  s.els.set(g.uid, { ...g, el: transformElement(g.el, sim) });
  s.changes.set(g.uid, { case: op, sim });
}

function splitOp(s: Stepper): void {
  const g = s.sample((x) => plain(x) && x.role === 'wall' && x.el.kind === 'L' && lineLength(x.el) > 20);
  if (g === undefined || g.el.kind !== 'L') return;
  const el = g.el;
  const r = s.rng;
  const t0 = r.range(0.3, 0.7);
  const len = lineLength(el);
  const nx = -(el.y2 - el.y1) / len;
  const ny = (el.x2 - el.x1) / len;
  const j = r.range(2, 30) * r.sign();
  const offset = { x: nx * j, y: ny * j };
  const mx = el.x1 + t0 * (el.x2 - el.x1);
  const my = el.y1 + t0 * (el.y2 - el.y1);
  s.els.delete(g.uid);
  s.add({ ...el, x2: mx, y2: my }, 'wall');
  s.add({ ...el, x1: mx + offset.x, y1: my + offset.y, x2: el.x2 + offset.x, y2: el.y2 + offset.y }, 'wall');
  s.changes.set(g.uid, { case: 'split', t0, offset });
}

function mergeOp(s: Stepper): void {
  const g = s.sample((x) => x.mergeWith !== undefined && !s.changes.has(x.mergeWith));
  if (g === undefined || g.mergeWith === undefined) return;
  const second = s.prev.els.get(g.mergeWith);
  if (second === undefined || g.el.kind !== 'L' || second.el.kind !== 'L') return;
  const a = { x: g.el.x1, y: g.el.y1 };
  const dirX = g.el.x2 - g.el.x1;
  const dirY = g.el.y2 - g.el.y1;
  const l2 = dirX * dirX + dirY * dirY;
  const t = ((second.el.x2 - a.x) * dirX + (second.el.y2 - a.y) * dirY) / l2;
  const b = { x: a.x + t * dirX, y: a.y + t * dirY };
  s.els.delete(g.uid);
  s.els.delete(second.uid);
  s.add({ ...g.el, x2: b.x, y2: b.y }, 'wall');
  const change: Change = { case: 'merged', a, b };
  s.changes.set(g.uid, change);
  s.changes.set(second.uid, change);
}

function deleteOp(s: Stepper): void {
  const g = s.sample(plain);
  if (g === undefined) return;
  s.els.delete(g.uid);
  s.changes.set(g.uid, { case: 'deleted' });
}

/**
 * Remove an element and put a look-alike near it: same kind and layer, but
 * not reachable from the old one by any single move, rotation or rescale
 * (docs/SPEC.md §4.3 "replaced").
 */
function replaceOp(s: Stepper): void {
  const g = s.sample(plain);
  if (g === undefined) return;
  const r = s.rng;
  const ang = r.range(0, 2 * Math.PI);
  const d = r.range(3, 15);
  const shift = translation(d * Math.cos(ang), d * Math.sin(ang));
  const el = g.el;
  const c = centroid(el);
  let twin: Element;
  switch (el.kind) {
    case 'L': {
      const k = r.chance(0.5) ? r.range(0.85, 0.95) : r.range(1.05, 1.15);
      twin = transformElement(el, compose(shift, simAbout(c.x, c.y, r.range(1, 4) * r.sign(), k)));
      break;
    }
    case 'P': {
      const moved = transformElement(el, shift);
      const pts = [...moved.pts];
      const i = 2 * r.int(0, pts.length / 2);
      pts[i] = pts[i]! + r.range(1, 4) * r.sign();
      twin = { ...moved, pts };
      break;
    }
    case 'C':
      twin = { ...transformElement(el, shift), r: el.r * r.range(1.1, 1.4) };
      break;
    case 'T': {
      const last = el.text.slice(-1);
      const swapped = last === '7' ? '1' : '7';
      twin = { ...transformElement(el, shift), text: el.text.slice(0, -1) + swapped };
      break;
    }
    case 'I':
      twin = { ...transformElement(el, shift), sym: lookalike(el.sym), tag: el.tag === '' ? '' : `R-${s.nextTag++}` };
      break;
  }
  s.els.delete(g.uid);
  s.add(twin, g.role);
  s.changes.set(g.uid, { case: 'replaced' });
}

/**
 * Tagged grids: two instances swap places, so geometry alone looks unchanged
 * and only the tags tell them apart. Untagged grids: the whole run shifts by
 * a fraction of the pitch.
 */
function repeatOp(s: Stepper): void {
  const grids = [...s.grids.values()].filter((g) => g.uids.length >= 3 && g.uids.every((u) => !s.changes.has(u) && s.els.has(u)));
  if (grids.length === 0) return;
  const r = s.rng;
  const grid = r.pick(grids);
  if (grid.tagged) {
    const i = r.int(0, grid.uids.length);
    let j = r.int(0, grid.uids.length - 1);
    if (j >= i) j++;
    const gi = s.els.get(grid.uids[i]!)!;
    const gj = s.els.get(grid.uids[j]!)!;
    const pi = centroid(gi.el);
    const pj = centroid(gj.el);
    const ti = translation(pj.x - pi.x, pj.y - pi.y);
    const tj = translation(pi.x - pj.x, pi.y - pj.y);
    s.els.set(gi.uid, { ...gi, el: transformElement(gi.el, ti) });
    s.els.set(gj.uid, { ...gj, el: transformElement(gj.el, tj) });
    s.changes.set(gi.uid, { case: 'repeated', sim: ti });
    s.changes.set(gj.uid, { case: 'repeated', sim: tj });
    return;
  }
  const f = r.range(0.2, 0.8) * r.sign();
  const t = translation(grid.stepX * f, grid.stepY * f);
  for (const u of grid.uids) {
    const g = s.els.get(u)!;
    s.els.set(u, { ...g, el: transformElement(g.el, t) });
    s.changes.set(u, { case: 'repeated', sim: t });
  }
}

function addNew(s: Stepper, w: number, h: number): void {
  const r = s.rng;
  const n = Math.max(1, Math.round(s.prev.els.size * 0.01));
  for (let i = 0; i < n; i++) {
    const x = r.range(20, w - 20);
    const y = r.range(20, h - 20);
    if (r.chance(0.5)) s.add({ kind: 'C', handle: '', layer: 'A-CIRC', cx: x, cy: y, r: r.range(1, 10) }, 'circle');
    else s.add({ kind: 'L', handle: '', layer: 'A-HATCH', x1: x, y1: y, x2: x + r.range(5, 30), y2: y + r.range(-5, 5) }, 'hatch');
  }
}

function replotSim(r: Rng, w: number, h: number): Sim {
  const deg = r.pick([0, 0, 0, 0, 0, 0, 90, -90]);
  const k = r.pick([1, 1, 1, 1, 0.5, 2]);
  return simAbout(w / 2, h / 2, deg, k, r.range(-100, 100), r.range(-100, 100));
}

export function stepRevision(cfg: GenConfig, prev: SheetState): Step {
  const rng = rngFor(cfg.seed, 'step', prev.index, prev.rev);
  const s = new Stepper(rng, prev);
  const ops = Math.max(4, Math.round(prev.els.size * 0.04));
  for (let i = 0; i < ops; i++) {
    const op: Op = OPS[rng.weighted(OP_WEIGHTS)]!;
    if (op === 'moved' || op === 'rotated' || op === 'rescaled') similarityOp(s, op);
    else if (op === 'split') splitOp(s);
    else if (op === 'merged') mergeOp(s);
    else if (op === 'deleted') deleteOp(s);
    else if (op === 'replaced') replaceOp(s);
    else repeatOp(s);
  }
  // Merged and split walls lose their pairing; grids lose deleted members.
  for (const [uid, g] of s.els) {
    if (g.mergeWith !== undefined && !s.els.has(g.mergeWith)) s.els.set(uid, { uid, el: g.el, role: g.role });
  }
  addNew(s, prev.width, prev.height);

  let replot: Sim | null = null;
  let grids: Map<number, Grid> = s.grids;
  if (rng.chance(0.15)) {
    replot = replotSim(rng, prev.width, prev.height);
    const rp = replot;
    for (const [uid, g] of s.els) s.els.set(uid, { ...g, el: transformElement(g.el, rp) });
    grids = new Map([...s.grids].map(([id, g]) => [id, { ...g, stepX: rp.a * g.stepX - rp.b * g.stepY, stepY: rp.b * g.stepX + rp.a * g.stepY }]));
  }
  return {
    next: { ...prev, rev: prev.rev + 1, els: s.els, grids, nextUid: s.nextUid, nextTag: s.nextTag },
    changes: s.changes,
    replot,
  };
}
