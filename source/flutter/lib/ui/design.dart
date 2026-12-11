import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/models.dart';

const ink = Color(0xFF100C1C);
const panel = Color(0xFF21182F);
const gold = Color(0xFFFFD17B);
const violet = Color(0xFFB89AFE);
ThemeData snuggleeTheme() => ThemeData(
  useMaterial3: true,
  brightness: Brightness.dark,
  scaffoldBackgroundColor: ink,
  colorScheme: ColorScheme.fromSeed(
    seedColor: violet,
    brightness: Brightness.dark,
    surface: panel,
    primary: violet,
    secondary: gold,
  ),
  appBarTheme: const AppBarTheme(backgroundColor: ink, centerTitle: false),
  inputDecorationTheme: InputDecorationTheme(
    filled: true,
    fillColor: panel,
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(20),
      borderSide: BorderSide.none,
    ),
  ),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      minimumSize: const Size(48, 52),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    ),
  ),
);

class Brand extends StatelessWidget {
  final double size;
  const Brand({super.key, this.size = 130});
  @override
  Widget build(BuildContext context) => Image.asset(
    'assets/brand/logo.png',
    height: size,
    fit: BoxFit.contain,
    semanticLabel: 'Snugglee Live',
  );
}

class JewelCard extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  const JewelCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
  });
  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    margin: const EdgeInsets.only(bottom: 14),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(26),
      gradient: const LinearGradient(colors: [Color(0xFF302040), panel]),
      border: Border.all(color: const Color(0xFF594366)),
      boxShadow: const [
        BoxShadow(
          color: Color(0x33000000),
          blurRadius: 20,
          offset: Offset(0, 8),
        ),
      ],
    ),
    child: child,
  );
}

class Avatar extends StatelessWidget {
  final Member member;
  final double size;
  const Avatar({super.key, required this.member, this.size = 52});
  @override
  Widget build(BuildContext context) => SizedBox(
    width: size,
    height: size,
    child: Stack(
      fit: StackFit.expand,
      children: [
        Padding(
          padding: const EdgeInsets.all(4),
          child: ClipOval(
            child: member.avatar == null
                ? ColoredBox(
                    color: panel,
                    child: Center(
                      child: Text(
                        member.name.isEmpty ? 'S' : member.name.substring(0, 1),
                        style: TextStyle(fontSize: size * .33),
                      ),
                    ),
                  )
                : Image.network(
                    member.avatar!,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const Icon(Icons.person),
                  ),
          ),
        ),
        CustomPaint(painter: FramePainter(member.staff ? gold : violet)),
      ],
    ),
  );
}

class FramePainter extends CustomPainter {
  final Color color;
  FramePainter(this.color);
  @override
  void paint(Canvas c, Size s) {
    final center = s.center(Offset.zero), r = s.shortestSide / 2 - 2;
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..shader = SweepGradient(
        colors: [color, Colors.white, color.withAlpha(80), color],
      ).createShader(Offset.zero & s);
    c.drawCircle(center, r, ring);
    c.drawCircle(
      center,
      r - 3,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = .6
        ..color = color.withAlpha(120),
    );
    for (int i = 0; i < 8; i++) {
      final a = i * math.pi / 4,
          point = center + Offset(math.cos(a) * r, math.sin(a) * r);
      c.drawCircle(point, i % 2 == 0 ? 2 : 1, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(FramePainter old) => old.color != color;
}

class RoleBadge extends StatelessWidget {
  final String role;
  const RoleBadge(this.role, {super.key});
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(
      gradient: LinearGradient(
        colors: role == 'owner'
            ? [gold, const Color(0xFFB47C35)]
            : [violet, const Color(0xFF7650BC)],
      ),
      borderRadius: BorderRadius.circular(7),
      border: Border.all(color: Colors.white38),
    ),
    child: Text(
      role.replaceAll('_', ' ').toUpperCase(),
      style: const TextStyle(
        color: ink,
        fontSize: 9,
        fontWeight: FontWeight.w900,
        letterSpacing: .6,
      ),
    ),
  );
}

Future<void> perform(BuildContext context, Future<void> Function() task) async {
  try {
    await task();
  } catch (e) {
    if (context.mounted)
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(safeFailure(e))));
  }
}

class Loading extends StatelessWidget {
  const Loading({super.key});
  @override
  Widget build(BuildContext context) =>
      const Center(child: CircularProgressIndicator());
}

class Failure extends StatelessWidget {
  final VoidCallback retry;
  const Failure({super.key, required this.retry});
  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.cloud_off_outlined, size: 42, color: gold),
        const SizedBox(height: 16),
        const Text('Could not load this yet.'),
        const SizedBox(height: 12),
        FilledButton(onPressed: retry, child: const Text('Try again')),
      ],
    ),
  );
}

Future<String?> askText(
  BuildContext context,
  String title, {
  String initial = '',
  bool secret = false,
}) async {
  final controller = TextEditingController(text: initial);
  final result = await showDialog<String>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: TextField(
        controller: controller,
        autofocus: true,
        obscureText: secret,
        maxLength: 500,
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(c),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(c, controller.text.trim()),
          child: const Text('Continue'),
        ),
      ],
    ),
  );
  // Dialog route finishes animating after the result; let its TextField dispose first.
  Future<void>.delayed(const Duration(seconds: 1), controller.dispose);
  return result;
}
