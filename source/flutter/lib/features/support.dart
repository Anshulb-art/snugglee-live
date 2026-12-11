import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class SupportPage extends StatefulWidget {
  final SnuggleeApi api;
  const SupportPage({super.key, required this.api});
  @override
  State<SupportPage> createState() => _SupportPageState();
}

class _SupportPageState extends State<SupportPage> {
  final subject = TextEditingController(), message = TextEditingController();
  late Future<dynamic> tickets;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    tickets = widget.api.release('support_list');
  }

  @override
  void dispose() {
    subject.dispose();
    message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Contact support')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const Text(
            'Describe the problem. Never include passwords, login codes, bank details or identity documents.',
          ),
          const SizedBox(height: 20),
          TextField(
            controller: subject,
            maxLength: 100,
            decoration: const InputDecoration(labelText: 'Subject'),
          ),
          TextField(
            controller: message,
            maxLength: 4000,
            maxLines: 5,
            decoration: const InputDecoration(labelText: 'How can we help?'),
          ),
          FilledButton(
            onPressed: busy
                ? null
                : () async {
                    if (subject.text.trim().length < 3 ||
                        message.text.trim().length < 5)
                      return;
                    setState(() => busy = true);
                    await perform(context, () async {
                      await widget.api.release('support_create', {
                        'subject': subject.text.trim(),
                        'message': message.text.trim(),
                      });
                      subject.clear();
                      message.clear();
                      if (mounted) setState(load);
                    });
                    if (mounted) setState(() => busy = false);
                  },
            child: Text(busy ? 'Sending…' : 'Send to support'),
          ),
          const SizedBox(height: 24),
          const Text('Your requests', style: TextStyle(fontSize: 22)),
          FutureBuilder<dynamic>(
            future: tickets,
            builder: (c, s) {
              if (s.hasError) return Failure(retry: () => setState(load));
              if (!s.hasData) return const Loading();
              return Column(
                children: [
                  for (final r in s.data as List)
                    JewelCard(
                      child: ListTile(
                        title: Text(r['subject']),
                        subtitle: Text(r['status'] ?? 'open'),
                      ),
                    ),
                ],
              );
            },
          ),
        ],
      ),
    ),
  );
}

class SafetyPage extends StatefulWidget {
  final SnuggleeApi api;
  const SafetyPage({super.key, required this.api});
  @override
  State<SafetyPage> createState() => _SafetyPageState();
}

class _SafetyPageState extends State<SafetyPage> {
  late Future<List<Json>> blocked;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    blocked = widget.api.db
        .from('user_blocks')
        .select('blocked_id')
        .eq('blocker_id', widget.api.uid);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Blocked accounts')),
    body: FutureBuilder<List<Json>>(
      future: blocked,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(load));
        if (!s.hasData) return const Loading();
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (s.data!.isEmpty) const Text('You have not blocked anyone.'),
            for (final row in s.data!)
              BlockedMember(
                api: widget.api,
                id: row['blocked_id'],
                onChanged: () => setState(load),
              ),
          ],
        );
      },
    ),
  );
}

class BlockedMember extends StatelessWidget {
  final SnuggleeApi api;
  final String id;
  final VoidCallback onChanged;
  const BlockedMember({
    super.key,
    required this.api,
    required this.id,
    required this.onChanged,
  });
  @override
  Widget build(BuildContext context) => FutureBuilder<Json?>(
    future: api.db
        .from('profiles')
        .select('display_name,public_id')
        .eq('id', id)
        .maybeSingle(),
    builder: (c, s) => ListTile(
      title: Text(s.data?['display_name'] ?? 'Blocked member'),
      subtitle: s.data?['public_id'] == null
          ? null
          : Text('ID ${s.data!['public_id']}'),
      trailing: TextButton(
        onPressed: () => perform(context, () async {
          await api.release('block', {'userId': id, 'blocked': false});
          onChanged();
        }),
        child: const Text('Unblock'),
      ),
    ),
  );
}
