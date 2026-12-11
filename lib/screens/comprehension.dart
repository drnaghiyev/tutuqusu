import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/words.dart';
import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

/// "Tap görüm!" — passiv lüğət və anlama: "Alma hardadır?"
/// Səhv seçimdə cəza yoxdur, yalnız yumşaq "Yenə bax" ipucu.
class ComprehensionScreen extends StatefulWidget {
  const ComprehensionScreen({super.key, required this.category});

  final Category category;

  @override
  State<ComprehensionScreen> createState() => _ComprehensionScreenState();
}

class _ComprehensionScreenState extends State<ComprehensionScreen> {
  final _rnd = Random();
  late List<WordItem> _options;
  late WordItem _target;
  final Set<String> _wrong = {};
  bool _busy = false;
  int _round = 0;
  bool _firstTry = true;

  @override
  void initState() {
    super.initState();
    _newRound(speak: false);
    WidgetsBinding.instance.addPostFrameCallback((_) => _askQuestion());
  }

  @override
  void dispose() {
    Speech.instance.stop();
    super.dispose();
  }

  void _newRound({bool speak = true}) {
    final items = widget.category.items.toList()..shuffle(_rnd);
    final n = AppSettings.instance.choiceCount
        .clamp(2, min(4, items.length))
        .toInt();
    _options = items.take(n).toList();
    _target = _options[_rnd.nextInt(_options.length)];
    _wrong.clear();
    _firstTry = true;
    _round++;
    if (speak) _askQuestion();
  }

  Future<void> _askQuestion() => Speech.instance.say(
    '${_target.word} hardadır?',
    id: '${_target.id}_harda',
  );

  Future<void> _pick(WordItem w) async {
    if (_busy) return;
    if (w.id == _target.id) {
      _busy = true;
      if (_firstTry) {
        await Progress.instance.addStar('anlama', wordId: '${w.id}_anlama');
      }
      final praise = (praises.toList()..shuffle()).first;
      Speech.instance.say('$praise Bu ${w.word.toLowerCase()}!');
      if (!mounted) return;
      await celebrate(context, text: praise);
      if (!mounted) return;
      setState(_newRound);
      _busy = false;
    } else {
      _firstTry = false;
      setState(() => _wrong.add(w.id));
      await Speech.instance.say(
        'Bu ${w.word.toLowerCase()}. Yenə bax: ${_target.word.toLowerCase()} hardadır?',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final cols = _options.length <= 2 ? 1 : 2;
    return Scaffold(
      appBar: AppBar(
        title: Text('Tap görüm! · ${widget.category.title}'),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Flexible(
                    child: Text(
                      '${_target.word} hardadır?',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 34,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    iconSize: 40,
                    tooltip: 'Sualı təkrarla',
                    icon: const Icon(
                      Icons.volume_up_rounded,
                      color: Color(0xFF00897B),
                    ),
                    onPressed: _askQuestion,
                  ),
                ],
              ),
            ),
            Expanded(
              child: LayoutBuilder(
                builder: (context, c) {
                  final landscape = c.maxWidth > c.maxHeight;
                  final crossCount = landscape ? _options.length : cols;
                  final rows = (_options.length / crossCount).ceil();
                  final ratio =
                      (c.maxWidth / crossCount) / (c.maxHeight / rows);
                  return GridView.count(
                    key: ValueKey(_round),
                    physics: const NeverScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(12),
                    crossAxisCount: crossCount,
                    childAspectRatio: ratio.clamp(0.5, 3.0),
                    mainAxisSpacing: 12,
                    crossAxisSpacing: 12,
                    children: [
                      for (final w in _options)
                        AnimatedOpacity(
                          opacity: _wrong.contains(w.id) ? 0.35 : 1,
                          duration: const Duration(milliseconds: 250),
                          child: BigTile(
                            emoji: w.emoji,
                            label: '',
                            emojiSize: 120,
                            color: Color(widget.category.colorValue),
                            onTap: () => _pick(w),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
