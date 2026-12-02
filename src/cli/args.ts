// Tiny --key value argument parser shared by the command-line tools.

export type Args = ReadonlyMap<string, string>;

export function parseArgs(argv: readonly string[]): Args {
  const out = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out.set(key, 'true');
    else {
      out.set(key, next);
      i++;
    }
  }
  return out;
}

export function intArg(args: Args, key: string, fallback: number): number {
  const v = args.get(key);
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${key} must be a positive integer`);
  return n;
}
