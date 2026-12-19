import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/ui/design.dart';
import 'package:snugglee_flutter/ui/room_rank.dart';
import 'package:snugglee_flutter/ui/room_visuals.dart';
import 'package:snugglee_flutter/room_preview.dart';

void main() {
  test('only admitted room members and valid server levels appear', () {
    final ids = rankCandidates([
      for (int i = 0; i < 80; i++) {'user_id': 'm$i'},
      {'user_id': 'host', 'seat_number': 1},
    ], [
      {'user_id': 'left'}, {'user_id': 'm74'}, {'user_id': 'm74'},
    ]);
    expect(ids, hasLength(40));
    expect(ids, containsAll(['host', 'm74']));
    expect(ids, isNot(contains('left')));
    expect(readRanks([
      {'user_id': 'host', 'gifter_level': 50},
      {'user_id': 'm74', 'gifter_level': 101},
      {'user_id': 'left', 'gifter_level': 90},
      {'user_id': 'm0', 'gifter_level': 1.5},
    ], ids), {'host': 50});
    expect(readRanks(null, ids), isEmpty);
  });

  test('bundled themes work for both the preset link and the room key', () {
    expect(RoomScene.fromRoom({'theme_key': 'peachfm'}), RoomScene.peachfm);
    expect(RoomScene.fromRoom({'theme_key': 'unknown'}), isNull);
    expect(RoomScene.fromRoom({
      'theme_key': 'slipstream',
      'background_url': 'https://example.invalid/room-backgrounds/h/r/'
          'builtin-v1-pavilion-00000000-0000-0000-0000-000000000000.jpg?x=1',
    }), RoomScene.pavilion);
  });

  testWidgets('a late rank cannot decorate someone who left', (t) async {
    final pending = Completer<dynamic>();
    Widget scope(String user) => MaterialApp(home: RoomRanks(
      ids: [user],
      fetch: (_) => user == 'a' ? pending.future : Future.value([
        {'user_id': 'b', 'gifter_level': 40},
      ]),
      builder: (ranks) => Text(ranks.toString()),
    ));
    await t.pumpWidget(scope('a'));
    await t.pump(const Duration(milliseconds: 300));
    await t.pumpWidget(scope('b'));
    await t.pump(const Duration(milliseconds: 300));
    pending.complete([{'user_id': 'a', 'gifter_level': 60}]);
    await t.pumpAndSettle();
    expect(find.text('{b: 40}'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('room preview uses the same stage, message and selectable crests', (t) async {
    await t.binding.setSurfaceSize(const Size(360, 800));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(MaterialApp(theme: snuggleeTheme(), home: const RoomPreview()));
    await t.pumpAndSettle();
    expect(find.byType(RoomStage), findsOneWidget);
    expect(find.byType(RoomMessage), findsWidgets);
    expect(find.text('Host · Luna'), findsOneWidget);
    await t.tap(find.byTooltip('Change room theme'));
    await t.pumpAndSettle();
    await t.tapAt(t.getCenter(find.widgetWithText(CheckedPopupMenuItem<RoomScene>, 'Peach FM')));
    await t.pumpAndSettle();
    expect(find.text('Peach FM'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'Offline hello');
    await t.tap(find.byTooltip('Send locally'));
    await t.pumpAndSettle();
    expect(find.text('Offline hello'), findsOneWidget);
    await t.tap(find.text('Host · Luna'));
    await t.pumpAndSettle();
    expect(find.text('Gifter  50'), findsOneWidget);
    await t.tapAt(t.getCenter(find.widgetWithText(ActionChip, '100')));
    await t.pumpAndSettle();
    expect(find.byType(ActionChip), findsNothing);
    expect(find.text('100'), findsWidgets);
    expect(t.takeException(), isNull);
  });
}
