import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../core/models.dart';

int? gifterLevel(Object? value) =>
    value is int && value >= 1 && value <= 100 ? value : null;

/// Fetch only current occupants. Give seats and recent speakers priority
/// within the server limit. Never match identities by display name.
List<String> rankCandidates(List<Json> members, List<Json> messages) {
  final active = members.map((m) => m['user_id']).whereType<String>().toSet();
  return <String>{
    for (final m in members)
      if (m['seat_number'] != null && m['user_id'] is String)
        m['user_id'] as String,
    for (final m in messages)
      if (active.contains(m['user_id'])) m['user_id'] as String,
    ...active,
  }.take(40).toList()..sort();
}

Map<String, int> readRanks(Object? reply, List<String> requested) {
  final ranks = <String, int>{};
  if (reply is! List) return ranks;
  for (final row in reply) {
    if (row is! Map) continue;
    final id = row['user_id'];
    final level = gifterLevel(row['gifter_level']);
    if (id is String && requested.contains(id) && level != null) {
      ranks[id] = level;
    }
  }
  return ranks;
}

/// Kept separate from audio and chat. An unavailable or restricted RPC
/// leaves the room usable and never substitutes another member's rank.
class RoomRanks extends StatefulWidget {
  final List<String> ids;
  final Future<dynamic> Function(List<String>) fetch;
  final Widget Function(Map<String, int>) builder;
  const RoomRanks({
    super.key,
    required this.ids,
    required this.fetch,
    required this.builder,
  });

  @override
  State<RoomRanks> createState() => _RoomRanksState();
}

class _RoomRanksState extends State<RoomRanks> with WidgetsBindingObserver {
  int epoch = 0;
  bool active = true;
  Timer? timer;
  Map<String, int> ranks = const {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    schedule();
  }

  @override
  void didUpdateWidget(RoomRanks oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!listEquals(oldWidget.ids, widget.ids)) {
      ranks = Map.of(ranks)..removeWhere((id, _) => !widget.ids.contains(id));
      schedule();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    active = state == AppLifecycleState.resumed;
    if (!active && mounted) setState(() => ranks = const {});
    schedule();
  }

  void schedule() {
    final ticket = ++epoch;
    timer?.cancel();
    if (!active || widget.ids.isEmpty) return;
    timer = Timer(const Duration(milliseconds: 220), () => update(ticket));
  }

  Future<void> update(int ticket) async {
    final ids = widget.ids;
    Map<String, int> next;
    try {
      final reply = await widget.fetch(ids).timeout(const Duration(seconds: 6));
      next = readRanks(reply, ids);
    } catch (_) {
      next = const {};
    }
    if (!mounted || ticket != epoch) return;
    if (!mapEquals(ranks, next)) setState(() => ranks = next);
    timer = Timer(const Duration(seconds: 30), () => update(ticket));
  }

  @override
  void dispose() {
    ++epoch;
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(ranks);
}

/// The ten milestones use the same atlas order as the existing client.
/// The number is real text, so intermediate levels stay readable.
class GifterCrest extends StatelessWidget {
  final int level;
  final bool large;
  final bool celebrate;
  const GifterCrest(this.level, {super.key, this.large = false, this.celebrate = false});

  @override
  Widget build(BuildContext context) {
    if (gifterLevel(level) == null) return const SizedBox.shrink();
    final index = level ~/ 10 - 1;
    const hues = [
      Color(0xffaebad6), Color(0xffffb16d), Color(0xffc7e9ff),
      Color(0xffffde7c), Color(0xffdf9dff), Color(0xffff8387),
      Color(0xff6bfcc3), Color(0xff78d3ff), Color(0xffe6abff),
      Color(0xffffeed2),
    ];
    final hue = index < 0 ? const Color(0xffd5bfe8) : hues[index];
    final size = large ? 46.0 : 28.0;
    final art = index < 0
        ? Icon(Icons.card_giftcard_rounded, color: hue, size: size * .72)
        : ClipRect(
            child: Align(
              widthFactor: .2,
              heightFactor: .5,
              alignment: Alignment((index % 5) * .5 - 1, index < 5 ? -1 : 1),
              child: Image.asset(
                'assets/room/snugglee-level-crests-v1.png',
                width: size * 5, height: size * 2, fit: BoxFit.fill,
                cacheWidth: 960, filterQuality: FilterQuality.medium,
              ),
            ),
          );
    final crest = SizedBox.square(
      dimension: size,
      child: OverflowBox(
        minWidth: 0, minHeight: 0, maxWidth: size * 5, maxHeight: size * 2,
        child: art,
      ),
    );
    final shine = celebrate && !MediaQuery.disableAnimationsOf(context);
    return Semantics(
      label: 'Gifter level $level',
      excludeSemantics: true,
      child: Stack(
        alignment: AlignmentDirectional.centerStart,
        children: [
          Container(
            margin: EdgeInsetsDirectional.only(start: size * .47),
            padding: EdgeInsetsDirectional.fromSTEB(size * .64, 2, 9, 2),
            decoration: BoxDecoration(
              border: Border.all(color: hue.withAlpha(196), width: .8),
              borderRadius: BorderRadius.circular(20),
              gradient: LinearGradient(
                colors: [Color.alphaBlend(hue.withAlpha(90), const Color(0xff151127)),
                  const Color(0xfa191427)],
              ),
            ),
            child: Text(large ? 'Gifter  $level' : '$level',
              style: TextStyle(color: Colors.white, fontSize: large ? 14 : 11,
                fontWeight: FontWeight.w800, height: 1.15)),
          ),
          if (shine)
            TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: 1),
              duration: const Duration(milliseconds: 1200),
              child: crest,
              builder: (_, t, child) => Stack(
                clipBehavior: Clip.none,
                children: [
                  child!,
                  Positioned(
                    top: size * (.16 + .34 * t) - 6, left: size * t - 6,
                    child: Transform.rotate(
                      angle: t * math.pi / 2,
                      child: Icon(Icons.auto_awesome, size: 12,
                        color: Colors.white.withAlpha((255 * math.sin(t * math.pi)).round())),
                    ),
                  ),
                ],
              ),
            )
          else
            crest,
        ],
      ),
    );
  }
}
