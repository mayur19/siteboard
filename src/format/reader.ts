// Reader for SBS1 sheets and SBM1 markup files (docs/SPEC.md §2, §3).
// Strict: anything the spec does not allow is a FormatError with a line number.

import {
  FormatError,
  type Element,
  type Markup,
  type MarkupSet,
  type Primitive,
  type Sheet,
  type SymbolDef,
} from './types.js';

class Lines {
  private pos = 0;
  lineNo = 0;
  constructor(private readonly text: string) {}

  next(): string | null {
    while (this.pos < this.text.length) {
      let end = this.text.indexOf('\n', this.pos);
      if (end < 0) end = this.text.length;
      const line = this.text.slice(this.pos, end);
      this.pos = end + 1;
      this.lineNo++;
      if (line.length === 0 || line.charCodeAt(0) === 35 /* # */) continue;
      return line;
    }
    return null;
  }
}

function num(tok: string | undefined, line: number, what: string): number {
  if (tok === undefined || tok === '') throw new FormatError(line, `missing ${what}`);
  const v = Number(tok);
  if (!Number.isFinite(v)) throw new FormatError(line, `bad number for ${what}: ${tok}`);
  return v;
}

function int(tok: string | undefined, line: number, what: string): number {
  const v = num(tok, line, what);
  if (!Number.isInteger(v) || v < 0) throw new FormatError(line, `bad count for ${what}: ${tok}`);
  return v;
}

export function unescapeText(s: string): string {
  return s.replace(/\\(\\|n)/g, (_, c: string) => (c === 'n' ? '\n' : '\\'));
}

/** Everything after the first `n` space-separated fields. */
function rest(line: string, n: number): string {
  let p = 0;
  for (let i = 0; i < n; i++) {
    p = line.indexOf(' ', p);
    if (p < 0) return '';
    p++;
  }
  return line.slice(p);
}

function parseElement(line: string, ln: number, inSymbol: boolean): Element {
  const t = line.split(' ');
  const kind = t[0];
  const handle = t[1] ?? '';
  const layer = t[2] ?? '';
  if (handle === '' || layer === '') throw new FormatError(ln, 'missing handle or layer');
  if (inSymbol !== (handle === '-')) {
    throw new FormatError(ln, inSymbol ? 'symbol primitives use handle -' : 'handle - is only allowed inside a symbol');
  }
  switch (kind) {
    case 'L':
      if (t.length !== 7) throw new FormatError(ln, 'L takes 6 fields');
      return { kind, handle, layer, x1: num(t[3], ln, 'x1'), y1: num(t[4], ln, 'y1'), x2: num(t[5], ln, 'x2'), y2: num(t[6], ln, 'y2') };
    case 'P': {
      const closedTok = t[3];
      if (closedTok !== '0' && closedTok !== '1') throw new FormatError(ln, 'P closed flag must be 0 or 1');
      const n = int(t[4], ln, 'point count');
      if (n < 2) throw new FormatError(ln, 'P needs at least 2 points');
      if (t.length !== 5 + 2 * n) throw new FormatError(ln, `P expects ${n} points`);
      const pts: number[] = new Array(2 * n);
      for (let i = 0; i < 2 * n; i++) pts[i] = num(t[5 + i], ln, 'coordinate');
      return { kind, handle, layer, closed: closedTok === '1', pts };
    }
    case 'C': {
      if (t.length !== 6) throw new FormatError(ln, 'C takes 5 fields');
      const r = num(t[5], ln, 'r');
      if (r <= 0) throw new FormatError(ln, 'C radius must be positive');
      return { kind, handle, layer, cx: num(t[3], ln, 'cx'), cy: num(t[4], ln, 'cy'), r };
    }
    case 'T': {
      if (inSymbol) throw new FormatError(ln, 'text is not allowed inside a symbol');
      if (t.length < 8) throw new FormatError(ln, 'T takes at least 7 fields');
      const size = num(t[5], ln, 'size');
      if (size <= 0) throw new FormatError(ln, 'T size must be positive');
      return { kind, handle, layer, x: num(t[3], ln, 'x'), y: num(t[4], ln, 'y'), size, rot: num(t[6], ln, 'rot'), text: unescapeText(rest(line, 7)) };
    }
    case 'I': {
      if (inSymbol) throw new FormatError(ln, 'inserts are not allowed inside a symbol');
      if (t.length !== 9) throw new FormatError(ln, 'I takes 8 fields');
      const scale = num(t[7], ln, 'scale');
      if (scale <= 0) throw new FormatError(ln, 'I scale must be positive');
      const tagTok = t[8] as string;
      return { kind, handle, layer, sym: t[3] as string, x: num(t[4], ln, 'x'), y: num(t[5], ln, 'y'), rot: num(t[6], ln, 'rot'), scale, tag: tagTok === '-' ? '' : tagTok };
    }
    default:
      throw new FormatError(ln, `unknown record ${kind}`);
  }
}

export function parseSheet(text: string): Sheet {
  const lines = new Lines(text);
  const header = lines.next();
  if (header === null) throw new FormatError(1, 'empty file');
  const h = header.split(' ');
  if (h[0] !== 'SBS1' || h.length !== 5) throw new FormatError(lines.lineNo, 'expected header SBS1 <id> <rev> <width> <height>');
  const id = h[1] as string;
  const rev = int(h[2], lines.lineNo, 'rev');
  const width = num(h[3], lines.lineNo, 'width');
  const height = num(h[4], lines.lineNo, 'height');

  const symbols: SymbolDef[] = [];
  const symNames = new Set<string>();
  const elements: Element[] = [];
  const handles = new Set<string>();
  let ended = false;
  for (let line = lines.next(); line !== null; line = lines.next()) {
    const ln = lines.lineNo;
    if (ended) throw new FormatError(ln, 'content after END');
    if (line.startsWith('D ')) {
      if (elements.length > 0) throw new FormatError(ln, 'symbol definitions must come before elements');
      const d = line.split(' ');
      const name = d[1] ?? '';
      if (name === '' || d.length !== 3) throw new FormatError(ln, 'expected D <name> <count>');
      if (symNames.has(name)) throw new FormatError(ln, `duplicate symbol ${name}`);
      const count = int(d[2], ln, 'primitive count');
      const prims: Primitive[] = [];
      for (let i = 0; i < count; i++) {
        const pl = lines.next();
        if (pl === null) throw new FormatError(lines.lineNo, `symbol ${name} is truncated`);
        prims.push(parseElement(pl, lines.lineNo, true) as Primitive);
      }
      symNames.add(name);
      symbols.push({ name, prims });
      continue;
    }
    if (line.startsWith('END')) {
      const e = line.split(' ');
      const count = int(e[1], ln, 'END count');
      if (count !== elements.length) throw new FormatError(ln, `END says ${count} elements, found ${elements.length}`);
      ended = true;
      continue;
    }
    const el = parseElement(line, ln, false);
    if (handles.has(el.handle)) throw new FormatError(ln, `duplicate handle ${el.handle}`);
    if (el.kind === 'I' && !symNames.has(el.sym)) throw new FormatError(ln, `unknown symbol ${el.sym}`);
    handles.add(el.handle);
    elements.push(el);
  }
  if (!ended) throw new FormatError(lines.lineNo, 'missing END record (file truncated?)');
  return { id, rev, width, height, symbols, elements };
}

export function parseMarkups(text: string): MarkupSet {
  const lines = new Lines(text);
  const header = lines.next();
  if (header === null) throw new FormatError(1, 'empty file');
  const h = header.split(' ');
  if (h[0] !== 'SBM1' || h.length !== 4) throw new FormatError(lines.lineNo, 'expected header SBM1 <sheet> <rev> <count>');
  const sheetId = h[1] as string;
  const rev = int(h[2], lines.lineNo, 'rev');
  const count = int(h[3], lines.lineNo, 'count');
  const markups: Markup[] = [];
  const ids = new Set<string>();
  let ended = false;
  for (let line = lines.next(); line !== null; line = lines.next()) {
    const ln = lines.lineNo;
    if (ended) throw new FormatError(ln, 'content after END');
    if (line === 'END') {
      ended = true;
      continue;
    }
    const t = line.split(' ');
    if (t[0] !== 'M' || t.length < 5) throw new FormatError(ln, 'expected M <id> <handle> <u> <v> [note]');
    const id = t[1] as string;
    if (ids.has(id)) throw new FormatError(ln, `duplicate markup ${id}`);
    ids.add(id);
    markups.push({ id, handle: t[2] as string, u: num(t[3], ln, 'u'), v: num(t[4], ln, 'v'), note: unescapeText(rest(line, 5)) });
  }
  if (!ended) throw new FormatError(lines.lineNo, 'missing END record');
  if (markups.length !== count) throw new FormatError(lines.lineNo, `header says ${count} markups, found ${markups.length}`);
  return { sheetId, rev, markups };
}
