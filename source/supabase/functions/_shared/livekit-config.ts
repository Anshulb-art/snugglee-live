export type LiveKitConfiguration = { url: string; apiUrl: string; apiKey: string; apiSecret: string };
export function liveKitConfiguration(get: (key: string) => string | undefined): LiveKitConfiguration {
  if (get('RTC_PROVIDER') !== 'livekit' || get('LIVEKIT_PILOT_ENABLED') !== 'true')
    throw new Error('Self-hosted voice is not enabled');
  const url = new URL(get('LIVEKIT_URL') || 'invalid:');
  const apiUrl = new URL(get('LIVEKIT_API_URL') || 'invalid:');
  if (url.protocol !== 'wss:' || apiUrl.protocol !== 'https:' || !url.hostname || !apiUrl.hostname ||
      url.username || url.password || apiUrl.username || apiUrl.password || url.search || apiUrl.search || url.hash || apiUrl.hash ||
      !['', '/'].includes(url.pathname) || !['', '/'].includes(apiUrl.pathname))
    throw new Error('Configure secure LiveKit signalling and API origins');
  const apiKey = get('LIVEKIT_API_KEY')?.trim() || '';
  const apiSecret = get('LIVEKIT_API_SECRET')?.trim() || '';
  if (!apiKey || apiSecret.length < 32) throw new Error('LiveKit credentials are missing or invalid');
  return { url: url.origin, apiUrl: apiUrl.origin, apiKey, apiSecret };
}
export function liveKitRoomName(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    throw new Error('A valid room is required');
  return 'snugglee_' + id.replaceAll('-', '').toLowerCase();
}
