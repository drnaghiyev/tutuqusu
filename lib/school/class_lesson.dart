import 'dart:math';

import '../data/phrases.dart';
import 'arena_content.dart';
import 'content.dart';

/// Sinifdə müəllimlə dərs: zəng vurulanda şagirdlər sinfə girir,
/// müəllim sual verir, gah sinif yoldaşı, gah uşaq özü səslə cavab verir.

// Müəllimin (böyük) səsi
const tHello = Phrase(
  't_hello',
  'Salam, uşaqlar! Yerinizə oturun, dərsə başlayaq.',
);
const tWho = Phrase('t_who', 'Kim cavab verər?');
const tYou = Phrase('t_you', 'İndi sən cavab ver!');
const tGood = Phrase('t_good', 'Afərin, düzdür!');
const tTry = Phrase('t_try', 'Bir də fikirləş.');
const tEnd = Phrase('t_end', 'Dərs bitdi. Hamınız sağ olun!');
const tBell = Phrase('t_bell', 'Zəng vuruldu! Hamı sinfə!');
// Sinif yoldaşı (uşaq səsi)
const kidMe = Phrase('kid_me', 'Mən deyim!', voice: 'kid');

List<Phrase> classPhrases() => [
  tHello,
  tWho,
  tYou,
  tGood,
  tTry,
  tEnd,
  tBell,
  kidMe,
];

final _r = Random();

SpeakItem Function(int) _mathSay(int grade) => (_) {
  final int a, b, r;
  final String op;
  final Phrase opP;
  if (grade >= 3 && _r.nextBool()) {
    a = 2 + _r.nextInt(grade >= 4 ? 8 : 4);
    b = 1 + _r.nextInt(10);
    r = a * b;
    op = '×';
    opP = times;
  } else if (_r.nextBool()) {
    final m = grade <= 1 ? 10 : (grade == 2 ? 20 : 100);
    a = _r.nextInt(m ~/ 2 + 1);
    b = _r.nextInt(m - a + 1);
    r = a + b;
    op = '+';
    opP = plus;
  } else {
    final m = grade <= 1 ? 10 : (grade == 2 ? 20 : 100);
    a = 1 + _r.nextInt(m);
    b = _r.nextInt(a + 1);
    r = a - b;
    op = '−';
    opP = minus;
  }
  return SpeakItem(
    emoji: '🔢',
    prompt: '$a $op $b = ?',
    audio: [numPhrase(a), opP, numPhrase(b), equalsQ],
    targets: [numberWord(r), '$r'],
    answer: '$r',
  );
};

SpeakItem Function(int) _lifeSay(int grade) {
  final pool = [
    if (grade >= 5) ...geoQuestions,
    if (grade >= 5) ...bioQuestions,
  ]..shuffle(_r);
  return (i) {
    final q = pool[i % pool.length];
    final a = q.options[q.correct];
    return SpeakItem(
      emoji: q.visual ?? '❓',
      prompt: q.question,
      audio: [q.phrase],
      targets: [a],
      answer: a,
    );
  };
}

String _label(SpeakItem s) =>
    s.targets.length > 1 && RegExp(r'^\d+$').hasMatch(s.targets[1])
    ? s.targets[1]
    : s.targets.first;

/// Bir dərs: 6 sual. Hər sual 3 variantla (danışa bilməyəndə toxunmaq üçün).
List<Map<String, Object>> classLesson(int grade) {
  final gens = <SpeakItem Function(int)>[
    anyWords(maxSyllables: grade <= 1 ? 2 : null),
    if (grade <= 1) countSay(grade == 0 ? 5 : 10) else _mathSay(grade),
    oppositeItems(),
    if (grade >= 2) riddleItems(),
    if (grade >= 5) _lifeSay(grade),
  ];
  final out = <Map<String, Object>>[];
  for (var i = 0; i < 6; i++) {
    final g = gens[i % gens.length];
    final s = g(i);
    final right = _label(s);
    final opts = <String>{right};
    var guard = 0;
    while (opts.length < 3 && guard++ < 30) {
      opts.add(_label(g(i + 7 + guard)));
    }
    final l = opts.toList()..shuffle(_r);
    out.add({
      'emoji': s.emoji,
      'prompt': s.prompt,
      'text': s.text ?? '',
      'audio': [for (final p in s.audio) p.id],
      'targets': s.targets,
      'answer': right,
      'options': l,
      'correct': l.indexOf(right),
    });
  }
  return out;
}
