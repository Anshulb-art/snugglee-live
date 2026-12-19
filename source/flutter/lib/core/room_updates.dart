import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

/// One leading read, at most one trailing read, no overlapping requests.
/// A fixed window (not a resettable debounce) also works in a busy room.
class RoomRefresh {
  RoomRefresh(this._read, {this.connectedInterval = _fallback});

  static const _fallback = Duration(seconds: 3);
  static const _window = Duration(milliseconds: 300);
  final Future<void> Function() _read;
  final Duration connectedInterval;
  Timer? _timer, _batch;
  bool _active = false, _busy = false, _pending = false, _live = false;

  void start() {
    if (_active) return;
    _active = true;
    _scheduleFallback();
    unawaited(_flush());
  }

  void _scheduleFallback() {
    _timer?.cancel();
    _timer = Timer.periodic(_live ? connectedInterval : _fallback, (_) {
      if (!_busy && _batch == null) unawaited(_flush());
    });
  }

  void connected(bool live) {
    if (!_active || _live == live) return;
    _live = live;
    _scheduleFallback();
    // Cover changes between the initial read and subscription or reconnect.
    request();
  }

  void request() {
    if (!_active) return;
    if (_busy) {
      _pending = true;
      return;
    }
    _batch ??= Timer(_window, () => unawaited(_flush()));
  }

  Future<void> _flush() async {
    _batch = null;
    _busy = true;
    try {
      await _read();
    } finally {
      _busy = false;
      if (_pending) {
        _pending = false;
        request();
      }
    }
  }

  void stop() {
    _active = false;
    _live = false;
    _pending = false;
    _timer?.cancel();
    _batch?.cancel();
    _batch = null;
  }
}

/// One instance per foreground period. A missing chat publication should
/// never prevent a room version signal from enforcing moderation quickly.
class RoomUpdates {
  RoomUpdates({
    required this.db,
    required this.roomId,
    required this.scope,
    required Future<void> Function() readStage,
    required Future<void> Function() readChat,
  }) : _stage = RoomRefresh(readStage),
       _chat = RoomRefresh(readChat, connectedInterval: const Duration(seconds: 8));

  final SupabaseClient db;
  final String roomId, scope;
  final RoomRefresh _stage, _chat;
  final _channels = <RealtimeChannel>[];

  void start() {
    _stage.start();
    _chat.start();
    _listen('room_live_versions', _stage);
    _listen('room_messages', _chat);
  }

  void _listen(String table, RoomRefresh queue) {
    try {
      final channel = db.channel('flutter:$scope:$table');
      _channels.add(channel);
      channel.onPostgresChanges(
        event: PostgresChangeEvent.all,
        schema: 'public',
        table: table,
        filter: PostgresChangeFilter(
          type: PostgresChangeFilterType.eq,
          column: 'room_id',
          value: roomId,
        ),
        // Never append payloads. Re-read through the user's authorized query,
        // including the joined profile, after any insert, edit or removal.
        callback: (_) => queue.request(),
      ).subscribe((status, _) {
        queue.connected(status == RealtimeSubscribeStatus.subscribed);
      });
    } catch (_) {
      // The independent periodic refresh is already running.
      queue.connected(false);
    }
  }

  void refreshChat() => _chat.request();

  void stop() {
    _stage.stop();
    _chat.stop();
    for (final channel in _channels) {
      unawaited(_remove(channel));
    }
    _channels.clear();
  }

  Future<void> _remove(RealtimeChannel channel) async {
    try {
      await db.removeChannel(channel);
    } catch (_) {
      // Local callbacks have already been disabled.
    }
  }
}
