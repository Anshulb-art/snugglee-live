import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/core/media.dart';
import 'package:snugglee_flutter/ui/room_arrivals.dart';

void main() {
  test('stream refuses oversize and empty files before uploading', () async {
    await expectLater(
      readLimited(Stream.fromIterable([Uint8List(8), Uint8List(8)]), 10),
      throwsStateError,
    );
    await expectLater(
      readLimited(const Stream<Uint8List>.empty(), 10),
      throwsStateError,
    );
    expect(await readLimited(Stream.value(Uint8List.fromList([1, 2, 3])), 10), [
      1,
      2,
      3,
    ]);
  });
  test('attachment formats use bytes, not renamed extension', () {
    expect(
      () => mediaMime(Uint8List.fromList('notanimage.jpg'.codeUnits), 'image'),
      throwsStateError,
    );
    expect(
      mediaMime(Uint8List.fromList('RIFF0000WEBPdata'.codeUnits), 'image'),
      'image/webp',
    );
    expect(
      mediaMime(Uint8List.fromList('RIFF0000WAVEdata'.codeUnits), 'audio'),
      'audio/wav',
    );
    expect(
      mediaMime(Uint8List.fromList('0000ftypisom0000'.codeUnits), 'video'),
      'video/mp4',
    );
    expect(
      () =>
          mediaMime(Uint8List.fromList('RIFF0000WAVEdata'.codeUnits), 'image'),
      throwsStateError,
    );
  });
  test(
    'room arrival deduplicates, ignores existing guests and requires equipment',
    () {
      final q = ArrivalQueue(), at = DateTime(2026, 9, 17);
      q.snapshot(
        [
          {'user_id': 'me'},
          {'user_id': 'old'},
        ],
        {'me': 'a', 'old': 'a'},
        'me',
        at: at,
      );
      expect(q.next()?['user'], 'me');
      q.finish();
      expect(q.next(), isNull);
      q.snapshot(
        [
          {'user_id': 'me'},
          {'user_id': 'old'},
          {'user_id': 'new'},
          {'user_id': 'plain'},
        ],
        {'me': 'a', 'new': 'b'},
        'me',
        at: at,
      );
      expect(q.next()?['user'], 'new');
      q.finish();
      expect(q.next(), isNull);
      q.snapshot(
        [
          {'user_id': 'me'},
          {'user_id': 'new'},
        ],
        {'new': 'b'},
        'me',
        at: at,
      );
      expect(q.next(), isNull);
    },
  );
  test('departed and stale pending arrivals do not play', () {
    final q = ArrivalQueue(), at = DateTime(2026, 9, 17);
    q.snapshot(
      [
        {'user_id': 'me'},
      ],
      {},
      'me',
      at: at,
    );
    q.snapshot(
      [
        {'user_id': 'a'},
        {'user_id': 'b'},
      ],
      {'a': 'a', 'b': 'b'},
      'me',
      at: at,
    );
    expect(q.next()?['user'], 'a');
    q.finish();
    q.snapshot(
      [
        {'user_id': 'b'},
      ],
      {'b': 'b'},
      'me',
      at: at.add(const Duration(seconds: 20)),
    );
    expect(q.next(), isNull);
  });
}
