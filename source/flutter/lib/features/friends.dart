import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'social.dart';

class Friends extends StatefulWidget {
  final SnuggleeApi api;
  const Friends({super.key, required this.api});
  @override
  State<Friends> createState() => _FriendsState();
}

class _FriendsState extends State<Friends> {
  late Future<List<Json>> data;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = load();
  }

  Future<List<Json>> load() async {
    final uid = widget.api.uid;
    final rows = await widget.api.db
        .from('friendships')
        .select()
        .or('user_a.eq.$uid,user_b.eq.$uid')
        .inFilter('status', ['accepted', 'pending'])
        .order('created_at', ascending: false);
    if (rows.isEmpty) return [];
    final ids = rows
        .map((r) => r['user_a'] == uid ? r['user_b'] : r['user_a'])
        .toList();
    final profiles = await widget.api.db
        .from('profiles')
        .select('id,display_name,avatar_url,public_id,role')
        .inFilter('id', ids);
    final map = {for (final p in profiles) p['id']: p};
    return rows
        .map(
          (r) => <String, dynamic>{
            ...r,
            'profile': map[r['user_a'] == uid ? r['user_b'] : r['user_a']],
          },
        )
        .where((r) => r['profile'] != null)
        .toList();
  }

  Future<void> respond(Json row, String status) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.db
          .from('friendships')
          .update({
            'status': status,
            'responded_at': DateTime.now().toUtc().toIso8601String(),
          })
          .eq('user_a', row['user_a'])
          .eq('user_b', row['user_b'])
          .eq('status', 'pending')
          .neq('requested_by', widget.api.uid);
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  Future<void> find() async {
    final value = await askText(context, 'Find member by public ID');
    final id = int.tryParse(value ?? '');
    if (id == null || !mounted) return;
    await perform(context, () async {
      final profile = await widget.api.db
          .from('profiles')
          .select('id')
          .eq('public_id', id)
          .single();
      if (mounted)
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => MemberPage(api: widget.api, target: profile['id']),
          ),
        );
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Friends'),
      actions: [
        IconButton(
          tooltip: 'Find member',
          onPressed: find,
          icon: const Icon(Icons.person_search),
        ),
      ],
    ),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            if (s.data!.isEmpty)
              const Text(
                'Find someone by their ID, or open their profile in a room to send a friend request.',
              ),
            for (final row in s.data!)
              Builder(
                builder: (c) {
                  final p = Member.fromJson(
                    Map<String, dynamic>.from(row['profile']),
                  );
                  final accepted = row['status'] == 'accepted',
                      incoming = row['requested_by'] != widget.api.uid;
                  return JewelCard(
                    child: Column(
                      children: [
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: Avatar(member: p),
                          title: Text(p.name),
                          subtitle: Text(
                            accepted
                                ? 'Friend'
                                : incoming
                                ? 'Wants to be your friend'
                                : 'Request sent',
                          ),
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) =>
                                  MemberPage(api: widget.api, target: p.id),
                            ),
                          ),
                        ),
                        if (accepted)
                          TextButton(
                            onPressed: busy
                                ? null
                                : () => perform(context, () async {
                                    final id = await widget.api.rpc(
                                      'get_or_create_direct_conversation',
                                      {'p_peer_id': p.id},
                                    );
                                    if (context.mounted)
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) => Conversation(
                                            api: widget.api,
                                            id: id as String,
                                            peer: p,
                                          ),
                                        ),
                                      );
                                  }),
                            child: const Text('Message'),
                          ),
                        if (!accepted && incoming)
                          Wrap(
                            spacing: 12,
                            children: [
                              FilledButton(
                                onPressed: busy
                                    ? null
                                    : () => respond(row, 'accepted'),
                                child: const Text('Accept'),
                              ),
                              TextButton(
                                onPressed: busy
                                    ? null
                                    : () => respond(row, 'declined'),
                                child: const Text('Decline'),
                              ),
                            ],
                          ),
                      ],
                    ),
                  );
                },
              ),
          ],
        );
      },
    ),
  );
}
