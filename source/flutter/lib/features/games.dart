import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

/// The server owns turns, scores, deadlines and rewards. No local winner grants.
class RoomGames extends StatefulWidget {
  final SnuggleeApi api;
  final String roomId;
  final bool canManage;
  const RoomGames({
    super.key,
    required this.api,
    required this.roomId,
    required this.canManage,
  });
  @override
  State<RoomGames> createState() => _RoomGamesState();
}

class _RoomGamesState extends State<RoomGames> {
  Json? game;
  bool loading = true, busy = false, failed = false, fetching = false;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    refresh();
    timer = Timer.periodic(const Duration(seconds: 2), (_) => refresh());
  }

  Future<dynamic> request(String action, [Json payload = const {}]) =>
      widget.api.rpc('room_game_action', {
        'p_room': widget.roomId,
        'p_action': action,
        'p_payload': payload,
      });
  Future<void> refresh() async {
    if (fetching) return;
    fetching = true;
    try {
      final result = await request('get');
      if (!mounted) return;
      final next = result is Map ? result : null;
      setState(() {
        if (next == null) {
          game = null;
        } else if (game == null ||
            next['id'] != game!['id'] ||
            (next['version'] as num) >= (game!['version'] as num)) {
          game = Map<String, dynamic>.from(next);
        }
        failed = false;
      });
    } catch (_) {
      if (mounted) setState(() => failed = true);
    } finally {
      fetching = false;
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> act(String action, [Json payload = const {}]) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await request(action, {
        if (game != null) 'sessionId': game!['id'],
        if (game != null) 'version': game!['version'],
        ...payload,
      });
      await refresh();
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = Map<String, dynamic>.from(game?['state'] ?? {});
    final players = List<dynamic>.from(state['players'] ?? []);
    final joined = players.any((p) => p['id'] == widget.api.uid);
    final turn = (state['turn'] as num?)?.toInt() ?? -1;
    final myTurn =
        turn >= 0 &&
        turn < players.length &&
        players[turn]['id'] == widget.api.uid;
    final deadline = DateTime.tryParse('${state['deadline']}');
    final expired = deadline == null || !deadline.isAfter(DateTime.now());
    final finished = game?['status'] == 'finished';
    return Scaffold(
      appBar: AppBar(title: const Text('Room games')),
      body: SafeArea(
        child: loading
            ? const Loading()
            : failed
            ? Failure(retry: refresh)
            : ListView(
                padding: const EdgeInsets.all(22),
                children: [
                  const Text(
                    'PLAY TOGETHER',
                    style: TextStyle(color: gold, letterSpacing: 2),
                  ),
                  const SizedBox(height: 12),
                  if (game == null || finished) ...[
                    if (finished)
                      JewelCard(
                        child: Text(
                          'Game finished · ${state['result'] ?? 'See scores below'}',
                        ),
                      ),
                    for (final entry in {
                      'quiz': 'Quick quiz',
                      'truth': 'Truth or dare',
                      'tictactoe': 'Tic-tac-toe',
                    }.entries)
                      ListTile(
                        leading: const Icon(Icons.sports_esports, color: gold),
                        title: Text(entry.value),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: busy || !widget.canManage
                            ? null
                            : () => act('create', {'game': entry.key}),
                      ),
                  ] else ...[
                    Text(
                      '${game!['game_key']}'.replaceAll('_', ' ').toUpperCase(),
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                    Wrap(
                      spacing: 8,
                      children: [
                        for (final p in players)
                          Chip(
                            label: Text(
                              '${p['name']} · ${state['scores']?[p['id']] ?? 0}',
                            ),
                          ),
                      ],
                    ),
                    if (game!['status'] == 'lobby') ...[
                      FilledButton(
                        onPressed: busy
                            ? null
                            : () => act(joined ? 'leave' : 'join'),
                        child: Text(joined ? 'Leave game' : 'Join game'),
                      ),
                      FilledButton.tonal(
                        onPressed:
                            busy || !widget.canManage || players.length < 2
                            ? null
                            : () => act('start'),
                        child: const Text('Start · host only'),
                      ),
                    ],
                    if (game!['status'] == 'running') ...[
                      JewelCard(
                        child: Text(
                          '${state['prompt'] ?? 'Your move'}',
                          style: const TextStyle(fontSize: 22),
                        ),
                      ),
                      if (state['deadline'] != null)
                        Text('Round deadline: ${state['deadline']}'),
                      if (game!['game_key'] == 'quiz') ...[
                        for (final option in List<dynamic>.from(
                          state['options'] ?? [],
                        ).asMap().entries)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 4),
                            child: OutlinedButton(
                              onPressed:
                                  busy ||
                                      expired ||
                                      !joined ||
                                      List<dynamic>.from(
                                        state['answered'] ?? [],
                                      ).contains(widget.api.uid)
                                  ? null
                                  : () => act('answer', {'answer': option.key}),
                              child: Text('${option.value}'),
                            ),
                          ),
                        TextButton(
                          onPressed: busy || !widget.canManage || !expired
                              ? null
                              : () => act('next'),
                          child: const Text(
                            'Next round · host only after deadline',
                          ),
                        ),
                      ],
                      if (game!['game_key'] == 'truth')
                        Wrap(
                          spacing: 8,
                          children: [
                            for (final action in [
                              'truth',
                              'dare',
                              'skip',
                              'done',
                            ])
                              FilledButton(
                                onPressed: busy || !myTurn
                                    ? null
                                    : () => act(action),
                                child: Text(action),
                              ),
                          ],
                        ),
                      if (game!['game_key'] == 'tictactoe')
                        AspectRatio(
                          aspectRatio: 1,
                          child: GridView.count(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            crossAxisCount: 3,
                            children: [
                              for (int i = 0; i < 9; i++)
                                Builder(
                                  builder: (_) {
                                    final board = List<dynamic>.from(
                                      state['board'] ?? List.filled(9, null),
                                    );
                                    final cell = i < board.length
                                        ? board[i]
                                        : null;
                                    return Padding(
                                      padding: const EdgeInsets.all(4),
                                      child: OutlinedButton(
                                        onPressed:
                                            busy ||
                                                !myTurn ||
                                                (cell != null && cell != '')
                                            ? null
                                            : () => act('move', {'cell': i}),
                                        child: Text(
                                          '${cell ?? ''}',
                                          style: const TextStyle(fontSize: 30),
                                        ),
                                      ),
                                    );
                                  },
                                ),
                            ],
                          ),
                        ),
                      TextButton(
                        onPressed: busy || !widget.canManage
                            ? null
                            : () => act('end'),
                        child: const Text('End game · host only'),
                      ),
                    ],
                  ],
                ],
              ),
      ),
    );
  }
}
