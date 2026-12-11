import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class StaffSlots extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const StaffSlots({super.key, required this.api, required this.me});
  @override
  State<StaffSlots> createState() => _StaffSlotsState();
}

class _StaffSlotsState extends State<StaffSlots> {
  late Future<dynamic> data;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = widget.me.owner
        ? widget.api.rpc('platform_staff', {'p_action': 'list'})
        : Future.value([]);
  }

  Future<void> assign(int slot) async {
    final input = await askText(context, 'Member public ID');
    final publicId = int.tryParse(input ?? '');
    if (publicId == null || !mounted || busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      final row = await widget.api.db
          .from('profiles')
          .select('id,display_name,public_id,role')
          .eq('public_id', publicId)
          .single();
      if (!mounted) return;
      final approved = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Assign super admin?'),
          content: Text(
            '${row['display_name']} · ID ${row['public_id']}\n\nThis replaces position $slot. Super admins can moderate and help members, but cannot assign staff or access owner analytics.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Assign'),
            ),
          ],
        ),
      );
      if (approved != true) return;
      await widget.api.rpc('platform_staff', {
        'p_action': 'assign',
        'p_slot': slot,
        'p_user': row['id'],
      });
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  Future<void> revoke(int slot) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Remove super admin?'),
        content: Text(
          'Position $slot will become empty. The member keeps their ordinary account.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (yes != true || !mounted || busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.rpc('platform_staff', {
        'p_action': 'revoke',
        'p_slot': slot,
      });
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Your super admins')),
    body: !widget.me.owner
        ? const Center(child: Text('Owner access only'))
        : FutureBuilder<dynamic>(
            future: data,
            builder: (c, s) {
              if (s.hasError) return Failure(retry: () => setState(reload));
              if (!s.hasData) return const Loading();
              return ListView(
                padding: const EdgeInsets.all(22),
                children: [
                  const Text(
                    'Two trusted positions. Only you can assign or remove them.',
                  ),
                  const SizedBox(height: 20),
                  for (final row in s.data as List)
                    JewelCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'POSITION ${row['slot']}',
                            style: const TextStyle(
                              color: gold,
                              letterSpacing: 2,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            row['displayName'] ?? 'Not assigned',
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          if (row['publicId'] != null)
                            Text('ID ${row['publicId']}'),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 12,
                            children: [
                              FilledButton(
                                onPressed: busy
                                    ? null
                                    : () => assign(row['slot']),
                                child: Text(
                                  row['userId'] == null ? 'Assign' : 'Replace',
                                ),
                              ),
                              if (row['userId'] != null)
                                TextButton(
                                  onPressed: busy
                                      ? null
                                      : () => revoke(row['slot']),
                                  child: const Text('Remove'),
                                ),
                            ],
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
