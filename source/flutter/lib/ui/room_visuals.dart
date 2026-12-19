import 'package:flutter/material.dart';

import '../core/models.dart';
import 'design.dart';
import 'room_rank.dart';

enum RoomScene {
  pavilion('Jade Pavilion', 'lotus', Color(0xff95f1d6), Color(0xea072c37)),
  peachfm('Peach FM', 'sofa', Color(0xffffcf96), Color(0xed391f29)),
  slipstream('Slipstream', 'race', Color(0xffd5fb6d), Color(0xec111938));

  const RoomScene(this.label, this.seat, this.accent, this.bubble);
  final String label, seat;
  final Color accent, bubble;
  String get asset => 'assets/room/$name.jpg';

  // Recognize the bundled scenes already saved by Expo. Never request
  // an arbitrary URL supplied by another room member.
  static RoomScene? fromRoom(Json room) {
    final url = room['background_url'];
    final preset = url is String ? RegExp(
      r'/room-backgrounds/[a-z0-9-]+/[a-z0-9-]+/builtin-v1-(pavilion|peachfm|slipstream)-[a-f0-9-]{36}\.jpg$',
      caseSensitive: false,
    ).firstMatch(url.split(RegExp('[?#]')).first) : null;
    final key = preset?.group(1)?.toLowerCase() ?? room['theme_key'];
    return values.where((s) => s.name == key).firstOrNull;
  }
}

class SceneBackground extends StatelessWidget {
  final RoomScene scene;
  const SceneBackground(this.scene, {super.key});
  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: Stack(fit: StackFit.expand, children: [
      Image.asset(scene.asset, fit: BoxFit.cover, excludeFromSemantics: true),
      const DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0x54050919), Color(0x24050919), Color(0x69050919), Color(0xc8050919)],
            stops: [0, .35, .63, 1],
          ),
        ),
      ),
    ]),
  );
}

Member? _person(Json row) {
  final raw = row['profiles'];
  if (raw is! Map || raw['id'] is! String || raw['id'] != row['user_id']) return null;
  return Member.fromJson(Map<String, dynamic>.from(raw));
}

typedef RoomPortrait = Widget Function(Member member, double size);

class RoomStage extends StatelessWidget {
  final RoomPortrait? portrait;
  final List<Json> members, seats;
  final int count;
  final RoomScene? scene;
  final String host;
  final Map<String, int> ranks;
  final void Function(int, Json?)? onSeat;
  const RoomStage({
    super.key, required this.members, required this.seats,
    required this.count, required this.host, required this.scene,
    required this.ranks, required this.onSeat, this.portrait,
  });

  @override
  Widget build(BuildContext context) {
    final occupied = <int, Json>{
      for (final m in members)
        if (m['seat_number'] is int) m['seat_number'] as int: m,
    };
    final hostSeat = occupied.entries
        .where((e) => e.value['user_id'] == host && e.key >= 1 && e.key <= count)
        .firstOrNull?.key;
    final guestSeats = [
      for (int i = 1; i <= count; i++)
        if (i != hostSeat && (i > 1 || occupied.containsKey(i))) i,
    ];
    return LayoutBuilder(builder: (context, box) {
      final cols = (count == 7 || box.maxWidth < 300) ? 3 : 4;
      final width = (box.maxWidth / cols).clamp(48.0, 100.0).toDouble();
      Widget place(int number, {bool featured = false}) {
        final row = occupied[number];
        final user = row == null ? null : _person(row);
        final seat = seats.where((s) => s['seat_number'] == number).firstOrNull;
        final locked = seat?['locked'] == true;
        final muted = row?['mic_muted'] != false || row?['moderation_muted'] == true
            || seat?['muted_by_host'] == true;
        final title = user?.name ?? (row == null ? 'Mic $number' : 'Member');
        final art = scene?.seat;
        final level = user == null ? null : ranks[user.id];
        final size = featured ? 64.0 : (width - 10).clamp(36.0, 50.0).toDouble();
        final enabled = onSeat != null && (row == null || user != null);
        return SizedBox(
          width: featured ? box.maxWidth : width,
          child: Semantics(
            label: '$title, ${featured ? 'host, ' : ''}${row == null ? locked ? 'locked' : 'open' : muted ? 'muted' : 'mic on'}'
                '${level == null ? '' : ', gifter level $level'}',
            button: true, enabled: enabled, excludeSemantics: true,
            onTap: enabled ? () => onSeat!(number, row) : null,
            child: InkWell(
              onTap: enabled ? () => onSeat!(number, row) : null,
              borderRadius: BorderRadius.circular(20),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Stack(clipBehavior: Clip.none, children: [
                  if (user != null)
                    portrait?.call(user, size) ?? Avatar(member: user, size: size)
                  else if (art != null && !locked && row == null)
                    Image.asset('assets/room/$art.png', width: size, height: size)
                  else
                    Container(
                      width: size, height: size,
                      decoration: BoxDecoration(
                        color: const Color(0x80060e20), shape: BoxShape.circle,
                        border: Border.all(color: Colors.white38),
                      ),
                      child: Icon(locked ? Icons.lock_outline :
                        row == null ? Icons.add : Icons.person, size: 20),
                    ),
                  if (user != null)
                    Positioned(
                      right: -1, bottom: 1,
                      child: CircleAvatar(
                        radius: 9, backgroundColor: ink,
                        child: Icon(muted ? Icons.mic_off : Icons.mic,
                          size: 12, color: muted ? Colors.white70 : scene?.accent ?? gold),
                      ),
                    ),
                ]),
                const SizedBox(height: 3),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10), color: const Color(0xb1101225),
                  ),
                  child: Text(featured ? 'Host · $title' : title,
                    maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: featured ? gold : Colors.white, fontSize: 11,
                      fontWeight: FontWeight.w600)),
                ),
                if (level != null) FittedBox(fit: BoxFit.scaleDown, child: GifterCrest(level)),
              ]),
            ),
          ),
        );
      }

      return SingleChildScrollView(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Wrap(
          alignment: WrapAlignment.center, runSpacing: 8,
          children: [
            if (hostSeat != null) place(hostSeat, featured: true),
            for (final number in guestSeats) place(number),
          ],
        ),
      );
    });
  }
}

class RoomMessage extends StatelessWidget {
  final RoomPortrait? portrait;
  final Json message;
  final RoomScene? scene;
  final int? level;
  final bool newest;
  final ValueChanged<String> onProfile;
  const RoomMessage({
    super.key, required this.message, required this.scene,
    required this.level, required this.newest, required this.onProfile, this.portrait,
  });

  @override
  Widget build(BuildContext context) {
    final person = _person(message);
    final rank = person == null ? null : gifterLevel(level);
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (person != null)
          IconButton(
            tooltip: 'Open ${person.name} profile',
            padding: EdgeInsets.zero, iconSize: 42,
            onPressed: () => onProfile(person.id),
            icon: portrait?.call(person, 42) ?? Avatar(member: person, size: 42),
          ),
        const SizedBox(width: 6),
        Flexible(
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 6, 14, 9),
            decoration: BoxDecoration(
              color: scene?.bubble ?? panel,
              border: Border.all(color: (scene?.accent ?? violet).withAlpha(88), width: .8),
              borderRadius: const BorderRadiusDirectional.only(
                topStart: Radius.circular(4), topEnd: Radius.circular(18),
                bottomStart: Radius.circular(18), bottomEnd: Radius.circular(18),
              ),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(
                spacing: 6, runSpacing: 2, crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(person?.name ?? 'Member',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold,
                      color: scene?.accent ?? gold)),
                  if (person != null && person.staff) RoleBadge(person.role),
                  if (rank != null) GifterCrest(rank, celebrate: newest),
                ],
              ),
              const SizedBox(height: 3),
              Text(message['body'] as String? ?? '',
                style: const TextStyle(fontSize: 15, height: 1.36, color: Colors.white)),
            ]),
          ),
        ),
      ]),
    );
  }
}
