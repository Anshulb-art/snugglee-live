import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import '../core/api.dart';
import '../core/media.dart';
import '../core/models.dart';
import '../ui/design.dart';
import '../ui/media_view.dart';
import 'social.dart';

class Moments extends StatefulWidget {
  final SnuggleeApi api;
  const Moments({super.key, required this.api});
  @override
  State<Moments> createState() => _MomentsState();
}

class _MomentsState extends State<Moments> {
  List<Json> rows = [];
  Set<String> liked = {};
  bool loading = true, failed = false, busy = false, mine = false;
  final draft = TextEditingController();
  AttachmentDraft? media;
  String visibility = 'public', postId = const Uuid().v4();
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    draft.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      var q = widget.api.db
          .from('moments')
          .select(
            'id,user_id,body,media_url,media_type,likes_count,comments_count,created_at,profiles!moments_user_id_fkey(id,display_name,avatar_url,public_id,role)',
          );
      if (mine) q = q.eq('user_id', widget.api.uid);
      final data = await q.order('created_at', ascending: false).limit(50);
      final likes = data.isEmpty
          ? <Json>[]
          : await widget.api.db
                .from('moment_likes')
                .select('moment_id')
                .eq('user_id', widget.api.uid)
                .inFilter('moment_id', data.map((m) => m['id']).toList());
      if (mounted)
        setState(() {
          rows = data;
          liked = likes.map((r) => r['moment_id'] as String).toSet();
          loading = false;
          failed = false;
        });
    } catch (_) {
      if (mounted)
        setState(() {
          failed = true;
          loading = false;
        });
    }
  }

  Future<void> mutate(Future<void> Function() action) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await action();
      await load();
    });
    if (mounted) setState(() => busy = false);
  }

  Future<void> publish() => mutate(() async {
    if (draft.text.trim().isEmpty && media == null) return;
    final uid = widget.api.uid;
    final existing = await widget.api.db
        .from('moments')
        .select('id')
        .eq('id', postId)
        .maybeSingle();
    if (existing == null) {
      String? path;
      if (media != null) {
        path = '$uid/${media!.id}';
        await ensureUploaded(widget.api, 'moment-media', path, media!);
      }
      if (widget.api.uid != uid) throw StateError('Account changed');
      await widget.api.db.from('moments').insert({
        'id': postId,
        'user_id': uid,
        'body': draft.text.trim().isEmpty ? null : draft.text.trim(),
        'media_url': path,
        'media_type': media?.kind,
        'visibility': visibility,
      });
    }
    if (mounted)
      setState(() {
        draft.clear();
        media = null;
        postId = const Uuid().v4();
      });
  });
  Future<void> report(String id) async {
    final note = await askText(context, 'Report this Moment');
    if (note == null || note.trim().isEmpty || !mounted) return;
    await mutate(() async {
      await widget.api.release('report', {
        'momentId': id,
        'category': 'other',
        'note': note,
      });
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Moments'),
      actions: [
        IconButton(
          tooltip: mine ? 'Everyone' : 'My Moments',
          icon: Icon(mine ? Icons.public : Icons.person_outline),
          onPressed: () => setState(() {
            mine = !mine;
            loading = true;
            load();
          }),
        ),
      ],
    ),
    body: SafeArea(
      child: RefreshIndicator(
        onRefresh: load,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            JewelCard(
              child: Column(
                children: [
                  TextField(
                    controller: draft,
                    maxLength: 1200,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      hintText: 'Share a moment…',
                    ),
                  ),
                  DropdownButton<String>(
                    value: visibility,
                    items: [
                      for (final v in ['public', 'friends', 'private'])
                        DropdownMenuItem(
                          value: v,
                          child: Text(
                            v == 'private'
                                ? 'Only me'
                                : v == 'friends'
                                ? 'Friends'
                                : 'Everyone',
                          ),
                        ),
                    ],
                    onChanged: busy
                        ? null
                        : (v) => setState(() => visibility = v!),
                  ),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final kind in ['image', 'video'])
                        TextButton.icon(
                          onPressed: busy
                              ? null
                              : () => perform(context, () async {
                                  final p = await pickAttachment(
                                    kind,
                                    maximum: 20 * 1024 * 1024,
                                  );
                                  if (mounted && p != null)
                                    setState(() => media = p);
                                }),
                          icon: Icon(
                            kind == 'image'
                                ? Icons.image_outlined
                                : Icons.videocam_outlined,
                          ),
                          label: Text(kind),
                        ),
                    ],
                  ),
                  if (media != null)
                    ListTile(
                      title: Text(media!.name, maxLines: 1),
                      trailing: IconButton(
                        tooltip: 'Remove media',
                        onPressed: busy
                            ? null
                            : () => setState(() => media = null),
                        icon: const Icon(Icons.close),
                      ),
                    ),
                  FilledButton(
                    onPressed: busy ? null : publish,
                    child: Text(busy ? 'Please wait…' : 'Post moment'),
                  ),
                ],
              ),
            ),
            if (loading)
              const Loading()
            else if (failed)
              Failure(retry: load)
            else if (rows.isEmpty)
              const Center(child: Text('No Moments to show yet.')),
            for (final r in rows)
              JewelCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (r['profiles'] != null)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Avatar(
                          member: Member.fromJson(
                            Map<String, dynamic>.from(r['profiles']),
                          ),
                        ),
                        title: Text(r['profiles']['display_name'] ?? 'Member'),
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => MemberPage(
                              api: widget.api,
                              target: r['user_id'],
                            ),
                          ),
                        ),
                      ),
                    if (r['body'] != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Text(r['body']),
                      ),
                    if (r['media_url'] != null)
                      PrivateMedia(
                        key: ValueKey(r['id']),
                        api: widget.api,
                        bucket: 'moment-media',
                        path: r['media_url'],
                        kind: r['media_type'],
                      ),
                    Wrap(
                      spacing: 8,
                      children: [
                        TextButton.icon(
                          onPressed: busy
                              ? null
                              : () => mutate(() async {
                                  if (liked.contains(r['id'])) {
                                    await widget.api.db
                                        .from('moment_likes')
                                        .delete()
                                        .eq('moment_id', r['id'])
                                        .eq('user_id', widget.api.uid);
                                  } else {
                                    await widget.api.db
                                        .from('moment_likes')
                                        .insert({
                                          'moment_id': r['id'],
                                          'user_id': widget.api.uid,
                                        });
                                  }
                                }),
                          icon: Icon(
                            liked.contains(r['id'])
                                ? Icons.favorite
                                : Icons.favorite_border,
                          ),
                          label: Text('${r['likes_count'] ?? 0}'),
                        ),
                        TextButton.icon(
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) =>
                                  MomentComments(api: widget.api, id: r['id']),
                            ),
                          ),
                          icon: const Icon(Icons.chat_bubble_outline),
                          label: Text('${r['comments_count'] ?? 0}'),
                        ),
                        if (r['user_id'] == widget.api.uid)
                          TextButton(
                            onPressed: busy
                                ? null
                                : () async {
                                    final yes = await showDialog<bool>(
                                      context: context,
                                      builder: (c) => AlertDialog(
                                        title: const Text(
                                          'Delete this Moment?',
                                        ),
                                        actions: [
                                          TextButton(
                                            onPressed: () =>
                                                Navigator.pop(c, false),
                                            child: const Text('Cancel'),
                                          ),
                                          TextButton(
                                            onPressed: () =>
                                                Navigator.pop(c, true),
                                            child: const Text('Delete'),
                                          ),
                                        ],
                                      ),
                                    );
                                    if (yes == true)
                                      await mutate(
                                        () => widget.api.db
                                            .from('moments')
                                            .delete()
                                            .eq('id', r['id'])
                                            .eq('user_id', widget.api.uid),
                                      );
                                  },
                            child: const Text('Delete'),
                          )
                        else
                          TextButton(
                            onPressed: busy ? null : () => report(r['id']),
                            child: const Text('Report'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

class MomentComments extends StatefulWidget {
  final SnuggleeApi api;
  final String id;
  const MomentComments({super.key, required this.api, required this.id});
  @override
  State<MomentComments> createState() => _MomentCommentsState();
}

class _MomentCommentsState extends State<MomentComments> {
  final text = TextEditingController();
  late Future<List<Json>> comments;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    comments = widget.api.db
        .from('moment_comments')
        .select('id,body,profiles(display_name)')
        .eq('moment_id', widget.id)
        .order('created_at')
        .limit(100);
  }

  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Comments')),
    body: SafeArea(
      child: Column(
        children: [
          Expanded(
            child: FutureBuilder<List<Json>>(
              future: comments,
              builder: (c, s) {
                if (s.hasError) return Failure(retry: () => setState(load));
                if (!s.hasData) return const Loading();
                return ListView(
                  children: [
                    for (final r in s.data!)
                      ListTile(
                        title: Text(r['profiles']?['display_name'] ?? 'Member'),
                        subtitle: Text(r['body']),
                      ),
                  ],
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: text,
                    maxLength: 500,
                    decoration: const InputDecoration(
                      hintText: 'Add a comment',
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'Send comment',
                  onPressed: busy
                      ? null
                      : () async {
                          if (text.text.trim().isEmpty) return;
                          setState(() => busy = true);
                          await perform(context, () async {
                            await widget.api.db.from('moment_comments').insert({
                              'moment_id': widget.id,
                              'user_id': widget.api.uid,
                              'body': text.text.trim(),
                            });
                            text.clear();
                            if (mounted) setState(load);
                          });
                          if (mounted) setState(() => busy = false);
                        },
                  icon: const Icon(Icons.send),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
