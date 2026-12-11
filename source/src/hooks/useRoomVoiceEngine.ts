import { useAgoraVoice } from './useAgoraVoice';
import { useLiveKitVoice } from './useLiveKitVoice';

// A build-time choice; hook order never changes during a running app session.
export const useRoomVoiceEngine = process.env.EXPO_PUBLIC_RTC_PROVIDER === 'livekit'
  ? useLiveKitVoice : useAgoraVoice;
