import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../data/phrases.dart';
import '../data/words.dart';
import '../screens/home.dart';
import 'activities.dart';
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
    prompt: 'Rəqəmi tap: ${numberWord(n)}',
    audio: [qFindNumber, numPhrase(n)],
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
    audio: [numPhrase(b * q), divided, numPhrase(b), equalsQ],
    options: _numOpts(opts),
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
    prompt: 'Bu hərfi tap: ${target.$1}',
    audio: [qFindLetter, letterPhrase(target.$1)],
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
    prompt: 'Sözü tap:',
    audio: [qFindWord, Phrases.word(t)],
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
    prompt: '🔊 ${t.en == 'Orange fruit' ? 'Orange' : t.en}',
    audio: [qEnFind, t.phrase],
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
    prompt: '🔊 ${enNumbers[n - 1]}',
    audio: [qEnNumber, enNumPhrase(n)],
    options: [
      for (final x in opts)
        QuizOption(text: '$x', phrase: x <= 10 ? enNumPhrase(x) : null),
    ],
    correct: c,
  );
}

// ---------- Həyat bilgisi ----------
final _hasLetters = RegExp(r'[0-9A-Za-zÇçƏəĞğIıİiÖöŞşÜü]');
QuizQuestion Function(int) _life(int grade) {
  final pool = lifeQuestions.where((q) => q.minGrade <= grade).toList()
    ..shuffle(_r);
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
    prompt: 'Rəngi tap: ${t.az}',
    audio: [qColor, azColorPhrase(t)],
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
        _quiz(
          '📖',
          'Sözü oxu',
          'az_soz',
          (_) => _findWord(4, minLen: 4),
          color: c,
        ),
        _quiz('👏', 'Hecaları say', 'az_heca', (_) => _syllables(), color: c),
        _quiz(
          '✍️',
          'Düzgün yazılış',
          'az_yazilis',
          (_) => _spelling(),
          color: c,
        ),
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
      _ => [
        _quiz('✖️', 'Vurma cədvəli', 'riy_vur', (_) => _mult(2, 10)),
        _quiz('➗', 'Bölmə', 'riy_bol', (_) => _div(10)),
        _quiz('➕', 'Toplama (100-ə qədər)', 'riy_top', (_) => _add(100)),
        _quiz('➖', 'Çıxma (100-ə qədər)', 'riy_cix', (_) => _sub(100)),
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
