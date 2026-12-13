/** Runs fn every `ms`, never overlapping itself, and logs (not crashes) on error. */
export function every(ms: number, name: string, fn: () => Promise<void>) {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (e) {
      console.error(`[${name}]`, (e as Error).message);
    } finally {
      running = false;
    }
  }, ms);
}
