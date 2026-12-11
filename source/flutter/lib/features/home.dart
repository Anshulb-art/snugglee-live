import 'social_list.dart';
import 'owner_security.dart';
import 'profile_collection.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'room.dart';
import 'social.dart';
import 'staff.dart';
import 'account.dart';
import 'billing.dart';
import 'progression.dart';
import 'membership.dart';
import 'events.dart';
import 'profile.dart';
import 'moments.dart';
import 'support.dart';
import 'notifications.dart';

class HomeShell extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  final Future<void> Function() refresh;
  const HomeShell({
    super.key,
    required this.api,
    required this.me,
    required this.refresh,
  });
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int tab = 0;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: IndexedStack(
        index: tab,
        children: [
          Discover(api: widget.api, me: widget.me),
          Inbox(api: widget.api, me: widget.me),
          MyProfile(api: widget.api, me: widget.me, refresh: widget.refresh),
        ],
      ),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: tab,
      onDestinationSelected: (v) => setState(() => tab = v),
      destinations: const [
        NavigationDestination(icon: Icon(Icons.graphic_eq), label: 'Live'),
        NavigationDestination(
          icon: Icon(Icons.chat_bubble_outline),
          label: 'Chats',
        ),
        NavigationDestination(icon: Icon(Icons.person_outline), label: 'Me'),
      ],
    ),
  );
}

class Discover extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const Discover({super.key, required this.api, required this.me});
  @override
  State<Discover> createState() => _DiscoverState();
}

class _DiscoverState extends State<Discover> {
  late Future<List<Json>> data;
  String category = 'All';
  @override
  void initState() {
    super.initState();
    data = widget.api.rooms();
  }

  Future<void> refresh() async {
    setState(() => data = widget.api.rooms());
    await data;
  }

  void open(String id) => Navigator.push(
    context,
    MaterialPageRoute(
      builder: (_) => RoomPage(api: widget.api, me: widget.me, id: id),
    ),
  );
  Future<void> create() async {
    final name = await askText(context, 'Name your room');
    if (name == null || name.isEmpty || !mounted) return;
    await perform(context, () async {
      final result = await widget.api.roomAction(null, 'create', {
        'name': name,
        'description': '',
        'language': 'en',
        'theme': 'midnight',
        'seats': 9,
        'private': false,
        'password': '',
        'games': true,
        'gifts': true,
      });
      if (mounted) open(result['roomId'] as String);
    });
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: refresh,
    child: CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 18, 22, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Brand(size: 48),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Text(
                        'Snugglee',
                        style: TextStyle(
                          fontSize: 27,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Notifications',
                      onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              NotificationsPage(api: widget.api, me: widget.me),
                        ),
                      ),
                      icon: const Icon(Icons.notifications_none),
                    ),
                  ],
                ),
                const SizedBox(height: 24),
                const Text(
                  'MAKE ROOM FOR CONNECTION',
                  style: TextStyle(
                    color: gold,
                    fontSize: 10,
                    letterSpacing: 2.5,
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Find your\nkind of people.',
                  style: TextStyle(
                    fontSize: 36,
                    height: 1.1,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 22),
                JewelCard(
                  child: Row(
                    children: [
                      const Icon(Icons.mic_rounded, color: gold, size: 38),
                      const SizedBox(width: 16),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Your voice belongs here',
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 17,
                              ),
                            ),
                            Text(
                              'Start something worth staying for.',
                              style: TextStyle(color: Colors.white60),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: create,
                        tooltip: 'Create room',
                        icon: const Icon(
                          Icons.add_circle,
                          color: gold,
                          size: 36,
                        ),
                      ),
                    ],
                  ),
                ),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final c in ['All', 'Social', 'Music', 'Games'])
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(c),
                            selected: category == c,
                            onSelected: (_) => setState(() => category = c),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        ),
        FutureBuilder<List<Json>>(
          future: data,
          builder: (context, snapshot) {
            if (snapshot.hasError)
              return SliverFillRemaining(child: Failure(retry: refresh));
            if (!snapshot.hasData)
              return const SliverFillRemaining(child: Loading());
            final rows = snapshot.data!
                .where((r) => category == 'All' || r['category'] == category)
                .toList();
            if (rows.isEmpty)
              return const SliverFillRemaining(
                child: Center(
                  child: Text(
                    'No rooms here yet. Start the first conversation.',
                  ),
                ),
              );
            return SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 22),
              sliver: SliverList.builder(
                itemCount: rows.length,
                itemBuilder: (context, i) {
                  final r = rows[i];
                  return InkWell(
                    borderRadius: BorderRadius.circular(26),
                    onTap: () => open(r['id']),
                    child: JewelCard(
                      child: Row(
                        children: [
                          Container(
                            width: 64,
                            height: 72,
                            decoration: BoxDecoration(
                              color: violet.withAlpha(35),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: const Icon(
                              Icons.graphic_eq,
                              color: gold,
                              size: 34,
                            ),
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  r['category'] ?? 'Social',
                                  style: const TextStyle(
                                    color: gold,
                                    fontSize: 11,
                                    letterSpacing: 1,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  r['name'] ?? 'Live room',
                                  maxLines: 2,
                                  style: const TextStyle(
                                    fontSize: 19,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  'Room #${r['room_id']}',
                                  style: const TextStyle(
                                    color: Colors.white54,
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Icon(
                            Icons.chevron_right,
                            color: Colors.white38,
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            );
          },
        ),
      ],
    ),
  );
}

class MyProfile extends StatelessWidget {
  final SnuggleeApi api;
  final Member me;
  final Future<void> Function() refresh;
  const MyProfile({
    super.key,
    required this.api,
    required this.me,
    required this.refresh,
  });
  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(22),
    children: [
      ProfileHeader(member: me),
      FilledButton.icon(
        icon: const Icon(Icons.edit_outlined),
        label: const Text('Edit profile'),
        onPressed: () async {
          await Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => EditProfile(api: api, member: me),
            ),
          );
          await refresh();
        },
      ),
      Wrap(
        children: [
          for (final kind in ['following', 'followers', 'friends', 'visitors'])
            TextButton(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => SocialList(api: api, kind: kind),
                ),
              ),
              child: Text(kind[0].toUpperCase() + kind.substring(1)),
            ),
        ],
      ),
      ProfileDetails(api: api, member: me),
      ProfileCollection(api: api, user: me.id),
      ListTile(
        leading: const Icon(Icons.notifications_outlined),
        title: const Text('Notifications'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => NotificationsPage(api: api, me: me),
          ),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.photo_library_outlined),
        title: const Text('Moments'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => Moments(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.support_agent),
        title: const Text('Contact support'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => SupportPage(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.block),
        title: const Text('Blocked accounts'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => SafetyPage(api: api)),
        ),
      ),

      ListTile(
        leading: const Icon(Icons.account_balance_wallet_outlined),
        title: const Text('Wallet'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => DataPage(
              api: api,
              title: 'Wallet',
              table: 'wallets',
              userColumn: 'user_id',
            ),
          ),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.shopping_bag_outlined),
        title: const Text('Coins & VIP'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => StorePage(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.auto_awesome_outlined),
        title: const Text('Style studio'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => StyleStudio(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.emoji_events_outlined),
        title: const Text('Achievements'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => Achievements(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.leaderboard_outlined),
        title: const Text('Rankings'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => Rankings(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.group_add_outlined),
        title: const Text('Invite your people'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => Referral(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.workspace_premium),
        title: const Text('Badges'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => BadgeCollection(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.receipt_long),
        title: const Text('Transactions'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => Transactions(api: api)),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.shield_outlined),
        title: const Text('Privacy settings'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => PrivacySettings(api: api)),
        ),
      ),
      if (me.owner)
        ListTile(
          leading: const Icon(Icons.admin_panel_settings),
          title: const Text('Manage super admins'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => StaffSlots(api: api, me: me),
            ),
          ),
        ),
      if (me.owner)
        ListTile(
          leading: const Icon(Icons.security),
          title: const Text('Account security'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => OwnerSecurity(api: api, me: me),
            ),
          ),
        ),
      if (me.owner)
        ListTile(
          leading: const Icon(Icons.insights),
          title: const Text('Owner analytics'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => Analytics(api: api, me: me),
            ),
          ),
        ),
      for (final kind in ['vip', 'aristocracy'])
        ListTile(
          leading: const Icon(Icons.diamond_outlined),
          title: Text(kind == 'vip' ? 'VIP rewards' : 'Aristocracy'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => Membership(api: api, me: me, kind: kind),
            ),
          ),
        ),
      ListTile(
        leading: const Icon(Icons.event_outlined),
        title: const Text('Community events'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => Events(api: api, me: me),
          ),
        ),
      ),
      for (final page in ['privacy', 'terms', 'community', 'support'])
        ListTile(
          title: Text(
            {
              'privacy': 'Privacy policy',
              'terms': 'Terms of service',
              'community': 'Community guidelines',
              'support': 'Help & support',
            }[page]!,
          ),
          trailing: const Icon(Icons.open_in_new, size: 18),
          onTap: () =>
              launchUrl(Uri.parse('https://snuggleeliveapp.com/$page')),
        ),
      ListTile(
        title: const Text('Delete account'),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => DeleteAccount(api: api)),
        ),
      ),
      ListTile(
        title: const Text('Sign out'),
        onTap: () => perform(context, () => api.db.auth.signOut()),
      ),
    ],
  );
}

class DataPage extends StatefulWidget {
  final SnuggleeApi api;
  final String title, table, userColumn;
  const DataPage({
    super.key,
    required this.api,
    required this.title,
    required this.table,
    required this.userColumn,
  });
  @override
  State<DataPage> createState() => _DataPageState();
}

class _DataPageState extends State<DataPage> {
  late Future<List<Json>> data;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = widget.api.db
        .from(widget.table)
        .select()
        .eq(widget.userColumn, widget.api.uid)
        .limit(100);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.title)),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            if (s.data!.isEmpty) const Text('Nothing here yet.'),
            for (final row in s.data!)
              JewelCard(
                child: widget.table == 'wallets'
                    ? Column(
                        children: [
                          for (final key in ['coins', 'diamonds', 'crystals'])
                            ListTile(
                              title: Text(key.toUpperCase()),
                              trailing: Text(
                                '${row[key] ?? 0}',
                                style: const TextStyle(
                                  color: gold,
                                  fontSize: 24,
                                ),
                              ),
                            ),
                        ],
                      )
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            row['title'] ?? 'Snugglee',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: 8),
                          Text(row['body'] ?? row['message'] ?? ''),
                        ],
                      ),
              ),
          ],
        );
      },
    ),
  );
}

class Analytics extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const Analytics({super.key, required this.api, required this.me});
  @override
  State<Analytics> createState() => _AnalyticsState();
}

class _AnalyticsState extends State<Analytics> {
  late Future<dynamic> data;
  @override
  void initState() {
    super.initState();
    data = widget.me.owner
        ? widget.api.rpc('owner_analytics', {})
        : Future.value(null);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Owner analytics')),
    body: !widget.me.owner
        ? const Center(child: Text('Owner access only'))
        : FutureBuilder<dynamic>(
            future: data,
            builder: (c, s) {
              if (s.hasError)
                return Failure(
                  retry: () => setState(
                    () => data = widget.api.rpc('owner_analytics', {}),
                  ),
                );
              if (!s.hasData) return const Loading();
              const labels = {
                'users': 'Registered accounts',
                'liveRooms': 'Live rooms',
                'roomsJoined': 'Room joins',
                'roomMessages': 'Room messages',
                'directMessages': 'Direct messages',
                'giftsSent': 'Gifts sent',
                'giftCoins': 'Virtual gift coin value',
              };
              return ListView(
                padding: const EdgeInsets.all(22),
                children: [
                  const Text(
                    'Platform activity. Virtual coin value is not revenue.',
                  ),
                  const SizedBox(height: 16),
                  for (final entry in labels.entries)
                    JewelCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${s.data[entry.key] ?? 0}',
                            style: const TextStyle(fontSize: 34, color: gold),
                          ),
                          Text(entry.value),
                        ],
                      ),
                    ),
                ],
              );
            },
          ),
  );
}

class DeleteAccount extends StatefulWidget {
  final SnuggleeApi api;
  const DeleteAccount({super.key, required this.api});
  @override
  State<DeleteAccount> createState() => _DeleteAccountState();
}

class _DeleteAccountState extends State<DeleteAccount> {
  bool busy = false;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Delete account')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const Text(
            'This permanently deletes your profile, owned media and account access. You will lose virtual items and balances. Required transaction and safety records may be retained under the privacy policy. Cancel store subscriptions separately. Sign in again first if your sign-in is older than 15 minutes.',
          ),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: busy
                ? null
                : () async {
                    final value = await askText(
                      context,
                      'Type DELETE to permanently delete',
                    );
                    if (value != 'DELETE' || !mounted) return;
                    setState(() => busy = true);
                    await perform(context, () async {
                      final response = await widget.api.db.functions.invoke(
                        'delete-account',
                        body: {'confirmation': 'DELETE'},
                      );
                      if (response.status != 200 ||
                          response.data?['error'] != null)
                        throw StateError('Deletion not confirmed');
                      await widget.api.db.auth.signOut();
                      if (mounted)
                        Navigator.popUntil(context, (r) => r.isFirst);
                    });
                    if (mounted) setState(() => busy = false);
                  },
            child: const Text('Permanently delete account'),
          ),
        ],
      ),
    ),
  );
}
