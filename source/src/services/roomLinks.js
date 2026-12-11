const PUBLIC_ID = /^[1-9][0-9]{0,15}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function roomLink(publicId) {
  const id = String(publicId);
  if (!PUBLIC_ID.test(id)) throw Error('A public room ID is required');
  return `https://snuggleeliveapp.com/room/${id}`;
}
function parseRoomLink(value) {
  if (typeof value !== 'string' || value.length > 512) return null;
  try {
    const u = new URL(value);
    if (u.username || u.password || u.port || u.hash) return null;
    let path;
    if (u.protocol === 'https:' && ['snuggleeliveapp.com', 'www.snuggleeliveapp.com'].includes(u.hostname)) path = u.pathname;
    else if (u.protocol === 'snugglee:' && u.hostname === 'room') path = '/room' + u.pathname;
    else return null;
    const match = /^\/room\/([1-9][0-9]{0,15})\/?$/.exec(path);
    if (!match) return null;
    return { publicId: match[1] };
  } catch { return null; }
}
function roomLinkInText(text) {
  for (const candidate of String(text || '').match(/https:\/\/(?:www\.)?snuggleeliveapp\.com\/room\/[0-9]+\b/g) || []) {
    const link = parseRoomLink(candidate); if (link) return link;
  }
  return null;
}
function shareMessage(room) {
  return `🎙️ Join me on Snugglee Live\n\n${room.name}\nHosted by ${room.hostName}\n\nJoin the live voice room:\n${roomLink(room.publicId)}`;
}
// A serialized durable queue prevents initial-URL/storage races and old navigation clearing a newer link.
function createPendingRoomLinkStore(storage, newId) {
  const key = 'pendingDeepLinkRoomId'; let pending = null, initialized = false, revision = 0, writing = Promise.resolve();
  const listeners = new Set();
  const publish = () => listeners.forEach(fn => fn(pending));
  const write = () => { const value = pending; writing = writing.catch(() => {}).then(() => value ? storage.setItem(key, JSON.stringify(value)) : storage.removeItem(key)); return writing; };
  return {
    async restore() {
      const stamp = revision;
      try { const saved = JSON.parse(await storage.getItem(key) || 'null');
        if (stamp === revision && saved && PUBLIC_ID.test(saved.publicId) && UUID.test(saved.openKey) && Date.now() - saved.createdAt < 7 * 86400000) pending = saved;
      } catch {} finally { initialized = true; publish(); }
      return pending;
    },
    capture(url) { const parsed = parseRoomLink(url); if (!parsed) return false;
      if (pending?.publicId === parsed.publicId) return true;
      revision++; pending = { ...parsed, openKey: newId(), createdAt: Date.now() }; publish(); void write().catch(() => {}); return true;
    },
    async consume(openKey) { if (pending?.openKey !== openKey) return; revision++; pending = null; publish(); await write(); },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    get pending() { return pending; }, get initialized() { return initialized; },
  };
}
module.exports = { roomLink, parseRoomLink, roomLinkInText, shareMessage, createPendingRoomLinkStore };
