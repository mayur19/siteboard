// Ground truth and engine output records (docs/SPEC.md §4).

export const CASES = [
  'unchanged',
  'moved',
  'rotated',
  'rescaled',
  'split',
  'merged',
  'deleted',
  'replaced',
  'repeated',
] as const;

export type Case = (typeof CASES)[number];

/** Cases whose correct answer is "orphan". */
export const ORPHAN_CASES: ReadonlySet<Case> = new Set<Case>(['deleted', 'replaced']);

export interface Truth {
  readonly id: string;
  readonly case: Case;
  /** True when the whole sheet was re-plotted in this revision. */
  readonly replot: boolean;
  readonly orphan: boolean;
  /** Expected position on the new revision, in sheet mm. Absent for orphans. */
  readonly x?: number;
  readonly y?: number;
}

export interface Result {
  readonly id: string;
  readonly orphan: boolean;
  readonly x?: number;
  readonly y?: number;
}
