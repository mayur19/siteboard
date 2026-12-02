// Geometry used by the format, the generator, the scorer and the baseline.
// A similarity transform maps (x, y) to (a*x - b*y + tx, b*x + a*y + ty):
// rotation plus uniform scale plus translation.

import type { Element, Markup, Vec } from './format/types.js';

export interface Sim {
  readonly a: number;
  readonly b: number;
  readonly tx: number;
  readonly ty: number;
}

export const IDENTITY: Sim = { a: 1, b: 0, tx: 0, ty: 0 };

export function translation(dx: number, dy: number): Sim {
  return { a: 1, b: 0, tx: dx, ty: dy };
}

/** Rotate by `deg` and scale by `k` about point (cx, cy), then translate. */
export function simAbout(cx: number, cy: number, deg: number, k: number, dx = 0, dy = 0): Sim {
  const rad = (deg * Math.PI) / 180;
  const a = k * Math.cos(rad);
  const b = k * Math.sin(rad);
  return { a, b, tx: cx - (a * cx - b * cy) + dx, ty: cy - (b * cx + a * cy) + dy };
}

export function apply(s: Sim, p: Vec): Vec {
  return { x: s.a * p.x - s.b * p.y + s.tx, y: s.b * p.x + s.a * p.y + s.ty };
}

/** compose(outer, inner) applies inner first. */
export function compose(outer: Sim, inner: Sim): Sim {
  return {
    a: outer.a * inner.a - outer.b * inner.b,
    b: outer.b * inner.a + outer.a * inner.b,
    tx: outer.a * inner.tx - outer.b * inner.ty + outer.tx,
    ty: outer.b * inner.tx + outer.a * inner.ty + outer.ty,
  };
}

export function simAngleDeg(s: Sim): number {
  return (Math.atan2(s.b, s.a) * 180) / Math.PI;
}

export function simScale(s: Sim): number {
  return Math.hypot(s.a, s.b);
}

export function dist(p: Vec, q: Vec): number {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function unitNormal(dx: number, dy: number): Vec {
  const len = Math.hypot(dx, dy) || 1;
  return { x: -dy / len, y: dx / len };
}

function rotateLocal(u: number, v: number, deg: number, k: number): Vec {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: k * (u * c - v * s), y: k * (u * s + v * c) };
}

/** Point on segment p0->p1 at fraction u, pushed v mm along the left normal. */
export function linePoint(x1: number, y1: number, x2: number, y2: number, u: number, v: number): Vec {
  const n = unitNormal(x2 - x1, y2 - y1);
  return { x: x1 + u * (x2 - x1) + v * n.x, y: y1 + u * (y2 - y1) + v * n.y };
}

function polyPoint(pts: readonly number[], closed: boolean, u: number, v: number): Vec {
  const n = pts.length / 2;
  const segs = closed ? n : n - 1;
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const l = Math.hypot(pts[2 * j]! - pts[2 * i]!, pts[2 * j + 1]! - pts[2 * i + 1]!);
    lens.push(l);
    total += l;
  }
  let target = Math.min(Math.max(u, 0), 1) * total;
  for (let i = 0; i < segs; i++) {
    const l = lens[i]!;
    if (target <= l || i === segs - 1) {
      const j = (i + 1) % n;
      const f = l === 0 ? 0 : Math.min(target / l, 1);
      return linePoint(pts[2 * i]!, pts[2 * i + 1]!, pts[2 * j]!, pts[2 * j + 1]!, f, v);
    }
    target -= l;
  }
  return { x: pts[0]!, y: pts[1]! };
}

/**
 * World position of a markup anchored on an element (docs/SPEC.md §3.2).
 * L: u = fraction along the line, v = offset along the left normal.
 * P: u = fraction of total length, v = normal offset of that segment.
 * C: u = angle in radians, v = offset outside the circle.
 * T and I: (u, v) in the element's local frame (I also scaled).
 */
export function anchorPoint(el: Element, m: Pick<Markup, 'u' | 'v'>): Vec {
  switch (el.kind) {
    case 'L':
      return linePoint(el.x1, el.y1, el.x2, el.y2, m.u, m.v);
    case 'P':
      return polyPoint(el.pts, el.closed, m.u, m.v);
    case 'C':
      return { x: el.cx + (el.r + m.v) * Math.cos(m.u), y: el.cy + (el.r + m.v) * Math.sin(m.u) };
    case 'T': {
      const d = rotateLocal(m.u, m.v, el.rot, 1);
      return { x: el.x + d.x, y: el.y + d.y };
    }
    case 'I': {
      const d = rotateLocal(m.u, m.v, el.rot, el.scale);
      return { x: el.x + d.x, y: el.y + d.y };
    }
  }
}

/** Reference point used as the pivot for rotations and rescales. */
export function centroid(el: Element): Vec {
  switch (el.kind) {
    case 'L':
      return { x: (el.x1 + el.x2) / 2, y: (el.y1 + el.y2) / 2 };
    case 'P': {
      let sx = 0;
      let sy = 0;
      const n = el.pts.length / 2;
      for (let i = 0; i < n; i++) {
        sx += el.pts[2 * i]!;
        sy += el.pts[2 * i + 1]!;
      }
      return { x: sx / n, y: sy / n };
    }
    case 'C':
      return { x: el.cx, y: el.cy };
    case 'T':
    case 'I':
      return { x: el.x, y: el.y };
  }
}

/** The element after a similarity transform; a new object, input untouched. */
export function transformElement<E extends Element>(el: E, s: Sim): E {
  const k = simScale(s);
  const deg = simAngleDeg(s);
  switch (el.kind) {
    case 'L': {
      const p = apply(s, { x: el.x1, y: el.y1 });
      const q = apply(s, { x: el.x2, y: el.y2 });
      return { ...el, x1: p.x, y1: p.y, x2: q.x, y2: q.y };
    }
    case 'P': {
      const pts: number[] = new Array(el.pts.length);
      for (let i = 0; i < el.pts.length; i += 2) {
        const p = apply(s, { x: el.pts[i]!, y: el.pts[i + 1]! });
        pts[i] = p.x;
        pts[i + 1] = p.y;
      }
      return { ...el, pts };
    }
    case 'C': {
      const c = apply(s, { x: el.cx, y: el.cy });
      return { ...el, cx: c.x, cy: c.y, r: el.r * k };
    }
    case 'T': {
      const p = apply(s, { x: el.x, y: el.y });
      return { ...el, x: p.x, y: p.y, rot: normDeg(el.rot + deg), size: el.size * k };
    }
    case 'I': {
      const p = apply(s, { x: el.x, y: el.y });
      return { ...el, x: p.x, y: p.y, rot: normDeg(el.rot + deg), scale: el.scale * k };
    }
  }
  return el;
}

export function normDeg(d: number): number {
  const r = d % 360;
  return r < 0 ? r + 360 : r;
}

/** Projection of p onto the infinite line through a and b. */
export function projectOntoLine(p: Vec, a: Vec, b: Vec): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  return { x: a.x + t * dx, y: a.y + t * dy };
}
