import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../core/voice.dart';
import '../ui/design.dart';
import 'social.dart';
import 'games.dart';
import 'gifts.dart';
import 'room_editor.dart';
import '../ui/room_arrivals.dart';

class RoomPage extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  final String id;
  const RoomPage({
    super.key,
    required this.api,
    required this.me,
    required this.id,
  });
  @override
  State<RoomPage> createState() => _RoomPageState();
}

class _RoomPageState extends State<RoomPage> with WidgetsBindingObserver {
  final visit = const Uuid().v4(), text = TextEditingController();
  Json? room;
  List<Json> members = [], messages = [], seats = [];
  bool ready = false,
      failed = false,
      working = false,
      loading = false,
      closed = false;
  bool invisible = false;
  String status = 'Connecting…';
  Timer? poll, heartbeat;
  VoiceSession? voice;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    join();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Until background audio is migrated, stop capture on backgrounding.
    if (state == AppLifecycleState.paused) unawaited(voice?.mute());
    if (state == AppLifecycleState.resumed && ready) unawaited(sync());
  }

  Future<void> join([String password = '']) async {
    if (working || closed) return;
    setState(() => working = true);
    try {
      await widget.api.roomAction(widget.id, 'join', {
        'visitId': visit,
        'password': password,
      });
      if (closed) {
        await widget.api.roomAction(widget.id, 'leave', {'visitId': visit});
        return;
      }
      await sync();
      if (widget.me.staff) {
        final visibility = await widget.api.rpc('room_visibility', {
          'p_room': widget.id,
        });
        invisible = visibility['invisible'] == true;
      }
      if (closed) return;
      if (room == null) throw StateError('Room unavailable');
      voice = VoiceSession(widget.api, widget.id, () {
        if (mounted) setState(() {});
      });
      await voice!.connect();
      if (closed) {
        await voice!.close();
        return;
      }
      setState(() {
        ready = true;
        failed = false;
        status = '';
      });
      poll = Timer.periodic(const Duration(seconds: 3), (_) => sync());
      heartbeat = Timer.periodic(const Duration(seconds: 25), (_) async {
        try {
          await widget.api.roomAction(widget.id, 'heartbeat', {
            'visitId': visit,
          });
          await voice?.refresh();
        } catch (_) {
          await voice?.mute();
          if (mounted)
            setState(() {
              status =
                  'Connection interrupted. Leave and re-enter to reconnect.';
            });
        }
      });
    } catch (_) {
      await voice?.close();
      voice = null;
      try {
        await widget.api.roomAction(widget.id, 'leave', {'visitId': visit});
      } catch (_) {}
      if (mounted) setState(() => failed = true);
    } finally {
      if (mounted) setState(() => working = false);
    }
  }

  Future<void> sync() async {
    if (loading || closed) return;
    loading = true;
    try {
      final values = await Future.wait<dynamic>([
        widget.api.room(widget.id),
        widget.api.members(widget.id),
        widget.api.roomMessages(widget.id),
        widget.api.db
            .from('room_seat_states')
            .select()
            .eq('room_id', widget.id),
      ]);
      if (!mounted || closed) return;
      final nextMembers = List<Json>.from(values[1]);
      final own = nextMembers
          .where((m) => m['user_id'] == widget.me.id)
          .firstOrNull;
      if (ready &&
          (own == null ||
              own['mic_muted'] == true ||
              own['moderation_muted'] == true))
        await voice?.mute();
      if (ready && own == null) {
        await voice?.close();
        if (mounted) setState(() => status = 'Your room session has ended.');
      }
      if (mounted)
        setState(() {
          room = values[0] as Json;
          members = nextMembers;
          messages = List<Json>.from(values[2]);
          seats = List<Json>.from(values[3]);
        });
    } catch (_) {
      if (mounted) setState(() => status = 'Could not refresh the room.');
    } finally {
      loading = false;
    }
  }

  Future<void> run(Future<void> Function() action) async {
    if (working) return;
    setState(() => working = true);
    await perform(context, () async {
      await action();
      await sync();
      await voice?.refresh();
    });
    if (mounted) setState(() => working = false);
  }

  Future<void> mic() async {
    if (voice == null || invisible) return;
    if (!voice!.muted) {
      // Stop audio first, even if the backend request fails.
      await voice!.mute();
      await run(() async {
        await widget.api.mic(widget.id, 'self_mute', {'muted': true});
      });
    } else {
      await run(() async {
        await widget.api.mic(widget.id, 'self_mute', {'muted': false});
        try {
          await voice!.unmute();
        } catch (_) {
          await voice!.mute();
          await widget.api.mic(widget.id, 'self_mute', {'muted': true});
          rethrow;
        }
      });
    }
  }

  Future<void> send() async {
    final body = text.text.trim();
    if (body.isEmpty || invisible) return;
    await run(() async {
      await widget.api.sendRoom(widget.id, body);
      text.clear();
    });
  }

  Future<void> memberMenu(Json row) async {
    final target = Member.fromJson(Map<String, dynamic>.from(row['profiles']));
    final own = members.where((r) => r['user_id'] == widget.me.id).firstOrNull;
    final allowed = canModerate(
      widget.me,
      target,
      room!['created_by'],
      own?['room_role'] ?? 'listener',
      row['room_role'] ?? 'listener',
    );
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              leading: Avatar(member: target),
              title: Text(target.name),
              subtitle: Text('ID ${target.publicId}'),
            ),
            for (final action in [
              'Profile',
              'Mention',
              if (!invisible &&
                  room!['gifts_enabled'] == true &&
                  target.id != widget.me.id)
                'Gift',
              if (allowed) ...[
                'Mute',
                'Allow unmute',
                'Remove from mic',
                'Kick',
              ],
              if (allowed &&
                  moderationRank(
                        widget.me,
                        room!['created_by'],
                        own?['room_role'] ?? 'listener',
                      ) >=
                      3) ...[
                'Block from room',
                'Make room admin',
                'Remove room admin',
              ],
            ])
              ListTile(
                title: Text(action),
                onTap: () => Navigator.pop(c, action),
              ),
          ],
        ),
      ),
    );
    if (!mounted || choice == null) return;
    if (choice == 'Profile') {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => MemberPage(api: widget.api, target: target.id),
        ),
      );
      return;
    }
    if (choice == 'Gift') {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) =>
              GiftShop(api: widget.api, roomId: widget.id, recipient: target),
        ),
      );
      return;
    }
    if (choice == 'Mention') {
      text.text = '${text.text}@${target.name} ';
      return;
    }
    await run(() async {
      switch (choice) {
        case 'Mute':
          await widget.api.seat(
            widget.id,
            'mute',
            row['seat_number'],
            target.id,
          );
          break;
        case 'Allow unmute':
          await widget.api.seat(
            widget.id,
            'unmute',
            row['seat_number'],
            target.id,
          );
          break;
        case 'Remove from mic':
          await widget.api.mic(widget.id, 'remove_mic', {
            'targetUserId': target.id,
          });
          break;
        case 'Kick':
          await widget.api.moderate(widget.id, target.id, 'kick');
          break;
        case 'Block from room':
          await widget.api.moderate(widget.id, target.id, 'room_block');
          break;
        case 'Make room admin':
          await widget.api.roomAdmin(widget.id, target.id, true);
          break;
        case 'Remove room admin':
          await widget.api.roomAdmin(widget.id, target.id, false);
          break;
      }
    });
  }

  Future<void> emptySeat(int number) async {
    final own = members.where((r) => r['user_id'] == widget.me.id).firstOrNull;
    final controller =
        moderationRank(
          widget.me,
          room!['created_by'],
          own?['room_role'] ?? 'listener',
        ) >=
        2;
    final state = seats.where((s) => s['seat_number'] == number).firstOrNull;
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              title: const Text('Request this mic'),
              onTap: () => Navigator.pop(c, 'request'),
            ),
            if (controller)
              ListTile(
                title: Text(
                  state?['locked'] == true ? 'Unlock mic' : 'Lock mic',
                ),
                onTap: () => Navigator.pop(
                  c,
                  state?['locked'] == true ? 'unlock' : 'lock',
                ),
              ),
          ],
        ),
      ),
    );
    if (!mounted || choice == null) return;
    await run(() async {
      if (choice == 'request')
        await widget.api.mic(widget.id, 'request', {'preferredSeat': number});
      else
        await widget.api.seat(widget.id, choice, number, null);
    });
  }

  Future<void> requests() async {
    await perform(context, () async {
      final rows = await widget.api.db
          .from('room_mic_requests')
          .select(
            'user_id,preferred_seat,profiles!room_mic_requests_user_id_fkey(display_name)',
          )
          .eq('room_id', widget.id)
          .eq('status', 'pending');
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        builder: (c) => SafeArea(
          child: ListView(
            shrinkWrap: true,
            children: [
              if (rows.isEmpty)
                const ListTile(title: Text('No pending mic requests')),
              for (final r in rows)
                ListTile(
                  title: Text(r['profiles']?['display_name'] ?? 'Member'),
                  trailing: Wrap(
                    children: [
                      IconButton(
                        tooltip: 'Accept',
                        icon: const Icon(Icons.check),
                        onPressed: () {
                          Navigator.pop(c);
                          run(() async {
                            await widget.api.mic(widget.id, 'accept', {
                              'targetUserId': r['user_id'],
                              'seatNumber': r['preferred_seat'],
                            });
                          });
                        },
                      ),
                      IconButton(
                        tooltip: 'Reject',
                        icon: const Icon(Icons.close),
                        onPressed: () {
                          Navigator.pop(c);
                          run(() async {
                            await widget.api.mic(widget.id, 'reject', {
                              'targetUserId': r['user_id'],
                            });
                          });
                        },
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      );
    });
  }

  @override
  void dispose() {
    closed = true;
    poll?.cancel();
    heartbeat?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    unawaited(voice?.close());
    unawaited(
      widget.api
          .roomAction(widget.id, 'leave', {'visitId': visit})
          .catchError((_) => <String, dynamic>{}),
    );
    text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!ready)
      return Scaffold(
        appBar: AppBar(title: const Text('Live room')),
        body: failed
            ? Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text('Could not enter this room.'),
                    FilledButton(
                      onPressed: working
                          ? null
                          : () async {
                              final password = await askText(
                                context,
                                'Room password (leave empty for public)',
                                secret: true,
                              );
                              if (password != null) join(password);
                            },
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              )
            : const Loading(),
      );
    final own = members.where((r) => r['user_id'] == widget.me.id).firstOrNull;
    final controller =
        moderationRank(
          widget.me,
          room!['created_by'],
          own?['room_role'] ?? 'listener',
        ) >=
        2;
    final count = ((room!['seat_count'] as num?)?.toInt() ?? 9).clamp(1, 13);
    return Scaffold(
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              room!['name'] ?? 'Live room',
              style: const TextStyle(fontSize: 18),
            ),
            Text(
              '${members.length} members · ${voice?.connected == true ? 'Voice connected' : 'Connecting voice'}',
              style: const TextStyle(fontSize: 11, color: gold),
            ),
          ],
        ),
        actions: [
          if (room!['games_enabled'] == true && !invisible)
            IconButton(
              tooltip: 'Room games',
              icon: const Icon(Icons.sports_esports_outlined),
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => RoomGames(
                    api: widget.api,
                    roomId: widget.id,
                    canManage: controller,
                  ),
                ),
              ),
            ),
          if (widget.me.staff && widget.me.id != room!['created_by'])
            IconButton(
              tooltip: invisible ? 'Become visible' : 'Observe invisibly',
              icon: Icon(invisible ? Icons.visibility_off : Icons.visibility),
              onPressed: working
                  ? null
                  : () => run(() async {
                      await voice?.mute();
                      final result = await widget.api.rpc('room_visibility', {
                        'p_room': widget.id,
                        'p_invisible': !invisible,
                      });
                      if (mounted)
                        setState(() => invisible = result['invisible'] == true);
                    }),
            ),
          if (controller)
            IconButton(
              tooltip: 'Mic requests',
              onPressed: requests,
              icon: const Icon(Icons.front_hand_outlined),
            ),
          if (widget.me.id == room!['created_by'] || widget.me.staff)
            IconButton(
              tooltip: 'Room name & photo',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                await Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => RoomEditor(api: widget.api, room: room!),
                  ),
                );
                await sync();
              },
            ),
        ],
      ),
      body: Stack(
        children: [
          SafeArea(
            child: Column(
              children: [
                if (invisible)
                  const Padding(
                    padding: EdgeInsets.all(8),
                    child: Text(
                      'Invisible observation · microphone and chat disabled',
                      style: TextStyle(color: gold),
                    ),
                  ),
                if (status.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: Text(status, style: const TextStyle(color: gold)),
                  ),
                // Stage stays out of the chat scroll view; constrained on short/keyboard layouts.
                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: MediaQuery.sizeOf(context).height * .30,
                  ),
                  child: SingleChildScrollView(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 8,
                      ),
                      child: Wrap(
                        alignment: WrapAlignment.center,
                        spacing: 12,
                        runSpacing: 12,
                        children: [
                          for (int i = 0; i < count; i++)
                            Builder(
                              builder: (c) {
                                final row = members
                                    .where((m) => m['seat_number'] == i + 1)
                                    .firstOrNull;
                                final locked = seats.any(
                                  (s) =>
                                      s['seat_number'] == i + 1 &&
                                      s['locked'] == true,
                                );
                                return SizedBox(
                                  width: 68,
                                  child: InkWell(
                                    onTap: working
                                        ? null
                                        : () => row == null
                                              ? emptySeat(i + 1)
                                              : memberMenu(row),
                                    child: Column(
                                      children: [
                                        if (row != null &&
                                            row['profiles'] != null)
                                          Avatar(
                                            member: Member.fromJson(
                                              Map<String, dynamic>.from(
                                                row['profiles'],
                                              ),
                                            ),
                                            size: 56,
                                          )
                                        else
                                          Container(
                                            height: 56,
                                            width: 56,
                                            decoration: BoxDecoration(
                                              shape: BoxShape.circle,
                                              border: Border.all(
                                                color: Colors.white24,
                                              ),
                                            ),
                                            child: Icon(
                                              locked
                                                  ? Icons.lock_outline
                                                  : Icons.mic_none,
                                              color: Colors.white38,
                                            ),
                                          ),
                                        const SizedBox(height: 4),
                                        Text(
                                          row?['profiles']?['display_name'] ??
                                              'Mic ${i + 1}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 10),
                                        ),
                                        if (row != null)
                                          Icon(
                                            row['mic_muted'] == true
                                                ? Icons.mic_off
                                                : Icons.mic,
                                            size: 12,
                                            color: row['mic_muted'] == true
                                                ? Colors.white38
                                                : gold,
                                          ),
                                      ],
                                    ),
                                  ),
                                );
                              },
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: ListView.builder(
                    reverse: true,
                    padding: const EdgeInsets.all(16),
                    itemCount: messages.length,
                    itemBuilder: (c, i) {
                      final m = messages[i], p = m['profiles'];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (p != null)
                              GestureDetector(
                                onTap: () => Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => MemberPage(
                                      api: widget.api,
                                      target: p['id'],
                                    ),
                                  ),
                                ),
                                child: Avatar(
                                  member: Member.fromJson(
                                    Map<String, dynamic>.from(p),
                                  ),
                                  size: 32,
                                ),
                              ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          p?['display_name'] ?? 'Member',
                                          style: const TextStyle(
                                            color: gold,
                                            fontSize: 12,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                      if (p?['role'] == 'owner' ||
                                          p?['role'] == 'super_admin')
                                        Padding(
                                          padding: const EdgeInsets.only(
                                            left: 6,
                                          ),
                                          child: RoleBadge(p['role']),
                                        ),
                                    ],
                                  ),
                                  Text(
                                    m['body'] ?? '',
                                    style: const TextStyle(height: 1.45),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 6, 10, 8),
                  child: Row(
                    children: [
                      IconButton(
                        tooltip: voice?.muted == false ? 'Mute' : 'Unmute',
                        onPressed: working || invisible ? null : mic,
                        icon: Icon(
                          voice?.muted == false ? Icons.mic : Icons.mic_off,
                          color: gold,
                        ),
                      ),
                      Expanded(
                        child: TextField(
                          controller: text,
                          enabled: !invisible,
                          maxLength: 2000,
                          decoration: const InputDecoration(
                            hintText: 'Say something…',
                            counterText: '',
                          ),
                          onSubmitted: (_) => send(),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Send',
                        onPressed: working || invisible ? null : send,
                        icon: const Icon(Icons.send_rounded, color: gold),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Positioned.fill(
            child: RoomArrivals(
              api: widget.api,
              members: members,
              admitted: ready && own != null,
              invisible: invisible,
            ),
          ),
        ],
      ),
    );
  }
}
