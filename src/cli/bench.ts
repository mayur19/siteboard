// Bench harness for bench/budgets.json (docs/SPEC.md §5.2).
//
//   node dist/src/cli/bench.js            # everything that can run
//   node dist/src/cli/bench.js --only B01
//
// Budgets whose code does not exist yet are reported as BLOCKED with the
// task that unblocks them. Numbers from a machine that is not 4 cores are
// printed but marked indicative.

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { siteboardEngine } from '../engine/siteboard.js';
import { parseSheet } from '../format/reader.js';
import { writeSheet } from '../format/writer.js';
import { serialize, sheetPairs } from '../gen/pair.js';
import { stepRevision } from '../gen/revise.js';
import { DEFAULT_SEED, SCALES } from '../gen/scales.js';
import { initialState } from '../gen/sheet.js';
import { isNotImplemented } from '../notimpl.js';
import { parseArgs } from './args.js';

interface Budget {
  readonly id: string;
  readonly name: string;
  readonly unit: string;
  readonly max?: number;
  readonly min?: number;
  readonly task: string;
}

interface Outcome {
  readonly id: string;
  readonly status: 'MET' | 'MISSED' | 'BLOCKED';
  readonly value?: number;
  readonly note: string;
}

const full = { seed: DEFAULT_SEED, scale: SCALES.full! };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function judge(b: Budget, value: number, note: string): Outcome {
  const ok = b.max !== undefined ? value <= b.max : value >= (b.min ?? 0);
  return { id: b.id, status: ok ? 'MET' : 'MISSED', value, note };
}

function bigSheetText(): string {
  return writeSheet(serialize(full, initialState(full, 0)).sheet);
}

function timeIt(n: number, f: () => void): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    f();
    out.push(performance.now() - t);
  }
  return out;
}

const RUNNERS: Readonly<Record<string, (b: Budget) => Outcome>> = {
  B01: (b) => {
    const text = bigSheetText();
    timeIt(2, () => parseSheet(text));
    return judge(b, median(timeIt(9, () => parseSheet(text))), 'single thread');
  },
  B02: (b) => {
    const sheet = serialize(full, initialState(full, 0)).sheet;
    timeIt(2, () => writeSheet(sheet));
    return judge(b, median(timeIt(9, () => writeSheet(sheet))), 'single thread');
  },
  B03: (b) => {
    const pair = sheetPairs(full, 0).next().value;
    if (pair === undefined) throw new Error('no pair generated');
    try {
      siteboardEngine.reanchor(pair.oldText, pair.newText, pair.markupsText);
    } catch (e) {
      if (isNotImplemented(e)) return { id: b.id, status: 'BLOCKED', note: `engine blocked by ${e.task}` };
      throw e;
    }
    return { id: b.id, status: 'BLOCKED', note: 'timing loop over all 19 pairs is not written yet (SB-1005)' };
  },
  B06: (b) => {
    // Single-thread rate over the first sheets of the full set. The budget
    // is for 4 workers, so this number is a quarter of what is needed.
    let state = initialState(full, 1);
    let elements = 0;
    const t = performance.now();
    for (let i = 0; i < 8; i++) {
      const step = stepRevision(full, state);
      writeSheet(serialize(full, step.next).sheet);
      elements += step.next.els.size;
      state = step.next;
    }
    const rate = elements / ((performance.now() - t) / 1000);
    return judge(b, Math.round(rate), 'single thread; the parallel generator is SB-1204');
  },
};

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const only = args.get('only');
  const budgets = (JSON.parse(readFileSync('bench/budgets.json', 'utf8')) as { budgets: Budget[] }).budgets;
  const indicative = cpus().length !== 4;
  const outcomes: Outcome[] = [];
  for (const b of budgets) {
    if (only !== undefined && b.id !== only) continue;
    const run = RUNNERS[b.id];
    const o = run === undefined ? { id: b.id, status: 'BLOCKED' as const, note: `needs ${b.task}` } : run(b);
    outcomes.push(o);
    const limit = b.max !== undefined ? `<= ${b.max}` : `>= ${b.min}`;
    const value = o.value === undefined ? '-' : String(Math.round(o.value * 10) / 10);
    process.stdout.write(`${b.id} ${o.status.padEnd(7)} ${value.padStart(10)} ${b.unit} (budget ${limit})  ${b.name}  [${o.note}]\n`);
  }
  const met = outcomes.filter((o) => o.status === 'MET').length;
  process.stdout.write(`${met}/${outcomes.length} budgets met${indicative ? ` (indicative: this machine has ${cpus().length} cores, not 4)` : ''}\n`);
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/bench.json', JSON.stringify({ indicative, cores: cpus().length, outcomes }, null, 2) + '\n');
}

main();
