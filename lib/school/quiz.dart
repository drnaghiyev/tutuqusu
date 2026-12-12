import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

/// Seçim variantı: emoji/şəkil, yazı və ya rəng.
class QuizOption {
  const QuizOption({this.emoji, this.text, this.color, this.phrase});
  final String? emoji;
  final String? text;
  final Color? color;

  /// Səhv seçiləndə səsləndirilir ("Bu armuddur")
  final Phrase? phrase;
}

class QuizQuestion {
  QuizQuestion({
    required this.prompt,
    required this.options,
    required this.correct,
    this.audio = const [],
    this.listenOnly = false,
    this.visual,
    this.visualSize = 64,
  });

  /// Ekranda yazılan sual
  final String prompt;

  /// Sualın səsi (ardıcıl ifadələr)
  final List<Phrase> audio;
  final bool listenOnly;

  /// Sualın altında böyük şəkil (emoji sırası, məsələn "🍎🍎🍎")
  final String? visual;
  final double visualSize;
  final List<QuizOption> options;
  final int correct;
}

/// Ümumi test oyunu: [rounds] sual, səhvə cəza yoxdur, ilk cəhddə düz cavab = ulduz.
class QuizScreen extends StatefulWidget {
  const QuizScreen({
    super.key,
    required this.title,
    required this.gameId,
    required this.next,
    this.rounds = 8,
    this.color = const Color(0xFFE3F2FD),
  });

  final String title;
  final String gameId;
  final QuizQuestion Function(int round) next;
  final int rounds;
  final Color color;

  @override
  State<QuizScreen> createState() => _QuizScreenState();
}

class _QuizScreenState extends State<QuizScreen> {
  int _round = 0;
  int _earned = 0;
  late QuizQuestion _q = widget.next(0);
  final Set<int> _wrong = {};
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }

  @override
  void dispose() {
    Speech.instance.stop();
    super.dispose();
  }

  Future<void> _ask() => Speech.instance.playAll(_q.audio);

  Future<void> _pick(int i) async {
    if (_busy) return;
    if (i == _q.correct) {
      _busy = true;
      if (_wrong.isEmpty) {
        _earned++;
        await Progress.instance.addStar(widget.gameId);
      }
      if (!mounted) return;
      await praiseAndCelebrate(context);
      if (!mounted) return;
      _round++;
      if (_round >= widget.rounds) {
        _finish();
        return;
      }
      setState(() {
        _q = widget.next(_round);
        _wrong.clear();
      });
      _busy = false;
      _ask();
    } else {
      setState(() => _wrong.add(i));
      if (_q.listenOnly) {
        await _ask();
        return;
      }
      final ph = _q.options[i].phrase;
      await Speech.instance.playAll([?ph, Phrases.lookAgain]);
    }
  }

  void _finish() {
    Speech.instance.play(Phrases.lessonDone);
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text(
          '🎉 Dərs bitdi!',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 30),
        ),
        content: Text(
          '$_earned ulduz qazandın! ⭐',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 22),
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              setState(() {
                _round = 0;
                _earned = 0;
                _q = widget.next(0);
                _wrong.clear();
                _busy = false;
              });
              _ask();
            },
            child: const Text('Yenidən', style: TextStyle(fontSize: 20)),
          ),
          OutlinedButton(
            onPressed: () {
              Navigator.pop(ctx);
              Navigator.pop(context);
            },
            child: const Text('Çıx', style: TextStyle(fontSize: 20)),
          ),
        ],
      ),
    );
  }

  Widget _option(int i) {
    final o = _q.options[i];
    final faded = _wrong.contains(i);
    Widget child;
    if (o.color != null) {
      child = Container(
        decoration: BoxDecoration(
          color: o.color,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: const Color(0xFFB0BEC5), width: 2),
        ),
      );
    } else {
      child = Center(
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: FittedBox(
            child: Text(
              o.emoji ?? o.text ?? '',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: o.emoji != null ? 90 : 56,
                fontWeight: FontWeight.w800,
                color: const Color(0xFF37474F),
              ),
            ),
          ),
        ),
      );
    }
    return AnimatedOpacity(
      opacity: faded ? 0.3 : 1,
      duration: const Duration(milliseconds: 250),
      child: Material(
        color: o.color != null ? Colors.transparent : widget.color,
        borderRadius: BorderRadius.circular(24),
        child: InkWell(
          borderRadius: BorderRadius.circular(24),
          onTap: () => _pick(i),
          child: child,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('${widget.title}  ${_round + 1}/${widget.rounds}'),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Flexible(
                    child: Text(
                      _q.listenOnly && !AppSettings.instance.soundOn
                          ? _q.audio.first.text
                          : _q.prompt,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 30,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  if (_q.audio.isNotEmpty)
                    IconButton(
                      iconSize: 40,
                      icon: const Icon(
                        Icons.volume_up_rounded,
                        color: Color(0xFF00897B),
                      ),
                      tooltip: 'Yenidən dinlə',
                      onPressed: _busy ? null : _ask,
                    ),
                ],
              ),
            ),
            if (_q.visual != null)
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 4,
                ),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    _q.visual!,
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: _q.visualSize, height: 1.2),
                  ),
                ),
              ),
            Expanded(
              child: LayoutBuilder(
                builder: (context, c) {
                  final n = _q.options.length;
                  final landscape = c.maxWidth > c.maxHeight;
                  final cols = landscape ? n : (n <= 2 ? n : 2);
                  final rows = (n / cols).ceil();
                  final ratio =
                      ((c.maxWidth - 24) / cols) / ((c.maxHeight - 24) / rows);
                  return GridView.count(
                    key: ValueKey(_round),
                    physics: const NeverScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(12),
                    crossAxisCount: cols,
                    mainAxisSpacing: 12,
                    crossAxisSpacing: 12,
                    childAspectRatio: ratio.clamp(0.6, 2.5),
                    children: [for (var i = 0; i < n; i++) _option(i)],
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
