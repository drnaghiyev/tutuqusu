import 'dart:async';
import 'dart:math';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:material_ui/material_ui.dart';

import '../services/progress.dart';
import '../services/settings.dart';
import '../services/speech.dart';
import '../widgets/common.dart';
import 'content.dart';

// ======================= Musiqi: ksilofon =======================

/// Sadə ton (WAV) yaradır: yumşaq, ksilofona bənzər səs.
Uint8List _tone(double freq, {double seconds = 0.9, int rate = 22050}) {
  final n = (seconds * rate).toInt();
  final data = ByteData(44 + n * 2);
  void str(int o, String s) {
    for (var i = 0; i < s.length; i++) {
      data.setUint8(o + i, s.codeUnitAt(i));
    }
  }

  str(0, 'RIFF');
  data.setUint32(4, 36 + n * 2, Endian.little);
  str(8, 'WAVE');
  str(12, 'fmt ');
  data.setUint32(16, 16, Endian.little);
  data.setUint16(20, 1, Endian.little);
  data.setUint16(22, 1, Endian.little);
  data.setUint32(24, rate, Endian.little);
  data.setUint32(28, rate * 2, Endian.little);
  data.setUint16(32, 2, Endian.little);
  data.setUint16(34, 16, Endian.little);
  str(36, 'data');
  data.setUint32(40, n * 2, Endian.little);
  for (var i = 0; i < n; i++) {
    final t = i / rate;
    final env = exp(-t * 5.5) * min(1.0, t * 400);
    final v =
        (sin(2 * pi * freq * t) +
            0.3 * sin(2 * pi * freq * 4 * t) * exp(-t * 20)) *
        env *
        0.55;
    data.setInt16(
      44 + i * 2,
      (v.clamp(-1.0, 1.0) * 32767).toInt(),
      Endian.little,
    );
  }
  return data.buffer.asUint8List();
}

const _freqs = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
const _barColors = [
  Color(0xFFEF5350),
  Color(0xFFFF9800),
  Color(0xFFFFEB3B),
  Color(0xFF66BB6A),
  Color(0xFF26C6DA),
  Color(0xFF42A5F5),
  Color(0xFF7E57C2),
  Color(0xFFEC407A),
];

class XylophoneScreen extends StatefulWidget {
  const XylophoneScreen({super.key, this.simon = false, this.maxLen = 3});

  /// "Melodiyanı təkrarla" rejimi
  final bool simon;
  final int maxLen;

  @override
  State<XylophoneScreen> createState() => _XylophoneScreenState();
}

class _XylophoneScreenState extends State<XylophoneScreen> {
  final _players = List.generate(
    4,
    (_) => AudioPlayer()..setReleaseMode(ReleaseMode.stop),
  );
  final _tones = [for (final f in _freqs) _tone(f)];
  int _next = 0;
  int? _lit;
  final _rnd = Random();
  List<int> _melody = [];
  int _pos = 0;
  bool _listening = false;
  int _len = 2;

  @override
  void initState() {
    super.initState();
    if (widget.simon) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _newMelody());
    }
  }

  @override
  void dispose() {
    for (final p in _players) {
      p.dispose();
    }
    super.dispose();
  }

  Future<void> _play(int i) async {
    setState(() => _lit = i);
    final p = _players[_next++ % _players.length];
    await p.stop();
    await p.play(BytesSource(_tones[i], mimeType: 'audio/wav'));
    Future.delayed(const Duration(milliseconds: 220), () {
      if (mounted && _lit == i) setState(() => _lit = null);
    });
  }

  Future<void> _newMelody() async {
    _melody = [for (var i = 0; i < _len; i++) _rnd.nextInt(8)];
    _pos = 0;
    await _demo();
  }

  Future<void> _demo() async {
    setState(() => _listening = true);
    await Speech.instance.play(qRepeat);
    await Future<void>.delayed(const Duration(milliseconds: 300));
    for (final n in _melody) {
      if (!mounted) return;
      await _play(n);
      await Future<void>.delayed(const Duration(milliseconds: 650));
    }
    if (!mounted) return;
    setState(() => _listening = false);
  }

  Future<void> _tap(int i) async {
    if (widget.simon && _listening) return;
    await _play(i);
    if (!widget.simon) return;
    if (i == _melody[_pos]) {
      _pos++;
      if (_pos == _melody.length) {
        await Progress.instance.addStar('musiqi');
        if (!mounted) return;
        await Future<void>.delayed(const Duration(milliseconds: 400));
        if (!mounted) return;
        await praiseAndCelebrate(context);
        _len = min(widget.maxLen + 2, _len + 1);
        _newMelody();
      }
    } else {
      _pos = 0;
      await Future<void>.delayed(const Duration(milliseconds: 500));
      _demo();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.simon ? 'Melodiyanı təkrarla' : 'Ksilofon'),
        actions: [
          if (widget.simon)
            IconButton(
              iconSize: 34,
              icon: const Icon(Icons.replay_rounded),
              onPressed: _listening ? null : _demo,
            ),
          const StarCounter(),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (widget.simon)
              Padding(
                padding: const EdgeInsets.all(8),
                child: Text(
                  _listening
                      ? '👂 Qulaq as...'
                      : '🎹 İndi sən çal! (${_pos + 1}/${_melody.length})',
                  style: const TextStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    for (var i = 0; i < 8; i++)
                      Expanded(
                        child: GestureDetector(
                          onTapDown: (_) => _tap(i),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 120),
                            margin: const EdgeInsets.symmetric(horizontal: 4),
                            height: double.infinity,
                            transform: Matrix4.translationValues(
                              0,
                              _lit == i ? 6 : 0,
                              0,
                            ),
                            constraints: BoxConstraints(
                              maxHeight: 420 - i * 24.0,
                            ),
                            decoration: BoxDecoration(
                              color: _lit == i ? Colors.white : _barColors[i],
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: const [
                                BoxShadow(
                                  blurRadius: 6,
                                  color: Colors.black26,
                                  offset: Offset(0, 3),
                                ),
                              ],
                            ),
                            alignment: Alignment.bottomCenter,
                            padding: const EdgeInsets.only(bottom: 12),
                            child: FittedBox(
                              child: Text(
                                noteNames[i],
                                style: const TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ),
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

// ======================= Rəsm =======================

class _Stroke {
  _Stroke(this.color, this.width);
  final Color color;
  final double width;
  final List<Offset> points = [];
}

class DrawingScreen extends StatefulWidget {
  const DrawingScreen({super.key, this.trace = false});

  /// İzləmə rejimi: fonda solğun şəkil olur
  final bool trace;

  @override
  State<DrawingScreen> createState() => _DrawingScreenState();
}

class _DrawingScreenState extends State<DrawingScreen> {
  static const _palette = [
    Color(0xFF212121),
    Color(0xFFE53935),
    Color(0xFFFB8C00),
    Color(0xFFFDD835),
    Color(0xFF43A047),
    Color(0xFF1E88E5),
    Color(0xFF8E24AA),
    Color(0xFFEC407A),
    Color(0xFF6D4C41),
    Color(0xFFFFFFFF),
  ];
  static const _templates = [
    '🍎',
    '⭐',
    '🏠',
    '🐱',
    '🌸',
    '☀️',
    '🐟',
    '🚗',
    '❤️',
    '🌳',
  ];
  final List<_Stroke> _strokes = [];
  Color _color = _palette[1];
  double _width = 14;
  int _template = 0;
  bool _starred = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => Speech.instance.play(drawPrompt),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.trace ? 'İzlə və çək' : 'Sərbəst rəsm'),
        actions: [
          IconButton(
            iconSize: 32,
            tooltip: 'Geri al',
            icon: const Icon(Icons.undo_rounded),
            onPressed: _strokes.isEmpty
                ? null
                : () => setState(_strokes.removeLast),
          ),
          IconButton(
            iconSize: 32,
            tooltip: 'Təmizlə',
            icon: const Icon(Icons.delete_outline),
            onPressed: () => setState(_strokes.clear),
          ),
          if (widget.trace)
            IconButton(
              iconSize: 32,
              tooltip: 'Növbəti şəkil',
              icon: const Icon(Icons.navigate_next_rounded),
              onPressed: () => setState(() {
                _template = (_template + 1) % _templates.length;
                _strokes.clear();
                _starred = false;
              }),
            ),
          IconButton(
            iconSize: 32,
            tooltip: 'Bitirdim',
            icon: const Icon(Icons.check_circle_outline),
            onPressed: _strokes.isEmpty || _starred
                ? null
                : () async {
                    _starred = true;
                    await Progress.instance.addStar('resm');
                    if (context.mounted) await praiseAndCelebrate(context);
                    setState(() {});
                  },
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: Container(
                margin: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: const Color(0xFFE0E0E0), width: 2),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(22),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (widget.trace)
                        Center(
                          child: Opacity(
                            opacity: 0.18,
                            child: FittedBox(
                              child: Text(
                                _templates[_template],
                                style: const TextStyle(fontSize: 300),
                              ),
                            ),
                          ),
                        ),
                      GestureDetector(
                        onPanStart: (d) => setState(
                          () => _strokes.add(
                            _Stroke(_color, _width)
                              ..points.add(d.localPosition),
                          ),
                        ),
                        onPanUpdate: (d) => setState(
                          () => _strokes.last.points.add(d.localPosition),
                        ),
                        child: CustomPaint(
                          painter: _Painter(_strokes),
                          size: Size.infinite,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            SizedBox(
              height: 76,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12),
                children: [
                  for (final w in [6.0, 14.0, 28.0])
                    GestureDetector(
                      onTap: () => setState(() => _width = w),
                      child: Container(
                        width: 60,
                        margin: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: _width == w
                              ? const Color(0xFFB2DFDB)
                              : const Color(0xFFF5F5F5),
                          shape: BoxShape.circle,
                        ),
                        alignment: Alignment.center,
                        child: Container(
                          width: w,
                          height: w,
                          decoration: BoxDecoration(
                            color: _color,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ),
                    ),
                  const VerticalDivider(),
                  for (final c in _palette)
                    GestureDetector(
                      onTap: () => setState(() => _color = c),
                      child: Container(
                        width: 56,
                        margin: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: c,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: _color == c
                                ? const Color(0xFF00897B)
                                : const Color(0xFFBDBDBD),
                            width: _color == c ? 5 : 2,
                          ),
                        ),
                      ),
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

class _Painter extends CustomPainter {
  _Painter(this.strokes);
  final List<_Stroke> strokes;

  @override
  void paint(Canvas canvas, Size size) {
    for (final s in strokes) {
      final p = Paint()
        ..color = s.color
        ..strokeWidth = s.width
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke;
      if (s.points.length == 1) {
        canvas.drawCircle(
          s.points.first,
          s.width / 2,
          p..style = PaintingStyle.fill,
        );
        continue;
      }
      final path = Path()..moveTo(s.points.first.dx, s.points.first.dy);
      for (final pt in s.points.skip(1)) {
        path.lineTo(pt.dx, pt.dy);
      }
      canvas.drawPath(path, p);
    }
  }

  @override
  bool shouldRepaint(covariant _Painter old) => true;
}

// ======================= Fiziki tərbiyə =======================

class ExerciseScreen extends StatefulWidget {
  const ExerciseScreen({super.key});

  @override
  State<ExerciseScreen> createState() => _ExerciseScreenState();
}

class _ExerciseScreenState extends State<ExerciseScreen> {
  late final List<Exercise> _list = (exercises.toList()..shuffle())
      .take(5)
      .toList();
  int _i = 0;
  int _count = 0;
  bool _running = false;
  bool _cancel = false;

  @override
  void dispose() {
    _cancel = true;
    Speech.instance.stop();
    super.dispose();
  }

  Future<void> _start() async {
    final e = _list[_i];
    setState(() {
      _running = true;
      _count = 0;
    });
    await Speech.instance.playAll([e.phrase, peStart]);
    for (var n = 1; n <= e.count; n++) {
      if (_cancel || !mounted) return;
      setState(() => _count = n);
      await Speech.instance.play(numPhrase(n));
      await Future<void>.delayed(
        Duration(milliseconds: AppSettings.instance.reduceMotion ? 900 : 600),
      );
    }
    if (!mounted) return;
    await Progress.instance.addStar('idman');
    if (!mounted) return;
    await praiseAndCelebrate(context);
    if (!mounted) return;
    setState(() {
      _running = false;
      _i++;
    });
    if (_i >= _list.length) {
      await Speech.instance.play(peDone);
      if (mounted) Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _list[min(_i, _list.length - 1)];
    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Hərəkət edək  ${min(_i + 1, _list.length)}/${_list.length}',
        ),
        actions: const [StarCounter()],
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TweenAnimationBuilder<double>(
                  key: ValueKey(_count),
                  tween: Tween(begin: 0.85, end: 1),
                  duration: const Duration(milliseconds: 300),
                  builder: (_, v, child) =>
                      Transform.scale(scale: v, child: child),
                  child: Text(e.emoji, style: const TextStyle(fontSize: 160)),
                ),
                Text(
                  e.text,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 30,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  _running ? '$_count / ${e.count}' : '${e.count} dəfə',
                  style: const TextStyle(
                    fontSize: 56,
                    fontWeight: FontWeight.w900,
                    color: Color(0xFF00897B),
                  ),
                ),
                const SizedBox(height: 24),
                if (!_running)
                  SizedBox(
                    height: 72,
                    child: FilledButton.icon(
                      icon: const Icon(Icons.play_arrow_rounded, size: 40),
                      label: const Text(
                        'Başla!',
                        style: TextStyle(fontSize: 28),
                      ),
                      onPressed: _start,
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
