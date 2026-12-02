// Turns generator state into what an engine sees (two sheet files and a
// markup file) plus the ground truth only the scorer sees.

import type { Element, Markup, Sheet, Vec } from '../format/types.js';
import { writeMarkups, writeSheet } from '../format/writer.js';
import { anchorPoint, apply, linePoint, projectOntoLine } from '../geometry.js';
import type { Case, Truth } from '../score/types.js';
import type { Change, Step } from './revise.js';
import { stepRevision } from './revise.js';
import { Rng, rngFor } from './rng.js';
import type { GenConfig } from './scales.js';
import { initialState, type SheetState } from './sheet.js';
import { SYMBOLS } from './symbols.js';

export interface Serialized {
  readonly sheet: Sheet;
  readonly handleOf: ReadonlyMap<number, string>;
}

/** Handles and element order are re-drawn for every revision. */
export function serialize(cfg: GenConfig, st: SheetState): Serialized {
  const rng = rngFor(cfg.seed, 'handles', st.index, st.rev);
  const uids = [...st.els.keys()];
  const perm = rng.permutation(uids.length);
  const order = rng.permutation(uids.length);
  const handleOf = new Map<number, string>();
  const elements: Element[] = new Array(uids.length);
  for (let i = 0; i < uids.length; i++) {
    const uid = uids[i]!;
    const handle = 'e' + perm[i]!.toString(36);
    handleOf.set(uid, handle);
    elements[order[i]!] = { ...st.els.get(uid)!.el, handle };
  }
  return {
    sheet: { id: st.id, rev: st.rev, width: st.width, height: st.height, symbols: SYMBOLS, elements },
    handleOf,
  };
}

export interface Pair {
  readonly sheetId: string;
  readonly oldRev: number;
  readonly newRev: number;
  readonly oldText: string;
  readonly newText: string;
  readonly markupsText: string;
  readonly truths: readonly Truth[];
  readonly elementsOld: number;
  readonly elementsNew: number;
}

const NOTES = ['check clearance', 'confirm size', 'clash with duct', 'RFI open', 'see spec', 'verify on site', 'hold', 'fire rating?'];

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

function pickAnchor(r: Rng, el: Element, change: Change | undefined): { u: number; v: number } {
  switch (el.kind) {
    case 'L': {
      let u = r.range(0.05, 0.95);
      if (change?.case === 'split' && Math.abs(u - change.t0) < 0.03) u = change.t0 + (u < change.t0 ? -0.03 : 0.03);
      return { u: round3(u), v: round3(r.range(-3, 3)) };
    }
    case 'P':
      return { u: round3(r.range(0, 1)), v: round3(r.range(-3, 3)) };
    case 'C':
      return { u: round3(r.range(0, 2 * Math.PI)), v: round3(r.range(-2, 2)) };
    case 'T':
      return { u: round3(r.range(0, el.size * el.text.length * 0.6)), v: round3(r.range(0, el.size)) };
    case 'I':
      return { u: round3(r.range(-5, 5)), v: round3(r.range(-5, 5)) };
  }
}

/** Where the markup point ends up, before any re-plot (docs/SPEC.md §4.3). */
function expected(el: Element, m: { u: number; v: number }, change: Change | undefined): Vec | null {
  const p = anchorPoint(el, m);
  if (change === undefined) return p;
  switch (change.case) {
    case 'moved':
    case 'rotated':
    case 'rescaled':
    case 'repeated':
      return apply(change.sim, p);
    case 'split':
      return m.u < change.t0 ? p : { x: p.x + change.offset.x, y: p.y + change.offset.y };
    case 'merged': {
      if (el.kind !== 'L') return p;
      const base = linePoint(el.x1, el.y1, el.x2, el.y2, m.u, 0);
      const onMerged = projectOntoLine(base, change.a, change.b);
      const dx = change.b.x - change.a.x;
      const dy = change.b.y - change.a.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: onMerged.x - (m.v * dy) / len, y: onMerged.y + (m.v * dx) / len };
    }
    case 'deleted':
    case 'replaced':
      return null;
  }
}

/** Markups for one pair: 60% on changed elements, spread across cases. */
function markupsFor(cfg: GenConfig, old: SheetState, step: Step, handleOf: ReadonlyMap<number, string>): { markups: Markup[]; truths: Truth[] } {
  const r = rngFor(cfg.seed, 'markups', old.index, old.rev);
  const byCase = new Map<Case, number[]>();
  for (const [uid, ch] of step.changes) {
    if (!old.els.has(uid)) continue;
    const list = byCase.get(ch.case) ?? [];
    list.push(uid);
    byCase.set(ch.case, list);
  }
  const cases = [...byCase.keys()].sort();
  const unchanged = [...old.els.keys()].filter((u) => !step.changes.has(u));
  const total = cfg.scale.markupsPerPair;
  const onChanged = cases.length === 0 ? 0 : Math.round(total * 0.6);
  // Start the round-robin at a random case so that small markup counts per
  // pair (6 at full scale) still cover every case across the set.
  const start = cases.length === 0 ? 0 : r.int(0, cases.length);
  const markups: Markup[] = [];
  const truths: Truth[] = [];
  for (let k = 0; k < total; k++) {
    let uid: number;
    if (k < onChanged) {
      const c = cases[(start + k) % cases.length]!;
      uid = r.pick(byCase.get(c)!);
    } else {
      uid = r.pick(unchanged);
    }
    const g = old.els.get(uid)!;
    const change = step.changes.get(uid);
    const anchor = pickAnchor(r, g.el, change);
    const id = `m${old.index + 1}-${old.rev}-${k}`;
    markups.push({ id, handle: handleOf.get(uid)!, u: anchor.u, v: anchor.v, note: r.pick(NOTES) });
    const e = expected(g.el, anchor, change);
    const c: Case = change?.case ?? 'unchanged';
    const replot = step.replot !== null;
    if (e === null) {
      truths.push({ id, case: c, replot, orphan: true });
    } else {
      const fin = step.replot === null ? e : apply(step.replot, e);
      truths.push({ id, case: c, replot, orphan: false, x: fin.x, y: fin.y });
    }
  }
  return { markups, truths };
}

/**
 * Walks one sheet through all its revisions and yields each consecutive
 * pair. Memory stays at two revisions of one sheet.
 */
export function* sheetPairs(cfg: GenConfig, index: number): Generator<Pair> {
  let state = initialState(cfg, index);
  let ser = serialize(cfg, state);
  let text = writeSheet(ser.sheet);
  for (let rev = 0; rev < cfg.scale.revisions - 1; rev++) {
    const step = stepRevision(cfg, state);
    const nextSer = serialize(cfg, step.next);
    const nextText = writeSheet(nextSer.sheet);
    const { markups, truths } = markupsFor(cfg, state, step, ser.handleOf);
    yield {
      sheetId: state.id,
      oldRev: state.rev,
      newRev: step.next.rev,
      oldText: text,
      newText: nextText,
      markupsText: writeMarkups({ sheetId: state.id, rev: state.rev, markups }),
      truths,
      elementsOld: state.els.size,
      elementsNew: step.next.els.size,
    };
    state = step.next;
    ser = nextSer;
    text = nextText;
  }
}

/** Every pair in the set, sheet by sheet. `sheets` caps the sheet count. */
export function* setPairs(cfg: GenConfig, sheets = cfg.scale.sheets): Generator<Pair> {
  for (let i = 0; i < Math.min(sheets, cfg.scale.sheets); i++) yield* sheetPairs(cfg, i);
}

/** Text of revision `rev` of a sheet (used by the viewer and the bench). */
export function sheetText(cfg: GenConfig, index: number, rev: number): string {
  let state = initialState(cfg, index);
  for (let r = 0; r < rev; r++) state = stepRevision(cfg, state).next;
  return writeSheet(serialize(cfg, state).sheet);
}
