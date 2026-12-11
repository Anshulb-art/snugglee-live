import '../ui/gift_art.dart';
import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import '../ui/entrance.dart';

class ProfileCollection extends StatefulWidget {
  final SnuggleeApi api;
  final String user;
  const ProfileCollection({super.key, required this.api, required this.user});
  @override
  State<ProfileCollection> createState() => _ProfileCollectionState();
}

class _ProfileCollectionState extends State<ProfileCollection> {
  late Future<List<List<Json>>> items;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    items = Future.wait([
      widget.api.db
          .from('user_cosmetics')
          .select('cosmetic_id,equipped,expires_at,cosmetics(type,sku,name)')
          .eq('user_id', widget.user)
          .or(
            'expires_at.is.null,expires_at.gt.${DateTime.now().toUtc().toIso8601String()}',
          ),
      widget.api.db
          .from('user_badges')
          .select('badge_id,badge_catalog(name)')
          .eq('user_id', widget.user)
          .eq('equipped', true),
      widget.api.db
          .from('gift_receipts')
          .select('id,quantity,gift_catalog(name,artwork_key)')
          .eq('recipient_id', widget.user)
          .order('created_at', ascending: false)
          .limit(12),
    ]);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<List<Json>>>(
    future: items,
    builder: (c, s) {
      if (s.hasError)
        return TextButton(
          onPressed: () => setState(load),
          child: const Text('Retry collection'),
        );
      if (!s.hasData) return const SizedBox.shrink();
      final entrances = s.data![0]
          .where((r) => r['cosmetics']?['type'] == 'entrance')
          .toList();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (s.data![1].isNotEmpty)
            JewelCard(
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final b in s.data![1])
                    Chip(
                      avatar: const Icon(Icons.workspace_premium, color: gold),
                      label: Text(b['badge_catalog']?['name'] ?? 'Badge'),
                    ),
                ],
              ),
            ),
          if (entrances.isNotEmpty)
            JewelCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Entrances & mounts',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 12),
                  for (final r in entrances)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.auto_awesome, color: gold),
                      title: Text(r['cosmetics']['name']),
                      subtitle: Text(
                        '${r['equipped'] == true ? 'Equipped · ' : ''}${r['expires_at'] == null ? 'Permanent' : 'Expires ${DateTime.parse(r['expires_at']).toLocal().toString().substring(0, 10)}'}',
                      ),
                      trailing:
                          entranceAsset(
                                '${r['cosmetics']['sku']} ${r['cosmetics']['name']}',
                              ) ==
                              null
                          ? null
                          : IconButton(
                              tooltip: 'Preview entrance',
                              icon: const Icon(Icons.play_circle_outline),
                              onPressed: () => showDialog(
                                context: context,
                                builder: (c) => Dialog(
                                  child: SizedBox(
                                    height: 420,
                                    child: Stack(
                                      children: [
                                        Positioned.fill(
                                          child: EntrancePlayer(
                                            asset: entranceAsset(
                                              '${r['cosmetics']['sku']} ${r['cosmetics']['name']}',
                                            )!,
                                            onComplete: () => Navigator.pop(c),
                                          ),
                                        ),
                                        Positioned(
                                          top: 0,
                                          right: 0,
                                          child: IconButton(
                                            tooltip: 'Close preview',
                                            onPressed: () => Navigator.pop(c),
                                            icon: const Icon(Icons.close),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                    ),
                ],
              ),
            ),
          if (s.data![2].isNotEmpty)
            JewelCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Recent gifts',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  for (final g in s.data![2])
                    ListTile(
                      leading: GiftArt(
                        kind: g['gift_catalog']?['artwork_key'] ?? 'unknown',
                        size: 48,
                      ),
                      title: Text(g['gift_catalog']?['name'] ?? 'Gift'),
                      trailing: Text('×${g['quantity']}'),
                    ),
                ],
              ),
            ),
        ],
      );
    },
  );
}
