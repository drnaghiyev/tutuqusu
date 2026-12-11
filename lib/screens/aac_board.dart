import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

/// "İstəyirəm" — danışmayan və ya az danışan uşaqlar üçün
/// şəkilli ünsiyyət lövhəsi (AAC). Şəkilə toxunanda cümlə səslənir.
class AacBoardScreen extends StatefulWidget {
  const AacBoardScreen({super.key});

  @override
  State<AacBoardScreen> createState() => _AacBoardScreenState();
}

class _AacBoardScreenState extends State<AacBoardScreen> {
  AacItem? _last;

  @override
  void dispose() {
    Speech.instance.stop();
    super.dispose();
  }

  void _tap(AacItem item) {
    setState(() => _last = item);
    Speech.instance.play(Phrases.aac(item));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('İstəyirəm')),
      body: SafeArea(
        child: Column(
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              height: 96,
              margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
              padding: const EdgeInsets.symmetric(horizontal: 20),
              decoration: BoxDecoration(
                color: _last == null
                    ? const Color(0xFFF5F5F5)
                    : Color(_last!.colorValue),
                borderRadius: BorderRadius.circular(24),
              ),
              child: InkWell(
                onTap: _last == null ? null : () => _tap(_last!),
                child: Row(
                  children: [
                    Text(
                      _last?.emoji ?? '👆',
                      style: const TextStyle(fontSize: 52),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Text(
                        _last?.phrase ?? 'Şəkilə toxun',
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: LayoutBuilder(
                builder: (context, c) => GridView.count(
                  padding: const EdgeInsets.all(16),
                  crossAxisCount: c.maxWidth > 700
                      ? 6
                      : (c.maxWidth > 420 ? 4 : 3),
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  children: [
                    for (final a in aacItems)
                      BigTile(
                        emoji: a.emoji,
                        label: a.label,
                        color: Color(a.colorValue),
                        emojiSize: 48,
                        onTap: () => _tap(a),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
