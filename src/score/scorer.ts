// Accuracy scorer (docs/SPEC.md §5.1). Rules:
//  - a markup whose truth is a position counts as a hit only if the engine
//    placed it (not orphan) within 1.0 mm of the truth;
//  - a markup whose truth is orphan counts as a hit only if flagged orphan;
//  - a missing result is a miss.
// The bar: >= 98% of positioned markups hit, zero missed orphans, and every
// case at or above its floor, measured on the full set.

import { CASES, type Case, type Result, type Truth } from './types.js';

export const TOLERANCE_MM = 1.0;
export const PLACED_BAR = 0.98;
export const CASE_FLOOR = 0.95;

export interface CaseStats {
  total: number;
  hits: number;
  /** Positioned truth that the engine flagged orphan. */
  falseOrphans: number;
  /** Orphan truth the engine placed somewhere. */
  missedOrphans: number;
  missing: number;
}

export interface Report {
  readonly markups: number;
  readonly positioned: number;
  readonly positionedHits: number;
  readonly placedAccuracy: number;
  readonly orphans: number;
  readonly orphansFlagged: number;
  readonly missedOrphans: number;
  readonly falseOrphans: number;
  readonly missing: number;
  readonly unknownResults: number;
  readonly errorMm: { readonly p50: number; readonly p95: number; readonly p99: number };
  readonly byCase: Readonly<Record<Case, CaseStats & { accuracy: number | null; floor: number; pass: boolean }>>;
  readonly replot: { readonly total: number; readonly hits: number; readonly accuracy: number | null };
  readonly pass: { readonly placed: boolean; readonly orphans: boolean; readonly cases: boolean; readonly all: boolean };
}

const emptyStats = (): CaseStats => ({ total: 0, hits: 0, falseOrphans: 0, missedOrphans: 0, missing: 0 });

/** Keeps a bounded reservoir of errors for percentiles over millions of markups. */
class ErrorSample {
  private readonly values: number[] = [];
  private seen = 0;
  private state = 0x9e3779b9;
  constructor(private readonly cap = 200_000) {}

  add(v: number): void {
    this.seen++;
    if (this.values.length < this.cap) {
      this.values.push(v);
      return;
    }
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    const j = this.state % this.seen;
    if (j < this.cap) this.values[j] = v;
  }

  percentile(p: number): number {
    if (this.values.length === 0) return 0;
    const sorted = [...this.values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
  }
}

export class Scorer {
  private readonly cases = new Map<Case, CaseStats>(CASES.map((c) => [c, emptyStats()]));
  private readonly errors = new ErrorSample();
  private replotTotal = 0;
  private replotHits = 0;
  private unknown = 0;

  /** Score one pair's results against its truth. */
  add(truths: readonly Truth[], results: readonly Result[]): void {
    const byId = new Map<string, Result>();
    for (const r of results) byId.set(r.id, r);
    for (const t of truths) {
      const st = this.cases.get(t.case)!;
      st.total++;
      const r = byId.get(t.id);
      byId.delete(t.id);
      let hit = false;
      if (r === undefined) {
        st.missing++;
      } else if (t.orphan) {
        if (r.orphan) hit = true;
        else st.missedOrphans++;
      } else if (r.orphan) {
        st.falseOrphans++;
      } else if (r.x !== undefined && r.y !== undefined && t.x !== undefined && t.y !== undefined) {
        const err = Math.hypot(r.x - t.x, r.y - t.y);
        this.errors.add(err);
        hit = err <= TOLERANCE_MM;
      } else {
        st.missing++;
      }
      if (hit) st.hits++;
      if (t.replot) {
        this.replotTotal++;
        if (hit) this.replotHits++;
      }
    }
    this.unknown += byId.size;
  }

  report(): Report {
    let markups = 0;
    let positioned = 0;
    let positionedHits = 0;
    let orphans = 0;
    let orphansFlagged = 0;
    let missedOrphans = 0;
    let falseOrphans = 0;
    let missing = 0;
    const byCase = {} as Record<Case, CaseStats & { accuracy: number | null; floor: number; pass: boolean }>;
    for (const c of CASES) {
      const st = this.cases.get(c)!;
      const isOrphan = c === 'deleted' || c === 'replaced';
      markups += st.total;
      missing += st.missing;
      missedOrphans += st.missedOrphans;
      falseOrphans += st.falseOrphans;
      if (isOrphan) {
        orphans += st.total;
        orphansFlagged += st.hits;
      } else {
        positioned += st.total;
        positionedHits += st.hits;
      }
      const accuracy = st.total === 0 ? null : st.hits / st.total;
      const floor = isOrphan ? 1 : CASE_FLOOR;
      byCase[c] = { ...st, accuracy, floor, pass: accuracy !== null && accuracy >= floor };
    }
    const placedAccuracy = positioned === 0 ? 0 : positionedHits / positioned;
    const pass = {
      placed: positioned > 0 && placedAccuracy >= PLACED_BAR,
      orphans: orphans > 0 && missedOrphans === 0 && orphansFlagged === orphans,
      cases: CASES.every((c) => byCase[c].pass),
    };
    return {
      markups,
      positioned,
      positionedHits,
      placedAccuracy,
      orphans,
      orphansFlagged,
      missedOrphans,
      falseOrphans,
      missing,
      unknownResults: this.unknown,
      errorMm: { p50: this.errors.percentile(0.5), p95: this.errors.percentile(0.95), p99: this.errors.percentile(0.99) },
      byCase,
      replot: { total: this.replotTotal, hits: this.replotHits, accuracy: this.replotTotal === 0 ? null : this.replotHits / this.replotTotal },
      pass: { ...pass, all: pass.placed && pass.orphans && pass.cases },
    };
  }
}
