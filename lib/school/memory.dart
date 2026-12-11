import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/progress.dart';
import '../services/speech.dart';
import '../widgets/common.dart';
import 'arena_content.dart';

/// Yaddaş kartları: eyni şəkilli iki kartı tap. Açılan kartın adı
/// səsləndirilir, uşaq həm yaddaşı, həm sözləri məşq edir.
class MemoryScreen extends StatefulWidget {
  const MemoryScreen({super.key, this.pairs = 4});
  final int pairs;

  @override
  State<MemoryScreen> createState() => _MemoryScreenState();
}

class _MemoryScreenState extends State<MemoryScreen> {
  late List<WordItem> _cards;
  final Set<int> _open = {};
  final Set<int> _done = {};
  int? _first;
  bool _busy = false;
  int _moves = 0;

  @override
  void initState() {
    super.initState();
    _deal();
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => Speech.instance.play(spMemory),
    );
  }

  void _deal() {
    final pool = allWords.toList()..shuffle(Random());
    final pick = pool.take(widget.pairs).toList();
    _cards = [...pick, ...pick]..shuffle(Random());
    _open.clear();
    _done.clear();
    _first = null;
    _moves = 0;
  }

  @override
  void dispose() {
    Speech.instance.stop();
    super.dispose();
  }

  Future<void> _tap(int i) async {
    if (_busy || _open.contains(i) || _done.contains(i)) return;
    setState(() => _open.add(i));
    Speech.instance.play(Phrases.word(_cards[i]));
    if (_first == null) {
      _first = i;
      return;
    }
    _moves++;
    final a = _first!;
    _first = null;
    if (_cards[a].id == _cards[i].id) {
      setState(() => _done.addAll([a, i]));
      await Progress.instance.addStar('yaddas', wordId: _cards[i].id);
      if (_done.length == _cards.length && mounted) {
        await praiseAndCelebrate(context);
        if (!mounted) return;
        _finish();
      }
    } else {
      _busy = true;
      await Future<void>.delayed(const Duration(milliseconds: 1100));
      if (!mounted) return;
      setState(() {
        _open.removeAll([a, i]);
        _busy = false;
      });
    }
  }

  void _finish() {
    Speech.instance.play(Phrases.lessonDone);
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('🎉 Hamısını tapdın!', textAlign: TextAlign.center),
        content: Text(
          '🧠 $_moves gediş',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.pop(ctx);
              Navigator.pop(context);
            },
            child: const Text('Çıx', style: TextStyle(fontSize: 20)),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              setState(_deal);
            },
            child: const Text('Yenə oyna', style: TextStyle(fontSize: 20)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final n = _cards.length;
    return Scaffold(
      backgroundColor: const Color(0xFFE1F5FE),
      appBar: AppBar(
        backgroundColor: const Color(0xFFE1F5FE),
        title: const Text('🧠 Yaddaş kartları'),
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) {
            final cols = c.maxWidth > c.maxHeight
                ? (n <= 8 ? 4 : (n <= 12 ? 6 : 8))
                : (n <= 8 ? 2 : (n <= 12 ? 3 : 4));
            final rows = (n / cols).ceil();
            final size = min(
              (c.maxWidth - 24) / cols - 12,
              (c.maxHeight - 24) / rows - 12,
            );
            return Center(
              child: Wrap(
                spacing: 12,
                runSpacing: 12,
                alignment: WrapAlignment.center,
                children: [
                  for (var i = 0; i < n; i++)
                    GestureDetector(
                      onTap: () => _tap(i),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 250),
                        width: size,
                        height: size,
                        decoration: BoxDecoration(
                          color: _done.contains(i)
                              ? const Color(0xFFC8E6C9)
                              : (_open.contains(i)
                                    ? Colors.white
                                    : const Color(0xFF29B6F6)),
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: const [
                            BoxShadow(blurRadius: 6, color: Colors.black26),
                          ],
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          _open.contains(i) || _done.contains(i)
                              ? _cards[i].emoji
                              : '❓',
                          style: TextStyle(fontSize: size * 0.5),
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
