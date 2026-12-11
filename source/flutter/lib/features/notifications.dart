import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'room.dart';

class NotificationsPage extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const NotificationsPage({super.key, required this.api, required this.me});
  @override
  State<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends State<NotificationsPage> {
  late Future<List<Json>> data;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    data = widget.api.db
        .from('notifications')
        .select('id,type,title,body,data,read_at,created_at')
        .eq('user_id', widget.api.uid)
        .order('created_at', ascending: false)
        .limit(100);
  }

  Future<void> mark([String? id]) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      var q = widget.api.db
          .from('notifications')
          .update({'read_at': DateTime.now().toUtc().toIso8601String()})
          .eq('user_id', widget.api.uid)
          .isFilter('read_at', null);
      if (id != null) q = q.eq('id', id);
      await q;
      if (mounted) setState(load);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Notifications'),
      actions: [
        TextButton(
          onPressed: busy ? null : () => mark(),
          child: const Text('Mark all read'),
        ),
      ],
    ),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(load));
        if (!s.hasData) return const Loading();
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (s.data!.isEmpty) const Text('You’re all caught up.'),
            for (final row in s.data!)
              JewelCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${row['read_at'] == null ? '• ' : ''}${row['title']}',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    Text(row['body'] ?? ''),
                    if (row['read_at'] == null)
                      TextButton(
                        onPressed: busy ? null : () => mark(row['id']),
                        child: const Text('Mark read'),
                      ),
                    if (row['type'] == 'room_invite' &&
                        RegExp(
                          r'^[a-fA-F0-9-]{36}$',
                        ).hasMatch(row['data']?['roomId'] ?? ''))
                      TextButton(
                        onPressed: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => RoomPage(
                              api: widget.api,
                              me: widget.me,
                              id: row['data']['roomId'],
                            ),
                          ),
                        ),
                        child: const Text('Open invited room'),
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
