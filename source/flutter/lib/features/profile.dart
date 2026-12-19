import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import '../ui/room_rank.dart';

/// This is a convenience gate only. Database privacy/block policies remain authoritative.
String friendshipAction(Json? row, String uid) {
  if (row == null) return 'Become friends to chat';
  if (row['status'] == 'accepted') return 'Friends';
  if (row['status'] == 'pending') {
    return row['requested_by'] == uid
        ? 'Friend request sent'
        : 'Accept friend request';
  }
  return 'Become friends to chat';
}

class FriendAction extends StatefulWidget {
  final SnuggleeApi api;
  final String target;
  final Future<void> Function()? onChanged;
  const FriendAction({
    super.key,
    required this.api,
    required this.target,
    this.onChanged,
  });
  @override
  State<FriendAction> createState() => _FriendActionState();
}

class _FriendActionState extends State<FriendAction> {
  Json? row;
  bool loading = true, failed = false, busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await widget.api.friendship(widget.target);
      if (mounted)
        setState(() {
          row = next;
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

  Future<void> act() async {
    final incoming =
        row?['status'] == 'pending' && row?['requested_by'] != widget.api.uid;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(
          incoming ? 'Accept friend request?' : 'Become friends to chat',
        ),
        content: Text(
          incoming
              ? 'You can chat once connected, subject to each person’s privacy settings.'
              : 'Send a friend request. Messaging opens after they accept.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: Text(incoming ? 'Accept' : 'Send request'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => busy = true);
    await perform(context, () async {
      if (incoming) {
        await widget.api.acceptFriend(widget.target);
      } else {
        await widget.api.requestFriend(widget.target);
      }
      await load();
      await widget.onChanged?.call();
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.target == widget.api.uid) return const SizedBox.shrink();
    if (loading)
      return const Padding(
        padding: EdgeInsets.all(16),
        child: LinearProgressIndicator(),
      );
    if (failed)
      return TextButton(
        onPressed: load,
        child: const Text('Retry connection check'),
      );
    final label = friendshipAction(row, widget.api.uid);
    return Padding(
      padding: const EdgeInsets.all(12),
      child: FilledButton.icon(
        icon: Icon(
          label == 'Friends'
              ? Icons.check_circle_outline
              : Icons.person_add_alt,
        ),
        label: Text(label),
        onPressed: busy || label == 'Friends' || label == 'Friend request sent'
            ? null
            : act,
      ),
    );
  }
}

class ProfileHeader extends StatelessWidget {
  final Member member;
  const ProfileHeader({super.key, required this.member});
  @override
  Widget build(BuildContext context) => Column(
    children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: SizedBox(
          height: 230,
          width: double.infinity,
          child: Stack(
            fit: StackFit.expand,
            children: [
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xFF433061), Color(0xFF1D5965)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),
              if (member.cover?.isNotEmpty == true)
                Image.network(
                  member.cover!,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => const SizedBox.shrink(),
                ),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Colors.transparent, Color(0xBB171121)],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  ),
                ),
              ),
              Align(
                alignment: const Alignment(0, .65),
                child: Avatar(member: member, size: 112),
              ),
            ],
          ),
        ),
      ),
      const SizedBox(height: 18),
      Text(
        member.name,
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 29, fontWeight: FontWeight.w800),
      ),
      const SizedBox(height: 6),
      Text(
        '${member.username?.isNotEmpty == true ? '@${member.username} · ' : ''}ID ${member.publicId}',
        textAlign: TextAlign.center,
        style: const TextStyle(color: gold),
      ),
      const SizedBox(height: 10),
      RoleBadge(member.role),
      if (member.bio?.isNotEmpty == true)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 16),
          child: Text(member.bio!, textAlign: TextAlign.center),
        ),
      if (member.country?.isNotEmpty == true || member.languages.isNotEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Wrap(
            spacing: 8,
            runSpacing: 4,
            alignment: WrapAlignment.center,
            children: [
              if (member.country?.isNotEmpty == true)
                Chip(
                  avatar: const Icon(Icons.public, size: 16),
                  label: Text(member.country!),
                ),
              for (final language in member.languages)
                Chip(label: Text(language)),
            ],
          ),
        ),
      const SizedBox(height: 16),
    ],
  );
}

class ProfileDetails extends StatefulWidget {
  final SnuggleeApi api;
  final Member member;
  const ProfileDetails({super.key, required this.api, required this.member});
  @override
  State<ProfileDetails> createState() => _ProfileDetailsState();
}

class _ProfileDetailsState extends State<ProfileDetails> {
  late Future<List<Json?>> details;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    details = Future.wait([
      widget.api.db
          .from('profile_social_stats')
          .select(
            'following_count,followers_count,friends_count,visitors_count,gifts_received_count',
          )
          .eq('user_id', widget.member.id)
          .maybeSingle(),
      widget.api.db
          .from('profile_levels')
          .select('user_level,host_level,gifter_level')
          .eq('user_id', widget.member.id)
          .maybeSingle(),
    ]);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Json?>>(
    future: details,
    builder: (c, s) {
      if (s.hasError)
        return TextButton(
          onPressed: () => setState(load),
          child: const Text('Retry profile details'),
        );
      if (!s.hasData) return const LinearProgressIndicator();
      final stats = s.data![0], levels = s.data![1];
      return Column(
        children: [
          if (stats != null)
            JewelCard(
              child: Wrap(
                spacing: 24,
                runSpacing: 16,
                alignment: WrapAlignment.center,
                children: [
                  for (final e in {
                    'following_count': 'Following',
                    'followers_count': 'Fans',
                    'friends_count': 'Friends',
                    'visitors_count': 'Visitors',
                  }.entries)
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          '${stats[e.key] ?? 0}',
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(e.value),
                      ],
                    ),
                ],
              ),
            ),
          if (levels != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final e in {
                    'user_level': 'User',
                    'host_level': 'Host',
                  }.entries)
                    Chip(
                      avatar: const Icon(
                        Icons.auto_awesome,
                        color: gold,
                        size: 16,
                      ),
                      label: Text('${e.value} Lv.${levels[e.key] ?? 0}'),
                    ),
                  if (gifterLevel(levels['gifter_level']) case final int level)
                    GifterCrest(level, large: true, celebrate: true),
                ],
              ),
            ),
          if (stats != null)
            JewelCard(
              child: ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.card_giftcard, color: gold),
                title: const Text('Gifts received'),
                trailing: Text(
                  '${stats['gifts_received_count'] ?? 0}',
                  style: const TextStyle(fontSize: 22),
                ),
              ),
            ),
        ],
      );
    },
  );
}

String? profileImageExtension(Uint8List bytes) {
  if (bytes.length < 12 || bytes.length > 8 * 1024 * 1024) return null;
  if (bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff) return 'jpg';
  if (bytes.take(8).join(',') == '137,80,78,71,13,10,26,10') return 'png';
  if (String.fromCharCodes(bytes.take(4)) == 'RIFF' &&
      String.fromCharCodes(bytes.skip(8).take(4)) == 'WEBP')
    return 'webp';
  return null;
}

class EditProfile extends StatefulWidget {
  final SnuggleeApi api;
  final Member member;
  const EditProfile({super.key, required this.api, required this.member});
  @override
  State<EditProfile> createState() => _EditProfileState();
}

class _EditProfileState extends State<EditProfile> {
  final form = GlobalKey<FormState>();
  late final TextEditingController name, username, bio, country, languages;
  late Member member;
  bool busy = false;
  String? notice;
  @override
  void initState() {
    super.initState();
    member = widget.member;
    name = TextEditingController(text: member.name);
    username = TextEditingController(text: member.username);
    bio = TextEditingController(text: member.bio);
    country = TextEditingController(text: member.country);
    languages = TextEditingController(text: member.languages.join(', '));
    recover();
  }

  Future<void> recover() async {
    try {
      final recovered = await ImagePicker().retrieveLostData();
      if (!mounted || recovered.isEmpty) return;
      // Never guess whether a recovered selection was intended as avatar or cover.
      setState(
        () => notice =
            'Photo selection was interrupted. Please choose your profile or cover photo again.',
      );
    } catch (_) {
      /* A normal editor remains available on platforms without recovery. */
    }
  }

  @override
  void dispose() {
    for (final c in [name, username, bio, country, languages]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> photo(bool cover) async {
    if (busy) return;
    setState(() {
      busy = true;
      notice = null;
    });
    try {
      final picked = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: cover ? 1920 : 1024,
        maxHeight: 1920,
        imageQuality: 90,
        requestFullMetadata: false,
      );
      if (picked == null) return;
      final bytes = await picked.readAsBytes();
      final ext = profileImageExtension(bytes);
      if (ext == null) throw StateError('Unsupported photo');
      final codec = await ui.instantiateImageCodec(bytes);
      final frame = await codec.getNextFrame();
      frame.image.dispose();
      codec.dispose();
      final bucket = cover ? 'covers' : 'avatars',
          field = cover ? 'cover_url' : 'avatar_url';
      final path = '${widget.api.uid}/${const Uuid().v4()}.$ext';
      final storage = widget.api.db.storage.from(bucket);
      await storage.uploadBinary(
        path,
        bytes,
        fileOptions: FileOptions(
          contentType: ext == 'jpg' ? 'image/jpeg' : 'image/$ext',
          upsert: false,
        ),
      );
      final url = storage.getPublicUrl(path);
      if (!mounted) return;
      // Confirm the uploaded image can be loaded before replacing the current profile URL.
      bool decoded = true;
      await precacheImage(
        NetworkImage(url),
        context,
        onError: (_, _) {
          decoded = false;
        },
      ).timeout(const Duration(seconds: 15));
      if (!decoded) throw StateError('Photo unavailable');
      final saved = await widget.api.db
          .from('profiles')
          .update({field: url})
          .eq('id', widget.api.uid)
          .select()
          .single();
      if (saved[field] != url) throw StateError('Photo not saved');
      if (mounted)
        setState(() {
          member = Member.fromJson(saved);
          notice = '${cover ? 'Cover' : 'Profile'} photo saved.';
        });
    } catch (_) {
      if (mounted)
        setState(
          () => notice =
              'Photo could not be saved. Please use a JPG, PNG or WebP under 8 MB and retry.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> save() async {
    if (busy || !form.currentState!.validate()) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.db
          .from('profiles')
          .update({
            'display_name': name.text.trim(),
            'username': username.text.trim().toLowerCase(),
            'bio': bio.text.trim(),
            'country_code': country.text.trim().toUpperCase(),
            'languages': languages.text
                .split(',')
                .map((s) => s.trim())
                .where((s) => s.isNotEmpty)
                .toSet()
                .take(8)
                .toList(),
          })
          .eq('id', widget.api.uid)
          .select('id')
          .single();
      if (mounted) Navigator.pop(context, true);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Edit profile')),
    body: SafeArea(
      child: Form(
        key: form,
        child: ListView(
          padding: const EdgeInsets.all(22),
          children: [
            ProfileHeader(member: member),
            OutlinedButton.icon(
              onPressed: busy ? null : () => photo(true),
              icon: const Icon(Icons.panorama_outlined),
              label: const Text('Change cover photo'),
            ),
            OutlinedButton.icon(
              onPressed: busy ? null : () => photo(false),
              icon: const Icon(Icons.add_a_photo_outlined),
              label: const Text('Change profile photo'),
            ),
            if (notice != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Text(notice!, semanticsLabel: notice),
              ),
            if (busy) const LinearProgressIndicator(),
            const SizedBox(height: 16),
            TextFormField(
              controller: name,
              maxLength: 40,
              decoration: const InputDecoration(labelText: 'Display name'),
              validator: (v) => (v?.trim().length ?? 0) < 2
                  ? 'Enter at least two characters.'
                  : null,
            ),
            TextFormField(
              controller: username,
              maxLength: 24,
              decoration: const InputDecoration(labelText: 'Username'),
              validator: (v) =>
                  RegExp(
                    r'^[a-z0-9_.]{3,24}$',
                  ).hasMatch((v ?? '').trim().toLowerCase())
                  ? null
                  : 'Use 3–24 letters, numbers, dots or underscores.',
            ),
            TextFormField(
              controller: bio,
              maxLength: 240,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'About you'),
            ),
            TextFormField(
              controller: country,
              maxLength: 2,
              decoration: const InputDecoration(
                labelText: 'Country code, e.g. IN',
              ),
              validator: (v) =>
                  (v ?? '').trim().isEmpty ||
                      RegExp(r'^[A-Za-z]{2}$').hasMatch(v!.trim())
                  ? null
                  : 'Enter a two-letter country code.',
            ),
            TextFormField(
              controller: languages,
              maxLength: 120,
              decoration: const InputDecoration(
                labelText: 'Languages, separated by commas',
              ),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: busy ? null : save,
              child: const Text('Save profile'),
            ),
          ],
        ),
      ),
    ),
  );
}

class FollowAction extends StatefulWidget {
  final SnuggleeApi api;
  final String target;
  const FollowAction({super.key, required this.api, required this.target});
  @override
  State<FollowAction> createState() => _FollowActionState();
}

class _FollowActionState extends State<FollowAction> {
  bool? following;
  bool busy = false, failed = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final result = await widget.api.db
          .from('follows')
          .select('follower_id')
          .eq('follower_id', widget.api.uid)
          .eq('following_id', widget.target)
          .maybeSingle();
      if (mounted)
        setState(() {
          following = result != null;
          failed = false;
        });
    } catch (_) {
      if (mounted) setState(() => failed = true);
    }
  }

  Future<void> toggle() async {
    if (following == null || busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      if (following!) {
        await widget.api.db
            .from('follows')
            .delete()
            .eq('follower_id', widget.api.uid)
            .eq('following_id', widget.target);
      } else {
        await widget.api.db.from('follows').insert({
          'follower_id': widget.api.uid,
          'following_id': widget.target,
        });
      }
      await load();
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    onPressed: failed
        ? load
        : busy || following == null
        ? null
        : toggle,
    icon: Icon(following == true ? Icons.favorite : Icons.favorite_border),
    label: Text(
      failed
          ? 'Retry follow status'
          : following == true
          ? 'Following'
          : 'Follow',
    ),
  );
}
