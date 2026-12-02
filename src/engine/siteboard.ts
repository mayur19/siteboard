// The real re-anchoring pipeline (docs/SPEC.md §6). Each stage is a stub
// that names the task replacing it; the order and the data passed between
// stages are the intended design.

import { parseMarkups, parseSheet } from '../format/reader.js';
import type { Element, Markup, Sheet } from '../format/types.js';
import type { Sim } from '../geometry.js';
import { notImplemented } from '../notimpl.js';
import type { Case, Result } from '../score/types.js';
import type { ReanchorEngine } from './engine.js';

/** Sheet-level transform from old to new (re-plot, shift, scale, rotation). */
export interface Alignment {
  readonly sim: Sim;
  readonly confidence: number;
}

/** Old element handle -> new element handles (one, several after a split, or none). */
export interface Match {
  readonly oldHandle: string;
  readonly newHandles: readonly string[];
  readonly score: number;
}

export interface Classified {
  readonly oldHandle: string;
  readonly case: Case;
  /** Transform taking points on the old element to the new one, when one exists. */
  readonly sim?: Sim;
  readonly newEls: readonly Element[];
}

export function estimateAlignment(_old: Sheet, _next: Sheet): Alignment {
  return notImplemented('SB-401', 'sheet alignment (re-plot detection)');
}

export function matchElements(_old: Sheet, _next: Sheet, _align: Alignment): Match[] {
  return notImplemented('SB-501', 'element matching');
}

export function classifyChanges(_old: Sheet, _next: Sheet, _matches: readonly Match[], _align: Alignment): Map<string, Classified> {
  return notImplemented('SB-601', 'change classification');
}

export function reanchorMarkups(_old: Sheet, _markups: readonly Markup[], _changes: ReadonlyMap<string, Classified>, _align: Alignment): Result[] {
  return notImplemented('SB-801', 'markup re-anchoring');
}

export const siteboardEngine: ReanchorEngine = {
  name: 'siteboard',
  reanchor(oldText: string, newText: string, markupsText: string): Result[] {
    const old = parseSheet(oldText);
    const next = parseSheet(newText);
    const { markups } = parseMarkups(markupsText);
    const align = estimateAlignment(old, next);
    const matches = matchElements(old, next, align);
    const changes = classifyChanges(old, next, matches, align);
    return reanchorMarkups(old, markups, changes, align);
  },
};
