// The identity baseline: every markup stays at the same sheet coordinates
// and nothing is ever flagged orphan. It exists to show what the scorer
// gives for "do nothing" and to keep the runners honest.

import { parseMarkups, parseSheet } from '../format/reader.js';
import type { Element } from '../format/types.js';
import { anchorPoint } from '../geometry.js';
import type { Result } from '../score/types.js';
import type { ReanchorEngine } from './engine.js';

export const baselineEngine: ReanchorEngine = {
  name: 'baseline',
  reanchor(oldText: string, newText: string, markupsText: string): Result[] {
    const old = parseSheet(oldText);
    parseSheet(newText);
    const set = parseMarkups(markupsText);
    const byHandle = new Map<string, Element>();
    for (const e of old.elements) byHandle.set(e.handle, e);
    return set.markups.map((m) => {
      const el = byHandle.get(m.handle);
      if (el === undefined) return { id: m.id, orphan: true };
      const p = anchorPoint(el, m);
      return { id: m.id, orphan: false, x: p.x, y: p.y };
    });
  },
};
