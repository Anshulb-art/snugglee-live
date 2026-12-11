import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';
import '../core/api.dart';

/// Signed URLs are created only on demand, never exposed as copyable app content.
class PrivateMedia extends StatefulWidget {
  final SnuggleeApi api;
  final String bucket, path, kind;
  const PrivateMedia({
    super.key,
    required this.api,
    required this.bucket,
    required this.path,
    required this.kind,
  });
  @override
  State<PrivateMedia> createState() => _PrivateMediaState();
}

class _PrivateMediaState extends State<PrivateMedia>
    with WidgetsBindingObserver {
  VideoPlayerController? player;
  String? url;
  bool busy = false, failed = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) player?.pause();
  }

  Future<void> open() async {
    if (busy) return;
    setState(() {
      busy = true;
      failed = false;
    });
    try {
      final signed = await widget.api.db.storage
          .from(widget.bucket)
          .createSignedUrl(widget.path, 300);
      if (!mounted) return;
      if (widget.kind == 'image') {
        setState(() => url = signed);
      } else {
        await player?.dispose();
        player = null;
        final next = VideoPlayerController.networkUrl(Uri.parse(signed));
        try {
          await next.initialize();
          if (!mounted) {
            await next.dispose();
            return;
          }
          player = next;
          setState(() => url = signed);
        } catch (_) {
          await next.dispose();
          rethrow;
        }
      }
    } catch (_) {
      if (mounted) setState(() => failed = true);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (ModalRoute.of(context)?.isCurrent == false) player?.pause();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    player?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (url == null || failed)
      return TextButton.icon(
        onPressed: busy ? null : open,
        icon: Icon(
          widget.kind == 'image'
              ? Icons.image_outlined
              : widget.kind == 'audio'
              ? Icons.audiotrack
              : Icons.play_circle_outline,
        ),
        label: Text(
          busy
              ? 'Loading…'
              : failed
              ? 'Retry media'
              : 'Open ${widget.kind}',
        ),
      );
    if (widget.kind == 'image')
      return GestureDetector(
        onTap: () => showDialog(
          context: context,
          builder: (c) => Dialog(
            child: Stack(
              children: [
                InteractiveViewer(
                  child: Image.network(
                    url!,
                    fit: BoxFit.contain,
                    errorBuilder: (_, _, _) => const Padding(
                      padding: EdgeInsets.all(24),
                      child: Text('Photo unavailable'),
                    ),
                  ),
                ),
                Positioned(
                  right: 0,
                  top: 0,
                  child: IconButton(
                    tooltip: 'Close photo',
                    onPressed: () => Navigator.pop(c),
                    icon: const Icon(Icons.close),
                  ),
                ),
              ],
            ),
          ),
        ),
        child: Image.network(
          url!,
          width: 260,
          height: 190,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) =>
              TextButton(onPressed: open, child: const Text('Reload photo')),
        ),
      );
    final p = player;
    if (p == null) return const SizedBox.shrink();
    return SizedBox(
      width: 260,
      child: Column(
        children: [
          if (widget.kind == 'video')
            AspectRatio(
              aspectRatio: p.value.aspectRatio > 0
                  ? p.value.aspectRatio
                  : 16 / 9,
              child: VideoPlayer(p),
            ),
          ValueListenableBuilder<VideoPlayerValue>(
            valueListenable: p,
            builder: (c, v, _) => Column(
              children: [
                if (v.hasError)
                  TextButton(
                    onPressed: open,
                    child: const Text('Reload media'),
                  ),
                VideoProgressIndicator(p, allowScrubbing: true),
                IconButton(
                  tooltip: v.isPlaying ? 'Pause' : 'Play',
                  onPressed: () async {
                    try {
                      if (v.isPlaying) {
                        await p.pause();
                      } else {
                        await p.play();
                      }
                    } catch (_) {
                      if (mounted) setState(() => failed = true);
                    }
                  },
                  icon: Icon(
                    v.isPlaying ? Icons.pause_circle : Icons.play_circle,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
