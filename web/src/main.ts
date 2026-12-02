// Viewer shell: loads a revision pair from the local server, draws the old
// and new sheets on a canvas with pan and zoom, and shows where markups
// landed. It redraws every element on every frame; the tiled, level-of-detail
// renderer that the frame budgets need is SB-1301 onwards.

import { parseMarkups, parseSheet } from '../../src/format/reader.js';
import type { Element, Markup, Sheet, SymbolDef } from '../../src/format/types.js';
import { anchorPoint } from '../../src/geometry.js';

interface Truth { id: string; case: string; orphan: boolean; x?: number; y?: number }
interface Result { id: string; orphan: boolean; x?: number; y?: number }
interface PairBody {
  old: string;
  new: string;
  markups: string;
  truths: Truth[];
  results: Result[] | null;
  blockedBy: string | null;
  engine: string;
}

interface ViewState {
  old: Sheet | null;
  next: Sheet | null;
  markups: readonly Markup[];
  truths: ReadonlyMap<string, Truth>;
  results: ReadonlyMap<string, Result>;
  zoom: number;
  panX: number;
  panY: number;
}

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`missing #${id}`);
  return el as T;
};

const canvas = $<HTMLCanvasElement>('view');
const ctx = canvas.getContext('2d')!;
let view: ViewState = { old: null, next: null, markups: [], truths: new Map(), results: new Map(), zoom: 1, panX: 20, panY: 20 };

function setStatus(text: string): void {
  $('status').textContent = text;
}

function drawElement(el: Element, symbols: ReadonlyMap<string, SymbolDef>): void {
  switch (el.kind) {
    case 'L':
      ctx.moveTo(el.x1, el.y1);
      ctx.lineTo(el.x2, el.y2);
      return;
    case 'P':
      ctx.moveTo(el.pts[0]!, el.pts[1]!);
      for (let i = 2; i < el.pts.length; i += 2) ctx.lineTo(el.pts[i]!, el.pts[i + 1]!);
      if (el.closed) ctx.lineTo(el.pts[0]!, el.pts[1]!);
      return;
    case 'C':
      ctx.moveTo(el.cx + el.r, el.cy);
      ctx.arc(el.cx, el.cy, el.r, 0, Math.PI * 2);
      return;
    case 'T':
      ctx.rect(el.x, el.y, el.size * el.text.length * 0.6, el.size);
      return;
    case 'I': {
      const def = symbols.get(el.sym);
      if (def === undefined) return;
      const rad = (el.rot * Math.PI) / 180;
      const c = Math.cos(rad) * el.scale;
      const s = Math.sin(rad) * el.scale;
      const tx = (x: number, y: number): [number, number] => [el.x + c * x - s * y, el.y + s * x + c * y];
      for (const p of def.prims) {
        if (p.kind === 'L') {
          ctx.moveTo(...tx(p.x1, p.y1));
          ctx.lineTo(...tx(p.x2, p.y2));
        } else if (p.kind === 'C') {
          const [x, y] = tx(p.cx, p.cy);
          ctx.moveTo(x + p.r * el.scale, y);
          ctx.arc(x, y, p.r * el.scale, 0, Math.PI * 2);
        } else {
          ctx.moveTo(...tx(p.pts[0]!, p.pts[1]!));
          for (let i = 2; i < p.pts.length; i += 2) ctx.lineTo(...tx(p.pts[i]!, p.pts[i + 1]!));
          if (p.closed) ctx.lineTo(...tx(p.pts[0]!, p.pts[1]!));
        }
      }
    }
  }
}

function drawSheet(sheet: Sheet, color: string): void {
  const symbols = new Map(sheet.symbols.map((s) => [s.name, s]));
  ctx.beginPath();
  for (const el of sheet.elements) drawElement(el, symbols);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 / view.zoom;
  ctx.stroke();
}

function dot(x: number, y: number, r: number, fill: string | null, stroke: string | null): void {
  ctx.beginPath();
  ctx.arc(x, y, r / view.zoom, 0, Math.PI * 2);
  if (fill !== null) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke !== null) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5 / view.zoom;
    ctx.stroke();
  }
}

function render(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Sheet y points up; the canvas y points down.
  ctx.setTransform(view.zoom * dpr, 0, 0, -view.zoom * dpr, view.panX * dpr, canvas.height - view.panY * dpr);
  const show = (id: string): boolean => $<HTMLInputElement>(id).checked;
  if (view.old !== null && show('showOld')) drawSheet(view.old, '#b8bec6');
  if (view.next !== null && show('showNew')) drawSheet(view.next, '#2f6fb3');
  for (const m of view.markups) {
    const r = view.results.get(m.id);
    if (r !== undefined && !r.orphan && r.x !== undefined && r.y !== undefined) dot(r.x, r.y, 3, '#d93025', null);
    const t = view.truths.get(m.id);
    if (show('showTruth') && t !== undefined && !t.orphan && t.x !== undefined && t.y !== undefined) dot(t.x, t.y, 5, null, '#188038');
  }
}

function listMarkups(): void {
  const ol = $('markups');
  ol.replaceChildren();
  for (const m of view.markups) {
    const li = document.createElement('li');
    const t = view.truths.get(m.id);
    const r = view.results.get(m.id);
    li.textContent = `${m.id} · ${t?.case ?? '?'} · ${m.note}`;
    if (t?.orphan === true) li.classList.add('orphan');
    const hit = t !== undefined && r !== undefined && (t.orphan ? r.orphan : !r.orphan && Math.hypot((r.x ?? 0) - (t.x ?? 0), (r.y ?? 0) - (t.y ?? 0)) <= 1);
    if (!hit) li.classList.add('miss');
    li.addEventListener('click', () => focusMarkup(m));
    ol.append(li);
  }
}

function focusMarkup(m: Markup): void {
  if (view.old === null) return;
  const el = view.old.elements.find((e) => e.handle === m.handle);
  if (el === undefined) return;
  const p = anchorPoint(el, m);
  const zoom = 8;
  view = { ...view, zoom, panX: canvas.clientWidth / 2 - p.x * zoom, panY: canvas.clientHeight / 2 - p.y * zoom };
  render();
}

async function load(): Promise<void> {
  const q = new URLSearchParams({
    scale: $<HTMLSelectElement>('scale').value,
    sheet: $<HTMLInputElement>('sheet').value,
    rev: $<HTMLInputElement>('rev').value,
    engine: $<HTMLSelectElement>('engine').value,
  });
  setStatus('loading…');
  try {
    const res = await fetch(`/api/pair?${q}`);
    const body = (await res.json()) as PairBody | { error: string };
    if ('error' in body) throw new Error(body.error);
    const old = parseSheet(body.old);
    const next = parseSheet(body.new);
    const { markups } = parseMarkups(body.markups);
    view = {
      ...view,
      old,
      next,
      markups,
      truths: new Map(body.truths.map((t) => [t.id, t])),
      results: new Map((body.results ?? []).map((r) => [r.id, r])),
      zoom: Math.min(canvas.clientWidth / old.width, canvas.clientHeight / old.height) * 0.9,
    };
    setStatus(`${old.id} r${old.rev}→r${next.rev} · ${old.elements.length} → ${next.elements.length} elements · ${body.blockedBy === null ? body.engine : `${body.engine} blocked by ${body.blockedBy}`}`);
    listMarkups();
    render();
  } catch (e) {
    setStatus(`failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function wire(): void {
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('mousedown', (e) => (drag = { x: e.clientX, y: e.clientY }));
  window.addEventListener('mouseup', () => (drag = null));
  window.addEventListener('mousemove', (e) => {
    if (drag === null) return;
    view = { ...view, panX: view.panX + e.clientX - drag.x, panY: view.panY - (e.clientY - drag.y) };
    drag = { x: e.clientX, y: e.clientY };
    render();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = rect.bottom - e.clientY;
    view = { ...view, zoom: view.zoom * f, panX: mx - (mx - view.panX) * f, panY: my - (my - view.panY) * f };
    render();
  }, { passive: false });
  for (const id of ['showOld', 'showNew', 'showTruth']) $(id).addEventListener('change', render);
  $('load').addEventListener('click', () => void load());
  window.addEventListener('resize', render);
}

async function init(): Promise<void> {
  wire();
  const scales = (await (await fetch('/api/scales')).json()) as Record<string, { sheets: number }>;
  const sel = $<HTMLSelectElement>('scale');
  for (const name of Object.keys(scales)) sel.append(new Option(name, name, name === 'dev', name === 'dev'));
  await load();
}

void init();
