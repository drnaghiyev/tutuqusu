import 'package:material_ui/material_ui.dart';

import 'dart:math';

import '../data/phrases.dart';
import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';

/// İri, yumşaq rəngli, toxunması asan kart.
class BigTile extends StatelessWidget {
  const BigTile({
    super.key,
    required this.emoji,
    required this.label,
    required this.color,
    required this.onTap,
    this.emojiSize = 64,
    this.subtitle,
  });

  final String emoji;
  final String label;
  final String? subtitle;
  final Color color;
  final VoidCallback onTap;
  final double emojiSize;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: Material(
        color: color,
        borderRadius: BorderRadius.circular(28),
        elevation: 0,
        child: InkWell(
          borderRadius: BorderRadius.circular(28),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: FittedBox(
                    child: Text(emoji, style: TextStyle(fontSize: emojiSize)),
                  ),
                ),
                if (label.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    label,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF37474F),
                    ),
                  ),
                ],
                if (subtitle != null)
                  Text(
                    subtitle!,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 14,
                      color: Color(0xFF607D8B),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Yuxarı küncdəki ulduz sayğacı.
class StarCounter extends StatelessWidget {
  const StarCounter({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Progress.instance,
      builder: (context, _) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('⭐', style: TextStyle(fontSize: 26)),
            const SizedBox(width: 6),
            Text(
              '${Progress.instance.stars}',
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
            ),
          ],
        ),
      ),
    );
  }
}

/// İri, dairəvi hərəkət düyməsi (dinlə, növbəti və s.).
class RoundAction extends StatelessWidget {
  const RoundAction({
    super.key,
    required this.icon,
    required this.label,
    required this.onPressed,
    this.color = const Color(0xFF80CBC4),
  });

  final IconData icon;
  final String label;
  final VoidCallback onPressed;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          button: true,
          label: label,
          child: Material(
            color: color,
            shape: const CircleBorder(),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: onPressed,
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Icon(icon, size: 40, color: Colors.white),
              ),
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          label,
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}

/// Uğurdan sonra qısa təbrik: böyüyən ulduz. Həssas uşaqlar üçün
/// "Hərəkəti azalt" ayarı açıqdırsa animasiya olmadan göstərilir.
Future<void> celebrate(BuildContext context, {String text = 'Əla!'}) async {
  final reduce = AppSettings.instance.reduceMotion;
  final entry = OverlayEntry(
    builder: (_) => IgnorePointer(
      child: Center(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: reduce ? 1 : 0.3, end: 1),
          duration: Duration(milliseconds: reduce ? 1 : 450),
          curve: Curves.elasticOut,
          builder: (_, v, child) => Transform.scale(scale: v, child: child),
          child: Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.95),
              borderRadius: BorderRadius.circular(40),
              boxShadow: const [
                BoxShadow(blurRadius: 24, color: Colors.black12),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('⭐', style: TextStyle(fontSize: 110)),
                Text(
                  text,
                  style: const TextStyle(
                    fontSize: 34,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF00897B),
                    decoration: TextDecoration.none,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
  Overlay.of(context).insert(entry);
  await Future<void>.delayed(const Duration(milliseconds: 1300));
  entry.remove();
}

/// Təsadüfi tərif: səsləndirir və ulduz göstərir.
Future<void> praiseAndCelebrate(BuildContext context) async {
  final i = Random().nextInt(praises.length);
  Speech.instance.play(Phrases.praise(i));
  await celebrate(context, text: praises[i]);
}
