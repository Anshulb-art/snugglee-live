import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:purchases_flutter/purchases_flutter.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class StoreItem {
  final Json mapping;
  final StoreProduct product;
  StoreItem(this.mapping, this.product);
}

/// All billing operations serialize identity binding with the store action.
/// Server webhooks remain the only source of wallet credits and VIP status.
class StoreBilling {
  static Future<void> _tail = Future.value();
  final SnuggleeApi api;
  final String user;
  StoreBilling(this.api) : user = api.uid;
  Future<T> serialized<T>(Future<T> Function() work) {
    final result = _tail.then((_) => work());
    _tail = result.then<void>((_) {}, onError: (Object _, StackTrace __) {});
    return result;
  }

  Future<void> identify() async {
    final auth = await api.db.auth.getUser();
    if (auth.user?.id != user || api.db.auth.currentUser?.id != user)
      throw StateError('Sign in again');
    final status = await api.db.functions.invoke(
      'billing-status',
      body: <String, dynamic>{},
    );
    if (status.status != 200 || status.data?['error'] != null)
      throw StateError('Purchases unavailable');
    const key = String.fromEnvironment('REVENUECAT_ANDROID_KEY');
    if (!key.startsWith('goog_'))
      throw StateError('Store configuration unavailable');
    if (await Purchases.isConfigured) {
      if (await Purchases.appUserID != user) await Purchases.logIn(user);
    } else {
      await Purchases.configure(PurchasesConfiguration(key)..appUserID = user);
    }
    if (api.db.auth.currentUser?.id != user)
      throw StateError('Account changed');
  }

  Future<List<StoreItem>?> catalog() => serialized(() async {
    final catalog = await api.release('billing_catalog');
    if (catalog['settings']?['billing_enabled'] != true) return null;
    await identify();
    final mappings = List<dynamic>.from(
      catalog['products'] ?? [],
    ).where((m) => m['store'] == 'PLAY_STORE').toList();
    final items = <StoreItem>[];
    for (final kind in ['coins', 'vip']) {
      final group = mappings.where((m) => m['kind'] == kind).toList();
      if (group.isEmpty) continue;
      final products = await Purchases.getProducts(
        group.map<String>((m) => m['product_id'] as String).toList(),
        productCategory: kind == 'coins'
            ? ProductCategory.nonSubscription
            : ProductCategory.subscription,
      );
      for (final product in products) {
        final mapping = group
            .where((m) => m['product_id'] == product.identifier)
            .firstOrNull;
        if (mapping != null)
          items.add(StoreItem(Map<String, dynamic>.from(mapping), product));
      }
    }
    return items;
  });
  Future<void> buy(StoreItem item) => serialized(() async {
    await identify();
    await Purchases.purchase(PurchaseParams.storeProduct(item.product));
  });
  Future<void> restore() => serialized(() async {
    await identify();
    await Purchases.restorePurchases();
  });
}

class StorePage extends StatefulWidget {
  final SnuggleeApi api;
  const StorePage({super.key, required this.api});
  @override
  State<StorePage> createState() => _StorePageState();
}

class _StorePageState extends State<StorePage> {
  late StoreBilling billing;
  List<StoreItem> items = [];
  bool loading = true, failed = false, enabled = false, busy = false;
  @override
  void initState() {
    super.initState();
    billing = StoreBilling(widget.api);
    load();
  }

  Future<void> load() async {
    try {
      final result = await billing.catalog();
      if (mounted)
        setState(() {
          enabled = result != null;
          items = result ?? [];
          failed = false;
        });
    } catch (_) {
      if (mounted) setState(() => failed = true);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> act(Future<void> Function() task) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await task();
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Store request completed. Your balance or membership updates after verification.',
            ),
          ),
        );
    } on PlatformException catch (e) {
      if (PurchasesErrorHelper.getErrorCode(e) !=
              PurchasesErrorCode.purchaseCancelledError &&
          mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(safeFailure(e))));
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(safeFailure(e))));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Coins & VIP')),
    body: loading
        ? const Loading()
        : failed
        ? Failure(retry: load)
        : SafeArea(
            child: ListView(
              padding: const EdgeInsets.all(22),
              children: [
                if (!enabled)
                  const JewelCard(
                    child: Text(
                      'Purchases are coming soon. Your existing items and balances remain available.',
                    ),
                  ),
                if (enabled && items.isEmpty)
                  const Text(
                    'No store products are available for this account yet.',
                  ),
                for (final item in items)
                  JewelCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item.product.title,
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(item.product.description),
                        if (item.mapping['kind'] == 'coins')
                          Text(
                            '${item.mapping['coins']} coins + ${item.mapping['bonus_coins'] ?? 0} bonus',
                            style: const TextStyle(color: gold),
                          ),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: busy
                              ? null
                              : () => act(() => billing.buy(item)),
                          child: Text(item.product.priceString),
                        ),
                        if (item.mapping['kind'] == 'vip')
                          const Text(
                            'Subscription terms and renewal price are shown by Google Play before confirmation.',
                          ),
                      ],
                    ),
                  ),
                TextButton(
                  onPressed: busy ? null : () => act(billing.restore),
                  child: const Text('Restore purchases'),
                ),
              ],
            ),
          ),
  );
}
