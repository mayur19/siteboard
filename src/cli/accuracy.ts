// Accuracy runner (docs/SPEC.md §5.1). Generates every revision pair of a
// set in memory, runs an engine on it, and scores the results.
//
//   node dist/src/cli/accuracy.js --scale dev --engine baseline
//
// Only a run with --scale full and no --sheets cap is eligible to claim
// the bar. Anything smaller is reported, but marked NOT ELIGIBLE.

import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { engineByName } from '../engine/registry.js';
import { setPairs } from '../gen/pair.js';
import { DEFAULT_SEED, scaleByName } from '../gen/scales.js';
import { isNotImplemented } from '../notimpl.js';
import { Scorer, type Report } from '../score/scorer.js';
import { CASES } from '../score/types.js';
import { intArg, parseArgs } from './args.js';

const pct = (v: number | null): string => (v === null ? '   n/a' : `${(v * 100).toFixed(2).padStart(6)}%`);

function printReport(r: Report, eligible: boolean, out: NodeJS.WritableStream): void {
  out.write(`markups ${r.markups}  positioned ${r.positioned}  orphans ${r.orphans}\n`);
  out.write(`within 1 mm: ${pct(r.placedAccuracy)} (bar 98%) ${r.pass.placed ? 'PASS' : 'FAIL'}\n`);
  out.write(`orphans flagged: ${r.orphansFlagged}/${r.orphans}, missed ${r.missedOrphans}, false orphans ${r.falseOrphans} ${r.pass.orphans ? 'PASS' : 'FAIL'}\n`);
  out.write(`error mm p50 ${r.errorMm.p50.toFixed(3)} p95 ${r.errorMm.p95.toFixed(3)} p99 ${r.errorMm.p99.toFixed(3)}\n`);
  out.write(`re-plotted pairs: ${pct(r.replot.accuracy)} of ${r.replot.total}\n`);
  out.write('case        total     hits  accuracy  floor\n');
  for (const c of CASES) {
    const s = r.byCase[c];
    out.write(`${c.padEnd(10)} ${String(s.total).padStart(7)} ${String(s.hits).padStart(8)}  ${pct(s.accuracy)}  ${(s.floor * 100).toFixed(0)}% ${s.pass ? 'ok' : 'below'}\n`);
  }
  out.write(`overall: ${r.pass.all ? 'PASS' : 'FAIL'}${eligible ? '' : '  (NOT ELIGIBLE: not the full set on 4 cores)'}\n`);
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const scale = scaleByName(args.get('scale') ?? 'dev');
  const engine = engineByName(args.get('engine') ?? 'siteboard');
  const seed = args.get('seed') ?? DEFAULT_SEED;
  const sheets = intArg(args, 'sheets', scale.sheets);
  const eligible = scale.name === 'full' && sheets === scale.sheets && seed === DEFAULT_SEED && cpus().length === 4;
  const scorer = new Scorer();
  let pairs = 0;
  let engineMs = 0;
  let worstPairMs = 0;
  let blockedBy: string | null = null;
  const t0 = performance.now();
  for (const p of setPairs({ seed, scale }, sheets)) {
    const s = performance.now();
    try {
      const results = engine.reanchor(p.oldText, p.newText, p.markupsText);
      const ms = performance.now() - s;
      engineMs += ms;
      worstPairMs = Math.max(worstPairMs, ms);
      scorer.add(p.truths, results);
    } catch (e) {
      if (!isNotImplemented(e)) throw e;
      blockedBy = e.task;
      scorer.add(p.truths, []);
    }
    pairs++;
  }
  const report = scorer.report();
  const wallMs = performance.now() - t0;
  printReport(report, eligible, process.stdout);
  if (blockedBy !== null) process.stdout.write(`engine ${engine.name} is blocked by ${blockedBy}; every markup scored as missing\n`);
  process.stdout.write(`pairs ${pairs}, engine time ${(engineMs / 1000).toFixed(1)} s, worst pair ${worstPairMs.toFixed(0)} ms, wall ${(wallMs / 1000).toFixed(1)} s\n`);
  mkdirSync('reports', { recursive: true });
  const file = `reports/accuracy-${scale.name}-${engine.name}.json`;
  const body = { scale: scale.name, sheets, seed, engine: engine.name, eligible, blockedBy, pairs, engineMs, worstPairMs, wallMs, report };
  writeFileSync(file, JSON.stringify(body, null, 2) + '\n');
}

main();
