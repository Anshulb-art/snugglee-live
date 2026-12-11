// Probe without importing feature packages: many throw while their module is evaluated.
const expoModules = [
  'ExpoCrypto', 'ExpoCryptoAES', 'FileSystem', 'ExpoDevice', 'ExpoAudio', 'ExpoVideo',
  'ExpoPushTokenManager', 'ExpoNotificationsEmitter', 'ExpoNotificationPermissionsModule',
  'ExpoNotificationPresenter', 'ExpoNotificationScheduler', 'ExpoNotificationsHandlerModule',
  'ExpoNotificationCategoriesModule', 'ExpoBackgroundNotificationTasksModule',
  'ExpoBadgeModule', 'NotificationsServerRegistrationModule',
];
const androidModules = ['LiveRoomBackground', 'RNCDatePicker', 'RNCTimePicker', 'RNCMaterialDatePicker', 'RNCMaterialTimePicker'];
function loadNativeApplication({ platform, getExpoModule, getNativeModule, loadApp }) {
  try {
    const missing = [];
    if (platform === 'android' || platform === 'ios') {
      for (const name of expoModules) {
        const module = getExpoModule(name);
        if (!module || (name === 'ExpoCrypto' && typeof module.randomUUID !== 'function')) missing.push(name);
      }
      if (!getNativeModule('RNPurchases')) missing.push('RNPurchases');
      if (platform === 'android') for (const name of androidModules) if (!getNativeModule(name)) missing.push(name);
    }
    if (missing.length) return { status: 'rebuild', missing };
    const App = loadApp();
    if (!App) throw new Error('The application entry component is unavailable.');
    return { status: 'ready', App };
  } catch (error) {
    const detail = String(error?.message || error).slice(0, 500);
    const match = detail.match(/Cannot find native module ['"]([^'"]+)['"]/) || detail.match(/getEnforcing\([^)]*\): ['"]([^'"]+)['"]/);
    return match ? { status: 'rebuild', missing: [match[1]] } : { status: 'error', detail };
  }
}
module.exports = { loadNativeApplication, expoModules, androidModules };
