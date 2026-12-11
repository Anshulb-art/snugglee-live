export type RtcRole = 'audience' | 'speaker' | 'host';
export type RtcNetworkQuality = 'excellent' | 'good' | 'poor' | 'offline';

export interface VoiceRoomEngine {
  connect(roomId: string, uid: string, role: RtcRole): Promise<void>;
  disconnect(): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setSpeaker(enabled: boolean): Promise<void>;
  setRole(role: RtcRole): Promise<void>;
  networkQuality(): RtcNetworkQuality;
}

/**
 * Development engine. The production implementation will wrap Agora RTC.
 * Keep Agora tokens server-generated. Never ship the App Certificate in the app.
 */
export class MockVoiceRoomEngine implements VoiceRoomEngine {
  private connected = false;
  private muted = true;
  async connect() { this.connected = true; }
  async disconnect() { this.connected = false; }
  async setMuted(muted: boolean) { this.muted = muted; }
  async setSpeaker() {}
  async setRole() {}
  networkQuality(): RtcNetworkQuality { return this.connected ? 'excellent' : 'offline'; }
}

export const voiceEngine: VoiceRoomEngine = new MockVoiceRoomEngine();
