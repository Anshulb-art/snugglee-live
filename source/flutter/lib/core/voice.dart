import 'package:agora_rtc_engine/agora_rtc_engine.dart';
import 'package:permission_handler/permission_handler.dart';

import 'api.dart';

/// Publisher privileges always come from agora-token; never from a profile badge.
class VoiceSession {
  final SnuggleeApi api;
  final String room;
  RtcEngine? _engine;
  bool _closed = false, _publisher = false;
  int _captureEpoch = 0;
  bool muted = true;
  bool connected = false;
  Future<void>? _refreshing;
  final void Function() onChanged;
  VoiceSession(this.api, this.room, this.onChanged);
  Future<void> connect() async {
    final ticket = await api.voiceToken(room);
    if (_closed) return;
    final engine = createAgoraRtcEngine();
    _engine = engine;
    try {
      await engine.initialize(
        RtcEngineContext(
          appId: ticket['appId'],
          channelProfile: ChannelProfileType.channelProfileLiveBroadcasting,
        ),
      );
      if (_closed) {
        await engine.release();
        return;
      }
      engine.registerEventHandler(
        RtcEngineEventHandler(
          onJoinChannelSuccess: (_, __) {
            if (!_closed) {
              connected = true;
              onChanged();
            }
          },
          onConnectionStateChanged: (_, state, __) {
            if (!_closed) {
              connected = state == ConnectionStateType.connectionStateConnected;
              onChanged();
            }
          },
          onTokenPrivilegeWillExpire: (_, __) async {
            try {
              await refresh();
            } catch (_) {
              await mute();
            }
          },
        ),
      );
      await engine.enableAudio();
      await engine.enableLocalAudio(false);
      await engine.setEnableSpeakerphone(true);
      _publisher = ticket['rtcRole'] == 'publisher';
      await engine.joinChannel(
        token: ticket['token'],
        channelId: ticket['channel'],
        uid: ticket['uid'],
        options: ChannelMediaOptions(
          clientRoleType: _publisher
              ? ClientRoleType.clientRoleBroadcaster
              : ClientRoleType.clientRoleAudience,
          channelProfile: ChannelProfileType.channelProfileLiveBroadcasting,
          publishMicrophoneTrack: false,
          autoSubscribeAudio: true,
        ),
      );
    } catch (_) {
      await close();
      rethrow;
    }
  }

  Future<void> refresh() {
    if (_refreshing != null) return _refreshing!;
    return _refreshing = _refresh().whenComplete(() => _refreshing = null);
  }

  Future<void> _refresh() async {
    if (_closed || _engine == null) return;
    final ticket = await api.voiceToken(room);
    if (_closed || _engine == null) return;
    _publisher = ticket['rtcRole'] == 'publisher';
    if (!_publisher || ticket['micMuted'] == true) await mute();
    await _engine!.setClientRole(
      role: _publisher
          ? ClientRoleType.clientRoleBroadcaster
          : ClientRoleType.clientRoleAudience,
    );
    await _engine!.renewToken(ticket['token']);
  }

  Future<void> unmute() async {
    if (_closed || _engine == null || !connected)
      throw StateError('Voice not connected');
    await refresh();
    if (!_publisher) throw StateError('A mic seat is required');
    final epoch = _captureEpoch;
    if (!await Permission.microphone.request().isGranted)
      throw StateError('Microphone permission required');
    if (_closed || _engine == null) return;
    final ticket = await api.voiceToken(room);
    if (_closed || _engine == null || epoch != _captureEpoch) return;
    if (ticket['rtcRole'] != 'publisher' || ticket['micMuted'] == true)
      throw StateError('Microphone unavailable');
    await _engine!.enableLocalAudio(true);
    await _engine!.updateChannelMediaOptions(
      const ChannelMediaOptions(publishMicrophoneTrack: true),
    );
    await _engine!.muteLocalAudioStream(false);
    if (_closed || epoch != _captureEpoch) {
      await mute();
      return;
    }
    muted = false;
    onChanged();
  }

  Future<void> mute() async {
    _captureEpoch++;
    muted = true;
    final engine = _engine;
    if (engine == null) return;
    try {
      await engine.muteLocalAudioStream(true);
      await engine.updateChannelMediaOptions(
        const ChannelMediaOptions(publishMicrophoneTrack: false),
      );
    } finally {
      await engine.enableLocalAudio(false);
    }
    if (!_closed) onChanged();
  }

  Future<void> close() async {
    if (_closed) return;
    _closed = true;
    _captureEpoch++;
    connected = false;
    muted = true;
    final engine = _engine;
    _engine = null;
    if (engine != null) {
      try {
        await engine.muteLocalAudioStream(true);
        await engine.enableLocalAudio(false);
        await engine.leaveChannel();
      } finally {
        await engine.release();
      }
    }
  }
}
