// Writer for SBS1 sheets and SBM1 markup files (docs/SPEC.md §2, §3).
// Output is deterministic: numbers are rounded to 0.001 mm and printed in
// their shortest form, so the same sheet always gives the same bytes.

import type { Element, MarkupSet, Primitive, Sheet } from './types.js';

export function fmt(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

function elementLine(e: Element | Primitive, handle: string): string {
  switch (e.kind) {
    case 'L':
      return `L ${handle} ${e.layer} ${fmt(e.x1)} ${fmt(e.y1)} ${fmt(e.x2)} ${fmt(e.y2)}`;
    case 'P': {
      const n = e.pts.length / 2;
      return `P ${handle} ${e.layer} ${e.closed ? 1 : 0} ${n} ${e.pts.map(fmt).join(' ')}`;
    }
    case 'C':
      return `C ${handle} ${e.layer} ${fmt(e.cx)} ${fmt(e.cy)} ${fmt(e.r)}`;
    case 'T':
      return `T ${handle} ${e.layer} ${fmt(e.x)} ${fmt(e.y)} ${fmt(e.size)} ${fmt(e.rot)} ${escapeText(e.text)}`;
    case 'I':
      return `I ${handle} ${e.layer} ${e.sym} ${fmt(e.x)} ${fmt(e.y)} ${fmt(e.rot)} ${fmt(e.scale)} ${e.tag === '' ? '-' : e.tag}`;
  }
}

export function writeSheet(sheet: Sheet): string {
  const out: string[] = [`SBS1 ${sheet.id} ${sheet.rev} ${fmt(sheet.width)} ${fmt(sheet.height)}`];
  for (const s of sheet.symbols) {
    out.push(`D ${s.name} ${s.prims.length}`);
    for (const p of s.prims) out.push(elementLine(p, '-'));
  }
  for (const e of sheet.elements) out.push(elementLine(e, e.handle));
  out.push(`END ${sheet.elements.length}`);
  return out.join('\n') + '\n';
}

export function writeMarkups(set: MarkupSet): string {
  const out: string[] = [`SBM1 ${set.sheetId} ${set.rev} ${set.markups.length}`];
  for (const m of set.markups) {
    out.push(`M ${m.id} ${m.handle} ${fmt(m.u)} ${fmt(m.v)} ${escapeText(m.note)}`);
  }
  out.push('END');
  return out.join('\n') + '\n';
}
