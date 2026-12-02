// Corpus sizes. "full" is the one the bars are measured on (docs/SPEC.md §5).

export interface Scale {
  readonly name: string;
  readonly sheets: number;
  readonly maxElements: number;
  readonly revisions: number;
  readonly markupsPerPair: number;
}

export const SCALES: Readonly<Record<string, Scale>> = {
  tiny: { name: 'tiny', sheets: 3, maxElements: 600, revisions: 3, markupsPerPair: 40 },
  dev: { name: 'dev', sheets: 12, maxElements: 4000, revisions: 4, markupsPerPair: 80 },
  medium: { name: 'medium', sheets: 400, maxElements: 20000, revisions: 8, markupsPerPair: 40 },
  full: { name: 'full', sheets: 20000, maxElements: 100000, revisions: 20, markupsPerPair: 6 },
};

export const DEFAULT_SEED = 'siteboard-v1';

export interface GenConfig {
  readonly seed: string;
  readonly scale: Scale;
}

export function scaleByName(name: string): Scale {
  const s = SCALES[name];
  if (s === undefined) throw new Error(`unknown scale ${name} (have ${Object.keys(SCALES).join(', ')})`);
  return s;
}

/** Revision pairs and markups in a whole set. */
export function setTotals(s: Scale): { pairs: number; markups: number } {
  const pairs = s.sheets * (s.revisions - 1);
  return { pairs, markups: pairs * s.markupsPerPair };
}
