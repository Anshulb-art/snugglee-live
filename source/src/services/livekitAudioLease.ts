/** Serialize native audio-session lifetime across late joins, room changes and teardown. */
let chain: Promise<unknown> = Promise.resolve();
const leases = new Set<symbol>();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}
export async function acquireLiveKitAudio(start: () => Promise<void>, stop: () => Promise<void>) {
  const lease = Symbol('livekit-audio');
  await serialize(async () => {
    if (!leases.size) await start();
    leases.add(lease);
  });
  return () => serialize(async () => {
    if (!leases.delete(lease)) return;
    if (!leases.size) await stop();
  });
}
