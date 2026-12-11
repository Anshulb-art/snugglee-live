import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import '../ui/crest.dart';

class Membership extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  final String kind;
  const Membership({
    super.key,
    required this.api,
    required this.me,
    required this.kind,
  });
  @override
  State<Membership> createState() => _MembershipState();
}

class _MembershipState extends State<Membership> {
  late Future<List<dynamic>> data;
  int selected = 1;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = Future.wait<dynamic>([
      widget.api.db
          .from(widget.kind == 'vip' ? 'vip_tiers' : 'aristocracy_tiers')
          .select()
          .order('tier'),
      widget.api.db
          .from('membership_cosmetics')
          .select(
            'tier,cosmetic_id,cosmetics(id,sku,name,type,description,duration_days,active)',
          )
          .eq('kind', widget.kind)
          .order('tier'),
      widget.api.db
          .from('user_cosmetics')
          .select('cosmetic_id,equipped,expires_at')
          .eq('user_id', widget.api.uid),
      widget.api.db
          .from(widget.kind == 'vip' ? 'vip_memberships' : 'aristocracy_status')
          .select()
          .eq('user_id', widget.api.uid)
          .maybeSingle(),
    ]);
  }

  Future<void> claim(Json reward, Json? owned) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      if (owned == null)
        await widget.api.rpc('claim_membership_cosmetic', {
          'p_kind': widget.kind,
          'p_item': reward['cosmetic_id'],
        });
      else
        await widget.api.rpc('equip_member_style', {
          'p_kind': 'cosmetic',
          'p_item': reward['cosmetic_id'],
          'p_equip': owned['equipped'] != true,
        });
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.kind == 'vip' ? 'VIP collection' : 'Aristocracy'),
    ),
    body: FutureBuilder<List<dynamic>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        final tiers = s.data![0] as List,
            rewards = s.data![1] as List,
            owned = s.data![2] as List,
            status = s.data![3];
        final expiry = DateTime.tryParse('${status?['expires_at']}');
        final current = widget.me.owner
            ? 8
            : expiry != null && !expiry.isAfter(DateTime.now())
            ? 0
            : (status?['tier'] as num?)?.toInt() ?? 0;
        final tier = tiers.where((t) => t['tier'] == selected).firstOrNull;
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            JewelCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TierCrest(
                    tier: current == 0 ? 1 : current,
                    prestige: widget.kind == 'aristocracy',
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'YOUR TIER · $current',
                    style: const TextStyle(color: gold, letterSpacing: 2),
                  ),
                  Text('${status?['lifetime_points'] ?? 0} lifetime points'),
                  if (expiry != null) Text('Valid until ${expiry.toLocal()}'),
                ],
              ),
            ),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final t in tiers)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text('${t['tier']} · ${t['name']}'),
                        selected: selected == t['tier'],
                        onSelected: (_) => setState(() => selected = t['tier']),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Text(
              tier?['name'] ?? 'Collection',
              style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
            ),
            Text('${tier?['required_points'] ?? 0} required points'),
            if (tier?['benefit_summary'] is String)
              Text(tier['benefit_summary']),
            if (tier?['privilege_summary'] is String)
              Text(tier['privilege_summary']),
            const SizedBox(height: 20),
            for (final r in rewards.where(
              (r) => r['tier'] == selected && r['cosmetics']?['active'] == true,
            ))
              Builder(
                builder: (c) {
                  final item = r['cosmetics'];
                  final mine = owned
                      .where(
                        (o) =>
                            o['cosmetic_id'] == r['cosmetic_id'] &&
                            (o['expires_at'] == null ||
                                (DateTime.tryParse(
                                      o['expires_at'],
                                    )?.isAfter(DateTime.now()) ??
                                    false)),
                      )
                      .firstOrNull;
                  return JewelCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item['name'],
                          style: const TextStyle(
                            fontSize: 21,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        Text(item['description'] ?? ''),
                        Text(
                          '${item['type']} · ${item['duration_days'] ?? 'Permanent'}',
                          style: const TextStyle(color: gold),
                        ),
                        FilledButton(
                          onPressed:
                              busy || (mine == null && current < selected)
                              ? null
                              : () => claim(
                                  Map<String, dynamic>.from(r),
                                  mine == null
                                      ? null
                                      : Map<String, dynamic>.from(mine),
                                ),
                          child: Text(
                            mine != null
                                ? (mine['equipped'] == true
                                      ? 'Unequip'
                                      : 'Equip')
                                : current >= selected
                                ? 'Claim reward'
                                : 'Tier locked',
                          ),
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
