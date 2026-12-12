import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../services/listen.dart';
import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';
import '../widgets/common.dart';
import 'arena_content.dart';
import 'quiz.dart';

/// Oyunun görünüşü: top hara gedir, nə ilə qeyd olunur.
class ArenaTheme {
  const ArenaTheme(
    this.ball,
    this.target,
    this.miss,
    this.bg,
    this.ground, {
    this.success = spPoint,
    this.unit = 'xal',
  });
  final String ball;
  final String target;
  final String miss;
  final Color bg;
  final Color ground;
  final Phrase success;
  final String unit;

  static const football = ArenaTheme(
    '⚽',
    '🥅',
    '🧤',
    Color(0xFFE8F5E9),
    Color(0xFF66BB6A),
    success: spGoal,
    unit: 'qol',
  );
  static const basketball = ArenaTheme(
    '🏀',
    '🗑️',
    '🙅',
    Color(0xFFFFF3E0),
    Color(0xFFD7A86E),
    success: spBasket,
  );
  static const volleyball = ArenaTheme(
    '🏐',
    '🏆',
    '🙅',
    Color(0xFFFFFDE7),
    Color(0xFFFFE082),
  );
  static const tennis = ArenaTheme(
    '🎾',
    '🏆',
    '🙅',
    Color(0xFFE3F2FD),
    Color(0xFF4DB6AC),
  );
  static const train = ArenaTheme(
    '🚂',
    '🏁',
    '🚧',
    Color(0xFFF3E5F5),
    Color(0xFFBCAAA4),
  );
  static const magic = ArenaTheme(
    '✨',
    '🎩',
    '💨',
    Color(0xFFEDE7F6),
    Color(0xFFB39DDB),
  );
  static const logic = ArenaTheme(
    '🧩',
    '🏆',
    '💭',
    Color(0xFFE1F5FE),
    Color(0xFF81D4FA),
  );
}

/// Raund: ya danışıq ([speak]), ya seçim ([choice]).
class ArenaRound {
  ArenaRound.speak(SpeakItem this.speak) : choice = null;
  ArenaRound.choice(QuizQuestion this.choice) : speak = null;
  final SpeakItem? speak;
  final QuizQuestion? choice;
}

class ArenaGame extends StatefulWidget {
  const ArenaGame({
    super.key,
    required this.title,
    required this.gameId,
    required this.theme,
    required this.next,
    this.rounds = 6,
  });

  final String title;
  final String gameId;
  final ArenaTheme theme;
  final ArenaRound Function(int round) next;
  final int rounds;

  @override
  State<ArenaGame> createState() => _ArenaGameState();
}

enum _Mode { ready, listening, retry, judge, done }

class _ArenaGameState extends State<ArenaGame>
    with SingleTickerProviderStateMixin {
  late final AnimationController _shot = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  );
  int _round = 0;
  int _score = 0;
  int _tries = 0;
  bool _hit = true;
  bool _busy = false;
  late ArenaRound _r = widget.next(0);
  _Mode _mode = _Mode.ready;
  String _heard = '';
  double _level = 0;
  final Set<int> _wrong = {};

  @override
  void initState() {
    super.initState();
    SpeechCheck.instance.init().then((_) => mounted ? setState(() {}) : null);
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }

  @override
  void dispose() {
    _shot.dispose();
    Speech.instance.stop();
    SpeechCheck.instance.stop();
    super.dispose();
  }

  Future<void> _ask() =>
      Speech.instance.playAll(_r.speak?.audio ?? _r.choice!.audio);

  Future<void> _listen() async {
    if (_busy) return;
    if (!SpeechCheck.instance.available) {
      setState(() => _mode = _Mode.judge);
      return;
    }
    await Speech.instance.stop();
    setState(() {
      _mode = _Mode.listening;
      _heard = '';
    });
    final heard = await SpeechCheck.instance.listen(
      onLevel: (l) => mounted ? setState(() => _level = l) : null,
    );
    if (!mounted) return;
    final s = _r.speak!;
    final score = matchScore(heard, s.targets);
    _heard = heard.isEmpty ? '' : heard.first;
    if (score >= 0.6) {
      await _success();
    } else {
      _tries++;
      setState(() => _mode = _tries >= 2 ? _Mode.judge : _Mode.retry);
      await _animate(false);
      await Speech.instance.playAll([spAgain, ...s.hint]);
    }
  }

  Future<void> _animate(bool hit) async {
    _hit = hit;
    if (AppSettings.instance.reduceMotion) return;
    await _shot.forward(from: 0);
  }

  Future<void> _success() async {
    if (_busy) return;
    _busy = true;
    if (_tries < 3) {
      _score++;
      await Progress.instance.addStar(widget.gameId, wordId: _r.speak?.wordId);
    }
    if (!mounted) return;
    setState(() => _mode = _Mode.ready);
    // Əvvəlcə top qapıya girir, sonra "Qol!", sonra tərif: səslər bir-birini kəsmir
    await Speech.instance.stop();
    await _animate(true);
    if (!mounted) return;
    await Future<void>.delayed(const Duration(milliseconds: 250));
    await Speech.instance.playAll([widget.theme.success]);
    if (!mounted) return;
    final i = Random().nextInt(praises.length);
    await Future.wait([
      Speech.instance.playAll([Phrases.praise(i)]),
      celebrate(context, text: praises[i]),
    ]);
    if (!mounted) return;
    _round++;
    if (_round >= widget.rounds) {
      _finish();
      return;
    }
    setState(() {
      _r = widget.next(_round);
      _tries = 0;
      _wrong.clear();
      _heard = '';
      _mode = _Mode.ready;
      _shot.reset();
    });
    _busy = false;
    _ask();
  }

  Future<void> _skip() async {
    _round++;
    if (_round >= widget.rounds) {
      _finish();
      return;
    }
    setState(() {
      _r = widget.next(_round);
      _tries = 0;
      _wrong.clear();
      _heard = '';
      _mode = _Mode.ready;
      _shot.reset();
    });
    _ask();
  }

  Future<void> _pick(int i) async {
    if (_busy) return;
    final q = _r.choice!;
    if (i == q.correct) {
      if (_wrong.isNotEmpty) _tries = 3; // ulduz yalnız ilk cəhdə
      await _success();
    } else {
      setState(() => _wrong.add(i));
      await _animate(false);
      final ph = q.options[i].phrase;
      await Speech.instance.playAll([?ph, Phrases.lookAgain]);
    }
  }

  void _finish() {
    setState(() => _mode = _Mode.done);
    Speech.instance.play(Phrases.lessonDone);
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('🎉 Oyun bitdi!', textAlign: TextAlign.center),
        content: Text(
          '${widget.theme.ball} $_score ${widget.theme.unit}\n⭐ +$_score',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800),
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
              setState(() {
                _round = 0;
                _score = 0;
                _tries = 0;
                _busy = false;
                _wrong.clear();
                _r = widget.next(0);
                _mode = _Mode.ready;
                _shot.reset();
              });
              _ask();
            },
            child: const Text('Yenə oyna', style: TextStyle(fontSize: 20)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.theme;
    return Scaffold(
      backgroundColor: t.bg,
      appBar: AppBar(
        backgroundColor: t.bg,
        title: Text(widget.title),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Center(
              child: Text(
                '${t.ball} $_score   ${_round + 1}/${widget.rounds}',
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, c) {
            final wide = c.maxWidth > c.maxHeight;
            final scene = _Scene(theme: t, anim: _shot, hit: _hit);
            final content = _content();
            return wide
                ? Row(
                    children: [
                      Expanded(flex: 4, child: scene),
                      Expanded(flex: 6, child: content),
                    ],
                  )
                : Column(
                    children: [
                      SizedBox(height: c.maxHeight * 0.26, child: scene),
                      Expanded(child: content),
                    ],
                  );
          },
        ),
      ),
    );
  }

  Widget _content() {
    final s = _r.speak;
    final q = _r.choice;
    final showText = AppSettings.instance.showText;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(
            s?.prompt ?? q!.prompt,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Expanded(
            child: Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (s != null || q!.visual != null)
                      GestureDetector(
                        onTap: _ask,
                        child: Text(
                          s?.emoji ?? q!.visual!,
                          style: TextStyle(
                            fontSize: s != null
                                ? (s.emoji.runes.length > 4 ? 56 : 110)
                                : q!.visualSize,
                          ),
                        ),
                      ),
                    if (s?.text != null && showText)
                      Text(
                        s!.text!,
                        style: const TextStyle(
                          fontSize: 34,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 2,
                        ),
                      ),
                    if (s != null &&
                        (_mode == _Mode.retry || _mode == _Mode.judge))
                      Text(
                        s.answer,
                        style: const TextStyle(
                          fontSize: 32,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF00695C),
                        ),
                      ),
                    if (_heard.isNotEmpty)
                      Text(
                        '👂 "$_heard"',
                        style: const TextStyle(
                          fontSize: 20,
                          color: Colors.black54,
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
          if (s != null) _speakControls() else _options(q!),
        ],
      ),
    );
  }

  Widget _speakControls() {
    if (_mode == _Mode.judge) {
      return Column(
        children: [
          Text(
            SpeechCheck.instance.available
                ? 'Valideyn: uşaq düz dedisə təsdiqləyin'
                : 'Uşaq sözü desin, siz təsdiqləyin',
            style: const TextStyle(fontSize: 18, color: Colors.black54),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            alignment: WrapAlignment.center,
            children: [
              FilledButton.icon(
                onPressed: _success,
                icon: const Text('👍', style: TextStyle(fontSize: 28)),
                label: const Text('Düz dedi', style: TextStyle(fontSize: 22)),
              ),
              FilledButton.tonalIcon(
                onPressed: () {
                  _tries = 0;
                  if (SpeechCheck.instance.available) {
                    _listen();
                  } else {
                    Speech.instance.playAll(_r.speak!.hint);
                  }
                },
                icon: const Text('🔁', style: TextStyle(fontSize: 28)),
                label: const Text('Yenə', style: TextStyle(fontSize: 22)),
              ),
              TextButton(
                onPressed: _skip,
                child: const Text('Keç ➡️', style: TextStyle(fontSize: 20)),
              ),
            ],
          ),
        ],
      );
    }
    final listening = _mode == _Mode.listening;
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        IconButton.filledTonal(
          iconSize: 40,
          onPressed: _ask,
          icon: const Text('🔊', style: TextStyle(fontSize: 36)),
        ),
        const SizedBox(width: 24),
        GestureDetector(
          onTap: listening ? null : _listen,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 120),
            width: 120 + (listening ? _level.clamp(0, 10) * 3 : 0),
            height: 120 + (listening ? _level.clamp(0, 10) * 3 : 0),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: listening
                  ? const Color(0xFFE53935)
                  : const Color(0xFF26A69A),
              boxShadow: const [
                BoxShadow(blurRadius: 12, color: Colors.black26),
              ],
            ),
            alignment: Alignment.center,
            child: Text(
              listening ? '👂' : '🎤',
              style: const TextStyle(fontSize: 56),
            ),
          ),
        ),
        const SizedBox(width: 24),
        IconButton.filledTonal(
          iconSize: 40,
          onPressed: () => Speech.instance.playAll(_r.speak!.hint),
          icon: const Text('💡', style: TextStyle(fontSize: 36)),
        ),
      ],
    );
  }

  Widget _options(QuizQuestion q) {
    return Wrap(
      spacing: 14,
      runSpacing: 14,
      alignment: WrapAlignment.center,
      children: [
        for (var i = 0; i < q.options.length; i++)
          _OptionTile(
            option: q.options[i],
            wrong: _wrong.contains(i),
            onTap: () => _pick(i),
          ),
      ],
    );
  }
}

class _OptionTile extends StatelessWidget {
  const _OptionTile({
    required this.option,
    required this.wrong,
    required this.onTap,
  });
  final QuizOption option;
  final bool wrong;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return AnimatedOpacity(
      duration: const Duration(milliseconds: 200),
      opacity: wrong ? 0.35 : 1,
      child: Material(
        color: option.color ?? Colors.white,
        borderRadius: BorderRadius.circular(24),
        elevation: 3,
        child: InkWell(
          borderRadius: BorderRadius.circular(24),
          onTap: onTap,
          child: SizedBox(
            width: 120,
            height: 110,
            child: Center(
              child: FittedBox(
                child: Padding(
                  padding: const EdgeInsets.all(10),
                  child: Text(
                    option.emoji ?? option.text ?? '',
                    style: TextStyle(
                      fontSize: option.emoji != null ? 54 : 40,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Meydança: top uşağın tərəfindən hədəfə uçur (və ya qaytarılır).
class _Scene extends StatelessWidget {
  const _Scene({required this.theme, required this.anim, required this.hit});
  final ArenaTheme theme;
  final Animation<double> anim;
  final bool hit;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, c) {
        final w = c.maxWidth, h = c.maxHeight;
        final size = min(w, h) * 0.22;
        return Container(
          margin: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: theme.ground,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: Colors.white, width: 4),
          ),
          child: AnimatedBuilder(
            animation: anim,
            builder: (context, _) {
              final t = Curves.easeOut.transform(anim.value);
              // Uçuş: soldan sağa qövs; səhv olanda yarı yolda geri qayıdır
              final progress = hit ? t : (t < 0.6 ? t : 0.6 - (t - 0.6));
              // Hədəfin (qapı, səbət) mərkəzi: top düz ora düşür
              final fs = size * 1.3;
              final gx = (w - w * 0.04 - fs * 0.55) / w;
              final gy = (h * 0.3 + fs * 0.62) / h;
              final x = 0.12 + progress * (gx - 0.12);
              final y = 0.75 + progress * (gy - 0.75) - sin(progress * pi) * 0.35;
              return Stack(
                children: [
                  Positioned(
                    right: w * 0.04,
                    top: h * 0.3,
                    child: Text(
                      theme.target,
                      style: TextStyle(fontSize: size * 1.3),
                    ),
                  ),
                  if (!hit && anim.value > 0.45)
                    Positioned(
                      right: w * 0.3,
                      top: h * 0.3,
                      child: Text(theme.miss, style: TextStyle(fontSize: size)),
                    ),
                  Positioned(
                    left: w * x - size / 2,
                    top: h * y - size / 2,
                    child: Transform.rotate(
                      angle: progress * 6,
                      child: Text(theme.ball, style: TextStyle(fontSize: size)),
                    ),
                  ),
                  if (hit && anim.value > 0.9)
                    Positioned.fill(
                      child: Center(
                        child: Text(
                          '🎉',
                          style: TextStyle(fontSize: size * 1.4),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
