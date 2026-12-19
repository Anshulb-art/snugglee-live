// Generate review images from the real room widgets in a Flutter test surface.
// Run flutter test --update-goldens tool/render_room_test.dart on Linux.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/ui/design.dart';
import 'package:snugglee_flutter/ui/room_visuals.dart';
import 'package:snugglee_flutter/room_preview.dart';

Future<void> loadFonts() async {
  final sdk = Platform.environment['FLUTTER_ROOT'];
  final dir = Directory('$sdk/bin/cache/artifacts/material_fonts');
  final fonts = dir.existsSync() ? dir.listSync().whereType<File>().toList() : <File>[];
  final faces = fonts.where((f) => f.path.endsWith('Roboto-Regular.ttf') ||
      f.path.endsWith('Roboto-Bold.ttf')).toList();
  if (faces.isEmpty) {
    for (final suffix in ['', '-Bold']) {
      faces.add(File('/usr/share/fonts/truetype/dejavu/DejaVuSans$suffix.ttf'));
    }
  }
  final text = FontLoader('SnuggleeTest');
  for (final file in faces) {
    text.addFont(Future.value(ByteData.sublistView(await file.readAsBytes())));
  }
  await text.load();
  final icons = FontLoader('MaterialIcons');
  icons.addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
  await icons.load();
}

void main() {
  setUpAll(loadFonts);
  testWidgets('render three rooms with the sample members', (t) async {
    t.view.devicePixelRatio = 2;
    t.view.physicalSize = const Size(800, 1720);
    addTearDown(t.view.resetDevicePixelRatio);
    addTearDown(t.view.resetPhysicalSize);
    final theme = snuggleeTheme();
    await t.pumpWidget(MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: theme.copyWith(textTheme: theme.textTheme.apply(fontFamily: 'SnuggleeTest')),
      home: const RoomPreview(),
    ));
    for (final scene in RoomScene.values) {
      if (scene != RoomScene.pavilion) {
        await t.tap(find.byTooltip('Change room theme'));
        await t.pumpAndSettle();
        await t.tapAt(t.getCenter(find.widgetWithText(CheckedPopupMenuItem<RoomScene>, scene.label)));
        await t.pumpAndSettle();
      }
      final context = t.element(find.byType(RoomPreview));
      final images = t.widgetList<Image>(find.byType(Image)).map((i) => i.image).toSet();
      await t.runAsync(() async {
        await Future.wait(images.map((image) => precacheImage(image, context)));
      });
      await t.pumpAndSettle();
      expect(find.text(scene.label), findsOneWidget);
      expect(t.takeException(), isNull);
      await expectLater(find.byType(RoomPreview),
        matchesGoldenFile('screens/${scene.name}.png'));
    }
  });
}
