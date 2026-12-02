// The engine contract (docs/SPEC.md §4.1). An engine gets the old sheet, the
// new sheet and the markups placed on the old sheet, all as file text, and
// returns one result per markup: a new position or "orphan".

import type { Result } from '../score/types.js';

export interface ReanchorEngine {
  readonly name: string;
  reanchor(oldText: string, newText: string, markupsText: string): Result[];
}
