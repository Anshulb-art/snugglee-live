import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';
import 'api.dart';

const attachmentLimit = 50 * 1024 * 1024;
Future<Uint8List> readLimited(Stream<Uint8List> stream, int maximum) async {
  final buffer = BytesBuilder(copy: false);
  await for (final chunk in stream) {
    if (buffer.length + chunk.length > maximum)
      throw StateError('File too large');
    buffer.add(chunk);
  }
  if (buffer.length == 0) throw StateError('Empty file');
  return buffer.takeBytes();
}

String mediaMime(Uint8List bytes, String kind) {
  if (bytes.length < 12) throw StateError('Invalid media');
  final prefix = String.fromCharCodes(bytes.take(12));
  if (kind == 'image') {
    if (bytes[0] == 255 && bytes[1] == 216 && bytes[2] == 255)
      return 'image/jpeg';
    if (bytes.take(8).join(',') == '137,80,78,71,13,10,26,10')
      return 'image/png';
    if (prefix.startsWith('RIFF') && prefix.endsWith('WEBP'))
      return 'image/webp';
  }
  if (kind == 'video' && prefix.substring(4, 8) == 'ftyp') return 'video/mp4';
  if (kind == 'audio') {
    if (prefix.startsWith('RIFF') && prefix.endsWith('WAVE'))
      return 'audio/wav';
    if (prefix.startsWith('OggS')) return 'audio/ogg';
    if (prefix.startsWith('ID3') ||
        (bytes[0] == 255 && (bytes[1] & 224) == 224))
      return 'audio/mpeg';
    if (prefix.substring(4, 8) == 'ftyp') return 'audio/mp4';
  }
  throw StateError('Unsupported format');
}

class AttachmentDraft {
  final String id, name, kind, mime;
  final Uint8List bytes;
  String? uploadedPath;
  AttachmentDraft({
    required this.id,
    required this.name,
    required this.kind,
    required this.mime,
    required this.bytes,
  });
}

Future<AttachmentDraft?> pickAttachment(
  String kind, {
  int maximum = attachmentLimit,
}) async {
  final picked = await FilePicker.pickFile(
    type: FileType.custom,
    allowedExtensions: switch (kind) {
      'image' => ['jpg', 'jpeg', 'png', 'webp'],
      'video' => ['mp4'],
      'audio' => ['mp3', 'm4a', 'wav', 'ogg'],
      _ => throw ArgumentError('kind'),
    },
  );
  if (picked == null) return null;
  final length = await picked.length();
  if (length != null && length > maximum) throw StateError('File too large');
  final bytes = await readLimited(picked.readAsByteStream(), maximum);
  final mime = mediaMime(bytes, kind);
  final safeName = picked.name.replaceAll(RegExp(r'[^a-zA-Z0-9._ -]'), '_');
  return AttachmentDraft(
    id: const Uuid().v4(),
    name: safeName.substring(0, safeName.length.clamp(0, 100)),
    kind: kind,
    mime: mime,
    bytes: bytes,
  );
}

Future<void> sendAttachment(
  SnuggleeApi api,
  String conversation,
  AttachmentDraft draft,
) async {
  final uid = api.uid;
  // Retrying an uncertain write reuses the same message ID and uploaded object.
  final previous = await api.db
      .from('direct_messages')
      .select('id,sender_id,conversation_id')
      .eq('id', draft.id)
      .maybeSingle();
  if (previous != null) {
    if (previous['sender_id'] != uid ||
        previous['conversation_id'] != conversation)
      throw StateError('Wrong conversation');
    return;
  }
  final path = '$uid/$conversation/${draft.id}';
  await ensureUploaded(api, 'message-media', path, draft);
  if (api.uid != uid) throw StateError('Account changed');
  await api.db.from('direct_messages').insert({
    'id': draft.id,
    'conversation_id': conversation,
    'sender_id': uid,
    'message_type': draft.kind,
    'media_url': path,
    'media_mime_type': draft.mime,
    'media_name': draft.name,
    'media_size_bytes': draft.bytes.length,
  });
}

Future<void> ensureUploaded(
  SnuggleeApi api,
  String bucket,
  String path,
  AttachmentDraft draft,
) async {
  if (draft.uploadedPath == path) return;
  final storage = api.db.storage.from(bucket);
  // The random path belongs to this immutable draft. Check an uncertain previous
  // upload before trying another INSERT; never overwrite an existing object.
  if (!await storage.exists(path)) {
    await storage.uploadBinary(
      path,
      draft.bytes,
      fileOptions: FileOptions(contentType: draft.mime, upsert: false),
    );
  }
  draft.uploadedPath = path;
}
