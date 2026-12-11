import '../ui/gift_art.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class GiftRequests {
  static bool busy = false;
  static const storage = MethodChannel('snugglee/device');
  static Future<void> send(
    SnuggleeApi api,
    String room,
    String recipient,
    String gift,
    int quantity,
  ) async {
    if (busy) throw StateError('Gift already pending');
    busy = true;
    try {
      final user = api.uid,
          key = 'gift.${api.uid}.$room.$recipient.$gift.$quantity';
      final prior = await storage.invokeMethod<String>('giftRequest', {
        'key': key,
      });
      final request = prior ?? const Uuid().v4();
      await storage.invokeMethod('giftRequest', {'key': key, 'value': request});
      if (api.db.auth.currentUser?.id != user)
        throw StateError('Account changed');
      // An uncertain network result preserves the key across app restarts.
      final result = await api.db.functions.invoke(
        'send-room-gift',
        body: {
          'roomId': room,
          'recipientId': recipient,
          'giftId': gift,
          'quantity': quantity,
          'requestKey': request,
        },
      );
      if (result.status != 200 || result.data?['error'] != null)
        throw StateError('Gift not confirmed');
      await storage.invokeMethod('giftRequest', {'key': key, 'value': ''});
    } finally {
      busy = false;
    }
  }
}

class GiftShop extends StatefulWidget {
  final SnuggleeApi api;
  final String roomId;
  final Member recipient;
  const GiftShop({
    super.key,
    required this.api,
    required this.roomId,
    required this.recipient,
  });
  @override
  State<GiftShop> createState() => _GiftShopState();
}

class _GiftShopState extends State<GiftShop> {
  late Future<List<Json>> data;
  bool busy = false;
  int quantity = 1;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = widget.api.db
        .from('gift_catalog')
        .select()
        .eq('active', true)
        .order('coin_price');
  }

  Future<void> send(Json item) async {
    if (busy) return;
    final currency = item['crystal_price'] != null ? 'crystals' : 'coins';
    final total =
        ((item['crystal_price'] ?? item['coin_price']) as num? ?? 0) * quantity;
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Send this gift?'),
        content: Text(
          '${item['name']} × $quantity\nTo ${widget.recipient.name}\n$total $currency',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Send gift'),
          ),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    setState(() => busy = true);
    await perform(context, () async {
      await GiftRequests.send(
        widget.api,
        widget.roomId,
        widget.recipient.id,
        item['id'],
        quantity,
      );
      if (mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gift delivered.')));
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('Gift ${widget.recipient.name}')),
    body: Column(
      children: [
        Wrap(
          spacing: 8,
          children: [
            for (final n in [1, 5, 10])
              ChoiceChip(
                label: Text('× $n'),
                selected: quantity == n,
                onSelected: busy ? null : (_) => setState(() => quantity = n),
              ),
          ],
        ),
        Expanded(
          child: FutureBuilder<List<Json>>(
            future: data,
            builder: (c, s) {
              if (s.hasError) return Failure(retry: () => setState(reload));
              if (!s.hasData) return const Loading();
              return ListView(
                padding: const EdgeInsets.all(22),
                children: [
                  for (final r in s.data!)
                    JewelCard(
                      child: ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: GiftArt(
                          kind: r['artwork_key'] ?? 'unknown',
                          size: 56,
                        ),
                        title: Text(r['name']),
                        subtitle: Text(
                          '${r['crystal_price'] ?? r['coin_price']} ${r['crystal_price'] != null ? 'crystals' : 'coins'} each',
                        ),
                        trailing: FilledButton(
                          onPressed: busy ? null : () => send(r),
                          child: const Text('Send'),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ],
    ),
  );
}
