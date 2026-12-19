import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../core/room_updates.dart';
import '../core/voice.dart';
import '../ui/design.dart';
import '../ui/room_rank.dart';
import '../ui/room_visuals.dart';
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
  Timer? heartbeat;
  RoomUpdates? updates;
  int foregroundPeriod = 0, stageRequest = 0;
  bool foreground = true, ended = false;
  VoiceSession? voice;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final state = WidgetsBinding.instance.lifecycleState;
    foreground = state == null || state == AppLifecycleState.resumed;
    join();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      foreground = true;
      startUpdates();
    } else if (state == AppLifecycleState.hidden ||
        state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      if (foreground) {
        foreground = false;
        stopUpdates();
        unawaited(voice?.mute());
      }
    }
  }

  void stopUpdates() {
    foregroundPeriod++;
    // Let a resumed stage request run without waiting for the old network call.
    // An initial admission check can finish before the first foreground period.
    if (ready) {
      stageRequest++;
      loading = false;
    }
    updates?.stop();
    updates = null;
  }

  void startUpdates() {
    if (!foreground || !ready || closed || ended || updates != null) return;
    final period = foregroundPeriod;
    final api = widget.api, roomId = widget.id, userId = widget.me.id;
    bool current() =>
        mounted && !closed && !ended &&
        period == foregroundPeriod &&
        api.db.auth.currentUser?.id == userId &&
        widget.id == roomId && widget.me.id == userId;
    updates = RoomUpdates(
      db: api.db,
      roomId: roomId,
      scope: '$visit:$period',
      readStage: sync,
      readChat: () async {
        if (!current()) return;
        const failure = 'Could not refresh chat. Retrying…';
        try {
          final rows = await api.roomMessages(roomId).timeout(
            const Duration(seconds: 12),
          );
          if (!current()) return;
          setState(() {
            messages = rows;
            if (status == failure) status = '';
          });
        } catch (_) {
          if (current() && status.isEmpty) setState(() => status = failure);
        }
      },
    );
    updates!.start();
  }

  Future<void> join([String password = '']) async {
    if (working || closed) return;
    setState(() {
      room = null;
      working = true;
    });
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
      if (closed) return;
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
      startUpdates();
      heartbeat = Timer.periodic(const Duration(seconds: 25), (_) async {
        try {
          await widget.api.roomAction(widget.id, 'heartbeat', {
            'visitId': visit,
          });
          await voice?.refresh();
        } catch (_) {
          await voice?.mute();
          if (mounted && !ended)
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
    if (loading || closed || ended || (ready && !foreground)) return;
    final request = ++stageRequest;
    const failure = 'Could not refresh the room.';
    loading = true;
    try {
      final values = await Future.wait<dynamic>([
        widget.api.room(widget.id),
        widget.api.members(widget.id),
        widget.api.db
            .from('room_seat_states')
            .select()
            .eq('room_id', widget.id),
      ]).timeout(const Duration(seconds: 12));
      if (!mounted || closed || request != stageRequest) return;
      final nextMembers = List<Json>.from(values[1]);
      final own = nextMembers
          .where((m) => m['user_id'] == widget.me.id)
          .firstOrNull;
      if (own == null && !ready) throw StateError('Membership required');
      if (own == null) {
        ended = true;
        stopUpdates();
        heartbeat?.cancel();
        setState(() {
          messages = [];
          members = [];
          seats = [];
          status = 'Your room session has ended.';
        });
        await voice?.close();
        return;
      }
      if (ready &&
          (own['mic_muted'] == true ||
              own['moderation_muted'] == true))
        await voice?.mute();
      if (mounted && request == stageRequest)
        setState(() {
          if (status == failure) status = '';
          room = values[0] as Json;
          members = nextMembers;
          seats = List<Json>.from(values[2]);
        });
    } catch (_) {
      if (mounted && !ended && request == stageRequest) {
        setState(() => status = failure);
      }
    } finally {
      if (request == stageRequest) loading = false;
    }
  }

  Future<void> run(Future<void> Function() action) async {
    if (working || closed || ended) return;
    setState(() => working = true);
    await perform(context, () async {
      await action();
      updates?.refreshChat();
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
      if (mounted && text.text.trim() == body) text.clear();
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
    stopUpdates();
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
    if (ended) {
      return Scaffold(
        appBar: AppBar(title: const Text('Live room')),
        body: const Center(child: Text('Your room session has ended.')),
      );
    }
    final count = ((room!['seat_count'] as num?)?.toInt() ?? 9).clamp(1, 13).toInt();
    final scene = RoomScene.fromRoom(room!);
    return Scaffold(
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              room!['name'] ?? 'Live room',
              maxLines: 1, overflow: TextOverflow.ellipsis,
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
      body: RoomRanks(
        key: ValueKey('$visit:${widget.me.id}'),
        ids: own == null || invisible ? const [] : rankCandidates(members, messages),
        fetch: (ids) => widget.api.rpc('room_member_levels', {
          'p_room_id': widget.id, 'p_members': ids,
        }),
        builder: (ranks) => Stack(
          children: [
            if (scene != null) Positioned.fill(child: SceneBackground(scene)),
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
                  if (MediaQuery.viewInsetsOf(context).bottom == 0)
                    ConstrainedBox(
                      constraints: BoxConstraints(
                        maxHeight: MediaQuery.sizeOf(context).height * .40,
                      ),
                      child: RoomStage(
                        scene: scene, count: count, host: room!['created_by'],
                        members: members, seats: seats, ranks: ranks,
                        onSeat: working ? null : (number, row) {
                          if (row == null) {
                            emptySeat(number);
                          } else {
                            memberMenu(row);
                          }
                        },
                      ),
                    ),
                  const Divider(height: 1, color: Colors.white12),
                  Expanded(
                    child: ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.fromLTRB(10, 10, 18, 4),
                      itemCount: messages.length,
                      itemBuilder: (c, i) {
                        final message = messages[i];
                        return RoomMessage(
                          key: ValueKey(message['id']),
                          message: message, scene: scene,
                          level: ranks[message['user_id']], newest: i == 0,
                          onProfile: (target) => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => MemberPage(api: widget.api, target: target),
                            ),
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
      ),
    );
  }
}
