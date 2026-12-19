import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/core/room_updates.dart';

void main() {
  testWidgets('a burst during a slow read schedules one trailing refresh', (
    tester,
  ) async {
    final first = Completer<void>();
    var reads = 0;
    final queue = RoomRefresh(() async {
      if (++reads == 1) await first.future;
    });
    queue.start();
    for (var i = 0; i < 80; i++) {
      queue.request();
    }
    await tester.pump(const Duration(seconds: 4));
    expect(reads, 1);
    first.complete();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(reads, 2);
    queue.stop();
  });

  testWidgets('continuous changes do not postpone a scheduled refresh', (
    tester,
  ) async {
    var reads = 0;
    final queue = RoomRefresh(() async {
      reads++;
    });
    queue.start();
    await tester.pump();
    for (var i = 0; i < 12; i++) {
      queue.request();
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(reads, 3);
    queue.stop();
  });

  testWidgets('failed chat subscription cannot slow moderation or chat', (
    tester,
  ) async {
    var chat = 0, stage = 0;
    final transcript = RoomRefresh(
      () async { chat++; },
      connectedInterval: const Duration(seconds: 8),
    );
    final seats = RoomRefresh(() async { stage++; });
    transcript.start();
    seats.start();
    await tester.pump();
    seats.connected(true);
    transcript.connected(false);
    await tester.pump(const Duration(milliseconds: 300));
    expect([stage, chat], [2, 1]);
    await tester.pump(const Duration(milliseconds: 2700));
    expect([stage, chat], [3, 2]);
    transcript.connected(true);
    await tester.pump(const Duration(milliseconds: 300));
    expect(chat, 3);
    await tester.pump(const Duration(seconds: 3));
    expect([stage, chat], [4, 3]);
    transcript.connected(false);
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(seconds: 3));
    expect([stage, chat], [5, 5]);
    transcript.stop();
    seats.stop();
  });

  testWidgets('closing while in flight cancels pending and late events', (
    tester,
  ) async {
    var reads = 0;
    final response = Completer<void>();
    final queue = RoomRefresh(() async {
      reads++;
      await response.future;
    });
    queue.start();
    queue.request();
    queue.stop();
    response.complete();
    await tester.pump();
    queue.connected(true);
    queue.request();
    await tester.pump(const Duration(seconds: 30));
    expect(reads, 1);
  });
}
