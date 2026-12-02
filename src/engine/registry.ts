import { baselineEngine } from './baseline.js';
import type { ReanchorEngine } from './engine.js';
import { siteboardEngine } from './siteboard.js';

const ENGINES: Readonly<Record<string, ReanchorEngine>> = {
  baseline: baselineEngine,
  siteboard: siteboardEngine,
};

export function engineByName(name: string): ReanchorEngine {
  const e = ENGINES[name];
  if (e === undefined) throw new Error(`unknown engine ${name} (have ${Object.keys(ENGINES).join(', ')})`);
  return e;
}
