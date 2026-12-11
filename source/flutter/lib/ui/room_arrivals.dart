import 'dart:async';
import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import 'entrance.dart';

class ArrivalQueue {
  final Set<String> known = {};
  final Map<String, DateTime> recent = {};
  final List<Json> pending = [];
  bool initialized = false;
  Json? current;
  void snapshot(
    List<Json> members,
    Map<String, String> assets,
    String viewer, {
    DateTime? at,
  }) {
    final now = at ?? DateTime.now();
    final ids = members.map((m) => m['user_id'] as String).toSet();
    recent.removeWhere((_, time) => now.difference(time).inSeconds >= 12);
    final candidates = initialized
        ? members.where((m) => !known.contains(m['user_id']))
        : members.where((m) => m['user_id'] == viewer);
    for (final m in candidates) {
      final id = m['user_id'] as String;
      final asset = assets[id];
      if (asset == null || recent.containsKey(id) || pending.length >= 12)
        continue;
      pending.add({
        'user': id,
        'name': m['profiles']?['display_name'] ?? 'Member',
        'asset': asset,
        'at': now,
      });
      recent[id] = now;
    }
    known
      ..clear()
      ..addAll(ids);
    initialized = true;
    pending.removeWhere(
      (m) => !ids.contains(m['user']) || now.difference(m['at']).inSeconds > 15,
    );
    if (current != null && !ids.contains(current!['user'])) current = null;
  }

  Json? next() {
    if (current != null) return current;
    if (pending.isEmpty) return null;
    return current = pending.removeAt(0);
  }

  void finish() {
    current = null;
  }

  void clear() {
    pending.clear();
    current = null;
  }
}

class RoomArrivals extends StatefulWidget {
  final SnuggleeApi api;
  final List<Json> members;
  final bool admitted, invisible;
  const RoomArrivals({
    super.key,
    required this.api,
    required this.members,
    required this.admitted,
    required this.invisible,
  });
  @override
  State<RoomArrivals> createState() => _RoomArrivalsState();
}

class _RoomArrivalsState extends State<RoomArrivals>
    with WidgetsBindingObserver {
  final queue = ArrivalQueue();
  int generation = 0, sequence = 0;
  bool foreground = true;
  Timer? timeout;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    refresh();
  }

  @override
  void didUpdateWidget(RoomArrivals old) {
    super.didUpdateWidget(old);
    refresh();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    foreground = state == AppLifecycleState.resumed;
    if (!foreground) {
      generation++;
      timeout?.cancel();
      setState(queue.clear);
    } else {
      refresh();
    }
  }

  Future<void> refresh() async {
    final epoch = ++generation;
    if (!foreground || !widget.admitted) {
      timeout?.cancel();
      if (mounted) setState(queue.clear);
      return;
    }
    try {
      final visible = widget.members
          .where((m) => !(widget.invisible && m['user_id'] == widget.api.uid))
          .toList();
      final ids = visible.map((m) => m['user_id']).toList();
      if (ids.isEmpty) {
        setState(queue.clear);
        return;
      }
      final styles = await widget.api.db
          .from('user_cosmetics')
          .select('user_id,cosmetics(type,sku,name)')
          .eq('equipped', true)
          .or(
            'expires_at.is.null,expires_at.gt.${DateTime.now().toUtc().toIso8601String()}',
          )
          .inFilter('user_id', ids);
      if (!mounted || epoch != generation) return;
      final assets = <String, String>{};
      for (final s in styles) {
        final c = s['cosmetics'];
        if (c is Map && c['type'] == 'entrance') {
          final asset = entranceAsset('${c['sku']} ${c['name']}');
          if (asset != null) assets[s['user_id']] = asset;
        }
      }
      setState(() => queue.snapshot(visible, assets, widget.api.uid));
      advance();
    } catch (_) {
      /* Never fabricate an entitlement or replay stale arrivals on failure. */
    }
  }

  void advance() {
    if (queue.current != null) return;
    final next = queue.next();
    if (next == null) return;
    sequence++;
    setState(() {});
    timeout?.cancel();
    final ticket = sequence;
    timeout = Timer(const Duration(seconds: 8), () {
      if (sequence == ticket) finish();
    });
  }

  void finish() {
    if (!mounted) return;
    timeout?.cancel();
    setState(queue.finish);
    advance();
  }

  @override
  void dispose() {
    generation++;
    timeout?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ticket = sequence;
    final actor = queue.current;
    if (actor == null) return const SizedBox.shrink();
    return IgnorePointer(
      child: Stack(
        fit: StackFit.expand,
        children: [
          EntrancePlayer(
            key: ValueKey(sequence),
            asset: actor['asset'],
            onComplete: () {
              if (sequence == ticket) finish();
            },
          ),
          Align(
            alignment: const Alignment(0, .7),
            child: Text(
              '${actor['name']} arrived',
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 22,
                fontWeight: FontWeight.bold,
                shadows: [Shadow(blurRadius: 6)],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
