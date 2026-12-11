import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';

class OwnerSecurity extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const OwnerSecurity({super.key, required this.api, required this.me});
  @override
  State<OwnerSecurity> createState() => _OwnerSecurityState();
}

class _OwnerSecurityState extends State<OwnerSecurity> {
  final reason = TextEditingController(), search = TextEditingController();
  List<dynamic> accounts = [];
  Map<String, dynamic>? detail;
  int page = 0;
  bool busy = false;
  Future<void> load({String? userId, int nextPage = 0}) async {
    if (!widget.me.owner || busy || reason.text.trim().length < 10) return;
    setState(() {
      busy = true;
      detail = null;
      accounts = [];
    });
    await perform(context, () async {
      final result = await widget.api.rpc('owner_account_security', {
        'p_action': userId == null ? 'list' : 'detail',
        'p_payload': {
          'reason': reason.text.trim(),
          if (userId != null) 'userId': userId,
          if (userId == null) ...{
            'search': search.text.trim(),
            'page': nextPage,
          },
        },
      });
      if (!mounted) return;
      setState(() {
        if (userId == null) {
          accounts = result as List;
          page = nextPage;
        } else {
          detail = Map<String, dynamic>.from(result as Map);
        }
      });
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  void dispose() {
    reason.dispose();
    search.dispose();
    super.dispose();
  }

  Widget record(String title, List<String> lines) => JewelCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
        for (final line in lines) SelectableText(line),
      ],
    ),
  );
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Owner account security')),
    body: !widget.me.owner
        ? const Center(child: Text('Owner access only'))
        : SafeArea(
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const Text(
                  'Access is recorded with your reason. Only recorded information is available; no live GPS tracking.',
                ),
                TextField(
                  controller: reason,
                  maxLength: 500,
                  decoration: const InputDecoration(
                    labelText: 'Security or support reason (10+ characters)',
                  ),
                ),
                TextField(
                  controller: search,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: 'Public ID or exact username; blank for all',
                  ),
                ),
                FilledButton(
                  onPressed: busy ? null : () => load(),
                  child: Text(busy ? 'Loading…' : 'Find accounts'),
                ),
                for (final row in accounts)
                  ListTile(
                    title: Text('${row['display_name']}'),
                    subtitle: Text('ID ${row['public_id']} · ${row['role']}'),
                    onTap: busy
                        ? null
                        : () => load(userId: row['id'] as String),
                  ),
                if (accounts.isNotEmpty)
                  Row(
                    children: [
                      TextButton(
                        onPressed: busy || page == 0
                            ? null
                            : () => load(nextPage: page - 1),
                        child: const Text('Previous'),
                      ),
                      Text('Page ${page + 1}'),
                      TextButton(
                        onPressed: busy || accounts.length < 25
                            ? null
                            : () => load(nextPage: page + 1),
                        child: const Text('Next'),
                      ),
                    ],
                  ),
                if (detail != null) ...[
                  record('${detail!['account']['display_name']}', [
                    'ID ${detail!['account']['public_id']} · ${detail!['account']['role']}',
                    'Status: ${detail!['account']['status']}',
                  ]),
                  if (detail!['diagnostics'] != null)
                    record('Device details shared for support', [
                      for (final key in [
                        'platform',
                        'model',
                        'os_version',
                        'app_version',
                        'shared_at',
                        'expires_at',
                      ])
                        '$key: ${detail!['diagnostics'][key]}',
                    ]),
                  const Text('Registered devices'),
                  if ((detail!['devices'] as List).isEmpty)
                    const Text('No device registrations recorded.'),
                  for (final row in detail!['devices'] as List)
                    record('Fingerprint: ${row['fingerprint']}', [
                      'First seen: ${row['created_at']}',
                      'Last seen: ${row['last_seen_at']}',
                    ]),
                  const Text('Recorded sign-ins · last 30 days'),
                  if ((detail!['sessions'] as List).isEmpty)
                    const Text('No recent sign-in records available.'),
                  for (final row in detail!['sessions'] as List)
                    record('IP: ${row['ip_address'] ?? 'Not recorded'}', [
                      'Device agent: ${row['user_agent'] ?? 'Not recorded'}',
                      'Created: ${row['created_at']}',
                      'Updated: ${row['updated_at'] ?? 'Not recorded'}',
                    ]),
                  Text(
                    'Profile country (user-provided): ${detail!['profile_country'] ?? 'Not provided'}',
                  ),
                  Text('${detail!['location_status']}'),
                  const Text(
                    'Fingerprints identify app registrations, not hardware serial numbers. IPs and device agents do not prove identity or physical location.',
                  ),
                ],
              ],
            ),
          ),
  );
}
