// Marker for work that has not been written yet. Every stub names the task in
// docs/TASKS.md that replaces it, so runners can say what is blocking them.

export class NotImplementedError extends Error {
  constructor(readonly task: string, what: string) {
    super(`not implemented: ${what} (see ${task} in docs/TASKS.md)`);
    this.name = 'NotImplementedError';
  }
}

export function notImplemented(task: string, what: string): never {
  throw new NotImplementedError(task, what);
}

export function isNotImplemented(e: unknown): e is NotImplementedError {
  return e instanceof NotImplementedError;
}
