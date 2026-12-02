// Local web server for the viewer (docs/SPEC.md §7). Sheets are generated
// on request, so nothing has to be on disk.
//
//   GET /api/scales                                  scale names and sizes
//   GET /api/pair?scale=dev&sheet=0&rev=0            old/new sheet text, markups,
//                                                    and the chosen engine's results
//   GET /*                                           files under web/

import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { engineByName } from '../engine/registry.js';
import { sheetPairs } from '../gen/pair.js';
import { DEFAULT_SEED, SCALES, scaleByName } from '../gen/scales.js';
import { isNotImplemented } from '../notimpl.js';
import { intArg, parseArgs } from './args.js';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function pairResponse(q: URLSearchParams): { status: number; body: unknown } {
  const scale = scaleByName(q.get('scale') ?? 'dev');
  const sheet = Number(q.get('sheet') ?? '0');
  const rev = Number(q.get('rev') ?? '0');
  if (!Number.isInteger(sheet) || sheet < 0 || sheet >= scale.sheets) return { status: 400, body: { error: 'sheet out of range' } };
  if (!Number.isInteger(rev) || rev < 0 || rev >= scale.revisions - 1) return { status: 400, body: { error: 'rev out of range' } };
  const engine = engineByName(q.get('engine') ?? 'baseline');
  let n = 0;
  for (const p of sheetPairs({ seed: DEFAULT_SEED, scale }, sheet)) {
    if (n++ !== rev) continue;
    let results: unknown = null;
    let blockedBy: string | null = null;
    try {
      results = engine.reanchor(p.oldText, p.newText, p.markupsText);
    } catch (e) {
      if (!isNotImplemented(e)) throw e;
      blockedBy = e.task;
    }
    return { status: 200, body: { old: p.oldText, new: p.newText, markups: p.markupsText, truths: p.truths, results, blockedBy, engine: engine.name } };
  }
  return { status: 404, body: { error: 'pair not found' } };
}

async function handle(req: IncomingMessage, res: ServerResponse, webRoot: string): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET only' });
  if (url.pathname === '/api/scales') return sendJson(res, 200, SCALES);
  if (url.pathname === '/api/pair') {
    const r = pairResponse(url.searchParams);
    return sendJson(res, r.status, r.body);
  }
  const rel = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^(\.\.[/\\])+/, '');
  const path = join(webRoot, rel);
  if (!path.startsWith(webRoot)) return sendJson(res, 403, { error: 'forbidden' });
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not found' });
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const port = intArg(args, 'port', 8460);
  const webRoot = join(process.cwd(), 'web');
  const server = createServer((req, res) => {
    handle(req, res, webRoot).catch((e: unknown) => {
      process.stderr.write(`request failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`);
      if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
    });
  });
  server.listen(port, '127.0.0.1', () => process.stdout.write(`siteboard viewer on http://127.0.0.1:${port}/\n`));
}

main();
