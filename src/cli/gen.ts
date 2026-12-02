// Writes a generated set to disk for inspection and for the viewer:
//   data/<scale>/<sheet>/r<rev>.sbs
//   data/<scale>/<sheet>/r<old>-r<new>.sbm
//   data/<scale>/<sheet>/r<old>-r<new>.truth.jsonl
// plus manifest.json with a SHA-256 over everything written.
//
// The full set is far too big for disk (hundreds of GB), so the accuracy
// runner and the bench generate it in memory instead. This tool refuses
// the full scale unless --sheets caps it.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setPairs } from '../gen/pair.js';
import { DEFAULT_SEED, scaleByName, setTotals } from '../gen/scales.js';
import { intArg, parseArgs } from './args.js';

const r2 = (n: string): string => n.padStart(2, '0');

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const scale = scaleByName(args.get('scale') ?? 'dev');
  const seed = args.get('seed') ?? DEFAULT_SEED;
  const out = args.get('out') ?? join('data', scale.name);
  if (scale.name === 'full' && !args.has('sheets')) {
    throw new Error('the full set does not fit on disk; pass --sheets N to write the first N sheets');
  }
  const sheets = intArg(args, 'sheets', scale.sheets);
  const cfg = { seed, scale };
  const digest = createHash('sha256');
  let files = 0;
  let markups = 0;
  const write = (path: string, text: string): void => {
    writeFileSync(path, text);
    digest.update(path.slice(out.length)).update('\0').update(text);
    files++;
  };
  for (const p of setPairs(cfg, sheets)) {
    const dir = join(out, p.sheetId);
    mkdirSync(dir, { recursive: true });
    if (p.oldRev === 0) write(join(dir, `r${r2(String(p.oldRev))}.sbs`), p.oldText);
    write(join(dir, `r${r2(String(p.newRev))}.sbs`), p.newText);
    const stem = `r${r2(String(p.oldRev))}-r${r2(String(p.newRev))}`;
    write(join(dir, `${stem}.sbm`), p.markupsText);
    write(join(dir, `${stem}.truth.jsonl`), p.truths.map((t) => JSON.stringify(t)).join('\n') + '\n');
    markups += p.truths.length;
  }
  const manifest = { seed, scale: scale.name, sheets, files, markups, fullSet: setTotals(scale), sha256: digest.digest('hex') };
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  process.stdout.write(JSON.stringify(manifest, null, 2) + '\n');
}

main();
