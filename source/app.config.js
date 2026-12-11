// Only public build configuration belongs here. Server keys go in Supabase secrets.
module.exports = ({ config }) => {
  require('./scripts/public-config-guard.cjs').validatePublicConfig(process.env);
  const rtcProvider = process.env.EXPO_PUBLIC_RTC_PROVIDER || 'agora';
  if (!['agora', 'livekit'].includes(rtcProvider)) throw new Error('Unknown RTC provider.');
  if (['true','1'].includes(process.env.EAS_BUILD)) {
    const required = ['EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', ...(rtcProvider === 'agora' ? ['EXPO_PUBLIC_AGORA_APP_ID'] : [])];
    const missing = required.filter(name=>!process.env[name]?.trim());
    if (missing.length) throw new Error('Build configuration is incomplete: '+missing.join(', ')+'. Set these in the EAS environment selected by the build profile.');
  }
  if (['true','1'].includes(process.env.EAS_BUILD) && process.env.EAS_BUILD_PLATFORM === 'android') {
    const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
    if (!clientId || !/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
      throw new Error('Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID to your complete Google OAuth Web client ID in the selected EAS environment before building Android.');
    }
  }
  const projectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID || config.extra?.eas?.projectId;
  const appleTeamId = process.env.APPLE_TEAM_ID?.trim();
  if (appleTeamId && !/^[A-Z0-9]{10}$/.test(appleTeamId)) {
    throw new Error('APPLE_TEAM_ID must be your actual 10-character Apple Developer team ID. Leave it unset for simulator builds.');
  }
  return {
    ...config,
    plugins: [...(config.plugins || []), ...(rtcProvider === 'livekit' ? ['@livekit/react-native-expo-plugin', '@config-plugins/react-native-webrtc'] : [])],
    extra: {
      ...config.extra,
      ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}),
    },
    android: {
      ...config.android,
      ...(process.env.ANDROID_GOOGLE_SERVICES_JSON
        ? { googleServicesFile: process.env.ANDROID_GOOGLE_SERVICES_JSON }
        : {}),
    },
    ios: {
      ...config.ios,
      ...(appleTeamId ? { appleTeamId } : {}),
    },
  };
};
