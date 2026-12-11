// One lifecycle per mounted room. No password or visit ID is persisted to disk.
function createRoomSessionController({ request, newId, onState, now = Date.now }) {
  let visitId = newId(), password = '', pending = null, disposed = false;
  let admitted = false, attempted = false, lastConfirmed = 0, heartbeatPending = false, recovering = false;
  const publish = (state) => { if (!disposed) onState({ admitted, visitId, ...state }); };
  const ensureJoined = () => {
    if (disposed) return Promise.resolve(false);
    if (admitted) return Promise.resolve(true);
    if (pending) return pending;
    if (attempted) return Promise.resolve(false);
    attempted = true;
    const attemptId = visitId;
    publish({ busy: true, error: '', code: undefined });
    pending = (async () => {
      try {
        const result = await request('join', { visitId: attemptId, password });
        if (disposed) { await request('leave', { visitId: attemptId }).catch(() => {}); return false; }
        admitted = result.ok === true;
        if (admitted) lastConfirmed = now();
        publish({ busy: false, error: admitted ? '' : result.error || 'Unable to enter this room.', code: result.code });
        return admitted;
      } catch (error) { publish({ busy: false, error: error.message, code: error.code || 'network' }); return false; }
      finally { pending = null; }
    })();
    return pending;
  };
  const retry = async (nextPassword = password) => {
    if (disposed || pending || heartbeatPending) return false;
    password = nextPassword; attempted = false; visitId = newId();
    return ensureJoined();
  };
  const heartbeat = async () => {
    if (disposed || (!admitted && !recovering) || heartbeatPending) return;
    heartbeatPending = true;
    try {
      const result = await request('heartbeat', { visitId });
      if (disposed) return;
      if (result.ok) { admitted=true;recovering=false;lastConfirmed = now(); publish({ error: '', code: undefined }); }
      else {
        admitted = false;recovering=false;
        publish({ busy: false, error: result.error || 'Room session ended.', code: result.code });
        if (result.code === 'expired') {
          attempted = false; visitId = newId();
          await ensureJoined();
        }
      }
    } catch (error) {
      if (now() - lastConfirmed >= 90000) {admitted=false;recovering=true;}
      publish({ error: admitted ? 'Connection interrupted. Reconnecting…' : error.message, code: 'network' });
    } finally { heartbeatPending = false; }
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true; admitted = false; password = '';
    // A pending join sends its own leave after the join response arrives.
    if (!pending) void request('leave', { visitId }).catch(() => {});
  };
  return { ensureJoined, retry, heartbeat, dispose, get admitted() { return admitted; } };
}
module.exports = { createRoomSessionController };
