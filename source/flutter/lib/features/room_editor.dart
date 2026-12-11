import 'package:flutter/material.dart';
import '../core/api.dart';
import '../core/media.dart';
import '../core/models.dart';
import '../ui/design.dart';

class RoomEditor extends StatefulWidget {
  final SnuggleeApi api;
  final Json room;
  const RoomEditor({super.key, required this.api, required this.room});
  @override
  State<RoomEditor> createState() => _RoomEditorState();
}

class _RoomEditorState extends State<RoomEditor> {
  late final name = TextEditingController(text: widget.room['name']);
  AttachmentDraft? photo;
  bool busy = false;
  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (busy || name.text.trim().length < 2) return;
    setState(() => busy = true);
    await perform(context, () async {
      String? url;
      final selected = photo;
      if (selected != null) {
        final path = '${widget.api.uid}/${widget.room['id']}/${selected.id}';
        final bucket = widget.api.db.storage.from('room-backgrounds');
        await ensureUploaded(widget.api, 'room-backgrounds', path, selected);
        url = bucket.getPublicUrl(path);
      }
      await widget.api.rpc('edit_room', {
        'p_room': widget.room['id'],
        'p_name': name.text.trim(),
        'p_photo': url,
      });
      if (mounted) Navigator.pop(context, true);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Room name & photo')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          if (photo != null)
            Image.memory(photo!.bytes, height: 180, fit: BoxFit.cover)
          else if (widget.room['cover_url'] != null)
            Image.network(
              widget.room['cover_url'],
              height: 180,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => const Icon(Icons.image_not_supported),
            ),
          const SizedBox(height: 20),
          TextField(
            controller: name,
            maxLength: 60,
            decoration: const InputDecoration(labelText: 'Room name'),
          ),
          OutlinedButton(
            onPressed: busy
                ? null
                : () => perform(context, () async {
                    final p = await pickAttachment(
                      'image',
                      maximum: 6 * 1024 * 1024,
                    );
                    if (mounted && p != null) setState(() => photo = p);
                  }),
            child: const Text('Choose room photo'),
          ),
          const Text(
            'The room photo appears beside its name. Your microphone keeps your profile photo.',
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: busy ? null : save,
            child: Text(busy ? 'Saving…' : 'Save room'),
          ),
        ],
      ),
    ),
  );
}
