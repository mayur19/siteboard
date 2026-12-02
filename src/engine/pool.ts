// Worker pool for running pairs on all four cores (docs/SPEC.md §6.5).
// The accuracy runner is single-threaded until this exists, which is why
// the full-set budgets cannot be met yet.

import { notImplemented } from '../notimpl.js';
import type { Result } from '../score/types.js';

export interface PairJob {
  readonly key: string;
  readonly oldText: string;
  readonly newText: string;
  readonly markupsText: string;
}

export interface Pool {
  run(job: PairJob): Promise<Result[]>;
  close(): Promise<void>;
}

export function createPool(_engine: string, _workers: number): Pool {
  return notImplemented('SB-1001', 'worker_threads pool for the engine');
}
