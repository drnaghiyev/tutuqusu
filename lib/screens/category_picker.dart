import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

class CategoryPicker extends StatelessWidget {
  const CategoryPicker({super.key, required this.title, required this.onPick});

  final String title;
  final Widget Function(Category) onPick;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: const [StarCounter()]),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) => GridView.count(
            padding: const EdgeInsets.all(16),
            crossAxisCount: c.maxWidth > 700 ? 4 : 2,
            mainAxisSpacing: 16,
            crossAxisSpacing: 16,
            children: [
              for (final cat in allCategories)
                BigTile(
                  emoji: cat.emoji,
                  label: cat.title,
                  color: Color(cat.colorValue),
                  onTap: () {
                    Speech.instance.play(Phrases.category(cat));
                    Navigator.of(context)
                        .push(MaterialPageRoute(builder: (_) => onPick(cat)));
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }
}
