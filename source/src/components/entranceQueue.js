/** FIFO with visit-local deduplication. Rendering never displaces an active entrance. */
export function createEntranceQueue(limit = 12, historyLimit = 512) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 128)
    throw new RangeError('Entrance queue limit must be between 1 and 128.');
  if (!Number.isSafeInteger(historyLimit) || historyLimit < limit + 1)
    throw new RangeError('Entrance history must cover the active and queued effects.');
  const pending = [];
  const seen = new Set();
  let current = null;
  return {
    enqueue(id, actor) {
      if (!id || seen.has(id) || pending.length >= limit) return false;
      seen.add(id);
      pending.push({ id, actor });
      // Keep long-running rooms bounded. Pending/active entries are never evicted.
      while (seen.size > historyLimit) {
        const oldest = seen.values().next().value;
        if (current?.id === oldest || pending.some(entry => entry.id === oldest)) {
          seen.delete(oldest); seen.add(oldest);
        } else seen.delete(oldest);
      }
      return true;
    },
    next() {
      if (current) return null;
      current = pending.shift() ?? null;
      return current;
    },
    finish(id) {
      if (!current || current.id !== id) return false;
      current = null;
      return true;
    },
    clear() { pending.length = 0; seen.clear(); current = null; },
    get active() { return current; },
    get size() { return pending.length; },
    get historySize() { return seen.size; },
  };
}
