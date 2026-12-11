import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Overlay-only sprite playback. Never changes room layout or claims ownership.
/// Call only after the server confirms an equipped, unexpired entrance.
class EntrancePlayer extends StatefulWidget {
  final String asset;
  final VoidCallback onComplete;
  const EntrancePlayer({
    super.key,
    required this.asset,
    required this.onComplete,
  });
  @override
  State<EntrancePlayer> createState() => _EntrancePlayerState();
}

class _EntrancePlayerState extends State<EntrancePlayer>
    with SingleTickerProviderStateMixin {
  late final AnimationController controller =
      AnimationController(vsync: this, duration: const Duration(seconds: 5))
        ..addStatusListener((s) {
          if (s == AnimationStatus.completed) widget.onComplete();
        });
  ui.Image? atlas;
  bool reduce = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    reduce = MediaQuery.disableAnimationsOf(context);
  }

  Future<void> load() async {
    try {
      final bytes = await rootBundle.load(widget.asset);
      final codec = await ui.instantiateImageCodec(bytes.buffer.asUint8List());
      final frame = await codec.getNextFrame();
      codec.dispose();
      if (!mounted) {
        frame.image.dispose();
        return;
      }
      setState(() => atlas = frame.image);
      controller.forward();
    } catch (_) {
      if (mounted) widget.onComplete();
    }
  }

  @override
  void dispose() {
    controller.dispose();
    atlas?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: RepaintBoundary(
      child: AnimatedBuilder(
        animation: controller,
        builder: (_, __) {
          if (atlas == null) return const SizedBox.expand();
          return Opacity(
            opacity:
                (controller.value < .12
                        ? controller.value / .12
                        : controller.value > .82
                        ? (1 - controller.value) / .18
                        : 1)
                    .clamp(0.0, 1.0)
                    .toDouble(),
            child: CustomPaint(
              painter: _AtlasPainter(
                atlas!,
                reduce ? 0 : (controller.value * 120).floor() % 16,
              ),
              size: Size.infinite,
            ),
          );
        },
      ),
    ),
  );
}

class _AtlasPainter extends CustomPainter {
  final ui.Image image;
  final int frame;
  _AtlasPainter(this.image, this.frame);
  @override
  void paint(Canvas canvas, Size size) {
    final w = image.width / 4, h = image.height / 4;
    final source = Rect.fromLTWH((frame % 4) * w, (frame ~/ 4) * h, w, h);
    final target = applyBoxFit(BoxFit.contain, Size(w, h), size).destination;
    canvas.drawImageRect(
      image,
      source,
      Alignment.center.inscribe(target, Offset.zero & size),
      Paint()..filterQuality = FilterQuality.high,
    );
  }

  @override
  bool shouldRepaint(_AtlasPainter old) =>
      old.frame != frame || old.image != image;
}

String? entranceAsset(String sku) {
  final lower = sku.toLowerCase();
  const variants = {
    'blossom': 'blossom_love-v6',
    'storm': 'storm_titan-v6',
    'shadow': 'shadow_reaper-v6',
    'pegasus': 'heavenly_pegasus-v6',
    'galaxy': 'galaxy_portal-v6',
    'angel': 'angelic_ascension-v6',
    'king': 'kings_arrival-v6',
    'phoenix': 'phoenix_rebirth-v6',
    'yacht': 'royal_yacht-v6',
    'infernal': 'infernal-v2',
    'dragon': 'dragon-v3',
    'jet': 'jet-v2',
    'thunder': 'thunder-v3',
    'limo': 'limo-v3',
    'cruiser': 'cruiser-v3',
    'hypercar': 'hypercar-v3',
  };
  for (final e in variants.entries) {
    if (lower.contains(e.key)) return 'assets/entrances/atlases/${e.value}.png';
  }
  return null;
}
