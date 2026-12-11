import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:snugglee_flutter/core/api.dart';
import 'package:snugglee_flutter/core/models.dart';
import 'package:snugglee_flutter/features/profile.dart';
import 'package:snugglee_flutter/features/social.dart';
import 'package:snugglee_flutter/ui/design.dart';

class FakeApi extends SnuggleeApi {
  Json? relation;
  bool denyRead = false;
  int requests = 0, accepts = 0, sends = 0;
  FakeApi()
    : super(
        SupabaseClient(
          'https://example.invalid',
          'public-test-key',
          authOptions: const AuthClientOptions(autoRefreshToken: false),
        ),
      );
  @override
  String get uid => 'me';
  @override
  Future<Json?> friendship(String target) async {
    if (denyRead) throw StateError('offline');
    return relation;
  }

  @override
  Future<void> requestFriend(String target) async {
    requests++;
    relation = {'status': 'pending', 'requested_by': 'me'};
  }

  @override
  Future<void> acceptFriend(String target) async {
    accepts++;
    relation = {'status': 'accepted', 'requested_by': 'peer'};
  }

  @override
  Future<List<Json>> directMessages(String id) async => [];
  @override
  Future<void> sendDirect(String id, String body) async {
    sends++;
  }
}

void main() {
  const peer = Member(id: 'peer', name: 'Sia', role: 'user', publicId: 10506);
  test('photo validation rejects documents and oversized payloads', () {
    expect(
      profileImageExtension(Uint8List.fromList(List.filled(20, 65))),
      isNull,
    );
    expect(profileImageExtension(Uint8List(8 * 1024 * 1024 + 1)), isNull);
    expect(
      profileImageExtension(
        Uint8List.fromList([255, 216, 255, ...List.filled(10, 0)]),
      ),
      'jpg',
    );
  });
  testWidgets('new chat requests friendship before displaying composer', (
    t,
  ) async {
    final api = FakeApi();
    await t.pumpWidget(
      MaterialApp(
        theme: snuggleeTheme(),
        home: Conversation(api: api, id: 'conversation', peer: peer),
      ),
    );
    await t.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    await t.tap(find.text('Become friends to chat'));
    await t.pumpAndSettle();
    await t.tap(find.text('Send request'));
    await t.pumpAndSettle();
    expect(api.requests, 1);
    expect(api.sends, 0);
    expect(find.text('Friend request sent'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });
  testWidgets('incoming request requires acceptance before composer', (
    t,
  ) async {
    final api = FakeApi()
      ..relation = {'status': 'pending', 'requested_by': 'peer'};
    await t.pumpWidget(
      MaterialApp(
        theme: snuggleeTheme(),
        home: Conversation(api: api, id: 'conversation', peer: peer),
      ),
    );
    await t.pumpAndSettle();
    await t.tap(find.text('Accept friend request'));
    await t.pumpAndSettle();
    await t.tap(find.text('Accept'));
    await t.pumpAndSettle();
    expect(api.accepts, 1);
    expect(find.byType(TextField), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });
  testWidgets('failed relationship lookup never enables sending', (t) async {
    final api = FakeApi()..denyRead = true;
    await t.pumpWidget(
      MaterialApp(
        theme: snuggleeTheme(),
        home: Conversation(api: api, id: 'conversation', peer: peer),
      ),
    );
    await t.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(api.sends, 0);
    await t.pumpWidget(const SizedBox());
  });
  testWidgets('profile header wraps large text and has no cover edit action', (
    t,
  ) async {
    t.view.physicalSize = const Size(360, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    await t.pumpWidget(
      MaterialApp(
        theme: snuggleeTheme(),
        home: Scaffold(
          body: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.7)),
            child: ListView(
              children: const [
                ProfileHeader(
                  member: Member(
                    id: 'me',
                    name: 'Snugglee Official',
                    role: 'owner',
                    publicId: 1000,
                    bio: 'Your people. Your place.',
                    languages: ['English', 'Hindi'],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(find.text('Edit cover'), findsNothing);
  });
}
