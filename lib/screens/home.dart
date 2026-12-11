import 'package:material_ui/material_ui.dart';

import '../services/speech.dart';
import '../widgets/common.dart';
import 'aac_board.dart';
import 'category_picker.dart';
import 'comprehension.dart';
import 'parent_area.dart';
import 'sound_imitation.dart';
import 'word_cards.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  void _open(BuildContext context, Widget page) {
    Speech.instance.stop();
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final games = [
      (
        '🃏',
        'Söz kartları',
        const Color(0xFFFFE0B2),
        () => _open(
          context,
          CategoryPicker(
            title: 'Söz kartları',
            onPick: (c) => WordCardsScreen(category: c),
          ),
        ),
      ),
      (
        '🐮',
        'Kim necə deyir?',
        const Color(0xFFC8E6C9),
        () => _open(context, const SoundImitationScreen()),
      ),
      (
        '🔍',
        'Tap görüm!',
        const Color(0xFFBBDEFB),
        () => _open(
          context,
          CategoryPicker(
            title: 'Tap görüm!',
            onPick: (c) => ComprehensionScreen(category: c),
          ),
        ),
      ),
      (
        '🗣️',
        'İstəyirəm',
        const Color(0xFFE1BEE7),
        () => _open(context, const AacBoardScreen()),
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('🦜 Nitq otağı'),
        actions: [
          const StarCounter(),
          IconButton(
            tooltip: 'Valideyn bölməsi',
            iconSize: 30,
            icon: const Icon(Icons.lock_outline),
            onPressed: () async {
              if (await parentGate(context) && context.mounted) {
                _open(context, const ParentArea());
              }
            },
          ),
        ],
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) {
            final cols = c.maxWidth > 700 ? 4 : 2;
            return GridView.count(
              padding: const EdgeInsets.all(16),
              crossAxisCount: cols,
              mainAxisSpacing: 16,
              crossAxisSpacing: 16,
              children: [
                for (final g in games)
                  BigTile(
                    emoji: g.$1,
                    label: g.$2,
                    color: g.$3,
                    emojiSize: 80,
                    onTap: g.$4,
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}
