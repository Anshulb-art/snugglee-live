import 'package:flutter/material.dart';

class GiftArt extends StatelessWidget {
  final String kind;
  final double size;
  const GiftArt({super.key, required this.kind, this.size = 64});
  static const kinds = [
    'rose',
    'heart',
    'crown',
    'car',
    'galaxy',
    'castle',
    'coffee',
    'teddy',
    'butterfly',
    'fireworks',
    'diamond',
    'rocket',
    'ring',
    'wings',
    'phoenix',
    'yacht',
  ];
  @override
  Widget build(BuildContext context) {
    final i = kinds.indexOf(kind);
    if (i < 0) return Icon(Icons.redeem, size: size);
    return Semantics(
      label: '$kind gift',
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          width: size,
          height: size,
          child: Stack(
            clipBehavior: Clip.hardEdge,
            children: [
              Positioned(
                left: -(i % 4) * size,
                top: -(i ~/ 4) * size,
                width: size * 4,
                height: size * 4,
                child: Image.asset(
                  'assets/gifts/premium-atlas.png',
                  fit: BoxFit.fill,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
