import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../screens/home.dart';
import 'activities.dart';
import 'arena.dart';
import 'arena_content.dart';
import 'memory.dart';
import 'content.dart';
import 'quiz.dart';

final _r = Random();

T _pick<T>(List<T> l) => l[_r.nextInt(l.length)];

/// [correct] + yaxın səhv cavablar, qarışdırılmış.
(List<int>, int) _numOptions(
  int correct, {
  int count = 3,
  int spread = 3,
  int min = 0,
}) {
  final set = {correct};
  var guard = 0;
  while (set.length < count && guard++ < 100) {
    final d = _r.nextInt(spread * 2 + 1) - spread;
    final v = correct + d;
    if (v >= min) set.add(v);
  }
  var v = correct + 1;
  while (set.length < count) {
    set.add(v++);
  }
  final l = set.toList()..shuffle(_r);
  return (l, l.indexOf(correct));
}

List<QuizOption> _numOpts(List<int> l) => [
  for (final n in l)
    QuizOption(text: '$n', phrase: n <= 100 ? numPhrase(n) : null),
];

const _things = ['🍎', '⭐', '🐥', '🎈', '🍓', '⚽', '🐟', '🌸', '🚗', '🍪'];

// ---------- Riyaziyyat ----------
QuizQuestion _count(int max) {
  final n = 1 + _r.nextInt(max);
  final e = _pick(_things);
  final (opts, c) = _numOptions(n, min: 1, spread: 2);
  return QuizQuestion(
    prompt: 'Neçədir?',
    audio: const [qCount],
    visual: e * n,
    visualSize: n > 6 ? 44 : 64,
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _findNumber(int max) {
  final n = 1 + _r.nextInt(max);
  final (opts, c) = _numOptions(n, count: 4, min: 0, spread: max > 20 ? 15 : 4);
  return QuizQuestion(
    prompt: 'Ədədi seç',
    listenOnly: true,
    audio: [numPhrase(n)],
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _add(int max, {bool visual = false, bool tens = false}) {
  int a, b;
  if (tens) {
    a = (1 + _r.nextInt(5)) * 10;
    b = (1 + _r.nextInt((max - a) ~/ 10).clamp(1, 9)) * 10;
    if (a + b > max) b = max - a;
  } else {
    a = _r.nextInt(max ~/ 2 + 1);
    b = _r.nextInt(max - a + 1);
  }
  final e = _pick(_things);
  final (opts, c) = _numOptions(a + b, spread: tens ? 20 : 3);
  return QuizQuestion(
    prompt: '$a + $b = ?',
    audio: [numPhrase(a), plus, numPhrase(b), equalsQ],
    visual: visual ? '${e * a}${a > 0 && b > 0 ? '  ➕  ' : ''}${e * b}' : null,
    visualSize: 40,
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _sub(int max, {bool visual = false}) {
  final a = 1 + _r.nextInt(max);
  final b = _r.nextInt(a + 1);
  final e = _pick(_things);
  final (opts, c) = _numOptions(a - b, spread: 3);
  return QuizQuestion(
    prompt: '$a − $b = ?',
    audio: [numPhrase(a), minus, numPhrase(b), equalsQ],
    visual: visual ? '${e * (a - b)}${'✖️' * b}' : null,
    visualSize: 40,
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _mult(int from, int to) {
  final a = from + _r.nextInt(to - from + 1);
  final b = 1 + _r.nextInt(10);
  final (opts, c) = _numOptions(a * b, spread: max(3, a), min: 0);
  return QuizQuestion(
    prompt: '$a × $b = ?',
    audio: [numPhrase(a), times, numPhrase(b), equalsQ],
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _div(int to) {
  final b = 2 + _r.nextInt(to - 1);
  final q = 1 + _r.nextInt(10);
  final (opts, c) = _numOptions(q, spread: 3, min: 1);
  return QuizQuestion(
    prompt: '${b * q} : $b = ?',
    audio: b * q <= 100
        ? [numPhrase(b * q), divided, numPhrase(b), equalsQ]
        : const [],
    options: _numOpts(opts),
    correct: c,
  );
}

const _fracShapes = ['🟦', '🟩', '🟧', '🟪'];
QuizQuestion _fraction() {
  final d = 2 + _r.nextInt(7); // 2..8
  final n = 1 + _r.nextInt(d - 1);
  final e = _pick(_fracShapes);
  final opts = <String>{'$n/$d'};
  var guard = 0;
  while (opts.length < 3 && guard++ < 50) {
    final dd = max(2, d + _r.nextInt(3) - 1);
    final nn = 1 + _r.nextInt(dd - 1 == 0 ? 1 : dd - 1);
    opts.add(_r.nextBool() ? '$nn/$dd' : '${d - n}/$d');
  }
  var k = 1;
  while (opts.length < 3) {
    opts.add('${k++}/${d + 1}');
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'Rənglənmiş hissə hansı kəsrdir?',
    audio: const [qFraction],
    visual: '${e * n}${'⬜' * (d - n)}',
    visualSize: d > 6 ? 36 : 48,
    options: [for (final o in l) QuizOption(text: o)],
    correct: l.indexOf('$n/$d'),
  );
}

QuizQuestion _equation(int grade) {
  final x = 1 + _r.nextInt(grade >= 7 ? 15 : 10);
  final String prompt;
  switch (_r.nextInt(grade >= 6 ? 3 : 2)) {
    case 0:
      final a = 1 + _r.nextInt(20);
      prompt = 'x + $a = ${x + a}';
    case 1:
      final a = 1 + _r.nextInt(20);
      prompt = 'x − $a = ${x - a}';
    default:
      final a = 2 + _r.nextInt(8);
      prompt = '$a · x = ${a * x}';
  }
  final (opts, c) = _numOptions(x, spread: 3, min: 0);
  return QuizQuestion(
    prompt: '$prompt;  x = ?',
    audio: const [qEquation],
    options: _numOpts(opts),
    correct: c,
  );
}

QuizQuestion _bigAdd(int max) {
  final a = _r.nextInt(max ~/ 2) + 10;
  final b = _r.nextInt(max - a) + 1;
  final (opts, c) = _numOptions(a + b, spread: 10);
  return QuizQuestion(
    prompt: '$a + $b = ?',
    options: [for (final n in opts) QuizOption(text: '$n')],
    correct: c,
  );
}

QuizQuestion _bigSub(int max) {
  final a = 20 + _r.nextInt(max - 20);
  final b = 1 + _r.nextInt(a);
  final (opts, c) = _numOptions(a - b, spread: 10);
  return QuizQuestion(
    prompt: '$a − $b = ?',
    options: [for (final n in opts) QuizOption(text: '$n')],
    correct: c,
  );
}

QuizQuestion _more(int max) {
  final e = _pick(_things);
  final a = 1 + _r.nextInt(max);
  var b = 1 + _r.nextInt(max);
  while (b == a) {
    b = 1 + _r.nextInt(max);
  }
  return QuizQuestion(
    prompt: 'Hansı çoxdur?',
    audio: const [qMore],
    options: [
      QuizOption(text: e * a),
      QuizOption(text: e * b),
    ],
    correct: a > b ? 0 : 1,
  );
}

// ---------- Azərbaycan dili ----------
QuizQuestion _findLetter(int n, {int upto = 32}) {
  final pool = alphabet.take(upto).toList();
  final target = _pick(pool);
  final opts = {target.$1};
  while (opts.length < n) {
    opts.add(_pick(pool).$1);
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'Hərfi seç',
    listenOnly: true,
    audio: [letterPhrase(target.$1)],
    options: [for (final x in l) QuizOption(text: x, phrase: letterPhrase(x))],
    correct: l.indexOf(target.$1),
  );
}

QuizQuestion _firstLetter(int n) {
  final t = _pick(startLetters);
  final i = alphabet.indexOf(t);
  final opts = {t.$1};
  while (opts.length < n) {
    opts.add(_pick(alphabet).$1);
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: '${t.$4}  Bu söz hansı hərflə başlayır?',
    audio: [alphaWordPhrase(i), qFirstLetter],
    visual: t.$4,
    visualSize: 110,
    options: [for (final x in l) QuizOption(text: x, phrase: letterPhrase(x))],
    correct: l.indexOf(t.$1),
  );
}

List<WordItem> get _allWords => [for (final c in allCategories) ...c.items];

QuizQuestion _findWord(int n, {int minLen = 0}) {
  final pool = _allWords
      .where((w) => w.word.length >= minLen && !w.word.contains(' '))
      .toList();
  final t = _pick(pool);
  final opts = <WordItem>{t};
  while (opts.length < n) {
    opts.add(_pick(pool));
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'Sözü seç',
    listenOnly: true,
    audio: [Phrases.word(t)],
    visual: t.emoji,
    visualSize: 80,
    options: [
      for (final w in l) QuizOption(text: w.word, phrase: Phrases.word(w)),
    ],
    correct: l.indexOf(t),
  );
}

QuizQuestion _syllables() {
  final pool = _allWords
      .where((w) => w.syllables != null && !w.word.contains(' '))
      .toList();
  final t = _pick(pool);
  final n = t.syllables!.split('-').length;
  final l = [1, 2, 3, 4];
  return QuizQuestion(
    prompt: '${t.word}: neçə heca?',
    audio: [Phrases.slow(t), qSyllables],
    visual: t.emoji,
    visualSize: 90,
    options: [for (final x in l) QuizOption(text: '$x')],
    correct: l.indexOf(n),
  );
}

String? _misspell(String w) {
  final lower = w.toLowerCase();
  final idx = [
    for (var i = 0; i < lower.length; i++)
      if (confusable.containsKey(lower[i])) i,
  ];
  if (idx.isEmpty) return null;
  final i = _pick(idx);
  final rep = confusable[lower[i]]!;
  final out =
      w.substring(0, i) +
      (i == 0 ? rep.toUpperCase() : rep) +
      w.substring(i + 1);
  return out == w ? null : out;
}

QuizQuestion _spelling() {
  final pool = _allWords
      .where((w) => w.word.length >= 4 && !w.word.contains(' '))
      .toList();
  while (true) {
    final t = _pick(pool);
    final wrong = <String>{};
    for (var k = 0; k < 10 && wrong.length < 2; k++) {
      final m = _misspell(t.word);
      if (m != null) wrong.add(m);
    }
    if (wrong.length < 2) continue;
    final l = [t.word, ...wrong]..shuffle(_r);
    return QuizQuestion(
      prompt: 'Hansı düzgün yazılıb?',
      audio: [qSpelling, Phrases.word(t)],
      visual: t.emoji,
      visualSize: 80,
      options: [for (final x in l) QuizOption(text: x)],
      correct: l.indexOf(t.word),
    );
  }
}

// ---------- İngilis dili ----------
QuizQuestion _enFind(List<EnWord> pool, int n) {
  final t = _pick(pool);
  final opts = <EnWord>{t};
  while (opts.length < n) {
    opts.add(_pick(pool));
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: t.color != null ? 'Rəngi seç' : 'Şəkli seç',
    listenOnly: true,
    audio: [t.phrase],
    options: [
      for (final w in l)
        w.color != null
            ? QuizOption(color: Color(w.color!), phrase: w.phrase)
            : QuizOption(emoji: w.emoji, phrase: w.phrase),
    ],
    correct: l.indexOf(t),
  );
}

QuizQuestion _enWord(List<EnWord> pool, int n) {
  final t = _pick(pool);
  final opts = <EnWord>{t};
  while (opts.length < n) {
    opts.add(_pick(pool));
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'İngiliscə necədir?',
    audio: const [qEnWord],
    visual: t.emoji,
    visualSize: 110,
    options: [
      for (final w in l)
        QuizOption(
          text: w.en == 'Orange fruit' ? 'Orange' : w.en,
          phrase: w.phrase,
        ),
    ],
    correct: l.indexOf(t),
  );
}

QuizQuestion _enNumber(int max) {
  final n = 1 + _r.nextInt(max);
  final (opts, c) = _numOptions(n, min: 1, spread: 2);
  return QuizQuestion(
    prompt: 'Ədədi seç',
    listenOnly: true,
    audio: [enNumPhrase(n)],
    options: [
      for (final x in opts)
        QuizOption(text: '$x', phrase: x <= 10 ? enNumPhrase(x) : null),
    ],
    correct: c,
  );
}

// Nitq hissələri (5–7-ci sinif)
const _pos = {
  'İsim': [
    'kitab',
    'məktəb',
    'dəniz',
    'ağac',
    'şəhər',
    'dost',
    'müəllim',
    'qələm',
    'çiçək',
    'günəş',
    'ana',
    'vətən',
  ],
  'Sifət': [
    'gözəl',
    'böyük',
    'qırmızı',
    'şirin',
    'ağıllı',
    'uzun',
    'isti',
    'yaşıl',
    'sakit',
    'cəsur',
    'təmiz',
    'hündür',
  ],
  'Feil': [
    'oxumaq',
    'yazmaq',
    'qaçmaq',
    'gülmək',
    'oynamaq',
    'getmək',
    'danışmaq',
    'yemək',
    'düşünmək',
    'oturmaq',
    'gəlmək',
    'görmək',
  ],
  'Say': ['beş', 'on', 'birinci', 'yüz', 'üçüncü', 'iyirmi', 'yeddi', 'min'],
  'Zərf': [
    'tez',
    'yavaş',
    'bu gün',
    'sabah',
    'yuxarı',
    'aşağı',
    'gec',
    'həmişə',
  ],
};
QuizQuestion _partOfSpeech(int grade) {
  final kinds = grade >= 6 ? _pos.keys.toList() : ['İsim', 'Sifət', 'Feil'];
  final k = _pick(kinds);
  final w = _pick(_pos[k]!);
  final opts =
      ([...kinds]
            ..remove(k)
            ..shuffle(_r))
          .take(2)
          .toList()
        ..add(k)
        ..shuffle(_r);
  return QuizQuestion(
    prompt: '"$w" — hansı nitq hissəsidir?',
    options: [for (final o in opts) QuizOption(text: o)],
    correct: opts.indexOf(k),
  );
}

QuizQuestion _antonym() {
  final i = _r.nextInt(opposites.length);
  final o = opposites[i];
  final wrong =
      ([...opposites]
            ..remove(o)
            ..shuffle(_r))
          .take(2);
  final l = [o.$2, for (final w in wrong) w.$2]..shuffle(_r);
  return QuizQuestion(
    prompt: '${o.$1} — əksi nədir?',
    audio: [oppAsk(i)],
    options: [for (final t in l) QuizOption(text: t)],
    correct: l.indexOf(o.$2),
  );
}

// ---------- Həyat bilgisi ----------
final _hasLetters = RegExp(r'[0-9A-Za-zÇçƏəĞğIıİiÖöŞşÜü]');
QuizQuestion Function(int) _life(int grade, [List<LifeQ>? from]) {
  var pool = (from ?? lifeQuestions).where((q) => q.minGrade <= grade).toList();
  if (pool.isEmpty) pool = (from ?? lifeQuestions).toList();
  pool.shuffle(_r);
  return (i) {
    final q = pool[i % pool.length];
    final idx = [0, 1, 2, 3]..shuffle(_r);
    final opts = [for (final k in idx) q.options[k]];
    return QuizQuestion(
      prompt: q.question,
      audio: [q.phrase],
      visual: q.visual,
      visualSize: 90,
      options: [
        for (final o in opts)
          _hasLetters.hasMatch(o) ? QuizOption(text: o) : QuizOption(emoji: o),
      ],
      correct: opts.indexOf(q.options[q.correct]),
    );
  };
}

// ---------- İnformatika ----------
const _shapes = ['🔴', '🔵', '🟡', '🟢', '🟣', '⭐', '❤️', '🔺', '🟧', '🍀'];

QuizQuestion _pattern(int grade) {
  final kinds = grade <= 1
      ? ['AB']
      : (grade == 2 ? ['AB', 'ABC', 'AAB'] : ['ABC', 'AAB', 'ABB', 'ABCD']);
  final k = _pick(kinds);
  final syms = (_shapes.toList()..shuffle(_r)).take(k.length).toList();
  final unit = [for (final ch in k.split('')) syms[ch.codeUnitAt(0) - 65]];
  final shown = grade <= 1 ? 5 : 7;
  final seq = [for (var i = 0; i < shown; i++) unit[i % unit.length]];
  final answer = unit[shown % unit.length];
  final opts = {answer, ...syms};
  while (opts.length < 3) {
    opts.add(_pick(_shapes));
  }
  final l = opts.take(4).toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'Növbəti hansıdır?',
    audio: const [qNext],
    visual: '${seq.join(' ')}  ❓',
    visualSize: 44,
    options: [for (final o in l) QuizOption(emoji: o)],
    correct: l.indexOf(answer),
  );
}

QuizQuestion _odd() {
  final groups = [
    ['🍎', '🍌', '🍇', '🍓', '🍐', '🍒'],
    ['🐶', '🐱', '🐮', '🐴', '🐑', '🐰'],
    ['🚗', '🚌', '🚂', '✈️', '🚲', '🚢'],
    ['⚽', '🏀', '🎾', '🏐'],
    ['👕', '👖', '🧦', '🧢', '👟'],
    ['✏️', '📖', '🎒', '📏', '✂️'],
  ];
  final gi = _r.nextInt(groups.length);
  var oi = _r.nextInt(groups.length);
  while (oi == gi) {
    oi = _r.nextInt(groups.length);
  }
  final same = (groups[gi].toList()..shuffle(_r)).take(3).toList();
  final odd = _pick(groups[oi]);
  final l = [...same, odd]..shuffle(_r);
  return QuizQuestion(
    prompt: 'Fərqli olanı tap!',
    audio: const [qOdd],
    options: [for (final o in l) QuizOption(emoji: o)],
    correct: l.indexOf(odd),
  );
}

// ---------- Rənglər ----------
QuizQuestion _azColor(int n) {
  final pool = enWords.where((w) => w.group == 'colors').toList();
  final t = _pick(pool);
  final opts = <EnWord>{t};
  while (opts.length < n) {
    opts.add(_pick(pool));
  }
  final l = opts.toList()..shuffle(_r);
  return QuizQuestion(
    prompt: 'Rəngi seç',
    listenOnly: true,
    audio: [azColorPhrase(t)],
    options: [
      for (final w in l)
        QuizOption(color: Color(w.color!), phrase: azColorPhrase(w)),
    ],
    correct: l.indexOf(t),
  );
}

// =====================================================================

class Lesson {
  const Lesson(this.emoji, this.title, this.open);
  final String emoji;
  final String title;
  final Widget Function() open;
}

class Subject {
  const Subject(this.id, this.title, this.emoji, this.color, this.lessons);
  final String id;
  final String title;
  final String emoji;
  final String color; // #RRGGBB
  final List<Lesson> Function(int grade) lessons;

  Map<String, Object> toRoom(int grade) => {
    'id': id,
    'title': title,
    'emoji': emoji,
    'color': color,
    'lessons': [
      for (final l in lessons(grade)) {'emoji': l.emoji, 'title': l.title},
    ],
  };
}

Lesson _quiz(
  String emoji,
  String title,
  String gameId,
  QuizQuestion Function(int) next, {
  int rounds = 8,
  Color color = const Color(0xFFE3F2FD),
}) => Lesson(
  emoji,
  title,
  () => QuizScreen(
    title: title,
    gameId: gameId,
    next: next,
    rounds: rounds,
    color: color,
  ),
);

final subjects = <Subject>[
  Subject(
    'nitq',
    'Nitq otağı',
    '🦜',
    '#26A69A',
    (g) => [Lesson('🦜', 'Nitq oyunları', () => const HomeScreen())],
  ),
  Subject('azdili', 'Azərbaycan dili', '🔤', '#EF5350', (g) {
    const c = Color(0xFFFFEBEE);
    return switch (g) {
      0 => [
        _quiz(
          '🔤',
          'Hərfi tap',
          'az_herf',
          (_) => _findLetter(2, upto: 12),
          color: c,
        ),
        _quiz('🍎', 'İlk hərf', 'az_ilk', (_) => _firstLetter(2), color: c),
      ],
      1 => [
        _quiz('🔤', 'Hərfi tap', 'az_herf', (_) => _findLetter(3), color: c),
        _quiz('🍎', 'İlk hərf', 'az_ilk', (_) => _firstLetter(3), color: c),
        _quiz('📖', 'Sözü oxu', 'az_soz', (_) => _findWord(2), color: c),
      ],
      2 => [
        _quiz('🍎', 'İlk hərf', 'az_ilk', (_) => _firstLetter(4), color: c),
        _quiz('📖', 'Sözü oxu', 'az_soz', (_) => _findWord(3), color: c),
        _quiz('👏', 'Hecaları say', 'az_heca', (_) => _syllables(), color: c),
      ],
      _ => [
        if (g < 5)
          _quiz(
            '📖',
            'Sözü oxu',
            'az_soz',
            (_) => _findWord(4, minLen: 4),
            color: c,
          ),
        if (g < 5)
          _quiz('👏', 'Hecaları say', 'az_heca', (_) => _syllables(), color: c),
        if (g >= 5)
          _quiz(
            '📚',
            'Nitq hissələri',
            'az_nitq',
            (_) => _partOfSpeech(g),
            color: c,
          ),
        _quiz(
          '✍️',
          'Düzgün yazılış',
          'az_yazilis',
          (_) => _spelling(),
          color: c,
        ),
        if (g >= 5)
          _quiz('🔄', 'Antonimlər', 'az_antonim', (_) => _antonym(), color: c),
      ],
    };
  }),
  Subject(
    'riyaziyyat',
    'Riyaziyyat',
    '🔢',
    '#42A5F5',
    (g) => switch (g) {
      0 => [
        _quiz('🍎', 'Sayaq (1–5)', 'riy_say', (_) => _count(5)),
        _quiz('🔢', 'Rəqəmi tap', 'riy_reqem', (_) => _findNumber(5)),
        _quiz('⚖️', 'Hansı çoxdur?', 'riy_cox', (_) => _more(5)),
      ],
      1 => [
        _quiz('🍎', 'Sayaq (1–10)', 'riy_say', (_) => _count(10)),
        _quiz('🔢', 'Rəqəmi tap', 'riy_reqem', (_) => _findNumber(20)),
        _quiz(
          '➕',
          'Toplama (10-a qədər)',
          'riy_top',
          (_) => _add(10, visual: true),
        ),
        _quiz(
          '➖',
          'Çıxma (10-a qədər)',
          'riy_cix',
          (_) => _sub(10, visual: true),
        ),
        _quiz('⚖️', 'Hansı çoxdur?', 'riy_cox', (_) => _more(10)),
      ],
      2 => [
        _quiz('➕', 'Toplama (20-yə qədər)', 'riy_top', (_) => _add(20)),
        _quiz('➖', 'Çıxma (20-yə qədər)', 'riy_cix', (_) => _sub(20)),
        _quiz('🔟', 'Onluqlar', 'riy_onluq', (_) => _add(100, tens: true)),
        _quiz('🔢', 'Rəqəmi tap (100)', 'riy_reqem', (_) => _findNumber(100)),
      ],
      3 => [
        _quiz('✖️', 'Vurma cədvəli (2–5)', 'riy_vur', (_) => _mult(2, 5)),
        _quiz('✖️', 'Vurma cədvəli (6–9)', 'riy_vur', (_) => _mult(6, 9)),
        _quiz('➗', 'Bölmə', 'riy_bol', (_) => _div(5)),
        _quiz('➕', 'Toplama (100-ə qədər)', 'riy_top', (_) => _add(100)),
      ],
      4 => [
        _quiz('✖️', 'Vurma cədvəli', 'riy_vur', (_) => _mult(2, 10)),
        _quiz('➗', 'Bölmə', 'riy_bol', (_) => _div(10)),
        _quiz('➕', 'Toplama (100-ə qədər)', 'riy_top', (_) => _add(100)),
        _quiz('➖', 'Çıxma (100-ə qədər)', 'riy_cix', (_) => _sub(100)),
      ],
      _ => [
        _quiz('✖️', 'Vurma (2–12)', 'riy_vur', (_) => _mult(2, 12)),
        _quiz('➗', 'Bölmə', 'riy_bol', (_) => _div(12)),
        _quiz('🍕', 'Kəsrlər', 'riy_kesr', (_) => _fraction()),
        _quiz('🧮', 'Tənliklər', 'riy_tenlik', (_) => _equation(g)),
        _quiz('➕', 'Toplama (1000)', 'riy_top', (_) => _bigAdd(1000)),
        _quiz('➖', 'Çıxma (1000)', 'riy_cix', (_) => _bigSub(1000)),
      ],
    },
  ),
  Subject('ingilis', 'İngilis dili', '🇬🇧', '#7E57C2', (g) {
    const c = Color(0xFFEDE7F6);
    List<EnWord> grp(String k) => enWords.where((w) => w.group == k).toList();
    final n = g <= 1 ? 3 : 4;
    return [
      for (final e in enGroups.entries)
        if (g >= 1 || e.key != 'body')
          _quiz(
            e.value.$1,
            e.value.$2,
            'en_${e.key}',
            (_) => _enFind(grp(e.key), n),
            color: c,
          ),
      _quiz(
        '🔢',
        'Rəqəmlər · Numbers',
        'en_num',
        (_) => _enNumber(g <= 1 ? 5 : 10),
        color: c,
      ),
      if (g >= 2)
        _quiz(
          '✍️',
          'Sözü seç · Words',
          'en_soz',
          (_) => _enWord(enWords.where((w) => w.color == null).toList(), n),
          color: c,
        ),
    ];
  }),
  Subject(
    'heyat',
    'Həyat bilgisi',
    '🌍',
    '#66BB6A',
    (g) => [
      _quiz('🌍', 'Ətraf aləm', 'hb', _life(g), color: const Color(0xFFE8F5E9)),
    ],
  ),
  Subject(
    'informatika',
    'İnformatika',
    '💻',
    '#78909C',
    (g) => [
      _quiz(
        '🧩',
        'Növbəti hansıdır?',
        'inf_ard',
        (_) => _pattern(g),
        color: const Color(0xFFECEFF1),
      ),
      _quiz(
        '🔍',
        'Fərqli olanı tap',
        'inf_ferq',
        (_) => _odd(),
        color: const Color(0xFFECEFF1),
      ),
    ],
  ),
  Subject(
    'cografiya',
    'Coğrafiya',
    '🗺️',
    '#26C6DA',
    (g) => [
      if (g >= 5)
        _quiz(
          '🗺️',
          'Dünya və Azərbaycan',
          'geo',
          _life(g, geoQuestions),
          color: const Color(0xFFE0F7FA),
        ),
    ],
  ),
  Subject(
    'biologiya',
    'Biologiya',
    '🧬',
    '#9CCC65',
    (g) => [
      if (g >= 5)
        _quiz(
          '🧬',
          'Canlılar aləmi',
          'bio',
          _life(g, bioQuestions),
          color: const Color(0xFFF1F8E9),
        ),
    ],
  ),
  Subject(
    'musiqi',
    'Musiqi',
    '🎵',
    '#EC407A',
    (g) => [
      Lesson('🎹', 'Ksilofon', () => const XylophoneScreen()),
      Lesson(
        '🔁',
        'Melodiyanı təkrarla',
        () => XylophoneScreen(simon: true, maxLen: 2 + g),
      ),
    ],
  ),
  Subject(
    'resm',
    'Təsviri incəsənət',
    '🎨',
    '#FFA726',
    (g) => [
      Lesson('🖍️', 'Sərbəst rəsm', () => const DrawingScreen()),
      Lesson('✏️', 'İzlə və çək', () => const DrawingScreen(trace: true)),
      _quiz(
        '🌈',
        'Rəngləri tanı',
        'resm_reng',
        (_) => _azColor(g <= 1 ? 3 : 4),
        color: const Color(0xFFFFF3E0),
      ),
    ],
  ),
  Subject(
    'idman',
    'Fiziki tərbiyə',
    '⚽',
    '#8D6E63',
    (g) => [Lesson('🤸', 'Hərəkət edək', () => const ExerciseScreen())],
  ),
];

// =====================================================================
// 2-ci və 3-cü mərtəbə, həyətdəki meydançalar
// =====================================================================

QuizQuestion _seq(int grade) {
  final step = grade <= 1 ? 1 : _pick([1, 2, 5, 10]);
  final start = 1 + _r.nextInt(grade <= 1 ? 5 : 20);
  final seq = [for (var i = 0; i < 5; i++) start + i * step];
  final miss = 1 + _r.nextInt(3);
  final answer = seq[miss];
  final (opts, c) = _numOptions(answer, min: 1, spread: max(2, step));
  return QuizQuestion(
    prompt: 'Hansı rəqəm çatmır?',
    audio: const [spSeq],
    visual: [for (var i = 0; i < 5; i++) i == miss ? '❓' : '${seq[i]}']
        .join('  '),
    visualSize: 44,
    options: _numOpts(opts),
    correct: c,
  );
}

Lesson _arena(
  String emoji,
  String title,
  String gameId,
  ArenaTheme theme,
  ArenaRound Function(int) next, {
  int rounds = 6,
}) => Lesson(
  emoji,
  title,
  () => ArenaGame(
    title: '$emoji $title',
    gameId: gameId,
    theme: theme,
    next: next,
    rounds: rounds,
  ),
);

ArenaRound Function(int) _speak(SpeakItem Function(int) f) =>
    (i) => ArenaRound.speak(f(i));
ArenaRound Function(int) _choice(QuizQuestion Function(int) f) =>
    (i) => ArenaRound.choice(f(i));

/// Bir mərtəbə: ad, açılması üçün lazım olan ulduz, otaqlar.
class Floor {
  const Floor(this.title, this.emoji, this.needStars, this.rooms);
  final String title;
  final String emoji;
  final int needStars;
  final List<Subject> rooms;

  Map<String, Object> toJson(int grade) => {
    'title': title,
    'emoji': emoji,
    'need': needStars,
    'rooms': [
      for (final r in rooms)
        if (r.lessons(grade).isNotEmpty) r.toRoom(grade),
    ],
  };
}

final speakFloor = <Subject>[
  Subject(
    'soz_ovu',
    'Söz ovu',
    '🔎',
    '#FF7043',
    (g) => [
      for (final c in allCategories)
        _arena(
          c.emoji,
          c.title,
          'soz_ovu',
          ArenaTheme.magic,
          _speak(categoryWords(c)),
        ),
    ],
  ),
  Subject(
    'heca',
    'Heca qatarı',
    '🚂',
    '#8D6E63',
    (g) => [
      for (var n = 1; n <= 4; n++)
        _arena(
          '🚃' * n,
          '$n hecalı sözlər',
          'heca_qatari',
          ArenaTheme.train,
          _speak(syllableWords(n)),
        ),
    ],
  ),
  Subject(
    'ses_sehri',
    'Səs sehri',
    '🎩',
    '#7E57C2',
    (g) => [
      for (final l in hardSounds)
        if (wordsWithSound(l).length >= 3)
          _arena(
            l,
            '${letterName(l)} səsi',
            'ses_sehri',
            ArenaTheme.magic,
            _speak(soundWords(l)),
          ),
    ],
  ),
  Subject(
    'eks',
    'Əks sözlər',
    '🔄',
    '#26C6DA',
    (g) => [
      _arena(
        '🔄',
        'Əksini de',
        'eks_sozler',
        ArenaTheme.tennis,
        _speak(oppositeItems()),
      ),
    ],
  ),
  Subject(
    'tapmaca',
    'Tapmacalar',
    '❓',
    '#FFA726',
    (g) => [
      _arena(
        '❓',
        'Tapmacanı tap',
        'tapmaca',
        ArenaTheme.magic,
        _speak(riddleItems()),
      ),
    ],
  ),
  Subject(
    'say_de',
    'Say və de',
    '🔢',
    '#42A5F5',
    (g) => [
      for (final m in [5, 10, if (g >= 1) 20])
        _arena(
          '🔢',
          '1-dən $m-ə qədər',
          'say_de',
          ArenaTheme.basketball,
          _speak(countSay(m)),
        ),
    ],
  ),
];

final logicFloor = <Subject>[
  Subject(
    'ardicilliq',
    'Ardıcıllıq',
    '🔁',
    '#5C6BC0',
    (g) => [
      _arena(
        '🔴',
        'Növbəti hansıdır?',
        'ardicilliq',
        ArenaTheme.logic,
        _choice((_) => _pattern(g)),
        rounds: 8,
      ),
      _arena(
        '🔢',
        'Çatmayan rəqəm',
        'ardicilliq',
        ArenaTheme.logic,
        _choice((_) => _seq(g)),
        rounds: 8,
      ),
    ],
  ),
  Subject(
    'ferqli',
    'Fərqli olanı tap',
    '🕵️',
    '#66BB6A',
    (g) => [
      _arena(
        '🕵️',
        'Fərqli olan',
        'ferqli',
        ArenaTheme.logic,
        _choice((_) => _odd()),
        rounds: 8,
      ),
    ],
  ),
  Subject(
    'yaddas',
    'Yaddaş',
    '🧠',
    '#29B6F6',
    (g) => [
      for (final n in [3, 4, 6, 8])
        Lesson('🃏', '$n cüt kart', () => MemoryScreen(pairs: n)),
    ],
  ),
  Subject(
    'muqayise',
    'Müqayisə',
    '⚖️',
    '#EF5350',
    (g) => [
      _arena(
        '⚖️',
        'Hansı çoxdur?',
        'muqayise',
        ArenaTheme.logic,
        _choice((_) => _more(g <= 1 ? 6 : 10)),
        rounds: 8,
      ),
      _arena(
        '🔢',
        'Say görək',
        'muqayise',
        ArenaTheme.logic,
        _choice((_) => _count(g <= 1 ? 6 : 10)),
        rounds: 8,
      ),
    ],
  ),
  Subject(
    'nagil',
    'Tapmaca otağı',
    '📚',
    '#AB47BC',
    (g) => [
      _arena(
        '❓',
        'Tapmacalar',
        'tapmaca',
        ArenaTheme.logic,
        _speak(riddleItems()),
      ),
      _arena(
        '🔄',
        'Əks sözlər',
        'eks_sozler',
        ArenaTheme.logic,
        _speak(oppositeItems()),
      ),
    ],
  ),
];

final floors = <Floor>[
  Floor('Dərslər', '📚', 0, subjects),
  Floor('Danışıq mərtəbəsi', '🗣️', 5, speakFloor),
  Floor('Məntiq mərtəbəsi', '🧠', 15, logicFloor),
];

/// Həyətdəki idman meydançaları: hər idman öz danışıq/məntiq oyunu ilə.
final courts = <Subject>[
  Subject(
    'futbol',
    'Futbol meydançası',
    '⚽',
    '#43A047',
    (g) => [
      _arena(
        '⚽',
        'Penalti: sözü de, qol vur!',
        'futbol',
        ArenaTheme.football,
        _speak(anyWords(maxSyllables: g <= 0 ? 2 : null)),
      ),
    ],
  ),
  Subject(
    'basketbol',
    'Basketbol meydançası',
    '🏀',
    '#EF6C00',
    (g) => [
      _arena(
        '🏀',
        'Düz cavab, səbətə at!',
        'basketbol',
        ArenaTheme.basketball,
        (i) => i.isEven
            ? ArenaRound.choice(_pattern(g))
            : ArenaRound.choice(_odd()),
        rounds: 8,
      ),
      _arena(
        '🔢',
        'Say və at',
        'basketbol',
        ArenaTheme.basketball,
        _speak(countSay(g <= 1 ? 5 : 10)),
      ),
    ],
  ),
  Subject(
    'voleybol',
    'Voleybol meydançası',
    '🏐',
    '#FBC02D',
    (g) => [
      _arena(
        '🏐',
        'Hecaları ötür',
        'voleybol',
        ArenaTheme.volleyball,
        (i) => i.isEven
            ? ArenaRound.choice(_syllables())
            : ArenaRound.speak(syllableWords(2 + i % 2)(i)),
      ),
    ],
  ),
  Subject(
    'tennis',
    'Tennis kortu',
    '🎾',
    '#00897B',
    (g) => [
      _arena(
        '🎾',
        'Əksini qaytar',
        'tennis',
        ArenaTheme.tennis,
        _speak(oppositeItems()),
      ),
    ],
  ),
];

/// Otaq id-sinə görə istənilən fənn/otaq/meydança.
Subject? findSubject(String id) {
  for (final list in [subjects, speakFloor, logicFloor, courts]) {
    for (final s in list) {
      if (s.id == id) return s;
    }
  }
  return null;
}
