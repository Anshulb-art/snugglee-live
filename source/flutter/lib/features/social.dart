import 'profile_collection.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import '../ui/entrance.dart';
import 'friends.dart';
import 'profile.dart';
import '../core/media.dart';
import '../ui/media_view.dart';

class Inbox extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const Inbox({super.key, required this.api, required this.me});
  @override
  State<Inbox> createState() => _InboxState();
}

class _InboxState extends State<Inbox> {
  late Future<List<Json>> data;
  String query = '';
  @override
  void initState() {
    super.initState();
    data = widget.api.inbox();
  }

  Future<void> reload() async {
    setState(() => data = widget.api.inbox());
    await data;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Conversations'),
      actions: [
        IconButton(
          tooltip: 'Friends and requests',
          icon: const Icon(Icons.people_outline),
          onPressed: () => Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => Friends(api: widget.api)),
          ),
        ),
      ],
    ),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: reload);
        if (!s.hasData) return const Loading();
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.all(22),
            children: [
              if (s.data!.isEmpty)
                const Padding(
                  padding: EdgeInsets.only(top: 80),
                  child: Text(
                    'Your conversations will appear here.',
                    textAlign: TextAlign.center,
                  ),
                ),
              for (final row in s.data!)
                if (row['profiles'] != null)
                  Builder(
                    builder: (c) {
                      final member = Member.fromJson(
                        Map<String, dynamic>.from(row['profiles']),
                      );
                      return JewelCard(
                        child: ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: Avatar(member: member),
                          title: Text(member.name),
                          subtitle: const Text('Conversation'),
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => Conversation(
                                api: widget.api,
                                id: row['conversation_id'],
                                peer: member,
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
            ],
          ),
        );
      },
    ),
  );
}

class Conversation extends StatefulWidget {
  final SnuggleeApi api;
  final String id;
  final Member peer;
  const Conversation({
    super.key,
    required this.api,
    required this.id,
    required this.peer,
  });
  @override
  State<Conversation> createState() => _ConversationState();
}

class _ConversationState extends State<Conversation> {
  List<Json> messages = [];
  bool loading = true, failed = false, sending = false, polling = false;
  Json? relationship;
  AttachmentDraft? attachment;
  Timer? timer;
  final text = TextEditingController();
  @override
  void initState() {
    super.initState();
    load();
    timer = Timer.periodic(const Duration(seconds: 3), (_) => load());
  }

  Future<void> load() async {
    if (polling) return;
    polling = true;
    try {
      final relation = await widget.api.friendship(widget.peer.id);
      final rows = await widget.api.directMessages(widget.id);
      if (mounted)
        setState(() {
          messages = rows;
          relationship = relation;
          loading = false;
          failed = false;
        });
    } catch (_) {
      if (mounted)
        setState(() {
          loading = false;
          failed = true;
        });
    } finally {
      polling = false;
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    text.dispose();
    super.dispose();
  }

  Future<void> send() async {
    final body = text.text.trim();
    if (body.isEmpty ||
        sending ||
        failed ||
        relationship?['status'] != 'accepted')
      return;
    setState(() => sending = true);
    await perform(context, () async {
      await widget.api.sendDirect(widget.id, body);
      text.clear();
      await load();
    });
    if (mounted) setState(() => sending = false);
  }

  Future<void> attach() async {
    if (sending || relationship?['status'] != 'accepted') return;
    final kind = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final kind in ['image', 'video', 'audio'])
              ListTile(
                title: Text('Send $kind'),
                onTap: () => Navigator.pop(c, kind),
              ),
          ],
        ),
      ),
    );
    if (kind == null || !mounted) return;
    await perform(context, () async {
      final selected = await pickAttachment(kind);
      if (mounted && selected != null) setState(() => attachment = selected);
    });
  }

  Future<void> sendMedia() async {
    if (sending ||
        failed ||
        relationship?['status'] != 'accepted' ||
        attachment == null)
      return;
    setState(() => sending = true);
    await perform(context, () async {
      await sendAttachment(widget.api, widget.id, attachment!);
      if (mounted) setState(() => attachment = null);
      await load();
    });
    if (mounted) setState(() => sending = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: InkWell(
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => MemberPage(api: widget.api, target: widget.peer.id),
          ),
        ),
        child: Row(
          children: [
            Avatar(member: widget.peer, size: 38),
            const SizedBox(width: 12),
            Expanded(child: Text(widget.peer.name)),
          ],
        ),
      ),
    ),
    body: SafeArea(
      child: Column(
        children: [
          Expanded(
            child: loading
                ? const Loading()
                : failed && messages.isEmpty
                ? Failure(retry: load)
                : ListView.builder(
                    reverse: true,
                    padding: const EdgeInsets.all(20),
                    itemCount: messages.length,
                    itemBuilder: (c, i) {
                      final m = messages[i],
                          mine = m['sender_id'] == widget.api.uid;
                      return Align(
                        alignment: mine
                            ? Alignment.centerRight
                            : Alignment.centerLeft,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          padding: const EdgeInsets.all(14),
                          constraints: const BoxConstraints(maxWidth: 310),
                          decoration: BoxDecoration(
                            color: mine ? const Color(0xFF65458C) : panel,
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (!mine)
                                InkWell(
                                  onTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => MemberPage(
                                        api: widget.api,
                                        target: widget.peer.id,
                                      ),
                                    ),
                                  ),
                                  child: Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Avatar(
                                      member: widget.peer,
                                      size: 30,
                                    ),
                                  ),
                                ),
                              if (m['body'] != null) Text(m['body']),
                              if (m['media_url'] != null)
                                PrivateMedia(
                                  key: ValueKey(m['id']),
                                  api: widget.api,
                                  bucket: 'message-media',
                                  path: m['media_url'],
                                  kind: m['message_type'],
                                ),
                              Text(
                                DateTime.tryParse(
                                      m['created_at'] ?? '',
                                    )?.toLocal().toString().substring(11, 16) ??
                                    '',
                                style: const TextStyle(fontSize: 10),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          if (attachment != null)
            ListTile(
              title: Text(
                attachment!.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              subtitle: const Text('Ready to send · up to 50 MB'),
              leading: IconButton(
                tooltip: 'Discard attachment',
                onPressed: sending
                    ? null
                    : () => setState(() => attachment = null),
                icon: const Icon(Icons.close),
              ),
              trailing: IconButton(
                tooltip: 'Send attachment',
                onPressed: sending ? null : sendMedia,
                icon: const Icon(Icons.send),
              ),
            ),
          if (!loading && !failed && relationship?['status'] != 'accepted')
            FriendAction(
              api: widget.api,
              target: widget.peer.id,
              onChanged: load,
            )
          else if (!loading && !failed)
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  IconButton(
                    tooltip: "Attach media",
                    onPressed: sending ? null : attach,
                    icon: const Icon(Icons.attach_file),
                  ),
                  Expanded(
                    child: TextField(
                      controller: text,
                      maxLength: 2000,
                      decoration: const InputDecoration(
                        hintText: 'Write a message',
                        counterText: '',
                      ),
                      onSubmitted: (_) => send(),
                    ),
                  ),
                  IconButton(
                    onPressed: sending ? null : send,
                    tooltip: 'Send',
                    icon: const Icon(Icons.send_rounded, color: gold),
                  ),
                ],
              ),
            ),
        ],
      ),
    ),
  );
}

class MemberPage extends StatefulWidget {
  final SnuggleeApi api;
  final String target;
  const MemberPage({super.key, required this.api, required this.target});
  @override
  State<MemberPage> createState() => _MemberPageState();
}

class _MemberPageState extends State<MemberPage> {
  late Future<List<Member>> people;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    if (widget.target != widget.api.uid)
      unawaited(
        widget.api
            .rpc('profile_visitors', {
              'p_action': 'record',
              'p_target': widget.target,
              'p_page': 0,
            })
            .catchError((_) => null),
      );
    people = Future.wait([
      widget.api.me(),
      widget.api.db
          .from('profiles')
          .select()
          .eq('id', widget.target)
          .single()
          .then(Member.fromJson),
    ]);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Member profile')),
    body: FutureBuilder<List<Member>>(
      future: people,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(load));
        if (!s.hasData) return const Loading();
        final me = s.data![0], person = s.data![1];
        return ListView(
          padding: const EdgeInsets.all(24),
          children: [
            const Text(
              'Profile visits may appear in this member’s visitor list.',
            ),
            ProfileHeader(member: person),
            ProfileDetails(api: widget.api, member: person),
            ProfileCollection(api: widget.api, user: person.id),
            if (me.id != person.id) ...[
              FilledButton(
                onPressed: () => perform(context, () async {
                  final id = await widget.api.rpc(
                    'get_or_create_direct_conversation',
                    {'p_peer_id': person.id},
                  );
                  if (context.mounted)
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => Conversation(
                          api: widget.api,
                          id: id as String,
                          peer: person,
                        ),
                      ),
                    );
                }),
                child: const Text('Message'),
              ),
              FriendAction(api: widget.api, target: person.id),
              FollowAction(api: widget.api, target: person.id),
              TextButton(
                onPressed: () => perform(context, () async {
                  await widget.api.release('block', {
                    'userId': person.id,
                    'blocked': true,
                  });
                }),
                child: const Text('Block'),
              ),
              TextButton(
                onPressed: () async {
                  final note = await askText(context, 'What happened?');
                  if (note == null || note.isEmpty || !context.mounted) return;
                  await perform(context, () async {
                    await widget.api.release('report', {
                      'userId': person.id,
                      'category': 'other',
                      'note': note,
                    });
                    if (context.mounted)
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Report submitted for review.'),
                        ),
                      );
                  });
                },
                child: const Text('Report'),
              ),
            ],
            if (me.staff && me.id != person.id) ...[
              const Divider(),
              FilledButton.icon(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        StaffAction(api: widget.api, target: person, me: me),
                  ),
                ),
                icon: const Icon(Icons.workspace_premium_outlined),
                label: const Text('Help & award'),
              ),
            ],
          ],
        );
      },
    ),
  );
}

class StaffAction extends StatefulWidget {
  final SnuggleeApi api;
  final Member target, me;
  const StaffAction({
    super.key,
    required this.api,
    required this.target,
    required this.me,
  });
  @override
  State<StaffAction> createState() => _StaffActionState();
}

class _StaffActionState extends State<StaffAction> {
  late Future<dynamic> catalog;
  final reason = TextEditingController();
  Json? selected;
  int days = 7;
  bool busy = false;
  String? receipt, requestKey, requestPayload;
  @override
  void initState() {
    super.initState();
    catalog = widget.me.staff
        ? widget.api.rpc('staff_award', {'p_action': 'catalog'})
        : Future.value(null);
  }

  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  Future<void> submit(bool help) async {
    if (!widget.me.staff ||
        busy ||
        reason.text.trim().length < 10 ||
        (!help && selected == null))
      return;
    final payload = <String, dynamic>{
      'userId': widget.target.id,
      'reason': reason.text.trim(),
      'days': help || selected?['kind'] == 'badge' ? 1 : days,
      if (!help) 'itemId': selected!['id'],
      if (!help) 'kind': selected!['kind'],
    };
    final signature = '$help:$payload';
    if (requestPayload != signature) {
      requestPayload = signature;
      requestKey = const Uuid().v4();
    }
    final confirm = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(help ? 'Send guidance?' : 'Deliver award?'),
        content: Text(
          '${widget.target.name}\n${help ? reason.text : selected!['name']}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Confirm'),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.rpc('staff_award', {
        'p_action': help ? 'help' : 'grant',
        'p_payload': {...payload, 'requestId': requestKey},
      });
      if (mounted)
        setState(
          () => receipt = help
              ? 'Guidance delivered to notifications.'
              : 'Award delivered to their collection.',
        );
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Recognise & reward')),
    body: !widget.me.staff
        ? const Center(child: Text('Staff access only'))
        : ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text(
                widget.target.name,
                style: const TextStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 16),
              if (receipt != null) JewelCard(child: Text(receipt!)),
              TextField(
                controller: reason,
                maxLength: 500,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Guidance or award reason (10+ characters)',
                ),
              ),
              TextButton(
                onPressed: busy ? null : () => submit(true),
                child: const Text('Send helpful guidance'),
              ),
              FutureBuilder<dynamic>(
                future: catalog,
                builder: (c, s) {
                  if (s.hasError)
                    return const Text(
                      'Rewards could not load. Reopen this page to retry.',
                    );
                  if (!s.hasData) return const Loading();
                  return Column(
                    children: [
                      for (final raw in s.data['items'] as List)
                        ListTile(
                          title: Text(raw['name']),
                          subtitle: Text(raw['type'] ?? raw['kind']),
                          selected: selected?['id'] == raw['id'],
                          leading: Icon(
                            selected?['id'] == raw['id']
                                ? Icons.radio_button_checked
                                : Icons.radio_button_off,
                          ),
                          onTap: busy
                              ? null
                              : () => setState(
                                  () =>
                                      selected = Map<String, dynamic>.from(raw),
                                ),
                        ),
                    ],
                  );
                },
              ),
              if (selected?['kind'] == 'cosmetic')
                DropdownButton<int>(
                  value: days,
                  items: [
                    for (int d = 1; d <= (widget.me.owner ? 30 : 7); d++)
                      DropdownMenuItem(value: d, child: Text('$d days')),
                  ],
                  onChanged: busy ? null : (v) => setState(() => days = v ?? 7),
                ),
              FilledButton(
                onPressed: busy || selected == null
                    ? null
                    : () => submit(false),
                child: const Text('Review award'),
              ),
            ],
          ),
  );
}

class StyleStudio extends StatefulWidget {
  final SnuggleeApi api;
  const StyleStudio({super.key, required this.api});
  @override
  State<StyleStudio> createState() => _StyleStudioState();
}

class _StyleStudioState extends State<StyleStudio> {
  late Future<List<Json>> items;
  bool busy = false;
  String? preview;
  @override
  void initState() {
    super.initState();
    items = widget.api.db
        .from('cosmetics')
        .select()
        .eq('active', true)
        .limit(100);
  }

  String? artwork(String sku) => entranceAsset(sku);

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Style studio')),
    body: Stack(
      children: [
        FutureBuilder<List<Json>>(
          future: items,
          builder: (c, s) {
            if (s.hasError)
              return Failure(
                retry: () => setState(
                  () => items = widget.api.db
                      .from('cosmetics')
                      .select()
                      .eq('active', true)
                      .limit(100),
                ),
              );
            if (!s.hasData) return const Loading();
            return ListView(
              padding: const EdgeInsets.all(22),
              children: [
                const Text(
                  'Make an entrance.',
                  style: TextStyle(fontSize: 32, fontWeight: FontWeight.w800),
                ),
                const Text(
                  'Your collection. Your signature.',
                  style: TextStyle(color: Colors.white60),
                ),
                const SizedBox(height: 24),
                for (final item in s.data!)
                  JewelCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.auto_awesome, color: gold),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                item['name'],
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          '${item['type']} • ${item['crystal_price'] ?? item['coin_price'] ?? 0} ${item['crystal_price'] != null ? 'crystals' : 'coins'}',
                        ),
                        Wrap(
                          spacing: 10,
                          children: [
                            if (artwork(item['sku'] ?? '') != null)
                              TextButton(
                                onPressed: () => setState(
                                  () => preview = artwork(item['sku']),
                                ),
                                child: const Text('Preview'),
                              ),
                            TextButton(
                              onPressed: busy
                                  ? null
                                  : () async {
                                      final confirm = await showDialog<bool>(
                                        context: context,
                                        builder: (c) => AlertDialog(
                                          title: const Text(
                                            'Acquire this item?',
                                          ),
                                          content: Text(
                                            '${item['name']} · ${item['crystal_price'] ?? item['coin_price'] ?? 0} ${item['crystal_price'] != null ? 'crystals' : 'coins'}. Your eligibility and price are checked by the server.',
                                          ),
                                          actions: [
                                            TextButton(
                                              onPressed: () =>
                                                  Navigator.pop(c, false),
                                              child: const Text('Cancel'),
                                            ),
                                            FilledButton(
                                              onPressed: () =>
                                                  Navigator.pop(c, true),
                                              child: const Text('Confirm'),
                                            ),
                                          ],
                                        ),
                                      );
                                      if (confirm != true || !mounted) return;
                                      setState(() => busy = true);
                                      await perform(context, () async {
                                        await widget.api.rpc(
                                          'acquire_cosmetic',
                                          {'p_item': item['id']},
                                        );
                                      });
                                      if (mounted) setState(() => busy = false);
                                    },
                              child: const Text('Acquire'),
                            ),
                            TextButton(
                              onPressed: busy
                                  ? null
                                  : () async {
                                      setState(() => busy = true);
                                      await perform(context, () async {
                                        await widget.api
                                            .rpc('equip_member_style', {
                                              'p_kind': 'cosmetic',
                                              'p_item': item['id'],
                                              'p_equip': true,
                                            });
                                      });
                                      if (mounted) setState(() => busy = false);
                                    },
                              child: const Text('Equip'),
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
        if (preview != null)
          Positioned.fill(
            child: EntrancePlayer(
              key: ValueKey(preview),
              asset: preview!,
              onComplete: () {
                if (mounted) setState(() => preview = null);
              },
            ),
          ),
      ],
    ),
  );
}
