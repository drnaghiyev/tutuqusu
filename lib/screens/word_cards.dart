import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../services/listen.dart';
import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';
import '../widgets/common.dart';

/// Söz kartları: şəkil göstərilir, söz səsləndirilir, uşaq təkrarlayır,
/// valideyn "Dedi!" düyməsi ilə ulduz verir.
class WordCardsScreen extends StatefulWidget {
  const WordCardsScreen({super.key, required this.category});

  final Category category;

  @override
  State<WordCardsScreen> createState() => _WordCardsScreenState();
}

class _WordCardsScreenState extends State<WordCardsScreen> {
  late final PageController _pc = PageController();
  int _index = 0;
  final Set<int> _done = {};
  bool _listening = false;
  String _heard = '';
  int _token = 0;

  List<WordItem> get _items => widget.category.items;

  @override
  void initState() {
    super.initState();
    SpeechCheck.instance.init().then((_) => mounted ? setState(() {}) : null);
    WidgetsBinding.instance.addPostFrameCallback((_) => _present());
  }

  @override
  void dispose() {
    Speech.instance.stop();
    SpeechCheck.instance.stop();
    _pc.dispose();
    super.dispose();
  }

  Future<void> _present() async {
    final w = _items[_index];
    final token = ++_token;
    setState(() => _heard = '');
    await Speech.instance.playAll([Phrases.word(w), Phrases.yourTurn]);
    // Söz deyildikdən sonra uşağı özü dinləyir
    if (mounted && token == _token && SpeechCheck.instance.available) {
      await _listen();
    }
  }

  /// Uşağı dinlə: düz deyəndə ulduz verib növbəti sözə keçir.
  Future<void> _listen() async {
    if (_listening || !SpeechCheck.instance.available) return;
    final i = _index;
    final w = _items[i];
    await Speech.instance.stop();
    setState(() => _listening = true);
    final heard = await SpeechCheck.instance.listen();
    if (!mounted) return;
    setState(() {
      _listening = false;
      _heard = heard.isEmpty ? '' : heard.first;
    });
    if (i != _index) return;
    if (matchScore(heard, [w.word]) >= 0.6) {
      await _said();
    } else if (heard.isNotEmpty) {
      await Speech.instance.playAll([Phrases.slow(w), Phrases.yourTurn]);
    }
  }

  Future<void> _slow() async {
    final w = _items[_index];
    await Speech.instance.playAll([
      Phrases.slow(w),
      Phrases.word(w),
      Phrases.yourTurn,
    ]);
  }

  Future<void> _said() async {
    final w = _items[_index];
    if (!_done.contains(_index)) {
      _done.add(_index);
      await Progress.instance.addStar('soz_kartlari', wordId: w.id);
    }
    if (!mounted) return;
    await praiseAndCelebrate(context);
    _go(1);
  }

  void _go(int delta) {
    final next = _index + delta;
    if (next < 0) return;
    if (next >= _items.length) {
      _finish();
      return;
    }
    _pc.animateToPage(
      next,
      duration: Duration(
        milliseconds: AppSettings.instance.reduceMotion ? 1 : 350,
      ),
      curve: Curves.easeOut,
    );
  }

  void _finish() {
    Speech.instance.play(Phrases.finished);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text(
          '🎉 Afərin!',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 32),
        ),
        content: Text(
          '${_done.length} ulduz qazandın!',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 22),
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              _pc.jumpToPage(0);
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

  @override
  Widget build(BuildContext context) {
    final color = Color(widget.category.colorValue);
    final showText = AppSettings.instance.showText;
    return Scaffold(
      appBar: AppBar(
        title: Text('${widget.category.title}  ${_index + 1}/${_items.length}'),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: PageView.builder(
                controller: _pc,
                itemCount: _items.length,
                onPageChanged: (i) {
                  setState(() => _index = i);
                  _present();
                },
                itemBuilder: (_, i) {
                  final w = _items[i];
                  return Padding(
                    padding: const EdgeInsets.all(20),
                    child: GestureDetector(
                      onTap: _present,
                      child: Container(
                        decoration: BoxDecoration(
                          color: color,
                          borderRadius: BorderRadius.circular(40),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Expanded(
                              child: Padding(
                                padding: const EdgeInsets.all(24),
                                child: FittedBox(
                                  child: Text(
                                    w.emoji,
                                    style: const TextStyle(fontSize: 200),
                                  ),
                                ),
                              ),
                            ),
                            if (showText) ...[
                              Text(
                                w.word,
                                style: const TextStyle(
                                  fontSize: 48,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              if (w.syllables != null &&
                                  w.syllables!.contains('-'))
                                Text(
                                  w.syllables!,
                                  style: const TextStyle(
                                    fontSize: 24,
                                    color: Color(0xFF607D8B),
                                  ),
                                ),
                            ],
                            if (_done.contains(i))
                              const Padding(
                                padding: EdgeInsets.only(top: 8),
                                child: Text(
                                  '⭐',
                                  style: TextStyle(fontSize: 36),
                                ),
                              ),
                            const SizedBox(height: 20),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                _listening
                    ? '👂 Dinləyirəm... de görüm!'
                    : (_heard.isNotEmpty
                          ? '👂 "$_heard" — bir də de!'
                          : 'İndi sən de! 🗣️'),
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF00897B),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 16),
              child: Wrap(
                alignment: WrapAlignment.spaceEvenly,
                spacing: 12,
                runSpacing: 12,
                children: [
                  RoundAction(
                    icon: Icons.arrow_back_rounded,
                    label: 'Geri',
                    color: const Color(0xFFB0BEC5),
                    onPressed: () => _go(-1),
                  ),
                  RoundAction(
                    icon: Icons.volume_up_rounded,
                    label: 'Dinlə',
                    onPressed: _present,
                  ),
                  RoundAction(
                    icon: Icons.slow_motion_video_rounded,
                    label: 'Yavaş',
                    color: const Color(0xFF9FA8DA),
                    onPressed: _slow,
                  ),
                  if (SpeechCheck.instance.available)
                    RoundAction(
                      icon: _listening
                          ? Icons.hearing_rounded
                          : Icons.mic_rounded,
                      label: 'De',
                      color: _listening
                          ? const Color(0xFFE57373)
                          : const Color(0xFF4DB6AC),
                      onPressed: _listen,
                    ),
                  RoundAction(
                    icon: Icons.check_rounded,
                    label: 'Dedi!',
                    color: const Color(0xFF81C784),
                    onPressed: _said,
                  ),
                  RoundAction(
                    icon: Icons.arrow_forward_rounded,
                    label: 'İrəli',
                    color: const Color(0xFFB0BEC5),
                    onPressed: () => _go(1),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
