/** Serializes native capture changes, including a close while activation is pending.
 * Each owner has its own Expo key; another protected viewer cannot be unlocked by
 * a late cleanup. No screenshot-detection or photo-library permission is requested.
 */
function createPhotoCaptureGuard({ loadModule, platform, afterHidden = async () => {} }) {
  let queue = Promise.resolve();
  let sequence = 0;
  const active = new Set();
  const enqueue = task => {
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  };
  return {
    acquire() {
      const key = `snugglee-profile-photo-${++sequence}`;
      let module, prevented = false, released;
      const ready = enqueue(async () => {
        if (platform !== 'android' && platform !== 'ios') {
          throw new Error('Protected photo viewing is available in the Android or iPhone app.');
        }
        module = loadModule();
        if (!await module.isAvailableAsync()) throw new Error('Install the latest app to open protected photos.');
        await module.preventScreenCaptureAsync(key);
        prevented = true;
        try {
          if (platform === 'ios' && active.size === 0) await module.enableAppSwitcherProtectionAsync(.9);
          active.add(key);
        } catch (error) {
          // Activation never publishes pixels if any required native step fails.
          try { await module.allowScreenCaptureAsync(key); } finally { prevented = false; }
          throw error;
        }
      });
      return {
        ready,
        release() {
          if (!released) released = enqueue(async () => {
            // Wait until the React view that held the photo has been removed.
            await afterHidden();
            if (!prevented) return;
            active.delete(key);
            try {
              if (platform === 'ios' && active.size === 0) await module.disableAppSwitcherProtectionAsync();
            } finally {
              await module.allowScreenCaptureAsync(key);
              prevented = false;
            }
          });
          return released;
        },
      };
    },
  };
}
module.exports = { createPhotoCaptureGuard };
