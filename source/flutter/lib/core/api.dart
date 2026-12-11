import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'models.dart';

class SnuggleeApi {
  final SupabaseClient db;
  SnuggleeApi(this.db);
  String get uid => db.auth.currentUser!.id;
  Future<dynamic> rpc(String name, Json args) async {
    final result = await db
        .rpc(name, params: args)
        .timeout(const Duration(seconds: 20));
    if (result is Map && (result['ok'] == false || result['error'] != null)) {
      throw StateError('Action rejected');
    }
    return result;
  }

  Future<dynamic> release(String action, [Json payload = const {}]) =>
      rpc('release_action', {'p_action': action, 'p_payload': payload});
  Future<Json> roomAction(
    String? room,
    String action, [
    Json payload = const {},
  ]) async => Map<String, dynamic>.from(
    await rpc('room_session', {
      'p_room_id': room,
      'p_action': action,
      'p_payload': payload,
    }),
  );
  Future<Member> me() async => Member.fromJson(
    await db.from('profiles').select().eq('id', uid).single(),
  );
  Future<void> googleSignIn() async {
    const client = String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');
    if (!client.endsWith('.apps.googleusercontent.com'))
      throw StateError('Sign-in configuration incomplete');
    final google = GoogleSignIn.instance;
    await google.initialize(serverClientId: client);
    await google.signOut();
    final account = await google.authenticate();
    final token = account.authentication.idToken;
    if (token == null) throw StateError('No identity token');
    await db.auth.signInWithIdToken(
      provider: OAuthProvider.google,
      idToken: token,
    );
  }

  Future<void> deviceGate() async {
    // Same OS ID and salt as the existing Android app: reinstall does not reset quota.
    final androidId = await const MethodChannel(
      'snugglee/device',
    ).invokeMethod<String>('androidId');
    if (androidId == null || androidId.isEmpty)
      throw StateError('Device unavailable');
    final hash = sha256
        .convert(utf8.encode('snugglee.device.v1:android:$androidId'))
        .toString();
    final result = await rpc('register_device_account', {
      'p_device_hash': hash,
    });
    if (result['allowed'] != true)
      throw StateError('Device account limit reached');
  }

  Future<bool> policiesAccepted(String version) async =>
      await db
          .from('policy_acceptances')
          .select('policy_version')
          .eq('user_id', uid)
          .eq('policy_version', version)
          .maybeSingle() !=
      null;
  Future<void> acceptPolicies(String version) async {
    await rpc('accept_launch_policies', {
      'p_version': version,
      'p_adult': true,
      'p_accepted': true,
    });
  }

  Future<List<Json>> rooms() async {
    final rows = await db
        .from('rooms')
        .select()
        .eq('is_live', true)
        .eq('is_private', false)
        .order('is_primary', ascending: false)
        .order('updated_at', ascending: false)
        .limit(80);
    final seen = <String>{};
    return rows
        .where((r) => seen.add(r['created_by'] as String))
        .take(40)
        .toList();
  }

  Future<Json> room(String id) =>
      db.from('rooms').select().eq('id', id).single();
  Future<List<Json>> members(String id) => db
      .from('room_members')
      .select(
        'user_id,room_role,seat_number,mic_muted,moderation_muted,profiles!room_members_user_id_fkey(id,display_name,public_id,avatar_url,role)',
      )
      .eq('room_id', id)
      .order('joined_at');
  Future<List<Json>> roomMessages(String id) => db
      .from('room_messages')
      .select(
        'id,user_id,body,created_at,profiles!room_messages_user_id_fkey(id,display_name,public_id,avatar_url,role,created_at)',
      )
      .eq('room_id', id)
      .order('created_at', ascending: false)
      .limit(150);
  Future<void> sendRoom(String id, String body) => db
      .from('room_messages')
      .insert({'room_id': id, 'user_id': uid, 'body': body.trim()});
  Future<dynamic> mic(String room, String action, [Json payload = const {}]) =>
      rpc('room_mic_action', {
        'p_room': room,
        'p_action': action,
        'p_payload': {'roomId': room, 'action': action, ...payload},
      });
  Future<dynamic> seat(
    String room,
    String action,
    int? number,
    String? target,
  ) => rpc('room_seat_control', {
    'p_room': room,
    'p_action': action,
    'p_seat': number,
    'p_target': target,
  });
  Future<dynamic> moderate(String room, String target, String action) =>
      rpc('moderate_room_member', {
        'p_room_id': room,
        'p_target_id': target,
        'p_action': action,
        'p_minutes': 15,
        'p_reason': null,
      });
  Future<dynamic> roomAdmin(String room, String target, bool enabled) => rpc(
    'room_admin',
    {'p_room': room, 'p_target': target, 'p_enabled': enabled},
  );
  Future<Json> voiceToken(String room) async {
    final response = await db.functions
        .invoke('agora-token', body: {'roomId': room})
        .timeout(const Duration(seconds: 15));
    final result = Map<String, dynamic>.from(response.data as Map);
    if (response.status != 200 ||
        result['token'] == null ||
        result['channel'] == null)
      throw StateError('Voice access unavailable');
    return result;
  }

  Future<List<Json>> inbox() async {
    final own = await db
        .from('conversation_members')
        .select('conversation_id')
        .eq('user_id', uid);
    if (own.isEmpty) return [];
    return db
        .from('conversation_members')
        .select(
          'conversation_id,user_id,profiles!conversation_members_user_id_fkey(id,display_name,avatar_url,role,public_id)',
        )
        .inFilter(
          'conversation_id',
          own.map((r) => r['conversation_id']).toList(),
        )
        .neq('user_id', uid);
  }

  Future<List<Json>> directMessages(String id) => db
      .from('direct_messages')
      .select()
      .eq('conversation_id', id)
      .isFilter('deleted_at', null)
      .order('created_at', ascending: false)
      .limit(150);
  Future<void> sendDirect(String id, String body) =>
      db.from('direct_messages').insert({
        'conversation_id': id,
        'sender_id': uid,
        'message_type': 'text',
        'body': body.trim(),
      });
  Future<Json?> friendship(String target) {
    final ids = [uid, target]..sort();
    return db
        .from('friendships')
        .select()
        .eq('user_a', ids[0])
        .eq('user_b', ids[1])
        .maybeSingle();
  }

  Future<void> requestFriend(String target) async {
    if (target == uid) return;
    final ids = [uid, target]..sort();
    final existing = await friendship(target);
    if (existing?['status'] == 'accepted' || existing?['status'] == 'pending')
      return;
    final values = {
      'user_a': ids[0],
      'user_b': ids[1],
      'requested_by': uid,
      'status': 'pending',
      'responded_at': null,
    };
    if (existing == null) {
      await db.from('friendships').insert(values);
    } else {
      await db
          .from('friendships')
          .update(values)
          .eq('user_a', ids[0])
          .eq('user_b', ids[1])
          .eq('status', existing['status']);
    }
  }

  Future<void> acceptFriend(String target) async {
    final ids = [uid, target]..sort();
    await db
        .from('friendships')
        .update({
          'status': 'accepted',
          'responded_at': DateTime.now().toUtc().toIso8601String(),
        })
        .eq('user_a', ids[0])
        .eq('user_b', ids[1])
        .eq('status', 'pending')
        .eq('requested_by', target);
  }
}
