import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'social.dart';

class SocialList extends StatefulWidget {
  final SnuggleeApi api;
  final String kind;
  const SocialList({super.key, required this.api, required this.kind});
  @override
  State<SocialList> createState() => _SocialListState();
}

class _SocialListState extends State<SocialList> {
  int page = 0;
  late Future<Json> data;
  @override
  void initState() {
    super.initState();
    data = load();
  }

  Future<Json> load() async {
    final api = widget.api, k = widget.kind;
    if (k == 'visitors')
      return Map<String, dynamic>.from(
        await api.rpc('profile_visitors', {
          'p_action': 'list',
          'p_target': null,
          'p_page': page,
        }),
      );
    final List<Json> links = k == 'friends'
        ? await api.db
              .from('friendships')
              .select('user_a,user_b')
              .eq('status', 'accepted')
              .or('user_a.eq.${api.uid},user_b.eq.${api.uid}')
              .order('created_at', ascending: false)
              .range(page * 25, page * 25 + 24)
        : await api.db
              .from('follows')
              .select('follower_id,following_id')
              .eq(k == 'followers' ? 'following_id' : 'follower_id', api.uid)
              .order('created_at', ascending: false)
              .range(page * 25, page * 25 + 24);
    final ids = links
        .map(
          (r) => k == 'friends'
              ? (r['user_a'] == api.uid ? r['user_b'] : r['user_a'])
              : r[k == 'followers' ? 'follower_id' : 'following_id'],
        )
        .toList();
    final people = ids.isEmpty
        ? <Json>[]
        : await api.db
              .from('profiles')
              .select('id,display_name,avatar_url,username,public_id')
              .inFilter('id', ids);
    return {'people': people, 'more': ids.length == 25};
  }

  void reload() => setState(() => data = load());
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.kind[0].toUpperCase() + widget.kind.substring(1)),
    ),
    body: FutureBuilder<Json>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: reload);
        if (!s.hasData) return const Loading();
        if (s.data!['locked'] == true)
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Visitor profiles unlock with VIP III or Aristocracy III and above.',
              ),
            ),
          );
        final rows = (s.data!['people'] as List).cast<Json>();
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (widget.kind == 'visitors')
              const Text('Recent profile visitors · 30 days'),
            if (rows.isEmpty)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Text('Nobody here yet.'),
              ),
            for (final r in rows)
              ListTile(
                leading: Avatar(member: Member.fromJson(r)),
                title: Text(r['display_name']),
                subtitle: Text('@${r['username']} · ${r['public_id']}'),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        MemberPage(api: widget.api, target: r['id']),
                  ),
                ),
              ),
            if (page > 0)
              TextButton(
                onPressed: () {
                  page--;
                  reload();
                },
                child: const Text('Previous'),
              ),
            if (s.data!['more'] == true || rows.length == 25)
              TextButton(
                onPressed: () {
                  page++;
                  reload();
                },
                child: const Text('Next'),
              ),
          ],
        );
      },
    ),
  );
}
