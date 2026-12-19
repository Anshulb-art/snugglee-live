/// Standalone local room for the Android preview build. No API client,
/// permission requests, sign-in, purchases, voice engine or remote data.
import 'package:flutter/material.dart';

import 'core/models.dart';
import 'ui/design.dart';
import 'ui/room_rank.dart';
import 'ui/room_visuals.dart';

void main() => runApp(MaterialApp(
  title: 'Snugglee Rooms',
  theme: snuggleeTheme(),
  debugShowCheckedModeBanner: false,
  home: const RoomPreview(),
));

class RoomPreview extends StatefulWidget {
  const RoomPreview({super.key});
  @override
  State<RoomPreview> createState() => _RoomPreviewState();
}

class _RoomPreviewState extends State<RoomPreview> {
  final draft = TextEditingController();
  final scroll = ScrollController();
  RoomScene scene = RoomScene.pavilion;
  static const names = ['Luna', 'Kian', 'Mira', 'Arin', 'You'];
  static const sample = [
    'Who’s still awake? 🌙',
    'I’m here! One more song?',
    'Play the one from last night',
    'Saving you a seat, Mira ✨',
    'I vote for a duet!',
  ];
  final ranks = {for (var i = 0; i < 5; i++) 'p$i': 50 - i * 10};
  final members = <Json>[
    for (var i = 0; i < 5; i++)
      {
        'user_id': 'p$i', 'seat_number': i + 1, 'mic_muted': i.isOdd,
        'profiles': {'id': 'p$i', 'display_name': names[i]},
      },
  ];
  late final List<Json> messages = [
    for (int i = 4; i >= 0; i--) {...members[i], 'body': sample[i], 'id': i},
  ];

  @override
  void dispose() {
    draft.dispose();
    scroll.dispose();
    super.dispose();
  }

  void post() {
    final body = draft.text.trim();
    if (body.isEmpty) return;
    setState(() {
      messages.insert(0, {...members.last, 'body': body, 'id': messages.length});
      draft.clear();
    });
    if (scroll.hasClients) scroll.jumpTo(0);
  }

  void profile(String id) {
    final row = members.firstWhere((m) => m['user_id'] == id);
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
          shrinkWrap: true,
          children: [
            Text(row['profiles']['display_name'], textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 8),
            Center(child: GifterCrest(ranks[id]!, large: true, celebrate: true)),
            const SizedBox(height: 20),
            const Text('Preview a gifter level', textAlign: TextAlign.center),
            const SizedBox(height: 10),
            Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8,
              children: [
                for (final n in [10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
                  ActionChip(
                    label: GifterCrest(n),
                    onPressed: () {
                      setState(() => ranks[id] = n);
                      Navigator.pop(context);
                    },
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void chooseSeat(int number, Json? row) {
    if (row != null) {
      profile(row['user_id'] as String);
    } else if (number != 9) {
      setState(() => members.last['seat_number'] = number);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Mic 9 is locked.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Stack(children: [
      Positioned.fill(child: SceneBackground(scene)),
      SafeArea(child: Column(children: [
        Container(
          margin: const EdgeInsets.fromLTRB(12, 8, 12, 6),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(color: scene.bubble, borderRadius: BorderRadius.circular(22)),
          child: Row(children: [
            const Brand(size: 36), const SizedBox(width: 8),
            Expanded(child: Column(
              crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(scene.label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
                Text('Offline preview · 5 members',
                  style: TextStyle(color: scene.accent, fontSize: 12)),
              ],
            )),
            PopupMenuButton<RoomScene>(
              tooltip: 'Change room theme',
              icon: const Icon(Icons.palette_outlined),
              onSelected: (s) => setState(() => scene = s),
              itemBuilder: (_) => [
                for (final s in RoomScene.values)
                  CheckedPopupMenuItem(value: s, checked: s == scene, child: Text(s.label)),
              ],
            ),
          ]),
        ),
        if (MediaQuery.viewInsetsOf(context).bottom == 0)
          Flexible(
            flex: 5,
            child: RoomStage(
              members: members, seats: const [{'seat_number': 9, 'locked': true}],
              scene: scene, count: 9, host: 'p0', ranks: ranks, onSeat: chooseSeat,
            ),
          ),
        Expanded(
          flex: 4,
          child: ListView.builder(
            controller: scroll,
            reverse: true,
            padding: const EdgeInsets.fromLTRB(10, 8, 18, 4),
            itemCount: messages.length,
            itemBuilder: (_, i) => RoomMessage(
              key: ValueKey(messages[i]['id']),
              message: messages[i], scene: scene,
              level: ranks[messages[i]['user_id']], newest: i == 0,
              onProfile: profile,
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 8, 10, 8),
          child: Row(children: [
            Expanded(child: TextField(
              controller: draft, maxLength: 2000, textInputAction: TextInputAction.send,
              onSubmitted: (_) => post(),
              decoration: InputDecoration(
                hintText: 'Type a local message…', counterText: '', fillColor: scene.bubble,
              ),
            )),
            const SizedBox(width: 8),
            IconButton.filled(
              tooltip: 'Send locally', onPressed: post,
              style: IconButton.styleFrom(backgroundColor: scene.accent, foregroundColor: ink),
              icon: const Icon(Icons.send_rounded),
            ),
          ]),
        ),
      ])),
    ]),
  );
}
