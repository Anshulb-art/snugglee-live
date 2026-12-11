import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class PrivacySettings extends StatefulWidget {
  final SnuggleeApi api;
  const PrivacySettings({super.key, required this.api});
  @override
  State<PrivacySettings> createState() => _PrivacySettingsState();
}

class _PrivacySettingsState extends State<PrivacySettings> {
  Json? prefs;
  bool failed = false, busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final row = await widget.api.db
          .from('user_preferences')
          .select(
            'allow_messages_from,allow_friend_requests,show_online_status,show_gift_activity,profile_visibility',
          )
          .eq('user_id', widget.api.uid)
          .single();
      if (mounted)
        setState(() {
          prefs = row;
          failed = false;
        });
    } catch (_) {
      if (mounted) setState(() => failed = true);
    }
  }

  Future<void> save() async {
    if (busy || prefs == null) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.db
          .from('user_preferences')
          .update({
            ...prefs!,
            'updated_at': DateTime.now().toUtc().toIso8601String(),
          })
          .eq('user_id', widget.api.uid);
      if (mounted) Navigator.pop(context);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Privacy settings')),
    body: failed
        ? Failure(retry: load)
        : prefs == null
        ? const Loading()
        : SafeArea(
            child: ListView(
              padding: const EdgeInsets.all(22),
              children: [
                const Text(
                  'Who can message me',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final value in ['everyone', 'friends', 'nobody'])
                      ChoiceChip(
                        label: Text(value),
                        selected: prefs!['allow_messages_from'] == value,
                        onSelected: busy
                            ? null
                            : (_) => setState(
                                () => prefs!['allow_messages_from'] = value,
                              ),
                      ),
                  ],
                ),
                const SizedBox(height: 24),
                const Text(
                  'Who can view my profile',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final value in ['everyone', 'followers', 'friends'])
                      ChoiceChip(
                        label: Text(value),
                        selected: prefs!['profile_visibility'] == value,
                        onSelected: busy
                            ? null
                            : (_) => setState(
                                () => prefs!['profile_visibility'] = value,
                              ),
                      ),
                  ],
                ),
                for (final entry in {
                  'allow_friend_requests': 'Allow friend requests',
                  'show_online_status': 'Show online status',
                  'show_gift_activity': 'Show gift activity',
                }.entries)
                  SwitchListTile(
                    title: Text(entry.value),
                    value: prefs![entry.key] == true,
                    onChanged: busy
                        ? null
                        : (v) => setState(() => prefs![entry.key] = v),
                  ),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: busy ? null : save,
                  child: Text(busy ? 'Saving…' : 'Save preferences'),
                ),
              ],
            ),
          ),
  );
}

class Transactions extends StatefulWidget {
  final SnuggleeApi api;
  const Transactions({super.key, required this.api});
  @override
  State<Transactions> createState() => _TransactionsState();
}

class _TransactionsState extends State<Transactions> {
  late Future<List<Json>> data;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = widget.api.db
        .from('wallet_ledger')
        .select('id,currency,amount,balance_after,reason,created_at')
        .eq('user_id', widget.api.uid)
        .order('created_at', ascending: false)
        .limit(250);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Transactions')),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        if (s.data!.isEmpty)
          return const Center(
            child: Text('Your wallet activity will appear here.'),
          );
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: s.data!.length,
          separatorBuilder: (_, i) => const Divider(),
          itemBuilder: (c, i) {
            final row = s.data![i];
            final amount = num.tryParse('${row['amount']}') ?? 0;
            return ListTile(
              title: Text('${row['reason']}'.replaceAll('_', ' ')),
              subtitle: Text(
                '${row['created_at']}\nBalance: ${row['balance_after']} ${row['currency']}',
              ),
              isThreeLine: true,
              trailing: Text(
                '${amount > 0 ? '+' : ''}$amount',
                style: TextStyle(
                  color: amount > 0 ? gold : Colors.white70,
                  fontWeight: FontWeight.bold,
                ),
              ),
            );
          },
        );
      },
    ),
  );
}

class BadgeCollection extends StatefulWidget {
  final SnuggleeApi api;
  const BadgeCollection({super.key, required this.api});
  @override
  State<BadgeCollection> createState() => _BadgeCollectionState();
}

class _BadgeCollectionState extends State<BadgeCollection> {
  late Future<List<dynamic>> data;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = Future.wait<dynamic>([
      widget.api.db
          .from('badge_catalog')
          .select()
          .eq('active', true)
          .order('name'),
      widget.api.db
          .from('user_badges')
          .select('badge_id,equipped,source')
          .eq('user_id', widget.api.uid),
    ]);
  }

  Future<void> equip(Json badge, bool equipped) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.rpc('equip_member_style', {
        'p_kind': 'badge',
        'p_item': badge['id'],
        'p_equip': !equipped,
      });
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Badge collection')),
    body: FutureBuilder<List<dynamic>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        final owned = {
          for (final row in s.data![1] as List) row['badge_id']: row,
        };
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            const Text('Your earned identity. Equip one featured badge.'),
            const SizedBox(height: 20),
            for (final badge in s.data![0] as List)
              JewelCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          owned.containsKey(badge['id'])
                              ? Icons.workspace_premium
                              : Icons.lock_outline,
                          color: gold,
                          size: 42,
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Text(
                            badge['name'],
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(badge['description'] ?? ''),
                    Text(
                      '${badge['rarity']}'.toUpperCase(),
                      style: const TextStyle(color: gold, letterSpacing: 2),
                    ),
                    if (owned.containsKey(badge['id']))
                      FilledButton(
                        onPressed: busy
                            ? null
                            : () => equip(
                                Map<String, dynamic>.from(badge),
                                owned[badge['id']]['equipped'] == true,
                              ),
                        child: Text(
                          owned[badge['id']]['equipped'] == true
                              ? 'Unequip'
                              : 'Equip',
                        ),
                      )
                    else
                      const Padding(
                        padding: EdgeInsets.only(top: 12),
                        child: Text('Not earned yet'),
                      ),
                  ],
                ),
              ),
          ],
        );
      },
    ),
  );
}
