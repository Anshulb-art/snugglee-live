import 'package:flutter_test/flutter_test.dart';
import 'package:snugglee_flutter/core/models.dart';

void main() {
  const owner = Member(id: 'o', name: 'Owner', role: 'owner', publicId: 1000);
  const admin = Member(
    id: 's',
    name: 'Staff',
    role: 'super_admin',
    publicId: 1001,
  );
  const host = Member(id: 'h', name: 'Host', role: 'user', publicId: 10505);
  const user = Member(id: 'u', name: 'User', role: 'user', publicId: 10506);
  test('room host cannot moderate owner or super admin', () {
    expect(canModerate(host, owner, 'h', 'host', 'listener'), false);
    expect(canModerate(host, admin, 'h', 'host', 'listener'), false);
    expect(canModerate(host, user, 'h', 'host', 'speaker'), true);
  });
  test('super admin cannot moderate owner; owner remains above staff', () {
    expect(canModerate(admin, owner, 'h', 'listener', 'listener'), false);
    expect(canModerate(owner, admin, 'h', 'listener', 'listener'), true);
    expect(canModerate(owner, owner, 'h', 'listener', 'listener'), false);
  });
  test('public errors do not expose SQL or credentials', () {
    expect(
      safeFailure(StateError('postgres secret sb_secret_private')),
      isNot(contains('sb_secret')),
    );
  });
}
