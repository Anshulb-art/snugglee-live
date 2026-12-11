import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'social.dart';

class Achievements extends StatefulWidget {
  final SnuggleeApi api;
  const Achievements({super.key, required this.api});
  @override
  State<Achievements> createState() => _AchievementsState();
}

class _AchievementsState extends State<Achievements> {
  late Future<List<dynamic>> data;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = Future.wait<dynamic>([
      widget.api.db.from('achievement_catalog').select().eq('active', true),
      widget.api.db
          .from('user_achievements')
          .select('achievement_id,progress,unlocked_at')
          .eq('user_id', widget.api.uid),
    ]);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Achievements')),
    body: FutureBuilder<List<dynamic>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        final owned = {
          for (final r in s.data![1] as List) r['achievement_id']: r,
        };
        final catalog = s.data![0] as List;
        final earned = catalog
            .where((r) => owned[r['id']]?['unlocked_at'] != null)
            .toList();
        final points = earned.fold<num>(
          0,
          (sum, r) => sum + (r['points'] as num),
        );
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            JewelCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'YOUR ACHIEVEMENT SCORE',
                    style: TextStyle(color: gold, letterSpacing: 1),
                  ),
                  Text(
                    '$points',
                    style: const TextStyle(
                      fontSize: 48,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text('${earned.length} / ${catalog.length} unlocked'),
                ],
              ),
            ),
            for (final r in catalog)
              JewelCard(
                child: ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    owned[r['id']]?['unlocked_at'] != null
                        ? Icons.emoji_events
                        : Icons.lock_outline,
                    color: gold,
                  ),
                  title: Text(r['name']),
                  subtitle: Text(
                    '${r['description']}\n${owned[r['id']]?['unlocked_at'] != null ? 'Unlocked' : 'Progress: ${owned[r['id']]?['progress'] ?? 0}'}',
                  ),
                  trailing: Text('+${r['points']}'),
                ),
              ),
          ],
        );
      },
    ),
  );
}

class Rankings extends StatefulWidget {
  final SnuggleeApi api;
  const Rankings({super.key, required this.api});
  @override
  State<Rankings> createState() => _RankingsState();
}

class _RankingsState extends State<Rankings> {
  String track = 'user';
  late Future<List<Json>> data;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = load(track);
  }

  Future<List<Json>> load(String selected) async {
    final col = '${selected}_points';
    final rows = await widget.api.db
        .from('level_progress')
        .select('user_id,$col')
        .order(col, ascending: false)
        .limit(50);
    if (rows.isEmpty) return [];
    final profiles = await widget.api.db
        .from('profiles')
        .select('id,display_name,avatar_url,public_id,role')
        .inFilter('id', rows.map((r) => r['user_id']).toList());
    final map = {for (final p in profiles) p['id']: p};
    return rows
        .where((r) => map.containsKey(r['user_id']))
        .map(
          (r) => <String, dynamic>{
            ...r,
            'profile': map[r['user_id']],
            'points': r[col],
          },
        )
        .toList();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Community rankings')),
    body: Column(
      children: [
        Wrap(
          spacing: 8,
          children: [
            for (final t in ['user', 'host', 'gifter'])
              ChoiceChip(
                label: Text(t.toUpperCase()),
                selected: track == t,
                onSelected: (_) => setState(() {
                  track = t;
                  reload();
                }),
              ),
          ],
        ),
        Expanded(
          child: FutureBuilder<List<Json>>(
            future: data,
            builder: (c, s) {
              if (s.hasError) return Failure(retry: () => setState(reload));
              if (!s.hasData) return const Loading();
              if (s.data!.isEmpty)
                return const Center(
                  child: Text('Rankings appear as the community grows.'),
                );
              return ListView.builder(
                padding: const EdgeInsets.all(22),
                itemCount: s.data!.length,
                itemBuilder: (c, i) {
                  final r = s.data![i],
                      member = Member.fromJson(
                        Map<String, dynamic>.from(r['profile']),
                      );
                  return JewelCard(
                    child: ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Avatar(member: member),
                      title: Text('${i + 1}. ${member.name}'),
                      subtitle: Text('ID ${member.publicId}'),
                      trailing: Text(
                        '${r['points']}',
                        style: const TextStyle(color: gold),
                      ),
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              MemberPage(api: widget.api, target: member.id),
                        ),
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    ),
  );
}

class Referral extends StatefulWidget {
  final SnuggleeApi api;
  const Referral({super.key, required this.api});
  @override
  State<Referral> createState() => _ReferralState();
}

class _ReferralState extends State<Referral> {
  late Future<List<dynamic>> data;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = Future.wait<dynamic>([
      widget.api.db
          .from('referral_codes')
          .select('code')
          .eq('user_id', widget.api.uid)
          .single(),
      widget.api.db
          .from('referrals')
          .select('status')
          .eq('inviter_id', widget.api.uid),
    ]);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Invite your people')),
    body: FutureBuilder<List<dynamic>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        final code = s.data![0]['code'] as String, rows = s.data![1] as List;
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            JewelCard(
              child: Column(
                children: [
                  const Icon(Icons.people_alt_outlined, size: 48, color: gold),
                  const SizedBox(height: 20),
                  const Text('YOUR INVITE CODE'),
                  SelectableText(
                    code,
                    style: const TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.bold,
                      letterSpacing: 3,
                    ),
                  ),
                  TextButton.icon(
                    onPressed: () async {
                      await Clipboard.setData(
                        ClipboardData(
                          text:
                              'Join me on Snugglee Live. My invite code is $code. https://snuggleeliveapp.com',
                        ),
                      );
                      if (context.mounted)
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Invitation copied.')),
                        );
                    },
                    icon: const Icon(Icons.copy),
                    label: const Text('Copy invitation'),
                  ),
                ],
              ),
            ),
            for (final stage in ['joined', 'qualified', 'rewarded'])
              ListTile(
                title: Text(stage.toUpperCase()),
                trailing: Text(
                  '${rows.where((r) => stage == 'joined'
                      ? ['joined', 'qualified', 'rewarded'].contains(r['status'])
                      : stage == 'qualified'
                      ? ['qualified', 'rewarded'].contains(r['status'])
                      : r['status'] == 'rewarded').length}',
                ),
              ),
            const Text(
              'Rewards become available after your invitation meets the qualification rules.',
            ),
          ],
        );
      },
    ),
  );
}
