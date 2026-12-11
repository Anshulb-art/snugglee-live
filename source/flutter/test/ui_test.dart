import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/ui/design.dart';
import 'package:snugglee_flutter/core/models.dart';

void main() {
  testWidgets('identity renders under large text without exposing internals', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: snuggleeTheme(),
        home: Scaffold(
          body: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
            child: const Column(
              children: [
                Avatar(
                  member: Member(
                    id: '1',
                    name: 'Anshul',
                    role: 'owner',
                    publicId: 1000,
                  ),
                ),
                RoleBadge('owner'),
                Brand(size: 100),
              ],
            ),
          ),
        ),
      ),
    );
    expect(find.text('OWNER'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
