import 'package:flutter/material.dart';

import 'design.dart';

/// Original Snugglee enamel/metal collection, drawn at device resolution.
class TierCrest extends StatelessWidget {
  final int tier;
  final double size;
  final bool prestige;
  const TierCrest({
    super.key,
    required this.tier,
    this.size = 144,
    this.prestige = false,
  });
  @override
  Widget build(BuildContext context) {
    final level = tier.clamp(1, 8);
    return Semantics(
      label: '${prestige ? 'Aristocracy' : 'VIP'} tier $level',
      child: SizedBox(
        width: size,
        height: size,
        child: level == 8
            ? Stack(
                alignment: Alignment.bottomCenter,
                children: [
                  Image.asset(
                    'assets/collections/sovereign/crest-v1.png',
                    filterQuality: FilterQuality.high,
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: ink,
                      border: Border.all(color: gold),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Text(
                      'VIII',
                      style: TextStyle(
                        color: gold,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              )
            : CustomPaint(painter: _CrestPainter(level, prestige)),
      ),
    );
  }
}

class _CrestPainter extends CustomPainter {
  final int level;
  final bool prestige;
  _CrestPainter(this.level, this.prestige);
  static const tones = [
    Color(0xFFB8FFE2),
    Color(0xFFC9F2FF),
    Color(0xFFE6D0FF),
    Color(0xFFFFE0F1),
    Color(0xFFFFE8B5),
    Color(0xFFFFF5C2),
    Color(0xFFEDE1FF),
  ];
  static const depths = [
    Color(0xFF248B75),
    Color(0xFF2260B2),
    Color(0xFF7435B6),
    Color(0xFFA53078),
    Color(0xFFBF5A21),
    Color(0xFFA8781B),
    Color(0xFF6239AF),
  ];
  Path polygon(List<Offset> points) => Path()..addPolygon(points, true);
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.scale(size.width / 144, size.height / 144);
    final light = tones[level - 1], deep = depths[level - 1];
    final metal = Paint()
      ..shader = const LinearGradient(
        colors: [
          Color(0xFFFFF9D9),
          Color(0xFFE8BC62),
          Color(0xFF8A521D),
          Color(0xFFFFF5C2),
          Color(0xFFD8A548),
          Color(0xFF86531F),
          Color(0xFFFFE8A2),
        ],
        stops: [0, .18, .37, .48, .63, .8, 1],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(const Rect.fromLTWH(0, 0, 144, 144));
    final enamel = Paint()
      ..shader = LinearGradient(
        colors: [light, deep, deep, ink],
        stops: const [0, .22, .6, 1],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(const Rect.fromLTWH(43, 31, 58, 87));
    c.drawCircle(const Offset(72, 75), 54, Paint()..color = deep.withAlpha(30));
    for (final flip in [false, true]) {
      c.save();
      if (flip) {
        c.translate(144, 0);
        c.scale(-1, 1);
      }
      final wing = Path()
        ..moveTo(47, 94)
        ..cubicTo(17, 89, 4, 61, level >= 5 ? 3 : 9, level >= 5 ? 27 : 48)
        ..lineTo(26, 56)
        ..lineTo(22, 40)
        ..lineTo(46, 56)
        ..lineTo(54, 79)
        ..close();
      c.drawPath(wing, metal);
      for (int n = 0; n < 4; n++) {
        final feather = Path()
          ..moveTo(14 + n * 5.0, 48 + n * 10.0)
          ..quadraticBezierTo(23 + n * 3.0, 69 + n * 8.0, 47, 80 + n * 4.0)
          ..lineTo(39 + n * 1.0, 71 + n * 4.0)
          ..close();
        c.drawPath(feather, Paint()..color = light.withAlpha(200 - n * 30));
      }
      c.restore();
    }
    final shield = polygon(const [
      Offset(72, 24),
      Offset(108, 40),
      Offset(106, 84),
      Offset(91, 108),
      Offset(72, 126),
      Offset(53, 108),
      Offset(38, 84),
      Offset(36, 40),
    ]);
    c.drawShadow(shield, Colors.black, 5, false);
    c.drawPath(shield, metal);
    final inner = polygon(const [
      Offset(72, 31),
      Offset(101, 45),
      Offset(99, 83),
      Offset(85, 105),
      Offset(72, 118),
      Offset(59, 105),
      Offset(45, 83),
      Offset(43, 45),
    ]);
    c.drawPath(inner, enamel);
    c.drawPath(
      inner,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.1
        ..color = const Color(0xFFFFF0BC),
    );
    c.drawPath(
      polygon(const [
        Offset(72, 37),
        Offset(96, 48),
        Offset(72, 70),
        Offset(48, 48),
      ]),
      Paint()..color = light.withAlpha(70),
    );
    final crown = polygon(const [
      Offset(52, 44),
      Offset(48, 24),
      Offset(62, 33),
      Offset(72, 14),
      Offset(82, 33),
      Offset(96, 24),
      Offset(92, 44),
    ]);
    c.drawPath(crown, metal);
    c.drawPath(
      polygon(const [
        Offset(72, 24),
        Offset(78, 33),
        Offset(72, 41),
        Offset(66, 33),
      ]),
      Paint()..color = light,
    );
    for (final p in [
      const Offset(48, 24),
      const Offset(72, 14),
      const Offset(96, 24),
    ]) {
      c.drawCircle(p, 2.4, Paint()..color = gold);
    }
    final roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][level - 1];
    final text = TextPainter(
      text: TextSpan(
        text: roman,
        style: const TextStyle(
          color: Color(0xFFFFF7DA),
          fontSize: 26,
          fontWeight: FontWeight.w900,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    text.paint(c, Offset(72 - text.width / 2, 57));
    final ribbon = Path()
      ..moveTo(41, 82)
      ..quadraticBezierTo(72, 91, 103, 82)
      ..lineTo(102, 103)
      ..quadraticBezierTo(72, 114, 42, 103)
      ..close();
    c.drawPath(ribbon, metal);
    final label = TextPainter(
      text: TextSpan(
        text: prestige ? 'PRESTIGE' : 'SNUGGLEE',
        style: const TextStyle(
          color: ink,
          fontSize: 9,
          fontWeight: FontWeight.w900,
          letterSpacing: 1,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    label.paint(c, Offset(72 - label.width / 2, 94));
    c.drawPath(
      polygon(const [
        Offset(72, 110),
        Offset(78, 117),
        Offset(72, 124),
        Offset(66, 117),
      ]),
      Paint()..color = light,
    );
    c.restore();
  }

  @override
  bool shouldRepaint(_CrestPainter old) =>
      old.level != level || old.prestige != prestige;
}
